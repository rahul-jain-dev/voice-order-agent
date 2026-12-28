import assert from "node:assert/strict";
import { test } from "node:test";
import { OrderSession, type OrderSnapshot } from "../src/orders/session.ts";

const soap = "NEEM-075";
const biscuits = "BISC-080";

function add(order: OrderSession, id: string, sku = soap, quantity = 1) {
  return order.execute(id, "add_to_cart", { items: [{ sku, quantity }] });
}

function review(order: OrderSession, callId = "review") {
  order.execute(callId, "review_order", {});
  const id = order.snapshot().reviewId;
  assert.ok(id);
  return id;
}

function readBack(order: OrderSession) {
  order.observeAgentAudio();
  order.completeAgentTurn();
}

test("validates Zod tool inputs and rejects invalid SKUs without applying a batch", () => {
  const order = new OrderSession();
  assert.equal(add(order, "fraction", soap, 1.5).code, "invalid_arguments");
  assert.equal(add(order, "zero", soap, 0).code, "invalid_arguments");
  assert.equal(order.execute("extra", "add_to_cart", { items: [{ sku: soap, quantity: 1, unitPrice: 1 }] }).code, "invalid_arguments");
  assert.equal(order.execute("undefined", "unknown", {}).code, "unknown_tool");
  const result = order.execute("batch", "add_to_cart", {
    items: [{ sku: soap, quantity: 2 }, { sku: "DOES-NOT-EXIST", quantity: 3 }],
  });
  assert.equal(result.code, "invalid_sku");
  assert.deepEqual(order.snapshot().items, []);
  assert.equal(order.execute("remove", "remove_from_cart", { sku: soap }).code, "not_in_cart");
});

test("adds multiple products, keeps exact price totals and removes a line", () => {
  const updates: OrderSnapshot[] = [];
  const order = new OrderSession((snapshot) => updates.push(snapshot));
  const result = order.execute("add", "add_to_cart", {
    items: [{ sku: soap, quantity: 3 }, { sku: biscuits, quantity: 2 }],
  });
  assert.equal(updates.length, 1);
  assert.deepEqual(result.order, updates[0]);
  assert.deepEqual(order.execute("get", "get_cart", {}).order, updates[0]);
  assert.deepEqual(order.snapshot().items.map(({ unitPriceInr, lineTotalInr }) => [unitPriceInr, lineTotalInr]),
    [[24.25, 72.75], [8.25, 16.5]]);
  assert.equal(order.snapshot().totalInr, 89.25);

  order.execute("remove", "remove_from_cart", { sku: soap });
  assert.deepEqual(order.snapshot().items.map(({ sku }) => sku), [biscuits]);
  assert.equal(order.snapshot().totalInr, 16.5);
  assert.equal(updates.length, 2);
});

test("quantity corrections replace existing quantities and additions increment them", () => {
  const order = new OrderSession();
  add(order, "add", soap, 10);
  order.execute("correction", "update_cart_quantity", { sku: soap, quantity: 12 });
  assert.equal(order.snapshot().items[0].quantity, 12);
  add(order, "more", soap, 2);
  assert.equal(order.snapshot().items[0].quantity, 14);
  assert.equal(order.snapshot().totalInr, 339.5);
});

test("stock checks account for existing quantities and refuse unavailable variants", () => {
  const order = new OrderSession();
  add(order, "existing", soap, 90);
  const rejected = order.execute("excess", "add_to_cart", {
    items: [{ sku: biscuits, quantity: 2 }, { sku: soap, quantity: 3 }],
  });
  assert.equal(rejected.code, "insufficient_stock");
  assert.equal(rejected.availableStock, 92);
  assert.equal(rejected.requestedQuantity, 93);
  assert.deepEqual(order.snapshot().items.map(({ quantity }) => quantity), [90]);
  assert.equal(add(order, "unavailable", "MUST-05").code, "out_of_stock");
  assert.equal(order.execute("replace", "update_cart_quantity", { sku: soap, quantity: 93 }).code, "insufficient_stock");
  assert.equal(order.snapshot().items[0].quantity, 90);
});

