"use client";

import { api } from "@convex/_generated/api";
import type { Doc, Id } from "@convex/_generated/dataModel";
import { useQuery } from "convex/react";
import { ArchiveIcon, BoxIcon, PackageIcon, RefrigeratorIcon, SnowflakeIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentHousehold } from "@/hooks/use-current-household";

type StockRow = Doc<"stock"> & { quantity: number };

const KIND_ICON: Record<Doc<"locations">["kind"], typeof BoxIcon> = {
  fridge: RefrigeratorIcon,
  freezer: SnowflakeIcon,
  pantry: ArchiveIcon,
  other: BoxIcon,
};

const DAY = 24 * 60 * 60 * 1000;
// Best-before this close counts as "use soon"
const SOON_DAYS = 3;

const quantityFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 });
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function BestBefore({ expiresAt }: { expiresAt?: number }) {
  if (expiresAt === undefined) {
    return <span className="text-xs text-muted-foreground">No best-before</span>;
  }
  const days = Math.floor((expiresAt - startOfToday()) / DAY);
  const date = dateFormat.format(expiresAt);
  if (days < 0) return <Badge variant="destructive">Expired {date}</Badge>;
  if (days <= SOON_DAYS) {
    return (
      <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-400">
        {days === 0 ? "Today" : date}
      </Badge>
    );
  }
  return <span className="text-xs text-muted-foreground">{date}</span>;
}

function StockTile({ row, product }: { row: StockRow; product?: Doc<"products"> }) {
  return (
    <li className="flex w-36 flex-col gap-1 rounded-t-lg border border-b-0 bg-card p-3 shadow-sm">
      <span className="line-clamp-2 font-medium leading-tight" title={product?.name}>
        {product?.name ?? "Unknown product"}
      </span>
      <span className="text-sm tabular-nums">
        {quantityFormat.format(row.quantity)} {row.unit}
        {row.level !== undefined && (
          <Badge variant="secondary" className="ml-1.5">
            {row.level === "low" ? "Low" : "Opened"}
          </Badge>
        )}
      </span>
      <BestBefore expiresAt={row.expiresAt} />
    </li>
  );
}

function Shelf({
  location,
  rows,
  products,
}: {
  location: Doc<"locations">;
  rows: StockRow[];
  products: Map<Id<"products">, Doc<"products">>;
}) {
  const Icon = KIND_ICON[location.kind];
  return (
    <section aria-labelledby={`shelf-${location._id}`} className="flex flex-col gap-2">
      <h2 id={`shelf-${location._id}`} className="flex items-center gap-2 text-lg font-medium">
        <Icon className="size-5 text-muted-foreground" />
        {location.name}
        <span className="text-sm font-normal text-muted-foreground">{rows.length}</span>
      </h2>
      <div className="rounded-lg bg-amber-950/5 px-3 pt-4 dark:bg-amber-50/5">
        {rows.length === 0 ? (
          <p className="pb-3 text-sm text-muted-foreground">Nothing here yet.</p>
        ) : (
          <ul className="flex flex-wrap items-end gap-3">
            {rows.map((row) => (
              <StockTile key={row._id} row={row} product={products.get(row.productId)} />
            ))}
          </ul>
        )}
        {/* The plank the items stand on */}
        <div className="-mx-3 h-3 rounded-b-lg bg-linear-to-b from-amber-700 to-amber-900 shadow-md" />
      </div>
    </section>
  );
}

// Soonest best-before first, undated last, then by name
function byExpiryThenName(products: Map<Id<"products">, Doc<"products">>) {
  return (a: StockRow, b: StockRow) =>
    (a.expiresAt ?? Infinity) - (b.expiresAt ?? Infinity) ||
    (products.get(a.productId)?.name ?? "").localeCompare(products.get(b.productId)?.name ?? "");
}

export default function InventoryPage() {
  const { household, current } = useCurrentHousehold();
  const args = household ? { householdId: household._id } : "skip";
  const stock = useQuery(api.stock.list, args);
  const products = useQuery(api.products.list, args);
  const locations = useQuery(api.locations.list, args);

  const loading =
    current === undefined ||
    (household !== undefined &&
      (stock === undefined || products === undefined || locations === undefined));

  let content: React.ReactNode;
  if (loading) {
    content = (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-36 w-full" />
        <Skeleton className="h-36 w-full" />
      </div>
    );
  } else if (!household || !stock || !products || !locations) {
    content = (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>No household</EmptyTitle>
          <EmptyDescription>Join or create a household to see its inventory.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  } else if (locations.length === 0) {
    content = (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <PackageIcon />
          </EmptyMedia>
          <EmptyTitle>No locations yet</EmptyTitle>
          <EmptyDescription>
            Add a fridge, freezer or pantry to start keeping stock.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  } else {
    const productById = new Map(products.map((p) => [p._id, p]));
    const byLocation = Map.groupBy(stock, (row) => row.locationId);
    const order = byExpiryThenName(productById);
    content = (
      <div className="flex flex-col gap-8">
        {locations.map((location) => (
          <Shelf
            key={location._id}
            location={location}
            rows={(byLocation.get(location._id) ?? []).toSorted(order)}
            products={productById}
          />
        ))}
      </div>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 self-start p-6">
      <h1 className="text-2xl font-semibold">Inventory</h1>
      {content}
    </main>
  );
}
