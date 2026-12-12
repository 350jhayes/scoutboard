"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/Button";
import { FormField, Input } from "@/components/ui/Input";
import { ROLE_LABELS, type Role } from "@/lib/auth/roles";

const schema = z.object({
  email: z.email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});
type FormValues = z.infer<typeof schema>;

type Pending = { kind: "form" } | { kind: "demo"; role: Role } | null;

function messageFor(code: string | undefined): string {
  return code === "rate_limited"
    ? "Too many sign-in attempts. Wait a few minutes and try again."
    : "Email or password is incorrect.";
}

export function SignInClient({
  callbackUrl,
  demoRoles,
}: {
  callbackUrl: string;
  demoRoles: Role[];
}) {
  const router = useRouter();
  const [pending, setPending] = useState<Pending>(null);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  async function attempt(which: Exclude<Pending, null>, run: () => ReturnType<typeof signIn>) {
    setPending(which);
    setError(null);
    try {
      const result = await run();
      if (result?.error) {
        setError(messageFor(result.code));
        return;
      }
      router.replace(callbackUrl as Route);
      router.refresh();
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
    } finally {
      // Always reset loading state, even on error or navigation.
      setPending(null);
    }
  }

  const onSubmit = handleSubmit((values) =>
    attempt({ kind: "form" }, () => signIn("credentials", { ...values, redirect: false })),
  );

  const busy = pending !== null;

  return (
    <div className="mt-8 space-y-6">
      {demoRoles.length > 0 && (
        <section
          aria-labelledby="demo-heading"
          className="rounded-lg border border-line bg-surface p-4"
        >
          <h2 id="demo-heading" className="text-sm text-fg">
            Explore the demo
          </h2>
          <p className="mt-1 text-xs text-fg-muted">
            One click, no sign-up. Each role sees different tools.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {demoRoles.map((role) => (
              <Button
                key={role}
                variant={role === demoRoles[0] ? "primary" : "secondary"}
                loading={pending?.kind === "demo" && pending.role === role}
                disabled={busy}
                onClick={() =>
                  attempt({ kind: "demo", role }, () => signIn("demo", { role, redirect: false }))
                }
              >
                {ROLE_LABELS[role]}
              </Button>
            ))}
          </div>
        </section>
      )}

      <form
        onSubmit={onSubmit}
        noValidate
        className="space-y-4"
        aria-describedby={error ? "signin-error" : undefined}
      >
        <FormField label="Email" error={errors.email?.message}>
          {(field) => <Input {...field} type="email" autoComplete="email" {...register("email")} />}
        </FormField>
        <FormField label="Password" error={errors.password?.message}>
          {(field) => (
            <Input
              {...field}
              type="password"
              autoComplete="current-password"
              {...register("password")}
            />
          )}
        </FormField>
        {error && (
          <p
            id="signin-error"
            role="alert"
            className="rounded-md border border-danger/40 px-3 py-2 text-sm text-danger"
          >
            {error}
          </p>
        )}
        <Button
          type="submit"
          variant={demoRoles.length ? "secondary" : "primary"}
          className="w-full"
          loading={pending?.kind === "form"}
          disabled={busy}
        >
          Sign in
        </Button>
      </form>
    </div>
  );
}
