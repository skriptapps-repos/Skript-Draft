import { cache } from "react";
import { cookies } from "next/headers";
import type { PcConfig } from "@/lib/pc";

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------
// Nettoie l'URL : retire espaces, guillemets et tout chemin éventuel (/rest/v1, /auth/v1…) pour ne garder que https://xxxx.supabase.co
function cleanSupabaseUrl(raw: string): string {
  try {
    return new URL(raw.trim().replace(/^["']|["']$/g, "")).origin;
  } catch {
    return "";
  }
}
export const SUPABASE_URL = cleanSupabaseUrl(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
export const SUPABASE_ANON_KEY = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim().replace(/^["']|["']$/g, "");
export const ACCESS_COOKIE = "sb-access-token";
export const REFRESH_COOKIE = "sb-refresh-token";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
export type Role = "user" | "beta" | "moderator" | "admin";
export type BetaStatus = "none" | "pending" | "approved" | "rejected";
export type ReleaseType = "major" | "minor" | "patch" | "hotfix" | "beta";
export type Channel = "stable" | "beta";
export type Severity = "low" | "normal" | "critical";
export type BugStatus = "open" | "in_progress" | "resolved" | "closed";
export type FeatureStatus = "under_review" | "planned" | "in_progress" | "completed" | "declined";
export type FriendsVisibility = "public" | "friends" | "private";

export interface Profile {
  id: string;
  email: string | null;
  username: string | null;
  role: Role;
  beta_status: BetaStatus;
  beta_motivation: string | null;
  beta_rejected_at: string | null;
  windows_setup: string | null;
  windows_version: string | null;
  pc_config: PcConfig;
  bio: string | null;
  badge_title: string | null;
  show_config: boolean;
  friends_visibility: FriendsVisibility;
  notify_major: boolean;
  notify_beta: boolean;
  banned_until: string | null;
  ban_permanent: boolean;
  ban_reason: string | null;
  created_at: string;
}

export interface PublicProfile {
  id: string;
  username: string | null;
  role: Role;
  badge_title: string | null;
  bio: string | null;
  created_at: string;
  windows_version: string | null;
  pc_config: PcConfig | null;
  show_config: boolean;
  friends_visibility: FriendsVisibility;
  is_banned: boolean;
}

export interface Changelog {
  id: string;
  version: string;
  title: string;
  release_type: ReleaseType;
  channel: Channel;
  content: string | null;
  download_url: string | null;
  portable_url: string | null;
  is_published: boolean;
  published_at: string;
}

export interface NewsItem {
  id: string;
  title: string;
  slug: string;
  summary: string | null;
  content: string | null;
  author_id: string | null;
  is_published: boolean;
  published_at: string;
}

export interface BugReport {
  id: string;
  user_id: string | null;
  title: string;
  description: string;
  app_version: string | null;
  windows_version: string | null;
  pc_config: PcConfig | null;
  contact: string | null;
  severity: Severity;
  status: BugStatus;
  channel: Channel;
  admin_note: string | null;
  screenshot_path: string | null;
  created_at: string;
}

export interface FeatureRequest {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  status: FeatureStatus;
  votes_count: number;
  votes_up: number;
  votes_down: number;
  pinned_at: string | null;
  created_at: string;
}

export interface HelpPost {
  id: string;
  user_id: string;
  title: string;
  description: string;
  status: "open" | "resolved";
  created_at: string;
}

export interface HelpComment {
  id: string;
  post_id: string;
  user_id: string;
  body: string;
  is_solution: boolean;
  created_at: string;
}

export type ReportTarget = "profile" | "username" | "bio" | "idea" | "help_post" | "help_comment";

export interface Report {
  id: string;
  reporter_id: string | null;
  target_type: ReportTarget;
  target_id: string;
  target_user_id: string | null;
  reason: string;
  details: string | null;
  snapshot: string | null;
  status: "open" | "dismissed" | "actioned";
  handled_by: string | null;
  created_at: string;
}

export interface Ban {
  id: string;
  user_id: string;
  banned_by: string | null;
  reason: string;
  description: string | null;
  screenshots: string[];
  permanent: boolean;
  banned_until: string | null;
  created_at: string;
  lifted_at: string | null;
  lifted_by: string | null;
}

export interface BanAppeal {
  id: string;
  user_id: string;
  ban_id: string | null;
  message: string;
  status: "open" | "accepted" | "rejected";
  created_at: string;
  handled_by: string | null;
  handled_at: string | null;
}

export interface Announcement {
  id: string;
  title: string;
  message: string;
  level: "low" | "medium" | "high";
  starts_at: string;
  ends_at: string;
  created_by: string | null;
  created_at: string;
}

export interface SiteSetting {
  key: string;
  enabled: boolean;
  updated_by: string | null;
  updated_at: string;
}

export interface Friendship {
  id: string;
  requester: string;
  addressee: string;
  status: "pending" | "accepted";
  created_at: string;
}

export interface AuthSession {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  user?: { id: string };
}

export interface SbResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error: string | null;
  headers: Headers;
}

interface SbOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  /** Jeton explicite. Par défaut : celui du cookie de l'utilisateur connecté. */
  token?: string | null;
  /** Force la clé anonyme (visiteur) */
  anon?: boolean;
  prefer?: string;
  headers?: Record<string, string>;
  /** Met la réponse en cache (secondes). Sans cela : no-store. */
  revalidate?: number;
  tags?: string[];
}

// ---------------------------------------------------------------------------
// JWT / cookies
// ---------------------------------------------------------------------------
function jwtExp(token: string): number {
  try {
    const payload = token.split(".")[1];
    const json = Buffer.from(payload, "base64url").toString("utf8");
    return Number((JSON.parse(json) as { exp?: number }).exp) || 0;
  } catch {
    return 0;
  }
}

export function isTokenFresh(token: string): boolean {
  return jwtExp(token) * 1000 > Date.now() + 30_000;
}

/** Écrit les cookies de session (Server Action / Route Handler uniquement : lève une erreur dans un Server Component). */
export async function setSessionCookies(s: AuthSession): Promise<void> {
  const jar = await cookies();
  const base = { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/" };
  jar.set(ACCESS_COOKIE, s.access_token, { ...base, maxAge: Math.max(60, s.expires_in || 3600) });
  jar.set(REFRESH_COOKIE, s.refresh_token, { ...base, maxAge: 60 * 60 * 24 * 30 });
}

export async function clearSessionCookies(): Promise<void> {
  const jar = await cookies();
  jar.delete(ACCESS_COOKIE);
  jar.delete(REFRESH_COOKIE);
}

/** Échange un refresh token contre une nouvelle session (/auth/v1/token?grant_type=refresh_token). */
export async function refreshSession(refreshToken: string): Promise<AuthSession | null> {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return null;
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: { apikey: SUPABASE_ANON_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const j = (await res.json()) as Partial<AuthSession>;
    if (!j.access_token || !j.refresh_token) return null;
    return { access_token: j.access_token, refresh_token: j.refresh_token, expires_in: j.expires_in ?? 3600 };
  } catch {
    return null;
  }
}

/**
 * Jeton d'accès valide pour la requête en cours, rafraîchi si nécessaire.
 * Le middleware (src/middleware.ts) persiste normalement le rafraîchissement ;
 * ici on tente quand même d'écrire les cookies (réussit dans une Server Action).
 */
export const getSession = cache(async (): Promise<{ accessToken: string } | null> => {
  const jar = await cookies();
  const access = jar.get(ACCESS_COOKIE)?.value;
  const refresh = jar.get(REFRESH_COOKIE)?.value;
  if (access && isTokenFresh(access)) return { accessToken: access };
  if (!refresh) return null;
  const fresh = await refreshSession(refresh);
  if (!fresh) return null;
  try {
    await setSessionCookies(fresh);
  } catch {
    /* Server Component : le middleware s'en charge */
  }
  return { accessToken: fresh.access_token };
});

// ---------------------------------------------------------------------------
// supabaseFetch : PostgREST (/rest/v1/...) et GoTrue (/auth/v1/...)
// ---------------------------------------------------------------------------
function extractError(data: unknown, status: number): string {
  if (data && typeof data === "object") {
    const d = data as Record<string, unknown>;
    const msg = d.message ?? d.msg ?? d.error_description ?? d.error;
    if (typeof msg === "string" && msg) return msg;
  }
  return `Erreur ${status}`;
}

export async function supabaseFetch<T = unknown>(path: string, opts: SbOptions = {}): Promise<SbResult<T>> {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return { ok: false, status: 500, data: null, error: "Supabase n’est pas configuré (variables d’environnement manquantes).", headers: new Headers() };
  }

  let token = opts.token;
  if (token === undefined && !opts.anon) token = (await getSession())?.accessToken ?? null;

  const headers: Record<string, string> = {
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${token || SUPABASE_ANON_KEY}`,
    "Content-Type": "application/json",
    Prefer: opts.prefer ?? "return=representation",
    ...opts.headers,
  };

  const init: RequestInit = {
    method: opts.method ?? "GET",
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  };
  if (opts.revalidate !== undefined) init.next = { revalidate: opts.revalidate, tags: opts.tags };
  else init.cache = "no-store";

  let res: Response;
  try {
    res = await fetch(`${SUPABASE_URL}${path}`, init);
  } catch {
    return { ok: false, status: 0, data: null, error: "Impossible de joindre Supabase.", headers: new Headers() };
  }

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  if (!res.ok) return { ok: false, status: res.status, data: null, error: extractError(data, res.status), headers: res.headers };
  return { ok: true, status: res.status, data: data as T, error: null, headers: res.headers };
}

/** Raccourci PostgREST : rest("/profiles?select=*") */
export function rest<T = unknown>(path: string, opts: SbOptions = {}): Promise<SbResult<T>> {
  return supabaseFetch<T>(`/rest/v1${path}`, opts);
}

/** Nombre de lignes d'une requête PostgREST (en-tête Content-Range). path : "/profiles?role=eq.beta" */
export async function supabaseCount(path: string): Promise<number> {
  const sep = path.includes("?") ? "&" : "?";
  const r = await rest(`${path}${sep}select=id&limit=1`, { prefer: "count=exact" });
  const total = Number((r.headers.get("content-range") ?? "").split("/")[1]);
  return Number.isFinite(total) ? total : 0;
}

// ---------------------------------------------------------------------------
// Helpers serveur
// ---------------------------------------------------------------------------
export const getCurrentUser = cache(async (): Promise<{ id: string; email: string } | null> => {
  const session = await getSession();
  if (!session) return null;
  // L'identité est lue dans le jeton (aucun appel réseau). Un jeton falsifié est de toute façon refusé par la base
  // dès la première lecture (profil), et les écritures sont protégées par les règles RLS.
  try {
    const payload = JSON.parse(Buffer.from(session.accessToken.split(".")[1], "base64url").toString("utf8")) as { sub?: string; email?: string };
    return payload.sub ? { id: payload.sub, email: payload.email ?? "" } : null;
  } catch {
    return null;
  }
});

export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const user = await getCurrentUser();
  if (!user) return null;

  const read = async (): Promise<Profile | null> => {
    const r = await rest<Profile[]>(`/profiles?id=eq.${user.id}&select=*`);
    return r.ok && r.data && r.data.length > 0 ? r.data[0] : null;
  };

  const existing = await read();
  if (existing) return existing;

  // Profil absent (compte créé avant le trigger SQL, ou trigger en échec) : on le crée à la volée
  const created = await rest<Profile[]>("/profiles", {
    method: "POST",
    body: { id: user.id, email: user.email, username: (user.email ?? "membre").split("@")[0].slice(0, 24) },
    prefer: "resolution=ignore-duplicates,return=representation",
  });
  if (created.ok && created.data && created.data.length > 0) return created.data[0];
  return read();
});

export async function isCurrentUserAdmin(): Promise<boolean> {
  return (await getCurrentProfile())?.role === "admin";
}

export async function isCurrentUserBetaOrAdmin(): Promise<boolean> {
  const role = (await getCurrentProfile())?.role;
  return role === "beta" || role === "admin";
}
