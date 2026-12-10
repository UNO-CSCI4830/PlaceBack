const express = require("express");
const path = require("path");
const fs = require("fs");
const os = require("node:os");
const crypto = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");
const { createAuthRouter } = require("./authRoutes");
const { createRequireAuth } = require("./authMiddleware");

const app = express();
const PORT = process.env.PORT || 3000;
const LEGACY_USER_ID = 1;

const ALLOWED_IMAGE_TYPES = {
  "image/png": ".png",
  "image/jpeg": ".jpg",
  "image/webp": ".webp",
  "image/gif": ".gif"
};
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

const ALLOWED_ORIGINS = new Set(
  (
    process.env.ALLOWED_ORIGINS ||
    (
      process.env.NODE_ENV === "production"
        ? ""
        : "http://localhost:5173,http://127.0.0.1:5173"
    )
  )
    .split(",")
    .map(origin => origin.trim())
    .filter(Boolean)
);


app.use((req, res, next) => {
  const origin = req.get("Origin");

  res.vary("Origin");

  if (origin) {
    if (!ALLOWED_ORIGINS.has(origin)) {
      return res.status(403).json({
        error: "Request origin is not allowed."
      });
    }

    res.header("Access-Control-Allow-Origin", origin);
    res.header("Access-Control-Allow-Credentials", "true");
  }

  res.header(
    "Access-Control-Allow-Headers",
    "Content-Type, X-PlaceBack-Request"
  );

  res.header(
    "Access-Control-Allow-Methods",
    "GET, POST, PATCH, DELETE, OPTIONS"
  );

  if (req.method === "OPTIONS") {
    return res.sendStatus(204);
  }

  next();
});


app.use((req, res, next) => {
  const safeMethods = ["GET", "HEAD", "OPTIONS"];

  if (safeMethods.includes(req.method)) {
    return next();
  }

  if (req.get("X-PlaceBack-Request") !== "1") {
    return res.status(403).json({
      error: "Required request header is missing."
    });
  }

  next();
});

app.use(express.json({ limit: "6mb" }));

const dataDir = path.join(__dirname, "data");
const isTest = process.env.NODE_ENV === "test";
const uploadsDir = isTest
  ? fs.mkdtempSync(path.join(os.tmpdir(), "placeback-uploads-"))
  : path.join(__dirname, "uploads");

fs.mkdirSync(uploadsDir, { recursive: true });

if (!isTest) {
  fs.mkdirSync(dataDir, { recursive: true });
}

app.use("/uploads", express.static(uploadsDir));

const db = new DatabaseSync(
  isTest ? ":memory:" : path.join(dataDir, "placeback.sqlite")
);

db.exec("PRAGMA foreign_keys = ON;");
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT,
    password_hash TEXT,
    password_salt TEXT,
    created_at TEXT
  );
  CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  user_id INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  FOREIGN KEY (user_id)
    REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS objects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    location TEXT NOT NULL,
    notes TEXT,
    category TEXT,
    emoji TEXT,
    image_path TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS reminders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    object_id INTEGER NOT NULL,
    message TEXT,
    due_at TEXT NOT NULL,
    timezone TEXT,
    completed INTEGER NOT NULL DEFAULT 0,
    triggered_at TEXT,
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (object_id) REFERENCES objects(id) ON DELETE CASCADE
  );
`);


const userColumns = db.prepare("PRAGMA table_info(users)").all();
const existingColumns = new Set(userColumns.map(column => column.name));

const authColumns = {
  email: "TEXT",
  password_hash: "TEXT",
  password_salt: "TEXT",
  created_at: "TEXT"
};

for (const [column, type] of Object.entries(authColumns)) {
  if (!existingColumns.has(column)) {
    db.exec(`ALTER TABLE users ADD COLUMN ${column} ${type}`);
  }
}


const objectColumns = db.prepare("PRAGMA table_info(objects)").all();
const existingObjectColumns = new Set(objectColumns.map(column => column.name));

if (!existingObjectColumns.has("image_path")) {
  db.exec("ALTER TABLE objects ADD COLUMN image_path TEXT");
}


db.exec(`
  CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email
    ON users(email COLLATE NOCASE);

  CREATE INDEX IF NOT EXISTS idx_sessions_user_id
    ON sessions(user_id);

  CREATE INDEX IF NOT EXISTS idx_sessions_expires_at
    ON sessions(expires_at);
