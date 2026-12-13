import React, { useState } from 'react';
import { Bell, BellOff, LogOut, Pin, PinOff, UserPlus, X } from 'lucide-react';
import {
  addMemberToGroup,
  leaveGroup,
  lookupUsername,
  normalizeUsername,
  saveFamilyContact,
  toggleMuteChat,
  togglePinChat,
  validateUsernameFormat,
} from '../services/messagingService';
import {
  type ConversationMember,
  type FamilyContact,
  type UserChatSummary,
  type UserProfile,
  VALIDATION,
} from '../types/chat';
import { AvatarBadge } from './AvatarBadge';

interface ThreadInfoDrawerProps {
  isOpen: boolean;
  chat: UserChatSummary;
  members: ConversationMember[];
  currentUser: UserProfile;
  contacts: FamilyContact[];
  onClose: () => void;
  onLeftGroup: () => void;
}

export function ThreadInfoDrawer({
  isOpen,
  chat,
  members,
  currentUser,
  contacts,
  onClose,
  onLeftGroup,
}: ThreadInfoDrawerProps) {
  const [inviteHandle, setInviteHandle] = useState('');
  const [addingMember, setAddingMember] = useState(false);
  const [memberError, setMemberError] = useState<string | null>(null);
  const [memberSuccess, setMemberSuccess] = useState<string | null>(null);

  const [relationInput, setRelationInput] = useState('');
  const [savingContact, setSavingContact] = useState(false);

  if (!isOpen) return null;

  const myMembership = members.find((m) => m.uid === currentUser.uid);
  const isOwner = myMembership?.role === 'owner';
  const peerMember =
    chat.type === 'dm'
      ? members.find((m) => m.uid !== currentUser.uid)
      : undefined;
  const savedPeerContact = peerMember
    ? contacts.find((c) => c.contactUid === peerMember.uid)
    : undefined;

  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    setMemberError(null);
    setMemberSuccess(null);

    const clean = normalizeUsername(inviteHandle);
    const fmtErr = validateUsernameFormat(clean);
    if (fmtErr) {
      setMemberError(fmtErr);
      return;
    }

    setAddingMember(true);
    try {
      const peer = await lookupUsername(clean);
      if (!peer) {
        setMemberError(`No family member found with @${clean}.`);
        return;
      }
      await addMemberToGroup(chat.conversationId, chat.title, members, peer);
      setInviteHandle('');
      setMemberSuccess(`Added @${peer.username} to ${chat.title}.`);
    } catch (err) {
      setMemberError(err instanceof Error ? err.message : 'Unable to add member.');
    } finally {
      setAddingMember(false);
    }
  }

  async function handleSavePeerToDirectory(e: React.FormEvent) {
    e.preventDefault();
    if (!peerMember) return;
    setSavingContact(true);
    try {
      await saveFamilyContact(
        currentUser.uid,
        {
          uid: peerMember.uid,
          username: peerMember.username,
          displayName: peerMember.displayName,
          avatarKey: peerMember.avatarKey,
          bio: '',
          createdAt: peerMember.joinedAt,
          updatedAt: peerMember.joinedAt,
        },
        relationInput || savedPeerContact?.relationLabel || ''
      );
      setRelationInput('');
    } finally {
      setSavingContact(false);
    }
  }

  async function handleLeave() {
    await leaveGroup(currentUser.uid, chat.conversationId);
    onLeftGroup();
    onClose();
  }

  return (
    <aside
      aria-label="Conversation details"
      className="w-full sm:w-80 border-l border-slate-200 bg-white flex flex-col h-full shrink-0"
    >
      <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
        <h2 className="font-display text-base font-bold text-slate-900">
          Conversation info
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close conversation info"
          className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-5 space-y-6">
        <div className="flex flex-col items-center text-center pb-5 border-b border-slate-200">
          <AvatarBadge
            name={chat.title}
            avatarKey={chat.peerAvatarKey}
            isGroup={chat.type === 'group'}
            size="lg"
          />
          <h3 className="mt-3 font-display text-lg font-bold text-slate-900">
            {chat.title}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5 font-mono-handle">
            {chat.type === 'dm'
              ? `@${chat.peerUsername}`
              : `${members.length} family members`}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => void togglePinChat(currentUser.uid, chat.conversationId, !chat.isPinned)}
            className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {chat.isPinned ? <PinOff className="w-4 h-4 text-teal-700" /> : <Pin className="w-4 h-4" />}
            <span>{chat.isPinned ? 'Unpin' : 'Pin chat'}</span>
          </button>

          <button
            type="button"
            onClick={() => void toggleMuteChat(currentUser.uid, chat.conversationId, !chat.isMuted)}
            className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {chat.isMuted ? <Bell className="w-4 h-4 text-teal-700" /> : <BellOff className="w-4 h-4" />}
            <span>{chat.isMuted ? 'Unmute' : 'Mute'}</span>
          </button>
        </div>

        {chat.type === 'dm' && peerMember && (
          <form onSubmit={(e) => void handleSavePeerToDirectory(e)} className="space-y-2.5 pt-2 border-t border-slate-200">
            <label
              htmlFor="relation-label-input"
              className="block text-xs font-semibold text-slate-700"
            >
              {savedPeerContact
                ? `Saved in Family Directory${savedPeerContact.relationLabel ? ` (${savedPeerContact.relationLabel})` : ''}`
                : 'Save to Family Directory'}
            </label>
            <div className="flex items-center gap-2">
              <input
                id="relation-label-input"
                type="text"
                value={relationInput}
                onChange={(e) => setRelationInput(e.target.value)}
                placeholder={savedPeerContact?.relationLabel || 'Relation (e.g. Mom, Brother)'}
                maxLength={VALIDATION.RELATION_MAX}
                className="flex-1 min-w-0 px-3 py-2 min-h-[40px] rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
              <button
                type="submit"
                disabled={savingContact}
                className="px-3.5 py-2 min-h-[40px] rounded-xl bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {savedPeerContact ? 'Update' : 'Save'}
              </button>
            </div>
          </form>
        )}

        <div>
          <p className="text-xs font-semibold text-slate-700 mb-3">
            Members ({members.length})
          </p>
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
            {members.map((member) => (
              <div
                key={member.uid}
                className="px-3.5 py-2.5 flex items-center justify-between gap-2.5 bg-white"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <AvatarBadge name={member.displayName} avatarKey={member.avatarKey} size="sm" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {member.displayName}
                      {member.uid === currentUser.uid ? ' (You)' : ''}
                    </p>
                    <p className="text-xs text-slate-500 font-mono-handle truncate">
                      @{member.username}
                      {member.role === 'owner' && chat.type === 'group' ? ' · Creator' : ''}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {chat.type === 'group' && isOwner && (
          <form onSubmit={(e) => void handleAddMember(e)} className="space-y-2.5 pt-2 border-t border-slate-200">
            <label
              htmlFor="add-member-handle"
              className="block text-xs font-semibold text-slate-700"
            >
              Add family member by @username
            </label>
            <div className="flex items-center gap-2">
              <input
                id="add-member-handle"
                type="text"
                value={inviteHandle}
                onChange={(e) => setInviteHandle(e.target.value)}
                placeholder="@username"
                maxLength={VALIDATION.USERNAME_MAX + 1}
                className="flex-1 min-w-0 px-3 py-2 min-h-[40px] rounded-xl border border-slate-300 font-mono-handle text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
              <button
                type="submit"
                disabled={addingMember || !inviteHandle.trim()}
                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
            {memberError && <p className="text-xs text-rose-700">{memberError}</p>}
            {memberSuccess && <p className="text-xs text-emerald-700">{memberSuccess}</p>}
          </form>
        )}

        {chat.type === 'group' && (
          <div className="pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => void handleLeave()}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-rose-200 text-rose-700 text-sm font-medium hover:bg-rose-50 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Leave family group</span>
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
