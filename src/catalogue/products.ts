export const products = [
  {
    name: "Basmati Rice", brand: "Grain Court", category: "Rice", aliases: ["chawal", "बासमती", "चावल"],
    variants: [
      { sku: "RICE-05", pack: "5 kg bag", pricePaise: 42000, stock: 96 },
      { sku: "RICE-25", pack: "25 kg bag", pricePaise: 195000, stock: 32 },
    ],
  },
  {
    name: "Whole Wheat Atta", brand: "Grain Court", category: "Flour", aliases: ["aata", "gehun", "आटा", "गेहूं"],
    variants: [
      { sku: "ATTA-05", pack: "5 kg bag", pricePaise: 19000, stock: 110 },
      { sku: "ATTA-10", pack: "10 kg bag", pricePaise: 36500, stock: 60 },
    ],
  },
  {
    name: "Toor Dal", brand: "Grain Court", category: "Pulses", aliases: ["arhar", "tur", "तूर", "अरहर", "दाल"],
    variants: [
      { sku: "TOOR-01", pack: "1 kg packet", pricePaise: 12200, stock: 88 },
      { sku: "TOOR-05", pack: "5 kg bag", pricePaise: 58500, stock: 17 },
    ],
  },
  {
    name: "Refined Sunflower Oil", brand: "Clear Harvest", category: "Cooking Oil", aliases: ["tel", "तेल", "सूरजमुखी"],
    variants: [
      { sku: "OIL-01", pack: "1 litre pouch", pricePaise: 11200, stock: 120 },
      { sku: "OIL-05", pack: "5 litre jar", pricePaise: 54500, stock: 22 },
    ],
  },
  {
    name: "Granulated Sugar", brand: "Grain Court", category: "Sweeteners", aliases: ["chini", "cheeni", "चीनी", "शक्कर"],
    variants: [
      { sku: "SUGAR-01", pack: "1 kg packet", pricePaise: 4300, stock: 120 },
      { sku: "SUGAR-50", pack: "50 kg sack", pricePaise: 204000, stock: 8 },
    ],
  },
  {
    name: "Assam CTC Tea", brand: "Hill Kettle", category: "Tea", aliases: ["chai", "chai patti", "चाय", "चाय पत्ती"],
    variants: [
      { sku: "TEA-025", pack: "250 g packet", pricePaise: 7400, stock: 100 },
      { sku: "TEA-01", pack: "1 kg packet", pricePaise: 28000, stock: 46 },
    ],
  },
  {
    name: "Mustard Oil", brand: "Clear Harvest", category: "Cooking Oil", aliases: ["sarson ka tel", "सरसों का तेल"],
    variants: [
      { sku: "MUST-01", pack: "1 litre bottle", pricePaise: 14800, stock: 72 },
      { sku: "MUST-05", pack: "5 litre jar", pricePaise: 71000, stock: 0 },
    ],
  },
  {
    name: "Soybean Oil", brand: "Clear Harvest", category: "Cooking Oil", aliases: ["soya tel", "सोयाबीन तेल"],
    variants: [
      { sku: "SOYA-01", pack: "1 litre pouch", pricePaise: 10650, stock: 88 },
      { sku: "SOYA-05", pack: "5 litre jar", pricePaise: 51800, stock: 20 },
    ],
  },
  {
    name: "Detergent Powder", brand: "Daywash", category: "Detergent", aliases: ["washing powder", "kapde dhone ka powder", "डिटर्जेंट पाउडर", "वॉशिंग पाउडर"],
    variants: [
      { sku: "WASH-05", pack: "500 g packet", pricePaise: 3750, stock: 140 },
      { sku: "WASH-01", pack: "1 kg packet", pricePaise: 6900, stock: 90 },
    ],
  },
  {
    name: "Liquid Laundry Detergent", brand: "Daywash", category: "Detergent", aliases: ["liquid washing soap", "kapde dhone ka liquid", "लिक्विड डिटर्जेंट"],
    variants: [
      { sku: "LIQD-05", pack: "500 ml bottle", pricePaise: 7800, stock: 35 },
      { sku: "LIQD-01", pack: "1 litre bottle", pricePaise: 13900, stock: 24 },
    ],
  },
  {
    name: "Dishwash Bar", brand: "Daywash", category: "Dishwashing", aliases: ["bartan sabun", "बर्तन साबुन", "डिशवॉश"],
    variants: [
      { sku: "DISH-020", pack: "200 g bar", pricePaise: 1675, stock: 155 },
      { sku: "DISH-040", pack: "400 g bar", pricePaise: 3000, stock: 52 },
    ],
  },
  {
    name: "Neem Bath Soap", brand: "Fernwell", category: "Soap", aliases: ["neem sabun", "nahane ka sabun", "नीम साबुन"],
    variants: [
      { sku: "NEEM-075", pack: "75 g bar", pricePaise: 2425, stock: 92 },
      { sku: "NEEM-125", pack: "125 g bar", pricePaise: 3750, stock: 64 },
    ],
  },
  {
    name: "Sandal Bath Soap", brand: "Fernwell", category: "Soap", aliases: ["chandan sabun", "nahane ka sabun", "चंदन साबुन"],
    variants: [
      { sku: "SAND-075", pack: "75 g bar", pricePaise: 2600, stock: 80 },
      { sku: "SAND-125", pack: "125 g bar", pricePaise: 4025, stock: 32 },
    ],
  },
  {
    name: "Amla Shampoo", brand: "Fernwell", category: "Shampoo", aliases: ["amla shampoo", "baal dhone ka shampoo", "आंवला शैम्पू"],
    variants: [
      { sku: "AMLA-090", pack: "90 ml bottle", pricePaise: 4450, stock: 70 },
      { sku: "AMLA-180", pack: "180 ml bottle", pricePaise: 7900, stock: 30 },
    ],
  },
  {
    name: "Anti-Dandruff Shampoo", brand: "Fernwell", category: "Shampoo", aliases: ["dandruff shampoo", "रूसी शैम्पू", "डैंड्रफ शैम्पू"],
    variants: [
      { sku: "DAND-080", pack: "80 ml bottle", pricePaise: 5850, stock: 54 },
      { sku: "DAND-180", pack: "180 ml bottle", pricePaise: 10800, stock: 12 },
    ],
  },
  {
    name: "Glucose Biscuits", brand: "Snack Lane", category: "Packaged Foods", aliases: ["biscuit", "biskut", "बिस्कुट", "ग्लूकोज़"],
    variants: [
      { sku: "BISC-080", pack: "80 g packet", pricePaise: 825, stock: 250 },
      { sku: "BISC-250", pack: "250 g packet", pricePaise: 2460, stock: 88 },
    ],
  },
  {
    name: "Masala Instant Noodles", brand: "Snack Lane", category: "Packaged Foods", aliases: ["noodles", "masala noodles", "नूडल्स", "मसाला नूडल्स"],
    variants: [
      { sku: "NOOD-070", pack: "70 g packet", pricePaise: 1175, stock: 180 },
      { sku: "NOOD-280", pack: "280 g multipack", pricePaise: 4300, stock: 65 },
    ],
  },
  {
    name: "Salted Potato Chips", brand: "Snack Lane", category: "Packaged Foods", aliases: ["aloo chips", "wafers", "आलू चिप्स", "नमकीन चिप्स"],
    variants: [
      { sku: "CHIP-025", pack: "25 g packet", pricePaise: 825, stock: 200 },
      { sku: "CHIP-080", pack: "80 g packet", pricePaise: 2450, stock: 75 },
    ],
  },
] as const;

// All brands, prices and stock in this catalogue are synthetic demo data.
const variantsBySku = new Map<string, CatalogueVariant>();
export type CatalogueVariant = {
  sku: string;
  name: string;
  brand: string;
  pack: string;
  pricePaise: number;
  stock: number;
};

for (const { name, brand, variants } of products) {
  for (const variant of variants) {
    variantsBySku.set(variant.sku, { ...variant, name, brand });
  }
}

export function findVariant(sku: string) {
  return variantsBySku.get(sku);
}
