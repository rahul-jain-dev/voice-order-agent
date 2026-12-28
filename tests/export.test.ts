import assert from "node:assert/strict";
import { test } from "node:test";
import { orderCsv, orderPdf } from "../src/orders/export.ts";
import { OrderSession } from "../src/orders/session.ts";

function confirmedOrder() {
  const session = new OrderSession();
  session.execute("add", "add_to_cart", { items: [
    { sku: "NEEM-075", quantity: 3 },
    { sku: "BISC-080", quantity: 2 },
  ] });
  session.execute("review", "review_order", {});
  const reviewId = session.snapshot().reviewId;
  assert.ok(reviewId);
  session.confirmFromPanel(reviewId);
  return session.snapshot();
}

test("a draft cannot be exported as a confirmed wholesale order", () => {
  const draft = new OrderSession().snapshot();
  assert.throws(() => orderCsv(draft), /Confirm/);
  assert.throws(() => orderPdf(draft), /Confirm/);
});

test("confirmation supplies a stable timestamp and each order has a unique reference", () => {
  const first = confirmedOrder();
  const second = confirmedOrder();
  assert.ok(first.confirmation);
  assert.match(first.confirmation.reference, /^DEMO-[0-9A-F-]{36}$/);
  assert.ok(Number.isFinite(Date.parse(first.confirmation.confirmedAt)));
  assert.notEqual(first.confirmation.reference, second.confirmation?.reference);
  assert.equal(first.items[0].unitPricePaise, 2425);
  assert.equal(first.items[0].lineTotalPaise, 7275);
  assert.equal(first.totalPaise, 8925);
});

test("CSV and PDF both include the confirmation, SKU, pack, quantity, and exact totals", () => {
  const order = confirmedOrder();
  const csv = orderCsv(order);
  const pdf = new TextDecoder().decode(orderPdf(order));
  assert.ok(order.confirmation);
  for (const content of [csv, pdf]) {
    for (const value of [order.confirmation.reference, "Confirmed", "NEEM-075", "75 g bar",
      "24.25", "72.75", "89.25", "Not a GST invoice or proof of payment"]) {
      assert.ok(content.includes(value), value);
    }
  }
  assert.ok(csv.includes(order.confirmation.confirmedAt));
  assert.ok(csv.includes('"NEEM-075","3","24.25","72.75"'));
  assert.match(pdf, /^%PDF-1\.4/);
  const xref = Number(pdf.match(/startxref\n(\d+)/)?.[1]);
  assert.equal(pdf.slice(xref, xref + 4), "xref");
});
