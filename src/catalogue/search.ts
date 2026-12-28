import { z } from "zod";
import { products } from "./products.ts";

const units: Record<string, string> = {
  l: "litre", liter: "litre", liters: "litre", litres: "litre", "लीटर": "litre",
  kilo: "kg", kilos: "kg", "किलो": "kg", gram: "g", grams: "g", "ग्राम": "g",
};

function terms(value: string) {
  const tokens = value.normalize("NFKC").toLowerCase()
    .replace(/(\p{N})(?=\p{L})/gu, "$1 ")
    .match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  return tokens.map((token) => Object.hasOwn(units, token) ? units[token] : token);
}

const searchInput = z.strictObject({
  query: z.string().trim().min(1).max(120)
    .refine((query) => terms(query).length > 0),
  limit: z.number().int().min(1).max(6).default(4),
});

export function searchProducts(input: unknown) {
  const parsed = searchInput.safeParse(input);
  if (!parsed.success) {
    return { error: "Provide a product keyword or SKU (1–120 characters) and an optional limit from 1 to 6." };
  }

  const keywords = terms(parsed.data.query);
  const matches = products.flatMap(({ name, brand, category, aliases, variants }) => {
    const productTerms = terms([name, brand, category, ...aliases].join(" "));
    const matchingVariants = variants.filter(({ sku, pack }) => {
      const searchable = [...productTerms, ...terms(sku), ...terms(pack)];
      return keywords.every((keyword) => searchable.includes(keyword));
    });

    return matchingVariants.length ? [{
      name, brand, category,
      variants: matchingVariants.map(({ sku, pack, pricePaise, stock }) => ({ sku, pack, priceInr: pricePaise / 100, stock })),
    }] : [];
  });

  const matchCount = matches.reduce((total, { variants }) => total + variants.length, 0);
  return {
    products: matches.slice(0, parsed.data.limit),
    matchCount,
    ambiguous: matchCount > 1,
    demoData: true,
  };
}
