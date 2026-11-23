import type { Metadata } from "next";
import { loadAdminUsers } from "@/lib/admin/load";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { requireStaff } from "@/lib/auth/session";

export const metadata: Metadata = {
  title: "Users",
  robots: { index: false, follow: false },
};

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-NG", { dateStyle: "medium", timeZone: "UTC" });
}

export default async function AdminUsersPage() {
  await requireStaff("/admin/users");
  const users = await loadAdminUsers();
  const staff = users.filter((user) => user.role === "super_admin" || user.role === "oline_analyst").length;

  return (
    <div className="workspace-main">
      <div className="container">
        <div className="workspace-head">
          <div>
            <span className="eyebrow">Staff / People</span>
            <h1 className="display">Users</h1>
          </div>
          <span className="status-pill staff">
            {users.length} accounts · {staff} staff
          </span>
        </div>

        <p className="panel-sub" style={{ maxWidth: 700, marginBottom: 22 }}>
          Every profile with its organisation, role and last sign-in. Customer roles are managed by their
          own organisation admin; staff roles are assigned in the database.
        </p>

        <div className="alert-table-wrap">
          <table className="alert-table admin-table">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Email</th>
                <th scope="col">Role</th>
                <th scope="col">Organisation</th>
                <th scope="col">Joined</th>
                <th scope="col">Last sign-in</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <tr key={user.id}>
                  <td>{user.name}</td>
                  <td>{user.email ?? "—"}</td>
                  <td>{ROLE_LABELS[user.role]}</td>
                  <td>{user.organisation ?? "—"}</td>
                  <td className="nowrap">{formatDate(user.createdAt)}</td>
                  <td className="nowrap">{formatDate(user.lastSignInAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {users.length === 0 ? <p className="empty-note">No users found.</p> : null}
      </div>
    </div>
  );
}
