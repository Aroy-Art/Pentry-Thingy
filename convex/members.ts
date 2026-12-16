import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";
import { handler } from "next/dist/build/templates/pages";
import { components } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { type MutationCtx, mutation, QueryCtx, query } from "./_generated/server";
import { requireRole } from "./access";
import { role } from "./schema";

export const add = mutation({
  args: { householdId: v.id("households"), username: v.string(), role },
  returns: v.id("memberships"),
  handler: async (ctx, { householdId, username, role }) => {
    await requireRole(ctx, householdId, "admin");

    const raw = await ctx.runQuery(components.authUsername.public.getUserIdByUsername, {
      username: username.trim(),
    });
    const userId = raw === null ? null : ctx.db.normalizeId("users", raw);
    if (userId === null) throw new Error("No user with that username");

    const existing = await ctx.db
      .query("memberships")
      .withIndex("by_household_user", (q) => q.eq("householdId", householdId).eq("userId", userId))
      .unique();
    if (existing !== null) throw new Error("Already a member");

    await removeEmptySoloHouseholds(ctx, userId);
    return await ctx.db.insert("memberships", { householdId, userId, role });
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

async function assertNotLastAdmin(ctx: QueryCtx, m: Doc<"memberships">) {
  if (m.role === "admin" && (await adminCount(ctx, m.householdId)) <= 1) {
    throw new Error("A household needs at least one admin");
  }
}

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
  returns: v.null(),
  handler: async (ctx, { membershipId, role }) => {
    const m = await ctx.db.get("memberships", membershipId);
    if (m === null) throw new Error("Member not found");
    await requireRole(ctx, m.householdId, "admin");
    if (role !== "admin") await assertNotLastAdmin(ctx, m);
    await ctx.db.patch("memberships", membershipId, { role });
    return null;
  },
});

export const remove = mutation({
  args: { membershipId: v.id("memberships") },
  returns: v.null(),
  handler: async (ctx, { membershipId }) => {
    const m = await ctx.db.get("memberships", membershipId);
    if (m === null) throw new Error("Member not found");
    const userId = await getAuthUserId(ctx);
    // Anyone may leave; only admins remove others
    if (m.userId !== userId) await requireRole(ctx, m.householdId, "admin");
    await assertNotLastAdmin(ctx, m);
    await ctx.db.delete("memberships", membershipId);
    return null;
  },
});
