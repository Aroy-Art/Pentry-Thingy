"use client";

import { api } from "@convex/_generated/api";
import { role } from "@convex/schema";
import { useMutation, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useCurrentHousehold } from "@/hooks/use-current-household";

const ROLES = role.members.map((r) => r.value);

function getErrorMessage(e: unknown) {
  if (e instanceof ConvexError) return e.data as string;
  return "Something went wrong";
}

export default function MembersPage() {
  const router = useRouter();
  const { household, isAdmin } = useCurrentHousehold();

  const members = useQuery(
    //ask convex for all members of household
    api.members.list,
    //if user is admin and household exists, run query with id otherwise skip it.
    isAdmin && household ? { householdId: household._id } : "skip",
  );

  const addMember = useMutation(api.members.add);
  const removeMember = useMutation(api.members.remove);
  const changeRole = useMutation(api.members.setRole);

  const [open, setOpen] = useState(false);
  const [username, setUsername] = useState("");
  const [newRole, setNewRole] = useState<(typeof ROLES)[number]>("viewer");
  const [error, setError] = useState("");
  const [tableError, setTableError] = useState("");

  async function handleAdd() {
    if (!household) return;
    setError("");
    try {
      const res = await addMember({ householdId: household._id, username, role: newRole });
      if (!res.ok) return setError(res.error);
      setOpen(false);
    } catch (e) {
      // backend throws error
      setError(getErrorMessage(e));
    }
  }

  useEffect(() => {
    // if household loaded but user not admin, go to homepage
    if (household && !isAdmin) {
      router.replace("/");
    }
  }, [household, isAdmin, router]);

  useEffect(() => {
    // nothing to hide if there is no error
    if (!tableError) return;

    const timer = setTimeout(() => setTableError(""), 5000);

    // stop the old timer if the error changes or the page closes
    return () => clearTimeout(timer);
  }, [tableError]);

  // if not admin or members not loaded yet, show loading screen
  if (!isAdmin || members === undefined) return <Spinner data-icon="inline-start" />;

  return (
    <main className="flex flex-col flex-1 items-center justify-center p-6">
      <div className="w-full max-w-sm flex justify-between p-3">
        <h1 className="text-2xl self-center">Members</h1>

        {/* Add User button/dialog */}
        <Dialog
          open={open}
          onOpenChange={(isOpen) => {
            setOpen(isOpen);
            setError("");
            setUsername("");
            setNewRole("viewer");
          }}
        >
          <DialogTrigger render={<Button variant="outline" className="cursor-pointer" />}>
            Add User
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Add user</DialogTitle>
              <DialogDescription>Type the username and choose a role.</DialogDescription>
            </DialogHeader>

            {/* dialog input */}
            <Input
              placeholder="Username"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                setError("");
              }}
            />

            {/* dialog role select */}
            <Select
              value={newRole}
              onValueChange={(value) => {
                if (value !== null) setNewRole(value as (typeof ROLES)[number]);
              }}
            >
              <SelectTrigger className="w-[120px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {/* select role */}
                <SelectGroup>
                  {ROLES.map((r) => (
                    <SelectItem key={r} value={r}>
                      {r}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>

            {/* show backend error if one */}
            {error && <p className="text-sm text-destructive">{error}</p>}

            <DialogFooter>
              <Button onClick={handleAdd} disabled={username.trim() === ""}>
                Add
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
      <Card className="w-full max-w-sm">
        {/* error from change role or remove */}
        {tableError && (
          <p className="w-full max-w-sm pl-6 text-sm text-destructive">{tableError}</p>
        )}
        <CardContent>
          {/* Table of members */}
          <Table>
            <TableCaption>A list of members from this household.</TableCaption>
            <TableHeader>
              {/* Table headers */}
              <TableRow>
                <TableHead className="w-[100px]">Username</TableHead>
                <TableHead>Role</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>

            {/* Members */}
            <TableBody>
              {members.map((m) => (
                <TableRow key={m.membershipId}>
                  {/* Username */}
                  <TableCell className="font-medium">{m.username}</TableCell>

                  {/* Role select */}
                  <TableCell>
                    <Select
                      // current role
                      value={m.role}
                      onValueChange={async (selectedRole) => {
                        // check not null
                        if (selectedRole === null) return;
                        try {
                          setTableError("");
                          // Send membership id and new role to the backend
                          const res = await changeRole({
                            membershipId: m.membershipId,
                            role: selectedRole,
                          });
                          if (!res.ok) setTableError(res.error);
                        } catch (e) {
                          setTableError(getErrorMessage(e));
                        }
                      }}
                    >
                      <SelectTrigger className="w-[120px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectGroup>
                          {/* One item for each role */}
                          {ROLES.map((r) => (
                            <SelectItem key={r} value={r}>
                              {r}
                            </SelectItem>
                          ))}
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </TableCell>

                  {/* Remove button */}
                  <TableCell className="flex justify-end">
                    <Button
                      variant="ghost"
                      className="cursor-pointer text-destructive"
                      onClick={async () => {
                        try {
                          setTableError("");
                          const res = await removeMember({ membershipId: m.membershipId });
                          if (!res.ok) setTableError(res.error);
                        } catch (e) {
                          setTableError(getErrorMessage(e));
                        }
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </main>
  );
}
