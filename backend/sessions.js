
const { randomBytes, createHash } = require("node:crypto");

const SESSION_TOKEN_LENGTH = 32;
const SESSION_DURATION_MS = 24 * 60 * 60 * 1000;

// Generate a cryptographically secure session token.
function generateSessionToken() {
  return randomBytes(SESSION_TOKEN_LENGTH).toString("hex");
}

// Hash the token before storing it in the database.
function hashSessionToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

// Check that a session token has the expected format.
function isValidSessionToken(token) {
  return typeof token === "string" &&
    /^[a-f0-9]{64}$/.test(token);
}

// Create a new session for an authenticated user.
function createSession(db, userId) {
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);

  const now = Date.now();
  const createdAt = new Date(now).toISOString();
  const expiresAt = new Date(
    now + SESSION_DURATION_MS
  ).toISOString();

  db.prepare(`
    INSERT INTO sessions
      (token_hash, user_id, created_at, expires_at)
    VALUES (?, ?, ?, ?)
  `).run(tokenHash, userId, createdAt, expiresAt);

  return {
    token,
    expiresAt
  };
}

// Find the authenticated user associated with a valid session.
function getSession(db, token) {
  if (!isValidSessionToken(token)) {
    return null;
  }

  const tokenHash = hashSessionToken(token);
  const now = new Date().toISOString();

  const session = db.prepare(`
    SELECT user_id, created_at, expires_at
    FROM sessions
    WHERE token_hash = ? AND expires_at > ?
  `).get(tokenHash, now);

  return session || null;
}

// Invalidate a session when a user logs out.
function revokeSession(db, token) {
  if (!isValidSessionToken(token)) {
    return false;
  }

  const tokenHash = hashSessionToken(token);

  const result = db.prepare(`
    DELETE FROM sessions
    WHERE token_hash = ?
  `).run(tokenHash);

  return Number(result.changes) > 0;
}

// Remove expired sessions from the database.
function deleteExpiredSessions(db) {
  const now = new Date().toISOString();

  const result = db.prepare(`
    DELETE FROM sessions
    WHERE expires_at <= ?
  `).run(now);

  return Number(result.changes);
}

module.exports = {
  generateSessionToken,
  hashSessionToken,
  createSession,
  getSession,
  revokeSession,
  deleteExpiredSessions
};
