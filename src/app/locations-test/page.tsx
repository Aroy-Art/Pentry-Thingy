"use client";

import { api } from "@convex/_generated/api";
import { Id } from "@convex/_generated/dataModel";
import { useMutation, useQuery } from "convex/react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  House,
  MapPin,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";

type LocationKind = "fridge" | "freezer" | "pantry" | "other";

const LOCATION_KINDS = [
  { value: "fridge", label: "Fridge", emoji: "🧊" },
  { value: "freezer", label: "Freezer", emoji: "❄️" },
  { value: "pantry", label: "Pantry", emoji: "🥫" },
  { value: "other", label: "Other", emoji: "📦" },
] as const;

export default function LocationsPage() {
  // Household
  const current = useQuery(api.households.currentHousehold);
  const householdId = current?.household._id;

  // Locations
  const locations = useQuery(api.locations.list, householdId ? { householdId } : "skip");

  // Permissions
  const role = current?.role;
  const canEdit = role === "editor" || role === "admin";

  const roleLabels = {
    viewer: "Viewer",
    editor: "Editor",
    admin: "Admin",
  } as const;

  // Mutations
  const create = useMutation(api.locations.create);
  const update = useMutation(api.locations.update);
  const remove = useMutation(api.locations.remove);
  const move = useMutation(api.locations.move);

  // State
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [newKind, setNewKind] = useState<LocationKind>("other");

  const [editingId, setEditingId] = useState<Id<"locations"> | null>(null);

  const [editName, setEditName] = useState("");
  const [editKind, setEditKind] = useState<LocationKind>("other");

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function clearFeedback() {
    setMessage("");
    setError("");
  }

  // Create
  async function handleCreate() {
    if (!householdId || !newName.trim()) return;

    setLoading(true);
    clearFeedback();

    try {
      await create({
        householdId,
        name: newName.trim(),
        kind: newKind,
      });

      setNewName("");
      setNewKind("other");
      setShowCreate(false);
      setMessage("Location created successfully!");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  // Edit
  function startEditing(location: NonNullable<typeof locations>[number]) {
    setEditingId(location._id);
    setEditName(location.name);
    setEditKind(location.kind);
    clearFeedback();
  }

  function cancelEditing() {
    setEditingId(null);
    setEditName("");
    setEditKind("other");
  }

  async function handleUpdate() {
    if (!editingId || !editName.trim()) return;

    setLoading(true);
    clearFeedback();

    try {
      await update({
        locationId: editingId,
        name: editName.trim(),
        kind: editKind,
      });

      cancelEditing();
      setMessage("Location updated successfully!");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  // Delete
  async function handleDelete(locationId: Id<"locations">) {
    if (!window.confirm("Are you sure you want to delete this location?")) {
      return;
    }

    setLoading(true);
    clearFeedback();

    try {
      await remove({ locationId });
      setMessage("Location deleted successfully!");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  // Move
  async function handleMove(locationId: Id<"locations">, direction: "up" | "down") {
    setLoading(true);
    clearFeedback();

    try {
      await move({ locationId, direction });
      setMessage("Location order updated!");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  // Loading
  if (current === undefined || (householdId && locations === undefined)) {
    return <div className="p-6">Loading locations...</div>;
  }

  if (!current) {
    return <div className="p-6">No household found.</div>;
  }

  if (locations === undefined) {
    return <div className="p-6">Loading locations...</div>;
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8 p-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <House className="h-4 w-4" />
            Household management
          </div>

          <h1 className="text-3xl font-bold tracking-tight">Locations</h1>

          <p className="text-muted-foreground">Organize and manage your pantry.</p>
        </div>

        {canEdit && (
          <Button
            onClick={() => {
              clearFeedback();
              setShowCreate(!showCreate);
            }}
            className="gap-2"
            disabled={loading}
          >
            {showCreate ? (
              <>
                <X className="h-4 w-4" />
                Cancel
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" />
                Add location
              </>
            )}
          </Button>
        )}
      </div>

      {/* Feedback */}
      {message && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-800 dark:border-green-900 dark:bg-green-950 dark:text-green-300">
          {message}
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* Overview */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="rounded-xl bg-primary/10 p-3">
              <MapPin className="h-5 w-5 text-primary" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Total locations</p>
              <p className="text-2xl font-bold">{locations.length}</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="rounded-xl bg-primary/10 p-3">
              <ShieldCheck className="h-5 w-5 text-primary" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Your access</p>
              <p className="text-lg font-semibold">
                {role && role in roleLabels
                  ? roleLabels[role as keyof typeof roleLabels]
                  : "Unknown"}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="rounded-xl bg-primary/10 p-3">
              <House className="h-5 w-5 text-primary" />
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Management</p>
              <p className="text-lg font-semibold">{canEdit ? "Editing enabled" : "Read only"}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Create location */}
      {canEdit && showCreate && (
        <Card>
          <CardHeader>
            <CardTitle>Add location</CardTitle>
            <CardDescription>Create a new storage location for your household.</CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <label className="text-sm font-medium">Location name</label>

                <Input
                  placeholder="e.g. Kitchen fridge"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  disabled={loading}
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium">Location type</label>

                <Select
                  value={newKind}
                  onValueChange={(value) => setNewKind(value as LocationKind)}
                  disabled={loading}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>

                  <SelectContent>
                    {LOCATION_KINDS.map((kind) => (
                      <SelectItem key={kind.value} value={kind.value}>
                        {kind.emoji} {kind.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setShowCreate(false)} disabled={loading}>
                Cancel
              </Button>

              <Button onClick={handleCreate} disabled={loading || !newName.trim()}>
                <Plus className="mr-2 h-4 w-4" />
                {loading ? "Creating..." : "Create location"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Locations list */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Household locations</CardTitle>
              <CardDescription>All storage locations belonging to your household.</CardDescription>
            </div>

            <Badge variant="secondary">{locations.length} locations</Badge>
          </div>
        </CardHeader>

        <CardContent>
          {locations.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="mb-4 rounded-full bg-muted p-4">
                <MapPin className="h-8 w-8 text-muted-foreground" />
              </div>

              <h3 className="font-semibold">No locations yet</h3>

              <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                Your household doesn't have any storage locations yet.
              </p>

              {canEdit && (
                <Button onClick={() => setShowCreate(true)} className="mt-4" variant="outline">
                  <Plus className="mr-2 h-4 w-4" />
                  Create first location
                </Button>
              )}
            </div>
          ) : (
            <div className="space-y-1">
              {locations.map((location, index) => {
                const kind = LOCATION_KINDS.find((item) => item.value === location.kind);

                const isEditing = editingId === location._id;

                return (
                  <div key={location._id}>
                    <div className="flex flex-col gap-3 rounded-lg p-3 transition-colors hover:bg-muted/50 sm:flex-row sm:items-center sm:justify-between">
                      {/* Location information */}
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="rounded-lg bg-muted p-2.5">
                          <MapPin className="h-5 w-5 text-muted-foreground" />
                        </div>

                        <div className="min-w-0">
                          {isEditing ? (
                            <div className="space-y-2">
                              <Input
                                value={editName}
                                onChange={(e) => setEditName(e.target.value)}
                                placeholder="Location name"
                                disabled={loading}
                              />

                              <Select
                                value={editKind}
                                onValueChange={(value) => setEditKind(value as LocationKind)}
                                disabled={loading}
                              >
                                <SelectTrigger className="w-full sm:w-48">
                                  <SelectValue />
                                </SelectTrigger>

                                <SelectContent>
                                  {LOCATION_KINDS.map((item) => (
                                    <SelectItem key={item.value} value={item.value}>
                                      {item.emoji} {item.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          ) : (
                            <>
                              <p className="truncate font-medium">
                                {kind?.emoji} {location.name}
                              </p>

                              <p className="text-xs text-muted-foreground">
                                {kind?.label ?? location.kind} · Location {index + 1}
                              </p>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Actions */}
                      {canEdit && (
                        <div className="flex shrink-0 items-center gap-1">
                          {isEditing ? (
                            <>
                              <Button
                                size="sm"
                                onClick={handleUpdate}
                                disabled={loading || !editName.trim()}
                              >
                                <Check className="mr-1 h-4 w-4" />
                                Save
                              </Button>

                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={cancelEditing}
                                disabled={loading}
                                aria-label="Cancel editing"
                              >
                                <X className="h-4 w-4" />
                              </Button>
                            </>
                          ) : (
                            <>
                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => handleMove(location._id, "up")}
                                disabled={loading || index === 0}
                                aria-label="Move location up"
                              >
                                <ArrowUp className="h-4 w-4" />
                              </Button>

                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => handleMove(location._id, "down")}
                                disabled={loading || index === locations.length - 1}
                                aria-label="Move location down"
                              >
                                <ArrowDown className="h-4 w-4" />
                              </Button>

                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => startEditing(location)}
                                disabled={loading}
                                aria-label={`Edit ${location.name}`}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>

                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() => handleDelete(location._id)}
                                disabled={loading}
                                aria-label={`Delete ${location.name}`}
                              >
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            </>
                          )}
                        </div>
                      )}
                    </div>

                    {index !== locations.length - 1 && <Separator />}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Permissions */}
      <div className="flex items-start gap-3 rounded-lg border bg-muted/30 p-4">
        <ShieldCheck className="mt-0.5 h-5 w-5 text-muted-foreground" />

        <div>
          <p className="text-sm font-medium">Your household permissions</p>

          <p className="mt-1 text-sm text-muted-foreground">
            {canEdit
              ? "You can create, edit, delete and reorder household locations."
              : "You have read-only access. You can view household locations but cannot make changes."}
          </p>
        </div>
      </div>
    </div>
  );
}

/*
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import {
  Alert,
  AlertDescription,
} from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";

type LocationKind = "fridge" | "freezer" | "pantry" | "other";

const LOCATION_KINDS: {
  value: LocationKind;
  label: string;
  emoji: string;
}[] = [
  { value: "fridge", label: "Fridge", emoji: "🧊" },
  { value: "freezer", label: "Freezer", emoji: "❄️" },
  { value: "pantry", label: "Pantry", emoji: "🥫" },
  { value: "other", label: "Other", emoji: "📦" },
] as const;

export default function LocationsTest() {
    // get current household
  const current = useQuery(api.households.currentHousehold);
  const householdId = current?.household._id;

  // get locations belonging to the current household
  const locations = useQuery(api.locations.list, householdId ? { householdId } : "skip");
  
  //Convex mutations
  const update = useMutation(api.locations.update);
  const create = useMutation(api.locations.create);
  const remove = useMutation(api.locations.remove);
  const move = useMutation(api.locations.move);

  //create form state
  const [newName, setNewName] = useState("");
  const [newKind, setNewKind] = useState<LocationKind>("other");

  //edit form state
  const [editingId, setEditingId] = useState<Id<"locations"> | null>(null);
  const [editName, setEditName] = useState("");
  const [editKind, setEditKind] = useState<LocationKind>("other");
  
  // msg, error, loading
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  
  
 // Create
  async function handleCreate() {
    if (!householdId || !newName.trim()) return;

    setLoading(true);
    setMessage("");
    setError("");

    try {
      await create({
        householdId,
        name: newName,
        kind: newKind,
      });

      setNewName("");
      setNewKind("other");
      setMessage("Location created successfully!");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  // Start editing
  function startEditing(
    location: NonNullable<typeof locations>[number]
  ) {
    setEditingId(location._id);
    setEditName(location.name);
    setEditKind(location.kind);
    setMessage("");
    setError("");
  }

  // Cancel editing
  function cancelEditing() {
    setEditingId(null);
    setEditName("");
    setEditKind("other");
  }

  // Update
  async function handleUpdate() {
    if (!editingId || !editName.trim()) return;

    setLoading(true);
    setMessage("");
    setError("");

    try {
      await update({
        locationId: editingId,
        name: editName,
        kind: editKind,
      });

      setMessage("Location updated successfully!");
      cancelEditing();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

   //Delete
  async function handleDelete(locationId: Id<"locations">) {
   const confirmed = window.confirm(
    "Are you sure you want to delete this location?"
  );

  if (!confirmed) return;

  setLoading(true);
  setMessage("");
  setError("");

    try {
     await remove({ locationId });

     setMessage("Location deleted successfully!");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
     setLoading(false);
    }
  }

  async function handleMove(
  locationId: Id<"locations">,
  direction: "up" | "down"
) {
  setLoading(true);
  setMessage("");
  setError("");

  try {
    await move({
      locationId,
      direction,
    });

    setMessage("Location order updated!");
  } catch (e) {
    setError(e instanceof Error ? e.message : String(e));
  } finally {
    setLoading(false);
  }
}

  // Loading states
  if (current === undefined || (householdId && locations === undefined)) {
    return (
      <div className="space-y-4 p-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  if (!current) {
    return <p className="p-6">No household found.</p>;
  }

  if (locations === undefined) {
    return <p className="p-6">Loading locations...</p>;
  }

  return (
  <div className="mx-auto max-w-2xl space-y-6 p-6"> 
    {/* Header */ /*
    <div>
      <h1 className="text-2xl font-bold tracking-tight">
        Locations
      </h1>
      <p className="text-sm text-muted-foreground">
        Manage your household storage locations.
      </p>
    </div>

    {/* Household information */ /*
    <Card>
      <CardHeader>
        <CardTitle>Household information</CardTitle>
        <CardDescription>
          Your current household permissions.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-1">
        <p>Role: {current.role}</p>
        <p>Locations: {locations.length}</p>
      </CardContent>
    </Card>

    {/* Create location */ /*
    <Card>
      <CardHeader>
        <CardTitle>Create location</CardTitle>
        <CardDescription>
          Add a new storage location to your household.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        <Input
          placeholder="Location name"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
        />

        <Select
          value={newKind}
          onValueChange={(value) =>
            setNewKind(value as LocationKind)
          }
        >
          <SelectTrigger>
            <SelectValue placeholder="Choose location type" />
          </SelectTrigger>

          <SelectContent>
            {LOCATION_KINDS.map((kind) => (
              <SelectItem key={kind.value} value={kind.value}>
                {kind.emoji} {kind.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Button
          onClick={handleCreate}
          disabled={loading || !newName.trim()}
          className="w-full"
        >
          {loading ? "Creating..." : "Create location"}
        </Button>
      </CardContent>
    </Card>

    {/* Existing locations */ /*
    <div className="space-y-3">
      <div>
        <h2 className="text-lg font-semibold">
          Existing locations
        </h2>
        <p className="text-sm text-muted-foreground">
          {locations.length} locations in your household.
        </p>
      </div>

      {locations.length === 0 && (
        <Card>
          <CardContent className="py-8 text-center">
            <p className="text-sm text-muted-foreground">
              No locations yet. Create your first location!
            </p>
          </CardContent>
        </Card>
      )}

      {locations.map((location, index) => {
        const kind = LOCATION_KINDS.find(
          (item) => item.value === location.kind
        );

        const isEditing = editingId === location._id;

        return (
          <Card key={location._id}>
            <CardContent className="space-y-4 pt-6">
              {isEditing ? (
                <>
                  <h3 className="font-semibold">
                    Edit location
                  </h3>

                  <Input
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="Location name"
                  />

                  <Select
                    value={editKind}
                    onValueChange={(value) =>
                      setEditKind(value as LocationKind)
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>

                    <SelectContent>
                      {LOCATION_KINDS.map((kind) => (
                        <SelectItem
                          key={kind.value}
                          value={kind.value}
                        >
                          {kind.emoji} {kind.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <div className="flex gap-2">
                    <Button
                      onClick={handleUpdate}
                      disabled={loading || !editName.trim()}
                    >
                      {loading ? "Saving..." : "Save changes"}
                    </Button>

                    <Button
                      variant="outline"
                      onClick={cancelEditing}
                      disabled={loading}
                    >
                      Cancel
                    </Button>
                  </div>
                </>
              ) : (
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  {/* Location information */ /*
                  <div className="space-y-1">
                    <h3 className="font-semibold">
                      {kind?.emoji} {location.name}
                    </h3>

                    <p className="text-sm text-muted-foreground">
                      {kind?.label ?? location.kind}
                    </p>

                    <p className="text-xs text-muted-foreground">
                      Position: {index + 1}
                    </p>
                  </div>

                  {/* Actions */ /*
                  <div className="flex flex-wrap items-center gap-2">
                    {/* Move up */ /*
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() =>
                        handleMove(location._id, "up")
                      }
                      disabled={loading || index === 0}
                      aria-label="Move location up"
                    >
                      <span aria-hidden="true">↑</span>
                    </Button>
/*
                    {/* Move down */ /*
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() =>
                        handleMove(location._id, "down")
                      }
                      disabled={
                        loading || index === locations.length - 1
                      }
                      aria-label="Move location down"
                    >
                      <span aria-hidden="true">↓</span>
                    </Button>

                    {/* Edit */ /*
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => startEditing(location)}
                      disabled={loading}
                    >
                      Edit
                    </Button>

                    {/* Delete */ /*
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => handleDelete(location._id)}
                      disabled={loading}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>

    {/* Feedback */ /*
    {message && (
      <Alert>
        <AlertDescription>
          {message}
        </AlertDescription>
      </Alert>
    )}

    {error && (
      <Alert variant="destructive">
        <AlertDescription>
          {error}
        </AlertDescription>
      </Alert>
    )}
  </div>
);
    
}  */
