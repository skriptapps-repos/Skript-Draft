// Utilitaires partagés par les Server Actions (un fichier "use server" ne peut exporter que des actions)
import { redirect } from "next/navigation";
import { getCurrentProfile, rest, type Profile } from "@/lib/supabase";
import { fmtDateTime } from "@/lib/format";
import { PROTECTED_BADGES } from "@/lib/badges";

export function go(path: string, kind: "ok" | "error", message: string): never {
  const [base, hash] = path.split("#");
  const sep = base.includes("?") ? "&" : "?";
  redirect(`${base}${sep}${kind}=${encodeURIComponent(message)}${hash ? `#${hash}` : ""}`);
}

export function str(fd: FormData, key: string, max = 500): string {
  return String(fd.get(key) ?? "").trim().slice(0, max);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: string) => UUID.test(v);

export function oneOf<T extends string>(list: readonly T[], value: string): T | null {
  return (list as readonly string[]).includes(value) ? (value as T) : null;
}

export function isHttpUrl(v: string): boolean {
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

/** Chemin interne sûr pour une redirection (évite les redirections vers un autre site) */
export function safePath(v: string, fallback: string): string {
  return v.startsWith("/") && !v.startsWith("//") ? v : fallback;
}

export function slugify(v: string): string {
  return v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
}

export const USERNAME_RE = /^[A-Za-z0-9._-]{3,24}$/;
export const USERNAME_MSG = "Le pseudo doit faire 3 à 24 caractères : lettres, chiffres, point, tiret ou underscore (sans espace).";

export function isBanned(p: Pick<Profile, "ban_permanent" | "banned_until"> | null | undefined): boolean {
  if (!p) return false;
  return p.ban_permanent || (!!p.banned_until && Date.parse(p.banned_until) > Date.now());
}

export function banMessage(p: Pick<Profile, "ban_permanent" | "banned_until" | "ban_reason">): string {
  const until = p.ban_permanent ? "définitivement" : `jusqu’au ${fmtDateTime(p.banned_until)}`;
  return `Ton compte est suspendu ${until}.${p.ban_reason ? ` Motif : ${p.ban_reason}` : ""}`;
}

export async function requireProfile(): Promise<Profile> {
  const profile = await getCurrentProfile();
  if (!profile) return go("/login", "error", "Connecte-toi pour continuer.");
  if (isBanned(profile)) return go("/dashboard", "error", banMessage(profile));
  return profile;
}

export async function requireStaff(): Promise<Profile> {
  const profile = await requireProfile();
  if (profile.role !== "admin" && profile.role !== "moderator") redirect("/dashboard");
  return profile;
}

export async function requireAdmin(): Promise<Profile> {
  const profile = await requireProfile();
  if (profile.role !== "admin") redirect("/dashboard");
  return profile;
}

export function mailWarning(mail: { ok: boolean; error?: string }): string {
  if (mail.ok) return "";
  return /403|verify a domain/i.test(mail.error ?? "") ? " (e-mail non envoyé : domaine non vérifié chez Resend)" : " (e-mail non envoyé)";
}

/**
 * Un administrateur peut-il agir sur ce compte ? Retourne un message d'erreur, ou null si c'est permis.
 * - modification d'un autre administrateur : jamais (chacun gère son propre compte)
 * - rôle / bannissement / suppression : jamais sur soi-même ; comptes protégés (badges Administrateur, Fondateur, Co-fondateur) : fondateur requis
 */
export async function checkCanManage(actor: Profile, targetId: string, kind: "edit" | "role" | "ban" | "delete"): Promise<string | null> {
  if (targetId === actor.id) return kind === "edit" ? null : "Tu ne peux pas effectuer cette action sur ton propre compte.";
  const [t, grants, mine] = await Promise.all([
    rest<Profile[]>(`/profiles?id=eq.${targetId}&select=role,badge_title`),
    rest<{ badge_id: string }[]>(`/user_badges?user_id=eq.${targetId}&status=eq.granted&select=badge_id`),
    rest<{ badge_id: string }[]>(`/user_badges?user_id=eq.${actor.id}&status=eq.granted&badge_id=eq.founder&select=badge_id`),
  ]);
  const target = t.data?.[0];
  if (!target) return "Compte introuvable.";
  if (target.role === "admin") return "Le compte d’un autre administrateur ne peut pas être modifié depuis le panneau : chacun gère son propre compte.";
  if (kind === "edit") return null;
  const protectedTarget =
    PROTECTED_BADGES.includes(target.badge_title ?? "") || (grants.data ?? []).some((g) => g.badge_id === "founder" || g.badge_id === "cofounder");
  if (protectedTarget && (mine.data ?? []).length === 0) return "Ce compte est protégé (badge Administrateur, Fondateur ou Co-fondateur) : seul un fondateur peut le modifier.";
  return null;
}
