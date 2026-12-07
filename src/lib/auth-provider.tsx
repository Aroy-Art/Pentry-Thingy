import { getFunctionName } from "convex/server";
// Not a package export; aliased in next.config.ts and tsconfig.json
import { ConvexAuthNextjsProvider } from "@convex-dev/auth-nextjs-client";
import { api } from "@convex/_generated/api";
import { convexAuthNextjsAccessToken } from "@/lib/auth";

// Replaces the library's ConvexAuthNextjsServerProvider, whose lazy
// `await import("./client.js")` breaks Next's instant validation
// ("module factory is not available"). Static import fixes it.
export async function ConvexAuthNextjsServerProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const initialToken = await convexAuthNextjsAccessToken();
  return (
    <ConvexAuthNextjsProvider
      convexUrl={process.env.NEXT_PUBLIC_CONVEX_URL!}
      initialToken={initialToken}
      isAuthenticatedFunctionName={getFunctionName(api.auth.isAuthenticated)}
    >
      {children}
    </ConvexAuthNextjsProvider>
  );
}
