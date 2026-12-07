"use client";

import {
  useSignInWithUsernamePassword,
  useSignUpWithUsernamePassword,
} from "@convex-dev/auth/methods/username-password/react";
import { CircleAlertIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@convex/_generated/api";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";

export default function LoginPage() {
  const [mode, setMode] = useState<"signIn" | "signUp">("signIn");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { signIn, pending: signingIn } = useSignInWithUsernamePassword(api.auth);
  const { signUp, pending: signingUp } = useSignUpWithUsernamePassword(api.auth);
  const router = useRouter();
  const pending = signingIn || signingUp;
  const isSignIn = mode === "signIn";

  return (
    <main className="flex flex-1 items-center justify-center p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>{isSignIn ? "Sign in" : "Create account"}</CardTitle>
          <CardDescription>
            {isSignIn
              ? "Enter your username and password."
              : "Pick a username and password to get started."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            id="login-form"
            onSubmit={async (e) => {
              e.preventDefault();
              setError(null);
              const run = isSignIn ? signIn : signUp;
              const result = await run({ username, password });
              if (result.status === "complete") {
                router.push("/");
              } else {
                setError(result.userError.error);
              }
            }}
          >
            <FieldGroup>
              <Field data-disabled={pending || undefined}>
                <FieldLabel htmlFor="username">Username</FieldLabel>
                <Input
                  id="username"
                  name="username"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  aria-invalid={!!error || undefined}
                  required
                  disabled={pending}
                />
              </Field>
              <Field data-disabled={pending || undefined}>
                <FieldLabel htmlFor="password">Password</FieldLabel>
                <Input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete={isSignIn ? "current-password" : "new-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-invalid={!!error || undefined}
                  required
                  disabled={pending}
                />
              </Field>
              {error && (
                <Alert variant="destructive">
                  <CircleAlertIcon />
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              )}
            </FieldGroup>
          </form>
        </CardContent>
        <CardFooter className="flex-col gap-2">
          <Button type="submit" form="login-form" className="w-full" disabled={pending}>
            {pending && <Spinner data-icon="inline-start" />}
            {isSignIn ? "Sign in" : "Sign up"}
          </Button>
          <Button
            type="button"
            variant="link"
            onClick={() => {
              setError(null);
              setMode(isSignIn ? "signUp" : "signIn");
            }}
          >
            {isSignIn ? "No account? Sign up" : "Have an account? Sign in"}
          </Button>
        </CardFooter>
      </Card>
    </main>
  );
}
