import { getAuthUserId } from "@convex-dev/auth/server";
import { query } from "./_generated/server";

export const currentHousehold = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return null;
    const membership = await ctx.db
      .query("memberships")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    if (membership === null) return null;
    const household = await ctx.db.get("households", membership.householdId);
    if (household === null) return null;
    return { household, role: membership.role };
  },
});
