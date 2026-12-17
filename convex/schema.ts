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

export const role = v.union(v.literal("admin"), v.literal("editor"), v.literal("viewer"));

export const locationKind = v.union(
  v.literal("fridge"),
  v.literal("freezer"),
  v.literal("pantry"),
  v.literal("other"),
);

// Usage people mark instead of measuring: partially used, almost out
export const stockLevel = v.union(v.literal("partial"), v.literal("low"));

export default defineSchema({
  users: defineTable({
    createdAt: v.number(),
    lastSignInAt: v.optional(v.number()),
  }),

  households: defineTable({
    name: v.string(),
    createdAt: v.number(),
  }),

  memberships: defineTable({
    householdId: v.id("households"),
    userId: v.id("users"),
    role,
  })
    .index("by_user", ["userId"])
    .index("by_household", ["householdId"])
    .index("by_household_user", ["householdId", "userId"]),

  locations: defineTable({
    householdId: v.id("households"),
    name: v.string(),
    kind: locationKind,
    sort: v.optional(v.number()),
  }).index("by_household", ["householdId"]),

  categories: defineTable({
    householdId: v.id("households"),
    name: v.string(),
    color: v.optional(v.string()),
    sort: v.optional(v.number()),
  }).index("by_household", ["householdId"]),

  products: defineTable({
    householdId: v.id("households"),
    name: v.string(),
    categoryId: v.optional(v.id("categories")),
    defaultLocationId: v.optional(v.id("locations")),
    // Fixes the product's dimension: stock of it is always counted, weighed or measured
    defaultUnit: unit,
    // Usual amount bought at once (500 g butter, 1 l milk), in base units like
    // stock amounts (see units.ts). Prefills the quantity when adding stock
    defaultSize: v.optional(v.number()),
    barcode: v.optional(v.string()),
    notes: v.optional(v.string()),
    // Photo of the product, shown on the inventory shelves
    imageId: v.optional(v.id("_storage")),
  })
    .index("by_household", ["householdId"])
    .index("by_household_category", ["householdId", "categoryId"])
    .index("by_household_barcode", ["householdId", "barcode"])
    .searchIndex("search_name", { searchField: "name", filterFields: ["householdId"] }),

  stock: defineTable({
    householdId: v.id("households"),
    productId: v.id("products"),
    locationId: v.id("locations"),
    // Whole number of base units for the unit's dimension (see units.ts):
    // 0.915 kg → 915000 mg. Write via toBase(), read via fromBase()
    amount: v.number(),
    // Unit to show the amount in; same dimension as the product's defaultUnit
    unit,
    // Rough usage marked without measuring. When set, `amount` is the last exact
    // amount and what's left is less; a new exact amount clears it. Out = entry deleted
    level: v.optional(stockLevel),
    purchasedAt: v.optional(v.number()),
    expiresAt: v.optional(v.number()),
    updatedAt: v.number(),
  })
    .index("by_household", ["householdId"])
    .index("by_product", ["productId"])
    .index("by_location", ["locationId"])
    .index("by_household_expires", ["householdId", "expiresAt"])
    .index("by_household_level", ["householdId", "level"]),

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
