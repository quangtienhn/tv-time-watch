"use strict";
const crypto = require("crypto"), derive = require("util").promisify(crypto.pbkdf2);
const ROUNDS = 600000;
const random = bytes => crypto.randomBytes(bytes).toString("hex");
const validPin = value => typeof value === "string" && /^\d{6}$/.test(value);
function validVerifier(v) {
  return !!v && Object.keys(v).sort().join() === "digest,salt" && typeof v.salt === "string" &&
    /^[a-f0-9]{32}$/.test(v.salt) && typeof v.digest === "string" && /^[a-f0-9]{64}$/.test(v.digest);
}
async function verifier(pin, salt = random(16)) {
  if (!validPin(pin)) throw Error("invalid");
  const bytes = await derive(pin, Buffer.from(salt, "hex"), ROUNDS, 32, "sha256");
  return {salt, digest: bytes.toString("hex")};
}

// One administrator session, RAM only. Never return the stored verifier.
function authentication(getVerifier, monotonic) {
  let token, until = 0, failures = 0, retry = 0, busy = false, generation = 0;
  const revoke = () => { generation++; token = null; until = 0; };
  const authorized = key => !!token && key === token && monotonic() < until;
  async function login(pin) {
    if (busy || monotonic() < retry) throw Error("cooldown");
    if (!validPin(pin)) throw Error("invalid");
    busy = true;
    try {
      const expected = getVerifier(), started = generation;
      if (!expected) throw Error("recovery");
      const actual = await verifier(pin, expected.salt);
      if (started !== generation) throw Error("denied");
      if (expected.digest !== getVerifier()?.digest || !crypto.timingSafeEqual(
        Buffer.from(actual.digest, "hex"), Buffer.from(expected.digest, "hex"))) {
        retry = monotonic() + (++failures >= 5 ? 60000 : 800);
        throw Error("denied");
      }
      failures = 0;
      token = random(32);
      until = monotonic() + 120000;
      return token;
    } finally { busy = false; }
  }
  return {login, authorized, revoke, reset() { revoke(); failures = retry = 0; }};
}
module.exports = {authentication, validVerifier, verifier, random, validPin};
