import type { Metadata } from "next";
import { AdminEmailView } from "@/components/admin/admin-email-view";

export const metadata: Metadata = { title: "Email Management", robots: { index: false, follow: false } };

export default function AdminEmailPage() {
  return <AdminEmailView />;
}
