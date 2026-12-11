"use server";

import { redirect } from "next/navigation";
import { revalidatePath, revalidateTag } from "next/cache";
import {
  clearSessionCookies,
  getCurrentProfile,
  getSession,
  rest,
  setSessionCookies,
  supabaseFetch,
  type AuthSession,
  type Profile,
} from "@/lib/supabase";
import { emailLayout, esc, sendBatchEmail, sendEmail, siteUrl } from "@/lib/email";
import { getBetaVersions, getPublicVersions } from "@/lib/app-data";
import { BADGES, badgeById } from "@/lib/badges";
import { getAdminEmails, getStaffEmails } from "@/lib/privileged";
import { LOCK_DEFS, getLocks } from "@/lib/locks";
import { ANNOUNCE_LEVELS, BAN_REASONS, betaRetryDate, fmtDate, fmtDateTimeSec, parisLocalToISO } from "@/lib/format";
import { pcOneLine, readPcConfig } from "@/lib/pc";
import { validatePassword } from "@/lib/password";
import { getBadgesOf } from "@/lib/users";
import {
  USERNAME_MSG,
  USERNAME_RE,
  banMessage,
  checkCanManage,
  go,
  isBanned,
  isHttpUrl,
  isUuid,
  mailWarning,
  oneOf,
  requireAdmin,
  requireProfile,
  requireStaff,
  safePath,
  slugify,
  str,
} from "@/lib/act";

function frAuthError(message: string | null): string {
  const m = (message ?? "").toLowerCase();
  if (m.includes("invalid login")) return "E-mail ou mot de passe incorrect.";
  if (m.includes("not confirmed")) return "Confirme d’abord ton adresse e-mail (lien reçu par mail).";
  if (m.includes("already registered") || m.includes("already been registered")) return "Un compte existe déjà avec cette adresse e-mail.";
  if (m.includes("password") && m.includes("characters")) return "Le mot de passe est trop court.";
  if (m.includes("rate limit") || m.includes("too many")) return "Trop de tentatives. Réessaie dans quelques minutes.";
  if (m.includes("valid email") || m.includes("invalid email")) return "Adresse e-mail invalide.";
  if (m.includes("different from the old")) return "Le nouveau mot de passe doit être différent de l’ancien.";
  if (m.includes("weak") || m.includes("pwned") || m.includes("easy to guess")) return "Ce mot de passe est trop faible. Choisis-en un plus long et moins courant.";
  if (m.includes("session") && m.includes("missing")) return "Session expirée. Reconnecte-toi.";
  if (m.includes("database error")) return "Création impossible (pseudo déjà pris ?). Réessaie avec un autre pseudo.";
  return message ? `Erreur : ${message}` : "Une erreur est survenue. Réessaie.";
}

const ROLES = ["user", "beta", "moderator", "admin"] as const;
const RELEASE_TYPES = ["major", "minor", "patch", "hotfix", "beta"] as const;
const CHANNELS = ["stable", "beta"] as const;
const SEVERITIES = ["low", "normal", "critical"] as const;
const BUG_STATUSES = ["open", "in_progress", "resolved", "closed"] as const;
const FEATURE_STATUSES = ["under_review", "planned", "in_progress", "completed", "declined"] as const;
const VISIBILITIES = ["public", "friends", "private"] as const;

async function usernameTaken(name: string): Promise<boolean> {
  const r = await supabaseFetch<boolean>("/rest/v1/rpc/username_taken", { method: "POST", body: { name }, anon: true });
  return r.ok && r.data === true;
}

// ---------------------------------------------------------------------------
// Authentification
// ---------------------------------------------------------------------------
export async function loginAction(formData: FormData): Promise<void> {
  const email = str(formData, "email", 254).toLowerCase();
  const password = String(formData.get("password") ?? "");
  const next = safePath(str(formData, "next", 200), "/dashboard");
  if (!email || !password) return go("/login", "error", "Renseigne ton e-mail et ton mot de passe.");

  const res = await supabaseFetch<AuthSession>("/auth/v1/token?grant_type=password", { method: "POST", body: { email, password }, anon: true });
  const session = res.data;
  if (!res.ok || !session?.access_token) return go("/login", "error", frAuthError(res.error));

  // Connexion bloquée par l'administration : seuls les comptes admin passent
  if ((await getLocks()).login) {
    const who = session.user?.id ? await rest<{ role: string }[]>(`/profiles?id=eq.${session.user.id}&select=role`, { token: session.access_token }) : null;
    if (who?.data?.[0]?.role !== "admin") return go("/login", "error", "La connexion est temporairement désactivée (réservée aux administrateurs).");
  }

  await setSessionCookies(session);
  redirect(next);
}

export async function signupAction(formData: FormData): Promise<void> {
  const email = str(formData, "email", 254).toLowerCase();
  const username = str(formData, "username", 24);
  const password = String(formData.get("password") ?? "");
  const back = "/login?mode=signup";
  if ((await getLocks()).signup) return go(back, "error", "Les inscriptions sont temporairement fermées.");

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return go(back, "error", "Adresse e-mail invalide.");
  if (!USERNAME_RE.test(username)) return go(back, "error", USERNAME_MSG);
  const pwError = validatePassword(password);
  if (pwError) return go(back, "error", pwError);
  if (await usernameTaken(username)) return go(back, "error", "Ce pseudo est déjà pris. Choisis-en un autre.");

  const res = await supabaseFetch<Partial<AuthSession>>("/auth/v1/signup", { method: "POST", body: { email, password, data: { username } }, anon: true });
  if (!res.ok) return go(back, "error", frAuthError(res.error));

  const d = res.data;
  if (d?.access_token && d.refresh_token) {
    await setSessionCookies({ access_token: d.access_token, refresh_token: d.refresh_token, expires_in: d.expires_in ?? 3600 });
    redirect("/dashboard");
  }
  return go("/login", "ok", "Compte créé ! Vérifie ta boîte mail et clique sur le lien de confirmation, puis connecte-toi.");
}

export async function logoutAction(): Promise<void> {
  const session = await getSession();
  if (session) await supabaseFetch("/auth/v1/logout", { method: "POST", token: session.accessToken });
  await clearSessionCookies();
  redirect("/login?ok=" + encodeURIComponent("Tu es déconnecté."));
}

