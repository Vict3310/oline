import type { Metadata } from "next";
import { AlertsMap } from "@/components/map/alerts-map";
import { requireWorkspace } from "@/lib/auth/session";
import { loadMapDataset } from "@/lib/map/load-map-data";

export const metadata: Metadata = {
  title: "Live map",
  robots: { index: false, follow: false },
};

export default async function MapPage() {
  const { organisation } = await requireWorkspace("/app/map");
  const dataset = await loadMapDataset(organisation.id);

  return <AlertsMap dataset={dataset} orgId={organisation.id} />;
}
