import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { type MutationCtx, mutation, type QueryCtx, query } from "./_generated/server";
import { requireRole } from "./access";

async function householdCategories(ctx: QueryCtx, householdId: Id<"households">) {
  const rows = await ctx.db
    .query("categories")
    .withIndex("by_household", (q) => q.eq("householdId", householdId))
    .collect();
  // Unsorted ones (e.g. freshly seeded) go last, in creation order
  return rows.sort(
    (a, b) =>
      (a.sort ?? Number.POSITIVE_INFINITY) - (b.sort ?? Number.POSITIVE_INFINITY) ||
      a._creationTime - b._creationTime,
  );
}

function cleanName(name: string) {
  const trimmed = name.trim();
  if (trimmed === "") throw new Error("Category name can't be empty");
  return trimmed;
}

async function assertUniqueName(
  ctx: QueryCtx,
  householdId: Id<"households">,
  name: string,
  except?: Id<"categories">,
) {
  const rows = await householdCategories(ctx, householdId);
  const lower = name.toLowerCase();
  if (rows.some((c) => c._id !== except && c.name.toLowerCase() === lower)) {
    throw new Error(`A category called "${name}" already exists`);
  }
}

/* Loads a category and checks the user may edit it */
async function editableCategory(ctx: MutationCtx, id: Id<"categories">) {
  const category = await ctx.db.get("categories", id);
  if (category === null) throw new Error("Category not found");
  await requireRole(ctx, category.householdId, "editor");
  return category;
}

export const list = query({
  args: { householdId: v.id("households") },
  handler: async (ctx, { householdId }) => {
    await requireRole(ctx, householdId, "viewer");
    return await householdCategories(ctx, householdId);
  },
});

export const create = mutation({
  args: { householdId: v.id("households"), name: v.string(), color: v.optional(v.string()) },
  returns: v.id("categories"),
  handler: async (ctx, { householdId, name, color }) => {
    await requireRole(ctx, householdId, "editor");
    const clean = cleanName(name);
    await assertUniqueName(ctx, householdId, clean);
    const rows = await householdCategories(ctx, householdId);
    // New categories go last. If some are still unsorted, staying unsorted keeps
    // it last (creation order); otherwise it takes the next number
    const sort = rows.some((c) => c.sort === undefined)
      ? undefined
      : rows.reduce((max, c) => Math.max(max, c.sort ?? -1), -1) + 1;
    return await ctx.db.insert("categories", { householdId, name: clean, color, sort });
  },
});

export const rename = mutation({
  args: { id: v.id("categories"), name: v.string() },
  returns: v.null(),
  handler: async (ctx, { id, name }) => {
    const category = await editableCategory(ctx, id);
    const clean = cleanName(name);
    await assertUniqueName(ctx, category.householdId, clean, id);
    await ctx.db.patch("categories", id, { name: clean });
    return null;
  },
});

// Blocked while any product still uses the category
export const remove = mutation({
  args: { id: v.id("categories") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const category = await editableCategory(ctx, id);
    const used = await ctx.db
      .query("products")
      .withIndex("by_household_category", (q) =>
        q.eq("householdId", category.householdId).eq("categoryId", id),
      )
      .first();
    if (used !== null) throw new Error("Category is still used by products");
    await ctx.db.delete("categories", id);
    return null;
  },
});

// Takes every category of the household in the new order; `sort` becomes its position
export const reorder = mutation({
  args: { householdId: v.id("households"), ids: v.array(v.id("categories")) },
  returns: v.null(),
  handler: async (ctx, { householdId, ids }) => {
    await requireRole(ctx, householdId, "editor");
    const rows = await householdCategories(ctx, householdId);
    const known = new Set(rows.map((c) => c._id));
    const given = new Set(ids);
    if (given.size !== ids.length) throw new Error("A category is listed twice");
    if (ids.length !== rows.length || ids.some((id) => !known.has(id))) {
      throw new Error("Order must list every category of the household once");
    }
    for (const [i, id] of ids.entries()) {
      await ctx.db.patch("categories", id, { sort: i });
    }
    return null;
  },
});
