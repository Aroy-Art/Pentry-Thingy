import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { type MutationCtx, mutation, type QueryCtx, query } from "./_generated/server";
import { requireRole } from "./access";
import { unit } from "./schema";
import { sameDimension, toBase, type Unit } from "./units";

function cleanName(name: string) {
  const trimmed = name.trim();
  if (trimmed === "") throw new Error("Product name can't be empty");
  return trimmed;
}

// Blank optional text is stored as missing
function cleanOptional(text: string | undefined) {
  const trimmed = text?.trim();
  return trimmed === "" ? undefined : trimmed;
}

async function assertCategory(
  ctx: QueryCtx,
  householdId: Id<"households">,
  id: Id<"categories"> | undefined,
) {
  if (id === undefined) return;
  const category = await ctx.db.get("categories", id);
  if (category === null || category.householdId !== householdId) {
    throw new Error("Category not found");
  }
}

async function assertLocation(
  ctx: QueryCtx,
  householdId: Id<"households">,
  id: Id<"locations"> | undefined,
) {
  if (id === undefined) return;
  const location = await ctx.db.get("locations", id);
  if (location === null || location.householdId !== householdId) {
    throw new Error("Location not found");
  }
}

// A barcode points at one product per household, so a scan finds exactly one
async function assertBarcodeFree(
  ctx: QueryCtx,
  householdId: Id<"households">,
  barcode: string | undefined,
  except?: Id<"products">,
) {
  if (barcode === undefined) return;
  const other = await ctx.db
    .query("products")
    .withIndex("by_household_barcode", (q) =>
      q.eq("householdId", householdId).eq("barcode", barcode),
    )
    .first();
  if (other !== null && other._id !== except) {
    throw new Error(`Barcode ${barcode} already belongs to ${other.name}`);
  }
}

// Default size is entered in the product's unit and stored in base units
function sizeAmount(size: number | undefined, u: Unit) {
  if (size === undefined) return undefined;
  const amount = toBase(size, u);
  if (amount === 0) throw new Error("Default size must be more than 0");
  return amount;
}

// Uploads must be images; anything else is deleted so it doesn't linger in storage
async function assertImage(ctx: MutationCtx, id: Id<"_storage"> | undefined) {
  if (id === undefined) return;
  const file = await ctx.db.system.get("_storage", id);
  if (file === null) throw new Error("Image not found");
  if (!file.contentType?.startsWith("image/")) {
    await ctx.storage.delete(id);
    throw new Error("Product image must be an image file");
  }
}

// Adds a short-lived URL for the product's image, or null when it has none
async function withImageUrl(ctx: QueryCtx, product: Doc<"products">) {
  const imageUrl = product.imageId ? await ctx.storage.getUrl(product.imageId) : null;
  return { ...product, imageUrl };
}

/* Loads a product and checks the user may edit it */
async function editableProduct(ctx: MutationCtx, id: Id<"products">) {
  const product = await ctx.db.get("products", id);
  if (product === null) throw new Error("Product not found");
  await requireRole(ctx, product.householdId, "editor");
  return product;
}

export const list = query({
  args: { householdId: v.id("households") },
  handler: async (ctx, { householdId }) => {
    await requireRole(ctx, householdId, "viewer");
    const rows = await ctx.db
      .query("products")
      .withIndex("by_household", (q) => q.eq("householdId", householdId))
      .collect();
    rows.sort((a, b) => a.name.localeCompare(b.name));
    return await Promise.all(rows.map((p) => withImageUrl(ctx, p)));
  },
});

// Null when the product doesn't exist (e.g. just removed); throws for non-members
export const get = query({
  args: { id: v.id("products") },
  handler: async (ctx, { id }) => {
    const product = await ctx.db.get("products", id);
    if (product === null) return null;
    await requireRole(ctx, product.householdId, "viewer");
    return await withImageUrl(ctx, product);
  },
});

// Step 1 of adding a product image: POST the file here, then pass the returned
// storageId as `imageId` to create / update
export const generateUploadUrl = mutation({
  args: { householdId: v.id("households") },
  returns: v.string(),
  handler: async (ctx, { householdId }) => {
    await requireRole(ctx, householdId, "editor");
    return await ctx.storage.generateUploadUrl();
  },
});

