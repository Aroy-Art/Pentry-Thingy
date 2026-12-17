import { api } from "@convex/_generated/api";
import type { Doc, Id } from "@convex/_generated/dataModel";
import {
  convert,
  fromBase,
  sameDimension,
  toBase,
  UNIT_KEYS,
  UNITS,
  type Unit,
} from "@convex/units";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { XIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Item, ItemActions, ItemContent, ItemMedia, ItemTitle } from "@/components/ui/item";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";

const NONE = "none";

export type Product = FunctionReturnType<typeof api.products.list>[number];

// What the add stock form needs to preselect a new product
export type CreatedProduct = Pick<
  Doc<"products">,
  "_id" | "defaultUnit" | "defaultSize" | "defaultLocationId"
>;

type Props = {
  householdId: Id<"households">;
  locations: Doc<"locations">[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // Edits this product; without it the dialog creates a new one
  product?: Product;
  // Prefills the name, e.g. with what was typed in a product search
  initialName?: string;
  initialLocationId?: Id<"locations"> | null;
  onCreated?: (product: CreatedProduct) => void;
  onSaved?: () => void;
};

// Creates or edits a product with all its details. Can open on top of another dialog
export function ProductDialog({ open, onOpenChange, ...props }: Props) {
  const editing = props.product !== undefined;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? "Edit product" : "New product"}</DialogTitle>
          <DialogDescription>
            {editing
              ? "Change the details of this product."
              : "Add a product your household keeps at home."}
          </DialogDescription>
        </DialogHeader>
        {/* Remounts on every open, so the form starts from the given product or name */}
        {open && <ProductForm {...props} />}
      </DialogContent>
    </Dialog>
  );
}

