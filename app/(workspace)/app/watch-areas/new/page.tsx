import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { WatchAreaEditor } from "@/components/watch-areas/area-editor";
import { canManageOrganisation } from "@/lib/auth/roles";
import { requireWorkspace } from "@/lib/auth/session";
import { DEFAULT_BUFFER_M } from "@/lib/watch-areas/constants";

export const metadata: Metadata = {
  title: "New watch area",
  robots: { index: false, follow: false },
};

export default async function NewWatchAreaPage() {
  const { profile } = await requireWorkspace("/app/watch-areas/new");
  if (!canManageOrganisation(profile.role)) redirect("/app/watch-areas");

  return (
    <div className="workspace-main">
      <div className="container">
        <p className="eyebrow alert-breadcrumb">
          <Link href="/app/watch-areas">← Watch areas</Link>
        </p>

        <div className="workspace-head">
          <div>
            <span className="eyebrow">Workspace / Watch areas / New</span>
            <h1 className="display">New watch area</h1>
          </div>
        </div>

        <WatchAreaEditor
          initial={{
            name: "",
            kind: "pipeline_corridor",
            bufferM: DEFAULT_BUFFER_M,
            scanFrequencyDays: 7,
            active: true,
            geometry: null,
          }}
        />
      </div>
    </div>
  );
}
