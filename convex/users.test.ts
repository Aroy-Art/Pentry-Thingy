import { convexTest } from "convex-test";
import { expect, test } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

test("viewer is null when not signed in", async () => {
  /* Creates fake Convex backend. 
     Schema tells what the tables look like.
     Modules gives the Convex function files.
  */
  const t = convexTest(schema, modules);

  /* 
    t.query runs a Convex query
    api.users.viewer points to the viewer function in users.ts
    An empty {} sends nothing.
  */
  const result = await t.query(api.users.viewer, {});

  expect(result).toBeNull();
});

const modules = import.meta.glob("./**/*.ts");