`);

const insertUser = db.prepare("INSERT OR IGNORE INTO users (id, name) VALUES (?, ?)");
insertUser.run(LEGACY_USER_ID, "PlaceBack User");

const objectCount = db.prepare("SELECT COUNT(*) AS count FROM objects WHERE user_id = ?").get(LEGACY_USER_ID);
if (objectCount.count === 0) {
  const seed = db.prepare(`INSERT INTO objects
    (user_id, name, location, notes, category, emoji, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)`);
  const now = new Date().toISOString();
  seed.run(LEGACY_USER_ID, "Nintendo Switch", "Bedroom closet", "Put here so I remember where I stored it.", "Electronics", "🎮", now);
  seed.run(LEGACY_USER_ID, "Spare Keys", "Desk drawer", "Backup keys for the house.", "Keys", "🔑", now);
  seed.run(LEGACY_USER_ID, "PS5 Controller", "TV stand", "Kept here when I'm not using it.", "Electronics", "🎮", now);
}


app.use("/api", createAuthRouter(db));


const requireAuth = createRequireAuth(db);

app.use("/api/objects", requireAuth);
app.use("/api/reminders", requireAuth);

function saveImageDataUrl(imageData) {
  if (typeof imageData !== "string") {
    return { error: "Invalid image payload." };
  }

  const match = /^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/.exec(
    imageData.trim()
  );

  if (!match) {
    return { error: "Unsupported or malformed image format." };
  }

  const [, mimeType, base64Payload] = match;
  const ext = ALLOWED_IMAGE_TYPES[mimeType];
  const buffer = Buffer.from(base64Payload, "base64");

  if (!buffer.length || buffer.length > MAX_IMAGE_BYTES) {
    return { error: "Image must be between 1 byte and 4 MB." };
  }

  const filename = `${crypto.randomUUID()}${ext}`;
  const fullPath = path.join(uploadsDir, filename);
  fs.writeFileSync(fullPath, buffer);

  return { imagePath: `/uploads/${filename}` };
}

function deleteUploadedFile(imagePath) {
  if (typeof imagePath !== "string" || !imagePath.startsWith("/uploads/")) {
    return;
  }

  const safeName = path.basename(imagePath);
  const fullPath = path.join(uploadsDir, safeName);

  if (!fullPath.startsWith(path.resolve(uploadsDir) + path.sep)) {
    return;
  }

  try {
    fs.unlinkSync(fullPath);
  } catch (err) {
    if (err.code !== "ENOENT") {
      throw err;
    }
  }
}

function parseReminderDate(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function markDueReminders(userId) {
  const now = new Date().toISOString();

  if (userId === undefined || userId === null) {
    db.prepare(`UPDATE reminders
      SET triggered_at = ?,
          is_read = CASE WHEN is_read = 0 THEN 0 ELSE is_read END
      WHERE completed = 0
        AND triggered_at IS NULL
        AND due_at <= ?`)
      .run(now, now);
    return;
  }

  db.prepare(`UPDATE reminders
    SET triggered_at = ?,
        is_read = CASE WHEN is_read = 0 THEN 0 ELSE is_read END
    WHERE user_id = ?
      AND completed = 0
      AND triggered_at IS NULL
      AND due_at <= ?`)
    .run(now, userId, now);
}

function getObject(objectId, userId) {
  return db.prepare(`
    SELECT * FROM objects
    WHERE id = ? AND user_id = ?
  `).get(objectId, userId);
}

function reminderRow(row, userId) {
  if (!row) return null;

  const object = getObject(row.object_id, userId);

  return {
    ...row,
    completed: Boolean(row.completed),
    is_read: Boolean(row.is_read),
    object
  };
}

app.get("/api/objects", (req, res) => {
  const rows = db.prepare(`
    SELECT * FROM objects
    WHERE user_id = ?
    ORDER BY id DESC
  `).all(req.user.id);

  res.json(rows);
});

app.post("/api/objects", (req, res) => {
  const {
    name,
    location,
    notes = "",
    category = "General",
    emoji = "📦",
    image_data
  } = req.body || {};

  if (
    typeof name !== "string" ||
    typeof location !== "string" ||
    typeof notes !== "string" ||
    typeof category !== "string" ||
    typeof emoji !== "string" ||
    !name.trim() ||
    !location.trim()
  ) {
    return res.status(400).json({
      error: "Valid object name and location are required."
    });
  }

  let imagePath = null;
  if (image_data !== undefined && image_data !== null && image_data !== "") {
    const saved = saveImageDataUrl(image_data);
    if (saved.error) {
      return res.status(400).json({ error: saved.error });
    }
    imagePath = saved.imagePath;
  }

  const now = new Date().toISOString();

  const result = db.prepare(`
    INSERT INTO objects
      (user_id, name, location, notes, category, emoji, image_path, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    req.user.id,
    name.trim(),
    location.trim(),
    notes.trim(),
    category.trim(),
    emoji,
    imagePath,
    now
  );

  const object = getObject(
    Number(result.lastInsertRowid),
    req.user.id
  );

  res.status(201).json(object);
});


