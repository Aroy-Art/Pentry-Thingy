import { Id } from "./_generated/dataModel";
import { MutationCtx } from "./_generated/server";

const locations = [
  {
    name: "Fridge",
    kind: "fridge",
  },
  {
    name: "Freezer",
    kind: "freezer",
  },
  {
    name: "Pantry",
    kind: "pantry",
  },
  {
    name: "Other",
    kind: "other",
  },
] as const;

const categories = [
  {
    name: "Dairy",
    color: "#c58803",
  },
  {
    name: "Meat & Fish",
    color: "#be123c",
  },
  {
    name: "Fruit & Veg",
    color: "#15803d",
  },
  {
    name: "Bread",
    color: "#c2410c",
  },
  {
    name: "Dry goods",
    color: "#a21caf",
  },
  {
    name: "Frozen",
    color: "#6d28d9",
  },
  {
    name: "Drinks",
    color: "#1d4ed8",
  },
  {
    name: "Other",
    color: "#334155",
  },
] as const;

export async function seedHousehold(ctx: MutationCtx, householdId: Id<"households">) {
  for (const loc of locations) {
    await ctx.db.insert("locations", {
      name: loc.name,
      kind: loc.kind,
      householdId,
    });
  }
  for (const cat of categories) {
    await ctx.db.insert("categories", {
      name: cat.name,
      color: cat.color,
      householdId,
    });
  }
}