export async function requestPasswordResetAction(formData: FormData): Promise<void> {
  const email = str(formData, "email", 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return go("/forgot-password", "error", "Adresse e-mail invalide.");

  const redirectTo = encodeURIComponent(`${siteUrl()}/reset-password`);
  const res = await supabaseFetch(`/auth/v1/recover?redirect_to=${redirectTo}`, { method: "POST", body: { email }, anon: true });
  if (res.status === 429) return go("/forgot-password", "error", "Trop de demandes. Réessaie dans quelques minutes.");
  return go("/forgot-password", "ok", "Si un compte existe pour cette adresse, un e-mail de réinitialisation vient d’être envoyé. Pense à vérifier tes spams.");
}

export async function resetPasswordAction(formData: FormData): Promise<void> {
  const session = await getSession();
  if (!session) return go("/forgot-password", "error", "Lien expiré ou déjà utilisé. Redemande un e-mail de réinitialisation.");
  const next = String(formData.get("new_password") ?? "");
  const confirm = String(formData.get("confirm_password") ?? "");
  const pwError = validatePassword(next);
  if (pwError) return go("/reset-password", "error", pwError);
  if (next !== confirm) return go("/reset-password", "error", "La confirmation ne correspond pas.");

  const res = await supabaseFetch("/auth/v1/user", { method: "PUT", body: { password: next }, token: session.accessToken });
  if (!res.ok) return go("/reset-password", "error", frAuthError(res.error));
  return go("/dashboard", "ok", "Mot de passe modifié. Tu es connecté.");
}

export async function changePasswordAction(formData: FormData): Promise<void> {
  const profile = await requireProfile();
  const current = String(formData.get("current_password") ?? "");
  const next = String(formData.get("new_password") ?? "");
  const confirm = String(formData.get("confirm_password") ?? "");
  const back = "/settings#securite";

  if (!profile.email) return go(back, "error", "Compte sans e-mail : changement impossible.");
  if (!current) return go(back, "error", "Renseigne ton mot de passe actuel.");
  const pwError = validatePassword(next);
  if (pwError) return go(back, "error", pwError);
  if (next !== confirm) return go(back, "error", "La confirmation ne correspond pas au nouveau mot de passe.");
  if (next === current) return go(back, "error", "Le nouveau mot de passe doit être différent de l’ancien.");

  const check = await supabaseFetch<AuthSession>("/auth/v1/token?grant_type=password", { method: "POST", body: { email: profile.email, password: current }, anon: true });
  const fresh = check.data;
  if (!check.ok || !fresh?.access_token) return go(back, "error", "Mot de passe actuel incorrect.");

  const res = await supabaseFetch("/auth/v1/user", { method: "PUT", body: { password: next }, token: fresh.access_token });
  if (!res.ok) return go(back, "error", frAuthError(res.error));
  await setSessionCookies(fresh);
  return go(back, "ok", "Mot de passe modifié.");
}

// ---------------------------------------------------------------------------
// Paramètres du compte
// ---------------------------------------------------------------------------
export async function updateProfileAction(formData: FormData): Promise<void> {
  const profile = await requireProfile();
  const username = str(formData, "username", 24);
  const bio = str(formData, "bio", 500);
  const windowsVersion = str(formData, "windows_version", 120);
  const back = "/settings#profil";
  if (!USERNAME_RE.test(username)) return go(back, "error", USERNAME_MSG);
  if (username.toLowerCase() !== (profile.username ?? "").toLowerCase() && (await usernameTaken(username))) {
    return go(back, "error", "Ce pseudo est déjà pris. Choisis-en un autre.");
  }
  const res = await rest(`/profiles?id=eq.${profile.id}`, {
    method: "PATCH",
    body: { username, bio: bio || null, windows_version: windowsVersion || null, pc_config: readPcConfig(formData) },
  });
  if (!res.ok) return go(back, "error", res.status === 409 ? "Ce pseudo est déjà pris." : `Mise à jour impossible : ${res.error}`);
  revalidatePath("/", "layout");
  return go(back, "ok", "Profil mis à jour.");
}

export async function updatePrivacyAction(formData: FormData): Promise<void> {
  const profile = await requireProfile();
  const visibility = oneOf(VISIBILITIES, str(formData, "friends_visibility", 10)) ?? "public";
  const res = await rest(`/profiles?id=eq.${profile.id}`, {
    method: "PATCH",
    body: { show_config: formData.get("show_config") === "on", friends_visibility: visibility },
  });
  if (!res.ok) return go("/settings#confidentialite", "error", `Mise à jour impossible : ${res.error}`);
  revalidatePath("/", "layout");
  return go("/settings#confidentialite", "ok", "Confidentialité mise à jour.");
}

export async function updateNotificationsAction(formData: FormData): Promise<void> {
  const profile = await requireProfile();
  const res = await rest(`/profiles?id=eq.${profile.id}`, {
    method: "PATCH",
    body: { notify_major: formData.get("notify_major") === "on", notify_beta: formData.get("notify_beta") === "on" },
  });
  if (!res.ok) return go("/settings#notifications", "error", `Mise à jour impossible : ${res.error}`);
  revalidatePath("/settings");
  return go("/settings#notifications", "ok", "Préférences de notifications enregistrées.");
}

export async function equipBadgeAction(formData: FormData): Promise<void> {
  const profile = await requireProfile();
  const id = str(formData, "badge_id", 40);
  if (id && !badgeById(id)) return go("/settings#badges", "error", "Badge inconnu.");
  if (id) {
    const unlocked = await getBadgesOf(profile.id);
    if (!unlocked.includes(id)) return go("/settings#badges", "error", "Ce badge n’est pas débloqué.");
  }
  const res = await rest(`/profiles?id=eq.${profile.id}`, { method: "PATCH", body: { badge_title: id || null } });
  if (!res.ok) return go("/settings#badges", "error", `Impossible : ${res.error}`);
  revalidatePath("/", "layout");
  return go("/settings#badges", "ok", id ? "Badge équipé." : "Badge retiré.");
}

// ---------------------------------------------------------------------------
// Programme Bêta
// ---------------------------------------------------------------------------
export async function applyBetaAction(formData: FormData): Promise<void> {
  const profile = await requireProfile();
  const motivation = str(formData, "motivation", 2000);
  const retry = betaRetryDate(profile.beta_rejected_at);
  if (profile.role === "user" && profile.beta_status === "rejected" && retry) {
    return go("/dashboard#beta", "error", `Ta dernière candidature a été refusée. Tu pourras postuler à nouveau à partir du ${fmtDate(retry.toISOString())}.`);
  }
  const eligible = profile.role === "user" && (profile.beta_status === "none" || profile.beta_status === "rejected");
  if (!eligible) return go("/dashboard#beta", "error", "Tu ne peux pas postuler pour le moment.");
  if (motivation.length < 20) return go("/dashboard#beta", "error", "Explique ta motivation en au moins 20 caractères.");

  const res = await rest(`/profiles?id=eq.${profile.id}`, { method: "PATCH", body: { beta_status: "pending", beta_motivation: motivation } });
  if (!res.ok) return go("/dashboard#beta", "error", `Candidature impossible : ${res.error}`);

  for (const adminEmail of await getAdminEmails()) {
    await sendEmail({
      to: adminEmail,
      replyTo: profile.email ?? undefined,
      subject: `Nouvelle candidature Bêta : ${profile.username ?? profile.email}`,
      html: emailLayout(
        "Nouvelle candidature au programme Bêta",
        `<p><b>Pseudo :</b> ${esc(profile.username)}<br><b>E-mail :</b> ${esc(profile.email)}<br><b>Windows :</b> ${esc(profile.windows_version || "non renseignée")}<br><b>Configuration :</b> ${esc(pcOneLine(profile.pc_config))}</p>
         <p><b>Motivation :</b></p>
         <blockquote style="margin:0;padding:12px 16px;background:#f5f3ff;border-left:4px solid #7c3aed;border-radius:6px;white-space:pre-wrap">${esc(motivation)}</blockquote>
         <p><a href="${esc(siteUrl())}/admin?tab=members" style="color:#7c3aed">Examiner la candidature</a></p>`,
      ),
    });
  }
  revalidatePath("/dashboard");
  return go("/dashboard#beta", "ok", "Candidature envoyée. Tu recevras une réponse par e-mail.");
}

export async function reviewBetaApplicationAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const userId = str(formData, "user_id", 50);
  const decision = str(formData, "decision", 10);
  if (!isUuid(userId) || (decision !== "approve" && decision !== "reject")) return go("/admin?tab=members", "error", "Requête invalide.");

  const found = await rest<Profile[]>(`/profiles?id=eq.${userId}&select=*`);
  const candidate = found.data?.[0];
  if (!candidate) return go("/admin?tab=members", "error", "Candidat introuvable.");
  if (candidate.beta_status !== "pending") return go("/admin?tab=members", "error", "Cette candidature n’est plus en attente.");

  const approve = decision === "approve";
  const res = await rest(`/profiles?id=eq.${userId}`, {
    method: "PATCH",
    body: approve ? { role: "beta", beta_status: "approved", beta_rejected_at: null } : { beta_status: "rejected", beta_rejected_at: new Date().toISOString() },
  });
  if (!res.ok) return go("/admin?tab=members", "error", `Action impossible : ${res.error}`);

  let mailNote = "";
  if (candidate.email) {
    const mail = await sendEmail({
      to: candidate.email,
      subject: approve ? "Bienvenue dans le programme Bêta de Skript Draft !" : "Ta candidature au programme Bêta",
      html: emailLayout(
        approve ? "Candidature acceptée 🎉" : "Candidature non retenue",
        approve
          ? `<p>Salut ${esc(candidate.username)},</p><p>Ta candidature au programme Bêta-Testeur a été <b>acceptée</b>. Tu as maintenant accès aux versions bêta.</p>
             <p><a href="${esc(siteUrl())}/beta" style="color:#7c3aed">Ouvrir la zone Bêta-Testeur</a></p>`
          : `<p>Salut ${esc(candidate.username)},</p><p>Merci pour l’intérêt que tu portes à Skript Draft. Ta candidature au programme Bêta n’a pas été retenue pour le moment. Tu pourras postuler à nouveau dans 7 jours.</p>`,
      ),
    });
    mailNote = mailWarning(mail);
  }
  revalidatePath("/admin");
  return go("/admin?tab=members", "ok", (approve ? "Candidature acceptée." : "Candidature refusée.") + mailNote);
}