app.patch("/api/objects/:id", (req, res) => {
  const userId = req.user.id;
  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return res.status(400).json({
      error: "Invalid object ID."
    });
  }

  const existing = getObject(id, userId);

  if (!existing) {
    return res.status(404).json({
      error: "Saved object not found."
    });
  }

  const {
    name = existing.name,
    location = existing.location,
    notes = existing.notes ?? "",
    category = existing.category ?? "General",
    emoji = existing.emoji ?? "📦",
    image_data,
    remove_image = false
  } = req.body || {};

  if (
    typeof name !== "string" ||
    typeof location !== "string" ||
    typeof notes !== "string" ||
    typeof category !== "string" ||
    typeof emoji !== "string" ||
    !name.trim() ||
    !location.trim()
  ) {
    return res.status(400).json({
      error: "Valid object name and location are required."
    });
  }

  let nextImagePath = existing.image_path ?? null;
  let oldImageToDelete = null;

  if (image_data !== undefined && image_data !== null && image_data !== "") {
    const saved = saveImageDataUrl(image_data);
    if (saved.error) {
      return res.status(400).json({ error: saved.error });
    }
    if (existing.image_path) {
      oldImageToDelete = existing.image_path;
    }
    nextImagePath = saved.imagePath;
  } else if (remove_image) {
    if (existing.image_path) {
      oldImageToDelete = existing.image_path;
    }
    nextImagePath = null;
  }

  db.prepare(`
    UPDATE objects
    SET name = ?, location = ?, notes = ?,
        category = ?, emoji = ?, image_path = ?
    WHERE id = ? AND user_id = ?
  `).run(
    name.trim(),
    location.trim(),
    notes.trim(),
    category.trim(),
    emoji,
    nextImagePath,
    id,
    userId
  );

  if (oldImageToDelete) {
    deleteUploadedFile(oldImageToDelete);
  }

  return res.json(getObject(id, userId));
});


app.delete("/api/objects/:id", (req, res) => {
  const userId = req.user.id;
  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id <= 0) {
    return res.status(400).json({
      error: "Invalid object ID."
    });
  }

  const existing = getObject(id, userId);
  if (!existing) {
    return res.status(404).json({
      error: "Saved object not found."
    });
  }

  db.prepare(`
    DELETE FROM objects
    WHERE id = ? AND user_id = ?
  `).run(id, userId);

  if (existing.image_path) {
    deleteUploadedFile(existing.image_path);
  }

  return res.status(204).send();
});

app.get("/api/reminders", (req, res) => {
  const userId = req.user.id;

  markDueReminders(userId);

  const rows = db.prepare(`
    SELECT * FROM reminders
    WHERE user_id = ?
    ORDER BY due_at ASC
  `).all(userId);

  res.json(rows.map(row => reminderRow(row, userId)));
});

app.post("/api/reminders", (req, res) => {
  const userId = req.user.id;

  const {
    object_id,
    due_at,
    message = "",
    timezone = ""
  } = req.body || {};

  const object = getObject(Number(object_id), userId);

  if (!object) {
    return res.status(404).json({
      error: "Saved object not found."
    });
  }

  const dueDate = parseReminderDate(due_at);

  if (!dueDate) {
    return res.status(400).json({
      error: "Choose a valid date and time."
    });
  }

  if (dueDate.getTime() <= Date.now()) {
    return res.status(400).json({
      error: "Reminder time must be in the future."
    });
  }

  const now = new Date().toISOString();

  const result = db.prepare(`
    INSERT INTO reminders
      (user_id, object_id, message, due_at, timezone,
       completed, triggered_at, is_read, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, 0, NULL, 0, ?, ?)
  `).run(
    userId,
    object.id,
    String(message).trim(),
    dueDate.toISOString(),
    String(timezone).slice(0, 100),
    now,
    now
  );

  const row = db.prepare(`
    SELECT * FROM reminders
    WHERE id = ? AND user_id = ?
  `).get(Number(result.lastInsertRowid), userId);

  res.status(201).json(reminderRow(row, userId));
});

