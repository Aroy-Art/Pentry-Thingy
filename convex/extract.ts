"use node";

import { type Infer, v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import { crop, decodeJpeg, encodeJpeg, fitPixels, type RawImage } from "./image";
import type { receiptData } from "./schema";
import { UNIT_KEYS, type Unit } from "./units";

type ReceiptData = Infer<typeof receiptData>;

// Reached over the docker compose network from the Convex backend container
const OLLAMA_URL = process.env.OLLAMA_URL ?? "http://ollama:11434";
const MODEL = process.env.RECEIPT_MODEL ?? "qwen3-vl:8b-instruct-q8_0";

// Locating runs on a small copy. Extraction runs on the crop, upscaled so small
// text spans more of the model's 32×32 px image tokens; 4.5M px ≈ 4400 tokens,
// which with prompt and reply fits OLLAMA_CONTEXT_LENGTH=12288. If the rows
// don't add up to the total, the next size is tried.
const LOCATE_PIXELS = 1024 * 768;
const EXTRACT_PIXELS = [3_000_000, 4_500_000];
const MAX_UPSCALE = 3;

const nullable = (type: string) => ({ type: [type, "null"] });

const LOCATE_SCHEMA = {
  type: "object",
  properties: { bbox_2d: { type: "array", items: { type: "integer" } } },
  required: ["bbox_2d"],
};

const LOCATE_PROMPT =
  "Locate the receipt paper in this image, including all of its printed text. Output its bounding box as bbox_2d [x1, y1, x2, y2].";

// Ollama constrains decoding to this schema, so the reply is always valid JSON.
// The model transcribes rows; grouping and arithmetic happen in normalize().
const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    merchant: nullable("string"),
    date: nullable("string"),
    currency: nullable("string"),
    rows: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          kind: { enum: ["product", "item_discount", "receipt_discount"] },
          quantity: { type: "number" },
          unit: { enum: UNIT_KEYS },
          unitPrice: nullable("number"),
          amount: { type: "number" },
        },
        required: ["name", "kind", "quantity", "unit", "unitPrice", "amount"],
      },
    },
    vat: { type: "array", items: { type: "number" } },
    total: nullable("number"),
  },
  required: ["merchant", "date", "currency", "rows", "vat", "total"],
};

const PROMPT = `Read this receipt (often Swedish) and transcribe the purchase rows as JSON.

- merchant: store name as printed
- date: purchase date as YYYY-MM-DD. If dates disagree, prefer the receipt's own date (Datum) over the card terminal section
- currency: ISO 4217 code (e.g. SEK, EUR, USD)
- rows: one entry per product or discount, top to bottom, in printed order
  - A product can span two printed lines: its name, plus a quantity detail such as "2 st x 15,00", "0,915 kg x 25,90 SEK/kg" or "2 * 89.90". The detail may also be printed on the same line, between the name and the amount, such as "3st*19,90". A quantity detail is part of its product and never a row of its own.
  - amount: the number in the right-hand amount column for that product (already quantity × unit price)
  - quantity, unit, unitPrice: from the quantity detail. Weighed goods use unit "kg". Counted goods use "pcs". Without a detail: quantity 1, unit "pcs", unitPrice null
  - kind "item_discount": a negative row printed directly under a product that reduces that product (RABATT, VARURABATT, Prisnedsättning, KAMPANJ, "2 för"). amount is negative
  - kind "receipt_discount": a negative row after the product list that is not tied to one product (bonus, MÅNADSBONUS, medlemserbjudande, kupong). amount is negative
  - kind "product": everything else
  - Section headings without their own amount (e.g. ANVÄNDA MEDLEMSERBJUDANDE) are not rows
  - Do NOT include headers, summary lines (SUMMERING RABATTER, Totalt, Att betala, antal varor), payment, card, change or VAT lines
- vat: the tax amount for each VAT rate in the VAT/moms table (the "Moms"/"Belopp" column, not net or gross). Empty if none
- total: the final amount paid

Read digits carefully. Use null for anything you cannot read. Do not invent values.`;

