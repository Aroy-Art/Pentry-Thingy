import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Role } from "../../convex/access";

// undefined = loading, null = signed out
export function useCurrentHousehold() {
  const current = useQuery(api.households.currentHousehold);
  const role: Role | undefined = current?.role;
  return {
    current,
    household: current?.household,
    role,
    isAdmin: role === "admin",
    canEdit: role === "admin" || role === "editor",
  };
}
