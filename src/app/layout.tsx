import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import { ModeToggle } from "@/components/ModeToggle";
import { ThemeProvider } from "@/components/theme-provider";
import { ConvexAuthNextjsServerProvider } from "@/lib/auth-provider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Pentry Thingy",
};

const AppHeader = () => {
  return (
    <div className="relative bg-muted/50 p-4 border-b border-foreground/10 flex items-center justify-end">
      <p className="absolute left-1/2 -translate-x-1/2 font-medium">Pantry Thingy</p>
      <ModeToggle />
    </div>
  );
};

const AppSidebar = () => {
  return (
    <aside className="bg-muted/50 p-8 flex flex-col gap-2 border-r border-foreground/10">
      <p>Home</p>
      <p>Receits</p>
      <p>Inventory</p>
      <p>Locations</p>
      <p>Categories</p>
      <p>Log Out</p>
    </aside>
  );
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full flex flex-col">
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <Suspense>
            <ConvexAuthNextjsServerProvider>
              <AppHeader />
              <div className="flex flex-1">
                <AppSidebar />
                {/* Provider reads auth cookies, so it renders at request time */}
                <main className="flex-1 flex items-center justify-center p-4">{children}</main>
              </div>
            </ConvexAuthNextjsServerProvider>
          </Suspense>
        </ThemeProvider>
      </body>
    </html>
  );
}
