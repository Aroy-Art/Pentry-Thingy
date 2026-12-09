import { getAuthUserId } from "@convex-dev/auth/server";
import type { Infer } from "convex/values";
import type { Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import type { role } from "./schema";

export type Role = Infer<typeof role>;

const RANK: Record<Role, number> = { viewer: 0, editor: 1, admin: 2 };

/* Checks if the user is allowed to do something and stops them if not */
export async function requireRole(
  ctx: QueryCtx,
  householdId: Id<"households">,
  minRole: Role,
): Promise<{ userId: Id<"users">; role: Role }> {
  const userId = await getAuthUserId(ctx);

  /* Checks if the user is signed in */
  if (userId === null) throw new Error("Not signed in");

  const membership = await ctx.db
    .query("memberships")
    .withIndex("by_household_user", (q) => q.eq("householdId", householdId).eq("userId", userId))
    .unique();

  /* Checks if the user is a member of the household */
  if (membership === null) throw new Error("Household not found");

  /* Checks if the user's role is high enough */
  if (RANK[membership.role] < RANK[minRole]) {
    throw new Error(`Requires ${minRole} role`);
  }
  return { userId, role: membership.role };
}