export const create = mutation({
  args: {
    householdId: v.id("households"),
    name: v.string(),
    categoryId: v.optional(v.id("categories")),
    defaultLocationId: v.optional(v.id("locations")),
    defaultUnit: unit,
    // In defaultUnit
    defaultSize: v.optional(v.number()),
    barcode: v.optional(v.string()),
    notes: v.optional(v.string()),
    imageId: v.optional(v.id("_storage")),
  },
  returns: v.id("products"),
  handler: async (ctx, args) => {
    const { householdId } = args;
    await requireRole(ctx, householdId, "editor");
    const barcode = cleanOptional(args.barcode);
    await assertCategory(ctx, householdId, args.categoryId);
    await assertLocation(ctx, householdId, args.defaultLocationId);
    await assertBarcodeFree(ctx, householdId, barcode);
    await assertImage(ctx, args.imageId);
    return await ctx.db.insert("products", {
      householdId,
      name: cleanName(args.name),
      categoryId: args.categoryId,
      defaultLocationId: args.defaultLocationId,
      defaultUnit: args.defaultUnit,
      defaultSize: sizeAmount(args.defaultSize, args.defaultUnit),
      barcode,
      notes: cleanOptional(args.notes),
      imageId: args.imageId,
    });
  },
});

// Left out = unchanged; null clears an optional field
export const update = mutation({
  args: {
    id: v.id("products"),
    name: v.optional(v.string()),
    categoryId: v.optional(v.union(v.id("categories"), v.null())),
    defaultLocationId: v.optional(v.union(v.id("locations"), v.null())),
    defaultUnit: v.optional(unit),
    // In the new defaultUnit when it's given, else the current one
    defaultSize: v.optional(v.union(v.number(), v.null())),
    barcode: v.optional(v.union(v.string(), v.null())),
    notes: v.optional(v.union(v.string(), v.null())),
    imageId: v.optional(v.union(v.id("_storage"), v.null())),
  },
  returns: v.null(),
  handler: async (ctx, { id, ...args }) => {
    const product = await editableProduct(ctx, id);
    const { householdId } = product;
    const patch: Partial<Doc<"products">> = {};

    if (args.name !== undefined) patch.name = cleanName(args.name);
    if (args.categoryId !== undefined) {
      patch.categoryId = args.categoryId ?? undefined;
      await assertCategory(ctx, householdId, patch.categoryId);
    }
    if (args.defaultLocationId !== undefined) {
      patch.defaultLocationId = args.defaultLocationId ?? undefined;
      await assertLocation(ctx, householdId, patch.defaultLocationId);
    }
    if (args.barcode !== undefined) {
      patch.barcode = cleanOptional(args.barcode ?? undefined);
      await assertBarcodeFree(ctx, householdId, patch.barcode, id);
    }
    if (args.notes !== undefined) patch.notes = cleanOptional(args.notes ?? undefined);
    if (args.imageId !== undefined) {
      patch.imageId = args.imageId ?? undefined;
      await assertImage(ctx, patch.imageId);
    }

    if (args.defaultUnit !== undefined && args.defaultUnit !== product.defaultUnit) {
      // Stock amounts are stored in the product's dimension, so g → l would break them
      if (!sameDimension(args.defaultUnit, product.defaultUnit)) {
        const stock = await ctx.db
          .query("stock")
          .withIndex("by_product", (q) => q.eq("productId", id))
          .first();
        if (stock !== null) {
          throw new Error(
            `Can't switch from ${product.defaultUnit} to ${args.defaultUnit} while the product is in stock`,
          );
        }
      }
      patch.defaultUnit = args.defaultUnit;
      // A size in another dimension means nothing anymore (500 g isn't a volume)
      if (!sameDimension(args.defaultUnit, product.defaultUnit)) patch.defaultSize = undefined;
    }
    if (args.defaultSize !== undefined) {
      patch.defaultSize = sizeAmount(
        args.defaultSize ?? undefined,
        args.defaultUnit ?? product.defaultUnit,
      );
    }

    await ctx.db.patch("products", id, patch);
    // The replaced or cleared image isn't referenced anywhere else
    if (args.imageId !== undefined && product.imageId && product.imageId !== patch.imageId) {
      await ctx.storage.delete(product.imageId);
    }
    return null;
  },
});

// Removes the product and all of its stock entries
export const remove = mutation({
  args: { id: v.id("products") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const product = await editableProduct(ctx, id);
    const stock = await ctx.db
      .query("stock")
      .withIndex("by_product", (q) => q.eq("productId", id))
      .collect();
    for (const entry of stock) await ctx.db.delete("stock", entry._id);
    await ctx.db.delete("products", id);
    if (product.imageId) await ctx.storage.delete(product.imageId);
    return null;
  },
});
