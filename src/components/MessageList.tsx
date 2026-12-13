import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  CornerDownRight,
  Download,
  FileText,
  ImageOff,
  Mic,
  Pencil,
  Reply,
  Trash2,
  X,
} from 'lucide-react';
import { type ChatMessage, type ReplyTarget } from '../types/chat';
import { AvatarBadge } from './AvatarBadge';

interface MessageListProps {
  messages: ChatMessage[];
  currentUid: string;
  isGroup: boolean;
  loading: boolean;
  onReply: (target: ReplyTarget) => void;
  onStartEdit: (message: ChatMessage) => void;
  onUnsend: (messageId: string) => Promise<void>;
}

function formatMessageTime(msg: ChatMessage): string {
  if (!msg.createdAt) return 'Sending...';
  const date = msg.createdAt.toDate();
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function formatDayLabel(msg: ChatMessage): string {
  if (!msg.createdAt) return 'Today';
  const date = msg.createdAt.toDate();
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getReplyPreview(msg: ChatMessage): string {
  if (msg.text) return msg.text.slice(0, 120);
  if (msg.attachmentKind === 'image') return `Photo: ${msg.attachmentName}`;
  if (msg.attachmentKind === 'audio') return `Audio: ${msg.attachmentName}`;
  if (msg.attachmentKind === 'file') return `File: ${msg.attachmentName}`;
  return '';
}

export function MessageList({
  messages,
  currentUid,
  isGroup,
  loading,
  onReply,
  onStartEdit,
  onUnsend,
}: MessageListProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [lightboxImage, setLightboxImage] = useState<{ url: string; name: string } | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  async function handleCopy(msg: ChatMessage) {
    try {
      const value = msg.text || msg.attachmentName;
      if (!value) return;
      await navigator.clipboard.writeText(value);
      setCopiedId(msg.id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // Clipboard blocked
    }
  }

  if (loading) {
    return (
      <div className="flex-1 overflow-y-auto p-6 space-y-4">
        {[1, 2, 3].map((item) => (
          <div
            key={item}
            className={`flex ${item % 2 === 0 ? 'justify-end' : 'justify-start'}`}
          >
            <div className="w-60 h-14 rounded-2xl bg-slate-200/70 animate-pulse" />
          </div>
        ))}
      </div>
    );
  }

  if (messages.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 text-center">
        <div className="max-w-sm">
          <p className="font-display text-lg font-semibold text-slate-900 mb-1">
            Say hello to your family
          </p>
          <p className="text-sm text-slate-500">
            Send text messages, pictures, files, or voice notes privately with your family.
          </p>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-3">
        {messages.map((msg, index) => {
          const isMine = msg.senderUid === currentUid;
          const prev = index > 0 ? messages[index - 1] : null;
          const showDayDivider =
            !prev || formatDayLabel(prev) !== formatDayLabel(msg);
          const showSenderMeta =
            !isMine && (isGroup || !prev || prev.senderUid !== msg.senderUid || showDayDivider);
          const hasAttachment = !msg.isDeleted && msg.attachmentKind && msg.attachmentKind !== 'none' && Boolean(msg.attachmentUrl);

          return (
            <div key={msg.id}>
              {showDayDivider && (
                <div className="flex items-center justify-center my-4">
                  <span className="text-xs font-medium text-slate-400">
                    {formatDayLabel(msg)}
                  </span>
                </div>
              )}

              <div
                className={`group flex items-end gap-2.5 ${
                  isMine ? 'justify-end' : 'justify-start'
                }`}
              >
                {!isMine && (
                  <div className="w-8 shrink-0">
                    {showSenderMeta && (
                      <AvatarBadge
                        name={msg.senderDisplayName}
                        avatarKey={msg.senderAvatarKey}
                        size="sm"
                      />
                    )}
                  </div>
                )}

                <div className={`max-w-[82%] sm:max-w-[66%] flex flex-col ${isMine ? 'items-end' : 'items-start'}`}>
                  {showSenderMeta && (
                    <div className="flex items-center gap-1.5 mb-1 px-1 text-xs text-slate-500">
                      <span className="font-medium text-slate-700">{msg.senderDisplayName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-handle">@{msg.senderUsername}</span>
                    </div>
                  )}

                  <div className="flex items-center gap-1.5">
                    {isMine && !msg.isDeleted && (
                      <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            onReply({
                              id: msg.id,
                              senderUsername: msg.senderUsername,
                              preview: getReplyPreview(msg),
                            })
                          }
                          aria-label="Reply to message"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
                        >
                          <Reply className="w-3.5 h-3.5" />
                        </button>
                        {Boolean(msg.text) && (
                          <button
                            type="button"
                            onClick={() => onStartEdit(msg)}
                            aria-label="Edit message"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void onUnsend(msg.id)}
                          aria-label="Unsend message"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    <div
                      className={`rounded-2xl px-4 py-2.5 text-sm leading-relaxed break-words ${
                        msg.isDeleted
                          ? 'bg-slate-100 border border-slate-200 text-slate-400 italic'
                          : isMine
                            ? 'bg-teal-700 text-white'
                            : 'bg-white border border-slate-200 text-slate-900'
                      }`}
                    >
                      {msg.replyToId && !msg.isDeleted && (
                        <div
                          className={`mb-2 px-2.5 py-1.5 rounded-lg text-xs flex items-start gap-1.5 ${
                            isMine
                              ? 'bg-teal-800/70 text-teal-50'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          <CornerDownRight className="w-3.5 h-3.5 shrink-0 mt-0.5 opacity-80" />
                          <div className="min-w-0">
                            <span className="font-mono-handle font-medium">
                              @{msg.replyToUsername}
                            </span>{' '}
                            <span className="opacity-90 line-clamp-2">{msg.replyToPreview}</span>
                          </div>
                        </div>
                      )}

                      {hasAttachment && msg.attachmentKind === 'image' && (
                        <div className={msg.text ? 'mb-2' : ''}>
                          {!failedImages[msg.id] ? (
                            <button
                              type="button"
                              onClick={() =>
                                setLightboxImage({
                                  url: msg.attachmentUrl,
                                  name: msg.attachmentName || 'image',
                                })
                              }
                              className="block rounded-xl overflow-hidden focus:outline-none focus:ring-2 focus:ring-teal-500 cursor-zoom-in"
                            >
                              <img
                                src={msg.attachmentUrl}
                                alt={msg.attachmentName || 'Shared family photo'}
                                referrerPolicy="no-referrer"
                                onError={() =>
                                  setFailedImages((prevFailed) => ({
                                    ...prevFailed,
                                    [msg.id]: true,
                                  }))
                                }
                                className="max-h-72 w-auto max-w-full rounded-xl object-cover"
                              />
                            </button>
                          ) : (
                            <div
                              className={`flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs ${
                                isMine ? 'bg-teal-800/70 text-teal-100' : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              <ImageOff className="w-4 h-4 shrink-0" />
                              <span className="truncate">{msg.attachmentName || 'Photo unavailable'}</span>
                            </div>
                          )}
                        </div>
                      )}

                      {hasAttachment && msg.attachmentKind === 'audio' && (
                        <div className={`space-y-1.5 ${msg.text ? 'mb-2' : ''}`}>
                          <div className="flex items-center gap-2 text-xs opacity-90">
                            <Mic className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate font-medium">
                              {msg.attachmentName || 'Voice message'}
                            </span>
                            <span className="tabular-nums opacity-75 shrink-0">
                              {formatBytes(msg.attachmentSize)}
                            </span>
                          </div>
                          <audio
                            controls
                            preload="metadata"
                            src={msg.attachmentUrl}
                            className="w-60 sm:w-64 h-10"
                          />
                        </div>
                      )}

                      {hasAttachment && msg.attachmentKind === 'file' && (
                        <a
                          href={msg.attachmentUrl}
                          download={msg.attachmentName || 'attachment'}
                          className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border transition-colors ${
                            msg.text ? 'mb-2' : ''
                          } ${
                            isMine
                              ? 'border-teal-600 bg-teal-800/60 text-white hover:bg-teal-800'
                              : 'border-slate-200 bg-slate-50 text-slate-900 hover:bg-slate-100'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <FileText className="w-5 h-5 shrink-0 opacity-85" />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold truncate">
                                {msg.attachmentName || 'Attachment'}
                              </p>
                              <p className="text-[11px] tabular-nums opacity-75">
                                {formatBytes(msg.attachmentSize)}
                              </p>
                            </div>
                          </div>
                          <Download className="w-4 h-4 shrink-0 opacity-85" />
                        </a>
                      )}

                      {msg.text && <p className="whitespace-pre-wrap">{msg.text}</p>}

                      <div
                        className={`mt-1 flex items-center justify-end gap-1.5 text-[11px] tabular-nums ${
                          msg.isDeleted
                            ? 'text-slate-400'
                            : isMine
                              ? 'text-teal-100/90'
                              : 'text-slate-400'
                        }`}
                      >
                        {msg.isEdited && !msg.isDeleted && <span>Edited</span>}
                        <span>{formatMessageTime(msg)}</span>
                      </div>
                    </div>

                    {!isMine && !msg.isDeleted && (
                      <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            onReply({
                              id: msg.id,
                              senderUsername: msg.senderUsername,
                              preview: getReplyPreview(msg),
                            })
                          }
                          aria-label="Reply to message"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
                        >
                          <Reply className="w-3.5 h-3.5" />
                        </button>
                        {Boolean(msg.text) && (
                          <button
                            type="button"
                            onClick={() => void handleCopy(msg)}
                            aria-label="Copy message text"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
                          >
                            {copiedId === msg.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-xs flex flex-col items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={lightboxImage.name}
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="w-full max-w-4xl flex items-center justify-between gap-4 mb-3 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="text-sm font-medium truncate">{lightboxImage.name}</span>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={lightboxImage.url}
                download={lightboxImage.name}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-medium transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Download</span>
              </a>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                aria-label="Close image preview"
                className="min-h-[40px] min-w-[40px] rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
          <img
            src={lightboxImage.url}
            alt={lightboxImage.name}
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[82vh] max-w-full rounded-2xl object-contain"
          />
        </div>
      )}
    </>
  );
}
