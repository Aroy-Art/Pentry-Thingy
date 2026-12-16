"use client";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { useMutation, useQuery } from "convex/react";
import { Pencil } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { useCurrentHousehold } from "@/hooks/use-current-household";

export default function CategoriesPage() {
  const { current, household, canEdit } = useCurrentHousehold();
  const [newCategory, setNewCategory] = useState("");
  const [error, setError] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [editingId, setEditingId] = useState<Id<"categories"> | null>(null);
  const [editedName, setEditedName] = useState("");
  const [isRenaming, setIsRenaming] = useState(false);

  const createCategory = useMutation(api.categories.create);
  const renameCategory = useMutation(api.categories.rename);

  const categories = useQuery(
    api.categories.list,
    household ? { householdId: household._id } : "skip",
  );

  async function handleAddCategory() {
    if (!household || !canEdit || !newCategory.trim() || isCreating) {
      return;
    }

    setError("");
    setIsCreating(true);

    try {
      await createCategory({
        householdId: household._id,
        name: newCategory.trim(),
      });

      setNewCategory("");
    } catch (error) {
      if (error instanceof Error && error.message.includes("already exists")) {
        setError("A category with this name already exists.");
      } else {
        setError("Could not create category. Please try again.");
      }
    } finally {
      setIsCreating(false);
    }
  }

  function handleStartEditing(id: Id<"categories">, name: string) {
    setError("");
    setEditingId(id);
    setEditedName(name);
  }

  function handleCancelEditing() {
    setEditingId(null);
    setEditedName("");
    setError("");
  }

  async function handleRenameCategory() {
    if (!canEdit || !editingId || !editedName.trim() || isRenaming) {
      return;
    }

    setError("");
    setIsRenaming(true);

    try {
      await renameCategory({
        id: editingId,
        name: editedName.trim(),
      });

      setEditingId(null);
      setEditedName("");
    } catch (error) {
      if (error instanceof Error && error.message.includes("already exists")) {
        setError("A category with this name already exists.");
      } else {
        setError("Could not rename category. Please try again.");
      }
    } finally {
      setIsRenaming(false);
    }
  }

  return (
    <main className="w-full max-w-3xl p-6">
      <Card>
        <CardHeader>
          <CardTitle>Categories</CardTitle>
          <CardDescription>Manage your household&apos;s product categories.</CardDescription>
        </CardHeader>

        <CardContent>
          {canEdit && (
            <form
              className="mb-4 flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                void handleAddCategory();
              }}
            >
              <Input
                placeholder="New category name"
                aria-label="New category name"
                value={newCategory}
                onChange={(event) => setNewCategory(event.target.value)}
              />

              <Button type="submit" disabled={!newCategory.trim() || isCreating}>
                {isCreating ? "Adding..." : "Add"}
              </Button>
            </form>
          )}

          {error && (
            <p role="alert" className="mb-4 text-sm text-destructive">
              {error}
            </p>
          )}
          {current === null ? (
            <p className="text-muted-foreground">You do not belong to a household yet.</p>
          ) : categories === undefined ? (
            <div className="space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : categories.length === 0 ? (
            <p className="text-muted-foreground">No categories found.</p>
          ) : (
            <ul className="space-y-2">
              {categories.map((category) => (
                <li key={category._id} className="rounded-md border p-3">
                  {canEdit && editingId === category._id ? (
                    <form
                      className="flex items-center gap-2"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void handleRenameCategory();
                      }}
                    >
                      <Input
                        aria-label="Category name"
                        value={editedName}
                        onChange={(event) => setEditedName(event.target.value)}
                        disabled={isRenaming}
                      />

                      <Button type="submit" disabled={!editedName.trim() || isRenaming}>
                        {isRenaming ? "Saving..." : "Save"}
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        onClick={handleCancelEditing}
                        disabled={isRenaming}
                      >
                        Cancel
                      </Button>
                    </form>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <span>{category.name}</span>

                      {canEdit && (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Rename ${category.name}`}
                          disabled={isRenaming}
                          onClick={() => handleStartEditing(category._id, category.name)}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
