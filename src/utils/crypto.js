const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const BCRYPT_ROUNDS = 10;

function generateGroupCode() {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '0123456789';

  let code = '';
  for (let i = 0; i < 4; i++) {
    code += letters[crypto.randomInt(0, letters.length)];
  }
  code += '-';
  for (let i = 0; i < 4; i++) {
    code += digits[crypto.randomInt(0, digits.length)];
  }

  return code;
}

function generateAdminCode() {
  return crypto.randomBytes(16).toString('hex');
}

function generateId() {
  return crypto.randomBytes(8).toString('hex');
}

async function hashPin(pin) {
  return bcrypt.hash(pin, BCRYPT_ROUNDS);
}

async function verifyPin(pin, hash) {
  return bcrypt.compare(pin, hash);
}

module.exports = {
  generateGroupCode,
  generateAdminCode,
  generateId,
  hashPin,
  verifyPin
};
