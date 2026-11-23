import type { MetadataRoute } from "next";
import { SITE } from "@/lib/content";

const ROUTES = [
  { path: "/", priority: 1 },
  { path: "/solutions/oil", priority: 0.9 },
  { path: "/solutions/security", priority: 0.7 },
  { path: "/responsible-use", priority: 0.6 },
  { path: "/about", priority: 0.6 },
  { path: "/demo", priority: 0.9 },
  { path: "/privacy", priority: 0.3 },
  { path: "/terms", priority: 0.3 },
];

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return ROUTES.map((route) => ({
    url: new URL(route.path, SITE.url).toString(),
    lastModified,
    changeFrequency: route.path === "/" ? "monthly" : "yearly",
    priority: route.priority,
  }));
}
