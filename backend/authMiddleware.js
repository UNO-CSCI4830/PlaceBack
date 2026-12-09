
const { getSession } = require("./sessions");
const { getSessionToken } = require("./authRoutes");

// Require a valid session before accessing protected resources.
function createRequireAuth(db) {
  return function requireAuth(req, res, next) {
    res.set("Cache-Control", "no-store");

    const token = getSessionToken(req);
    const session = getSession(db, token);

    if (!session) {
      return res.status(401).json({
        error: "Authentication required."
      });
    }

    const user = db.prepare(`
      SELECT id, name, email
      FROM users
      WHERE id = ?
        AND email IS NOT NULL
        AND password_hash IS NOT NULL
        AND password_salt IS NOT NULL
    `).get(session.user_id);

    if (!user) {
      return res.status(401).json({
        error: "Authentication required."
      });
    }

    // Make the authenticated user's identity available to the route.
    req.user = user;

    next();
  };
}

module.exports = {
  createRequireAuth
};