async function chat(image: Uint8Array, prompt: string, format: object) {
  const res = await fetch(`${OLLAMA_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      stream: false,
      format,
      options: { temperature: 0 },
      messages: [
        { role: "user", content: prompt, images: [Buffer.from(image).toString("base64")] },
      ],
    }),
  }).catch((e: unknown) => {
    // Ollama is optional in docker-compose (COMPOSE_PROFILES=ollama), so say so plainly
    throw new Error(
      `Receipt reading unavailable: can't reach Ollama at ${OLLAMA_URL} (${e instanceof Error ? e.message : String(e)}). ` +
        "Start it with COMPOSE_PROFILES=ollama in docker/.env, or set OLLAMA_URL to another machine.",
    );
  });
  if (!res.ok) throw new Error(`Ollama ${res.status}: ${await res.text()}`);
  const body = (await res.json()) as { message?: { content?: string } };
  const content = body.message?.content;
  if (!content) throw new Error("Empty response from model");
  return JSON.parse(content) as Record<string, unknown>;
}

// Receipts often fill a third of the photo; cropping to the paper gives the
// text far more of the model's resolution
async function cropToReceipt(bytes: Uint8Array): Promise<RawImage> {
  const full = decodeJpeg(bytes);
  const { bbox_2d: box } = await chat(
    encodeJpeg(fitPixels(full, LOCATE_PIXELS), 85),
    LOCATE_PROMPT,
    LOCATE_SCHEMA,
  );

  let region = full;
  // Qwen3-VL boxes are relative, 0–1000
  if (Array.isArray(box) && box.length === 4 && box.every((n) => typeof n === "number")) {
    const pad = 0.03;
    const x1 = Math.max(0, Math.floor((box[0] / 1000 - pad) * full.width));
    const y1 = Math.max(0, Math.floor((box[1] / 1000 - pad) * full.height));
    const x2 = Math.min(full.width, Math.ceil((box[2] / 1000 + pad) * full.width));
    const y2 = Math.min(full.height, Math.ceil((box[3] / 1000 + pad) * full.height));
    // Ignore implausibly small boxes
    if ((x2 - x1) * (y2 - y1) > 0.02 * full.width * full.height) {
      region = crop(full, x1, y1, x2 - x1, y2 - y1);
    }
  }
  return region;
}

const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : null);
const str = (x: unknown) => (typeof x === "string" && x.trim() !== "" ? x.trim() : null);
const round2 = (x: number) => Math.round(x * 100) / 100;
const close = (a: number, b: number) => Math.abs(a - b) < 0.015;

// Catches discount rows the model labelled as products
const DISCOUNT_NAME =
  /rabatt|nedsättning|nedsattning|kampanj|erbjudande|kupong|coupon|bonus|discount|savings?\b/i;
// Summary/payment rows the model sometimes includes anyway
const SKIP_NAME = /^(summering|totalt|total\b|att betala|tillbaka|kortköp|moms|netto|brutto)/i;

// Quantity detail rows the model lists separately, e.g. "3st*19,90", "2 st x 15,00"
const DETAIL = /^(\d+(?:[.,]\d+)?)\s*(st|kg)?\s*[*x×]\s*(\d+(?:[.,]\d+)?)/i;
const parseNumber = (s: string) => Number(s.replace(",", "."));

// Package contents in product names: "SMÖR 500G", "ÄGG 12P", "MJÖLK 1,5L", "20 ST"
const SIZE = /(\d+(?:[.,]\d+)?)\s*(kg|g|l|dl|cl|ml|st|p|pk)\b/i;
const SIZE_UNITS: Record<string, Unit> = { st: "pcs", p: "pcs", pk: "pcs" };

function parseSize(name: string) {
  const match = SIZE.exec(name);
  if (!match) return {};
  const unit = match[2].toLowerCase();
  return {
    size: Number(match[1].replace(",", ".")),
    sizeUnit: SIZE_UNITS[unit] ?? (unit as Unit),
  };
}

