import type { Geometry, LineString, MultiLineString, MultiPolygon, Polygon, Position } from "geojson";
import type { AreaKind } from "@/lib/map/types";

export type AreaGeometry = Polygon | MultiPolygon | LineString | MultiLineString;

const LINE_TYPES = ["LineString", "MultiLineString"] as const;
const POLYGON_TYPES = ["Polygon", "MultiPolygon"] as const;

export function isLineKind(kind: AreaKind): boolean {
  return kind === "pipeline_corridor";
}

export function isPosition(value: unknown): value is Position {
  return (
    Array.isArray(value) &&
    value.length >= 2 &&
    typeof value[0] === "number" &&
    typeof value[1] === "number" &&
    Number.isFinite(value[0]) &&
    Number.isFinite(value[1])
  );
}

function isPositionList(value: unknown): value is Position[] {
  return Array.isArray(value) && value.length > 0 && value.every(isPosition);
}

function isRingList(value: unknown): value is Position[][] {
  return Array.isArray(value) && value.length > 0 && value.every(isPositionList);
}

/** Accepts a parsed GeoJSON geometry and returns it only if it is an area shape. */
export function parseAreaGeometry(value: unknown): AreaGeometry | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as { type?: unknown; coordinates?: unknown };

  if (typeof candidate.type !== "string") return null;

  if (candidate.type === "LineString" && isPositionList(candidate.coordinates)) {
    return { type: "LineString", coordinates: candidate.coordinates };
  }
  if (candidate.type === "MultiLineString" && Array.isArray(candidate.coordinates) && candidate.coordinates.every(isPositionList)) {
    return { type: "MultiLineString", coordinates: candidate.coordinates as Position[][] };
  }
  if (candidate.type === "Polygon" && isRingList(candidate.coordinates)) {
    return { type: "Polygon", coordinates: candidate.coordinates };
  }
  if (candidate.type === "MultiPolygon" && Array.isArray(candidate.coordinates) && candidate.coordinates.every(isRingList)) {
    return { type: "MultiPolygon", coordinates: candidate.coordinates as Position[][][] };
  }

  return null;
}

export function geometryMatchesKind(kind: AreaKind, geometry: AreaGeometry): boolean {
  if (isLineKind(kind)) return (LINE_TYPES as readonly string[]).includes(geometry.type);
  return (POLYGON_TYPES as readonly string[]).includes(geometry.type);
}

export function kindForGeometry(geometry: AreaGeometry): AreaKind {
  return (LINE_TYPES as readonly string[]).includes(geometry.type) ? "pipeline_corridor" : "zone";
}

export function geometryVertices(geometry: AreaGeometry): number {
  const count = (positions: Position[]) => positions.length;
  if (geometry.type === "LineString") return count(geometry.coordinates);
  if (geometry.type === "MultiLineString") return geometry.coordinates.reduce((sum, line) => sum + count(line), 0);
  if (geometry.type === "Polygon") return geometry.coordinates.reduce((sum, ring) => sum + count(ring), 0);
  return geometry.coordinates.reduce(
    (sum, polygon) => sum + polygon.reduce((ringSum, ring) => ringSum + count(ring), 0),
    0,
  );
}

/** Smallest vertex count that forms a valid shape of this kind. */
export function minimumVertices(kind: AreaKind): number {
  return isLineKind(kind) ? 2 : 3;
}

function toPosition(value: unknown): Position | null {
  return isPosition(value) ? [value[0]!, value[1]!] : null;
}

/** First area geometry inside a Feature, FeatureCollection, geometry or array of them. */
export function firstAreaGeometry(value: unknown): AreaGeometry | null {
  if (Array.isArray(value)) {
    for (const entry of value) {
      const found = firstAreaGeometry(entry);
      if (found) return found;
    }
    return null;
  }

  if (!value || typeof value !== "object") return null;

  const direct = parseAreaGeometry(value);
  if (direct) return direct;

  const candidate = value as { type?: unknown; geometry?: unknown; features?: unknown };

  if (candidate.type === "Feature" && candidate.geometry) {
    return parseAreaGeometry(candidate.geometry);
  }

  if (candidate.type === "FeatureCollection" && Array.isArray(candidate.features)) {
    for (const feature of candidate.features) {
      const found = firstAreaGeometry(feature);
      if (found) return found;
    }
  }

  return null;
}

