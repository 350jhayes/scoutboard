import type { Metadata } from "next";
import { PageHeader } from "@/app/(app)/PageHeader";
import { UsersTableClient, type UserRow } from "@/app/(app)/admin/users/UsersTableClient";
import { PERMISSIONS } from "@/lib/auth/roles";
import { requirePermission } from "@/lib/auth/session";
import { connectDB } from "@/lib/db/connect";
import { User } from "@/models/User";

export const metadata: Metadata = { title: "Users" };

export default async function AdminUsersPage() {
  await requirePermission(PERMISSIONS.USERS_MANAGE);
  await connectDB();
  const users = await User.find().sort({ role: 1, name: 1 }).lean();

  const rows: UserRow[] = users.map((u) => ({
    id: String(u._id),
    name: u.name,
    email: u.email,
    role: u.role,
    active: u.active,
    isDemo: u.isDemo,
    lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
  }));

  return (
    <>
      <PageHeader title="Users" description={`${rows.length} accounts in this organization`} />
      <UsersTableClient rows={rows} />
    </>
  );
}
