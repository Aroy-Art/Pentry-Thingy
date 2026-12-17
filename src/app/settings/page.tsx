"use client";

import { MapPin, Tags, User2, Users } from "lucide-react";
import Link from "next/link";

import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useCurrentHousehold } from "@/hooks/use-current-household";

const settingsLinks = [
  {
    title: "Locations",
    description: "Manage where you store your prodocts",
    href: "/locations",
    icon: MapPin,
  },
  {
    title: "Categories",
    description: "Organize your products in categories.",
    href: "/categories",
    icon: Tags,
  },
  {
    title: "Account",
    description: "Manage your personal account.",
    href: "/account",
    icon: User2,
  },
];

const membersLink = {
  title: "Members",
  description: "Add people to your household.",
  href: "/admin/members",
  icon: Users,
};

export default function SettingsPage() {
  const { isAdmin } = useCurrentHousehold();

  const links = isAdmin ? [...settingsLinks, membersLink] : settingsLinks;

  return (
    <div className="mx-auto max-w-5xl space-y-8 p-6">
      <div className="space-y-1">
        <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
        <p className="text-muted-foreground">Manage your household and your account.</p>
      </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {links.map((link) => (
          <Link key={link.href} href={link.href}>
            <Card className="transition-colors hover:bg-muted/50">
              <CardHeader>
                <div className="mb-2 w-fit rounded-xl bg-primary/10 p-3">
                  <link.icon className="h-5 w-5 text-primary" />
                </div>
                <CardTitle>{link.title}</CardTitle>
                <CardDescription>{link.description}</CardDescription>
              </CardHeader>
            </Card>
          </Link>
          ))}
        </div>
    </div>
  );
}
