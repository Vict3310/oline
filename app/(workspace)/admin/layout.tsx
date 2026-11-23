import { AdminNav } from "@/components/admin/admin-nav";
import { requireStaff } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireStaff("/admin");

  return (
    <>
      <div className="container admin-nav-wrap">
        <AdminNav />
      </div>
      {children}
    </>
  );
}
