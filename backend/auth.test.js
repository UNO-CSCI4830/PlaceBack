const test = require("node:test");
const assert = require("node:assert/strict");

const {
  hashPassword,
  verifyPassword
} = require("./auth");

const PASSWORD = "TestPassword123!";

test("generate a valid password hash and salt", async () => {
  const { hash, salt } = await hashPassword(PASSWORD);

  assert.match(hash, /^[a-f0-9]{128}$/);
  assert.match(salt, /^[a-f0-9]{32}$/);
  assert.notEqual(hash, PASSWORD);
});

test("generate unique salts and hashes for identical passwords", async () => {
  const first = await hashPassword(PASSWORD);
  const second = await hashPassword(PASSWORD);

  assert.notEqual(first.salt, second.salt);
  assert.notEqual(first.hash, second.hash);
});

test("accept the correct password", async () => {
  const { hash, salt } = await hashPassword(PASSWORD);

  assert.equal(
    await verifyPassword(PASSWORD, hash, salt),
    true
  );
});

test("reject an incorrect password", async () => {
  const { hash, salt } = await hashPassword(PASSWORD);

  assert.equal(
    await verifyPassword("WrongPassword!", hash, salt),
    false
  );
});

test("reject a password with an incorrect salt", async () => {
  const { hash, salt } = await hashPassword(PASSWORD);

  const wrongSalt =
    (salt[0] === "0" ? "1" : "0") + salt.slice(1);

  assert.equal(
    await verifyPassword(PASSWORD, hash, wrongSalt),
    false
  );
});

test("reject malformed password hashes and salts", async () => {
  assert.equal(
    await verifyPassword(PASSWORD, "invalid", "0".repeat(32)),
    false
  );

  assert.equal(
    await verifyPassword(PASSWORD, "0".repeat(128), "invalid"),
    false
  );
});

test("reject invalid verification input types", async () => {
  const hash = "0".repeat(128);
  const salt = "0".repeat(32);

  assert.equal(
    await verifyPassword(null, hash, salt),
    false
  );

  assert.equal(
    await verifyPassword(PASSWORD, null, salt),
    false
  );

  assert.equal(
    await verifyPassword(PASSWORD, hash, null),
    false
  );
});