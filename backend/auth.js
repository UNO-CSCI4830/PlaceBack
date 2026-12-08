const {
  randomBytes,
  scrypt,
  timingSafeEqual
} = require("node:crypto");

const { promisify } = require("node:util");

const scryptAsync = promisify(scrypt);

const SALT_LENGTH = 16;
const KEY_LENGTH = 64;

const SCRYPT_OPTIONS = {
  N: 131072,
  r: 8,
  p: 1,
  maxmem: 256 * 1024 * 1024
};

// Generate a salted password hash.
async function hashPassword(password) {
  const salt = randomBytes(SALT_LENGTH).toString("hex");

  const hash = await scryptAsync(
    password,
    salt,
    KEY_LENGTH,
    SCRYPT_OPTIONS
  );

  return {
    hash: hash.toString("hex"),
    salt
  };
}

// Verify a password against its stored hash.
async function verifyPassword(password, hash, salt) {
  if (
    typeof password !== "string" ||
    typeof hash !== "string" ||
    typeof salt !== "string"
  ) {
    return false;
  }

  if (
    !/^[a-f0-9]{128}$/i.test(hash) ||
    !/^[a-f0-9]{32}$/i.test(salt)
  ) {
    return false;
  }

  const storedHash = Buffer.from(hash, "hex");

  const suppliedHash = await scryptAsync(
    password,
    salt,
    KEY_LENGTH,
    SCRYPT_OPTIONS
  );

  return timingSafeEqual(storedHash, suppliedHash);
}

module.exports = {
  hashPassword,
  verifyPassword
};