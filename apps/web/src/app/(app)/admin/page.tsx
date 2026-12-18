import type { Metadata } from "next";
import { AdminView } from "@/components/admin/admin-view";

export const metadata: Metadata = { title: "User Management", robots: { index: false, follow: false } };

export default function AdminPage() {
  return <AdminView />;
}
