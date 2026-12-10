const test = require("node:test");
const assert = require("node:assert/strict");

process.env.NODE_ENV = "test";

const { app, db } = require("./server");


let server;
let baseUrl;
let sessionCookie;
let testObject;

const testUser = {
  name: "Reminder Test User",
  email: "reminder-test@example.com",
  password: "Secure reminder test password 123!"
};


async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "X-PlaceBack-Request": "1",
      ...(sessionCookie ? { Cookie: sessionCookie } : {}),
      ...(options.headers || {})
    }
  });

  const body = response.status === 204
    ? null
    : await response.json();

  return { response, body };
}


test.before(async () => {
  server = app.listen(0, "127.0.0.1");

  await new Promise((resolve) => {
    server.once("listening", resolve);
  });

  baseUrl = `http://127.0.0.1:${server.address().port}`;

  // Register a dedicated account for reminder testing.
  const registered = await request("/api/register", {
    method: "POST",
    body: JSON.stringify(testUser)
  });

  assert.equal(registered.response.status, 201);

  // Authenticate the test account.
  const login = await request("/api/login", {
    method: "POST",
    body: JSON.stringify({
      email: testUser.email,
      password: testUser.password
    })
  });

  assert.equal(login.response.status, 200);

  const cookie = login.response.headers.get("set-cookie");

  assert.ok(cookie);

  sessionCookie = cookie.split(";")[0];

  // Create an object for the reminder tests.
  const created = await request("/api/objects", {
    method: "POST",
    body: JSON.stringify({
      name: "Test Controller",
      location: "Living room",
      notes: "Created for reminder testing.",
      category: "Electronics",
      emoji: "🎮"
    })
  });

  assert.equal(created.response.status, 201);

  testObject = created.body;

  // Verify that the object belongs to the authenticated user.
  assert.equal(testObject.user_id, registered.body.user.id);
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
});

async function firstObject() {
  const { response, body } = await request("/api/objects");

  assert.equal(response.status, 200);

  const object = body.find(item => item.id === testObject.id);

  assert.ok(object, "The authenticated user's test object was not found.");

  return object;
}

test("create, edit, complete, and delete a reminder", async () => {
  const object = await firstObject();
  const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();

  const created = await request("/api/reminders", {
    method: "POST",
    body: JSON.stringify({ object_id: object.id, due_at: future, message: "Check the controller" }),
  });
  assert.equal(created.response.status, 201);
  assert.equal(created.body.object.id, object.id);

  const editedTime = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
  const edited = await request(`/api/reminders/${created.body.id}`, {
    method: "PATCH",
    body: JSON.stringify({ due_at: editedTime, message: "Updated message" }),
  });
  assert.equal(edited.response.status, 200);
  assert.equal(edited.body.message, "Updated message");
  assert.equal(edited.body.due_at, editedTime);

  const completed = await request(`/api/reminders/${created.body.id}`, {
    method: "PATCH",
    body: JSON.stringify({ completed: true }),
  });
  assert.equal(completed.body.completed, true);

  const deleted = await request(`/api/reminders/${created.body.id}`, { method: "DELETE" });
  assert.equal(deleted.response.status, 204);
});

test("reject reminders in the past and unknown objects", async () => {
  const object = await firstObject();
  const past = await request("/api/reminders", {
    method: "POST",
    body: JSON.stringify({ object_id: object.id, due_at: new Date(Date.now() - 60000).toISOString() }),
  });
  assert.equal(past.response.status, 400);

  const unknown = await request("/api/reminders", {
    method: "POST",
    body: JSON.stringify({ object_id: 999999, due_at: new Date(Date.now() + 60000).toISOString() }),
  });
  assert.equal(unknown.response.status, 404);
});

test("mark due reminder once and support unread count", async () => {
  const object = await firstObject();
  const dueSoon = new Date(Date.now() + 100).toISOString();
  const created = await request("/api/reminders", {
    method: "POST",
    body: JSON.stringify({ object_id: object.id, due_at: dueSoon }),
  });

  assert.equal(created.response.status, 201);
  await new Promise((resolve) => setTimeout(resolve, 150));

  const firstLoad = await request("/api/reminders/unread/count");
  const firstCount = firstLoad.body.count;
  const secondLoad = await request("/api/reminders/unread/count");

  assert.equal(firstCount, 1);
  assert.equal(secondLoad.body.count, 1);

 const markedRead = await request(
  `/api/reminders/${created.body.id}/read`,
  { method: "POST" }
);

assert.ok(markedRead.response.ok);

const afterRead = await request("/api/reminders/unread/count");

assert.equal(afterRead.response.status, 200);
assert.equal(afterRead.body.count, 0);
});
