import { convexAuthNextjsProxy, nextjsProxyRedirect } from "@/lib/auth";

const isLoginPage = (pathname: string) => pathname === "/login";

export const proxy = convexAuthNextjsProxy(async (request, { isAuthenticated }) => {
  const { pathname } = request.nextUrl;
  if (isLoginPage(pathname)) {
    if (await isAuthenticated()) return nextjsProxyRedirect(request, "/");
    return;
  }
  if (!(await isAuthenticated())) return nextjsProxyRedirect(request, "/login");
});

export const config = {
  // Everything except auth routes, Next internals and static files
  matcher: ["/((?!auth/|_next/|.*\\..*).*)"],
};
