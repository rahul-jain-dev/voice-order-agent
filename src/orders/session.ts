import { z } from "zod";
import { findVariant, type CatalogueVariant } from "../catalogue/products.ts";
import { searchProducts } from "../catalogue/search.ts";

const skuInput = z.string().trim().toUpperCase().regex(/^[A-Z0-9-]{1,32}$/);
const quantityInput = z.number().int().min(1).max(10_000);
const lineInput = z.strictObject({ sku: skuInput, quantity: quantityInput });
const addInput = z.strictObject({ items: z.array(lineInput).min(1).max(36) });
const removeInput = z.strictObject({ sku: skuInput });
const emptyInput = z.strictObject({});
const confirmInput = z.strictObject({ reviewId: z.number().int().positive() });

export const confirmationPhrases = ["confirm order", "order confirm karo", "ऑर्डर कन्फर्म करो"];
const acceptedPhrases = new Set([
  ...confirmationPhrases, "confirm the order", "yes confirm order", "yes confirm the order",
  "haan order confirm karo", "हाँ ऑर्डर कन्फर्म करो", "ऑर्डर कंफर्म करो",
  "हाँ ऑर्डर कंफर्म करो", "ऑर्डर पक्का करो",
]);

function isExplicitConsent(text: string) {
  const normalized = text.normalize("NFKC").toLowerCase().trim()
    .replace(/[.!?।]+$/u, "").trim().replace(/\s+/g, " ");
  return acceptedPhrases.has(normalized);
}

type CartItem = CatalogueVariant & { quantity: number };
type Review = {
  id: number;
  readback: "pending" | "speaking" | "complete" | "interrupted";
  voiceApproved: boolean;
};

export type OrderSnapshot = {
  status: "draft" | "confirmed";
  confirmation?: { reference: string; confirmedAt: string };
  reviewId: number | null;
  items: {
    sku: string;
    name: string;
    brand: string;
    pack: string;
    quantity: number;
    unitPriceInr: number;
    lineTotalInr: number;
    unitPricePaise: number;
    lineTotalPaise: number;
  }[];
  totalInr: number;
  totalPaise: number;
  currency: "INR";
  demoData: true;
};

type ToolResult = Record<string, unknown>;
type CartChange = (items: Map<string, CartItem>) => ToolResult | void;

function failure(code: string, error: string, details?: Record<string, unknown>) {
  return { code, error, ...details };
}

export class OrderSession {
  private items = new Map<string, CartItem>();
  private confirmation?: NonNullable<OrderSnapshot["confirmation"]>;
  private review?: Review;
  private nextReviewId = 1;
  private readonly completedCalls = new Map<string, ToolResult>();
  private retailerText = "";
  private composingForReview?: number;
  private readonly onChange: (order: OrderSnapshot, feedback: string) => void;

  constructor(onChange: (order: OrderSnapshot, feedback: string) => void = () => {}) {
    this.onChange = onChange;
  }

  snapshot(): OrderSnapshot {
    let totalPaise = 0;
    const items = Array.from(this.items.values(), ({ sku, name, brand, pack, quantity, pricePaise }) => {
      const linePaise = pricePaise * quantity;
      totalPaise += linePaise;
      return {
        sku, name, brand, pack, quantity,
        unitPricePaise: pricePaise, lineTotalPaise: linePaise,
        unitPriceInr: pricePaise / 100, lineTotalInr: linePaise / 100,
      };
    });

    return {
      status: this.confirmation ? "confirmed" : "draft",
      ...(this.confirmation && { confirmation: { ...this.confirmation } }),
      reviewId: this.review?.id ?? null,
      items,
      totalInr: totalPaise / 100,
      totalPaise,
      currency: "INR",
      demoData: true,
    };
  }

  execute(id: string, name: string, args: unknown): ToolResult {
    if (!id.trim()) return failure("missing_call_id", "A Gemini tool call ID is required.");
    const previous = this.completedCalls.get(id);
    if (previous) return previous;
    const result = this.runTool(name, args === undefined ? {} : args);
    this.completedCalls.set(id, result);
    return result;
  }

  observeRetailer(text: string | undefined, finished: boolean | undefined) {
    if (text && !this.retailerText) {
      this.composingForReview = this.review?.readback === "complete" ? this.review.id : undefined;
      if (this.review) this.review.voiceApproved = false;
    }
    this.retailerText += text ?? "";
    if (finished) {
      if (this.review && this.review.id === this.composingForReview) {
        this.review.voiceApproved = isExplicitConsent(this.retailerText);
      }
      this.clearRetailerText();
    }
  }

  observeAgentAudio() {
    if (this.review?.readback === "pending") this.review.readback = "speaking";
  }

  completeAgentTurn() {
    if (this.review) {
      if (this.review.readback === "speaking") this.review.readback = "complete";
      if (this.review.readback === "pending") this.review.readback = "interrupted";
      this.review.voiceApproved = false;
    }
  }

