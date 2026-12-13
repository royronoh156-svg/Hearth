import type { Timestamp } from 'firebase/firestore';

export const VALIDATION = {
  UID_MAX: 128,
  ID_REGEX: /^[a-zA-Z0-9_-]+$/,
  USERNAME_MIN: 3,
  USERNAME_MAX: 24,
  USERNAME_REGEX: /^[a-z0-9_]+$/,
  DISPLAY_NAME_MIN: 1,
  DISPLAY_NAME_MAX: 50,
  EMAIL_MAX: 120,
  AVATAR_KEY_MAX: 32,
  AVATAR_KEY_REGEX: /^[a-z0-9_-]+$/,
  BIO_MAX: 120,
  RELATION_MAX: 30,
  TITLE_MIN: 1,
  TITLE_MAX: 60,
  LAST_MESSAGE_MAX: 160,
  MESSAGE_MIN: 0,
  MESSAGE_MAX: 2000,
  REPLY_PREVIEW_MAX: 140,
  ATTACHMENT_NAME_MAX: 120,
  ATTACHMENT_MIME_MAX: 80,
  ATTACHMENT_SIZE_MAX: 15 * 1024 * 1024,
  ATTACHMENT_URL_MAX: 300,
} as const;

export interface AvatarPreset {
  key: string;
  label: string;
  bgClass: string;
  textClass: string;
  ringClass: string;
}

export const AVATAR_PRESETS: AvatarPreset[] = [
  { key: 'teal-slate', label: 'Teal', bgClass: 'bg-teal-700', textClass: 'text-white', ringClass: 'ring-teal-700' },
  { key: 'slate-ink', label: 'Slate', bgClass: 'bg-slate-800', textClass: 'text-white', ringClass: 'ring-slate-800' },
  { key: 'amber-clay', label: 'Amber', bgClass: 'bg-amber-700', textClass: 'text-white', ringClass: 'ring-amber-700' },
  { key: 'indigo-dusk', label: 'Indigo', bgClass: 'bg-indigo-700', textClass: 'text-white', ringClass: 'ring-indigo-700' },
  { key: 'emerald-moss', label: 'Green', bgClass: 'bg-emerald-700', textClass: 'text-white', ringClass: 'ring-emerald-700' },
  { key: 'rose-berry', label: 'Rose', bgClass: 'bg-rose-700', textClass: 'text-white', ringClass: 'ring-rose-700' },
];

export function getAvatarPreset(key?: string): AvatarPreset {
  return AVATAR_PRESETS.find((preset) => preset.key === key) || AVATAR_PRESETS[0];
}

export interface UserProfile {
  uid: string;
  username: string;
  displayName: string;
  email: string;
  avatarKey: string;
  bio: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface UsernameRecord {
  uid: string;
  username: string;
  displayName: string;
  avatarKey: string;
  bio: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface FamilyContact {
  ownerUid: string;
  contactUid: string;
  username: string;
  displayName: string;
  relationLabel: string;
  avatarKey: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type ConversationType = 'dm' | 'group';

export interface UserChatSummary {
  ownerUid: string;
  conversationId: string;
  type: ConversationType;
  title: string;
  peerUid: string;
  peerUsername: string;
  peerAvatarKey: string;
  memberCount: number;
  lastMessageText: string;
  lastMessageSenderUsername: string;
  lastMessageAt: Timestamp | null;
  unreadCount: number;
  isMuted: boolean;
  isPinned: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface Conversation {
  id: string;
  type: ConversationType;
  title: string;
  createdByUid: string;
  createdByUsername: string;
  memberCount: number;
  lastMessageText: string;
  lastMessageSenderUsername: string;
  lastMessageAt: Timestamp | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ConversationMember {
  conversationId: string;
  uid: string;
  username: string;
  displayName: string;
  avatarKey: string;
  role: 'owner' | 'member';
  joinedAt: Timestamp | null;
}

export type AttachmentKind = 'none' | 'image' | 'audio' | 'file';

export interface UploadedAttachment {
  fileId: string;
  kind: Exclude<AttachmentKind, 'none'>;
  name: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderUid: string;
  senderUsername: string;
  senderDisplayName: string;
  senderAvatarKey: string;
  text: string;
  attachmentKind: AttachmentKind;
  attachmentName: string;
  attachmentMime: string;
  attachmentSize: number;
  attachmentUrl: string;
  replyToId: string;
  replyToUsername: string;
  replyToPreview: string;
  isEdited: boolean;
  isDeleted: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ReplyTarget {
  id: string;
  senderUsername: string;
  preview: string;
}
