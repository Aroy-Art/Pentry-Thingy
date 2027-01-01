"use client";

import { api } from "@convex/_generated/api";
import type { Doc, Id } from "@convex/_generated/dataModel";
import { UNIT_KEYS, UNITS, type Unit } from "@convex/units";
import { useMutation, useQuery } from "convex/react";
import { format } from "date-fns";
import { ArrowUpRight, CalendarIcon, ImageIcon, SearchX, XIcon } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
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
import { Calendar } from "@/components/ui/calendar";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { useCurrentHousehold } from "@/hooks/use-current-household";
import { AddStockDialog } from "../../inventory/add-stock-dialog";

const NONE = "none";

// Doc - typescript type provided by convex, describes a document stored in one of the convex db tables
type Product = Doc<"products"> & { imageUrl: string | null };
type StockRow = Doc<"stock"> & { quantity: number };

function ProductForm({
  product,
  entries,
  canEdit,
}: {
  product: Product;
  entries: StockRow[];
  canEdit: boolean;
}) {
  const router = useRouter();

  const update = useMutation(api.products.update);
  const setStock = useMutation(api.stock.set);
  const generateUploadUrl = useMutation(api.products.generateUploadUrl);

  // lists used in category and location selects
  const categories = useQuery(api.categories.list, {
    householdId: product.householdId,
  });

  const locations = useQuery(api.locations.list, {
    householdId: product.householdId,
  });

  // existing product info
  const [name, setName] = useState(product.name);
  const [categoryId, setCategoryId] = useState<string>(product.categoryId ?? NONE);
  const [locationId, setLocationId] = useState<string>(product.defaultLocationId ?? NONE);

  // only holds quantity boxes typed in, saved by stock id
  const [quantities, setQuantities] = useState<Record<string, string>>({});

  // only holds best-before dates changed, null means removed
  const [expiryDates, setExpiryDates] = useState<Record<string, Date | null>>({});

  const [unit, setUnit] = useState<Unit>(product.defaultUnit);
  const [barcode, setBarcode] = useState(product.barcode ?? "");
  const [notes, setNotes] = useState(product.notes ?? "");

  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  // picked image and its local preview
  const [image, setImage] = useState<{ file: File; url: string }>();
  const [removeImage, setRemoveImage] = useState(false);

  // reference to hidden file input
  const fileRef = useRef<HTMLInputElement>(null);

  // release temporary preview URL when it changes or form closes
  useEffect(() => {
    return () => {
      if (image) URL.revokeObjectURL(image.url);
    };
  }, [image]);

  // wait until category and location lists have loaded
  if (categories === undefined || locations === undefined) {
    return <Spinner />;
  }

  // options for selects
  const categoryItems = [
    { value: NONE, label: "No category" },
    ...categories.map((c) => ({
      value: c._id,
      label: c.name,
    })),
  ];

  const locationItems = [
    { value: NONE, label: "No default" },
    ...locations.map((l) => ({
      value: l._id,
      label: l.name,
    })),
  ];

  const unitItems = UNIT_KEYS.map((u) => ({
    value: u,
    label: `${UNITS[u]} (${u})`,
  }));

  // show selected image or existing product image
  const imagePreview = image?.url ?? (removeImage ? null : product.imageUrl);

  // validate fields before saving
  // every edited quantity must be a number above 0
  const quantityValid = Object.values(quantities).every(
    (q) => Number.isFinite(Number(q)) && Number(q) > 0,
  );

  const canSave = name.trim() !== "" && quantityValid && !pending;

  // save edited product and stock info
  async function save(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!canSave) return;

    setPending(true);
    setError(undefined);

    try {
      let imageId: Id<"_storage"> | null | undefined;

      if (image) {
        // ask convex for an upload URL
        const url = await generateUploadUrl({
          householdId: product.householdId,
        });

        // send actual image to convex storage
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": image.file.type },
          body: image.file,
        });

        if (!res.ok) {
          throw new Error("Couldn't upload the image");
        }

        // get new image id
        const result: { storageId: Id<"_storage"> } = await res.json();
        imageId = result.storageId;
      } else if (removeImage) {
        // clear existing image
        imageId = null;
      }

      // update product info
      await update({
        id: product._id,
        name,
        categoryId: categoryId === NONE ? null : (categoryId as Id<"categories">),
        defaultLocationId: locationId === NONE ? null : (locationId as Id<"locations">),
        defaultUnit: unit,
        barcode,
        notes,
        // undefined - keep existing image
        imageId,
      });

      // update only stock entries where amount or date changed
      for (const entry of entries) {
        // use typed quantity if it changed, otherwise keep saved amount
        const typed = quantities[entry._id];
        const amount = typed === undefined ? entry.quantity : Number(typed);

        // check if quantity changed
        const quantityChanged = amount !== entry.quantity;

        // use new date if one was picked, otherwise keep saved date
        const picked = expiryDates[entry._id];
        const expiresAt =
          picked === undefined ? (entry.expiresAt ?? null) : (picked?.getTime() ?? null);

        // check if best-before date changed
        const expiryChanged = expiresAt !== (entry.expiresAt ?? null);

        // only save stock entry if something has actually changed
        if (quantityChanged || expiryChanged) {
          await setStock({
            id: entry._id,
            quantity: amount,
            expiresAt: expiryChanged ? expiresAt : undefined,
          });
        }
      }

      router.push("/inventory");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
      setPending(false);
    }
  }

  // show selected image as a preview
  function pickImage(file: File | undefined) {
    setImage(file ? { file, url: URL.createObjectURL(file) } : undefined);
    setRemoveImage(false);
  }

  return (
    <form onSubmit={save}>
      {/* edit controls hidden for viewers */}
      <fieldset disabled={!canEdit} className="flex flex-col gap-6">
        {/* photo and product name */}
        <div className="flex gap-4">
          {/* clicking photo opens hidden file picker */}
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="group relative flex aspect-square w-28 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-md border bg-muted"
          >
            {imagePreview ? (
              <img src={imagePreview} alt="" className="size-full object-cover" />
            ) : (
              <ImageIcon className="size-8 text-muted-foreground" />
            )}

            {/* only editors see change photo strip */}
            {canEdit && (
              <span className="absolute inset-x-0 bottom-0 bg-black/50 py-1 text-xs text-white transition-colors group-hover:bg-neutral-600/60">
                {imagePreview ? "Change" : "Add photo"}
              </span>
            )}
          </button>

          {/* hidden input that receives selected image */}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) pickImage(file);
              e.currentTarget.value = "";
            }}
          />

          <div className="flex flex-1 flex-col gap-2">
            <Field>
              <FieldLabel htmlFor="product-name">Name</FieldLabel>
              <Input
                id="product-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </Field>

            {/* remove photo button */}
            {canEdit && imagePreview && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="mt-auto w-fit cursor-pointer text-muted-foreground hover:text-destructive"
                onClick={() => {
                  pickImage(undefined);
                  setRemoveImage(true);
                }}
              >
                <XIcon />
                Remove photo
              </Button>
            )}
          </div>
        </div>

        <Separator />

        {/* product info */}
        <h2 className="text-lg font-medium">Information</h2>

        <FieldGroup>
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

          <Separator />

          {/* quantity and best-before date for each stock entry */}
          {entries.map((entry, index) => {
            const locationName =
              locations.find((l) => l._id === entry.locationId)?.name ?? "Unknown location";

            // date picked, otherwise saved one
            const picked = expiryDates[entry._id];
            const saved = entry.expiresAt === undefined ? null : new Date(entry.expiresAt);
            const expires = (picked === undefined ? saved : picked) ?? undefined;

            return (
              <div key={entry._id} className="flex flex-col gap-4">
                {index > 0 && <Separator />}

                {/* location name button takes you to this location in inventory */}
                <Link
                  href={`/inventory#location-${entry.locationId}`}
                  scroll={false}
                  className="flex w-fit items-center gap-2 rounded-md px-0 py-2 text-base font-semibold hover:underline"
                >
                  {locationName}
                  <ArrowUpRight className="size-4 text-muted-foreground" />
                </Link>

                <Field>
                  <FieldLabel htmlFor={`quantity-${entry._id}`}>Quantity ({entry.unit})</FieldLabel>

                  <Input
                    id={`quantity-${entry._id}`}
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="any"
                    // show what typed, otherwise saved amount
                    value={quantities[entry._id] ?? String(entry.quantity)}
                    onChange={(e) =>
                      setQuantities({
                        ...quantities,
                        [entry._id]: e.target.value,
                      })
                    }
                  />
                </Field>

                <Field>
                  <FieldLabel htmlFor={`expires-${entry._id}`}>Best-before (optional)</FieldLabel>

                  <div className="flex gap-2">
                    <Popover>
                      <PopoverTrigger
                        render={
                          <Button
                            id={`expires-${entry._id}`}
                            variant="outline"
                            data-empty={!expires}
                            className="flex-1 justify-start font-normal data-[empty=true]:text-muted-foreground"
                          />
                        }
                      >
                        <CalendarIcon data-icon="inline-start" />
                        {expires ? format(expires, "PPP") : "Pick a date"}
                      </PopoverTrigger>

                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={expires}
                          onSelect={(date) =>
                            setExpiryDates({
                              ...expiryDates,
                              [entry._id]: date ?? null,
                            })
                          }
                          defaultMonth={expires}
                        />
                      </PopoverContent>
                    </Popover>

                    {/* only editors can clear the date */}
                    {canEdit && expires && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label="Clear best-before"
                        onClick={() =>
                          setExpiryDates({
                            ...expiryDates,
                            [entry._id]: null,
                          })
                        }
                      >
                        <XIcon />
                      </Button>
                    )}
                  </div>
                </Field>
              </div>
            );
          })}

          <Separator />

          <Field>
            <FieldLabel htmlFor="product-unit">Default unit</FieldLabel>

            <Select
              items={unitItems}
              value={unit}
              onValueChange={(value) => value && setUnit(value as Unit)}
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

          <Field>
            <FieldLabel htmlFor="product-barcode">Barcode (optional)</FieldLabel>

            <Input
              id="product-barcode"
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

        {/* only editors and admins see save button */}
        {canEdit && (
          <Button type="submit" className="cursor-pointer" disabled={!canSave}>
            {pending && <Spinner data-icon="inline-start" />}
            Save
          </Button>
        )}
      </fieldset>
    </form>
  );
}

