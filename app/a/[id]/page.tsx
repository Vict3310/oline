import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Alert",
  robots: { index: false, follow: false },
};

/** Short link used in SMS/WhatsApp messages; resolves to the signed-in alert page. */
export default async function ShortAlertLink({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireUser(`/a/${id}`);
  redirect(`/app/alerts/${id}`);
}
