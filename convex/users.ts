import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";
import { internalMutation, query } from "./_generated/server";
import { seedHousehold } from "./seed";

const method = v.object({
  name: v.literal("usernamePassword"),
  profile: v.object({}),
});

export const createUser = internalMutation({
  args: { method },
  returns: v.id("users"),
  handler: async (ctx) => {
    const now = Date.now();
    const userId = await ctx.db.insert("users", { createdAt: now });
    // Every user starts with a household of their own, which they run
    const householdId = await ctx.db.insert("households", { name: "Home", createdAt: now });
    await ctx.db.insert("memberships", { householdId, userId, role: "admin" });
    await seedHousehold(ctx, householdId);
    return userId;
  },
});

export const onSignIn = internalMutation({
  args: { method, userId: v.id("users") },
  returns: v.null(),
  handler: async (ctx, { userId }) => {
    await ctx.db.patch("users", userId, { lastSignInAt: Date.now() });
    return null;
  },
});

export const viewer = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    return userId === null ? null : await ctx.db.get("users", userId);
  },
});
