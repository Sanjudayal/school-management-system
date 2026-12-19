import bcrypt from 'bcrypt';

export const BCRYPT_WORK_FACTOR = 12;
export const MIN_PASSWORD_CHARACTERS = 12;
export const MAX_PASSWORD_BYTES = 72;

function assertPassword(password, { enforceMinimum = false } = {}) {
  if (typeof password !== 'string') {
    throw new TypeError('Password must be a string');
  }

  if (Buffer.byteLength(password, 'utf8') > MAX_PASSWORD_BYTES) {
    throw new RangeError(`Password must not exceed ${MAX_PASSWORD_BYTES} UTF-8 bytes`);
  }

  if (enforceMinimum && Array.from(password).length < MIN_PASSWORD_CHARACTERS) {
    throw new RangeError(`Password must contain at least ${MIN_PASSWORD_CHARACTERS} characters`);
  }
}

export async function hashPassword(password) {
  assertPassword(password, { enforceMinimum: true });
  return bcrypt.hash(password, BCRYPT_WORK_FACTOR);
}

export async function verifyPassword(password, passwordHash) {
  assertPassword(password);

  if (typeof passwordHash !== 'string' || passwordHash.length === 0) {
    throw new TypeError('Password hash must be a non-empty string');
  }

  return bcrypt.compare(password, passwordHash);
}