export async function revokeBetaAction(): Promise<void> {
  const profile = await requireProfile();
  if (profile.role !== "beta") return go("/dashboard#beta", "error", "Tu n’es pas bêta-testeur.");
  const res = await rest(`/profiles?id=eq.${profile.id}`, { method: "PATCH", body: { role: "user", beta_status: "none" } });
  if (!res.ok) return go("/dashboard#beta", "error", `Révocation impossible : ${res.error}`);
  revalidatePath("/", "layout");
  return go("/dashboard#beta", "ok", "Ton titre de bêta-testeur a été révoqué.");
}

// ---------------------------------------------------------------------------
// Gestion des membres (admin)
// ---------------------------------------------------------------------------
export async function updateRoleAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const userId = str(formData, "user_id", 50);
  const role = oneOf(ROLES, str(formData, "role", 12));
  const back = `/admin?tab=members&user=${userId}`;
  if (!isUuid(userId) || !role) return go("/admin?tab=members", "error", "Requête invalide.");
  const refused = await checkCanManage(admin, userId, "role");
  if (refused) return go(back, "error", refused);
  const res = await rest(`/profiles?id=eq.${userId}`, { method: "PATCH", body: { role } });
  if (!res.ok) return go(back, "error", `Mise à jour impossible : ${res.error}`);
  revalidatePath("/", "layout");
  return go(back, "ok", "Rôle mis à jour.");
}

export async function setBadgesAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const userId = str(formData, "user_id", 50);
  const back = `/admin?tab=members&user=${userId}`;
  if (!isUuid(userId)) return go("/admin?tab=members", "error", "Requête invalide.");
  const lockedMsg = await checkCanManage(admin, userId, "edit");
  if (lockedMsg) return go(back, "error", lockedMsg);

  const existing = await rest<{ badge_id: string; status: string }[]>(`/user_badges?user_id=eq.${userId}&select=badge_id,status`);
  const current: Record<string, string> = {};
  for (const r of existing.data ?? []) current[r.badge_id] = r.status;

  for (const b of BADGES) {
    const wanted = str(formData, `badge_${b.id}`, 10) || "auto";
    if (wanted !== "auto" && wanted !== "granted" && wanted !== "blocked") continue;
    const had = current[b.id] ?? "auto";
    if (wanted === had) continue;
    if (wanted === "auto") {
      await rest(`/user_badges?user_id=eq.${userId}&badge_id=eq.${b.id}`, { method: "DELETE", prefer: "return=minimal" });
    } else {
      await rest(`/user_badges?on_conflict=user_id,badge_id`, {
        method: "POST",
        body: { user_id: userId, badge_id: b.id, status: wanted },
        prefer: "resolution=merge-duplicates,return=minimal",
      });
    }
  }
  revalidatePath("/", "layout");
  return go(back, "ok", "Badges mis à jour.");
}

