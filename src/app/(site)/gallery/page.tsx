import type { Metadata } from "next";
import { GalleryView, type GGallery } from "@/components/site/GalleryView";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Галерея — CREDO RESTAURANT" };

export default async function GalleryPage() {
  let galleries: GGallery[] = [];
  try {
    galleries = await query<GGallery>(
      `SELECT g.id, g.name, g.description, json_agg(json_build_object('id', i.id, 'url', m.url, 'caption', i.caption) ORDER BY i.sort_order, i.created_at) AS images
       FROM galleries g JOIN gallery_images i ON i.gallery_id = g.id AND i.status = 'published' JOIN media m ON m.id = i.media_id
       WHERE g.status = 'published' GROUP BY g.id ORDER BY g.sort_order, g.name`);
  } catch (e) { console.error("[gallery]", e instanceof Error ? e.message : e); }
  return (
    <div className="container-x pb-24 pt-28"><h1 className="h2 mb-8">Галерея</h1><GalleryView galleries={galleries} /></div>
  );
}
