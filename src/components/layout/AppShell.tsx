"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CommandPalette,
  useCommandPaletteShortcut,
  type PaletteCommand,
} from "@/components/ui/CommandPalette";
import { LeftRail } from "@/components/layout/LeftRail";
import { TopBar } from "@/components/layout/TopBar";
import { navItemsFor } from "@/components/layout/nav";
import { useBoardSearch } from "@/components/layout/useBoardSearch";
import { usePlayerSearch } from "@/components/layout/usePlayerSearch";
import { useReportSearch } from "@/components/layout/useReportSearch";
import { signOutAction } from "@/lib/auth/actions";
import { PERMISSIONS, can } from "@/lib/auth/roles";
import type { SessionUser } from "@/lib/auth/users";
import { RAIL_COOKIE, setPreferenceCookie } from "@/lib/cookies";
import { SPORT_COOKIE, SPORT_LABELS, SPORT_VALUES, type Sport } from "@/lib/sport";

export function AppShell({
  user,
  sport,
  initialCollapsed,
  children,
}: {
  user: SessionUser;
  sport: Sport;
  initialCollapsed: boolean;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const shellRef = useRef<HTMLDivElement>(null);
  // Marks the shell interactive (keyboard shortcuts bound). E2E tests wait for this.
  useEffect(() => shellRef.current?.setAttribute("data-hydrated", ""), []);
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState("");
  const playerResults = usePlayerSearch(paletteQuery, paletteOpen);
  const reportResults = useReportSearch(paletteQuery, paletteOpen);
  const boardResults = useBoardSearch(
    paletteQuery,
    paletteOpen && can(user.role, PERMISSIONS.BOARDS_READ),
  );
  const navItems = useMemo(() => navItemsFor(user.role), [user.role]);

  const togglePalette = useCallback(() => setPaletteOpen((o) => !o), []);
  const closePalette = useCallback(() => {
    setPaletteOpen(false);
    setPaletteQuery("");
  }, []);
  useCommandPaletteShortcut(togglePalette);

  const changeSport = useCallback(
    (next: Sport) => {
      setPreferenceCookie(SPORT_COOKIE, next);
      router.refresh();
    },
    [router],
  );

  function toggleRail() {
    setCollapsed((c) => {
      setPreferenceCookie(RAIL_COOKIE, c ? "expanded" : "collapsed");
      return !c;
    });
  }

  const commands: PaletteCommand[] = [
    ...navItems.map((item) => ({
      id: `nav:${item.href}`,
      label: item.label,
      group: "Go to",
      run: () => router.push(item.href),
    })),
    ...SPORT_VALUES.filter((s) => s !== sport).map((s) => ({
      id: `sport:${s}`,
      label: `Switch to ${SPORT_LABELS[s]}`,
      group: "Actions",
      keywords: ["sport", "toggle"],
      run: () => changeSport(s),
    })),
    {
      id: "action:sign-out",
      label: "Sign out",
      group: "Actions",
      keywords: ["logout", "log out"],
      run: () => void signOutAction(),
    },
  ];

  return (
    <div ref={shellRef} className="flex h-dvh overflow-hidden">
      <a
        href="#main"
        className="sr-only z-50 rounded bg-accent px-3 py-2 text-accent-fg focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to content
      </a>
      <LeftRail items={navItems} collapsed={collapsed} onToggle={toggleRail} />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          user={user}
          sport={sport}
          onSportChange={changeSport}
          onOpenPalette={() => setPaletteOpen(true)}
        />
        <main
          id="main"
          tabIndex={-1}
          className="min-h-0 flex-1 overflow-y-auto p-4 outline-none lg:p-6"
        >
          {children}
        </main>
      </div>
      <CommandPalette
        open={paletteOpen}
        onClose={closePalette}
        commands={commands}
        query={paletteQuery}
        onQueryChange={setPaletteQuery}
        results={[playerResults, reportResults, boardResults]}
      />
    </div>
  );
}
