import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { requireRole } from "./access";
import { locationKind } from "./schema";

export const list = query({
  args: {
    householdId: v.id("households"),
  },
  handler: async (ctx, { householdId }) => {
    await requireRole(ctx, householdId, "viewer");

    const locations = await ctx.db
      .query("locations")
      .withIndex("by_household", (q) => q.eq("householdId", householdId))
      .collect();

    return locations.sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  },
});
<<<<<<< HEAD
=======

export const create = mutation({
  args: {
    householdId: v.id("households"),
    name: v.string(),
    kind: locationKind,
  },
  returns: v.id("locations"),
  handler: async (ctx, { householdId, name, kind }) => {
    await requireRole(ctx, householdId, "editor");

    //to clean the name and to make the name required
    const trimmed = name.trim();
    if (trimmed === "") throw new Error("Name is required");

    //sort the existing loc to add the new one as last in the list
    const existing = await ctx.db
      .query("locations")
      .withIndex("by_household", (q) => q.eq("householdId", householdId))
      .collect();
    const sort = existing.reduce((max, l) => Math.max(max, l.sort ?? 0), -1) + 1;

    return await ctx.db.insert("locations", { householdId, name: trimmed, kind, sort });
  },
});

export const update = mutation({
  args: {
    locationId: v.id("locations"),
    name: v.optional(v.string()),
    kind: v.optional(locationKind),
  },
  returns: v.null(), //isnt returning the updated location itself, just confirming operation completed
  handler: async (ctx, { locationId, name, kind }) => {
    const location = await ctx.db.get("locations", locationId);
    if (location === null) throw new Error("Location not found");
    await requireRole(ctx, location.householdId, "editor");

    await ctx.db.patch("locations", locationId, {
      // trim space|| a blank or missing name keeps the current one
      name: name?.trim() || location.name,
      kind: kind ?? location.kind,
    });
    return null;
  },
});

export const remove = mutation({
  args: {
    locationId: v.id("locations"),
  },
  returns: v.null(),
  handler: async (ctx, { locationId }) => {
    const location = await ctx.db.get("locations", locationId);

    if (location === null) {
      throw new Error("Location not found");
    }

    await requireRole(ctx, location.householdId, "editor");

    // Check if stock use this location
    const stock = await ctx.db
      .query("stock")
      .withIndex("by_location", (q) => q.eq("locationId", locationId))
      .first(); //find stock entries matching locationId (returns null with no matching)

    if (stock !== null) {
      throw new Error(
        "Cannot delete this location because it contains stock. Move the stock first.",
      );
    }

    // Check if products use this as their default location
    const products = await ctx.db
      .query("products")
      .withIndex("by_household", (q) => q.eq("householdId", location.householdId))
      .collect();

    const hasProducts = products.some((product) => product.defaultLocationId === locationId);

    if (hasProducts) {
      throw new Error(
        "Cannot delete this location because products use it as their default location.",
      );
    }

    await ctx.db.delete(locationId);

    return null;
  },
});

export const move = mutation({
  args: {
    locationId: v.id("locations"),
    direction: v.union(v.literal("up"), v.literal("down")),
  },
  returns: v.null(),
  handler: async (ctx, { locationId, direction }) => {
    const location = await ctx.db.get("locations", locationId);

    if (location === null) {
      throw new Error("Location not found");
    }

    await requireRole(ctx, location.householdId, "editor");

    const locations = await ctx.db
      .query("locations")
      .withIndex("by_household", (q) => q.eq("householdId", location.householdId))
      .collect();

    // sorts by using their sorts value
    locations.sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));

    const currentIndex = locations.findIndex((item) => item._id === locationId);

    const targetIndex = direction === "up" ? currentIndex - 1 : currentIndex + 1;

    // already the beginning or end
    if (targetIndex < 0 || targetIndex >= locations.length) {
      return null;
    }

    // swap the two locations
    const reordered = [...locations];

    [reordered[currentIndex], reordered[targetIndex]] = [
      reordered[targetIndex],
      reordered[currentIndex],
    ];

    // normalize sort values
    for (let i = 0; i < reordered.length; i++) {
      await ctx.db.patch(reordered[i]._id, {
        sort: i,
      });
    }

    return null;
  },
});
>>>>>>> feature/locations-convex