export async function banUserAction(formData: FormData): Promise<void> {
  const actor = await requireStaff();
  const userId = str(formData, "user_id", 50);
  const back = safePath(str(formData, "return_to", 200), `/admin?tab=members&user=${userId}`);
  if (!isUuid(userId)) return go(back, "error", "Requête invalide.");

  const reasonCode = str(formData, "reason", 20);
  const reason = BAN_REASONS.find((r) => r.value === reasonCode);
  const description = str(formData, "description", 1500);
  if (!reason) return go(back, "error", "Choisis un motif de bannissement.");
  if (reasonCode === "other" && description.length < 5) return go(back, "error", "Pour le motif « Autre », la description est obligatoire.");
  const evidence = str(formData, "evidence_paths", 600)
    .split(",")
    .map((p) => p.trim())
    .filter((p) => /^[0-9a-f-]{36}\.(png|jpg|webp|gif)$/.test(p))
    .slice(0, 5);

  const isAdmin = actor.role === "admin";
  const permanent = formData.get("permanent") === "on";
  if (permanent && !isAdmin) return go(back, "error", "Un modérateur ne peut pas bannir définitivement (30 jours maximum).");

  let until: string | null = null;
  if (!permanent) {
    const amount = Math.floor(Number(str(formData, "amount", 6)));
    const unit = str(formData, "unit", 10);
    if (!Number.isFinite(amount) || amount < 1 || amount > 1000) return go(back, "error", "Durée invalide (1 à 1000).");
    const d = new Date();
    if (unit === "hours") d.setTime(d.getTime() + amount * 3600e3);
    else if (unit === "days") d.setTime(d.getTime() + amount * 86400e3);
    else if (unit === "weeks") d.setTime(d.getTime() + amount * 7 * 86400e3);
    else if (unit === "months") d.setMonth(d.getMonth() + amount);
    else if (unit === "years") d.setFullYear(d.getFullYear() + amount);
    else return go(back, "error", "Unité de durée invalide.");
    if (!isAdmin && d.getTime() > Date.now() + 30 * 86400e3 + 60e3) return go(back, "error", "Un modérateur ne peut pas bannir pour plus de 30 jours.");
    until = d.toISOString();
  }

  // Toutes les règles (admin non bannissable, modérateur limité à 30 jours…) sont aussi vérifiées dans la base
  const res = await supabaseFetch("/rest/v1/rpc/apply_ban", {
    method: "POST",
    body: { target: userId, perm: permanent, until_ts: until, reason_label: reason.label, descr: description, shots: evidence },
  });
  if (!res.ok) return go(back, "error", `Bannissement impossible : ${res.error}`);
  revalidatePath("/", "layout");
  return go(back, "ok", permanent ? "Compte banni définitivement." : `Compte banni jusqu’au ${fmtDate(until)}.`);
}

export async function unbanUserAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const userId = str(formData, "user_id", 50);
  const back = safePath(str(formData, "return_to", 200), `/admin?tab=members&user=${userId}`);
  if (!isUuid(userId)) return go("/admin?tab=members", "error", "Requête invalide.");
  const res = await supabaseFetch("/rest/v1/rpc/lift_ban", { method: "POST", body: { target: userId } });
  if (!res.ok) return go(back, "error", `Impossible : ${res.error}`);
  revalidatePath("/", "layout");
  return go(back, "ok", "Compte débanni.");
}

export async function deleteAccountAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const userId = str(formData, "user_id", 50);
  if (!isUuid(userId)) return go("/admin?tab=members", "error", "Requête invalide.");
  const refused = await checkCanManage(admin, userId, "delete");
  if (refused) return go(`/admin?tab=members&user=${userId}`, "error", refused);
  const res = await supabaseFetch("/rest/v1/rpc/admin_delete_user", { method: "POST", body: { target: userId } });
  if (!res.ok) return go(`/admin?tab=members&user=${userId}`, "error", `Suppression impossible : ${res.error}`);
  revalidatePath("/", "layout");
  return go("/admin?tab=members", "ok", "Compte supprimé définitivement.");
}

export async function adminUpdateProfileAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const userId = str(formData, "user_id", 50);
  const back = `/admin?tab=members&user=${userId}`;
  if (!isUuid(userId)) return go("/admin?tab=members", "error", "Requête invalide.");
  const refused = await checkCanManage(admin, userId, "edit");
  if (refused) return go(back, "error", refused);

  const username = str(formData, "username", 24);
  const bio = str(formData, "bio", 500);
  const windowsVersion = str(formData, "windows_version", 120);
  if (!USERNAME_RE.test(username)) return go(back, "error", USERNAME_MSG);
  const current = await rest<{ username: string | null }[]>(`/profiles?id=eq.${userId}&select=username`);
  if (username.toLowerCase() !== (current.data?.[0]?.username ?? "").toLowerCase() && (await usernameTaken(username))) {
    return go(back, "error", "Ce pseudo est déjà pris.");
  }
  const res = await rest(`/profiles?id=eq.${userId}`, {
    method: "PATCH",
    body: { username, bio: bio || null, windows_version: windowsVersion || null, pc_config: readPcConfig(formData) },
  });
  if (!res.ok) return go(back, "error", res.status === 409 ? "Ce pseudo est déjà pris." : `Mise à jour impossible : ${res.error}`);
  revalidatePath("/", "layout");
  return go(back, "ok", "Profil du membre mis à jour.");
}

