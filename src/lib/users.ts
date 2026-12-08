import { rest, supabaseFetch, type PublicProfile } from "@/lib/supabase";

/** id -> pseudo (via la vue publique, sans e-mail) */
export async function fetchUsernames(ids: (string | null | undefined)[]): Promise<Record<string, string>> {
  const uniq = Array.from(new Set(ids.filter((x): x is string => !!x)));
  if (uniq.length === 0) return {};
  const r = await rest<{ id: string; username: string | null }[]>(`/profiles_public?select=id,username&id=in.(${uniq.join(",")})`, { anon: true });
  const map: Record<string, string> = {};
  for (const p of r.data ?? []) map[p.id] = p.username ?? "Membre";
  return map;
}

/** badge -> pourcentage des comptes qui le possèdent */
export async function getRarity(): Promise<Record<string, number>> {
  const r = await supabaseFetch<{ badge_id: string; holders: number; total: number }[]>("/rest/v1/rpc/badge_rarity", { method: "POST", body: {}, anon: true, revalidate: 120, tags: ["rarity"] });
  const map: Record<string, number> = {};
  for (const x of r.data ?? []) map[x.badge_id] = x.total > 0 ? (x.holders / x.total) * 100 : 0;
  return map;
}

/** identifiants des badges débloqués par un membre */
export async function getBadgesOf(uid: string): Promise<string[]> {
  const r = await supabaseFetch<{ badge_id: string }[]>("/rest/v1/rpc/user_badges_of", { method: "POST", body: { uid }, anon: true });
  return (r.data ?? []).map((x) => x.badge_id);
}

export async function getPublicProfile(username: string): Promise<PublicProfile | null> {
  const select = "select=id,username,role,badge_title,bio,created_at,windows_version,pc_config,show_config,friends_visibility,is_banned";
  const exact = await rest<PublicProfile[]>(`/profiles_public?${select}&username=eq.${encodeURIComponent(username)}&limit=1`, { anon: true });
  if (exact.data?.[0]) return exact.data[0];
  const loose = await rest<PublicProfile[]>(`/profiles_public?${select}&username=ilike.${encodeURIComponent(username.replace(/_/g, "\\_"))}&limit=1`, { anon: true });
  return loose.data?.[0] ?? null;
}

export interface UserStats {
  bugs_reported: number;
  bugs_resolved: number;
  ideas_proposed: number;
  ideas_accepted: number;
  ideas_completed: number;
  votes_cast: number;
  hearts_given: number;
  help_posts: number;
  help_comments: number;
  help_solutions: number;
  news_posted: number;
}

export async function getUserStats(uid: string): Promise<UserStats | null> {
  const r = await supabaseFetch<UserStats>("/rest/v1/rpc/user_stats", { method: "POST", body: { uid }, anon: true });
  return r.ok ? r.data : null;
}
