"use client";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { useMutation } from "convex/react";
import { EllipsisIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type StockUsageMenuProps = {
  stockId: Id<"stock">;
};

export function StockUsageMenu({ stockId }: StockUsageMenuProps) {
  const markStock = useMutation(api.stock.mark);
  const [isUpdating, setIsUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleMark(level: "partial" | "low" | "out") {
    setIsUpdating(true);
    setError(null);

    try {
      await markStock({ id: stockId, level });
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not update stock");
    } finally {
      setIsUpdating(false);
    }
  }

  return (
    <div>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="ghost" size="icon" aria-label="Stock usage" disabled={isUpdating} />
          }
        >
          <EllipsisIcon />
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end" className="min-w-40">
          <DropdownMenuItem onClick={() => handleMark("partial")}>Partly used</DropdownMenuItem>

          <DropdownMenuItem onClick={() => handleMark("low")}>Almost out</DropdownMenuItem>

          <DropdownMenuSeparator />

          <DropdownMenuItem variant="destructive" onClick={() => handleMark("out")}>
            Mark as out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