function round(value: number): string {
  return String(Number(value.toFixed(6)));
}

function closeRing(ring: Position[]): Position[] {
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (!first || !last) return ring;
  if (first[0] === last[0] && first[1] === last[1]) return ring;
  return [...ring, [first[0]!, first[1]!]];
}

function lineToWkt(positions: Position[]): string {
  return positions.map((position) => `${round(position[0]!)} ${round(position[1]!)}`).join(", ");
}

function ringToWkt(ring: Position[]): string {
  return `(${lineToWkt(closeRing(ring))})`;
}

/** EWKT so PostgREST can cast the text straight into a geometry column. */
export function geometryToWkt(geometry: AreaGeometry): string {
  if (geometry.type === "LineString") {
    return `SRID=4326;LINESTRING(${lineToWkt(geometry.coordinates)})`;
  }
  if (geometry.type === "MultiLineString") {
    return `SRID=4326;MULTILINESTRING(${geometry.coordinates
      .map((line) => `(${lineToWkt(line)})`)
      .join(", ")})`;
  }
  if (geometry.type === "Polygon") {
    return `SRID=4326;POLYGON(${geometry.coordinates.map(ringToWkt).join(", ")})`;
  }
  return `SRID=4326;MULTIPOLYGON(${geometry.coordinates
    .map((polygon) => `(${polygon.map(ringToWkt).join(", ")})`)
    .join(", ")})`;
}

/** Remove altitude and make sure the shape postgres receives is closed. */
export function normaliseGeometry(geometry: AreaGeometry): AreaGeometry {
  if (geometry.type === "LineString") {
    return { type: "LineString", coordinates: geometry.coordinates.map((p) => [p[0]!, p[1]!]) };
  }
  if (geometry.type === "MultiLineString") {
    return {
      type: "MultiLineString",
      coordinates: geometry.coordinates.map((line) => line.map((p) => [p[0]!, p[1]!])),
    };
  }
  if (geometry.type === "Polygon") {
    return {
      type: "Polygon",
      coordinates: geometry.coordinates.map((ring) => closeRing(ring.map((p) => [p[0]!, p[1]!]))),
    };
  }
  return {
    type: "MultiPolygon",
    coordinates: geometry.coordinates.map((polygon) =>
      polygon.map((ring) => closeRing(ring.map((p) => [p[0]!, p[1]!]))),
    ),
  };
}

/** Vertices of the first line/ring, used to seed the drawing canvas. */
export function primaryPositions(geometry: AreaGeometry | null): Position[] {
  if (!geometry) return [];
  if (geometry.type === "LineString") return geometry.coordinates.map((p) => [p[0]!, p[1]!]);
  if (geometry.type === "MultiLineString") {
    return (geometry.coordinates[0] ?? []).map((p) => [p[0]!, p[1]!]);
  }
  if (geometry.type === "Polygon") return (geometry.coordinates[0] ?? []).map((p) => [p[0]!, p[1]!]);
  return (geometry.coordinates[0]?.[0] ?? []).map((p) => [p[0]!, p[1]!]);
}

export function geometryFromPositions(positions: Position[], line: boolean): AreaGeometry | null {
  const cleaned = positions.map(toPosition).filter((position): position is Position => position !== null);
  if (line) {
    if (cleaned.length < 2) return null;
    return { type: "LineString", coordinates: cleaned };
  }
  if (cleaned.length < 3) return null;
  return { type: "Polygon", coordinates: [closeRing(cleaned)] };
}

export function sameGeometry(a: Geometry | null, b: Geometry | null): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
