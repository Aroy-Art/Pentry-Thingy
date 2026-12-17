"use client";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { useMutation, useQuery } from "convex/react";
import { ArrowDown, ArrowUp, Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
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
  const [isReordering, setIsReordering] = useState(false);
  const [categoryToDelete, setCategoryToDelete] = useState<{
    id: Id<"categories">;
    name: string;
  } | null>(null);

  const [isDeleting, setIsDeleting] = useState(false);

  const createCategory = useMutation(api.categories.create);
  const renameCategory = useMutation(api.categories.rename);
  const deleteCategory = useMutation(api.categories.remove);
  const reorderCategories = useMutation(api.categories.reorder);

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

  async function handleDeleteCategory() {
    if (!canEdit || !categoryToDelete || isDeleting) {
      return;
    }

    setError("");
    setIsDeleting(true);

    try {
      await deleteCategory({
        id: categoryToDelete.id,
      });
    } catch (error) {
      if (error instanceof Error && error.message.includes("Category is still used by products")) {
        setError("This category cannot be deleted because it is used by existing products.");
      } else {
        setError("Could not delete category. Please try again.");
      }
    } finally {
      setIsDeleting(false);
      setCategoryToDelete(null);
    }
  }

  async function handleReorderCategory(index: number, direction: "up" | "down") {
    if (!household || !categories || !canEdit || isReordering) {
      return;
    }

    const newIndex = direction === "up" ? index - 1 : index + 1;

    if (newIndex < 0 || newIndex >= categories.length) {
      return;
    }

    const ids = categories.map((category) => category._id);

    [ids[index], ids[newIndex]] = [ids[newIndex], ids[index]];

    setError("");
    setIsReordering(true);

    try {
      await reorderCategories({
        householdId: household._id,
        ids,
      });
    } catch {
      setError("Could not reorder categories. Please try again.");
    } finally {
      setIsReordering(false);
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
              {categories.map((category, index) => (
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
                      <div className="flex items-center gap-2">
                        {canEdit && (
                          <div className="flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Move ${category.name} up`}
                              disabled={index === 0 || isReordering || isRenaming || isDeleting}
                              onClick={() => void handleReorderCategory(index, "up")}
                            >
                              <ArrowUp className="h-4 w-4" />
                            </Button>

                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Move ${category.name} down`}
                              disabled={
                                index === categories.length - 1 ||
                                isReordering ||
                                isRenaming ||
                                isDeleting
                              }
                              onClick={() => void handleReorderCategory(index, "down")}
                            >
                              <ArrowDown className="h-4 w-4" />
                            </Button>
                          </div>
                        )}

                        <span>{category.name}</span>
                      </div>

                      {canEdit && (
                        <div className="flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Rename ${category.name}`}
                            disabled={isRenaming || isDeleting}
                            onClick={() => handleStartEditing(category._id, category.name)}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>

                          <Button
                            variant="ghost"
                            size="icon"
                            className="text-destructive"
                            aria-label={`Delete ${category.name}`}
                            disabled={isRenaming || isDeleting}
                            onClick={() => {
                              setError("");
                              setCategoryToDelete({
                                id: category._id,
                                name: category.name,
                              });
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <AlertDialog
        open={categoryToDelete !== null}
        onOpenChange={(open) => {
          if (!open && !isDeleting) {
            setCategoryToDelete(null);
          }
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete category?</AlertDialogTitle>

            <AlertDialogDescription>
              Are you sure you want to delete {categoryToDelete?.name}? This action cannot be
              undone.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>

            <AlertDialogAction
              variant="destructive"
              disabled={isDeleting || !canEdit}
              onClick={() => void handleDeleteCategory()}
            >
              {isDeleting ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}
