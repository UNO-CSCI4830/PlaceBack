
const test = require("node:test");
const assert = require("node:assert/strict");

process.env.NODE_ENV = "test";

const { app, db } = require("./server");

let server;
let baseUrl;
let userA;
let userB;
let objectA;
let objectB;
let reminderA;
let reminderB;

// Send requests with an optional authenticated session.
async function request(path, options = {}, cookie = null) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "X-PlaceBack-Request": "1",
      ...(cookie ? { Cookie: cookie } : {}),
      ...(options.headers || {})
    }
  });

  const body = response.status === 204
    ? null
    : await response.json();

  return { response, body };
}

// Register and authenticate an independent test account.
async function createAccount(name, email) {
  const password = "Secure authorization test password 123!";

  const registered = await request("/api/register", {
    method: "POST",
    body: JSON.stringify({ name, email, password })
  });

  assert.equal(registered.response.status, 201);

  const login = await request("/api/login", {
    method: "POST",
    body: JSON.stringify({ email, password })
  });

  assert.equal(login.response.status, 200);

  const cookie = login.response.headers.get("set-cookie");

  assert.ok(cookie);

  return {
    id: registered.body.user.id,
    cookie: cookie.split(";")[0]
  };
}

// Create an object belonging to the supplied account.
async function createObject(user, name) {
  const { response, body } = await request(
    "/api/objects",
    {
      method: "POST",
      body: JSON.stringify({
        name,
        location: "Private test location",
        notes: "Private test notes",
        category: "General"
      })
    },
    user.cookie
  );

  assert.equal(response.status, 201);
  assert.equal(body.user_id, user.id);

  return body;
}

// Create a reminder belonging to the supplied account.
async function createReminder(user, object) {
  const { response, body } = await request(
    "/api/reminders",
    {
      method: "POST",
      body: JSON.stringify({
        object_id: object.id,
        due_at: new Date(
          Date.now() + 60 * 60 * 1000
        ).toISOString(),
        message: "Private test reminder"
      })
    },
    user.cookie
  );

  assert.equal(response.status, 201);
  assert.equal(body.user_id, user.id);

  return body;
}

// Prepare two independent authenticated accounts.
test.before(async () => {
  server = app.listen(0, "127.0.0.1");

  await new Promise(resolve => {
    server.once("listening", resolve);
  });

  baseUrl = `http://127.0.0.1:${server.address().port}`;

  userA = await createAccount(
    "Authorization User A",
    "authorization-a@example.com"
  );

  userB = await createAccount(
    "Authorization User B",
    "authorization-b@example.com"
  );

  assert.notEqual(userA.id, userB.id);

  objectA = await createObject(userA, "User A Controller");
  objectB = await createObject(userB, "User B Keys");

  reminderA = await createReminder(userA, objectA);
  reminderB = await createReminder(userB, objectB);
});

test.after(async () => {
  await new Promise(resolve => server.close(resolve));
  db.close();
});

test("reject unauthenticated object retrieval", async () => {
  const { response } = await request("/api/objects");

  assert.equal(response.status, 401);
});

test("reject unauthenticated object creation", async () => {
  const { response } = await request("/api/objects", {
    method: "POST",
    body: JSON.stringify({
      name: "Unauthorized object",
      location: "Unknown"
    })
  });

  assert.equal(response.status, 401);
});

test("reject unauthenticated reminder retrieval", async () => {
  const { response } = await request("/api/reminders");

  assert.equal(response.status, 401);
});

test("reject unauthenticated reminder creation", async () => {
  const { response } = await request("/api/reminders", {
    method: "POST",
    body: JSON.stringify({
      object_id: objectA.id,
      due_at: new Date(Date.now() + 60000).toISOString()
    })
  });

  assert.equal(response.status, 401);
});

test("reject unauthenticated reminder modification", async () => {
  const { response } = await request(
    `/api/reminders/${reminderA.id}`,
    {
      method: "PATCH",
      body: JSON.stringify({ completed: true })
    }
  );

  assert.equal(response.status, 401);
});

test("reject unauthenticated reminder deletion", async () => {
  const { response } = await request(
    `/api/reminders/${reminderA.id}`,
    { method: "DELETE" }
  );

  assert.equal(response.status, 401);
});

test("reject fabricated session cookies", async () => {
  const { response } = await request(
    "/api/objects",
    {},
    `placeback_session=${"0".repeat(64)}`
  );

  assert.equal(response.status, 401);
});

test("isolate saved objects between accounts", async () => {
  const a = await request("/api/objects", {}, userA.cookie);
  const b = await request("/api/objects", {}, userB.cookie);

  assert.equal(a.response.status, 200);
  assert.equal(b.response.status, 200);

  assert.deepEqual(a.body.map(item => item.id), [objectA.id]);
  assert.deepEqual(b.body.map(item => item.id), [objectB.id]);
});

