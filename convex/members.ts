import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";
import { components } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { type MutationCtx, mutation, type QueryCtx, query } from "./_generated/server";
import { requireRole } from "./access";
import { role } from "./schema";

/* Expected failures are returned, not thrown, so the client doesn't log them as errors */
const fail = (error: string) => ({ ok: false as const, error });
const failure = v.object({ ok: v.literal(false), error: v.string() });
const ok = v.object({ ok: v.literal(true) });

export const add = mutation({
  args: { householdId: v.id("households"), username: v.string(), role },
  returns: v.union(v.object({ ok: v.literal(true), membershipId: v.id("memberships") }), failure),
  handler: async (ctx, { householdId, username, role }) => {
    await requireRole(ctx, householdId, "admin");

    const raw = await ctx.runQuery(components.authUsername.public.getUserIdByUsername, {
      username: username.trim(),
    });
    const userId = raw === null ? null : ctx.db.normalizeId("users", raw);
    if (userId === null) return fail("No user with that username");

    const existing = await ctx.db
      .query("memberships")
      .withIndex("by_household_user", (q) => q.eq("householdId", householdId).eq("userId", userId))
      .unique();
    if (existing !== null) return fail("Already a member");

    await removeEmptySoloHouseholds(ctx, userId);
    const membershipId = await ctx.db.insert("memberships", { householdId, userId, role });
    return { ok: true as const, membershipId };
  },
});

/* Deletes households the user runs alone and that hold no products or stock */
async function removeEmptySoloHouseholds(ctx: MutationCtx, userId: Id<"users">) {
  const memberships = await ctx.db
    .query("memberships")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .collect();

  for (const m of memberships) {
    if (m.role !== "admin") continue;
    const h = m.householdId;

    const members = await ctx.db
      .query("memberships")
      .withIndex("by_household", (q) => q.eq("householdId", h))
      .take(2);
    if (members.length > 1) continue;
    if (
      await ctx.db
        .query("products")
        .withIndex("by_household", (q) => q.eq("householdId", h))
        .first()
    )
      continue;
    if (
      await ctx.db
        .query("stock")
        .withIndex("by_household", (q) => q.eq("householdId", h))
        .first()
    )
      continue;

    for (const table of ["locations", "categories"] as const) {
      const rows = await ctx.db
        .query(table)
        .withIndex("by_household", (q) => q.eq("householdId", h))
        .collect();
      for (const r of rows) await ctx.db.delete(table, r._id);
    }
    await ctx.db.delete("memberships", m._id);
    await ctx.db.delete("households", h);
  }
}

async function adminCount(ctx: QueryCtx, householdeId: Id<"households">) {
  const rows = await ctx.db
    .query("memberships")
    .withIndex("by_household", (q) => q.eq("householdId", householdeId))
    .collect();
  return rows.filter((m) => m.role === "admin").length;
}

async function isLastAdmin(ctx: QueryCtx, m: Doc<"memberships">) {
  return m.role === "admin" && (await adminCount(ctx, m.householdId)) <= 1;
}

const LAST_ADMIN = "A household needs at least one admin";

export const list = query({
  args: { householdId: v.id("households") },
  handler: async (ctx, { householdId }) => {
    await requireRole(ctx, householdId, "admin");
    const rows = await ctx.db
      .query("memberships")
      .withIndex("by_household", (q) => q.eq("householdId", householdId))
      .collect();
    return Promise.all(
      rows.map(async (m) => ({
        membershipId: m._id,
        userId: m.userId,
        role: m.role,
        username: await ctx.runQuery(components.authUsername.public.getUsername, {
          userId: m.userId,
        }),
      })),
    );
  },
});

export const setRole = mutation({
  args: { membershipId: v.id("memberships"), role },
  returns: v.union(ok, failure),
  handler: async (ctx, { membershipId, role }) => {
    const m = await ctx.db.get("memberships", membershipId);
    if (m === null) throw new Error("Member not found");
    await requireRole(ctx, m.householdId, "admin");
    if (role !== "admin" && (await isLastAdmin(ctx, m))) return fail(LAST_ADMIN);
    await ctx.db.patch("memberships", membershipId, { role });
    return { ok: true as const };
  },
});

export const remove = mutation({
  args: { membershipId: v.id("memberships") },
  returns: v.union(ok, failure),
  handler: async (ctx, { membershipId }) => {
    const m = await ctx.db.get("memberships", membershipId);
    if (m === null) throw new Error("Member not found");
    const userId = await getAuthUserId(ctx);
    // Anyone may leave; only admins remove others
    if (m.userId !== userId) await requireRole(ctx, m.householdId, "admin");
    if (await isLastAdmin(ctx, m)) return fail(LAST_ADMIN);
    await ctx.db.delete("memberships", membershipId);
    return { ok: true as const };
  },
});
