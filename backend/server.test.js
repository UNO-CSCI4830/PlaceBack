const test = require("node:test");
const assert = require("node:assert/strict");

process.env.NODE_ENV = "test";

const { app, db } = require("./server");


let server;
let baseUrl;

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
  "Content-Type": "application/json",
  "X-PlaceBack-Request": "1",
  ...(options.headers || {})
},
  });
  const body = response.status === 204 ? null : await response.json();
  return { response, body };
}

test.before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  db.prepare("DELETE FROM reminders").run();
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
});

async function firstObject() {
  const { body } = await request("/api/objects");
  return body[0];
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
  await new Promise((resolve) => setTimeout(resolve, 150));

  const firstLoad = await request("/api/reminders/unread/count");
  const firstCount = firstLoad.body.count;
  const secondLoad = await request("/api/reminders/unread/count");

  assert.equal(firstCount, 1);
  assert.equal(secondLoad.body.count, 1);
  await request(`/api/reminders/${created.body.id}/read`, { method: "POST" });
});
