import { rest, supabaseFetch, type PublicProfile } from "@/lib/supabase";

/** id -> pseudo (fonction SQL usernames : pas d'e-mail, indépendante des droits sur la table) */
export async function fetchUsernames(ids: (string | null | undefined)[]): Promise<Record<string, string>> {
  const uniq = Array.from(new Set(ids.filter((x): x is string => !!x)));
  if (uniq.length === 0) return {};
  const r = await supabaseFetch<{ id: string; username: string | null }[]>("/rest/v1/rpc/usernames", { method: "POST", body: { ids: uniq }, anon: true });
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
  const r = await supabaseFetch<PublicProfile[]>("/rest/v1/rpc/public_profile", { method: "POST", body: { name: username }, anon: true });
  return r.data?.[0] ?? null;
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
