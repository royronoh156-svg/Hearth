/**
 * Firestore Security Rules Adversarial Verification Suite ("Dirty Dozen")
 * Documents expected PERMISSION_DENIED outcomes for every invariant in security_spec.md.
 */

export interface SecurityTestCase {
  id: string;
  name: string;
  path: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  {
    id: 'DD-01',
    name: 'PII Leak via User Profile Read',
    path: '/users/uid_alice',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-02',
    name: 'Handle Enumeration via List on Usernames',
    path: '/usernames',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    name: 'Username Spoofing (claiming another uid)',
    path: '/usernames/alice_real',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      uid: 'uid_alice',
      username: 'alice_real',
      displayName: 'Alice',
      avatarKey: 'teal-1',
      bio: '',
    },
  },
  {
    id: 'DD-04',
    name: 'Shadow Field Injection on Profile Update',
    path: '/users/uid_alice',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: {
      displayName: 'Alice',
      isAdmin: true,
    },
  },
  {
    id: 'DD-05',
    name: 'Unverified Email Bypass on Username Claim',
    path: '/usernames/bob_unverified',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      uid: 'uid_bob',
      username: 'bob_unverified',
      displayName: 'Bob',
      avatarKey: 'teal-2',
      bio: '',
    },
  },
  {
    id: 'DD-06',
    name: 'Resource Poisoning via Oversized Conversation ID',
    path: `/conversations/${'a'.repeat(200)}`,
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      id: 'a'.repeat(200),
      type: 'group',
      title: 'Oversized',
    },
  },
  {
    id: 'DD-07',
    name: 'Unauthorized Message Read by Non-Member',
    path: '/conversations/dm_alice_bob/messages',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08',
    name: 'Message Sender Spoofing',
    path: '/conversations/dm_alice_bob/messages/msg_spoof',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      conversationId: 'dm_alice_bob',
      senderUid: 'uid_alice',
      senderUsername: 'alice',
      text: 'Spoofed message',
    },
  },
  {
    id: 'DD-09',
    name: 'Editing Another Member Message',
    path: '/conversations/dm_alice_bob/messages/msg_alice_1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: {
      text: 'Tampered text',
      isEdited: true,
    },
  },
  {
    id: 'DD-10',
    name: 'Terminal Unsent Message Tampering',
    path: '/conversations/dm_alice_bob/messages/msg_unsent',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: {
      text: 'Restored message',
      isDeleted: false,
    },
  },
  {
    id: 'DD-11',
    name: 'Inbox Unread Count Poisoning by Peer',
    path: '/users/uid_alice/chats/dm_alice_bob',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: {
      unreadCount: 999999,
      isPinned: true,
    },
  },
  {
    id: 'DD-12',
    name: 'Fake Past Timestamp Injection',
    path: '/conversations/dm_alice_bob/messages/msg_backdated',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      conversationId: 'dm_alice_bob',
      senderUid: 'uid_alice',
      senderUsername: 'alice',
      text: 'Backdated',
      createdAt: '2020-01-01T00:00:00Z',
    },
  },
];
