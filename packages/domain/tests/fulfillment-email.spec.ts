import assert from "node:assert/strict";
import test from "node:test";
import {
  createFulfillmentActionToken,
  verifyFulfillmentActionToken,
} from "../src/fulfillment-email.ts";

const secret = "test-only-fulfillment-secret-at-least-32-characters";
const claims = {
  orderId: "11111111-1111-4111-8111-111111111111",
  orderNumber: "FK-20261128-TEST",
  milestone: "SHIPPED" as const,
  expiresAt: Date.UTC(2026, 11, 31),
};

test("fulfillment action tokens round-trip signed claims", () => {
  const token = createFulfillmentActionToken(claims, secret);
  assert.deepEqual(verifyFulfillmentActionToken(token, secret, Date.UTC(2026, 10, 28)), claims);
});

test("fulfillment action tokens reject tampering and expiry", () => {
  const token = createFulfillmentActionToken(claims, secret);
  assert.throws(() => verifyFulfillmentActionToken(`${token}x`, secret), /signature|malformed/);
  assert.throws(() => verifyFulfillmentActionToken(token, secret, Date.UTC(2027, 0, 1)), /expired/);
});
