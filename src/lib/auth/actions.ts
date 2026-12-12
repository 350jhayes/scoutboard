"use server";

import { signOut } from "@/lib/auth/auth";
import { SIGN_IN_PATH } from "@/lib/auth/access";

export async function signOutAction(): Promise<void> {
  await signOut({ redirectTo: SIGN_IN_PATH });
}
