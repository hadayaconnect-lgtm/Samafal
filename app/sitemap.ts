import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = "https://taxibell.vercel.app";
  return [
    { url: `${base}/confidentialite`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${base}/conditions`, changeFrequency: "yearly", priority: 0.3 },
  ];
}