function ProductForm({
  householdId,
  locations,
  product,
  initialName = "",
  initialLocationId,
  onCreated,
  onSaved,
}: Omit<Props, "open" | "onOpenChange">) {
  const generateUploadUrl = useMutation(api.products.generateUploadUrl);
  const create = useMutation(api.products.create);
  const update = useMutation(api.products.update);
  const categories = useQuery(api.categories.list, { householdId });

  const [name, setName] = useState(product?.name ?? initialName);
  // Newly picked file plus a local URL to preview it
  const [image, setImage] = useState<{ file: File; url: string }>();
  // False once the product's current image is removed
  const [keepImage, setKeepImage] = useState(true);
  const [categoryId, setCategoryId] = useState<string>(product?.categoryId ?? NONE);
  const [unit, setUnit] = useState<Unit>(product?.defaultUnit ?? "pcs");
  const [size, setSize] = useState(
    product?.defaultSize !== undefined
      ? String(fromBase(product.defaultSize, product.defaultUnit))
      : "",
  );
  const [locationId, setLocationId] = useState<string>(
    product ? (product.defaultLocationId ?? NONE) : (initialLocationId ?? NONE),
  );
  const [barcode, setBarcode] = useState(product?.barcode ?? "");
  const [notes, setNotes] = useState(product?.notes ?? "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  // Frees the preview URL when the image changes or the form closes
  useEffect(() => () => image && URL.revokeObjectURL(image.url), [image]);

  function pickImage(file: File | undefined) {
    setImage(file && { file, url: URL.createObjectURL(file) });
  }

  // Keeps the same amount when switching e.g. g → kg (500 g → 0.5 kg)
  function changeUnit(next: Unit) {
    if (sizeFilled && sizeValid && sameDimension(unit, next)) {
      try {
        setSize(String(convert(sizeNumber, unit, next)));
      } catch {
        // Too precise to convert; leave the number as typed
      }
    }
    setUnit(next);
  }

  const categoryItems = [
    { value: NONE, label: "No category" },
    ...(categories ?? []).map((c) => ({ value: c._id as string, label: c.name })),
  ];
  const locationItems = [
    { value: NONE, label: "No default" },
    ...locations.map((l) => ({ value: l._id as string, label: l.name })),
  ];
  const unitItems = UNIT_KEYS.map((u) => ({ value: u, label: `${UNITS[u]} (${u})` }));

  const sizeFilled = size.trim() !== "";
  const sizeNumber = Number(size);
  const sizeValid = !sizeFilled || (Number.isFinite(sizeNumber) && sizeNumber > 0);
  const canSubmit = name.trim() !== "" && sizeValid && !pending;

  async function uploadImage(file: File): Promise<Id<"_storage">> {
    const res = await fetch(await generateUploadUrl({ householdId }), {
      method: "POST",
      headers: { "Content-Type": file.type },
      body: file,
    });
    if (!res.ok) throw new Error("Couldn't upload the image");
    return (await res.json()).storageId;
  }

  async function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;
    setPending(true);
    setError(undefined);
    try {
      const uploaded = image ? await uploadImage(image.file) : undefined;
      const category = categoryId === NONE ? undefined : (categoryId as Id<"categories">);
      const location = locationId === NONE ? undefined : (locationId as Id<"locations">);
      const defaultSize = sizeFilled ? sizeNumber : undefined;

      if (product) {
        await update({
          id: product._id,
          name,
          categoryId: category ?? null,
          defaultLocationId: location ?? null,
          defaultUnit: unit,
          defaultSize: defaultSize ?? null,
          barcode,
          notes,
          // New image replaces the old one; removed without a new one clears it
          imageId: uploaded ?? (keepImage ? undefined : null),
        });
        onSaved?.();
      } else {
        const id = await create({
          householdId,
          name,
          categoryId: category,
          defaultUnit: unit,
          defaultSize,
          defaultLocationId: location,
          barcode,
          notes,
          imageId: uploaded,
        });
        // Mirrors what the server stored, so the add stock form can prefill from it
        onCreated?.({
          _id: id,
          defaultUnit: unit,
          defaultSize: defaultSize === undefined ? undefined : toBase(defaultSize, unit),
          defaultLocationId: location,
        });
      }
    } catch (e) {
      setError(
        e instanceof Error ? e.message : `Couldn't ${product ? "save" : "create"} the product`,
      );
      setPending(false);
    }
  }

  const currentImageUrl = keepImage ? product?.imageUrl : null;

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="product-name">Name</FieldLabel>
          <Input
            id="product-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            autoFocus
          />
        </Field>

        <Field>
          <FieldLabel htmlFor="product-image">Image (optional)</FieldLabel>
          {image || currentImageUrl ? (
            <Item variant="outline" size="sm">
              <ItemMedia variant="image">
                {/* eslint-disable-next-line @next/next/no-img-element -- local blob or Convex URL */}
                <img src={image?.url ?? currentImageUrl ?? undefined} alt="" />
              </ItemMedia>
              <ItemContent>
                <ItemTitle>{image ? image.file.name : "Current image"}</ItemTitle>
              </ItemContent>
              <ItemActions>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Remove image"
                  onClick={() => (image ? pickImage(undefined) : setKeepImage(false))}
                >
                  <XIcon />
                </Button>
              </ItemActions>
            </Item>
          ) : (
            <Input
              id="product-image"
              type="file"
              accept="image/*"
              onChange={(e) => pickImage(e.target.files?.[0])}
            />
          )}
          <FieldDescription>Shown on the inventory shelves.</FieldDescription>
        </Field>

        <Field>
          <FieldLabel htmlFor="product-category">Category</FieldLabel>
          <Select
            items={categoryItems}
            value={categoryId}
            onValueChange={(next) => next && setCategoryId(next)}
          >
            <SelectTrigger id="product-category" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {categoryItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>

        <FieldSet>
          <FieldLegend variant="label">Default size (optional)</FieldLegend>
          <FieldDescription>
            How much you usually buy at once, like 500 g of butter. Used when adding stock.
          </FieldDescription>
          <div className="flex gap-3">
            <Field data-invalid={!sizeValid || undefined}>
              <FieldLabel htmlFor="product-size">Amount</FieldLabel>
              <Input
                id="product-size"
                type="number"
                inputMode="decimal"
                min={0}
                step="any"
                placeholder="e.g. 500"
                value={size}
                onChange={(e) => setSize(e.target.value)}
                aria-invalid={!sizeValid || undefined}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="product-unit">Unit</FieldLabel>
              <Select
                items={unitItems}
                value={unit}
                onValueChange={(next) => next && changeUnit(next)}
              >
                <SelectTrigger id="product-unit" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {unitItems.map((item) => (
                      <SelectItem key={item.value} value={item.value}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
          </div>
        </FieldSet>

        <Field>
          <FieldLabel htmlFor="product-location">Default location</FieldLabel>
          <Select
            items={locationItems}
            value={locationId}
            onValueChange={(next) => next && setLocationId(next)}
          >
            <SelectTrigger id="product-location" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {locationItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>

        <Field>
          <FieldLabel htmlFor="product-barcode">Barcode (optional)</FieldLabel>
          <Input
            id="product-barcode"
            inputMode="numeric"
            value={barcode}
            onChange={(e) => setBarcode(e.target.value)}
          />
        </Field>

        <Field>
          <FieldLabel htmlFor="product-notes">Notes (optional)</FieldLabel>
          <Textarea id="product-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>

        {error && <FieldError>{error}</FieldError>}
      </FieldGroup>

      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
        <Button type="submit" disabled={!canSubmit}>
          {pending && <Spinner data-icon="inline-start" />}
          {product ? "Save" : "Create product"}
        </Button>
      </DialogFooter>
    </form>
  );
}
