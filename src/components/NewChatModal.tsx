import React, { useEffect, useState } from 'react';
import { Loader2, Search, UserPlus, Users, X } from 'lucide-react';
import {
  createFamilyGroup,
  lookupUsername,
  normalizeUsername,
  saveFamilyContact,
  startDirectChat,
  validateUsernameFormat,
} from '../services/messagingService';
import {
  type FamilyContact,
  type UsernameRecord,
  type UserProfile,
  VALIDATION,
} from '../types/chat';
import { AvatarBadge } from './AvatarBadge';

interface NewChatModalProps {
  isOpen: boolean;
  initialMode?: 'dm' | 'group';
  initialUsername?: string;
  currentUser: UserProfile;
  contacts: FamilyContact[];
  onClose: () => void;
  onOpenedConversation: (conversationId: string) => void;
}

export function NewChatModal({
  isOpen,
  initialMode = 'dm',
  initialUsername = '',
  currentUser,
  contacts,
  onClose,
  onOpenedConversation,
}: NewChatModalProps) {
  const [mode, setMode] = useState<'dm' | 'group'>(initialMode);
  const [usernameInput, setUsernameInput] = useState(initialUsername);
  const [relationLabel, setRelationLabel] = useState('');
  const [saveContact, setSaveContact] = useState(true);
  const [groupTitle, setGroupTitle] = useState('');
  const [selectedPeers, setSelectedPeers] = useState<UsernameRecord[]>([]);

  const [searching, setSearching] = useState(false);
  const [foundUser, setFoundUser] = useState<UsernameRecord | null>(null);
  const [lookupMessage, setLookupMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setUsernameInput(initialUsername);
      setRelationLabel('');
      setGroupTitle('');
      setSelectedPeers([]);
      setFoundUser(null);
      setLookupMessage(null);
      setError(null);
    }
  }, [isOpen, initialMode, initialUsername]);

  useEffect(() => {
    if (!isOpen) return;
    const clean = normalizeUsername(usernameInput);
    if (!clean) {
      setFoundUser(null);
      setLookupMessage(null);
      return;
    }
    const fmtErr = validateUsernameFormat(clean);
    if (fmtErr) {
      setFoundUser(null);
      setLookupMessage(fmtErr);
      return;
    }
    if (clean === currentUser.username) {
      setFoundUser(null);
      setLookupMessage('That is your own @username.');
      return;
    }

    let cancelled = false;
    setSearching(true);
    setLookupMessage(null);

    const timer = setTimeout(async () => {
      try {
        const rec = await lookupUsername(clean);
        if (!cancelled) {
          setFoundUser(rec);
          if (!rec) {
            setLookupMessage(`No family member found with @${clean}.`);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setFoundUser(null);
          setLookupMessage(err instanceof Error ? err.message : 'Lookup failed.');
        }
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isOpen, usernameInput, currentUser.username]);

  if (!isOpen) return null;

  async function handleStartDirectChat(peer: UsernameRecord, customRelation?: string) {
    setError(null);
    setSubmitting(true);
    try {
      if (saveContact && customRelation !== undefined) {
        await saveFamilyContact(currentUser.uid, peer, customRelation);
      }
      const conversationId = await startDirectChat(currentUser, peer);
      onOpenedConversation(conversationId);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start conversation.');
    } finally {
      setSubmitting(false);
    }
  }

  function handleAddPeerToGroup(peer: UsernameRecord) {
    setError(null);
    if (peer.uid === currentUser.uid) return;
    if (selectedPeers.some((p) => p.uid === peer.uid)) return;
    setSelectedPeers((prev) => [...prev, peer]);
    setUsernameInput('');
    setFoundUser(null);
  }

  function handleRemovePeerFromGroup(uid: string) {
    setSelectedPeers((prev) => prev.filter((p) => p.uid !== uid));
  }

  async function handleCreateGroup(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const conversationId = await createFamilyGroup(
        currentUser,
        groupTitle,
        selectedPeers
      );
      onOpenedConversation(conversationId);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create family group.');
    } finally {
      setSubmitting(false);
    }
  }

  function contactToUsernameRecord(contact: FamilyContact): UsernameRecord {
    return {
      uid: contact.contactUid,
      username: contact.username,
      displayName: contact.displayName,
      avatarKey: contact.avatarKey,
      bio: contact.relationLabel,
      createdAt: contact.createdAt,
      updatedAt: contact.updatedAt,
    };
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-chat-title"
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h2 id="new-chat-title" className="font-display text-lg font-bold text-slate-900">
            New family message
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 pt-4">
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setMode('dm');
                setError(null);
              }}
              className={`min-h-[40px] px-3 py-1.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'dm'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Direct by @username
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('group');
                setError(null);
              }}
              className={`min-h-[40px] px-3 py-1.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'group'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Family group
            </button>
          </div>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {mode === 'group' && (
            <div>
              <label
                htmlFor="group-title-input"
                className="block text-sm font-medium text-slate-900 mb-1.5"
              >
                Group name
              </label>
              <input
                id="group-title-input"
                type="text"
                value={groupTitle}
                onChange={(e) => setGroupTitle(e.target.value)}
                placeholder="e.g. Sunday Dinner, Parents & Kids"
                maxLength={VALIDATION.TITLE_MAX}
                className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700 focus:border-teal-700"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="lookup-username-input"
              className="block text-sm font-medium text-slate-900 mb-1.5"
            >
              {mode === 'dm' ? 'Find family member by @username' : 'Add family members by @username'}
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="lookup-username-input"
                type="text"
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                placeholder="Type a handle like @mama or alex_r"
                maxLength={VALIDATION.USERNAME_MAX + 1}
                autoComplete="off"
                className="w-full pl-10 pr-10 py-2.5 min-h-[44px] rounded-xl border border-slate-300 bg-white text-slate-900 font-mono-handle text-sm focus:outline-none focus:ring-2 focus:ring-teal-700 focus:border-teal-700"
              />
              {searching && (
                <Loader2 className="w-4 h-4 text-slate-400 animate-spin absolute right-3.5 top-1/2 -translate-y-1/2" />
              )}
            </div>
            {lookupMessage && (
              <p className="mt-1.5 text-xs text-slate-500">{lookupMessage}</p>
            )}
          </div>

          {foundUser && (
            <div className="border border-slate-200 rounded-xl p-4 bg-slate-50 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <AvatarBadge name={foundUser.displayName} avatarKey={foundUser.avatarKey} />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {foundUser.displayName}
                    </p>
                    <p className="text-xs text-slate-600 font-mono-handle truncate">
                      @{foundUser.username}
                      {foundUser.bio ? ` · ${foundUser.bio}` : ''}
                    </p>
                  </div>
                </div>
                {mode === 'group' && (
                  <button
                    type="button"
                    onClick={() => handleAddPeerToGroup(foundUser)}
                    disabled={selectedPeers.some((p) => p.uid === foundUser.uid)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{selectedPeers.some((p) => p.uid === foundUser.uid) ? 'Added' : 'Add'}</span>
                  </button>
                )}
              </div>

              {mode === 'dm' && (
                <div className="pt-3 border-t border-slate-200 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={saveContact}
                        onChange={(e) => setSaveContact(e.target.checked)}
                        className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                      />
                      <span>Save to Family Directory</span>
                    </label>
                    {saveContact && (
                      <input
                        type="text"
                        value={relationLabel}
                        onChange={(e) => setRelationLabel(e.target.value)}
                        placeholder="Relation (e.g. Mom)"
                        maxLength={VALIDATION.RELATION_MAX}
                        className="w-40 px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700"
                      />
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => void handleStartDirectChat(foundUser, relationLabel)}
                    className="w-full py-2.5 min-h-[44px] rounded-xl bg-teal-700 text-white text-sm font-medium hover:bg-teal-800 disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {submitting ? 'Opening chat...' : `Message @${foundUser.username}`}
                  </button>
                </div>
              )}
            </div>
          )}

          {mode === 'group' && selectedPeers.length > 0 && (
            <div>
              <p className="text-xs font-medium text-slate-600 mb-2">
                Selected members ({selectedPeers.length + 1} including you)
              </p>
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl bg-white">
                {selectedPeers.map((peer) => (
                  <div
                    key={peer.uid}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <AvatarBadge name={peer.displayName} avatarKey={peer.avatarKey} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {peer.displayName}
                        </p>
                        <p className="text-xs text-slate-500 font-mono-handle truncate">
                          @{peer.username}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemovePeerFromGroup(peer.uid)}
                      aria-label={`Remove @${peer.username}`}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 hover:text-rose-700 rounded-lg cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {contacts.length > 0 && (
            <div>
              <p className="text-xs font-medium text-slate-600 mb-2">
                From your Family Directory
              </p>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                {contacts.map((contact) => {
                  const alreadyAdded =
                    mode === 'group' &&
                    selectedPeers.some((p) => p.uid === contact.contactUid);
                  return (
                    <button
                      key={contact.contactUid}
                      type="button"
                      disabled={submitting || alreadyAdded}
                      onClick={() => {
                        const peer = contactToUsernameRecord(contact);
                        if (mode === 'dm') {
                          void handleStartDirectChat(peer);
                        } else {
                          handleAddPeerToGroup(peer);
                        }
                      }}
                      className="w-full px-3.5 py-2.5 min-h-[52px] flex items-center justify-between gap-3 text-left hover:bg-slate-50 disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <AvatarBadge
                          name={contact.displayName}
                          avatarKey={contact.avatarKey}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">
                            {contact.displayName}
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            <span className="font-mono-handle">@{contact.username}</span>
                            {contact.relationLabel ? ` · ${contact.relationLabel}` : ''}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-medium text-teal-700 whitespace-nowrap shrink-0">
                        {mode === 'dm' ? 'Text' : alreadyAdded ? 'Added' : 'Add'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="px-4 py-3 rounded-xl border border-rose-200 bg-rose-50 text-sm text-rose-800"
            >
              {error}
            </div>
          )}

          {mode === 'group' && (
            <form onSubmit={(e) => void handleCreateGroup(e)}>
              <button
                type="submit"
                disabled={submitting || !groupTitle.trim() || selectedPeers.length === 0}
                className="w-full inline-flex items-center justify-center gap-2 py-3 min-h-[48px] rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <Users className="w-4 h-4" />
                <span>{submitting ? 'Creating group...' : 'Create family group'}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
