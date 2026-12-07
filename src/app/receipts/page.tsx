"use client";

import { api } from "@convex/_generated/api";
import type { Doc } from "@convex/_generated/dataModel";
import { UNIT_KEYS, UNITS, type Unit } from "@convex/units";
import { useMutation, useQuery } from "convex/react";
import {
  CircleAlertIcon,
  HouseIcon,
  PlusIcon,
  ReceiptIcon,
  RefreshCwIcon,
  Trash2Icon,
  TriangleAlertIcon,
  UploadIcon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Alert, AlertAction, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Cropper, type Quad, warp } from "./crop";
import { detectQuad } from "./detect";

type Receipt = Doc<"receipts"> & { imageUrl: string | null };
type ReceiptData = NonNullable<Doc<"receipts">["data"]>;

// The server crops to the receipt, so keep enough resolution for small print
const MAX_EDGE = 4096;

// Applies EXIF rotation and downscales, so the model sees an upright, small JPEG
async function loadImage(file: File): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas;
}

function toJpeg(canvas: HTMLCanvasElement, quality = 0.9): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Encode failed"))),
      "image/jpeg",
      quality,
    ),
  );
}

type CropChoice = Quad | "whole" | "cancel";

export default function ReceiptsPage() {
  const receipts = useQuery(api.receipts.list);
  const generateUploadUrl = useMutation(api.receipts.generateUploadUrl);
  const create = useMutation(api.receipts.create);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cropping, setCropping] = useState<{
    url: string;
    quad: Quad | null;
    label?: string;
    resolve: (choice: CropChoice) => void;
  } | null>(null);

  async function upload(files: FileList) {
    setUploading(true);
    setError(null);
    try {
      const list = Array.from(files);
      for (const [i, file] of list.entries()) {
        const source = await loadImage(file);
        const url = URL.createObjectURL(await toJpeg(source, 0.85));
        const quad = detectQuad(source);
        const choice = await new Promise<CropChoice>((resolve) =>
          setCropping({
            url,
            quad,
            label: list.length > 1 ? `${i + 1} of ${list.length}` : undefined,
            resolve,
          }),
        );
        setCropping(null);
        URL.revokeObjectURL(url);
        if (choice === "cancel") break;

        const cropped = choice !== "whole";
        const image = await toJpeg(cropped ? warp(source, choice) : source);
        const res = await fetch(await generateUploadUrl(), {
          method: "POST",
          headers: { "Content-Type": image.type },
          body: image,
        });
        if (!res.ok) throw new Error(`Upload failed: ${res.status}`);
        const { storageId } = await res.json();
        await create({ imageId: storageId, cropped });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setUploading(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Receipts</h1>
        <Button variant="ghost" nativeButton={false} render={<Link href="/" />}>
          <HouseIcon data-icon="inline-start" />
          Home
        </Button>
      </div>

      {/* The whole drop zone is the file picker's label, so tapping anywhere opens it */}
      <label className="cursor-pointer has-disabled:cursor-default">
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">{uploading ? <Spinner /> : <UploadIcon />}</EmptyMedia>
            <EmptyTitle>{uploading ? "Uploading…" : "Choose or photograph receipts"}</EmptyTitle>
            <EmptyDescription>JPEG, PNG or WebP</EmptyDescription>
          </EmptyHeader>
        </Empty>
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          multiple
          className="sr-only"
          disabled={uploading}
          onChange={(e) => {
            if (e.target.files?.length) void upload(e.target.files);
            e.target.value = "";
          }}
        />
      </label>
      {error && (
        <Alert variant="destructive">
          <CircleAlertIcon />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      {cropping && (
        <Cropper
          key={cropping.url}
          imageUrl={cropping.url}
          initialQuad={cropping.quad ?? undefined}
          label={cropping.label}
          onConfirm={(quad) => cropping.resolve(quad)}
          onSkip={() => cropping.resolve("whole")}
          onCancel={() => cropping.resolve("cancel")}
        />
      )}

      {receipts === undefined ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : receipts.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ReceiptIcon />
            </EmptyMedia>
            <EmptyTitle>No receipts yet</EmptyTitle>
            <EmptyDescription>Upload a photo of a receipt to get started.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="flex flex-col gap-4">
          {receipts.map((r) => (
            <li key={r._id}>
              <ReceiptCard receipt={r} />
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

function ReceiptCard({ receipt }: { receipt: Receipt }) {
  const retry = useMutation(api.receipts.retry);
  const remove = useMutation(api.receipts.remove);

  return (
    <Card>
      <CardContent className="flex flex-col gap-4 sm:flex-row">
        {receipt.imageUrl && (
          <a href={receipt.imageUrl} target="_blank" rel="noreferrer" className="shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element -- served by Convex, not optimizable */}
            <img src={receipt.imageUrl} alt="Receipt" className="w-full rounded-md sm:w-40" />
          </a>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          {receipt.status === "pending" && (
            <div className="flex flex-col gap-2">
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Spinner />
                Reading receipt…
              </p>
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-full" />
              <Skeleton className="h-8 w-2/3" />
            </div>
          )}
          {receipt.status === "error" && (
            <Alert variant="destructive">
              <CircleAlertIcon />
              <AlertDescription className="break-words">{receipt.error}</AlertDescription>
              <AlertAction>
                <Button size="sm" variant="outline" onClick={() => void retry({ id: receipt._id })}>
                  Retry
                </Button>
              </AlertAction>
            </Alert>
          )}
          {receipt.status === "done" && receipt.data && (
            // Remount when the stored data changes so the form never shows stale values
            <ReceiptForm key={JSON.stringify(receipt.data)} receipt={receipt} data={receipt.data} />
          )}
        </div>
      </CardContent>
      <CardFooter className="gap-2 text-xs text-muted-foreground">
        {receipt.durationMs !== undefined && (
          <span className="truncate">
            {receipt.model} · {(receipt.durationMs / 1000).toFixed(1)}s
          </span>
        )}
        <div className="ml-auto flex gap-1">
          {receipt.status !== "pending" && (
            <Button size="sm" variant="ghost" onClick={() => void retry({ id: receipt._id })}>
              <RefreshCwIcon data-icon="inline-start" />
              Re-run
            </Button>
          )}
          <AlertDialog>
            <AlertDialogTrigger render={<Button size="sm" variant="ghost" />}>
              <Trash2Icon data-icon="inline-start" />
              Delete
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete this receipt?</AlertDialogTitle>
                <AlertDialogDescription>
                  The photo and everything read from it will be removed. This can&apos;t be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  variant="destructive"
                  onClick={() => void remove({ id: receipt._id })}
                >
                  Delete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </CardFooter>
    </Card>
  );
}

const toNumber = (s: string) => (s.trim() === "" ? null : Number(s));

const UNIT_ITEMS = UNIT_KEYS.map((u) => ({ value: u, label: UNITS[u] }));
const OPTIONAL_UNIT_ITEMS = [{ value: null, label: "–" }, ...UNIT_ITEMS];

function UnitSelect({
  value,
  onChange,
  optional,
  label,
}: {
  value: Unit | undefined;
  onChange: (unit: Unit | undefined) => void;
  optional?: boolean;
  label: string;
}) {
  const items = optional ? OPTIONAL_UNIT_ITEMS : UNIT_ITEMS;
  return (
    <Select
      items={items}
      value={value ?? null}
      onValueChange={(next) => onChange(next ?? undefined)}
    >
      <SelectTrigger aria-label={label} className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {items.map((item) => (
            <SelectItem key={item.value ?? "none"} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}

function ReceiptForm({ receipt, data }: { receipt: Receipt; data: ReceiptData }) {
  const update = useMutation(api.receipts.update);
  const [draft, setDraft] = useState(data);
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(data);
  const discounts = draft.discounts ?? [];
  const itemsSum =
    draft.items.reduce((acc, i) => acc + i.price + (i.discount ?? 0), 0) +
    discounts.reduce((acc, d) => acc + d.amount, 0);
  const setDiscount = (index: number, patch: Partial<(typeof discounts)[number]>) =>
    setDraft({
      ...draft,
      discounts: discounts.map((d, i) => (i === index ? { ...d, ...patch } : d)),
    });

  const setItem = (index: number, patch: Partial<ReceiptData["items"][number]>) =>
    setDraft({
      ...draft,
      items: draft.items.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    });

  const idPrefix = `receipt-${receipt._id}`;

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
          await update({ id: receipt._id, data: draft });
        } finally {
          setSaving(false);
        }
      }}
    >
      <FieldGroup>
        {receipt.needsReview && (
          <Alert>
            <TriangleAlertIcon />
            <AlertDescription>
              Items and discounts don&apos;t add up to the total. Check the numbers.
            </AlertDescription>
          </Alert>
        )}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Field className="col-span-2 sm:col-span-1">
            <FieldLabel htmlFor={`${idPrefix}-merchant`}>Merchant</FieldLabel>
            <Input
              id={`${idPrefix}-merchant`}
              value={draft.merchant ?? ""}
              onChange={(e) => setDraft({ ...draft, merchant: e.target.value || null })}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor={`${idPrefix}-date`}>Date</FieldLabel>
            <Input
              id={`${idPrefix}-date`}
              type="date"
              value={draft.date ?? ""}
              onChange={(e) => setDraft({ ...draft, date: e.target.value || null })}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor={`${idPrefix}-currency`}>Currency</FieldLabel>
            <Input
              id={`${idPrefix}-currency`}
              value={draft.currency ?? ""}
              onChange={(e) =>
                setDraft({ ...draft, currency: e.target.value.toUpperCase() || null })
              }
            />
          </Field>
        </div>

        <FieldSet>
          <FieldLegend variant="label">Items</FieldLegend>
          <Table className="min-w-3xl">
            <TableHeader>
              <TableRow>
                <TableHead className="min-w-56">Item</TableHead>
                <TableHead className="w-20">Qty</TableHead>
                <TableHead className="w-32">Unit</TableHead>
                <TableHead className="w-48">Package size</TableHead>
                <TableHead className="w-28">Price</TableHead>
                <TableHead className="w-28">Discount</TableHead>
                <TableHead className="w-10">
                  <span className="sr-only">Remove</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {draft.items.map((item, i) => (
                <TableRow key={i}>
                  <TableCell>
                    <Input
                      aria-label="Item name"
                      title={item.name}
                      className="min-w-56"
                      value={item.name}
                      onChange={(e) => setItem(i, { name: e.target.value })}
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      aria-label="Quantity"
                      type="number"
                      step="any"
                      value={item.quantity}
                      onChange={(e) => setItem(i, { quantity: Number(e.target.value) })}
                    />
                  </TableCell>
                  <TableCell>
                    <UnitSelect
                      label="Unit"
                      value={item.unit ?? "pcs"}
                      onChange={(unit) => setItem(i, { unit })}
                    />
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Input
                        aria-label="Package size"
                        className="w-20"
                        type="number"
                        step="any"
                        value={item.size ?? ""}
                        onChange={(e) =>
                          setItem(i, { size: toNumber(e.target.value) ?? undefined })
                        }
                      />
                      <UnitSelect
                        label="Package unit"
                        optional
                        value={item.sizeUnit}
                        onChange={(sizeUnit) => setItem(i, { sizeUnit })}
                      />
                    </div>
                  </TableCell>
                  <TableCell>
                    <Input
                      aria-label="Price"
                      type="number"
                      step="0.01"
                      value={item.price}
                      onChange={(e) => setItem(i, { price: Number(e.target.value) })}
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      aria-label="Discount"
                      type="number"
                      step="0.01"
                      max={0}
                      value={item.discount ?? ""}
                      onChange={(e) =>
                        setItem(i, { discount: toNumber(e.target.value) ?? undefined })
                      }
                    />
                  </TableCell>
                  <TableCell>
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      aria-label="Remove item"
                      onClick={() =>
                        setDraft({ ...draft, items: draft.items.filter((_, j) => j !== i) })
                      }
                    >
                      <XIcon />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="self-start"
            onClick={() =>
              setDraft({
                ...draft,
                items: [...draft.items, { name: "", quantity: 1, unit: "pcs", price: 0 }],
              })
            }
          >
            <PlusIcon data-icon="inline-start" />
            Add item
          </Button>
        </FieldSet>

        <FieldSet>
          <FieldLegend variant="label">Receipt discounts</FieldLegend>
          {discounts.map((d, i) => (
            <div key={i} className="flex gap-2">
              <Input
                aria-label="Discount name"
                className="flex-1"
                value={d.name}
                onChange={(e) => setDiscount(i, { name: e.target.value })}
              />
              <Input
                aria-label="Discount amount"
                className="w-28"
                type="number"
                step="0.01"
                max={0}
                value={d.amount}
                onChange={(e) => setDiscount(i, { amount: Number(e.target.value) })}
              />
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label="Remove discount"
                onClick={() =>
                  setDraft({ ...draft, discounts: discounts.filter((_, j) => j !== i) })
                }
              >
                <XIcon />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="self-start"
            onClick={() =>
              setDraft({ ...draft, discounts: [...discounts, { name: "", amount: 0 }] })
            }
          >
            <PlusIcon data-icon="inline-start" />
            Add receipt discount
          </Button>
        </FieldSet>

        <div className="flex flex-wrap items-end gap-3">
          <Field orientation="horizontal" className="w-auto">
            <FieldLabel htmlFor={`${idPrefix}-tax`}>Tax</FieldLabel>
            <Input
              id={`${idPrefix}-tax`}
              className="w-28"
              type="number"
              step="0.01"
              value={draft.tax ?? ""}
              onChange={(e) => setDraft({ ...draft, tax: toNumber(e.target.value) })}
            />
          </Field>
          <Field orientation="horizontal" className="w-auto">
            <FieldLabel htmlFor={`${idPrefix}-total`}>Total</FieldLabel>
            <Input
              id={`${idPrefix}-total`}
              className="w-32"
              type="number"
              step="0.01"
              value={draft.total ?? ""}
              onChange={(e) => setDraft({ ...draft, total: toNumber(e.target.value) })}
            />
          </Field>
          <span className="self-center text-xs text-muted-foreground">
            Items sum {itemsSum.toFixed(2)}
          </span>
          <Button type="submit" className="ml-auto" disabled={!dirty || saving}>
            {saving && <Spinner data-icon="inline-start" />}
            Save
          </Button>
        </div>
      </FieldGroup>
    </form>
  );
}
