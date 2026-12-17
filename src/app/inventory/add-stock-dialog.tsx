"use client";

import { api } from "@convex/_generated/api";
import type { Doc, Id } from "@convex/_generated/dataModel";
import { fromBase, sameDimension, UNIT_KEYS, UNITS, type Unit } from "@convex/units";
import { useMutation } from "convex/react";
import { format } from "date-fns";
import { CalendarIcon, PlusIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { type CreatedProduct, ProductDialog } from "@/components/product-dialog";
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
import { Spinner } from "@/components/ui/spinner";

type Props = {
  householdId: Id<"households">;
  products: Doc<"products">[];
  locations: Doc<"locations">[];
};

// The "Create …" entry in the product search; opens the new product dialog
type CreateChoice = { _id: "new"; name: string };
type Choice = Doc<"products"> | CreateChoice;

function isCreate(choice: Choice): choice is CreateChoice {
  return choice._id === "new";
}

// Adds stock of a product. Opened from the inventory page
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
  const [query, setQuery] = useState("");
  const [productId, setProductId] = useState<Id<"products"> | null>(null);
  // Name to start the new product dialog with; undefined = closed
  const [newName, setNewName] = useState<string>();
  const [locationId, setLocationId] = useState<Id<"locations"> | null>(null);
  const [quantity, setQuantity] = useState("1");
  const [unit, setUnit] = useState<Unit>("pcs");
  const [expires, setExpires] = useState<Date>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  const product = products.find((p) => p._id === productId) ?? null;

  // "Create …" sits last, unless a product already has exactly the typed name
  const typed = query.trim();
  const exists = products.some((p) => p.name.toLowerCase() === typed.toLowerCase());
  const choices: Choice[] = exists ? products : [...products, { _id: "new", name: typed }];

  // Picking a product fills in its usual location, unit and size
  function selectProduct(next: CreatedProduct) {
    setProductId(next._id);
    setUnit(next.defaultUnit);
    setQuantity(
      next.defaultSize === undefined ? "1" : String(fromBase(next.defaultSize, next.defaultUnit)),
    );
    if (next.defaultLocationId !== undefined) setLocationId(next.defaultLocationId);
  }

  function pickChoice(next: Choice | null) {
    if (next === null) setProductId(null);
    else if (isCreate(next)) setNewName(next.name);
    else selectProduct(next);
  }

  // Only units the product can be measured in (weight, volume, ...)
  const units = UNIT_KEYS.filter((u) => product === null || sameDimension(u, product.defaultUnit));
  const unitItems = units.map((u) => ({ value: u, label: `${UNITS[u]} (${u})` }));
  const locationItems = locations.map((l) => ({ value: l._id, label: l.name }));

  const amount = Number(quantity);
  const quantityValid = quantity.trim() !== "" && Number.isFinite(amount) && amount > 0;
  const canSubmit = product !== null && locationId !== null && quantityValid && !pending;

  async function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;
    setPending(true);
    setError(undefined);
    try {
      await add({
        productId: product._id,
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
    <>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="add-stock-product">Product</FieldLabel>
            <Combobox
              items={choices}
              value={product}
              onValueChange={pickChoice}
              onInputValueChange={setQuery}
              itemToStringLabel={(p: Choice) => p.name}
              isItemEqualToValue={(a, b) => a._id === b._id}
            >
              <ComboboxInput id="add-stock-product" placeholder="Search products" />
              <ComboboxContent>
                <ComboboxEmpty>No products found.</ComboboxEmpty>
                <ComboboxList>
                  {(p: Choice) =>
                    isCreate(p) ? (
                      <ComboboxItem key="new" value={p}>
                        <PlusIcon />
                        {p.name === "" ? "New product…" : `Create “${p.name}”…`}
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
          </Field>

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
              <Select
                items={unitItems}
                value={unit}
                onValueChange={(next) => next && setUnit(next)}
              >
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
      <ProductDialog
        householdId={householdId}
        locations={locations}
        open={newName !== undefined}
        onOpenChange={(open) => !open && setNewName(undefined)}
        initialName={newName}
        initialLocationId={locationId}
        onCreated={(created) => {
          setNewName(undefined);
          selectProduct(created);
        }}
      />
    </>
  );
}
