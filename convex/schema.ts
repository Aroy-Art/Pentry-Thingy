import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { UNIT_KEYS } from "./units";

export const unit = v.union(...UNIT_KEYS.map((u) => v.literal(u)));

export const receiptItem = v.object({
  name: v.string(),
  // How much was bought, in `unit` (e.g. 0.915 kg of bananas, 2 pcs of butter)
  quantity: v.number(),
  unit: v.optional(unit),
  unitPrice: v.optional(v.number()),
  // Line total before discount, not unit price
  price: v.number(),
  // Negative; from a rabatt line printed under the item
  discount: v.optional(v.number()),
  // Package contents from the name, e.g. "SMÖR 500G" → 500 g
  size: v.optional(v.number()),
  sizeUnit: v.optional(unit),
});

export const receiptData = v.object({
  merchant: v.union(v.string(), v.null()),
  // YYYY-MM-DD
  date: v.union(v.string(), v.null()),
  currency: v.union(v.string(), v.null()),
  items: v.array(receiptItem),
  // Whole-receipt discounts (bonus, member offers); amounts are negative
  discounts: v.optional(v.array(v.object({ name: v.string(), amount: v.number() }))),
  tax: v.union(v.number(), v.null()),
  total: v.union(v.number(), v.null()),
});

export default defineSchema({
  users: defineTable({
    createdAt: v.number(),
    lastSignInAt: v.optional(v.number()),
  }),

  receipts: defineTable({
    userId: v.id("users"),
    imageId: v.id("_storage"),
    // User already cropped and flattened the image to the receipt on upload
    cropped: v.optional(v.boolean()),
    status: v.union(v.literal("pending"), v.literal("done"), v.literal("error")),
    data: v.optional(receiptData),
    // Items + tax don't add up to total; user should check the numbers
    needsReview: v.optional(v.boolean()),
    error: v.optional(v.string()),
    model: v.optional(v.string()),
    durationMs: v.optional(v.number()),
  }).index("by_user", ["userId"]),
});
