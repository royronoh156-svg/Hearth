import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  increment,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  type ConversationMember,
  type ReplyTarget,
  type UploadedAttachment,
  type UsernameRecord,
  type UserProfile,
  VALIDATION,
} from '../types/chat';

export function normalizeUsername(raw: string): string {
  return raw.trim().replace(/^@+/, '').toLowerCase();
}

export function validateUsernameFormat(raw: string): string | null {
  const clean = normalizeUsername(raw);
  if (clean.length < VALIDATION.USERNAME_MIN) {
    return `Username must be at least ${VALIDATION.USERNAME_MIN} characters.`;
  }
  if (clean.length > VALIDATION.USERNAME_MAX) {
    return `Username must be at most ${VALIDATION.USERNAME_MAX} characters.`;
  }
  if (!VALIDATION.USERNAME_REGEX.test(clean)) {
    return 'Use only lowercase letters, numbers, and underscores.';
  }
  return null;
}

function clampText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export async function getMyProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function lookupUsername(rawUsername: string): Promise<UsernameRecord | null> {
  const clean = normalizeUsername(rawUsername);
  if (validateUsernameFormat(clean) !== null) {
    return null;
  }
  const path = `usernames/${clean}`;
  try {
    const snap = await getDoc(doc(db, 'usernames', clean));
    if (!snap.exists()) return null;
    return snap.data() as UsernameRecord;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function claimUserProfile(
  uid: string,
  email: string,
  input: {
    username: string;
    displayName: string;
    avatarKey: string;
    bio: string;
  }
): Promise<void> {
  const cleanUsername = normalizeUsername(input.username);
  const formatErr = validateUsernameFormat(cleanUsername);
  if (formatErr) {
    throw new Error(formatErr);
  }

  const displayName = clampText(input.displayName, VALIDATION.DISPLAY_NAME_MAX);
  if (!displayName) {
    throw new Error('Display name is required.');
  }
  const bio = clampText(input.bio, VALIDATION.BIO_MAX);
  const safeEmail = clampText(email, VALIDATION.EMAIL_MAX);
  const avatarKey = VALIDATION.AVATAR_KEY_REGEX.test(input.avatarKey)
    ? input.avatarKey.slice(0, VALIDATION.AVATAR_KEY_MAX)
    : 'teal-slate';

  const existing = await lookupUsername(cleanUsername);
  if (existing && existing.uid !== uid) {
    throw new Error(`@${cleanUsername} is already taken. Try another username.`);
  }

  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.set(doc(db, 'usernames', cleanUsername), {
    uid,
    username: cleanUsername,
    displayName,
    avatarKey,
    bio,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'users', uid), {
    uid,
    username: cleanUsername,
    displayName,
    email: safeEmail,
    avatarKey,
    bio,
    createdAt: now,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function updateMyProfile(
  uid: string,
  username: string,
  input: {
    displayName: string;
    avatarKey: string;
    bio: string;
  }
): Promise<void> {
  const displayName = clampText(input.displayName, VALIDATION.DISPLAY_NAME_MAX);
  if (!displayName) {
    throw new Error('Display name cannot be empty.');
  }
  const bio = clampText(input.bio, VALIDATION.BIO_MAX);
  const avatarKey = VALIDATION.AVATAR_KEY_REGEX.test(input.avatarKey)
    ? input.avatarKey.slice(0, VALIDATION.AVATAR_KEY_MAX)
    : 'teal-slate';

  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.update(doc(db, 'users', uid), {
    displayName,
    avatarKey,
    bio,
    updatedAt: now,
  });

  batch.update(doc(db, 'usernames', username), {
    displayName,
    avatarKey,
    bio,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function saveFamilyContact(
  ownerUid: string,
  peer: UsernameRecord,
  relationLabel: string
): Promise<void> {
  const path = `users/${ownerUid}/contacts/${peer.uid}`;
  const cleanRelation = clampText(relationLabel, VALIDATION.RELATION_MAX);
  const cleanName = clampText(peer.displayName, VALIDATION.DISPLAY_NAME_MAX) || peer.username;
  const now = serverTimestamp();

  try {
    const contactRef = doc(db, 'users', ownerUid, 'contacts', peer.uid);
    const snap = await getDoc(contactRef);
    if (snap.exists()) {
      await updateDoc(contactRef, {
        displayName: cleanName,
        relationLabel: cleanRelation,
        avatarKey: peer.avatarKey,
        updatedAt: now,
      });
    } else {
      await setDoc(contactRef, {
        ownerUid,
        contactUid: peer.uid,
        username: peer.username,
        displayName: cleanName,
        relationLabel: cleanRelation,
        avatarKey: peer.avatarKey,
        createdAt: now,
        updatedAt: now,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeFamilyContact(ownerUid: string, contactUid: string): Promise<void> {
  const path = `users/${ownerUid}/contacts/${contactUid}`;
  try {
    await deleteDoc(doc(db, 'users', ownerUid, 'contacts', contactUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function startDirectChat(
  currentUser: UserProfile,
  peerUser: UsernameRecord
): Promise<string> {
  if (currentUser.uid === peerUser.uid) {
    throw new Error('Enter a family member’s @username to start a conversation.');
  }

  const pair = [currentUser.uid, peerUser.uid].sort();
  const conversationId = `dm_${pair[0]}_${pair[1]}`;
  const existingChatPath = `users/${currentUser.uid}/chats/${conversationId}`;

  try {
    const existingSnap = await getDoc(doc(db, 'users', currentUser.uid, 'chats', conversationId));
    if (existingSnap.exists()) {
      return conversationId;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, existingChatPath);
  }

  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.set(doc(db, 'conversations', conversationId), {
    id: conversationId,
    type: 'dm',
    title: 'Direct Message',
    createdByUid: currentUser.uid,
    createdByUsername: currentUser.username,
    memberCount: 2,
    lastMessageText: '',
    lastMessageSenderUsername: '',
    lastMessageAt: now,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'conversations', conversationId, 'members', currentUser.uid), {
    conversationId,
    uid: currentUser.uid,
    username: currentUser.username,
    displayName: clampText(currentUser.displayName, VALIDATION.DISPLAY_NAME_MAX),
    avatarKey: currentUser.avatarKey,
    role: 'owner',
    joinedAt: now,
  });

  batch.set(doc(db, 'conversations', conversationId, 'members', peerUser.uid), {
    conversationId,
    uid: peerUser.uid,
    username: peerUser.username,
    displayName: clampText(peerUser.displayName, VALIDATION.DISPLAY_NAME_MAX),
    avatarKey: peerUser.avatarKey,
    role: 'member',
    joinedAt: now,
  });

  batch.set(doc(db, 'users', currentUser.uid, 'chats', conversationId), {
    ownerUid: currentUser.uid,
    conversationId,
    type: 'dm',
    title: clampText(peerUser.displayName, VALIDATION.TITLE_MAX),
    peerUid: peerUser.uid,
    peerUsername: peerUser.username,
    peerAvatarKey: peerUser.avatarKey,
    memberCount: 2,
    lastMessageText: '',
    lastMessageSenderUsername: '',
    lastMessageAt: now,
    unreadCount: 0,
    isMuted: false,
    isPinned: false,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'users', peerUser.uid, 'chats', conversationId), {
    ownerUid: peerUser.uid,
    conversationId,
    type: 'dm',
    title: clampText(currentUser.displayName, VALIDATION.TITLE_MAX),
    peerUid: currentUser.uid,
    peerUsername: currentUser.username,
    peerAvatarKey: currentUser.avatarKey,
    memberCount: 2,
    lastMessageText: '',
    lastMessageSenderUsername: '',
    lastMessageAt: now,
    unreadCount: 0,
    isMuted: false,
    isPinned: false,
    createdAt: now,
    updatedAt: now,
  });

  try {
    await batch.commit();
    return conversationId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `conversations/${conversationId}`);
  }
}

export async function createFamilyGroup(
  currentUser: UserProfile,
  rawTitle: string,
  peers: UsernameRecord[]
): Promise<string> {
  const title = clampText(rawTitle, VALIDATION.TITLE_MAX);
  if (!title) {
    throw new Error('Please give your family group a name.');
  }

  const uniquePeers = peers.filter(
    (peer, idx, arr) =>
      peer.uid !== currentUser.uid && arr.findIndex((p) => p.uid === peer.uid) === idx
  );

  if (uniquePeers.length === 0) {
    throw new Error('Add at least one family member by @username.');
  }

  const randomSuffix = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  const conversationId = `grp_${randomSuffix}`;
  const memberCount = uniquePeers.length + 1;
  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.set(doc(db, 'conversations', conversationId), {
    id: conversationId,
    type: 'group',
    title,
    createdByUid: currentUser.uid,
    createdByUsername: currentUser.username,
    memberCount,
    lastMessageText: '',
    lastMessageSenderUsername: '',
    lastMessageAt: now,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'conversations', conversationId, 'members', currentUser.uid), {
    conversationId,
    uid: currentUser.uid,
    username: currentUser.username,
    displayName: clampText(currentUser.displayName, VALIDATION.DISPLAY_NAME_MAX),
    avatarKey: currentUser.avatarKey,
    role: 'owner',
    joinedAt: now,
  });

  batch.set(doc(db, 'users', currentUser.uid, 'chats', conversationId), {
    ownerUid: currentUser.uid,
    conversationId,
    type: 'group',
    title,
    peerUid: '',
    peerUsername: '',
    peerAvatarKey: 'teal-slate',
    memberCount,
    lastMessageText: '',
    lastMessageSenderUsername: '',
    lastMessageAt: now,
    unreadCount: 0,
    isMuted: false,
    isPinned: false,
    createdAt: now,
    updatedAt: now,
  });

  for (const peer of uniquePeers) {
    batch.set(doc(db, 'conversations', conversationId, 'members', peer.uid), {
      conversationId,
      uid: peer.uid,
      username: peer.username,
      displayName: clampText(peer.displayName, VALIDATION.DISPLAY_NAME_MAX),
      avatarKey: peer.avatarKey,
      role: 'member',
      joinedAt: now,
    });

    batch.set(doc(db, 'users', peer.uid, 'chats', conversationId), {
      ownerUid: peer.uid,
      conversationId,
      type: 'group',
      title,
      peerUid: '',
      peerUsername: '',
      peerAvatarKey: 'teal-slate',
      memberCount,
      lastMessageText: '',
      lastMessageSenderUsername: '',
      lastMessageAt: now,
      unreadCount: 0,
      isMuted: false,
      isPinned: false,
      createdAt: now,
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
    return conversationId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `conversations/${conversationId}`);
  }
}

export async function addMemberToGroup(
  conversationId: string,
  title: string,
  currentMembers: ConversationMember[],
  peer: UsernameRecord
): Promise<void> {
  if (currentMembers.some((m) => m.uid === peer.uid)) {
    throw new Error(`@${peer.username} is already in this family group.`);
  }
  const nextCount = currentMembers.length + 1;
  if (nextCount > 50) {
    throw new Error('Family groups can hold up to 50 members.');
  }

  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.set(doc(db, 'conversations', conversationId, 'members', peer.uid), {
    conversationId,
    uid: peer.uid,
    username: peer.username,
    displayName: clampText(peer.displayName, VALIDATION.DISPLAY_NAME_MAX),
    avatarKey: peer.avatarKey,
    role: 'member',
    joinedAt: now,
  });

  batch.update(doc(db, 'conversations', conversationId), {
    memberCount: nextCount,
    updatedAt: now,
  });

  for (const member of currentMembers) {
    batch.update(doc(db, 'users', member.uid, 'chats', conversationId), {
      memberCount: nextCount,
      updatedAt: now,
    });
  }

  batch.set(doc(db, 'users', peer.uid, 'chats', conversationId), {
    ownerUid: peer.uid,
    conversationId,
    type: 'group',
    title: clampText(title, VALIDATION.TITLE_MAX),
    peerUid: '',
    peerUsername: '',
    peerAvatarKey: 'teal-slate',
    memberCount: nextCount,
    lastMessageText: '',
    lastMessageSenderUsername: '',
    lastMessageAt: now,
    unreadCount: 0,
    isMuted: false,
    isPinned: false,
    createdAt: now,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `conversations/${conversationId}/members`);
  }
}

export async function leaveGroup(uid: string, conversationId: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'conversations', conversationId, 'members', uid));
  batch.delete(doc(db, 'users', uid, 'chats', conversationId));

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `conversations/${conversationId}/members/${uid}`);
  }
}

export async function uploadAttachment(
  conversationId: string,
  file: File | Blob,
  explicitName?: string
): Promise<UploadedAttachment> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in again before sending attachments.');
  }
  if (file.size > VALIDATION.ATTACHMENT_SIZE_MAX) {
    throw new Error('Attachment must be 15 MB or smaller.');
  }

  const idToken = await user.getIdToken();
  const formData = new FormData();
  formData.append('conversationId', conversationId);
  const filename =
    explicitName ||
    (file instanceof File ? file.name : 'voice_note.webm');
  formData.append('file', file, filename);

  const response = await fetch('/api/media/upload', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
    body: formData,
  });

  const payload = (await response.json().catch(() => ({}))) as Partial<UploadedAttachment> & {
    error?: string;
  };
  if (!response.ok || !payload.url || !payload.kind || !payload.fileId) {
    throw new Error(payload.error || 'Failed to upload attachment.');
  }

  return {
    fileId: payload.fileId,
    kind: payload.kind,
    name: clampText(payload.name || filename, VALIDATION.ATTACHMENT_NAME_MAX),
    mimeType: clampText(payload.mimeType || 'application/octet-stream', VALIDATION.ATTACHMENT_MIME_MAX),
    sizeBytes: payload.sizeBytes || file.size,
    url: payload.url.slice(0, VALIDATION.ATTACHMENT_URL_MAX),
  };
}

export async function sendMessage(
  currentUser: UserProfile,
  conversationId: string,
  members: ConversationMember[],
  rawText: string,
  replyTo?: ReplyTarget | null,
  attachment?: UploadedAttachment | null
): Promise<void> {
  const cleanText = rawText.trim().slice(0, VALIDATION.MESSAGE_MAX);
  if (!cleanText && !attachment) return;

  const messageRef = doc(collection(db, 'conversations', conversationId, 'messages'));
  const attachmentLabel = attachment
    ? attachment.kind === 'image'
      ? 'Sent a photo'
      : attachment.kind === 'audio'
        ? 'Sent a voice message'
        : `Sent a file: ${attachment.name}`
    : '';
  const preview = (cleanText || attachmentLabel)
    .replace(/\s+/g, ' ')
    .slice(0, VALIDATION.LAST_MESSAGE_MAX);
  const now = serverTimestamp();
  const batch = writeBatch(db);

  batch.set(messageRef, {
    conversationId,
    senderUid: currentUser.uid,
    senderUsername: currentUser.username,
    senderDisplayName: clampText(currentUser.displayName, VALIDATION.DISPLAY_NAME_MAX),
    senderAvatarKey: currentUser.avatarKey,
    text: cleanText,
    attachmentKind: attachment ? attachment.kind : 'none',
    attachmentName: attachment ? clampText(attachment.name, VALIDATION.ATTACHMENT_NAME_MAX) : '',
    attachmentMime: attachment ? clampText(attachment.mimeType, VALIDATION.ATTACHMENT_MIME_MAX) : '',
    attachmentSize: attachment ? attachment.sizeBytes : 0,
    attachmentUrl: attachment ? attachment.url.slice(0, VALIDATION.ATTACHMENT_URL_MAX) : '',
    replyToId: replyTo ? replyTo.id.slice(0, VALIDATION.UID_MAX) : '',
    replyToUsername: replyTo ? replyTo.senderUsername.slice(0, VALIDATION.USERNAME_MAX) : '',
    replyToPreview: replyTo ? replyTo.preview.slice(0, VALIDATION.REPLY_PREVIEW_MAX) : '',
    isEdited: false,
    isDeleted: false,
    createdAt: now,
    updatedAt: now,
  });

  batch.update(doc(db, 'conversations', conversationId), {
    lastMessageText: preview,
    lastMessageSenderUsername: currentUser.username,
    lastMessageAt: now,
    updatedAt: now,
  });

  for (const member of members) {
    const summaryRef = doc(db, 'users', member.uid, 'chats', conversationId);
    if (member.uid === currentUser.uid) {
      batch.update(summaryRef, {
        lastMessageText: preview,
        lastMessageSenderUsername: currentUser.username,
        lastMessageAt: now,
        unreadCount: 0,
        updatedAt: now,
      });
    } else {
      batch.update(summaryRef, {
        lastMessageText: preview,
        lastMessageSenderUsername: currentUser.username,
        lastMessageAt: now,
        unreadCount: increment(1),
        updatedAt: now,
      });
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `conversations/${conversationId}/messages`);
  }
}

export async function editMessage(
  conversationId: string,
  messageId: string,
  newText: string
): Promise<void> {
  const cleanText = newText.trim().slice(0, VALIDATION.MESSAGE_MAX);
  if (!cleanText) return;
  const path = `conversations/${conversationId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), {
      text: cleanText,
      isEdited: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function unsendMessage(conversationId: string, messageId: string): Promise<void> {
  const path = `conversations/${conversationId}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'conversations', conversationId, 'messages', messageId), {
      text: '[Message unsent]',
      attachmentKind: 'none',
      attachmentName: '',
      attachmentMime: '',
      attachmentSize: 0,
      attachmentUrl: '',
      isDeleted: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markChatRead(uid: string, conversationId: string): Promise<void> {
  const path = `users/${uid}/chats/${conversationId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'chats', conversationId), {
      unreadCount: 0,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function togglePinChat(
  uid: string,
  conversationId: string,
  isPinned: boolean
): Promise<void> {
  const path = `users/${uid}/chats/${conversationId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'chats', conversationId), {
      isPinned,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleMuteChat(
  uid: string,
  conversationId: string,
  isMuted: boolean
): Promise<void> {
  const path = `users/${uid}/chats/${conversationId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'chats', conversationId), {
      isMuted,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
