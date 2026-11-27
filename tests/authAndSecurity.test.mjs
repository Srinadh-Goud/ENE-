import assert from 'node:assert/strict';
import test from 'node:test';
import { WebSocket } from 'ws';
import { SlidingWindowRateLimiter } from '../server/auth/guestRateLimiter.mjs';
import { AuthError, extractBearerToken } from '../server/auth/supabaseServer.mjs';
import { createAppServer } from '../server/index.mjs';
import { resolveAuthenticatedMemory } from '../src/auth/accountApi.ts';
import { createInitialMemoryState } from '../src/storage/learnerMemory.ts';

test('SlidingWindowRateLimiter enforces guest limits and isolates keys', () => {
  const limiter = new SlidingWindowRateLimiter({ maxRequests: 2, windowMs: 60_000 });
  assert.equal(limiter.checkAndConsume('ip-1', 1000).allowed, true);
  assert.equal(limiter.checkAndConsume('ip-1', 2000).allowed, true);
  const blocked = limiter.checkAndConsume('ip-1', 3000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds > 0);
  // Different IP remains allowed
  assert.equal(limiter.checkAndConsume('ip-2', 3000).allowed, true);
  // Window expiry restores quota
  assert.equal(limiter.checkAndConsume('ip-1', 62_000).allowed, true);
});

test('extractBearerToken parses valid Authorization headers safely', () => {
  assert.equal(extractBearerToken('Bearer abc.def.ghi'), 'abc.def.ghi');
  assert.equal(extractBearerToken('bearer token-123'), 'token-123');
  assert.equal(extractBearerToken('Basic xyz'), null);
  assert.equal(extractBearerToken(undefined), null);
});

test('Protected HTTP endpoints reject unauthenticated requests and isolate user data', async () => {
  const userRecords = new Map();

  const fakeAuth = {
    env: {
      authConfigured: true,
      googleOAuthConfigured: false,
      adminConfigured: true,
      guestMaxSessionsPerHour: 2,
      guestMaxSessionSeconds: 60,
    },
    verifyToken: async (token) => {
      if (token === 'token-alice') {
        return { user: { id: 'user-alice', email: 'alice@example.com', email_confirmed_at: '2026-11-28' }, userClient: 'alice' };
      }
      if (token === 'token-bob') {
        return { user: { id: 'user-bob', email: 'bob@example.com', email_confirmed_at: '2026-11-28' }, userClient: 'bob' };
      }
      throw new AuthError(401, 'INVALID_TOKEN', 'Invalid token');
    },
    getProfile: async (userIdClient, userId) => {
      assert.equal(userIdClient, userId === 'user-alice' ? 'alice' : 'bob');
      return userRecords.get(userId) ?? null;
    },
    upsertProfile: async (_client, userId, payload) => {
      userRecords.set(userId, payload);
      return payload;
    },
    listSessions: async () => [],
    saveSession: async () => ({ saved: true }),
    deleteSession: async () => ({ deleted: true }),
    deleteAllSessions: async () => ({ deleted: true }),
    deleteAccount: async (_client, userId) => {
      userRecords.delete(userId);
      return { dataDeleted: true, authUserDeleted: true, message: 'Deleted' };
    },
  };

  const srv = await createAppServer({ port: 0, authHelper: fakeAuth });
  try {
    // Unauthenticated requests fail with 401
    const unauth = await fetch(`http://127.0.0.1:${srv.port}/api/profile`);
    assert.equal(unauth.status, 401);

    // Alice writes her profile
    const putAlice = await fetch(`http://127.0.0.1:${srv.port}/api/profile`, {
      method: 'PUT',
      headers: {
        Authorization: 'Bearer token-alice',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ profile: { learnerName: 'Alice' }, onboardingCompleted: true }),
    });
    assert.equal(putAlice.status, 200);

    // Bob cannot see Alice's profile
    const getBob = await fetch(`http://127.0.0.1:${srv.port}/api/profile`, {
      headers: { Authorization: 'Bearer token-bob' },
    });
    assert.equal(getBob.status, 200);
    const bobBody = await getBob.json();
    assert.equal(bobBody.profileData, null);

    // Alice can read her own profile
    const getAlice = await fetch(`http://127.0.0.1:${srv.port}/api/profile`, {
      headers: { Authorization: 'Bearer token-alice' },
    });
    assert.equal(getAlice.status, 200);
    const aliceBody = await getAlice.json();
    assert.equal(aliceBody.profileData.profile.learnerName, 'Alice');

    // WebSocket authenticated mode rejects invalid token
    await new Promise((resolve, reject) => {
      const ws = new WebSocket(`ws://127.0.0.1:${srv.port}/ws/live`);
      ws.on('open', () => {
        ws.send(JSON.stringify({ type: 'start', mode: 'authenticated', authToken: 'bad-token' }));
      });
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'error') {
          assert.equal(msg.code, 'INVALID_TOKEN');
          ws.close();
          resolve();
        }
      });
      ws.on('error', reject);
    });
  } finally {
    await srv.closeAll();
  }
});

test('resolveAuthenticatedMemory skips onboarding for returning users and carries over guest preferences for new users', () => {
  const guest = createInitialMemoryState();
  guest.profile.learnerName = 'GuestName';
  guest.profile.nativeLanguage = 'Hindi';
  guest.profile.tutorId = 'alex';

  // Returning user ignores guest overrides and preserves remote onboardingCompleted=true
  const returning = resolveAuthenticatedMemory(
    guest,
    {
      profile: {
        ...guest.profile,
        learnerName: 'ReturningUser',
        tutorId: 'sofia',
      },
      onboardingCompleted: true,
      transcriptConsent: false,
      observations: ['2026-11-27 with Sofia: "Hello"'],
    },
    []
  );
  assert.equal(returning.shouldSyncCarryover, false);
  assert.equal(returning.memory.onboardingCompleted, true);
  assert.equal(returning.memory.profile.learnerName, 'ReturningUser');
  assert.equal(returning.memory.profile.tutorId, 'sofia');
  assert.equal(returning.memory.transcriptConsent, false);

  // New user carries over guest preferences
  const newUser = resolveAuthenticatedMemory(guest, null, []);
  assert.equal(newUser.shouldSyncCarryover, true);
  assert.equal(newUser.memory.profile.learnerName, 'GuestName');
  assert.equal(newUser.memory.profile.nativeLanguage, 'Hindi');
  assert.equal(newUser.memory.profile.tutorId, 'alex');
});
