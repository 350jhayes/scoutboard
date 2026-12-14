import type { Metadata } from "next";
import { SignInClient } from "@/app/(auth)/sign-in/SignInClient";
import { safeCallbackUrl } from "@/lib/auth/access";
import { DEMO_ROLES } from "@/lib/auth/roles";
import { getEnv } from "@/lib/env";

export const metadata: Metadata = { title: "Sign in" };

export default async function SignInPage({
  searchParams,
}: {
  searchParams: Promise<{ callbackUrl?: string }>;
}) {
  const { callbackUrl } = await searchParams;
  const demoRoles = getEnv().DEMO_MODE ? [...DEMO_ROLES] : [];

  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center gap-2">
          <span aria-hidden="true" className="size-3 rounded-sm bg-accent" />
          <span className="font-display text-2xl font-bold tracking-wider uppercase">
            ScoutBoard
          </span>
        </div>
        <h1 className="text-3xl leading-none">Enter the war room</h1>
        <p className="mt-2 text-sm text-fg-muted">
          Scouting and draft management for NFL and NBA front offices.
        </p>
        <SignInClient callbackUrl={safeCallbackUrl(callbackUrl)} demoRoles={demoRoles} />
        {demoRoles.length > 0 && (
          <p className="mt-6 text-center text-xs text-fg-subtle">
            Demo data is synthetic and resets nightly at 08:00 UTC.
          </p>
        )}
      </div>
    </main>
  );
}