function normalize(raw: Record<string, unknown>): ReceiptData {
  const rows: Record<string, unknown>[] = Array.isArray(raw.rows) ? raw.rows : [];
  const items: ReceiptData["items"] = [];
  const discounts: NonNullable<ReceiptData["discounts"]> = [];

  for (const row of rows) {
    const name = str(row?.name);
    let amount = num(row?.amount);
    if (name === null || amount === null || SKIP_NAME.test(name)) continue;

    // Attach quantity details to the product with the matching line amount;
    // the model may list them out of order when printed in a separate column
    const detail = DETAIL.exec(name);
    if (detail) {
      const target = items.findLast((i) => close(i.price, amount!) && i.unitPrice === undefined);
      if (target) {
        target.quantity = parseNumber(detail[1]);
        target.unit = detail[2]?.toLowerCase() === "kg" ? "kg" : "pcs";
        target.unitPrice = parseNumber(detail[3]);
        continue;
      }
    }

    let kind = row.kind;
    if (kind === "product" && amount < 0 && DISCOUNT_NAME.test(name)) kind = "item_discount";

    // Discounts apply to the product printed above them; grouping is done
    // here because the model tends to attach them to the wrong neighbour
    const previous = items.at(-1);
    if (kind === "item_discount" && previous) {
      previous.discount = round2((previous.discount ?? 0) - Math.abs(amount));
      continue;
    }
    if (kind === "item_discount" || kind === "receipt_discount") {
      const last = discounts.at(-1);
      // A section heading the model gave the amount of the row below it
      if (last && close(last.amount, -Math.abs(amount)) && !/\d/.test(last.name)) discounts.pop();
      discounts.push({ name, amount: -Math.abs(amount) });
      continue;
    }

    const quantity = num(row.quantity) ?? 1;
    const unitPrice = num(row.unitPrice);
    const unit = UNIT_KEYS.includes(row.unit as Unit) ? (row.unit as Unit) : "pcs";
    // Model sometimes reports the unit price as the line amount
    if (unitPrice !== null && quantity !== 1 && close(amount, unitPrice)) {
      amount = round2(quantity * unitPrice);
    }
    items.push({
      name,
      quantity,
      unit,
      ...(unitPrice !== null ? { unitPrice } : {}),
      price: amount,
      ...parseSize(name),
    });
  }

  const date = str(raw.date);
  const vat = Array.isArray(raw.vat) ? raw.vat.map(num).filter((x) => x !== null) : [];
  return {
    merchant: str(raw.merchant),
    date: date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : null,
    currency: str(raw.currency)?.toUpperCase() ?? null,
    items,
    discounts,
    tax: vat.length ? round2(vat.reduce((a, b) => a + b, 0)) : null,
    total: num(raw.total),
  };
}

// How far the rows are from the printed total; Infinity when there is no total
function totalError(data: ReceiptData) {
  if (data.total === null) return Infinity;
  const sum =
    data.items.reduce((acc, i) => acc + i.price + (i.discount ?? 0), 0) +
    (data.discounts ?? []).reduce((acc, d) => acc + d.amount, 0);
  return Math.abs(sum - data.total);
}

export const run = internalAction({
  args: { receiptId: v.id("receipts") },
  returns: v.null(),
  handler: async (ctx, { receiptId }) => {
    const receipt = await ctx.runQuery(internal.receipts.getForExtraction, { id: receiptId });
    if (receipt === null) return null;

    const started = Date.now();
    try {
      const blob = await ctx.storage.get(receipt.imageId);
      if (blob === null) throw new Error("Image missing from storage");
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const region = receipt.cropped ? decodeJpeg(bytes) : await cropToReceipt(bytes);

      let best: { data: ReceiptData; error: number } | null = null;
      for (const pixels of EXTRACT_PIXELS) {
        const image = encodeJpeg(fitPixels(region, pixels, MAX_UPSCALE), 92);
        const data = normalize(await chat(image, PROMPT, RESPONSE_SCHEMA));
        const error = totalError(data);
        if (best === null || error < best.error) best = { data, error };
        if (error < 0.015) break;
      }

      await ctx.runMutation(internal.receipts.setResult, {
        id: receiptId,
        data: best!.data,
        model: MODEL,
        durationMs: Date.now() - started,
      });
    } catch (e) {
      await ctx.runMutation(internal.receipts.setError, {
        id: receiptId,
        error: e instanceof Error ? e.message : String(e),
      });
    }
    return null;
  },
});
