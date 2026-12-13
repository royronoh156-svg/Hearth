import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  ArrowLeft,
  AtSign,
  BellOff,
  Check,
  Copy,
  Info,
  Pin,
  Search,
  SquarePen,
  Trash2,
  Users,
} from 'lucide-react';
import { AvatarBadge } from './components/AvatarBadge';
import { LandingAuth } from './components/LandingAuth';
import { MessageComposer, type PendingMedia } from './components/MessageComposer';
import { MessageList } from './components/MessageList';
import { NewChatModal } from './components/NewChatModal';
import { ProfileModal } from './components/ProfileModal';
import { ThreadInfoDrawer } from './components/ThreadInfoDrawer';
import { UsernameOnboarding } from './components/UsernameOnboarding';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import {
  editMessage,
  getMyProfile,
  markChatRead,
  normalizeUsername,
  removeFamilyContact,
  sendMessage,
  startDirectChat,
  unsendMessage,
  uploadAttachment,
} from './services/messagingService';
import {
  type ChatMessage,
  type ConversationMember,
  type FamilyContact,
  type ReplyTarget,
  type UserChatSummary,
  type UserProfile,
} from './types/chat';

function formatRelativeTime(chat: UserChatSummary): string {
  if (!chat.lastMessageAt) return '';
  const date = chat.lastMessageAt.toDate();
  const now = new Date();
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(true);

  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [chats, setChats] = useState<UserChatSummary[]>([]);
  const [contacts, setContacts] = useState<FamilyContact[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [members, setMembers] = useState<ConversationMember[]>([]);

  const [sidebarTab, setSidebarTab] = useState<'all' | 'groups' | 'directory'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [replyTarget, setReplyTarget] = useState<ReplyTarget | null>(null);
  const [editingMessage, setEditingMessage] = useState<ChatMessage | null>(null);

  const [newChatModal, setNewChatModal] = useState<{
    open: boolean;
    mode: 'dm' | 'group';
    initialUsername: string;
  }>({ open: false, mode: 'dm', initialUsername: '' });
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [infoDrawerOpen, setInfoDrawerOpen] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const [inviteUsername, setInviteUsername] = useState<string | null>(() => {
    const param = new URLSearchParams(window.location.search).get('to');
    if (!param) return null;
    const clean = normalizeUsername(param);
    return clean.length >= 3 ? clean : null;
  });

  async function refreshProfile(uid: string) {
    setProfileLoading(true);
    try {
      const loaded = await getMyProfile(uid);
      setProfile(loaded);
    } finally {
      setProfileLoading(false);
    }
  }

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        await refreshProfile(user.uid);
      } else {
        setProfile(null);
        setProfileLoading(false);
        setChats([]);
        setContacts([]);
        setActiveConversationId(null);
        setMessages([]);
        setMembers([]);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // Handle ?to=@username invite link once user completes onboarding
  useEffect(() => {
    if (profile && inviteUsername && inviteUsername !== profile.username) {
      setNewChatModal({
        open: true,
        mode: 'dm',
        initialUsername: inviteUsername,
      });
      setInviteUsername(null);
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [profile, inviteUsername]);

  // Real-time inbox chats listener
  useEffect(() => {
    if (!authReady || !profile) return;
    const uid = profile.uid;
    const path = `users/${uid}/chats`;
    const q = query(
      collection(db, 'users', uid, 'chats'),
      where('ownerUid', '==', uid),
      limit(50)
    );
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) => d.data() as UserChatSummary);
        items.sort((a, b) => {
          if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
          const aTime = a.lastMessageAt?.toMillis() ?? 0;
          const bTime = b.lastMessageAt?.toMillis() ?? 0;
          return bTime - aTime;
        });
        setChats(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
    return unsubscribe;
  }, [authReady, profile]);

  // Real-time saved family directory listener
  useEffect(() => {
    if (!authReady || !profile) return;
    const uid = profile.uid;
    const path = `users/${uid}/contacts`;
    const q = query(
      collection(db, 'users', uid, 'contacts'),
      where('ownerUid', '==', uid),
      limit(50)
    );
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) => d.data() as FamilyContact);
        items.sort((a, b) => a.displayName.localeCompare(b.displayName));
        setContacts(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
    return unsubscribe;
  }, [authReady, profile]);

  // Real-time active conversation members & messages listeners
  useEffect(() => {
    if (!authReady || !profile || !activeConversationId) {
      setMembers([]);
      setMessages([]);
      return;
    }

    setMessagesLoading(true);
    setReplyTarget(null);
    setEditingMessage(null);

    const membersPath = `conversations/${activeConversationId}/members`;
    const membersUnsub = onSnapshot(
      query(collection(db, 'conversations', activeConversationId, 'members'), limit(50)),
      (snap) => {
        setMembers(snap.docs.map((d) => d.data() as ConversationMember));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, membersPath);
      }
    );

    const messagesPath = `conversations/${activeConversationId}/messages`;
    const messagesUnsub = onSnapshot(
      query(
        collection(db, 'conversations', activeConversationId, 'messages'),
        orderBy('createdAt', 'asc'),
        limit(100)
      ),
      (snap) => {
        const nextMessages = snap.docs.map((d) => ({
          ...(d.data() as Omit<ChatMessage, 'id'>),
          id: d.id,
        }));
        setMessages(nextMessages);
        setMessagesLoading(false);
      },
      (error) => {
        setMessagesLoading(false);
        handleFirestoreError(error, OperationType.LIST, messagesPath);
      }
    );

    return () => {
      membersUnsub();
      messagesUnsub();
    };
  }, [authReady, profile, activeConversationId]);

  const activeChat = useMemo(
    () => chats.find((c) => c.conversationId === activeConversationId) || null,
    [chats, activeConversationId]
  );

  // Mark active chat as read when opened or receiving new messages
  useEffect(() => {
    if (profile && activeChat && activeChat.unreadCount > 0) {
      void markChatRead(profile.uid, activeChat.conversationId);
    }
  }, [profile, activeChat]);

  const contactByUid = useMemo(() => {
    const map = new Map<string, FamilyContact>();
    for (const c of contacts) {
      map.set(c.contactUid, c);
    }
    return map;
  }, [contacts]);

  const filteredChats = useMemo(() => {
    const q = searchQuery.trim().toLowerCase().replace(/^@/, '');
    return chats.filter((chat) => {
      if (sidebarTab === 'groups' && chat.type !== 'group') return false;
      if (!q) return true;
      return (
        chat.title.toLowerCase().includes(q) ||
        chat.peerUsername.toLowerCase().includes(q) ||
        chat.lastMessageText.toLowerCase().includes(q)
      );
    });
  }, [chats, sidebarTab, searchQuery]);

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase().replace(/^@/, '');
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        c.displayName.toLowerCase().includes(q) ||
        c.username.toLowerCase().includes(q) ||
        c.relationLabel.toLowerCase().includes(q)
    );
  }, [contacts, searchQuery]);

  async function handleGoogleSignIn() {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Sign-in was cancelled or blocked. Please try again.'
      );
    } finally {
      setAuthBusy(false);
    }
  }

  async function handleSignOut() {
    await signOut(auth);
  }

  async function handleCopyInviteLink() {
    if (!profile) return;
    const url = `${window.location.origin}/?to=${profile.username}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      // Clipboard blocked
    }
  }

  async function handleOpenContactChat(contact: FamilyContact) {
    if (!profile) return;
    const conversationId = await startDirectChat(profile, {
      uid: contact.contactUid,
      username: contact.username,
      displayName: contact.displayName,
      avatarKey: contact.avatarKey,
      bio: contact.relationLabel,
      createdAt: contact.createdAt,
      updatedAt: contact.updatedAt,
    });
    setActiveConversationId(conversationId);
  }

  if (!authReady || (firebaseUser && profileLoading)) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center">
          <p className="font-display text-2xl font-bold text-slate-900">Hearth</p>
          <p className="text-sm text-slate-500 mt-1">Loading your family inbox...</p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return (
      <LandingAuth
        onSignIn={handleGoogleSignIn}
        isLoading={authBusy}
        error={authError}
        inviteUsername={inviteUsername}
      />
    );
  }

  if (!profile) {
    return (
      <UsernameOnboarding
        uid={firebaseUser.uid}
        email={firebaseUser.email || 'family@example.com'}
        defaultDisplayName={firebaseUser.displayName || ''}
        onComplete={() => refreshProfile(firebaseUser.uid)}
        onSignOut={handleSignOut}
      />
    );
  }

  const totalUnread = chats.reduce((sum, c) => sum + (c.unreadCount || 0), 0);
  const cleanSearchHandle = normalizeUsername(searchQuery);

  return (
    <div className="h-screen w-full bg-slate-50 text-slate-900 flex overflow-hidden">
      {/* Left Sidebar Rail */}
      <aside
        aria-label="Family conversations"
        className={`${
          activeConversationId ? 'hidden lg:flex' : 'flex'
        } w-full lg:w-80 xl:w-96 border-r border-slate-200 bg-white flex-col h-full shrink-0`}
      >
        {/* Sidebar Header */}
        <div className="h-16 px-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setProfileModalOpen(true)}
            className="flex items-center gap-2.5 min-w-0 text-left rounded-xl p-1 -ml-1 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <AvatarBadge name={profile.displayName} avatarKey={profile.avatarKey} size="sm" />
            <div className="min-w-0">
              <p className="font-display text-base font-bold text-slate-900 leading-tight truncate">
                Hearth
              </p>
              <p className="text-xs text-slate-500 font-mono-handle truncate">
                @{profile.username}
                {totalUnread > 0 ? ` · ${totalUnread} unread` : ''}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() =>
              setNewChatModal({ open: true, mode: 'dm', initialUsername: '' })
            }
            aria-label="Start new message by @username"
            className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <SquarePen className="w-4 h-4" />
            <span>New chat</span>
          </button>
        </div>

        {/* Search & Segmented Filter Tabs */}
        <div className="p-3 border-b border-slate-200 space-y-2.5 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search chats or enter @username"
              aria-label="Search chats or enter @username"
              className="w-full pl-9 pr-3 py-2 min-h-[40px] rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
            />
          </div>

          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl">
            <button
              type="button"
              onClick={() => setSidebarTab('all')}
              className={`min-h-[36px] px-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                sidebarTab === 'all'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All chats
            </button>
            <button
              type="button"
              onClick={() => setSidebarTab('groups')}
              className={`min-h-[36px] px-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                sidebarTab === 'groups'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Groups
            </button>
            <button
              type="button"
              onClick={() => setSidebarTab('directory')}
              className={`min-h-[36px] px-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                sidebarTab === 'directory'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Directory
            </button>
          </div>
        </div>

        {/* Quick @username Lookup CTA when typing a handle */}
        {cleanSearchHandle.length >= 3 && (
          <div className="px-3 pt-2.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                setNewChatModal({
                  open: true,
                  mode: 'dm',
                  initialUsername: cleanSearchHandle,
                })
              }
              className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border border-teal-200 bg-teal-50/70 text-teal-900 text-xs font-medium flex items-center justify-between gap-2 hover:bg-teal-50 transition-colors cursor-pointer"
            >
              <span className="truncate">
                Look up <span className="font-mono-handle font-semibold">@{cleanSearchHandle}</span> to text
              </span>
              <AtSign className="w-4 h-4 text-teal-700 shrink-0" />
            </button>
          </div>
        )}

        {/* Sidebar List */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {sidebarTab !== 'directory' ? (
            filteredChats.length > 0 ? (
              filteredChats.map((chat) => {
                const isActive = chat.conversationId === activeConversationId;
                const savedRelation =
                  chat.type === 'dm'
                    ? contactByUid.get(chat.peerUid)?.relationLabel
                    : '';

                return (
                  <button
                    key={chat.conversationId}
                    type="button"
                    onClick={() => {
                      setActiveConversationId(chat.conversationId);
                      setInfoDrawerOpen(false);
                    }}
                    className={`w-full px-4 py-3.5 min-h-[68px] flex items-center gap-3 text-left transition-colors cursor-pointer ${
                      isActive ? 'bg-teal-50/80' : 'hover:bg-slate-50'
                    }`}
                  >
                    <AvatarBadge
                      name={chat.title}
                      avatarKey={chat.peerAvatarKey}
                      isGroup={chat.type === 'group'}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {chat.title}
                        </p>
                        <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                          {formatRelativeTime(chat)}
                        </span>
                      </div>

                      <p className="text-xs text-slate-500 truncate mt-0.5">
                        {chat.type === 'dm' ? (
                          <>
                            <span className="font-mono-handle">@{chat.peerUsername}</span>
                            {savedRelation ? ` · ${savedRelation}` : ''}
                          </>
                        ) : (
                          `${chat.memberCount} family members`
                        )}
                      </p>

                      <div className="flex items-center justify-between gap-2 mt-1">
                        <p className="text-xs text-slate-600 truncate">
                          {chat.lastMessageText
                            ? chat.lastMessageSenderUsername
                              ? `@${chat.lastMessageSenderUsername}: ${chat.lastMessageText}`
                              : chat.lastMessageText
                            : 'No messages yet'}
                        </p>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {chat.isPinned && (
                            <Pin className="w-3 h-3 text-slate-400" aria-label="Pinned" />
                          )}
                          {chat.isMuted && (
                            <BellOff className="w-3 h-3 text-slate-400" aria-label="Muted" />
                          )}
                          {chat.unreadCount > 0 && (
                            <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-teal-700 text-white text-[11px] font-semibold tabular-nums inline-flex items-center justify-center">
                              {chat.unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="p-6 text-center space-y-3">
                <p className="text-sm font-medium text-slate-900">
                  {sidebarTab === 'groups'
                    ? 'No family groups yet'
                    : 'No conversations yet'}
                </p>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Start texting by entering any family member’s <span className="font-mono-handle">@username</span>.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setNewChatModal({
                      open: true,
                      mode: sidebarTab === 'groups' ? 'group' : 'dm',
                      initialUsername: '',
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
                >
                  <SquarePen className="w-3.5 h-3.5" />
                  <span>
                    {sidebarTab === 'groups' ? 'Create family group' : 'Find @username'}
                  </span>
                </button>
              </div>
            )
          ) : filteredContacts.length > 0 ? (
            filteredContacts.map((contact) => (
              <div
                key={contact.contactUid}
                className="px-4 py-3 min-h-[64px] flex items-center justify-between gap-3 hover:bg-slate-50"
              >
                <button
                  type="button"
                  onClick={() => void handleOpenContactChat(contact)}
                  className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer"
                >
                  <AvatarBadge name={contact.displayName} avatarKey={contact.avatarKey} />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {contact.displayName}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      <span className="font-mono-handle">@{contact.username}</span>
                      {contact.relationLabel ? ` · ${contact.relationLabel}` : ''}
                    </p>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => void removeFamilyContact(profile.uid, contact.contactUid)}
                  aria-label={`Remove @${contact.username} from directory`}
                  className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          ) : (
            <div className="p-6 text-center space-y-3">
              <p className="text-sm font-medium text-slate-900">
                Your Family Directory is empty
              </p>
              <p className="text-xs text-slate-500 leading-relaxed">
                Save your relatives’ <span className="font-mono-handle">@usernames</span> with labels like Mom, Dad, or Cousin so they’re always one tap away.
              </p>
              <button
                type="button"
                onClick={() =>
                  setNewChatModal({ open: true, mode: 'dm', initialUsername: '' })
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 cursor-pointer"
              >
                <span>Add by @username</span>
              </button>
            </div>
          )}
        </div>

        {/* Shareable Handle Footer Strip */}
        <div className="p-3 border-t border-slate-200 bg-slate-50 shrink-0 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-800 truncate">
              Share <span className="font-mono-handle">@{profile.username}</span>
            </p>
            <p className="text-[11px] text-slate-500 truncate">
              Invite family without sharing numbers
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyInviteLink()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedInvite ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Invite link</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Main Conversation Viewport */}
      <main
        className={`${
          activeConversationId ? 'flex' : 'hidden lg:flex'
        } flex-1 min-w-0 flex-col bg-slate-50 h-full`}
      >
        {activeChat ? (
          <div className="flex-1 flex min-h-0">
            <div className="flex-1 min-w-0 flex flex-col h-full">
              {/* Thread Header */}
              <header className="h-16 px-4 sm:px-6 border-b border-slate-200 bg-white flex items-center justify-between gap-4 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveConversationId(null);
                      setInfoDrawerOpen(false);
                    }}
                    aria-label="Back to conversations"
                    className="lg:hidden min-h-[44px] min-w-[44px] -ml-2 rounded-xl flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                  >
                    <ArrowLeft className="w-5 h-5" />
                  </button>

                  <AvatarBadge
                    name={activeChat.title}
                    avatarKey={activeChat.peerAvatarKey}
                    isGroup={activeChat.type === 'group'}
                  />
                  <div className="min-w-0">
                    <h1 className="font-display text-base font-bold text-slate-900 truncate">
                      {activeChat.title}
                    </h1>
                    <p className="text-xs text-slate-500 truncate">
                      {activeChat.type === 'dm' ? (
                        <span className="font-mono-handle">
                          @{activeChat.peerUsername}
                          {contactByUid.get(activeChat.peerUid)?.relationLabel
                            ? ` · ${contactByUid.get(activeChat.peerUid)?.relationLabel}`
                            : ''}
                        </span>
                      ) : (
                        `${members.length || activeChat.memberCount} members`
                      )}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setInfoDrawerOpen((prev) => !prev)}
                  aria-label="Toggle conversation info"
                  className={`min-h-[44px] min-w-[44px] px-3 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                    infoDrawerOpen
                      ? 'border-teal-700 bg-teal-50 text-teal-800'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Info className="w-4 h-4" />
                  <span className="hidden sm:inline">Details</span>
                </button>
              </header>

              <MessageList
                messages={messages}
                currentUid={profile.uid}
                isGroup={activeChat.type === 'group'}
                loading={messagesLoading}
                onReply={(target) => {
                  setEditingMessage(null);
                  setReplyTarget(target);
                }}
                onStartEdit={(msg) => {
                  setReplyTarget(null);
                  setEditingMessage(msg);
                }}
                onUnsend={(messageId) =>
                  unsendMessage(activeChat.conversationId, messageId)
                }
              />

              <MessageComposer
                conversationTitle={
                  activeChat.type === 'dm'
                    ? `@${activeChat.peerUsername}`
                    : activeChat.title
                }
                replyTarget={replyTarget}
                editingMessage={editingMessage}
                onCancelReply={() => setReplyTarget(null)}
                onCancelEdit={() => setEditingMessage(null)}
                onSend={async (text: string, media?: PendingMedia | null) => {
                  const uploaded = media
                    ? await uploadAttachment(
                        activeChat.conversationId,
                        media.file,
                        media.name
                      )
                    : null;
                  await sendMessage(
                    profile,
                    activeChat.conversationId,
                    members,
                    text,
                    replyTarget,
                    uploaded
                  );
                  setReplyTarget(null);
                }}
                onSaveEdit={async (messageId, newText) => {
                  await editMessage(activeChat.conversationId, messageId, newText);
                  setEditingMessage(null);
                }}
              />
            </div>

            {infoDrawerOpen && (
              <ThreadInfoDrawer
                isOpen={infoDrawerOpen}
                chat={activeChat}
                members={members}
                currentUser={profile}
                contacts={contacts}
                onClose={() => setInfoDrawerOpen(false)}
                onLeftGroup={() => setActiveConversationId(null)}
              />
            )}
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center p-8">
            <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 text-center">
              <div className="w-12 h-12 rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center mx-auto mb-4">
                <AtSign className="w-6 h-6" />
              </div>
              <h2 className="font-display text-2xl font-bold text-slate-900 mb-2">
                Text your family by username
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed mb-6">
                Pick a conversation on the left, or start a new message by entering a family member’s <span className="font-mono-handle text-slate-900">@username</span>.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 mb-6">
                <button
                  type="button"
                  onClick={() =>
                    setNewChatModal({ open: true, mode: 'dm', initialUsername: '' })
                  }
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 transition-colors cursor-pointer"
                >
                  <SquarePen className="w-4 h-4" />
                  <span>Message @username</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setNewChatModal({ open: true, mode: 'group', initialUsername: '' })
                  }
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl border border-slate-200 bg-white text-slate-800 text-sm font-medium hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <Users className="w-4 h-4" />
                  <span>Family group</span>
                </button>
              </div>

              <div className="pt-5 border-t border-slate-200 flex items-center justify-between gap-3 text-left">
                <div className="min-w-0">
                  <p className="text-xs text-slate-500">Your handle</p>
                  <p className="text-sm font-semibold font-mono-handle text-slate-900 truncate">
                    @{profile.username}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyInviteLink()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copiedInvite ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Invite link copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy invite link</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      <NewChatModal
        isOpen={newChatModal.open}
        initialMode={newChatModal.mode}
        initialUsername={newChatModal.initialUsername}
        currentUser={profile}
        contacts={contacts}
        onClose={() =>
          setNewChatModal({ open: false, mode: 'dm', initialUsername: '' })
        }
        onOpenedConversation={(conversationId) => {
          setActiveConversationId(conversationId);
          setInfoDrawerOpen(false);
        }}
      />

      <ProfileModal
        isOpen={profileModalOpen}
        profile={profile}
        onClose={() => setProfileModalOpen(false)}
        onUpdated={() => refreshProfile(profile.uid)}
        onSignOut={handleSignOut}
      />
    </div>
  );
}
