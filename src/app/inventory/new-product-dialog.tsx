import { api } from "@convex/_generated/api";
import type { Doc, Id } from "@convex/_generated/dataModel";
import { UNIT_KEYS, UNITS, type Unit } from "@convex/units";
import { useMutation, useQuery } from "convex/react";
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
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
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

type Props = {
  householdId: Id<"households">;
  locations: Doc<"locations">[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // Prefills the name, e.g. with what was typed in a product search
  initialName?: string;
  initialLocationId?: Id<"locations"> | null;
  // Gets what the add stock form needs to preselect the new product
  onCreated: (product: Pick<Doc<"products">, "_id" | "defaultUnit" | "defaultLocationId">) => void;
};

// Creates a product with all its details. Can open on top of another dialog
export function NewProductDialog({ open, onOpenChange, ...props }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New product</DialogTitle>
          <DialogDescription>Add a product your household keeps at home.</DialogDescription>
        </DialogHeader>
        {/* Remounts on every open, so the form starts from the given name */}
        {open && <NewProductForm {...props} />}
      </DialogContent>
    </Dialog>
  );
}

function NewProductForm({
  householdId,
  locations,
  initialName = "",
  initialLocationId,
  onCreated,
}: Omit<Props, "open" | "onOpenChange">) {
  const generateUploadUrl = useMutation(api.products.generateUploadUrl);
  const create = useMutation(api.products.create);
  const categories = useQuery(api.categories.list, { householdId });

  const [name, setName] = useState(initialName);
  // Picked file plus a local URL to preview it
  const [image, setImage] = useState<{ file: File; url: string }>();
  const [categoryId, setCategoryId] = useState<string>(NONE);
  const [unit, setUnit] = useState<Unit>("pcs");
  const [locationId, setLocationId] = useState<string>(initialLocationId ?? NONE);
  const [barcode, setBarcode] = useState("");
  const [notes, setNotes] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  // Frees the preview URL when the image changes or the form closes
  useEffect(() => () => image && URL.revokeObjectURL(image.url), [image]);

  function pickImage(file: File | undefined) {
    setImage(file && { file, url: URL.createObjectURL(file) });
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

  const canSubmit = name.trim() !== "" && !pending;

  async function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;
    setPending(true);
    setError(undefined);
    try {
      let imageId: Id<"_storage"> | undefined;
      if (image) {
        const { file } = image;
        const res = await fetch(await generateUploadUrl({ householdId }), {
          method: "POST",
          headers: { "Content-Type": file.type },
          body: file,
        });
        if (!res.ok) throw new Error("Couldn't upload the image");
        imageId = (await res.json()).storageId;
      }
      const defaultLocationId = locationId === NONE ? undefined : (locationId as Id<"locations">);
      const id = await create({
        householdId,
        name,
        categoryId: categoryId === NONE ? undefined : (categoryId as Id<"categories">),
        defaultUnit: unit,
        defaultLocationId,
        barcode,
        notes,
        imageId,
      });
      onCreated({ _id: id, defaultUnit: unit, defaultLocationId });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't create the product");
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="new-product-name">Name</FieldLabel>
          <Input
            id="new-product-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            autoFocus
          />
        </Field>

        <Field>
          <FieldLabel htmlFor="new-product-image">Image (optional)</FieldLabel>
          {image ? (
            <Item variant="outline" size="sm">
              <ItemMedia variant="image">
                {/* eslint-disable-next-line @next/next/no-img-element -- local blob URL */}
                <img src={image.url} alt="" />
              </ItemMedia>
              <ItemContent>
                <ItemTitle>{image.file.name}</ItemTitle>
              </ItemContent>
              <ItemActions>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Remove image"
                  onClick={() => pickImage(undefined)}
                >
                  <XIcon />
                </Button>
              </ItemActions>
            </Item>
          ) : (
            <Input
              id="new-product-image"
              type="file"
              accept="image/*"
              onChange={(e) => pickImage(e.target.files?.[0])}
            />
          )}
          <FieldDescription>Shown on the inventory shelves.</FieldDescription>
        </Field>

        <Field>
          <FieldLabel htmlFor="new-product-category">Category</FieldLabel>
          <Select
            items={categoryItems}
            value={categoryId}
            onValueChange={(next) => next && setCategoryId(next)}
          >
            <SelectTrigger id="new-product-category" className="w-full">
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

        <div className="flex gap-3">
          <Field>
            <FieldLabel htmlFor="new-product-unit">Default unit</FieldLabel>
            <Select items={unitItems} value={unit} onValueChange={(next) => next && setUnit(next)}>
              <SelectTrigger id="new-product-unit" className="w-full">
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
          <Field>
            <FieldLabel htmlFor="new-product-location">Default location</FieldLabel>
            <Select
              items={locationItems}
              value={locationId}
              onValueChange={(next) => next && setLocationId(next)}
            >
              <SelectTrigger id="new-product-location" className="w-full">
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
        </div>

        <Field>
          <FieldLabel htmlFor="new-product-barcode">Barcode (optional)</FieldLabel>
          <Input
            id="new-product-barcode"
            inputMode="numeric"
            value={barcode}
            onChange={(e) => setBarcode(e.target.value)}
          />
        </Field>

        <Field>
          <FieldLabel htmlFor="new-product-notes">Notes (optional)</FieldLabel>
          <Textarea
            id="new-product-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>

        {error && <FieldError>{error}</FieldError>}
      </FieldGroup>

      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
        <Button type="submit" disabled={!canSubmit}>
          {pending && <Spinner data-icon="inline-start" />}
          Create product
        </Button>
      </DialogFooter>
    </form>
  );
}
