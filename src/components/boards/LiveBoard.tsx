"use client";

import type * as Ably from "ably";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { apiGet } from "@/lib/api/client";
import { cn } from "@/lib/cn";
import {
  BOARD_EVENTS,
  boardChannel,
  boardDeletedSchema,
  boardUpdatedSchema,
  presenceDataSchema,
  type BoardDeletedEvent,
  type BoardUpdatedEvent,
} from "@/lib/realtime/events";

/**
 * Live collaboration on one board: who else has it open (presence) and "someone saved"
 * events. The connection lives here, above the board itself, so it survives the board
 * remounting after a reload. Off entirely (no network, no script) when `enabled` is false.
 */

export type LiveStatus = "off" | "connecting" | "live" | "offline";
export type LiveMember = { id: string; name: string };
export type LiveListener = {
  onUpdated?: (event: BoardUpdatedEvent) => void;
  onDeleted?: (event: BoardDeletedEvent) => void;
  /** The connection came back without its history: we may have missed saves. */
  onResync?: () => void;
};

type LiveContext = {
  status: LiveStatus;
  others: LiveMember[];
  subscribe: (listener: LiveListener) => () => void;
};

const Context = createContext<LiveContext | null>(null);

/** Null outside a provider (e.g. a board rendered without live collaboration). */
export function useLiveBoard(): LiveContext | null {
  return useContext(Context);
}

function members(list: Ably.PresenceMessage[], selfId: string): LiveMember[] {
  const byId = new Map<string, LiveMember>();
  for (const m of list) {
    const data = presenceDataSchema.safeParse(m.data);
    // One entry per person, however many tabs they have open; never ourselves.
    if (!m.clientId || m.clientId === selfId || !data.success) continue;
    byId.set(m.clientId, { id: m.clientId, name: data.data.name });
  }
  return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function LiveBoardProvider({
  boardId,
  me,
  enabled,
  children,
}: {
  boardId: string;
  me: LiveMember;
  enabled: boolean;
  children: ReactNode;
}) {
  const [status, setStatus] = useState<LiveStatus>(enabled ? "connecting" : "off");
  const [others, setOthers] = useState<LiveMember[]>([]);
  const listeners = useRef(new Set<LiveListener>());

  const subscribe = useCallback((listener: LiveListener) => {
    listeners.current.add(listener);
    return () => void listeners.current.delete(listener);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let client: Ably.Realtime | null = null;
    const emit = (pick: (l: LiveListener) => void) => listeners.current.forEach(pick);

    void (async () => {
      // Loaded on demand so pages without live boards don't pay for the library.
      const { Realtime } = await import("ably");
      if (cancelled) return;
      client = new Realtime({
        clientId: me.id,
        // Our API signs a token for the signed-in user; the key never reaches the browser.
        authCallback: (_params, callback) => {
          apiGet<Ably.TokenRequest>("/api/realtime/token")
            .then((token) => callback(null, token))
            .catch((err: unknown) => callback(String(err), null));
        },
      });
      client.connection.on((change) => {
        if (change.current === "connected") setStatus("live");
        else if (["disconnected", "suspended", "failed"].includes(change.current)) {
          setStatus("offline");
        }
      });

      const channel = client.channels.get(boardChannel(boardId));
      let attachedOnce = false;
      channel.on("attached", (change) => {
        if (attachedOnce && !change.resumed) emit((l) => l.onResync?.());
        attachedOnce = true;
      });

      await channel.subscribe(BOARD_EVENTS.UPDATED, (message) => {
        const event = boardUpdatedSchema.safeParse(message.data);
        if (event.success && event.data.boardId === boardId) {
          emit((l) => l.onUpdated?.(event.data));
        }
      });
      await channel.subscribe(BOARD_EVENTS.DELETED, (message) => {
        const event = boardDeletedSchema.safeParse(message.data);
        if (event.success && event.data.boardId === boardId) {
          emit((l) => l.onDeleted?.(event.data));
        }
      });

      const refresh = async () => {
        const list = await channel.presence.get();
        if (!cancelled) setOthers(members(list, me.id));
      };
      await channel.presence.subscribe(() => void refresh());
      await channel.presence.enter({ name: me.name });
      await refresh();
    })().catch(() => {
      if (!cancelled) setStatus("offline");
    });

    return () => {
      cancelled = true;
      client?.close();
    };
  }, [boardId, enabled, me.id, me.name]);

  const value = useMemo(() => ({ status, others, subscribe }), [status, others, subscribe]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
}

const SHOWN = 4;

/** "Live" plus the people who also have this board open. Nothing when live is off. */
export function BoardPresence() {
  const live = useLiveBoard();
  if (!live || live.status === "off") return null;
  const { status, others } = live;
  const names = others.map((m) => m.name);

  return (
    <div className="flex items-center gap-2 text-xs text-fg-muted" data-testid="board-presence">
      <span className="flex items-center gap-1.5">
        <span
          aria-hidden="true"
          className={cn(
            "size-2 rounded-full",
            status === "live" ? "bg-accent" : status === "offline" ? "bg-warning" : "bg-fg-subtle",
          )}
        />
        {status === "live" ? "Live" : status === "offline" ? "Reconnecting…" : "Connecting…"}
      </span>
      {others.length > 0 && (
        <>
          <ul className="flex -space-x-1.5" aria-label="Also viewing this board">
            {others.slice(0, SHOWN).map((m) => (
              <li
                key={m.id}
                title={m.name}
                className="flex size-6 items-center justify-center rounded-full border-2 border-canvas bg-overlay text-[10px] font-semibold text-fg"
              >
                <span aria-hidden="true">{initials(m.name)}</span>
                <span className="sr-only">{m.name}</span>
              </li>
            ))}
            {others.length > SHOWN && (
              <li className="flex size-6 items-center justify-center rounded-full border-2 border-canvas bg-raised text-[10px] text-fg-muted">
                <span aria-hidden="true">+{others.length - SHOWN}</span>
                <span className="sr-only">and {others.length - SHOWN} more</span>
              </li>
            )}
          </ul>
          <span className="hidden sm:inline" aria-hidden="true">
            {names.length === 1 ? `${names[0]} is here too` : `${names.length} others here`}
          </span>
        </>
      )}
    </div>
  );
}
