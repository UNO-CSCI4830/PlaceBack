
const test = require("node:test");
const assert = require("node:assert/strict");

process.env.NODE_ENV = "test";
process.env.ALLOWED_ORIGINS = "http://localhost:5173";

const { app, db } = require("./server");
const { hashSessionToken } = require("./sessions");

let server;
let baseUrl;
let sessionCookie;
let userId;

const credentials = {
  name: "Authentication Test User",
  email: "auth-test@example.com",
  password: "A secure test password 123!"
};

// Send requests to the isolated test server.
async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "X-PlaceBack-Request": "1",
      ...(options.headers || {})
    }
  });

  const body = response.status === 204
    ? null
    : await response.json();

  return { response, body };
}

// Start the server before running the tests.
test.before(async () => {
  server = app.listen(0, "127.0.0.1");

  await new Promise(resolve => {
    server.once("listening", resolve);
  });

  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

// Close the server and database after testing.
test.after(async () => {
  await new Promise(resolve => server.close(resolve));
  db.close();
});

test("complete authentication lifecycle", async (t) => {
  await t.test("register a new account", async () => {
    const { response, body } = await request("/api/register", {
      method: "POST",
      body: JSON.stringify(credentials)
    });

    assert.equal(response.status, 201);
    assert.equal(body.user.name, credentials.name);
    assert.equal(body.user.email, credentials.email);
    assert.ok(body.user.id > 1);

    userId = body.user.id;

    assert.equal(body.user.password_hash, undefined);
    assert.equal(body.user.password_salt, undefined);
    assert.equal(response.headers.get("set-cookie"), null);
  });

  await t.test("store a hashed password instead of plaintext", () => {
    const user = db.prepare(`
      SELECT password_hash, password_salt
      FROM users
      WHERE id = ?
    `).get(userId);

    assert.ok(user);
    assert.match(user.password_hash, /^[a-f0-9]{128}$/);
    assert.match(user.password_salt, /^[a-f0-9]{32}$/);
    assert.notEqual(user.password_hash, credentials.password);
  });

  await t.test("reject duplicate email addresses", async () => {
    const { response } = await request("/api/register", {
      method: "POST",
      body: JSON.stringify({
        ...credentials,
        email: credentials.email.toUpperCase()
      })
    });

    assert.equal(response.status, 409);
  });

  await t.test("reject registration with a short password", async () => {
    const { response } = await request("/api/register", {
      method: "POST",
      body: JSON.stringify({
        ...credentials,
        email: "short-password@example.com",
        password: "short"
      })
    });

    assert.equal(response.status, 400);
  });

  await t.test("reject registration with an invalid email", async () => {
    const { response } = await request("/api/register", {
      method: "POST",
      body: JSON.stringify({
        ...credentials,
        email: "invalid-email"
      })
    });

    assert.equal(response.status, 400);
  });

  await t.test("reject an incorrect password", async () => {
    const { response, body } = await request("/api/login", {
      method: "POST",
      body: JSON.stringify({
        email: credentials.email,
        password: "Incorrect password"
      })
    });

    assert.equal(response.status, 401);
    assert.equal(body.error, "Invalid email or password.");
    assert.equal(response.headers.get("set-cookie"), null);
  });

  await t.test("reject an unknown account", async () => {
    const { response, body } = await request("/api/login", {
      method: "POST",
      body: JSON.stringify({
        email: "unknown@example.com",
        password: credentials.password
      })
    });

    assert.equal(response.status, 401);
    assert.equal(body.error, "Invalid email or password.");
    assert.equal(response.headers.get("set-cookie"), null);
  });

  await t.test("reject session verification without a cookie", async () => {
    const { response } = await request("/api/me");

    assert.equal(response.status, 401);
  });

  await t.test("log in using valid credentials", async () => {
    const { response, body } = await request("/api/login", {
      method: "POST",
      body: JSON.stringify({
        email: credentials.email.toUpperCase(),
        password: credentials.password
      })
    });

    assert.equal(response.status, 200);
    assert.equal(body.user.id, userId);
    assert.equal(body.user.email, credentials.email);

    assert.equal(body.user.password_hash, undefined);
    assert.equal(body.user.password_salt, undefined);
    assert.equal(body.token, undefined);

    const cookie = response.headers.get("set-cookie");

    assert.ok(cookie);
    assert.match(cookie, /placeback_session=[a-f0-9]{64}/);
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Lax/i);
    assert.match(cookie, /Path=\//i);
    assert.match(cookie, /Expires=/i);

    assert.equal(
      response.headers.get("cache-control"),
      "no-store"
    );

    sessionCookie = cookie.split(";")[0];
  });

  await t.test("store only the hashed session token", () => {
    const token = sessionCookie.split("=")[1];

    const session = db.prepare(`
      SELECT token_hash, user_id
      FROM sessions
      WHERE token_hash = ?
    `).get(hashSessionToken(token));

    assert.ok(session);
    assert.equal(session.user_id, userId);
    assert.notEqual(session.token_hash, token);
  });

  await t.test("retrieve the authenticated account", async () => {
    const { response, body } = await request("/api/me", {
      headers: {
        Cookie: sessionCookie
      }
    });

    assert.equal(response.status, 200);
    assert.equal(body.user.id, userId);
    assert.equal(body.user.email, credentials.email);
    assert.equal(body.user.password_hash, undefined);
    assert.equal(body.user.password_salt, undefined);
  });

  await t.test("reject a fabricated session token", async () => {
    const { response } = await request("/api/me", {
      headers: {
        Cookie: `placeback_session=${"0".repeat(64)}`
      }
    });

    assert.equal(response.status, 401);
  });

  await t.test("rotate the session when logging in again", async () => {
    const previousCookie = sessionCookie;

    const { response } = await request("/api/login", {
      method: "POST",
      headers: {
        Cookie: previousCookie
      },
      body: JSON.stringify({
        email: credentials.email,
        password: credentials.password
      })
    });

    assert.equal(response.status, 200);

    const cookie = response.headers.get("set-cookie");
    assert.ok(cookie);

    sessionCookie = cookie.split(";")[0];

    assert.notEqual(sessionCookie, previousCookie);

    const previousSession = await request("/api/me", {
      headers: {
        Cookie: previousCookie
      }
    });

    assert.equal(previousSession.response.status, 401);
  });

  await t.test("log out and revoke the active session", async () => {
    const { response } = await request("/api/logout", {
      method: "POST",
      headers: {
        Cookie: sessionCookie
      }
    });

    assert.equal(response.status, 204);

    const cookie = response.headers.get("set-cookie");

    assert.ok(cookie);
    assert.match(cookie, /placeback_session=;/);
  });

  await t.test("reject a previously revoked session", async () => {
    const { response } = await request("/api/me", {
      headers: {
        Cookie: sessionCookie
      }
    });

    assert.equal(response.status, 401);
  });
});

test("reject expired sessions through the API", async () => {
  const login = await request("/api/login", {
    method: "POST",
    body: JSON.stringify({
      email: credentials.email,
      password: credentials.password
    })
  });

  assert.equal(login.response.status, 200);

  const cookie = login.response.headers
    .get("set-cookie").split(";")[0];

  const token = cookie.split("=")[1];

  db.prepare(`
    UPDATE sessions
    SET expires_at = ?
    WHERE token_hash = ?
  `).run(
    new Date(Date.now() - 1000).toISOString(),
    hashSessionToken(token)
  );

  const { response } = await request("/api/me", {
    headers: {
      Cookie: cookie
    }
  });

  assert.equal(response.status, 401);
});

test("allow requests from a trusted origin", async () => {
  const { response } = await request("/api/health", {
    headers: {
      Origin: "http://localhost:5173"
    }
  });

  assert.equal(response.status, 200);

  assert.equal(
    response.headers.get("access-control-allow-origin"),
    "http://localhost:5173"
  );

  assert.equal(
    response.headers.get("access-control-allow-credentials"),
    "true"
  );
});

test("reject requests from an untrusted origin", async () => {
  const { response } = await request("/api/health", {
    headers: {
      Origin: "https://untrusted.example"
    }
  });

  assert.equal(response.status, 403);
  assert.equal(
    response.headers.get("access-control-allow-origin"),
    null
  );
});

test("reject state-changing requests without the CSRF header", async () => {
  const response = await fetch(`${baseUrl}/api/logout`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    }
  });

  assert.equal(response.status, 403);
});

