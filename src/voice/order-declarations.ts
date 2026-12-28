import { Behavior, Type, type FunctionDeclaration, type Schema } from "@google/genai";

const sku: Schema = { type: Type.STRING, description: "Exact SKU returned by search_products or get_cart." };
const quantity: Schema = { type: Type.INTEGER, description: "Positive whole number of wholesale packs." };
const cartLine: Schema = {
  type: Type.OBJECT,
  properties: { sku, quantity },
  required: ["sku", "quantity"],
};

export const orderDeclarations: FunctionDeclaration[] = [
  {
    name: "search_products",
    description: "Look up synthetic wholesale products and variants by keyword, brand, pack, or SKU, including price per pack in INR and available demo stock. Ask the retailer to clarify if ambiguous is true.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: { type: Type.STRING, description: "One product keyword or exact SKU. Include pack size if known. Up to 120 characters." },
        limit: { type: Type.INTEGER, description: "Optional product limit from 1 to 6. Default 4." },
      },
      required: ["query"],
    },
  },
  {
    name: "add_to_cart",
    description: "Add the requested number of packs to each SKU's existing quantity. Submit multiple resolved items together. The entire addition fails if any line is invalid or short of stock.",
    parameters: {
      type: Type.OBJECT,
      properties: { items: { type: Type.ARRAY, items: cartLine } },
      required: ["items"],
    },
  },
  {
    name: "update_cart_quantity",
    description: "Set an existing cart item's quantity to a new total, for example when the retailer corrects 10 to 12.",
    parameters: cartLine,
  },
  {
    name: "remove_from_cart",
    description: "Remove all packs of the specified SKU already in the draft cart.",
    parameters: { type: Type.OBJECT, properties: { sku }, required: ["sku"] },
  },
  {
    name: "get_cart",
    description: "Retrieve the current order status, cart lines and exact INR totals.",
  },
  {
    name: "review_order",
    description: "Prepare the current draft for review. Read back all lines, quantities, pack sizes, and the INR total, then ask the retailer to explicitly confirm using a returned phrase or the order panel.",
  },
  {
    name: "confirm_order",
    description: "Confirm a reviewed demo order only after explicit retailer consent in a subsequent turn. Use the latest reviewId. Wait for a successful tool result before saying the demo order is confirmed.",
    parameters: {
      type: Type.OBJECT,
      properties: { reviewId: { type: Type.INTEGER, description: "ID returned by the most recent review_order." } },
      required: ["reviewId"],
    },
  },
].map((declaration) => ({ ...declaration, behavior: Behavior.BLOCKING }));

