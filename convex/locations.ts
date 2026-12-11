import { v } from "convex/values";
import { requireRole } from "./access";
import { query, mutation } from "./_generated/server";
import { locationKind } from "./schema";


export const list = query({
  args: {
    householdId: v.id("households"),
  },
  handler: async (ctx, { householdId }) => {
    await requireRole(ctx, householdId, "viewer");

    const locations = await ctx.db
      .query("locations")
      .withIndex("by_household", (q) =>
        q.eq("householdId", householdId)
      )
      .collect();

    return locations.sort(
      (a, b) => (a.sort ?? 0) - (b.sort ?? 0)
    );
  },
});