app.patch("/api/reminders/:id", (req, res) => {
  const userId = req.user.id;
  const id = Number(req.params.id);
  const existing = db.prepare("SELECT * FROM reminders WHERE id = ? AND user_id = ?").get(id, userId);
  if (!existing) return res.status(404).json({ error: "Reminder not found." });

  const allowed = Object.prototype.hasOwnProperty;
  let dueAt = existing.due_at;
  let message = existing.message;
  let timezone = existing.timezone;
  let completed = existing.completed;
  let isRead = existing.is_read;

  if (allowed.call(req.body, "due_at")) {
    const dueDate = parseReminderDate(req.body.due_at);
    if (!dueDate) return res.status(400).json({ error: "Choose a valid date and time." });
    if (dueDate.getTime() <= Date.now()) {
      return res.status(400).json({ error: "Reminder time must be in the future." });
    }
    dueAt = dueDate.toISOString();
  }
  if (allowed.call(req.body, "message")) message = String(req.body.message).trim();
  if (allowed.call(req.body, "timezone")) timezone = String(req.body.timezone).slice(0, 100);
  if (allowed.call(req.body, "completed")) completed = req.body.completed ? 1 : 0;
  if (allowed.call(req.body, "is_read")) isRead = req.body.is_read ? 1 : 0;

  const triggeredAt = completed ? existing.triggered_at : (dueAt !== existing.due_at ? null : existing.triggered_at);
  const now = new Date().toISOString();
  db.prepare(`UPDATE reminders SET message = ?, due_at = ?, timezone = ?, completed = ?,
    is_read = ?, triggered_at = ?, updated_at = ? WHERE id = ? AND user_id = ?`)
    .run(message, dueAt, timezone, completed, isRead, triggeredAt, now, id, userId);
  const row = db.prepare(`
  SELECT * FROM reminders
  WHERE id = ? AND user_id = ?
`).get(id, userId);

res.json(reminderRow(row, userId));
});

app.delete("/api/reminders/:id", (req, res) => {
  const result = db.prepare(`
    DELETE FROM reminders
    WHERE id = ? AND user_id = ?
  `).run(Number(req.params.id), req.user.id);

  if (result.changes === 0) {
    return res.status(404).json({
      error: "Reminder not found."
    });
  }

  res.status(204).send();
});

app.get("/api/reminders/unread/count", (req, res) => {
  const userId = req.user.id;

  markDueReminders(userId);

  const row = db.prepare(`
    SELECT COUNT(*) AS count
    FROM reminders
    WHERE user_id = ?
      AND is_read = 0
      AND triggered_at IS NOT NULL
      AND completed = 0
  `).get(userId);

  res.json({ count: row.count });
});

app.post("/api/reminders/:id/read", (req, res) => {
  const result = db.prepare(`
    UPDATE reminders
    SET is_read = 1, updated_at = ?
    WHERE id = ? AND user_id = ?
  `).run(
    new Date().toISOString(),
    Number(req.params.id),
    req.user.id
  );

  if (result.changes === 0) {
    return res.status(404).json({
      error: "Reminder not found."
    });
  }

  res.status(204).send();
});

app.post("/api/reminders/read-all", (req, res) => {
  db.prepare(`
    UPDATE reminders
    SET is_read = 1, updated_at = ?
    WHERE user_id = ?
      AND triggered_at IS NOT NULL
  `).run(
    new Date().toISOString(),
    req.user.id
  );

  res.status(204).send();
});

app.get("/api/health", (req, res) => res.json({ ok: true }));

if (require.main === module) {
  setInterval(() => {
    const users = db.prepare("SELECT id FROM users").all();
    users.forEach(({ id }) => markDueReminders(id));
  }, 30 * 1000);
  app.listen(PORT, () => {
    console.log(`PlaceBack backend running at http://localhost:${PORT}`);
  });
}

module.exports = { app, db };