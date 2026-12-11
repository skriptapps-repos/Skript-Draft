export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" });
}

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });
}

export function first(v: string | string[] | undefined): string {
  return Array.isArray(v) ? (v[0] ?? "") : (v ?? "");
}

export const ROLE_LABEL = { user: "Membre", beta: "Bêta-Testeur", moderator: "Modérateur", admin: "Admin" } as const;
export const SEVERITY_LABEL = { low: "Faible", normal: "Normale", critical: "Critique" } as const;
export const BUG_STATUS_LABEL = { open: "Ouvert", in_progress: "En cours", resolved: "Résolu", closed: "Fermé" } as const;
export const FEATURE_STATUS_LABEL = {
  under_review: "À l’étude",
  planned: "Planifié",
  in_progress: "En cours",
  completed: "Terminé",
  declined: "Refusé",
} as const;
export const RELEASE_TYPE_LABEL = { major: "Majeure", minor: "Mineure", patch: "Correctif", hotfix: "Hotfix", beta: "Bêta" } as const;

// ---------- Dates (fuseau Europe/Paris) ----------
function parisParts(d: Date): Record<string, string> {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const o: Record<string, string> = {};
  for (const p of f.formatToParts(d)) o[p.type] = p.value;
  return o;
}

/** ISO -> valeur d'un <input type="datetime-local"> (heure de Paris) */
export function toInputDateTime(iso: string): string {
  const o = parisParts(new Date(iso));
  return `${o.year}-${o.month}-${o.day}T${o.hour}:${o.minute}`;
}

/** Valeur d'un <input type="datetime-local"> (heure de Paris) -> ISO UTC */
export function parisLocalToISO(value: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!m) return null;
  const asUtc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  const o = parisParts(new Date(asUtc));
  const offset = Date.UTC(+o.year, +o.month - 1, +o.day, +o.hour, +o.minute) - asUtc;
  return new Date(asUtc - offset).toISOString();
}

/** Date à partir de laquelle on peut re-postuler (7 jours après un refus), ou null si c'est déjà possible */
export function betaRetryDate(rejectedAt: string | null | undefined): Date | null {
  if (!rejectedAt) return null;
  const end = new Date(Date.parse(rejectedAt) + 7 * 24 * 3600 * 1000);
  return end.getTime() > Date.now() ? end : null;
}

export function fmtDateTimeSec(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Europe/Paris" });
}

export const REPORT_REASONS = [
  { value: "spam", label: "Spam ou publicité" },
  { value: "harassment", label: "Harcèlement, insultes" },
  { value: "inappropriate", label: "Contenu inapproprié" },
  { value: "impersonation", label: "Usurpation d’identité" },
  { value: "dangerous", label: "Contenu dangereux ou illégal" },
  { value: "other", label: "Autre (description obligatoire)" },
] as const;

export const REPORT_TARGET_LABEL = {
  profile: "Profil",
  username: "Pseudo",
  bio: "Bio",
  idea: "Idée",
  help_post: "Sujet du forum",
  help_comment: "Commentaire du forum",
} as const;

export const BAN_REASONS = [
  { value: "spam", label: "Spam ou publicité" },
  { value: "harassment", label: "Harcèlement, insultes" },
  { value: "inappropriate", label: "Contenu inapproprié" },
  { value: "impersonation", label: "Usurpation d’identité" },
  { value: "dangerous", label: "Contenu dangereux ou illégal" },
  { value: "cheating", label: "Abus ou triche" },
  { value: "multi_account", label: "Comptes multiples" },
  { value: "other", label: "Autre (description obligatoire)" },
] as const;

export const BAN_UNITS = [
  { value: "hours", label: "Heures" },
  { value: "days", label: "Jours" },
  { value: "weeks", label: "Semaines" },
  { value: "months", label: "Mois" },
  { value: "years", label: "Années" },
] as const;

export const ANNOUNCE_LEVELS = [
  { value: "low", label: "Faible (vert)" },
  { value: "medium", label: "Modéré (jaune)" },
  { value: "high", label: "Grave (rouge)" },
] as const;