  interruptAgentTurn() {
    if (this.review) {
      if (this.review.readback !== "complete") this.review.readback = "interrupted";
      this.review.voiceApproved = false;
    }
    this.composingForReview = undefined;
  }

  confirmFromPanel(reviewId: number) {
    return this.confirm(reviewId, "panel");
  }

  private clearRetailerText() {
    this.retailerText = "";
    this.composingForReview = undefined;
  }

  private runTool(name: string, args: unknown): ToolResult {
    switch (name) {
      case "search_products":
        return searchProducts(args);
      case "get_cart":
        if (emptyInput.safeParse(args).success) return { order: this.snapshot() };
        break;
      case "review_order":
        if (emptyInput.safeParse(args).success) return this.reviewOrder();
        break;
      case "confirm_order": {
        const parsed = confirmInput.safeParse(args);
        if (parsed.success) return this.confirm(parsed.data.reviewId, "voice");
        break;
      }
      case "add_to_cart": {
        const parsed = addInput.safeParse(args);
        if (parsed.success) {
          return this.changeCart("Items added to the order.", (items) => {
            for (const { sku, quantity } of parsed.data.items) {
              const error = this.setQuantity(items, sku, (items.get(sku)?.quantity ?? 0) + quantity);
              if (error) return error;
            }
          });
        }
        break;
      }
      case "update_cart_quantity": {
        const parsed = lineInput.safeParse(args);
        if (parsed.success) {
          const { sku, quantity } = parsed.data;
          return this.changeCart("Quantity updated.", (items) => this.requireItem(items, sku) ?? this.setQuantity(items, sku, quantity));
        }
        break;
      }
      case "remove_from_cart": {
        const parsed = removeInput.safeParse(args);
        if (parsed.success) {
          const { sku } = parsed.data;
          return this.changeCart("Item removed from the order.", (items) => {
            const error = this.requireItem(items, sku);
            if (error) return error;
            items.delete(sku);
          });
        }
        break;
      }
      default:
        return failure("unknown_tool", "Unsupported order tool.");
    }
    return failure("invalid_arguments", "Check the tool schema and provide valid arguments.");
  }

  private requireItem(items: Map<string, CartItem>, sku: string) {
    if (!findVariant(sku)) return failure("invalid_sku", "That SKU does not exist in the catalogue.", { sku });
    if (!items.has(sku)) return failure("not_in_cart", "That SKU is not in the cart.", { sku });
  }

  private setQuantity(items: Map<string, CartItem>, sku: string, quantity: number) {
    const product = findVariant(sku);
    if (!product) return failure("invalid_sku", "That SKU does not exist in the catalogue.", { sku });
    if (quantity > product.stock) {
      return failure(product.stock === 0 ? "out_of_stock" : "insufficient_stock",
        product.stock === 0 ? "This SKU is out of stock." : "The requested quantity exceeds demo stock.",
        { sku, availableStock: product.stock, requestedQuantity: quantity });
    }
    items.set(sku, { ...product, quantity });
  }

  private changeCart(feedback: string, change: CartChange) {
    if (this.confirmation) return failure("already_confirmed", "This order is confirmed. Start a new conversation for another order.");
    const nextItems = new Map(this.items);
    const error = change(nextItems);
    if (error) return error;
    this.items = nextItems;
    this.review = undefined;
    return this.publish(feedback);
  }

  private reviewOrder() {
    if (this.confirmation) return failure("already_confirmed", "This order is already confirmed.");
    if (!this.items.size) return failure("empty_cart", "Add at least one item before reviewing the order.");

    this.review = { id: this.nextReviewId++, readback: "pending", voiceApproved: false };
    return { ...this.publish("Order ready for review."), confirmationPhrases };
  }

  private confirm(reviewId: number, source: "voice" | "panel") {
    if (this.confirmation) return failure("already_confirmed", "This order is already confirmed.", { order: this.snapshot() });
    if (!this.items.size) return failure("empty_cart", "An empty cart cannot be confirmed.");
    if (!this.review || this.review.id !== reviewId) {
      return failure("review_required", "Review the current cart and read it back before requesting confirmation.");
    }
    if (source === "voice" && !this.review.voiceApproved) {
      return failure("consent_required", "Wait for explicit confirmation after reading back the order. The retailer can say a supported confirmation phrase again or use the order panel.");
    }

    this.confirmation = {
      reference: "DEMO-" + crypto.randomUUID().toUpperCase(),
      confirmedAt: new Date().toISOString(),
    };
    this.review = undefined;
    return this.publish("Demo order confirmed. PDF and CSV are ready.");
  }

  private publish(feedback: string) {
    const order = this.snapshot();
    this.onChange(order, feedback);
    return { order };
  }
}
