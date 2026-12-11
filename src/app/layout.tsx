import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Suspense } from "react";
import { ModeToggle } from "@/components/ModeToggle";
import { ThemeProvider } from "@/components/theme-provider";
import { ConvexAuthNextjsServerProvider } from "@/lib/auth-provider";
import { AppSidebar } from "@/components/app-sidebar";
import { SidebarInset, SidebarProvider,SidebarTrigger } from "@/components/ui/sidebar";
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
      <div className="mr-auto md:hidden">
        <SidebarTrigger />
      </div>
      <p className="absolute left-1/2 -translate-x-1/2 font-medium">Pantry Thingy</p>
      <ModeToggle />
    </div>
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
              <SidebarProvider>
                <AppSidebar />
                <SidebarInset>
                  <AppHeader />
                  <div className="flex flex-1 items-center justify-center p-4">{children}</div>
                </SidebarInset>
              </SidebarProvider>
            </ConvexAuthNextjsServerProvider>
          </Suspense>
        </ThemeProvider>
      </body>
    </html>
  );
}
