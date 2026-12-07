"use client";

import { api } from "@convex/_generated/api";
import { useAuthActions } from "@convex-dev/auth/react";
import { useQuery } from "convex/react";
import { ChevronRightIcon, LogOutIcon, ReceiptIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";

export default function Home() {
  const viewer = useQuery(api.users.viewer);
  const { signOut } = useAuthActions();
  const router = useRouter();
  const [signingOut, setSigningOut] = useState(false);

  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>Pentry Thingy</CardTitle>
          <CardDescription>
            {viewer === undefined ? (
              <Skeleton className="h-4 w-48" />
            ) : viewer === null ? (
              "Not signed in."
            ) : (
              <>
                Signed in as user <code className="font-mono">{viewer._id}</code>
              </>
            )}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            variant="outline"
            className="w-full justify-start"
            nativeButton={false}
            render={<Link href="/receipts" />}
          >
            <ReceiptIcon data-icon="inline-start" />
            Receipts
            <ChevronRightIcon data-icon="inline-end" className="ml-auto" />
          </Button>
        </CardContent>
        <CardFooter>
          <Button
            variant="ghost"
            disabled={signingOut}
            onClick={async () => {
              setSigningOut(true);
              await signOut();
              router.push("/login");
            }}
          >
            {signingOut ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <LogOutIcon data-icon="inline-start" />
            )}
            Sign out
          </Button>
        </CardFooter>
      </Card>
    </main>
  );
}
