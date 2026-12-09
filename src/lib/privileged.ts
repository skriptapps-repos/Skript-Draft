import { SUPABASE_URL } from "@/lib/supabase";

/** ADMIN_EMAIL peut contenir plusieurs adresses séparées par des virgules : a@x.fr,b@y.fr */
export function envAdminEmails(): string[] {
  return (process.env.ADMIN_EMAIL ?? "").split(/[,;\s]+/).map((e) => e.trim()).filter((e) => e.includes("@"));
}

/** Adresses des admins et modérateurs. Avec SUPABASE_SERVICE_ROLE_KEY (facultatif) : tous les membres du staff ; sinon : ADMIN_EMAIL seulement. */
export async function getStaffEmails(): Promise<string[]> {
  const list = new Set<string>();
  for (const a of envAdminEmails()) list.add(a);
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (key && SUPABASE_URL) {
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/profiles?select=email&role=in.(admin,moderator)`, {
        headers: { apikey: key, Authorization: `Bearer ${key}` },
        cache: "no-store",
      });
      if (res.ok) for (const p of (await res.json()) as { email: string | null }[]) if (p.email) list.add(p.email);
    } catch {
      /* on garde ADMIN_EMAIL */
    }
  }
  return Array.from(list);
}

/** Adresses des administrateurs uniquement (contestations de bannissement). Sans clé de service : ADMIN_EMAIL. */
export async function getAdminEmails(): Promise<string[]> {
  const list = new Set<string>();
  for (const a of envAdminEmails()) list.add(a);
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (key && SUPABASE_URL) {
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/profiles?select=email&role=eq.admin`, {
        headers: { apikey: key, Authorization: `Bearer ${key}` },
        cache: "no-store",
      });
      if (res.ok) for (const p of (await res.json()) as { email: string | null }[]) if (p.email) list.add(p.email);
    } catch {
      /* on garde ADMIN_EMAIL */
    }
  }
  return Array.from(list);
}