// ---------------------------------------------------------------------------
// Contestation d'un bannissement
// ---------------------------------------------------------------------------
export async function submitAppealAction(formData: FormData): Promise<void> {
  const profile = await getCurrentProfile();
  if (!profile) return go("/login", "error", "Connecte-toi pour continuer.");
  if (!isBanned(profile)) return go("/dashboard", "error", "Ton compte n’est pas banni.");
  const message = str(formData, "message", 3000);
  if (message.length < 30) return go("/appeal", "error", "Explique pourquoi tu devrais être réintégré (30 caractères minimum).");

  const res = await supabaseFetch("/rest/v1/rpc/submit_appeal", { method: "POST", body: { msg: message } });
  if (!res.ok) return go("/appeal", "error", res.error ?? "Envoi impossible.");

  for (const to of await getAdminEmails()) {
    await sendEmail({
      to,
      replyTo: profile.email ?? undefined,
      subject: `Contestation de bannissement : ${profile.username ?? profile.email}`,
      html: emailLayout(
        "Contestation de bannissement",
        `<p><b>Compte :</b> ${esc(profile.username)} (${esc(profile.email)})<br><b>Sanction :</b> ${esc(banMessage(profile))}</p>
         <p><b>Message :</b></p>
         <blockquote style="margin:0;padding:12px 16px;background:#f5f3ff;border-left:4px solid #7c3aed;border-radius:6px;white-space:pre-wrap">${esc(message)}</blockquote>
         <p><a href="${esc(siteUrl())}/admin?tab=bans" style="color:#7c3aed">Ouvrir les bannissements</a></p>`,
      ),
    });
  }
  revalidatePath("/appeal");
  revalidatePath("/admin");
  return go("/appeal", "ok", "Contestation envoyée aux administrateurs. Tu seras informé de leur décision.");
}

export async function handleAppealAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const id = str(formData, "id", 50);
  const decision = str(formData, "decision", 10);
  const back = "/admin?tab=bans";
  if (!isUuid(id) || (decision !== "accept" && decision !== "reject")) return go(back, "error", "Requête invalide.");

  const found = await rest<{ user_id: string; status: string }[]>(`/ban_appeals?select=user_id,status&id=eq.${id}`);
  const appeal = found.data?.[0];
  if (!appeal) return go(back, "error", "Contestation introuvable.");
  if (appeal.status !== "open") return go(back, "error", "Cette contestation a déjà été traitée.");

  if (decision === "accept") {
    const lift = await supabaseFetch("/rest/v1/rpc/lift_ban", { method: "POST", body: { target: appeal.user_id } });
    if (!lift.ok) return go(back, "error", `Impossible de lever le bannissement : ${lift.error}`);
  }
  const res = await rest(`/ban_appeals?id=eq.${id}`, {
    method: "PATCH",
    body: { status: decision === "accept" ? "accepted" : "rejected", handled_by: admin.id, handled_at: new Date().toISOString() },
    prefer: "return=minimal",
  });
  if (!res.ok) return go(back, "error", `Impossible : ${res.error}`);

  const user = await rest<{ email: string | null; username: string | null }[]>(`/profiles?select=email,username&id=eq.${appeal.user_id}`);
  const u = user.data?.[0];
  let note = "";
  if (u?.email) {
    const mail = await sendEmail({
      to: u.email,
      subject: decision === "accept" ? "Ton bannissement a été levé" : "Réponse à ta contestation",
      html: emailLayout(
        decision === "accept" ? "Bannissement levé" : "Contestation refusée",
        decision === "accept"
          ? `<p>Salut ${esc(u.username)},</p><p>Ta contestation a été acceptée : ton compte est de nouveau accessible.</p>`
          : `<p>Salut ${esc(u.username)},</p><p>Après examen, les administrateurs ont maintenu ton bannissement.</p>`,
      ),
    });
    note = mailWarning(mail);
  }
  revalidatePath("/", "layout");
  return go(back, "ok", (decision === "accept" ? "Contestation acceptée : compte débanni." : "Contestation refusée.") + note);
}

// ---------------------------------------------------------------------------
// Idées épinglées
// ---------------------------------------------------------------------------
export async function togglePinIdeaAction(formData: FormData): Promise<void> {
  await requireStaff();
  const id = str(formData, "id", 50);
  const pin = str(formData, "pin", 2) === "1";
  if (!isUuid(id)) return go("/admin?tab=ideas", "error", "Requête invalide.");
  const res = await rest(`/feature_requests?id=eq.${id}`, { method: "PATCH", body: { pinned_at: pin ? new Date().toISOString() : null }, prefer: "return=minimal" });
  if (!res.ok) return go("/admin?tab=ideas", "error", `Impossible : ${res.error}`);
  revalidatePath("/roadmap");
  revalidatePath("/admin");
  return go("/admin?tab=ideas", "ok", pin ? "Idée épinglée en haut du fil." : "Idée désépinglée.");
}

// ---------------------------------------------------------------------------
// Rapports de bugs (envoi possible sans compte)
// ---------------------------------------------------------------------------
export async function submitBugReportAction(formData: FormData): Promise<void> {
  const channel = str(formData, "channel", 10) === "beta" ? "beta" : "stable";
  const profile = await getCurrentProfile();
  const back = channel === "beta" ? "/beta#beta-bugs" : "/bug";

  if (str(formData, "website", 100)) return go(back, "ok", "Bug signalé, merci !"); // anti-spam : champ piège rempli
  if ((await getLocks()).bugs) return go(back, "error", "Les rapports de bug sont temporairement désactivés.");
  if (profile && isBanned(profile)) return go(back, "error", banMessage(profile));
  if (channel === "beta" && (!profile || (profile.role !== "beta" && profile.role !== "admin"))) return go(back, "error", "Réservé aux bêta-testeurs.");

  const title = str(formData, "title", 140);
  const description = str(formData, "description", 4000);
  const severity = oneOf(SEVERITIES, str(formData, "severity", 10)) ?? "normal";
  const appVersion = str(formData, "app_version", 40);
  const windowsVersion = str(formData, "windows_version", 120);
  const contact = str(formData, "contact", 200);
  const screenshot = str(formData, "screenshot_path", 80);
  if (screenshot && !/^[0-9a-f-]{36}\.(png|jpg|webp|gif)$/.test(screenshot)) return go(back, "error", "Capture d’écran invalide.");
  const pc = readPcConfig(formData);

  if (title.length < 4) return go(back, "error", "Donne un titre au bug (4 caractères minimum).");
  if (description.length < 15) return go(back, "error", "Décris le bug en au moins 15 caractères.");
  const allowed = channel === "beta" ? await getBetaVersions() : await getPublicVersions();
  if (!allowed.includes(appVersion)) return go(back, "error", "Choisis une version dans la liste proposée.");

  const res = await rest(`/bug_reports`, {
    method: "POST",
    token: profile ? undefined : null,
    prefer: "return=minimal",
    body: {
      user_id: profile?.id ?? null,
      title,
      description,
      severity,
      channel,
      app_version: appVersion,
      windows_version: windowsVersion || null,
      pc_config: pc,
      contact: profile ? null : contact || null,
      screenshot_path: screenshot || null,
    },
  });
  if (!res.ok) return go(back, "error", `Envoi impossible : ${res.error}`);

  for (const adminEmail of await getStaffEmails()) {
    await sendEmail({
      to: adminEmail,
      replyTo: profile?.email ?? (contact || undefined),
      subject: `[${channel === "beta" ? "BÊTA " : ""}Bug ${severity}] ${title}`,
      html: emailLayout(
        "Nouveau rapport de bug",
        `<p><b>De :</b> ${profile ? `${esc(profile.username)} (${esc(profile.email)})` : `Anonyme ${contact ? `(${esc(contact)})` : ""}`}<br><b>Sévérité :</b> ${esc(severity)}<br><b>Version de l’app :</b> ${esc(appVersion)}<br><b>Windows :</b> ${esc(windowsVersion || "—")}<br><b>Configuration :</b> ${esc(pcOneLine(pc))}</p>
         <p><b>${esc(title)}</b></p>
         <blockquote style="margin:0;padding:12px 16px;background:#f9fafb;border-left:4px solid #dc2626;border-radius:6px;white-space:pre-wrap">${esc(description)}</blockquote>
         <p><a href="${esc(siteUrl())}/admin?tab=bugs" style="color:#7c3aed">Ouvrir la gestion des bugs</a></p>`,
      ),
    });
  }
  revalidatePath("/bug");
  return go(back, "ok", "Bug signalé, merci !");
}

