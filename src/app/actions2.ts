"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { rest, supabaseFetch, type Profile } from "@/lib/supabase";
import { emailLayout, esc, sendEmail, siteUrl } from "@/lib/email";
import { getStaffEmails } from "@/lib/privileged";
import { REPORT_REASONS, REPORT_TARGET_LABEL } from "@/lib/format";
import { go, isUuid, oneOf, requireProfile, requireStaff, safePath, str } from "@/lib/act";
import { getLocks } from "@/lib/locks";

const TARGETS = ["profile", "username", "bio", "idea", "help_post", "help_comment"] as const;
const REASONS = REPORT_REASONS.map((r) => r.value);

// ---------------------------------------------------------------------------
// Cœurs sur les actualités
// ---------------------------------------------------------------------------
export async function toggleNewsHeartAction(formData: FormData): Promise<void> {
  const profile = await requireProfile();
  const newsId = str(formData, "news_id", 50);
  const slug = str(formData, "slug", 100);
  if (!isUuid(newsId)) return go("/news", "error", "Requête invalide.");
  const existing = await rest<unknown[]>(`/news_hearts?select=news_id&user_id=eq.${profile.id}&news_id=eq.${newsId}`);
  const res =
    existing.data && existing.data.length > 0
      ? await rest(`/news_hearts?user_id=eq.${profile.id}&news_id=eq.${newsId}`, { method: "DELETE", prefer: "return=minimal" })
      : await rest(`/news_hearts`, { method: "POST", body: { user_id: profile.id, news_id: newsId }, prefer: "return=minimal" });
  if (!res.ok) return go("/news", "error", `Impossible : ${res.error}`);
  revalidatePath("/news");
  redirect(`/news${slug ? `#${encodeURIComponent(slug)}` : ""}`);
}

// ---------------------------------------------------------------------------
// Votes positifs / négatifs sur les idées
// ---------------------------------------------------------------------------
export async function voteFeatureAction(formData: FormData): Promise<void> {
  const profile = await requireProfile();
  const featureId = str(formData, "feature_id", 50);
  const value = str(formData, "value", 3) === "-1" ? -1 : 1;
  if (!isUuid(featureId)) return go("/roadmap", "error", "Requête invalide.");

  const existing = await rest<{ value: number }[]>(`/feature_votes?select=value&user_id=eq.${profile.id}&feature_id=eq.${featureId}`);
  const current = existing.data?.[0];
  let res;
  if (current && current.value === value) {
    res = await rest(`/feature_votes?user_id=eq.${profile.id}&feature_id=eq.${featureId}`, { method: "DELETE", prefer: "return=minimal" });
  } else if (current) {
    res = await rest(`/feature_votes?user_id=eq.${profile.id}&feature_id=eq.${featureId}`, { method: "PATCH", body: { value }, prefer: "return=minimal" });
  } else {
    res = await rest(`/feature_votes`, { method: "POST", body: { user_id: profile.id, feature_id: featureId, value }, prefer: "return=minimal" });
  }
  if (!res.ok) return go("/roadmap", "error", `Vote impossible : ${res.error}`);
  revalidatePath("/roadmap");
  redirect(`/roadmap#idee-${featureId}`);
}

// ---------------------------------------------------------------------------
// Amis
// ---------------------------------------------------------------------------
async function createFriendRequest(me: Profile, targetId: string, back: string): Promise<never> {
  if (targetId === me.id) return go(back, "error", "Tu ne peux pas t’ajouter toi-même.");
  const exist = await rest<{ id: string; status: string }[]>(
    `/friendships?select=id,status&or=(and(requester.eq.${me.id},addressee.eq.${targetId}),and(requester.eq.${targetId},addressee.eq.${me.id}))`,
  );
  const row = exist.data?.[0];
  if (row) return go(back, "error", row.status === "accepted" ? "Vous êtes déjà amis." : "Une demande est déjà en attente.");
  const res = await rest(`/friendships`, { method: "POST", body: { requester: me.id, addressee: targetId }, prefer: "return=minimal" });
  if (!res.ok) return go(back, "error", `Demande impossible : ${res.error}`);
  revalidatePath("/friends");
  return go(back, "ok", "Demande d’ami envoyée.");
}

export async function sendFriendRequestAction(formData: FormData): Promise<void> {
  const me = await requireProfile();
  const targetId = str(formData, "target_id", 50);
  const back = safePath(str(formData, "return_to", 200), "/friends");
  if (!isUuid(targetId)) return go(back, "error", "Requête invalide.");
  return createFriendRequest(me, targetId, back);
}

export async function sendFriendRequestByNameAction(formData: FormData): Promise<void> {
  const me = await requireProfile();
  const name = str(formData, "username", 24);
  if (!name) return go("/friends", "error", "Saisis un pseudo.");
  const r = await supabaseFetch<{ id: string }[]>("/rest/v1/rpc/public_profile", { method: "POST", body: { name }, anon: true });
  const target = r.data?.[0];
  if (!target) return go("/friends", "error", "Aucun membre avec ce pseudo.");
  return createFriendRequest(me, target.id, "/friends");
}

export async function respondFriendRequestAction(formData: FormData): Promise<void> {
  await requireProfile();
  const id = str(formData, "id", 50);
  const decision = str(formData, "decision", 10);
  if (!isUuid(id) || (decision !== "accept" && decision !== "decline")) return go("/friends", "error", "Requête invalide.");
  const res =
    decision === "accept"
      ? await rest(`/friendships?id=eq.${id}`, { method: "PATCH", body: { status: "accepted" }, prefer: "return=minimal" })
      : await rest(`/friendships?id=eq.${id}`, { method: "DELETE", prefer: "return=minimal" });
  if (!res.ok) return go("/friends", "error", `Impossible : ${res.error}`);
  revalidatePath("/friends");
  return go("/friends", "ok", decision === "accept" ? "Ami ajouté." : "Demande refusée.");
}

export async function removeFriendAction(formData: FormData): Promise<void> {
  await requireProfile();
  const id = str(formData, "id", 50);
  const back = safePath(str(formData, "return_to", 200), "/friends");
  if (!isUuid(id)) return go(back, "error", "Requête invalide.");
  const res = await rest(`/friendships?id=eq.${id}`, { method: "DELETE", prefer: "return=minimal" });
  if (!res.ok) return go(back, "error", `Impossible : ${res.error}`);
  revalidatePath("/friends");
  return go(back, "ok", "Lien d’amitié supprimé.");
}

// ---------------------------------------------------------------------------
// Forum d'aide
// ---------------------------------------------------------------------------
export async function createHelpPostAction(formData: FormData): Promise<void> {
  const profile = await requireProfile();
  if ((await getLocks()).help) return go("/help", "error", "La création de nouveaux sujets est temporairement désactivée.");
  const title = str(formData, "title", 140);
  const description = str(formData, "description", 5000);
  if (title.length < 4) return go("/help", "error", "Donne un sujet à ta question (4 caractères minimum).");
  if (description.length < 10) return go("/help", "error", "Décris ton problème en au moins 10 caractères.");
  const res = await rest<{ id: string }[]>(`/help_posts`, { method: "POST", body: { user_id: profile.id, title, description } });
  const id = res.data?.[0]?.id;
  if (!res.ok || !id) return go("/help", "error", `Publication impossible : ${res.error}`);
  revalidatePath("/help");
  revalidatePath("/admin");
  redirect(`/help/${id}`);
}

export async function addHelpCommentAction(formData: FormData): Promise<void> {
  const profile = await requireProfile();
  const postId = str(formData, "post_id", 50);
  const body = str(formData, "body", 3000);
  if (!isUuid(postId)) return go("/help", "error", "Requête invalide.");
  if (body.length < 2) return go(`/help/${postId}`, "error", "Écris une réponse.");
  const post = await rest<{ status: string }[]>(`/help_posts?select=status&id=eq.${postId}`);
  if (post.data?.[0]?.status !== "open") return go(`/help/${postId}`, "error", "Ce sujet est fermé.");
  const res = await rest(`/help_comments`, { method: "POST", body: { post_id: postId, user_id: profile.id, body }, prefer: "return=minimal" });
  if (!res.ok) return go(`/help/${postId}`, "error", `Envoi impossible : ${res.error}`);
  revalidatePath(`/help/${postId}`);
  return go(`/help/${postId}`, "ok", "Réponse publiée.");
}

export async function markSolutionAction(formData: FormData): Promise<void> {
  const profile = await requireProfile();
  const postId = str(formData, "post_id", 50);
  const commentId = str(formData, "comment_id", 50);
  if (!isUuid(postId) || !isUuid(commentId)) return go("/help", "error", "Requête invalide.");
  const post = await rest<{ user_id: string }[]>(`/help_posts?select=user_id&id=eq.${postId}`);
  if (post.data?.[0]?.user_id !== profile.id) return go(`/help/${postId}`, "error", "Seul l’auteur du sujet peut choisir la solution.");
  await rest(`/help_comments?post_id=eq.${postId}&is_solution=eq.true`, { method: "PATCH", body: { is_solution: false }, prefer: "return=minimal" });
  const mark = await rest(`/help_comments?id=eq.${commentId}&post_id=eq.${postId}`, { method: "PATCH", body: { is_solution: true }, prefer: "return=minimal" });
  if (!mark.ok) return go(`/help/${postId}`, "error", `Impossible : ${mark.error}`);
  await rest(`/help_posts?id=eq.${postId}`, { method: "PATCH", body: { status: "resolved" }, prefer: "return=minimal" });
  revalidatePath(`/help/${postId}`);
  revalidatePath("/help");
  revalidatePath("/admin");
  return go(`/help/${postId}`, "ok", "Solution enregistrée : le sujet est résolu.");
}

export async function setHelpStatusAction(formData: FormData): Promise<void> {
  await requireStaff();
  const postId = str(formData, "post_id", 50);
  const status = oneOf(["open", "resolved"] as const, str(formData, "status", 10));
  const back = safePath(str(formData, "return_to", 200), `/help/${postId}`);
  if (!isUuid(postId) || !status) return go("/help", "error", "Requête invalide.");
  const res = await rest(`/help_posts?id=eq.${postId}`, { method: "PATCH", body: { status }, prefer: "return=minimal" });
  if (!res.ok) return go(back, "error", `Impossible : ${res.error}`);
  revalidatePath("/help");
  revalidatePath("/admin");
  return go(back, "ok", status === "resolved" ? "Sujet marqué comme résolu." : "Sujet rouvert.");
}

export async function deleteHelpPostAction(formData: FormData): Promise<void> {
  await requireProfile();
  const postId = str(formData, "post_id", 50);
  const back = safePath(str(formData, "return_to", 200), "/help");
  if (!isUuid(postId)) return go("/help", "error", "Requête invalide.");
  const res = await rest(`/help_posts?id=eq.${postId}`, { method: "DELETE", prefer: "return=minimal" });
  if (!res.ok) return go(back, "error", `Suppression impossible : ${res.error}`);
  revalidatePath("/help");
  revalidatePath("/admin");
  return go(back === `/help/${postId}` ? "/help" : back, "ok", "Sujet supprimé définitivement.");
}

export async function deleteHelpCommentAction(formData: FormData): Promise<void> {
  await requireProfile();
  const postId = str(formData, "post_id", 50);
  const commentId = str(formData, "comment_id", 50);
  if (!isUuid(postId) || !isUuid(commentId)) return go("/help", "error", "Requête invalide.");
  const res = await rest(`/help_comments?id=eq.${commentId}`, { method: "DELETE", prefer: "return=minimal" });
  if (!res.ok) return go(`/help/${postId}`, "error", `Suppression impossible : ${res.error}`);
  revalidatePath(`/help/${postId}`);
  return go(`/help/${postId}`, "ok", "Commentaire supprimé.");
}

export async function toggleHelpHeartAction(formData: FormData): Promise<void> {
  const profile = await requireProfile();
  const kind = oneOf(["post", "comment"] as const, str(formData, "kind", 10));
  const targetId = str(formData, "target_id", 50);
  const postId = str(formData, "post_id", 50);
  if (!kind || !isUuid(targetId) || !isUuid(postId)) return go("/help", "error", "Requête invalide.");
  const existing = await rest<unknown[]>(`/help_hearts?select=target_id&user_id=eq.${profile.id}&kind=eq.${kind}&target_id=eq.${targetId}`);
  const res =
    existing.data && existing.data.length > 0
      ? await rest(`/help_hearts?user_id=eq.${profile.id}&kind=eq.${kind}&target_id=eq.${targetId}`, { method: "DELETE", prefer: "return=minimal" })
      : await rest(`/help_hearts`, { method: "POST", body: { user_id: profile.id, kind, target_id: targetId }, prefer: "return=minimal" });
  if (!res.ok) return go(`/help/${postId}`, "error", `Impossible : ${res.error}`);
  revalidatePath(`/help/${postId}`);
  redirect(`/help/${postId}`);
}

// ---------------------------------------------------------------------------
// Signalements
// ---------------------------------------------------------------------------
export async function submitReportAction(formData: FormData): Promise<void> {
  const me = await requireProfile();
  const targetType = oneOf(TARGETS, str(formData, "target_type", 20));
  const targetId = str(formData, "target_id", 50);
  const reason = oneOf(REASONS, str(formData, "reason", 20));
  const details = str(formData, "details", 1000);
  const back = safePath(str(formData, "return_to", 200), "/dashboard");

  if (!targetType || !isUuid(targetId)) return go(back, "error", "Requête invalide.");
  if (!reason) return go(back, "error", "Choisis un motif de signalement.");
  if (reason === "other" && details.length < 5) return go(back, "error", "Pour le motif « Autre », la description est obligatoire.");

  // Cible : auteur visé + copie du texte signalé (il peut être modifié ensuite)
  let targetUser: string | null = null;
  let snapshot = "";
  if (targetType === "profile" || targetType === "username" || targetType === "bio") {
    const r = await supabaseFetch<{ id: string; username: string | null; bio: string | null }[]>("/rest/v1/rpc/public_profile_by_id", { method: "POST", body: { uid: targetId }, anon: true });
    const p = r.data?.[0];
    if (!p) return go(back, "error", "Profil introuvable.");
    targetUser = p.id;
    snapshot = targetType === "bio" ? p.bio ?? "(bio vide)" : p.username ?? "";
  } else if (targetType === "idea") {
    const r = await rest<{ user_id: string; title: string; description: string | null }[]>(`/feature_requests?select=user_id,title,description&id=eq.${targetId}`);
    const x = r.data?.[0];
    if (!x) return go(back, "error", "Idée introuvable.");
    targetUser = x.user_id;
    snapshot = `${x.title}\n${x.description ?? ""}`.trim();
  } else if (targetType === "help_post") {
    const r = await rest<{ user_id: string; title: string; description: string }[]>(`/help_posts?select=user_id,title,description&id=eq.${targetId}`);
    const x = r.data?.[0];
    if (!x) return go(back, "error", "Sujet introuvable.");
    targetUser = x.user_id;
    snapshot = `${x.title}\n${x.description}`;
  } else {
    const r = await rest<{ user_id: string; body: string }[]>(`/help_comments?select=user_id,body&id=eq.${targetId}`);
    const x = r.data?.[0];
    if (!x) return go(back, "error", "Commentaire introuvable.");
    targetUser = x.user_id;
    snapshot = x.body;
  }
  if (targetUser === me.id) return go(back, "error", "Tu ne peux pas signaler ton propre contenu.");

  const dup = await rest<unknown[]>(`/reports?select=id&reporter_id=eq.${me.id}&target_type=eq.${targetType}&target_id=eq.${targetId}&status=eq.open`);
  if (dup.data && dup.data.length > 0) return go(back, "error", "Tu as déjà signalé ce contenu : il est en cours d’examen.");

  const res = await rest(`/reports`, {
    method: "POST",
    prefer: "return=minimal",
    body: { reporter_id: me.id, target_type: targetType, target_id: targetId, target_user_id: targetUser, reason, details: details || null, snapshot: snapshot.slice(0, 1500) },
  });
  if (!res.ok) return go(back, "error", `Signalement impossible : ${res.error}`);

  const label = REPORT_TARGET_LABEL[targetType];
  const reasonLabel = REPORT_REASONS.find((r) => r.value === reason)?.label ?? reason;
  const html = emailLayout(
    `Nouveau signalement : ${label}`,
    `<p><b>Signalé par :</b> ${esc(me.username)}<br><b>Motif :</b> ${esc(reasonLabel)}</p>
     ${details ? `<p><b>Description :</b> ${esc(details)}</p>` : ""}
     <p><b>Contenu signalé :</b></p>
     <blockquote style="margin:0;padding:12px 16px;background:#fef2f2;border-left:4px solid #dc2626;border-radius:6px;white-space:pre-wrap">${esc(snapshot.slice(0, 800))}</blockquote>
     <p><a href="${esc(siteUrl())}/admin?tab=reports" style="color:#7c3aed">Ouvrir les signalements</a></p>`,
  );
  for (const to of await getStaffEmails()) await sendEmail({ to, subject: `Signalement : ${label} (${reasonLabel})`, html });

  revalidatePath("/admin");
  return go(back, "ok", "Signalement envoyé à l’équipe de modération. Merci !");
}

export async function updateReportAction(formData: FormData): Promise<void> {
  const staff = await requireStaff();
  const id = str(formData, "id", 50);
  const status = oneOf(["dismissed", "actioned", "open"] as const, str(formData, "status", 10));
  if (!isUuid(id) || !status) return go("/admin?tab=reports", "error", "Requête invalide.");
  const res = await rest(`/reports?id=eq.${id}`, { method: "PATCH", body: { status, handled_by: staff.id }, prefer: "return=minimal" });
  if (!res.ok) return go("/admin?tab=reports", "error", `Impossible : ${res.error}`);
  revalidatePath("/admin");
  return go("/admin?tab=reports", "ok", "Signalement mis à jour.");
}

export async function deleteReportedContentAction(formData: FormData): Promise<void> {
  const staff = await requireStaff();
  const id = str(formData, "id", 50);
  if (!isUuid(id)) return go("/admin?tab=reports", "error", "Requête invalide.");
  const r = await rest<{ target_type: string; target_id: string }[]>(`/reports?select=target_type,target_id&id=eq.${id}`);
  const rep = r.data?.[0];
  if (!rep) return go("/admin?tab=reports", "error", "Signalement introuvable.");
  const table = rep.target_type === "idea" ? "feature_requests" : rep.target_type === "help_post" ? "help_posts" : rep.target_type === "help_comment" ? "help_comments" : null;
  if (!table) return go("/admin?tab=reports", "error", "Ce type de contenu ne se supprime pas ici : utilise la gestion du membre.");
  const del = await rest(`/${table}?id=eq.${rep.target_id}`, { method: "DELETE", prefer: "return=minimal" });
  if (!del.ok) return go("/admin?tab=reports", "error", `Suppression impossible : ${del.error}`);
  await rest(`/reports?id=eq.${id}`, { method: "PATCH", body: { status: "actioned", handled_by: staff.id }, prefer: "return=minimal" });
  revalidatePath("/", "layout");
  return go("/admin?tab=reports", "ok", "Contenu supprimé et signalement traité.");
}
