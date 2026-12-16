"use client";

import { api } from "@convex/_generated/api";
import type { Doc, Id } from "@convex/_generated/dataModel";
import { sameDimension, UNIT_KEYS, UNITS, type Unit } from "@convex/units";
import { useMutation, useQuery } from "convex/react";
import { format } from "date-fns";
import { CalendarIcon, PlusIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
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
import { Spinner } from "@/components/ui/spinner";

type Props = {
  householdId: Id<"households">;
  products: Doc<"products">[];
  locations: Doc<"locations">[];
};

// A product typed into the search that doesn't exist yet; created on submit
type NewProduct = { _id: "new"; name: string };
type Choice = Doc<"products"> | NewProduct;

function isNew(choice: Choice): choice is NewProduct {
  return choice._id === "new";
}

const NO_CATEGORY = "none";

// Adds stock of an existing or new product. Opened from the inventory page
export function AddStockDialog(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>
        <PlusIcon data-icon="inline-start" />
        Add stock
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add stock</DialogTitle>
          <DialogDescription>Add a product you have at home.</DialogDescription>
        </DialogHeader>
        {/* Remounts on every open, so the form starts empty */}
        {open && <AddStockForm {...props} onDone={() => setOpen(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function AddStockForm({
  householdId,
  products,
  locations,
  onDone,
}: Props & { onDone: () => void }) {
  const add = useMutation(api.stock.add);
  const createProduct = useMutation(api.products.create);
  const categories = useQuery(api.categories.list, { householdId });
  const [query, setQuery] = useState("");
  const [product, setProduct] = useState<Choice | null>(null);
  const [categoryId, setCategoryId] = useState<string>(NO_CATEGORY);
  // Product made by an earlier submit that then failed to add stock, so a retry reuses it
  const [created, setCreated] = useState<{ name: string; id: Id<"products"> }>();
  const [locationId, setLocationId] = useState<Id<"locations"> | null>(null);
  const [quantity, setQuantity] = useState("1");
  const [unit, setUnit] = useState<Unit>("pcs");
  const [expires, setExpires] = useState<Date>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  // Offer to create what was typed when no product has exactly that name
  const typed = query.trim();
  const exists = products.some((p) => p.name.toLowerCase() === typed.toLowerCase());
  const choices: Choice[] =
    typed === "" || exists ? products : [...products, { _id: "new", name: typed }];

  // Picking a product fills in its usual location and unit
  function pickProduct(next: Choice | null) {
    setProduct(next);
    if (next === null || isNew(next)) return;
    setUnit(next.defaultUnit);
    if (next.defaultLocationId !== undefined) setLocationId(next.defaultLocationId);
  }

  // Only units an existing product can be measured in (weight, volume, ...).
  // A new product takes whichever unit is picked as its default
  const units = UNIT_KEYS.filter(
    (u) => product === null || isNew(product) || sameDimension(u, product.defaultUnit),
  );
  const unitItems = units.map((u) => ({ value: u, label: `${UNITS[u]} (${u})` }));
  const locationItems = locations.map((l) => ({ value: l._id, label: l.name }));
  const categoryItems: { value: string; label: string }[] = [
    { value: NO_CATEGORY, label: "No category" },
    ...(categories ?? []).map((c) => ({ value: c._id, label: c.name })),
  ];

  const amount = Number(quantity);
  const quantityValid = quantity.trim() !== "" && Number.isFinite(amount) && amount > 0;
  const canSubmit = product !== null && locationId !== null && quantityValid && !pending;

  async function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;
    setPending(true);
    setError(undefined);
    try {
      let productId: Id<"products">;
      if (!isNew(product)) productId = product._id;
      else if (created?.name === product.name) productId = created.id;
      else {
        productId = await createProduct({
          householdId,
          name: product.name,
          categoryId: categoryId === NO_CATEGORY ? undefined : (categoryId as Id<"categories">),
          defaultUnit: unit,
          defaultLocationId: locationId,
        });
        setCreated({ name: product.name, id: productId });
      }
      await add({
        productId,
        locationId,
        quantity: amount,
        unit,
        // Local midnight of the picked day, matching how the inventory page counts days
        expiresAt: expires?.getTime(),
      });
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't add stock");
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="add-stock-product">Product</FieldLabel>
          <Combobox
            items={choices}
            value={product}
            onValueChange={pickProduct}
            onInputValueChange={setQuery}
            itemToStringLabel={(p: Choice) => p.name}
            isItemEqualToValue={(a, b) => a._id === b._id}
          >
            <ComboboxInput id="add-stock-product" placeholder="Search or create a product" />
            <ComboboxContent>
              <ComboboxEmpty>Type a name to create a product.</ComboboxEmpty>
              <ComboboxList>
                {(p: Choice) =>
                  isNew(p) ? (
                    <ComboboxItem key="new" value={p}>
                      <PlusIcon />
                      Create “{p.name}”
                    </ComboboxItem>
                  ) : (
                    <ComboboxItem key={p._id} value={p}>
                      {p.name}
                    </ComboboxItem>
                  )
                }
              </ComboboxList>
            </ComboboxContent>
          </Combobox>
          {product !== null && isNew(product) && (
            <FieldDescription>
              New product. Its unit and location become its defaults.
            </FieldDescription>
          )}
        </Field>

        {product !== null && isNew(product) && (
          <Field>
            <FieldLabel htmlFor="add-stock-category">Category</FieldLabel>
            <Select
              items={categoryItems}
              value={categoryId}
              onValueChange={(next) => next && setCategoryId(next)}
            >
              <SelectTrigger id="add-stock-category" className="w-full">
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
        )}

        <Field>
          <FieldLabel htmlFor="add-stock-location">Location</FieldLabel>
          <Select items={locationItems} value={locationId} onValueChange={setLocationId}>
            <SelectTrigger id="add-stock-location" className="w-full">
              <SelectValue placeholder="Pick a location" />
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

        <div className="flex gap-3">
          <Field data-invalid={!quantityValid || undefined}>
            <FieldLabel htmlFor="add-stock-quantity">Quantity</FieldLabel>
            <Input
              id="add-stock-quantity"
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              aria-invalid={!quantityValid || undefined}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="add-stock-unit">Unit</FieldLabel>
            <Select items={unitItems} value={unit} onValueChange={(next) => next && setUnit(next)}>
              <SelectTrigger id="add-stock-unit" className="w-full">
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

        <Field>
          <FieldLabel htmlFor="add-stock-expires">Best-before (optional)</FieldLabel>
          <div className="flex gap-2">
            <Popover>
              <PopoverTrigger
                render={
                  <Button
                    id="add-stock-expires"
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
                  onSelect={setExpires}
                  defaultMonth={expires}
                />
              </PopoverContent>
            </Popover>
            {expires && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Clear best-before"
                onClick={() => setExpires(undefined)}
              >
                <XIcon />
              </Button>
            )}
          </div>
        </Field>

        {error && <FieldError>{error}</FieldError>}
      </FieldGroup>

      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
        <Button type="submit" disabled={!canSubmit}>
          {pending && <Spinner data-icon="inline-start" />}
          Add
        </Button>
      </DialogFooter>
    </form>
  );
}