test("reject state-changing requests from an untrusted origin", async () => {
  const { response } = await request("/api/logout", {
    method: "POST",
    headers: {
      Origin: "https://untrusted.example"
    }
  });

  assert.equal(response.status, 403);
});

test("allow trusted CORS preflight requests", async () => {
  const response = await fetch(`${baseUrl}/api/login`, {
    method: "OPTIONS",
    headers: {
      Origin: "http://localhost:5173",
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers":
        "content-type,x-placeback-request"
    }
  });

  assert.equal(response.status, 204);

  assert.match(
    response.headers.get("access-control-allow-headers"),
    /X-PlaceBack-Request/i
  );
});

test("enforce registration rate limits", async () => {
  // Four registration attempts occurred earlier.
  const fifth = await request("/api/register", {
    method: "POST",
    body: JSON.stringify({})
  });

  assert.equal(fifth.response.status, 400);

  const sixth = await request("/api/register", {
    method: "POST",
    body: JSON.stringify({})
  });

  assert.equal(sixth.response.status, 429);
  assert.ok(sixth.response.headers.get("retry-after"));

  assert.equal(
    sixth.body.error,
    "Too many registration attempts. Please try again later."
  );
});

test("enforce login rate limits", async () => {
  // Two unsuccessful login attempts occurred earlier.
  for (let i = 0; i < 8; i++) {
    const { response } = await request("/api/login", {
      method: "POST",
      body: JSON.stringify({})
    });

    assert.equal(response.status, 400);
  }

  const { response } = await request("/api/login", {
    method: "POST",
    body: JSON.stringify({})
  });

  assert.equal(response.status, 429);
  assert.ok(response.headers.get("retry-after"));
});
