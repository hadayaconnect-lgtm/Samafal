import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: ["/", "/decouvrir", "/confidentialite", "/conditions"], disallow: ["/admin"] },
    sitemap: "https://taxibell.vercel.app/sitemap.xml",
  };
}
