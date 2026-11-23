import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { WatchAreaEditor } from "@/components/watch-areas/area-editor";
import { parseAreaGeometry } from "@/lib/geo/geometry";
import { canManageOrganisation } from "@/lib/auth/roles";
import { requireWorkspace } from "@/lib/auth/session";
import { loadWatchArea } from "@/lib/watch-areas/load";

export const metadata: Metadata = {
  title: "Edit watch area",
  robots: { index: false, follow: false },
};

export default async function EditWatchAreaPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { profile, organisation } = await requireWorkspace(`/app/watch-areas/${id}/edit`);
  if (!canManageOrganisation(profile.role)) redirect(`/app/watch-areas/${id}`);

  const area = await loadWatchArea(organisation.id, id);
  if (!area) notFound();

  return (
    <div className="workspace-main">
      <div className="container">
        <p className="eyebrow alert-breadcrumb">
          <Link href="/app/watch-areas">← Watch areas</Link>
          <span aria-hidden="true">/</span>
          <Link href={`/app/watch-areas/${area.id}`}>{area.name}</Link>
        </p>

        <div className="workspace-head">
          <div>
            <span className="eyebrow">Workspace / Watch areas / Edit</span>
            <h1 className="display">Edit area</h1>
          </div>
        </div>

        <WatchAreaEditor
          initial={{
            id: area.id,
            name: area.name,
            kind: area.kind,
            bufferM: area.bufferM,
            scanFrequencyDays: area.scanFrequencyDays,
            active: area.active,
            geometry: parseAreaGeometry(area.geometry),
          }}
        />
      </div>
    </div>
  );
}
