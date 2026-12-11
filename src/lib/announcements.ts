import { cache } from "react";
import { rest, type Announcement } from "@/lib/supabase";

/** Annonces actuellement affichées (les administrateurs reçoivent aussi les expirées : on filtre ici) */
export const getActiveAnnouncements = cache(async (): Promise<Announcement[]> => {
  const r = await rest<Announcement[]>("/announcements?select=*&order=created_at.desc&limit=50", { anon: true, revalidate: 30, tags: ["announcements"] });
  const now = Date.now();
  const order = { high: 0, medium: 1, low: 2 } as const;
  return (r.data ?? [])
    .filter((a) => Date.parse(a.starts_at) <= now && Date.parse(a.ends_at) > now)
    .sort((a, b) => order[a.level] - order[b.level]);
});