// delete button with confirm dialog
function DeleteProduct({ product }: { product: Product }) {
  const router = useRouter();
  const remove = useMutation(api.products.remove);

  async function handleDelete() {
    await remove({ id: product._id });

    router.push("/inventory");
  }

  return (
    <AlertDialog>
      {/* button that opens the confirm dialog */}
      <AlertDialogTrigger render={<Button variant="destructive" className="cursor-pointer" />}>
        Delete product
      </AlertDialogTrigger>

      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {product.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            Its stock in all locations will be deleted too.
          </AlertDialogDescription>
        </AlertDialogHeader>

        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={handleDelete}>Delete</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// loads product and stock before displaying edit form
export default function ProductPage() {
  // get product id from url
  const { id } = useParams<{ id: string }>();

  //TEST VIEWER:
  //const canEdit = false;

  // false for viewers
  const { canEdit } = useCurrentHousehold();

  // load product from convex
  const product = useQuery(api.products.get, {
    id: id as Id<"products">,
  });

  // load stock once household id is available
  const stock = useQuery(api.stock.list, product ? { householdId: product.householdId } : "skip");

  // load locations for the add stock dialog
  const locations = useQuery(
    api.locations.list,
    product ? { householdId: product.householdId } : "skip",
  );

  // wait for product
  if (product === undefined) return <Spinner />;

  // handle a product that doesn't exist
  if (product === null) {
    return (
      <p className="flex gap-2">
        <SearchX /> Product not found
      </p>
    );
  }

  // wait for stock
  if (stock === undefined) return <Spinner />;

  // find all of this product's stock entries
  const entries = stock.filter((row) => row.productId === product._id);

  return (
    <main className="flex flex-1 flex-col items-center p-6">
      <Card className="w-full max-w-lg">
        <CardContent>
          <ProductForm product={product} entries={entries} canEdit={canEdit} />

          {/* outside form so dialog's submit doesn't also save the form */}
          {canEdit && locations && (
            <div className="mt-4 flex justify-between">
              <AddStockDialog
                householdId={product.householdId}
                // only this product to choose
                products={[product]}
                locations={locations}
              />
              <DeleteProduct product={product} />
            </div>
          )}
          {/* button back to inventory for viewers */}
          {!canEdit && (
            <Button
              variant="outline"
              className="mt-4 w-full"
              nativeButton={false}
              render={<Link href="/inventory" />}
            >
              Back to inventory
            </Button>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
