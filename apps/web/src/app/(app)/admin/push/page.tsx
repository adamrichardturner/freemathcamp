import type { Metadata } from "next";
import { AdminPushView } from "@/components/admin/admin-push-view";

export const metadata: Metadata = { title: "Push Management", robots: { index: false, follow: false } };

export default function AdminPushPage() {
  return <AdminPushView />;
}
