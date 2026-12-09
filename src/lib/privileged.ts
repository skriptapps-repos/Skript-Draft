import { SUPABASE_URL, supabaseFetch } from "@/lib/supabase";

/** ADMIN_EMAIL peut contenir plusieurs adresses séparées par des virgules (facultatif : adresses supplémentaires) */
export function envAdminEmails(): string[] {
  return (process.env.ADMIN_EMAIL ?? "").split(/[,;\s]+/).map((e) => e.trim()).filter((e) => e.includes("@"));
}

// Liste automatique, par ordre de préférence :
// 1) fonction SQL staff_emails(secret) : le secret est CRON_SECRET (voir migration-8.sql), aucune clé supplémentaire
// 2) clé de service facultative SUPABASE_SERVICE_ROLE_KEY
// Dans tous les cas, les adresses de ADMIN_EMAIL sont ajoutées.
async function loadStaff(onlyAdmins: boolean): Promise<string[]> {
  const list = new Set<string>(envAdminEmails());

  const secret = process.env.CRON_SECRET;
  if (secret) {
    const r = await supabaseFetch<{ email: string }[]>("/rest/v1/rpc/staff_emails", {
      method: "POST",
      body: { secret, only_admins: onlyAdmins },
      anon: true,
    });
    if (r.ok) for (const row of r.data ?? []) if (row.email) list.add(row.email);
  }

  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (key && SUPABASE_URL) {
    try {
      const roles = onlyAdmins ? "role=eq.admin" : "role=in.(admin,moderator)";
      const res = await fetch(`${SUPABASE_URL}/rest/v1/profiles?select=email&${roles}`, {
        headers: { apikey: key, Authorization: `Bearer ${key}` },
        cache: "no-store",
      });
      if (res.ok) for (const p of (await res.json()) as { email: string | null }[]) if (p.email) list.add(p.email);
    } catch {
      /* on garde les adresses déjà trouvées */
    }
  }
  return Array.from(list);
}

/** Admins + modérateurs (signalements, bugs) */
export function getStaffEmails(): Promise<string[]> {
  return loadStaff(false);
}

/** Administrateurs uniquement (candidatures bêta, contestations de bannissement) */
export function getAdminEmails(): Promise<string[]> {
  return loadStaff(true);
}
