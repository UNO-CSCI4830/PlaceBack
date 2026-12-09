
const test = require("node:test");
const assert = require("node:assert/strict");
const { DatabaseSync } = require("node:sqlite");

const {
  generateSessionToken,
  hashSessionToken,
  createSession,
  getSession,
  revokeSession,
  deleteExpiredSessions
} = require("./sessions");

// Create an isolated database for each test.
function createTestDatabase(t) {
  const db = new DatabaseSync(":memory:");

  t.after(() => db.close());

  db.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE users (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL
    );

    CREATE TABLE sessions (
      token_hash TEXT PRIMARY KEY NOT NULL,
      user_id INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      FOREIGN KEY (user_id)
        REFERENCES users(id) ON DELETE CASCADE
    );

    INSERT INTO users (id, name)
    VALUES (1, 'Test User'), (2, 'Second User');
  `);

  return db;
}

test("generate a valid session token", () => {
  const token = generateSessionToken();

  assert.equal(token.length, 64);
  assert.match(token, /^[a-f0-9]{64}$/);
});

test("generate unique session tokens", () => {
  const tokens = Array.from(
    { length: 100 },
    () => generateSessionToken()
  );

  assert.equal(new Set(tokens).size, 100);
});

test("generate a consistent session token hash", () => {
  const token = generateSessionToken();
  const hash = hashSessionToken(token);

  assert.equal(hash.length, 64);
  assert.match(hash, /^[a-f0-9]{64}$/);
  assert.equal(hash, hashSessionToken(token));
  assert.notEqual(hash, token);
});

test("create a session without storing the raw token", (t) => {
  const db = createTestDatabase(t);
  const session = createSession(db, 1);

  const stored = db.prepare(
    "SELECT * FROM sessions WHERE user_id = ?"
  ).get(1);

  assert.ok(stored);
  assert.equal(stored.token_hash, hashSessionToken(session.token));
  assert.notEqual(stored.token_hash, session.token);
  assert.equal(stored.user_id, 1);
  assert.equal(stored.expires_at, session.expiresAt);

  const duration =
    Date.parse(stored.expires_at) -
    Date.parse(stored.created_at);

  assert.equal(duration, 24 * 60 * 60 * 1000);
});

test("retrieve a valid session", (t) => {
  const db = createTestDatabase(t);
  const session = createSession(db, 1);

  const result = getSession(db, session.token);

  assert.ok(result);
  assert.equal(result.user_id, 1);
  assert.equal(result.expires_at, session.expiresAt);
});

test("reject unknown session tokens", (t) => {
  const db = createTestDatabase(t);

  assert.equal(
    getSession(db, generateSessionToken()),
    null
  );
});

test("reject malformed session tokens", (t) => {
  const db = createTestDatabase(t);

  const invalidTokens = [
    null,
    undefined,
    12345,
    "",
    "invalid-token",
    "g".repeat(64),
    "a".repeat(63),
    "a".repeat(65)
  ];

  for (const token of invalidTokens) {
    assert.equal(getSession(db, token), null);
    assert.equal(revokeSession(db, token), false);
  }
});

test("reject an expired session", (t) => {
  const db = createTestDatabase(t);
  const session = createSession(db, 1);

  db.prepare(`
    UPDATE sessions
    SET expires_at = ?
    WHERE token_hash = ?
  `).run(
    new Date(Date.now() - 1000).toISOString(),
    hashSessionToken(session.token)
  );

  assert.equal(getSession(db, session.token), null);
});

test("revoke an existing session", (t) => {
  const db = createTestDatabase(t);
  const session = createSession(db, 1);

  assert.ok(getSession(db, session.token));
  assert.equal(revokeSession(db, session.token), true);
  assert.equal(getSession(db, session.token), null);
  assert.equal(revokeSession(db, session.token), false);
});

test("reject revocation of an unknown session", (t) => {
  const db = createTestDatabase(t);

  assert.equal(
    revokeSession(db, generateSessionToken()),
    false
  );
});

test("delete expired sessions without deleting active sessions", (t) => {
  const db = createTestDatabase(t);

  const expired = createSession(db, 1);
  const active = createSession(db, 2);

  db.prepare(`
    UPDATE sessions
    SET expires_at = ?
    WHERE token_hash = ?
  `).run(
    new Date(Date.now() - 1000).toISOString(),
    hashSessionToken(expired.token)
  );

  assert.equal(deleteExpiredSessions(db), 1);
  assert.equal(getSession(db, expired.token), null);
  assert.ok(getSession(db, active.token));

  const count = db.prepare(
    "SELECT COUNT(*) AS count FROM sessions"
  ).get();

  assert.equal(count.count, 1);
});

test("maintain separate sessions for different users", (t) => {
  const db = createTestDatabase(t);

  const first = createSession(db, 1);
  const second = createSession(db, 2);

  assert.notEqual(first.token, second.token);
  assert.equal(getSession(db, first.token).user_id, 1);
  assert.equal(getSession(db, second.token).user_id, 2);

  revokeSession(db, first.token);

  assert.equal(getSession(db, first.token), null);
  assert.ok(getSession(db, second.token));
});

test("reject sessions for nonexistent users", (t) => {
  const db = createTestDatabase(t);

  assert.throws(
    () => createSession(db, 999),
    /FOREIGN KEY constraint failed/i
  );
});

test("delete associated sessions when a user is deleted", (t) => {
  const db = createTestDatabase(t);

  const first = createSession(db, 1);
  const second = createSession(db, 2);

  db.prepare("DELETE FROM users WHERE id = ?").run(1);

  assert.equal(getSession(db, first.token), null);
  assert.ok(getSession(db, second.token));
});
