import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { type MutationCtx, mutation, query } from "./_generated/server";
import { requireRole } from "./access";
import { stockLevel, unit } from "./schema";
import { assertBaseAmount, fromBase, sameDimension, toBase, type Unit } from "./units";

/* Loads a stock entry and checks the user may edit it */
async function ownEntry(ctx: MutationCtx, id: Id<"stock">) {
  const entry = await ctx.db.get("stock", id);
  if (entry === null) throw new Error("Stock entry not found");
  await requireRole(ctx, entry.householdId, "editor");
  return entry;
}

async function householdLocation(
  ctx: MutationCtx,
  householdId: Id<"households">,
  id: Id<"locations">,
) {
  const location = await ctx.db.get("locations", id);
  if (location === null || location.householdId !== householdId) {
    throw new Error("Location not found");
  }
  return location;
}

function checkUnit(product: Doc<"products">, u: Unit) {
  if (!sameDimension(product.defaultUnit, u)) {
    throw new Error(`Unit ${u} doesn't fit a product measured in ${product.defaultUnit}`);
  }
}

// Base amount of `quantity` in `u`, which must share the entry's dimension
function amountFor(entry: Doc<"stock">, quantity: number, u: Unit) {
  if (!sameDimension(u, entry.unit)) throw new Error(`Can't use ${u} with ${entry.unit}`);
  return toBase(quantity, u);
}

/* Writes a new amount; nothing left deletes the entry */
async function setAmount(ctx: MutationCtx, entry: Doc<"stock">, amount: number) {
  if (amount === 0) {
    await ctx.db.delete("stock", entry._id);
    return;
  }
  assertBaseAmount(amount);
  await ctx.db.patch("stock", entry._id, { amount, updatedAt: Date.now() });
}

/* Takes `taken` base units out of the entry */
async function takeOut(ctx: MutationCtx, entry: Doc<"stock">, taken: number) {
  let left = entry.amount - taken;
  if (left < 0) {
    // A marked entry already holds less than `amount`, so running past it means it's empty
    if (entry.level === undefined) throw new Error("Not that much in stock");
    left = 0;
  }
  await setAmount(ctx, entry, left);
}

export const list = query({
  args: { householdId: v.id("households") },
  handler: async (ctx, { householdId }) => {
    await requireRole(ctx, householdId, "viewer");
    const entries = await ctx.db
      .query("stock")
      .withIndex("by_household", (q) => q.eq("householdId", householdId))
      .collect();
    // `quantity` is for display; `amount` stays the source of truth
    return entries.map((e) => ({ ...e, quantity: fromBase(e.amount, e.unit) }));
  },
});

// Adding stock always takes an exact amount
export const add = mutation({
  args: {
    productId: v.id("products"),
    locationId: v.id("locations"),
    quantity: v.number(),
    unit,
    purchasedAt: v.optional(v.number()),
    expiresAt: v.optional(v.number()),
  },
  returns: v.id("stock"),
  handler: async (ctx, args) => {
    const product = await ctx.db.get("products", args.productId);
    if (product === null) throw new Error("Product not found");
    await requireRole(ctx, product.householdId, "editor");
    await householdLocation(ctx, product.householdId, args.locationId);
    checkUnit(product, args.unit);
    const amount = toBase(args.quantity, args.unit);
    if (amount === 0) throw new Error("Quantity must be more than 0");
    return await ctx.db.insert("stock", {
      householdId: product.householdId,
      productId: args.productId,
      locationId: args.locationId,
      amount,
      unit: args.unit,
      purchasedAt: args.purchasedAt,
      expiresAt: args.expiresAt,
      updatedAt: Date.now(),
    });
  },
});

// The +/− buttons: changes the amount by `delta` (negative takes out). Reaching 0 deletes it
export const adjust = mutation({
  args: { id: v.id("stock"), delta: v.number(), unit: v.optional(unit) },
  returns: v.null(),
  handler: async (ctx, { id, delta, unit: u }) => {
    const entry = await ownEntry(ctx, id);
    const change = amountFor(entry, Math.abs(delta), u ?? entry.unit);
    if (delta < 0) await takeOut(ctx, entry, change);
    else await setAmount(ctx, entry, entry.amount + change);
    return null;
  },
});

