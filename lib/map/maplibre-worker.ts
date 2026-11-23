import { setWorkerUrl } from "maplibre-gl";

// MapLibre GL JS v6 ships its worker separately; a bundler cannot find it on its
// own. Next 15 emits it as a hashed asset from this URL form. Import this module
// for its side effect from any client component that renders a map.
setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString());
