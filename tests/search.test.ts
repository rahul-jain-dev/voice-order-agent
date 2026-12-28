import assert from "node:assert/strict";
import { test } from "node:test";
import { searchProducts } from "../src/catalogue/search.ts";
import { products } from "../src/catalogue/products.ts";

test("finds a product by English name or Hindi and Hinglish aliases", () => {
  const result = searchProducts({ query: "BASMATI rice" });
  assert.equal(result.products?.[0].variants.length, 2);
  assert.deepEqual(searchProducts({ query: "चावल" }), result);
  assert.deepEqual(searchProducts({ query: "chawal" }), result);
});

test("filters variants by SKU and pack size", () => {
  const result = searchProducts({ query: "ATTA-10" });
  assert.deepEqual(result.products?.[0].variants.map(({ sku }) => sku), ["ATTA-10"]);
  assert.deepEqual(searchProducts({ query: "aata 10kg" }), result);
});

test("limits product results and returns an empty list for a valid unknown query", () => {
  assert.equal(searchProducts({ query: "1 kg", limit: 1 }).products?.length, 1);
  assert.deepEqual(searchProducts({ query: "chocolate" }), { products: [], matchCount: 0, ambiguous: false, demoData: true });
});

test("detects ambiguity across products and pack sizes before limiting results", () => {
  const broad = searchProducts({ query: "sabun", limit: 1 });
  assert.equal(broad.products?.length, 1);
  assert.equal(broad.matchCount, 6);
  assert.equal(broad.ambiguous, true);
  const refined = searchProducts({ query: "नीम साबुन 75 ग्राम" });
  assert.equal(refined.matchCount, 1);
  assert.equal(refined.ambiguous, false);
  assert.deepEqual(refined.products?.[0].variants, [
    { sku: "NEEM-075", pack: "75 g bar", priceInr: 24.25, stock: 92 },
  ]);
});

test("catalogue has 36 unique demo SKUs with integer paise and stock", () => {
  const variants = products.flatMap(({ variants }) => [...variants]);
  assert.equal(variants.length, 36);
  assert.equal(new Set(variants.map(({ sku }) => sku)).size, 36);
  for (const { pricePaise, stock } of variants) {
    assert.ok(Number.isSafeInteger(pricePaise) && pricePaise > 0);
    assert.ok(Number.isSafeInteger(stock) && stock >= 0);
  }
});

test("rejects invalid arguments", () => {
  for (const input of [undefined, { query: "  " }, { query: "!" }, { query: "x".repeat(121) }, { query: "rice", limit: 0 }, { query: "rice", limit: "2" }, { query: "rice", extra: true }]) {
    assert.ok(searchProducts(input).error);
  }
});