// Takes out a measured amount: "used 200 g". Removes the entry when nothing is left
export const consume = mutation({
  args: { id: v.id("stock"), quantity: v.number(), unit: v.optional(unit) },
  returns: v.null(),
  handler: async (ctx, { id, quantity, unit: u }) => {
    const entry = await ownEntry(ctx, id);
    await takeOut(ctx, entry, amountFor(entry, quantity, u ?? entry.unit));
    return null;
  },
});

// Moves the whole entry, or with `quantity` splits that much off into a new entry
// at the other location (keeping its dates). Returns the entry now at `locationId`
export const move = mutation({
  args: {
    id: v.id("stock"),
    locationId: v.id("locations"),
    quantity: v.optional(v.number()),
    unit: v.optional(unit),
  },
  returns: v.id("stock"),
  handler: async (ctx, { id, locationId, quantity, unit: u }) => {
    const entry = await ownEntry(ctx, id);
    await householdLocation(ctx, entry.householdId, locationId);
    if (locationId === entry.locationId) throw new Error("Already in that location");

    const moved =
      quantity === undefined ? entry.amount : amountFor(entry, quantity, u ?? entry.unit);
    if (moved === entry.amount) {
      await ctx.db.patch("stock", id, { locationId, updatedAt: Date.now() });
      return id;
    }
    if (moved === 0) throw new Error("Quantity must be more than 0");
    // What's left of a marked entry is unknown, so a part can't be measured off it
    if (entry.level !== undefined) throw new Error("Set the exact amount before moving part of it");
    if (moved > entry.amount) throw new Error("Not that much in stock");

    await setAmount(ctx, entry, entry.amount - moved);
    return await ctx.db.insert("stock", {
      householdId: entry.householdId,
      productId: entry.productId,
      locationId,
      amount: moved,
      unit: entry.unit,
      purchasedAt: entry.purchasedAt,
      expiresAt: entry.expiresAt,
      updatedAt: Date.now(),
    });
  },
});

// Sets what's left after measuring; clears any partial / low mark
// Also lets you update the best-before date
export const set = mutation({
  args: {
    id: v.id("stock"),
    quantity: v.number(),
    unit: v.optional(unit),
    expiresAt: v.optional(v.union(v.number(), v.null())),
  },
  returns: v.null(),
  handler: async (ctx, { id, quantity, unit: u, expiresAt }) => {
    const entry = await ownEntry(ctx, id);
    const displayUnit = u ?? entry.unit;
    const product = await ctx.db.get("products", entry.productId);
    if (product !== null) checkUnit(product, displayUnit);
    const amount = toBase(quantity, displayUnit);
    if (amount === 0) {
      await ctx.db.delete("stock", id);
      return null;
    }
    await ctx.db.patch("stock", id, {
      amount,
      unit: displayUnit,
      level: undefined,
      // only update date if new value was provided
      ...(expiresAt !== undefined ? { expiresAt: expiresAt ?? undefined } : {}),
      updatedAt: Date.now(),
    });
    return null;
  },
});

// Usage without measuring: partially used, almost out, or used up / out (deletes it)
export const mark = mutation({
  args: { id: v.id("stock"), level: v.union(stockLevel, v.literal("out")) },
  returns: v.null(),
  handler: async (ctx, { id, level }) => {
    await ownEntry(ctx, id);
    if (level === "out") {
      await ctx.db.delete("stock", id);
      return null;
    }
    await ctx.db.patch("stock", id, { level, updatedAt: Date.now() });
    return null;
  },
});

export const remove = mutation({
  args: { id: v.id("stock") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    await ownEntry(ctx, id);
    await ctx.db.delete("stock", id);
    return null;
  },
});
