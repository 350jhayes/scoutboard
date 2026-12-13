import { cookies } from "next/headers";
import { AppShell } from "@/components/layout/AppShell";
import { Providers } from "@/app/(app)/providers";
import { requireUser } from "@/lib/auth/session";
import { RAIL_COOKIE } from "@/lib/cookies";
import { SPORT_COOKIE, parseSport } from "@/lib/sport";

/** Every page in (app) requires a signed-in, active user (second gate after the proxy). */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const [user, cookieStore] = await Promise.all([requireUser(), cookies()]);

  return (
    <Providers>
      <AppShell
        user={user}
        sport={parseSport(cookieStore.get(SPORT_COOKIE)?.value)}
        initialCollapsed={cookieStore.get(RAIL_COOKIE)?.value === "collapsed"}
      >
        {children}
      </AppShell>
    </Providers>
  );
}
