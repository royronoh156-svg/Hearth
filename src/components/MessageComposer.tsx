import React, { useEffect, useRef, useState } from 'react';
import {
  CornerDownRight,
  FileText,
  Image as ImageIcon,
  Loader2,
  Mic,
  Paperclip,
  Pencil,
  Send,
  Square,
  X,
} from 'lucide-react';
import { type ChatMessage, type ReplyTarget, VALIDATION } from '../types/chat';

export interface PendingMedia {
  file: File | Blob;
  name: string;
  mimeType: string;
  sizeBytes: number;
  kind: 'image' | 'audio' | 'file';
  previewUrl: string | null;
}

interface MessageComposerProps {
  conversationTitle: string;
  replyTarget: ReplyTarget | null;
  editingMessage: ChatMessage | null;
  onCancelReply: () => void;
  onCancelEdit: () => void;
  onSend: (text: string, media?: PendingMedia | null) => Promise<void>;
  onSaveEdit: (messageId: string, text: string) => Promise<void>;
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function MessageComposer({
  conversationTitle,
  replyTarget,
  editingMessage,
  onCancelReply,
  onCancelEdit,
  onSend,
  onSaveEdit,
}: MessageComposerProps) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [pendingMedia, setPendingMedia] = useState<PendingMedia | null>(null);
  const [composerError, setComposerError] = useState<string | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const cancelRecordingRef = useRef(false);

  useEffect(() => {
    if (editingMessage) {
      setText(editingMessage.text);
      clearPendingMedia();
      textareaRef.current?.focus();
    }
  }, [editingMessage]);

