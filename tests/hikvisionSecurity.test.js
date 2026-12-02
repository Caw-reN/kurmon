import test from "node:test";
import assert from "node:assert/strict";

import { decryptPassword, encryptPassword, HikvisionAPI } from "../server/hikvision-api.mjs";

const originalAppKey = process.env.APP_KEY;
const originalLegacyKey = process.env.HIKVISION_LEGACY_APP_KEY;

test.after(() => {
  if (originalAppKey === undefined) delete process.env.APP_KEY;
  else process.env.APP_KEY = originalAppKey;
  if (originalLegacyKey === undefined) delete process.env.HIKVISION_LEGACY_APP_KEY;
  else process.env.HIKVISION_LEGACY_APP_KEY = originalLegacyKey;
});

test("Hikvision credentials encrypt and decrypt with a configured secret", () => {
  process.env.APP_KEY = "test-only-secret-key-with-sufficient-length";
  const encrypted = encryptPassword("device-secret");
  assert.equal(decryptPassword(encrypted.encrypted, encrypted.iv), "device-secret");
});

test("Hikvision encryption and decryption fail clearly without a secret", () => {
  delete process.env.APP_KEY;
  delete process.env.HIKVISION_LEGACY_APP_KEY;
  const encrypted = { encrypted: "not-a-valid-ciphertext", iv: Buffer.alloc(16).toString("base64") };
  assert.throws(() => encryptPassword("device-secret"), /APP_KEY belum dikonfigurasi/);
  assert.throws(() => decryptPassword(encrypted.encrypted, encrypted.iv), /APP_KEY belum dikonfigurasi/);
});

test("Hikvision API does not substitute a default device password", () => {
  const api = new HikvisionAPI("192.0.2.10", "admin");
  assert.equal(api.password, "");
});
