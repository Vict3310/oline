import { WorkspaceBar } from "@/components/app/workspace-bar";

// Session and organisation state are read per request; never prerender these.
export const dynamic = "force-dynamic";

export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="workspace-shell">
      <WorkspaceBar />
      <main id="main">{children}</main>
    </div>
  );
}