  useEffect(() => {
    if (replyTarget) {
      textareaRef.current?.focus();
    }
  }, [replyTarget]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (pendingMedia?.previewUrl) {
        URL.revokeObjectURL(pendingMedia.previewUrl);
      }
    };
  }, [pendingMedia]);

  function clearPendingMedia() {
    setPendingMedia((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
  }

  function handlePickedFile(file: File | undefined) {
    setComposerError(null);
    if (!file) return;
    if (file.size === 0) {
      setComposerError('The selected file is empty.');
      return;
    }
    if (file.size > VALIDATION.ATTACHMENT_SIZE_MAX) {
      setComposerError('Files must be 15 MB or smaller.');
      return;
    }

    const mime = (file.type || 'application/octet-stream').toLowerCase();
    const isRasterImage = [
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/webp',
      'image/gif',
    ].includes(mime);
    const isAudio = mime.startsWith('audio/');
    const kind: 'image' | 'audio' | 'file' = isRasterImage
      ? 'image'
      : isAudio
        ? 'audio'
        : 'file';

    const previewUrl =
      kind === 'image' || kind === 'audio' ? URL.createObjectURL(file) : null;

    clearPendingMedia();
    setPendingMedia({
      file,
      name: file.name,
      mimeType: mime,
      sizeBytes: file.size,
      kind,
      previewUrl,
    });
    textareaRef.current?.focus();
  }

  async function startRecording() {
    setComposerError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setComposerError('Voice recording is not supported in this browser. You can still attach audio files.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      cancelRecordingRef.current = false;

      const preferredTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg',
      ];
      const supportedType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t));
      const recorder = supportedType
        ? new MediaRecorder(stream, { mimeType: supportedType })
        : new MediaRecorder(stream);

      recorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        if (timerRef.current) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        setIsRecording(false);

        if (cancelRecordingRef.current) {
          chunksRef.current = [];
          return;
        }

        const rawMime = recorder.mimeType || supportedType || 'audio/webm';
        const cleanMime = rawMime.split(';')[0].trim().toLowerCase();
        const ext = cleanMime.includes('mp4')
          ? 'm4a'
          : cleanMime.includes('ogg')
            ? 'ogg'
            : 'webm';
        const blob = new Blob(chunksRef.current, { type: cleanMime });
        chunksRef.current = [];

        if (blob.size === 0) {
          setComposerError('Recorded audio was empty. Try again.');
          return;
        }
        if (blob.size > VALIDATION.ATTACHMENT_SIZE_MAX) {
          setComposerError('Voice recording exceeded 15 MB limit.');
          return;
        }

        const previewUrl = URL.createObjectURL(blob);
        clearPendingMedia();
        setPendingMedia({
          file: blob,
          name: `voice_note_${new Date().toISOString().slice(11, 19).replace(/:/g, '-')}.${ext}`,
          mimeType: cleanMime,
          sizeBytes: blob.size,
          kind: 'audio',
          previewUrl,
        });
      };

      recorder.start(250);
      setRecordingSeconds(0);
      setIsRecording(true);
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setComposerError('Microphone access was denied. Enable mic permission or attach an audio file.');
    }
  }

  function stopRecording(cancel = false) {
    cancelRecordingRef.current = cancel;
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  }

  async function handleSubmit() {
    const trimmed = text.trim();
    if ((!trimmed && !pendingMedia) || sending || isRecording) return;

    setComposerError(null);
    setSending(true);
    try {
      if (editingMessage) {
        await onSaveEdit(editingMessage.id, trimmed);
      } else {
        await onSend(trimmed, pendingMedia);
        clearPendingMedia();
      }
      setText('');
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
    } catch (err) {
      setComposerError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSubmit();
    }
  }

  return (
    <div className="border-t border-slate-200 bg-white px-4 sm:px-6 py-3 shrink-0">
      <input
        ref={imageInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          handlePickedFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        onChange={(e) => {
          handlePickedFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {composerError && (
        <div
          role="alert"
          className="mb-2.5 px-3.5 py-2 rounded-xl border border-rose-200 bg-rose-50 text-xs text-rose-800 flex items-center justify-between gap-2"
        >
          <span>{composerError}</span>
          <button
            type="button"
            onClick={() => setComposerError(null)}
            aria-label="Dismiss error"
            className="p-0.5 text-rose-600 hover:text-rose-900 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {editingMessage && (
        <div className="mb-2.5 px-3.5 py-2 rounded-xl bg-slate-100 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 min-w-0 text-slate-700">
            <Pencil className="w-3.5 h-3.5 text-teal-700 shrink-0" />
            <span className="font-medium shrink-0">Editing message</span>
            <span className="text-slate-500 truncate">{editingMessage.text}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              onCancelEdit();
              setText('');
            }}
            aria-label="Cancel editing"
            className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {!editingMessage && replyTarget && (
        <div className="mb-2.5 px-3.5 py-2 rounded-xl bg-slate-100 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 min-w-0 text-slate-700">
            <CornerDownRight className="w-3.5 h-3.5 text-teal-700 shrink-0" />
            <span className="font-mono-handle font-medium shrink-0">
              @{replyTarget.senderUsername}
            </span>
            <span className="text-slate-500 truncate">{replyTarget.preview}</span>
          </div>
          <button
            type="button"
            onClick={onCancelReply}
            aria-label="Cancel reply"
            className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {!editingMessage && pendingMedia && (
        <div className="mb-2.5 p-2.5 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {pendingMedia.kind === 'image' && pendingMedia.previewUrl ? (
              <img
                src={pendingMedia.previewUrl}
                alt={pendingMedia.name}
                className="w-12 h-12 rounded-lg object-cover border border-slate-200 shrink-0"
              />
            ) : pendingMedia.kind === 'audio' ? (
              <div className="w-10 h-10 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                <Mic className="w-5 h-5" />
              </div>
            ) : (
              <div className="w-10 h-10 rounded-lg bg-slate-200 text-slate-700 flex items-center justify-center shrink-0">
                <FileText className="w-5 h-5" />
              </div>
            )}

            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-900 truncate">
                {pendingMedia.name}
              </p>
              <p className="text-[11px] text-slate-500 tabular-nums">
                {formatBytes(pendingMedia.sizeBytes)}
              </p>
              {pendingMedia.kind === 'audio' && pendingMedia.previewUrl && (
                <audio
                  controls
                  src={pendingMedia.previewUrl}
                  className="mt-1.5 h-8 w-56 sm:w-64"
                />
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={clearPendingMedia}
            aria-label="Remove attachment"
            className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-slate-500 hover:text-rose-700 hover:bg-rose-50 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {isRecording ? (
        <div className="flex items-center justify-between gap-3 px-4 py-2.5 min-h-[44px] rounded-xl border border-rose-200 bg-rose-50">
          <div className="flex items-center gap-2.5 text-sm text-rose-800">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-pulse shrink-0" />
            <span className="font-medium">Recording voice note</span>
            <span className="font-mono-handle tabular-nums text-xs">
              {formatDuration(recordingSeconds)}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => stopRecording(true)}
              className="px-3 py-1.5 min-h-[36px] rounded-lg border border-rose-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => stopRecording(false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 min-h-[36px] rounded-lg bg-rose-700 text-white text-xs font-semibold hover:bg-rose-800 cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span>Done</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-end gap-2">
          {!editingMessage && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                disabled={sending}
                aria-label="Attach picture"
                title="Send picture"
                className="min-h-[44px] min-w-[40px] rounded-xl border border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-45 flex items-center justify-center transition-colors cursor-pointer"
              >
                <ImageIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={sending}
                aria-label="Attach file"
                title="Send file or audio"
                className="min-h-[44px] min-w-[40px] rounded-xl border border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-45 flex items-center justify-center transition-colors cursor-pointer"
              >
                <Paperclip className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => void startRecording()}
                disabled={sending}
                aria-label="Record voice message"
                title="Record voice note"
                className="min-h-[44px] min-w-[40px] rounded-xl border border-slate-200 bg-slate-50 text-slate-600 hover:text-teal-700 hover:bg-teal-50 disabled:opacity-45 flex items-center justify-center transition-colors cursor-pointer"
              >
                <Mic className="w-4 h-4" />
              </button>
            </div>
          )}

          <textarea
            ref={textareaRef}
            rows={1}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              e.target.style.height = 'auto';
              e.target.style.height = `${Math.min(e.target.scrollHeight, 140)}px`;
            }}
            onKeyDown={handleKeyDown}
            placeholder={
              pendingMedia
                ? `Add a caption for ${pendingMedia.name} (optional)...`
                : `Message ${conversationTitle}...`
            }
            maxLength={VALIDATION.MESSAGE_MAX}
            aria-label={`Message ${conversationTitle}`}
            className="flex-1 min-w-0 min-h-[44px] max-h-[140px] px-4 py-2.5 rounded-xl border border-slate-300 bg-slate-50 text-sm text-slate-900 placeholder:text-slate-400 resize-none focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-700 focus:border-teal-700"
          />

          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={(!text.trim() && !pendingMedia) || sending}
            aria-label={editingMessage ? 'Save edited message' : 'Send message'}
            className="min-h-[44px] min-w-[44px] px-4 rounded-xl bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-45 transition-colors inline-flex items-center justify-center gap-1.5 text-sm font-medium shrink-0 cursor-pointer"
          >
            {sending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            <span className="hidden sm:inline">
              {sending ? 'Sending...' : editingMessage ? 'Save' : 'Send'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
