"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { ROLE_LABELS, type Role } from "@/lib/auth/roles";

export type UserRow = {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  isDemo: boolean;
  lastLoginAt: string | null;
};

const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" });

const columns: Column<UserRow>[] = [
  {
    key: "name",
    header: "Name",
    cell: (u) => <span className="text-fg">{u.name}</span>,
    sortValue: (u) => u.name,
  },
  {
    key: "email",
    header: "Email",
    cell: (u) => <span className="text-fg-muted">{u.email}</span>,
    sortValue: (u) => u.email,
  },
  {
    key: "role",
    header: "Role",
    cell: (u) => <Badge tone="accent">{ROLE_LABELS[u.role]}</Badge>,
    sortValue: (u) => ROLE_LABELS[u.role],
  },
  {
    key: "status",
    header: "Status",
    cell: (u) => (
      <span className="flex gap-1.5">
        <Badge tone={u.active ? "success" : "danger"}>{u.active ? "Active" : "Disabled"}</Badge>
        {u.isDemo && <Badge tone="info">Demo</Badge>}
      </span>
    ),
    sortValue: (u) => (u.active ? 0 : 1),
  },
  {
    key: "lastLogin",
    header: "Last sign-in",
    align: "right",
    cell: (u) => (
      <span className="text-fg-muted">
        {u.lastLoginAt ? dateFormat.format(new Date(u.lastLoginAt)) : "Never"}
      </span>
    ),
    sortValue: (u) => u.lastLoginAt,
  },
];

function CopyEmailButton({ email }: { email: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      size="sm"
      variant="ghost"
      onClick={async () => {
        await navigator.clipboard.writeText(email);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
    >
      {copied ? "Copied" : "Copy email"}
    </Button>
  );
}

export function UsersTableClient({ rows }: { rows: UserRow[] }) {
  return (
    <DataTable
      caption="Users"
      columns={columns}
      rows={rows}
      getRowId={(u) => u.id}
      rowActions={(u) => <CopyEmailButton email={u.email} />}
      empty={{ title: "No users", description: "Run pnpm seed to create the demo accounts." }}
      className="max-h-[calc(100dvh-10rem)]"
    />
  );
}
