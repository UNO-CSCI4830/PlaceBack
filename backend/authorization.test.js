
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

test("allow users to update their own objects", async () => {
  const object = await createObject(userA, "Editable object");

  const { response, body } = await request(
    `/api/objects/${object.id}`,
    {
      method: "PATCH",
      body: JSON.stringify({
        name: "Updated object",
        location: "Bedroom"
      })
    },
    userA.cookie
  );

  assert.equal(response.status, 200);
  assert.equal(body.name, "Updated object");
  assert.equal(body.location, "Bedroom");
  assert.equal(body.user_id, userA.id);

  const stored = db.prepare(
    "SELECT * FROM objects WHERE id = ?"
  ).get(object.id);

  assert.equal(stored.name, "Updated object");
  assert.equal(stored.location, "Bedroom");
});

test("preserve omitted fields during partial object updates", async () => {
  const object = await createObject(userA, "Partial update object");

  const { response, body } = await request(
    `/api/objects/${object.id}`,
    {
      method: "PATCH",
      body: JSON.stringify({
        location: "Garage"
      })
    },
    userA.cookie
  );

  assert.equal(response.status, 200);
  assert.equal(body.location, "Garage");
  assert.equal(body.name, object.name);
  assert.equal(body.notes, object.notes);
  assert.equal(body.category, object.category);
  assert.equal(body.emoji, object.emoji);
  assert.equal(body.created_at, object.created_at);
});

test("reject invalid object updates", async () => {
  const object = await createObject(userA, "Validation object");

  for (const update of [
    { name: "" },
    { location: "   " },
    { name: 123 },
    { notes: null },
    { category: [] },
    { emoji: {} }
  ]) {
    const { response } = await request(
      `/api/objects/${object.id}`,
      {
        method: "PATCH",
        body: JSON.stringify(update)
      },
      userA.cookie
    );

    assert.equal(response.status, 400);
  }

  const stored = db.prepare(
    "SELECT * FROM objects WHERE id = ?"
  ).get(object.id);

  assert.equal(stored.name, object.name);
  assert.equal(stored.location, object.location);
  assert.equal(stored.notes, object.notes);
});

test("reject unauthenticated object updates", async () => {
  const { response } = await request(
    `/api/objects/${objectA.id}`,
    {
      method: "PATCH",
      body: JSON.stringify({
        name: "Unauthorized update"
      })
    }
  );

  assert.equal(response.status, 401);
});

test("reject updates to another user's object", async () => {
  const { response } = await request(
    `/api/objects/${objectA.id}`,
    {
      method: "PATCH",
      body: JSON.stringify({
        name: "Unauthorized update"
      })
    },
    userB.cookie
  );

  assert.equal(response.status, 404);

  const stored = db.prepare(
    "SELECT * FROM objects WHERE id = ?"
  ).get(objectA.id);

  assert.equal(stored.name, objectA.name);
});

test("ignore client-supplied ownership changes during updates", async () => {
  const object = await createObject(userA, "Ownership update object");

  const { response, body } = await request(
    `/api/objects/${object.id}`,
    {
      method: "PATCH",
      body: JSON.stringify({
        name: "Updated ownership object",
        user_id: userB.id
      })
    },
    userA.cookie
  );

  assert.equal(response.status, 200);
  assert.equal(body.name, "Updated ownership object");
  assert.equal(body.user_id, userA.id);

  const stored = db.prepare(
    "SELECT user_id FROM objects WHERE id = ?"
  ).get(object.id);

  assert.equal(stored.user_id, userA.id);
});

test("allow users to delete their own objects", async () => {
  const object = await createObject(userA, "Deletable object");

  const { response } = await request(
    `/api/objects/${object.id}`,
    { method: "DELETE" },
    userA.cookie
  );

  assert.equal(response.status, 204);

  const stored = db.prepare(
    "SELECT * FROM objects WHERE id = ?"
  ).get(object.id);

  assert.equal(stored, undefined);

  const objects = await request(
    "/api/objects",
    {},
    userA.cookie
  );

  assert.equal(objects.response.status, 200);
  assert.ok(!objects.body.some(item => item.id === object.id));
});

test("reject unauthenticated object deletion", async () => {
  const { response } = await request(
    `/api/objects/${objectA.id}`,
    { method: "DELETE" }
  );

  assert.equal(response.status, 401);

  const stored = db.prepare(
    "SELECT id FROM objects WHERE id = ?"
  ).get(objectA.id);

  assert.ok(stored);
});

test("reject deletion of another user's object", async () => {
  const { response } = await request(
    `/api/objects/${objectA.id}`,
    { method: "DELETE" },
    userB.cookie
  );

  assert.equal(response.status, 404);

  const stored = db.prepare(
    "SELECT id FROM objects WHERE id = ?"
  ).get(objectA.id);

  assert.ok(stored);
});

test("delete associated reminders when an object is deleted", async () => {
  const object = await createObject(userA, "Cascade deletion object");
  const reminder = await createReminder(userA, object);

  const { response } = await request(
    `/api/objects/${object.id}`,
    { method: "DELETE" },
    userA.cookie
  );

  assert.equal(response.status, 204);

  const storedObject = db.prepare(
    "SELECT id FROM objects WHERE id = ?"
  ).get(object.id);

  const storedReminder = db.prepare(
    "SELECT id FROM reminders WHERE id = ?"
  ).get(reminder.id);

  assert.equal(storedObject, undefined);
  assert.equal(storedReminder, undefined);
});

test("preserve unrelated records during object deletion", async () => {
  const object = await createObject(userA, "Temporary object");
  await createReminder(userA, object);

  const { response } = await request(
    `/api/objects/${object.id}`,
    { method: "DELETE" },
    userA.cookie
  );

  assert.equal(response.status, 204);

  for (const id of [objectA.id, objectB.id]) {
    const stored = db.prepare(
      "SELECT id FROM objects WHERE id = ?"
    ).get(id);

    assert.ok(stored);
  }

  for (const id of [reminderA.id, reminderB.id]) {
    const stored = db.prepare(
      "SELECT id FROM reminders WHERE id = ?"
    ).get(id);

    assert.ok(stored);
  }
});

test("reject invalid object IDs", async () => {
  for (const id of ["invalid", "0", "-1", "1.5", "9007199254740992"]) {
    const updated = await request(
      `/api/objects/${id}`,
      {
        method: "PATCH",
        body: JSON.stringify({ name: "Invalid update" })
      },
      userA.cookie
    );

    assert.equal(updated.response.status, 400);

    const deleted = await request(
      `/api/objects/${id}`,
      { method: "DELETE" },
      userA.cookie
    );

    assert.equal(deleted.response.status, 400);
  }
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
