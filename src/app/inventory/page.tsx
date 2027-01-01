"use client";

import { api } from "@convex/_generated/api";
import type { Doc, Id } from "@convex/_generated/dataModel";
import { useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import {
  ArchiveIcon,
  BoxIcon,
  type LucideIcon,
  PackageIcon,
  RefrigeratorIcon,
  SnowflakeIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemFooter,
  ItemHeader,
  ItemTitle,
} from "@/components/ui/item";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentHousehold } from "@/hooks/use-current-household";
import { AddStockDialog } from "./add-stock-dialog";

type StockRow = Doc<"stock"> & { quantity: number };
type Product = FunctionReturnType<typeof api.products.list>[number];

const KIND_ICON: Record<Doc<"locations">["kind"], LucideIcon> = {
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
  if (expiresAt === undefined) return <ItemDescription>No best-before</ItemDescription>;
  const days = Math.floor((expiresAt - startOfToday()) / DAY);
  const date = dateFormat.format(expiresAt);
  if (days < 0) return <Badge variant="destructive">Expired {date}</Badge>;
  if (days <= SOON_DAYS) return <Badge variant="outline">{days === 0 ? "Today" : date}</Badge>;
  return <ItemDescription>{date}</ItemDescription>;
}

function StockItem({ row, product }: { row: StockRow; product?: Product }) {
  return (
    <li>
      <Item
        variant="outline"
        className="w-40 bg-card"
        render={<Link href={`/products/${row.productId}`} />}
      >
        {product?.imageUrl && (
          <ItemHeader>
            {/* eslint-disable-next-line @next/next/no-img-element -- served by Convex, not optimizable */}
            <img
              src={product.imageUrl}
              alt=""
              className="aspect-square w-full rounded-md object-cover"
            />
          </ItemHeader>
        )}
        <ItemContent>
          <ItemTitle className="line-clamp-2">{product?.name ?? "Unknown product"}</ItemTitle>
          <ItemDescription className="tabular-nums">
            {quantityFormat.format(row.quantity)} {row.unit}
          </ItemDescription>
        </ItemContent>
        <ItemFooter className="flex-wrap justify-start">
          <BestBefore expiresAt={row.expiresAt} />
          {row.level !== undefined && (
            <Badge variant="secondary">{row.level === "low" ? "Low" : "Opened"}</Badge>
          )}
        </ItemFooter>
      </Item>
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
  products: Map<Id<"products">, Product>;
}) {
  const Icon = KIND_ICON[location.kind];
  return (
    <Card role="region" aria-label={location.name}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Icon className="size-4 text-muted-foreground" />
          {location.name}
        </CardTitle>
        <CardDescription>{rows.length === 1 ? "1 item" : `${rows.length} items`}</CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <Empty className="p-2">
            <EmptyHeader>
              <EmptyDescription>Nothing here yet.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="flex flex-wrap items-stretch gap-3">
            {rows.map((row) => (
              <StockItem key={row._id} row={row} product={products.get(row.productId)} />
            ))}
          </ul>
        )}
      </CardContent>
      {/* The plank the items stand on */}
      <CardFooter aria-hidden className="h-3 border-none bg-shelf p-0" />
    </Card>
  );
}

// Soonest best-before first, undated last, then by name
function byExpiryThenName(products: Map<Id<"products">, Product>) {
  return (a: StockRow, b: StockRow) =>
    (a.expiresAt ?? Infinity) - (b.expiresAt ?? Infinity) ||
    (products.get(a.productId)?.name ?? "").localeCompare(products.get(b.productId)?.name ?? "");
}

export default function InventoryPage() {
  const { household, current, canEdit } = useCurrentHousehold();
  const args = household ? { householdId: household._id } : "skip";
  const stock = useQuery(api.stock.list, args);
  const products = useQuery(api.products.list, args);
  const locations = useQuery(api.locations.list, args);

  const loading =
    current === undefined ||
    (household !== undefined &&
      (stock === undefined || products === undefined || locations === undefined));

  useEffect(() => {
    if (loading) return;

    const hash = window.location.hash;
    const id = decodeURIComponent(hash.slice(1));
    const target = document.getElementById(id);

    target?.scrollIntoView({
      behavior: "instant",
      block: "start",
    });
  }, [loading]);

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
      <div className="flex flex-col gap-6">
        {locations.map((location) => (
          <div key={location._id} id={`location-${location._id}`} className="scroll-mt-6">
            <Shelf
              key={location._id}
              location={location}
              rows={(byLocation.get(location._id) ?? []).toSorted(order)}
              products={productById}
            />
          </div>
        ))}
      </div>
    );
  }

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 self-start p-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold">Inventory</h1>
        {canEdit && household && products && locations && locations.length > 0 && (
          <AddStockDialog householdId={household._id} products={products} locations={locations} />
        )}
      </div>
      {content}
    </main>
  );
}
