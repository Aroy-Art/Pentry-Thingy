import { expect, test } from "vitest";
import { api } from "./_generated/api";
import { setup, signUp } from "./test/helpers.testing";

test("signed-out user is rejected", async () => {
  const t = setup();
  const { householdId } = await signUp(t, "alice");
  await expect(t.query(api.members.list, { householdId })).rejects.toThrow("Not signed in");
});

test("user can't touch another household", async () => {
  const t = setup();
  const alice = await signUp(t, "alice");
  const bob = await signUp(t, "bob");
  await expect(bob.as.query(api.members.list, { householdId: alice.householdId })).rejects.toThrow(
    "Household not found",
  );
  await expect(
    bob.as.mutation(api.members.add, {
      householdId: alice.householdId,
      username: "bob",
      role: "admin",
    }),
  ).rejects.toThrow("Household not found");
});

test("editor can't manage members", async () => {
  const t = setup();
  const alice = await signUp(t, "alice");
  const bob = await signUp(t, "bob");
  await alice.as.mutation(api.members.add, {
    householdId: alice.householdId,
    username: "bob",
    role: "editor",
  });
  await signUp(t, "carol");
  await expect(
    bob.as.mutation(api.members.add, {
      householdId: alice.householdId,
      username: "carol",
      role: "viewer",
    }),
  ).rejects.toThrow("Requires admin role");
});
