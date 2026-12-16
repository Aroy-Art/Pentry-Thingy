"use client";

import { api } from "@convex/_generated/api";
import { Id } from "@convex/_generated/dataModel";
import { useMutation, useQuery } from "convex/react";
import { useState } from "react";

import { MapPin, Plus, ShieldCheck, House, Pencil, Trash2, ArrowUp, ArrowDown, X, Check, Archive, Refrigerator, Snowflake, Box } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, } from "@/components/ui/card";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Input } from "@/components/ui/input";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, } from "@/components/ui/select";

type LocationKind = "fridge" | "freezer" | "pantry" | "other";

const ROLE_LABELS = {
  viewer: "Viewer",
  editor: "Editor",
  admin: "Admin",
} as const;

const LOCATION_KINDS = [
  { value: "fridge", label: "Fridge", icon: Refrigerator },
  { value: "freezer", label: "Freezer", icon: Snowflake },
  { value: "pantry", label: "Pantry",  icon: Archive},
  { value: "other", label: "Other", icon: Box},
] as const;

export default function LocationsPage() {
  // Household
  const current = useQuery(api.households.currentHousehold);
  const householdId = current?.household._id;

  // Locations
  const locations = useQuery(
    api.locations.list,
    householdId ? { householdId } : "skip"
  );

  // Permissions
  const role = current?.role;
  const canEdit = role === "editor" || role === "admin";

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

  //runs one request, shows its message or error, and says if it worked
  async function run(action: ()=> Promise<unknown>, success: string) {
    setLoading(true);
    clearFeedback();
    try {
      await action();
      setMessage(success);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return false;
    } finally {
      setLoading(false);
    }
  }

  // Create
  async function handleCreate() {
    if (!householdId || !newName.trim()) return;
    const created = await run(
      () => create({ householdId, name: newName, kind: newKind }),
      "Location created successfully!",
    );
    if (created) {
      setNewName("");
      setNewKind("other");
      setShowCreate(false);
    }
  }

  // Edit
  function startEditing(
    location: NonNullable<typeof locations>[number]
  ) {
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
    const updated = await run(
      () => update({ locationId: editingId, name: editName, kind: editKind }),
      "Location updated successfully!",
    );
    if (updated) cancelEditing();
  }

  // Delete
  async function handleDelete(locationId: Id<"locations">) {
    if (!window.confirm("Are you sure you want to delete this location?")) return;
    await run(() => remove({ locationId }), "Location deleted successfully!");
  }

  // Move
  async function handleMove(locationId: Id<"locations">, direction: "up" | "down") {
    await run(() => move({ locationId, direction }), "Location order updated!");
  }

  // Loading
  if (current === undefined ) {
    return <div className="p-6">Loading locations...</div>;
  }

  if (current === null) {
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
          <p className="text-muted-foreground"> Organize and manage your pantry.</p>
        </div>

        {canEdit && (
          <Button onClick={() => {
              clearFeedback();
              setShowCreate(!showCreate);
            }} className="gap-2" disabled={loading}>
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
              <p className="text-lg font-semibold">{role ? ROLE_LABELS[role]: "Unknown"}</p>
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
            <CardDescription>Create a new storage location for your household</CardDescription>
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
                  onValueChange={(value) =>
                    setNewKind(value as LocationKind)
                  }
                  disabled={loading}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>

                  <SelectContent>{LOCATION_KINDS.map((kind) => (
                    <SelectItem key={kind.value} value={kind.value}>
                      <kind.icon />
                       {kind.label}
                    </SelectItem>
                  ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setShowCreate(false)}
                disabled={loading}
              >
                Cancel
              </Button>

              <Button
                onClick={handleCreate}
                disabled={loading || !newName.trim()}
              >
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

            <Badge variant="secondary">
              {locations.length} locations
            </Badge>
          </div>
        </CardHeader>

        <CardContent>
          {locations.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div className="mb-4 rounded-full bg-muted p-4">
                <MapPin className="h-8 w-8 text-muted-foreground" />
              </div>

              <h3 className="font-semibold">No locations yet</h3>
              <p className="mt-1 max-w-sm text-sm text-muted-foreground">Your household doest have any storage locations yet.</p>

              {canEdit && (
                <Button
                  onClick={() => setShowCreate(true)}
                  className="mt-4"
                  variant="outline"
                >
                  <Plus className="mr-2 h-4 w-4" />Create first location</Button>
              )}
            </div>
          ) : (
            <div className="space-y-1">
              {locations.map((location, index) => {
                const kind = LOCATION_KINDS.find(
                  (item) => item.value === location.kind
                );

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
                                onChange={(e) =>
                                  setEditName(e.target.value)
                                }
                                placeholder="Location name"
                                disabled={loading}
                              />

                              <Select
                                value={editKind}
                                onValueChange={(value) =>
                                  setEditKind(value as LocationKind)
                                }
                                disabled={loading}
                              >
                                <SelectTrigger className="w-full sm:w-48">
                                  <SelectValue />
                                </SelectTrigger>

                                <SelectContent>
                                  {LOCATION_KINDS.map((item) => (
                                  <SelectItem key={item.value} value={item.value}>
                                    <item.icon />
                                    {item.label}
                                  </SelectItem>
                                ))}
                                </SelectContent>
                              </Select>
                            </div>
                          ) : (
                            <>
                              <p className="flex items-center gap-2 truncate font-medium">
                                {kind && <kind.icon className="h-4 w-4 text-muted-foreground" />}
                                {location.name}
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
                                onClick={() =>
                                  handleMove(location._id, "up")
                                }
                                disabled={loading || index === 0}
                                aria-label="Move location up"
                              >
                                <ArrowUp className="h-4 w-4" />
                              </Button>

                              <Button
                                size="icon"
                                variant="ghost"
                                onClick={() =>
                                  handleMove(location._id, "down")
                                }
                                disabled={
                                  loading ||
                                  index === locations.length - 1
                                }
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

                    {index !== locations.length - 1 && (
                      <Separator />
                    )}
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