export async function updateBugAction(formData: FormData): Promise<void> {
  await requireStaff();
  const id = str(formData, "id", 50);
  const status = oneOf(BUG_STATUSES, str(formData, "status", 20));
  const note = str(formData, "admin_note", 2000);
  if (!isUuid(id) || !status) return go("/admin?tab=bugs", "error", "Requête invalide.");
  const res = await rest(`/bug_reports?id=eq.${id}`, { method: "PATCH", body: { status, admin_note: note || null } });
  if (!res.ok) return go("/admin?tab=bugs", "error", `Mise à jour impossible : ${res.error}`);
  revalidatePath("/", "layout");
  return go("/admin?tab=bugs", "ok", "Bug mis à jour.");
}

export async function deleteBugAction(formData: FormData): Promise<void> {
  await requireStaff();
  const id = str(formData, "id", 50);
  if (!isUuid(id)) return go("/admin?tab=bugs", "error", "Requête invalide.");
  const row = await rest<{ screenshot_path: string | null }[]>(`/bug_reports?select=screenshot_path&id=eq.${id}`);
  const shot = row.data?.[0]?.screenshot_path;
  if (shot) await supabaseFetch(`/storage/v1/object/bug-screenshots/${shot}`, { method: "DELETE" });
  const res = await rest(`/bug_reports?id=eq.${id}`, { method: "DELETE" });
  if (!res.ok) return go("/admin?tab=bugs", "error", `Suppression impossible : ${res.error}`);
  revalidatePath("/", "layout");
  return go("/admin?tab=bugs", "ok", "Bug supprimé définitivement.");
}

// ---------------------------------------------------------------------------
// Changelogs (+ e-mails de notification)
// ---------------------------------------------------------------------------
async function notifyRelease(opts: { version: string; title: string; channel: "stable" | "beta"; type: string; setup: string; portable: string }): Promise<string> {
  const major = opts.channel === "stable" && opts.type === "major";
  const beta = opts.channel === "beta";
  if (!major && !beta) return "";
  const filter = major ? "notify_major=eq.true" : "notify_beta=eq.true&role=in.(beta,admin)";
  const r = await rest<{ email: string | null }[]>(`/profiles?select=email&${filter}&email=not.is.null&limit=5000`);
  const emails = (r.data ?? []).map((p) => p.email).filter((e): e is string => !!e);
  if (emails.length === 0) return "";
  const links = [opts.setup && `<a href="${esc(opts.setup)}" style="color:#7c3aed">Installateur</a>`, opts.portable && `<a href="${esc(opts.portable)}" style="color:#7c3aed">Version portable</a>`].filter(Boolean).join(" · ");
  const html = emailLayout(
    major ? `Skript Draft ${esc(opts.version)} est disponible` : `Nouvelle bêta : ${esc(opts.version)}`,
    `<p><b>${esc(opts.title)}</b></p>${links ? `<p>${links}</p>` : ""}
     ${beta ? `<p style="padding:10px 12px;background:#fff7ed;border-left:4px solid #f59e0b;border-radius:6px">⚠️ Version non stable : téléchargement non recommandé si tu as des fichiers importants, une perte de données peut arriver sur une version bêta.</p>` : ""}
     <p><a href="${esc(siteUrl())}${major ? "/changelogs" : "/beta"}" style="color:#7c3aed">Voir les notes de version</a></p>
     <p style="font-size:12px;color:#9ca3af">Tu peux désactiver ces e-mails dans Paramètres > Notifications.</p>`,
  );
  const res = await sendBatchEmail(emails, major ? `Skript Draft ${opts.version} : mise à jour majeure` : `Nouvelle bêta ${opts.version}`, html);
  return res.ok ? ` ${res.sent} e-mail(s) de notification envoyé(s).` : " (notifications non envoyées : domaine non vérifié chez Resend ?)";
}

