import { getAuthUserId } from "@convex-dev/auth/server";
import { type Infer, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import {
  internalMutation,
  internalQuery,
  type MutationCtx,
  mutation,
  type QueryCtx,
  query,
} from "./_generated/server";
import { receiptData } from "./schema";

async function requireUser(ctx: QueryCtx) {
  const userId = await getAuthUserId(ctx);
  if (userId === null) throw new Error("Not signed in");
  return userId;
}

async function ownReceipt(ctx: QueryCtx, id: Id<"receipts">) {
  const userId = await requireUser(ctx);
  const receipt = await ctx.db.get("receipts", id);
  if (receipt === null || receipt.userId !== userId) throw new Error("Receipt not found");
  return receipt;
}

// Prices may be tax-inclusive (VAT) or exclusive (US sales tax); accept either
function needsReview(data: Infer<typeof receiptData>) {
  if (data.total === null || data.items.length === 0) return true;
  const sum =
    data.items.reduce((acc, item) => acc + item.price + (item.discount ?? 0), 0) +
    (data.discounts ?? []).reduce((acc, d) => acc + d.amount, 0);
  const close = (a: number, b: number) => Math.abs(a - b) < 0.015;
  return !(close(sum, data.total) || close(sum + (data.tax ?? 0), data.total));
}

async function enqueue(ctx: MutationCtx, receiptId: Id<"receipts">) {
  await ctx.scheduler.runAfter(0, internal.extract.run, { receiptId });
}

export const generateUploadUrl = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    await requireUser(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

export const create = mutation({
  args: { imageId: v.id("_storage"), cropped: v.optional(v.boolean()) },
  returns: v.id("receipts"),
  handler: async (ctx, { imageId, cropped }) => {
    const userId = await requireUser(ctx);
    const id = await ctx.db.insert("receipts", { userId, imageId, cropped, status: "pending" });
    await enqueue(ctx, id);
    return id;
  },
});

export const list = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx);
    if (userId === null) return [];
    const receipts = await ctx.db
      .query("receipts")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .order("desc")
      .take(50);
    return await Promise.all(
      receipts.map(async (r) => ({ ...r, imageUrl: await ctx.storage.getUrl(r.imageId) })),
    );
  },
});

export const update = mutation({
  args: { id: v.id("receipts"), data: receiptData },
  returns: v.null(),
  handler: async (ctx, { id, data }) => {
    await ownReceipt(ctx, id);
    await ctx.db.patch("receipts", id, { data, needsReview: needsReview(data) });
    return null;
  },
});

export const retry = mutation({
  args: { id: v.id("receipts") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    await ownReceipt(ctx, id);
    await ctx.db.patch("receipts", id, { status: "pending", error: undefined });
    await enqueue(ctx, id);
    return null;
  },
});

export const remove = mutation({
  args: { id: v.id("receipts") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const receipt = await ownReceipt(ctx, id);
    await ctx.storage.delete(receipt.imageId);
    await ctx.db.delete("receipts", id);
    return null;
  },
});

export const getForExtraction = internalQuery({
  args: { id: v.id("receipts") },
  handler: async (ctx, { id }) => {
    return await ctx.db.get("receipts", id);
  },
});

export const setResult = internalMutation({
  args: {
    id: v.id("receipts"),
    data: receiptData,
    model: v.string(),
    durationMs: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, { id, data, model, durationMs }) => {
    // Receipt may have been deleted while the model was running
    if ((await ctx.db.get("receipts", id)) === null) return null;
    await ctx.db.patch("receipts", id, {
      status: "done",
      data,
      needsReview: needsReview(data),
      model,
      durationMs,
      error: undefined,
    });
    return null;
  },
});

export const setError = internalMutation({
  args: { id: v.id("receipts"), error: v.string() },
  returns: v.null(),
  handler: async (ctx, { id, error }) => {
    if ((await ctx.db.get("receipts", id)) === null) return null;
    await ctx.db.patch("receipts", id, { status: "error", error });
    return null;
  },
});
