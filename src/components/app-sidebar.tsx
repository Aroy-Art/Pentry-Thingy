"use client";

import { api } from "@convex/_generated/api";
import { useAuthActions } from "@convex-dev/auth/react";
import { useQuery } from "convex/react";
import { House, LogOut, MapPin, Package, Receipt, Shield, Tags, User2, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";

const mainLinks = [
  { title: "Home", href: "/", icon: House },
  { title: "Inventory", href: "/inventory", icon: Package },
  { title: "Receipts", href: "/receipts", icon: Receipt },
  { title: "Locations", href: "/settings/locations", icon: MapPin },
  { title: "Categories", href: "/settings/categories", icon: Tags },
];

const adminLinks = [
  { title: "Admin", href: "/admin", icon: Shield },
  { title: "Members", href: "/admin/members", icon: Users },
];

const accountLinks = [{ title: "Account", href: "/settings/account", icon: User2 }];

export function AppSidebar() {
  const { signOut } = useAuthActions();
  const router = useRouter();

  const current = useQuery(api.households.currentHousehold);
  // undefined = loading, null = signed out
  const isAdmin = current?.role === "admin";

  return (
    <Sidebar>
      <SidebarHeader>Pentry Thingy</SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Pantry</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {mainLinks.map((link) => (
                <SidebarMenuItem key={link.href}>
                  <SidebarMenuButton render={<Link href={link.href} />}>
                    <link.icon />
                    <span>{link.title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {isAdmin && (
          <SidebarGroup>
            <SidebarGroupLabel>Admin</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {adminLinks.map((link) => (
                  <SidebarMenuItem key={link.href}>
                    <SidebarMenuButton render={<Link href={link.href} />}>
                      <link.icon />
                      <span>{link.title}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          {accountLinks.map((link) => (
            <SidebarMenuItem key={link.href}>
              <SidebarMenuButton render={<Link href={link.href} />}>
                <link.icon />
                <span>{link.title}</span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}

          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={async () => {
                await signOut();
                router.push("/login");
              }}
            >
              <LogOut />
              <span>Log out</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