test("prevent newly registered users from accessing legacy objects", async () => {
  const { response, body } = await request(
    "/api/objects",
    {},
    userA.cookie
  );

  assert.equal(response.status, 200);
  assert.ok(body.every(item => item.user_id === userA.id));
  assert.ok(body.every(item => item.user_id !== 1));

  const legacy = db.prepare(`
    SELECT COUNT(*) AS count
    FROM objects
    WHERE user_id = 1
  `).get();

  assert.ok(legacy.count > 0);
});

test("ignore client-supplied object ownership", async () => {
  const { response, body } = await request(
    "/api/objects",
    {
      method: "POST",
      body: JSON.stringify({
        name: "Ownership test object",
        location: "Test location",
        user_id: userB.id
      })
    },
    userA.cookie
  );

  assert.equal(response.status, 201);
  assert.equal(body.user_id, userA.id);
  assert.notEqual(body.user_id, userB.id);
});

test("isolate reminders between accounts", async () => {
  const a = await request("/api/reminders", {}, userA.cookie);
  const b = await request("/api/reminders", {}, userB.cookie);

  assert.equal(a.response.status, 200);
  assert.equal(b.response.status, 200);

  assert.deepEqual(a.body.map(item => item.id), [reminderA.id]);
  assert.deepEqual(b.body.map(item => item.id), [reminderB.id]);

  assert.equal(a.body[0].object.id, objectA.id);
  assert.equal(b.body[0].object.id, objectB.id);
});

test("reject reminders associated with another user's object", async () => {
  const { response } = await request(
    "/api/reminders",
    {
      method: "POST",
      body: JSON.stringify({
        object_id: objectA.id,
        due_at: new Date(Date.now() + 60000).toISOString()
      })
    },
    userB.cookie
  );

  assert.equal(response.status, 404);
});

test("reject modification of another user's reminder", async () => {
  const { response } = await request(
    `/api/reminders/${reminderA.id}`,
    {
      method: "PATCH",
      body: JSON.stringify({
        message: "Unauthorized modification",
        completed: true
      })
    },
    userB.cookie
  );

  assert.equal(response.status, 404);

  const stored = db.prepare(`
    SELECT message, completed
    FROM reminders
    WHERE id = ?
  `).get(reminderA.id);

  assert.equal(stored.message, reminderA.message);
  assert.equal(stored.completed, 0);
});

test("reject deletion of another user's reminder", async () => {
  const { response } = await request(
    `/api/reminders/${reminderA.id}`,
    { method: "DELETE" },
    userB.cookie
  );

  assert.equal(response.status, 404);

  const stored = db.prepare(`
    SELECT id FROM reminders WHERE id = ?
  `).get(reminderA.id);

  assert.ok(stored);
});

test("reject marking another user's reminder as read", async () => {
  const { response } = await request(
    `/api/reminders/${reminderA.id}/read`,
    { method: "POST" },
    userB.cookie
  );

  assert.equal(response.status, 404);

  const stored = db.prepare(`
    SELECT is_read FROM reminders WHERE id = ?
  `).get(reminderA.id);

  assert.equal(stored.is_read, 0);
});

test("isolate unread reminder counts between accounts", async () => {
  const past = new Date(Date.now() - 60000).toISOString();

  db.prepare(`
    UPDATE reminders
    SET due_at = ?
    WHERE id = ?
  `).run(past, reminderA.id);

  const a = await request(
    "/api/reminders/unread/count",
    {},
    userA.cookie
  );

  const b = await request(
    "/api/reminders/unread/count",
    {},
    userB.cookie
  );

  assert.equal(a.response.status, 200);
  assert.equal(b.response.status, 200);

  assert.equal(a.body.count, 1);
  assert.equal(b.body.count, 0);
});

test("restrict bulk read operations to the authenticated account", async () => {
  const past = new Date(Date.now() - 60000).toISOString();

  db.prepare(`
    UPDATE reminders
    SET due_at = ?
    WHERE id = ?
  `).run(past, reminderB.id);

  const before = await request(
    "/api/reminders/unread/count",
    {},
    userB.cookie
  );

  assert.equal(before.body.count, 1);

  const marked = await request(
    "/api/reminders/read-all",
    { method: "POST" },
    userB.cookie
  );

  assert.equal(marked.response.status, 204);

  const a = await request(
    "/api/reminders/unread/count",
    {},
    userA.cookie
  );

  const b = await request(
    "/api/reminders/unread/count",
    {},
    userB.cookie
  );

  assert.equal(a.body.count, 1);
  assert.equal(b.body.count, 0);
});

test("reject protected requests after logout", async () => {
  const logout = await request(
    "/api/logout",
    { method: "POST" },
    userB.cookie
  );

  assert.equal(logout.response.status, 204);

  const { response } = await request(
    "/api/objects",
    {},
    userB.cookie
  );

  assert.equal(response.status, 401);
});
