const express = require("express");
const { rateLimit } = require("express-rate-limit");

const {
  hashPassword,
  verifyPassword
} = require("./auth");

const {
  createSession,
  getSession,
  revokeSession,
  deleteExpiredSessions
} = require("./sessions");

const COOKIE_NAME = "placeback_session";

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/"
};

// Extract the session token from the request cookie.
function getSessionToken(req) {
  const cookies = (req.headers.cookie || "").split(";");

  for (const cookie of cookies) {
    const value = cookie.trim();

    if (value.startsWith(`${COOKIE_NAME}=`)) {
      return value.slice(COOKIE_NAME.length + 1);
    }
  }

  return null;
}

// Return only non-sensitive account information.
function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email
  };
}

function createAuthRouter(db) {
  const router = express.Router();

  // Limit repeated login attempts from the same IP address.
  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    message: {
      error: "Too many login attempts. Please try again later."
    }
  });

  // Limit automated account registration.
  const registerLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 5,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      error: "Too many registration attempts. Please try again later."
    }
  });

  // Limit concurrent password hashing operations.
  let activeRequests = 0;

  function limitAuthConcurrency(req, res, next) {
    if (activeRequests >= 2) {
      return res.status(429).json({
        error: "Too many authentication requests. Try again shortly."
      });
    }

    activeRequests++;

    let released = false;

    req.releaseAuthSlot = () => {
      if (!released) {
        released = true;
        activeRequests--;
      }
    };

    next();
  }

  router.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });

  // Register a new account.
  router.post("/register", registerLimiter, limitAuthConcurrency, async (req, res) => {
    try {
      const { name, email, password } = req.body || {};

      if (
        typeof name !== "string" ||
        typeof email !== "string" ||
        typeof password !== "string"
      ) {
        return res.status(400).json({
          error: "Name, email, and password are required."
        });
      }

      const cleanName = name.trim();
      const cleanEmail = email.trim().toLowerCase();

      if (!cleanName || cleanName.length > 100) {
        return res.status(400).json({
          error: "Enter a valid name."
        });
      }

      if (
        cleanEmail.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)
      ) {
        return res.status(400).json({
          error: "Enter a valid email address."
        });
      }

      if (
        password.length < 15 ||
        password.length > 128
      ) {
        return res.status(400).json({
          error: "Password must contain 15 to 128 characters."
        });
      }

      const { hash, salt } = await hashPassword(password);

      let result;

      try {
        result = db.prepare(`
          INSERT INTO users
            (name, email, password_hash, password_salt, created_at)
          VALUES (?, ?, ?, ?, ?)
        `).run(
          cleanName,
          cleanEmail,
          hash,
          salt,
          new Date().toISOString()
        );
      } catch (error) {
        if (/UNIQUE constraint failed/i.test(error.message)) {
          return res.status(409).json({
            error: "Unable to register with that email address."
          });
        }

        throw error;
      }

      const user = {
        id: Number(result.lastInsertRowid),
        name: cleanName,
        email: cleanEmail
      };

      return res.status(201).json({
        user: publicUser(user)
      });
    } finally {
      req.releaseAuthSlot();
    }
  });

  // Authenticate an existing account.
  router.post("/login", loginLimiter, limitAuthConcurrency, async (req, res) => {
    try {
      const { email, password } = req.body || {};

      if (
        typeof email !== "string" ||
        typeof password !== "string" ||
        email.length > 254 ||
        password.length > 128 ||
        !password.length
      ) {
        return res.status(400).json({
          error: "Enter a valid email and password."
        });
      }

      const user = db.prepare(`
        SELECT id, name, email, password_hash, password_salt
        FROM users
        WHERE email = ? COLLATE NOCASE
      `).get(email.trim().toLowerCase());

      // Perform password verification even for unknown accounts.
      const validPassword = await verifyPassword(
        password,
        user?.password_hash || "0".repeat(128),
        user?.password_salt || "0".repeat(32)
      );

      if (!user || !user.password_hash || !validPassword) {
        return res.status(401).json({
          error: "Invalid email or password."
        });
      }

      deleteExpiredSessions(db);

      // Revoke any previous session before creating a new one.
      revokeSession(db, getSessionToken(req));

      const session = createSession(db, user.id);

      res.cookie(COOKIE_NAME, session.token, {
        ...cookieOptions,
        expires: new Date(session.expiresAt)
      });

      return res.json({
        user: publicUser(user)
      });
    } finally {
      req.releaseAuthSlot();
    }
  });

  // Revoke the current session.
  router.post("/logout", (req, res) => {
    revokeSession(db, getSessionToken(req));

    res.clearCookie(COOKIE_NAME, cookieOptions);

    return res.status(204).send();
  });

  // Retrieve the currently authenticated account.
  router.get("/me", (req, res) => {
    const session = getSession(db, getSessionToken(req));

    if (!session) {
      return res.status(401).json({
        error: "Authentication required."
      });
    }

    const user = db.prepare(`
      SELECT id, name, email
      FROM users
      WHERE id = ?
    `).get(session.user_id);

    if (!user) {
      return res.status(401).json({
        error: "Authentication required."
      });
    }

    return res.json({
      user: publicUser(user)
    });
  });

  return router;
}

module.exports = {
  createAuthRouter,
  getSessionToken
};