test("a repeated Gemini call ID replays the result without publishing or applying a mutation", () => {
  const updates: OrderSnapshot[] = [];
  const order = new OrderSession((snapshot) => updates.push(snapshot));
  const original = add(order, "same", soap, 10);
  add(order, "different", soap, 2);
  assert.deepEqual(add(order, "same", soap, 50), original);
  assert.equal(order.snapshot().items[0].quantity, 12);
  assert.equal(updates.length, 2);
  assert.equal(add(order, "", soap, 1).code, "missing_call_id");
});

test("confirmation requires a nonempty cart, current review, completed readback and explicit consent", () => {
  const order = new OrderSession();
  assert.equal(order.execute("empty-review", "review_order", {}).code, "empty_cart");
  assert.equal(order.execute("empty-confirm", "confirm_order", { reviewId: 1 }).code, "empty_cart");
  add(order, "add");
  assert.equal(order.execute("no-review", "confirm_order", { reviewId: 1 }).code, "review_required");
  const reviewId = review(order);
  order.observeRetailer("confirm order", true);
  assert.equal(order.execute("before-readback", "confirm_order", { reviewId }).code, "consent_required");
  readBack(order);
  order.observeRetailer("confirm order", false);
  assert.equal(order.execute("partial-phrase", "confirm_order", { reviewId }).code, "consent_required");
  order.observeRetailer(", but change the quantity", true);
  assert.equal(order.execute("correction", "confirm_order", { reviewId }).code, "consent_required");
  order.observeRetailer("yes", true);
  assert.equal(order.execute("vague", "confirm_order", { reviewId }).code, "consent_required");
  assert.equal(order.execute("model-approval", "confirm_order", { reviewId, consent: true }).code, "invalid_arguments");
  assert.equal(order.snapshot().status, "draft");
});

test("an interrupted readback cannot authorize voice confirmation", () => {
  const order = new OrderSession();
  add(order, "add");
  const reviewId = review(order);
  order.observeAgentAudio();
  order.interruptAgentTurn();
  order.completeAgentTurn();
  order.observeRetailer("order confirm karo", true);
  assert.equal(order.execute("confirm", "confirm_order", { reviewId }).code, "consent_required");
});

test("cart edits invalidate previous approval and a confirmed order stays immutable", () => {
  const order = new OrderSession();
  add(order, "add");
  const oldReview = review(order);
  readBack(order);
  order.observeRetailer("confirm order", true);
  add(order, "edit");
  assert.equal(order.execute("stale", "confirm_order", { reviewId: oldReview }).code, "review_required");

  const reviewId = review(order, "fresh-review");
  readBack(order);
  order.observeRetailer("ऑर्डर ", false);
  order.observeRetailer("कन्फर्म करो।", true);
  const confirmed = order.execute("confirm", "confirm_order", { reviewId });
  assert.deepEqual(order.execute("confirm", "confirm_order", { reviewId }), confirmed);
  assert.deepEqual(confirmed.order, order.snapshot());
  assert.equal(order.snapshot().status, "confirmed");
  assert.equal(order.snapshot().totalInr, 48.5);
  assert.equal(add(order, "post-confirm").code, "already_confirmed");
  assert.deepEqual(confirmed.order, order.snapshot());
});

test("an explicit panel action can confirm the current review when captions are unavailable", () => {
  const order = new OrderSession();
  add(order, "add");
  const reviewId = review(order);
  const stale = order.confirmFromPanel(reviewId + 1);
  assert.ok("code" in stale);
  assert.equal(stale.code, "review_required");
  order.confirmFromPanel(reviewId);
  assert.equal(order.snapshot().status, "confirmed");
  const repeated = order.confirmFromPanel(reviewId);
  assert.ok("code" in repeated);
  assert.equal(repeated.code, "already_confirmed");
});