export async function createChangelogAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const version = str(formData, "version", 30);
  const title = str(formData, "title", 140);
  const releaseType = oneOf(RELEASE_TYPES, str(formData, "release_type", 10));
  const channel = oneOf(CHANNELS, str(formData, "channel", 10));
  const downloadUrl = str(formData, "download_url", 500);
  const portableUrl = str(formData, "portable_url", 500);
  const content = str(formData, "content", 10000);
  const publishedRaw = str(formData, "published_at", 40);

  if (!version || !title || !releaseType || !channel) return go("/admin?tab=changelogs", "error", "Version, titre, type et canal sont obligatoires.");
  if ((downloadUrl && !isHttpUrl(downloadUrl)) || (portableUrl && !isHttpUrl(portableUrl))) return go("/admin?tab=changelogs", "error", "Les liens de téléchargement doivent commencer par http(s)://.");

  const res = await rest(`/changelogs`, {
    method: "POST",
    body: {
      version,
      title,
      release_type: releaseType,
      channel,
      content: content || null,
      download_url: downloadUrl || null,
      portable_url: portableUrl || null,
      is_published: true,
      published_at: parisLocalToISO(publishedRaw) ?? new Date().toISOString(),
    },
  });
  if (!res.ok) return go("/admin?tab=changelogs", "error", `Publication impossible : ${res.error}`);
  const note = await notifyRelease({ version, title, channel, type: releaseType, setup: downloadUrl, portable: portableUrl });
  revalidateTag("latest-changelog");
  revalidateTag("changelogs");
  revalidatePath("/", "layout");
  return go("/admin?tab=changelogs", "ok", `Version ${version} publiée (${channel}).${note}`);
}

export async function updateChangelogAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = str(formData, "id", 50);
  const version = str(formData, "version", 30);
  const title = str(formData, "title", 140);
  const releaseType = oneOf(RELEASE_TYPES, str(formData, "release_type", 10));
  const channel = oneOf(CHANNELS, str(formData, "channel", 10));
  const downloadUrl = str(formData, "download_url", 500);
  const portableUrl = str(formData, "portable_url", 500);
  const content = str(formData, "content", 10000);
  const publishedRaw = str(formData, "published_at", 40);

  if (!isUuid(id) || !version || !title || !releaseType || !channel) return go("/admin?tab=changelogs", "error", "Version, titre, type et canal sont obligatoires.");
  if ((downloadUrl && !isHttpUrl(downloadUrl)) || (portableUrl && !isHttpUrl(portableUrl))) return go("/admin?tab=changelogs", "error", "Les liens de téléchargement doivent commencer par http(s)://.");

  const body: Record<string, unknown> = {
    version,
    title,
    release_type: releaseType,
    channel,
    content: content || null,
    download_url: downloadUrl || null,
    portable_url: portableUrl || null,
    is_published: formData.get("is_published") === "on",
  };
  const publishedAt = parisLocalToISO(publishedRaw);
  if (publishedAt) body.published_at = publishedAt;

  const res = await rest(`/changelogs?id=eq.${id}`, { method: "PATCH", body });
  if (!res.ok) return go("/admin?tab=changelogs", "error", `Modification impossible : ${res.error}`);
  revalidateTag("latest-changelog");
  revalidateTag("changelogs");
  revalidatePath("/", "layout");
  return go("/admin?tab=changelogs", "ok", `Version ${version} modifiée.`);
}

export async function deleteChangelogAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = str(formData, "id", 50);
  if (!isUuid(id)) return go("/admin?tab=changelogs", "error", "Requête invalide.");
  const res = await rest(`/changelogs?id=eq.${id}`, { method: "DELETE" });
  if (!res.ok) return go("/admin?tab=changelogs", "error", `Suppression impossible : ${res.error}`);
  revalidateTag("latest-changelog");
  revalidateTag("changelogs");
  revalidatePath("/", "layout");
  return go("/admin?tab=changelogs", "ok", "Version supprimée.");
}

// ---------------------------------------------------------------------------
// Actualités
// ---------------------------------------------------------------------------
export async function createNewsAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const title = str(formData, "title", 160);
  const slug = slugify(str(formData, "slug", 100) || title);
  const summary = str(formData, "summary", 400);
  const content = str(formData, "content", 20000);
  if (!title || !slug) return go("/admin?tab=news", "error", "Le titre est obligatoire.");
  const res = await rest(`/news`, {
    method: "POST",
    body: { title, slug, summary: summary || null, content: content || null, author_id: admin.id, is_published: true },
  });
  if (!res.ok) return go("/admin?tab=news", "error", res.status === 409 ? "Ce slug existe déjà, choisis-en un autre." : `Publication impossible : ${res.error}`);
  revalidatePath("/news");
  revalidatePath("/admin");
  return go("/admin?tab=news", "ok", "Actualité publiée.");
}

export async function updateNewsAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = str(formData, "id", 50);
  const title = str(formData, "title", 160);
  const slug = slugify(str(formData, "slug", 100) || title);
  const summary = str(formData, "summary", 400);
  const content = str(formData, "content", 20000);
  if (!isUuid(id) || !title || !slug) return go("/admin?tab=news", "error", "Le titre est obligatoire.");
  const res = await rest(`/news?id=eq.${id}`, {
    method: "PATCH",
    body: { title, slug, summary: summary || null, content: content || null, is_published: formData.get("is_published") === "on" },
  });
  if (!res.ok) return go("/admin?tab=news", "error", res.status === 409 ? "Ce slug existe déjà, choisis-en un autre." : `Modification impossible : ${res.error}`);
  revalidatePath("/news");
  revalidatePath("/admin");
  return go("/admin?tab=news", "ok", "Actualité modifiée.");
}

export async function deleteNewsAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = str(formData, "id", 50);
  if (!isUuid(id)) return go("/admin?tab=news", "error", "Requête invalide.");
  const res = await rest(`/news?id=eq.${id}`, { method: "DELETE" });
  if (!res.ok) return go("/admin?tab=news", "error", `Suppression impossible : ${res.error}`);
  revalidatePath("/news");
  revalidatePath("/admin");
  return go("/admin?tab=news", "ok", "Actualité supprimée.");
}

// ---------------------------------------------------------------------------
// Boîte à idées
// ---------------------------------------------------------------------------
export async function createFeatureRequestAction(formData: FormData): Promise<void> {
  const profile = await requireProfile();
  if ((await getLocks()).ideas) return go("/roadmap", "error", "Les nouvelles idées sont temporairement désactivées.");
  const title = str(formData, "title", 120);
  const description = str(formData, "description", 2000);
  if (title.length < 4) return go("/roadmap", "error", "Donne un titre à ton idée (4 caractères minimum).");
  const res = await rest(`/feature_requests`, { method: "POST", body: { user_id: profile.id, title, description: description || null } });
  if (!res.ok) return go("/roadmap", "error", `Idée non enregistrée : ${res.error}`);
  revalidatePath("/roadmap");
  revalidatePath("/admin");
  return go("/roadmap", "ok", "Idée proposée, merci !");
}

