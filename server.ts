import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import multer from 'multer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;
const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;

const SAFE_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const SAFE_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/mpeg',
  'audio/mp3',
  'audio/ogg',
  'audio/wav',
  'audio/aac',
  'audio/x-m4a',
]);

function loadFirebaseProjectId(): string {
  const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf8');
  const parsed = JSON.parse(raw) as { projectId?: string };
  if (!parsed.projectId || parsed.projectId === 'remixed-project-id') {
    throw new Error('Firebase projectId is missing in firebase-applet-config.json.');
  }
  return parsed.projectId;
}

const projectId = loadFirebaseProjectId();
const adminApp = getApps().length > 0 ? getApps()[0] : initializeApp({ projectId });
const adminAuth = getAuth(adminApp);

const UPLOADS_DIR = path.resolve(__dirname, 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_BYTES,
    files: 1,
  },
});

interface StoredMediaMeta {
  fileId: string;
  conversationId: string;
  uploaderUid: string;
  originalName: string;
  mimeType: string;
  kind: 'image' | 'audio' | 'file';
  sizeBytes: number;
  token: string;
  createdAt: string;
}

function sanitizeFilename(rawName: string): string {
  const base = path.basename(rawName || 'attachment').replace(/[\r\n"\\/]/g, '_').trim();
  if (!base) return 'attachment';
  return base.slice(0, 120);
}

function normalizeMime(rawMime: string): string {
  return (rawMime || 'application/octet-stream').split(';')[0].trim().toLowerCase();
}

function classifyMediaKind(mimeType: string): 'image' | 'audio' | 'file' {
  if (SAFE_IMAGE_MIMES.has(mimeType)) return 'image';
  if (SAFE_AUDIO_MIMES.has(mimeType)) return 'audio';
  return 'file';
}

function timingSafeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);

  app.post('/api/media/upload', (req, res) => {
    void (async () => {
      try {
        const authHeader = req.headers.authorization || '';
        const match = authHeader.match(/^Bearer\s+(.+)$/i);
        if (!match) {
          res.status(401).json({ error: 'Authentication required to upload media.' });
          return;
        }

        let decodedUid = '';
        try {
          const decoded = await adminAuth.verifyIdToken(match[1]);
          if (!decoded.email_verified) {
            res.status(403).json({ error: 'Verified email account required.' });
            return;
          }
          decodedUid = decoded.uid;
        } catch {
          res.status(401).json({ error: 'Invalid or expired sign-in token.' });
          return;
        }

        upload.single('file')(req, res, (multerErr) => {
          if (multerErr) {
            const msg =
              multerErr instanceof multer.MulterError && multerErr.code === 'LIMIT_FILE_SIZE'
                ? 'File exceeds the 15 MB limit.'
                : 'Unable to process uploaded file.';
            res.status(400).json({ error: msg });
            return;
          }

          const conversationId = String(req.body?.conversationId || '').trim();
          if (!VALID_ID_REGEX.test(conversationId)) {
            res.status(400).json({ error: 'Invalid conversation ID.' });
            return;
          }

          const file = req.file;
          if (!file || !file.buffer || file.size === 0) {
            res.status(400).json({ error: 'No file data received.' });
            return;
          }

          const convDir = path.resolve(UPLOADS_DIR, conversationId);
          if (!convDir.startsWith(UPLOADS_DIR + path.sep)) {
            res.status(400).json({ error: 'Invalid storage path.' });
            return;
          }
          fs.mkdirSync(convDir, { recursive: true });

          const fileId = `file_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
          const token = crypto.randomBytes(24).toString('hex');
          const safeName = sanitizeFilename(file.originalname);
          const mimeType = normalizeMime(file.mimetype).slice(0, 80);
          const kind = classifyMediaKind(mimeType);

          const dataPath = path.resolve(convDir, `${fileId}.bin`);
          const metaPath = path.resolve(convDir, `${fileId}.meta.json`);
          if (
            !dataPath.startsWith(convDir + path.sep) ||
            !metaPath.startsWith(convDir + path.sep)
          ) {
            res.status(400).json({ error: 'Invalid file target path.' });
            return;
          }

          const meta: StoredMediaMeta = {
            fileId,
            conversationId,
            uploaderUid: decodedUid,
            originalName: safeName,
            mimeType,
            kind,
            sizeBytes: file.size,
            token,
            createdAt: new Date().toISOString(),
          };

          fs.writeFileSync(dataPath, file.buffer);
          fs.writeFileSync(metaPath, JSON.stringify(meta), 'utf8');

          const url = `/api/media/${conversationId}/${fileId}?token=${token}`;
          res.status(201).json({
            fileId,
            kind,
            name: safeName,
            mimeType,
            sizeBytes: file.size,
            url,
          });
        });
      } catch (err) {
        console.error('Upload error:', err);
        res.status(500).json({ error: 'Failed to store uploaded file.' });
      }
    })();
  });

  app.get('/api/media/:conversationId/:fileId', (req, res) => {
    try {
      const { conversationId, fileId } = req.params;
      const token = typeof req.query.token === 'string' ? req.query.token : '';

      if (!VALID_ID_REGEX.test(conversationId) || !VALID_ID_REGEX.test(fileId) || !token) {
        res.status(400).json({ error: 'Invalid media request.' });
        return;
      }

      const convDir = path.resolve(UPLOADS_DIR, conversationId);
      if (!convDir.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid conversation path.' });
        return;
      }

      const dataPath = path.resolve(convDir, `${fileId}.bin`);
      const metaPath = path.resolve(convDir, `${fileId}.meta.json`);
      if (
        !dataPath.startsWith(convDir + path.sep) ||
        !metaPath.startsWith(convDir + path.sep)
      ) {
        res.status(400).json({ error: 'Invalid file path.' });
        return;
      }

      if (!fs.existsSync(metaPath) || !fs.existsSync(dataPath)) {
        res.status(404).json({ error: 'Attachment not found.' });
        return;
      }

      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as StoredMediaMeta;
      if (!meta.token || !timingSafeEqualString(token, meta.token)) {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }

      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');

      const encodedName = encodeURIComponent(meta.originalName);
      if (meta.kind === 'image' || meta.kind === 'audio') {
        res.setHeader('Content-Type', meta.mimeType);
        res.setHeader(
          'Content-Disposition',
          `inline; filename="${meta.originalName}"; filename*=UTF-8''${encodedName}`
        );
      } else {
        res.setHeader('Content-Type', 'application/octet-stream');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${meta.originalName}"; filename*=UTF-8''${encodedName}`
        );
      }

      res.sendFile(dataPath);
    } catch (err) {
      console.error('Media read error:', err);
      res.status(500).json({ error: 'Unable to load attachment.' });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Hearth server listening on port ${PORT}`);
  });
}

void startServer();
