import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { type MutationCtx, mutation, type QueryCtx, query } from "./_generated/server";
import { requireRole } from "./access";

/* Expected failures are returned, not thrown, so the client doesn't log them as errors */
const fail = (error: string) => ({ ok: false as const, error });
const failure = v.object({ ok: v.literal(false), error: v.string() });
const ok = v.object({ ok: v.literal(true) });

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

/* Returns why the (trimmed) name can't be used, or null if it's fine */
async function nameProblem(
  ctx: QueryCtx,
  householdId: Id<"households">,
  name: string,
  except?: Id<"categories">,
) {
  if (name === "") return "Category name can't be empty";
  const rows = await householdCategories(ctx, householdId);
  const lower = name.toLowerCase();
  if (rows.some((c) => c._id !== except && c.name.toLowerCase() === lower)) {
    return `A category called "${name}" already exists`;
  }
  return null;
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
  returns: v.union(v.object({ ok: v.literal(true), id: v.id("categories") }), failure),
  handler: async (ctx, { householdId, name, color }) => {
    await requireRole(ctx, householdId, "editor");
    const clean = name.trim();
    const problem = await nameProblem(ctx, householdId, clean);
    if (problem !== null) return fail(problem);
    const rows = await householdCategories(ctx, householdId);
    // New categories go last. If some are still unsorted, staying unsorted keeps
    // it last (creation order); otherwise it takes the next number
    const sort = rows.some((c) => c.sort === undefined)
      ? undefined
      : rows.reduce((max, c) => Math.max(max, c.sort ?? -1), -1) + 1;
    const id = await ctx.db.insert("categories", { householdId, name: clean, color, sort });
    return { ok: true as const, id };
  },
});

export const rename = mutation({
  args: { id: v.id("categories"), name: v.string() },
  returns: v.union(ok, failure),
  handler: async (ctx, { id, name }) => {
    const category = await editableCategory(ctx, id);
    const clean = name.trim();
    const problem = await nameProblem(ctx, category.householdId, clean, id);
    if (problem !== null) return fail(problem);
    await ctx.db.patch("categories", id, { name: clean });
    return { ok: true as const };
  },
});

// Blocked while any product still uses the category
export const remove = mutation({
  args: { id: v.id("categories") },
  returns: v.union(ok, failure),
  handler: async (ctx, { id }) => {
    const category = await editableCategory(ctx, id);
    const used = await ctx.db
      .query("products")
      .withIndex("by_household_category", (q) =>
        q.eq("householdId", category.householdId).eq("categoryId", id),
      )
      .first();
    if (used !== null) {
      return fail("This category cannot be deleted because it is used by existing products.");
    }
    await ctx.db.delete("categories", id);
    return { ok: true as const };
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