export async function updateFeatureStatusAction(formData: FormData): Promise<void> {
  await requireStaff();
  const id = str(formData, "id", 50);
  const status = oneOf(FEATURE_STATUSES, str(formData, "status", 20));
  if (!isUuid(id) || !status) return go("/admin?tab=ideas", "error", "Requête invalide.");
  const res = await rest(`/feature_requests?id=eq.${id}`, { method: "PATCH", body: { status } });
  if (!res.ok) return go("/admin?tab=ideas", "error", `Mise à jour impossible : ${res.error}`);
  revalidatePath("/roadmap");
  revalidatePath("/admin");
  return go("/admin?tab=ideas", "ok", "Statut de l’idée mis à jour.");
}

export async function deleteFeatureRequestAction(formData: FormData): Promise<void> {
  await requireStaff();
  const id = str(formData, "id", 50);
  if (!isUuid(id)) return go("/admin?tab=ideas", "error", "Requête invalide.");
  const res = await rest(`/feature_requests?id=eq.${id}`, { method: "DELETE" });
  if (!res.ok) return go("/admin?tab=ideas", "error", `Suppression impossible : ${res.error}`);
  revalidatePath("/roadmap");
  revalidatePath("/admin");
  return go("/admin?tab=ideas", "ok", "Idée supprimée du fil.");
}

export async function saveIdeaNoteAction(formData: FormData): Promise<void> {
  const staff = await requireStaff();
  const id = str(formData, "feature_id", 50);
  const note = str(formData, "note", 1000);
  if (!isUuid(id)) return go("/admin?tab=ideas", "error", "Requête invalide.");
  const res = note
    ? await rest(`/idea_notes?on_conflict=feature_id`, {
        method: "POST",
        body: { feature_id: id, note, updated_by: staff.id, updated_at: new Date().toISOString() },
        prefer: "resolution=merge-duplicates,return=minimal",
      })
    : await rest(`/idea_notes?feature_id=eq.${id}`, { method: "DELETE", prefer: "return=minimal" });
  if (!res.ok) return go("/admin?tab=ideas", "error", `Impossible : ${res.error}`);
  revalidatePath("/roadmap");
  revalidatePath("/admin");
  return go("/admin?tab=ideas", "ok", note ? "Note enregistrée : l’auteur de l’idée peut la voir." : "Note supprimée.");
}

// ---------------------------------------------------------------------------
// Restrictions du site (cases à cocher du panel)
// ---------------------------------------------------------------------------
export async function saveLocksAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const now = new Date().toISOString();
  const rows = LOCK_DEFS.map((d) => ({ key: d.key, enabled: formData.get(d.key) === "on", updated_by: admin.id, updated_at: now }));
  const res = await rest(`/site_settings?on_conflict=key`, { method: "POST", body: rows, prefer: "resolution=merge-duplicates,return=minimal" });
  if (!res.ok) return go("/admin?tab=settings", "error", `Enregistrement impossible : ${res.error}`);
  revalidateTag("locks");
  revalidatePath("/", "layout");
  const active = rows.filter((r) => r.enabled).length;
  return go("/admin?tab=settings", "ok", active ? `Restrictions enregistrées (${active} active${active > 1 ? "s" : ""}).` : "Toutes les fonctions sont actives.");
}

// ---------------------------------------------------------------------------
// Annonces importantes
// ---------------------------------------------------------------------------
const UNIT_MS: Record<string, number> = { hours: 3600e3, days: 86400e3, weeks: 7 * 86400e3 };

export async function createAnnouncementAction(formData: FormData): Promise<void> {
  const admin = await requireAdmin();
  const title = str(formData, "title", 120);
  const message = str(formData, "message", 600);
  const level = oneOf(ANNOUNCE_LEVELS.map((l) => l.value), str(formData, "level", 10));
  const amount = Math.floor(Number(str(formData, "amount", 6)));
  const unit = str(formData, "unit", 10);
  const back = "/admin?tab=announcements";
  if (message.length < 3) return go(back, "error", "Écris le texte de l’annonce.");
  if (!level) return go(back, "error", "Choisis une importance.");
  if (!Number.isFinite(amount) || amount < 1 || amount > 1000) return go(back, "error", "Durée invalide (1 à 1000).");
  const end = new Date();
  if (unit in UNIT_MS) end.setTime(end.getTime() + amount * UNIT_MS[unit]);
  else if (unit === "months") end.setMonth(end.getMonth() + amount);
  else return go(back, "error", "Unité de durée invalide.");
  const res = await rest(`/announcements`, {
    method: "POST",
    body: { title, message, level, starts_at: new Date().toISOString(), ends_at: end.toISOString(), created_by: admin.id },
    prefer: "return=minimal",
  });
  if (!res.ok) return go(back, "error", `Publication impossible : ${res.error}`);
  revalidateTag("announcements");
  revalidatePath("/", "layout");
  return go(back, "ok", "Annonce publiée : elle s’affiche en haut du site.");
}

export async function updateAnnouncementAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = str(formData, "id", 50);
  const title = str(formData, "title", 120);
  const message = str(formData, "message", 600);
  const level = oneOf(ANNOUNCE_LEVELS.map((l) => l.value), str(formData, "level", 10));
  const endsAt = parisLocalToISO(str(formData, "ends_at", 40));
  const back = "/admin?tab=announcements";
  if (!isUuid(id) || message.length < 3 || !level || !endsAt) return go(back, "error", "Texte, importance et date de fin sont obligatoires.");
  const res = await rest(`/announcements?id=eq.${id}`, { method: "PATCH", body: { title, message, level, ends_at: endsAt }, prefer: "return=minimal" });
  if (!res.ok) return go(back, "error", `Modification impossible : ${res.error}`);
  revalidateTag("announcements");
  revalidatePath("/", "layout");
  return go(back, "ok", "Annonce modifiée.");
}

export async function deleteAnnouncementAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = str(formData, "id", 50);
  if (!isUuid(id)) return go("/admin?tab=announcements", "error", "Requête invalide.");
  const res = await rest(`/announcements?id=eq.${id}`, { method: "DELETE", prefer: "return=minimal" });
  if (!res.ok) return go("/admin?tab=announcements", "error", `Suppression impossible : ${res.error}`);
  revalidateTag("announcements");
  revalidatePath("/", "layout");
  return go("/admin?tab=announcements", "ok", "Annonce supprimée.");
}
