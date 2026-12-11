import { registerPassword } from "@convex-dev/auth/components/password/test";
import { registerUsername } from "@convex-dev/auth/components/username/test";
import { registerCore, sessionIdentity } from "@convex-dev/auth/test";
import { convexTest } from "convex-test";
import { api } from "../_generated/api";
import schema from "../schema";

// Env stub and password-hash mocks live in test/setup.ts (Vitest setupFiles)

const modules = import.meta.glob("../**/*.ts");

export function setup() {
  const t = convexTest(schema, modules);
  registerCore(t);
  registerPassword(t);
  registerUsername(t);
  return t;
}

/* Signs up a user and returns a client acting as them, plus their own household */
export async function signUp(t: ReturnType<typeof setup>, username: string) {
  const r = await t.mutation(api.auth.signUpWithUsernamePassword, {
    username,
    password: "correct horse battery staple",
  });
  if (r.status !== "complete") throw new Error(`sign-up failed: ${JSON.stringify(r)}`);
  const as = t.withIdentity(sessionIdentity(r.tokens));
  const current = await as.query(api.households.currentHousehold, {});
  if (!current) throw new Error("no household");
  return { as, householdId: current.household._id };
}
