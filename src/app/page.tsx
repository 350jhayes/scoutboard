import { redirect } from "next/navigation";
import { HOME_PATH } from "@/lib/auth/access";

export default function Home(): never {
  redirect(HOME_PATH);
}
