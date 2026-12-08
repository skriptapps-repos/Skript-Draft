import Link from "next/link";
import { redirect } from "next/navigation";
import BadgePill from "@/components/BadgePill";
import Flash from "@/components/Flash";
import Pill, { roleTone } from "@/components/Pill";
import { applyBetaAction, logoutAction, revokeBetaAction } from "@/app/actions";
import { banMessage, isBanned } from "@/lib/act";
import { getCurrentProfile, getCurrentUser, rest } from "@/lib/supabase";
import { ROLE_LABEL, betaRetryDate, first, fmtDate } from "@/lib/format";
import StatsGrid from "@/components/StatsGrid";
import { getRarity, getUserStats } from "@/lib/users";

export const metadata = { title: "Profil" };
export const dynamic = "force-dynamic";

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function DashboardPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const profile = await getCurrentProfile();
  if (!profile) {
    const user = await getCurrentUser();
    if (!user) redirect("/login?error=" + encodeURIComponent("Connecte-toi pour accéder à ton profil."));
    const probe = await rest(`/profiles?id=eq.${user.id}&select=id`);
    return (
      <div className="ac-wrap page-in">
        <section className="panel">
          <h1>Profil introuvable</h1>
          <p className="muted">Ton compte existe, mais son profil n’a pas pu être chargé. Envoie-moi le détail technique ci-dessous.</p>
          <p className="ac-alert err" style={{ wordBreak: "break-word" }}>
            Compte : {user.email} ({user.id})<br />
            Lecture de la table profiles : HTTP {probe.status} — {probe.error ?? "requête réussie mais aucune ligne pour cet identifiant"}
          </p>
          <form action={logoutAction}><button type="submit" className="btn">Se déconnecter</button></form>
        </section>
      </div>
    );
  }

  const [rarity, stats] = await Promise.all([getRarity(), getUserStats(profile.id)]);
  const isVip = profile.role === "beta" || profile.role === "admin";
  const retry = betaRetryDate(profile.beta_rejected_at);
  const canApply = profile.role === "user" && (profile.beta_status === "none" || (profile.beta_status === "rejected" && !retry));
  const isStaff = profile.role === "admin" || profile.role === "moderator";
  const name = profile.username ?? "Membre";

  return (
    <div className="ac-wrap page-in">
      <Flash ok={first(sp.ok)} error={first(sp.error)} />
      {isBanned(profile) && <p className="ac-alert err" role="alert">{banMessage(profile)}</p>}

      <section className="panel" id="profil">
        <div className="ac-head">
          <div className="grow">
            <h1>{name}</h1>
            <p className="muted">{profile.email}</p>
            <div className="ac-badges">
              <Pill tone={roleTone[profile.role]}>{ROLE_LABEL[profile.role]}</Pill>
              <BadgePill id={profile.badge_title} pct={profile.badge_title ? rarity[profile.badge_title] : null} />
              <span className="muted small">Membre depuis le {fmtDate(profile.created_at)}</span>
            </div>
            {profile.bio && <p className="ac-bio">{profile.bio}</p>}
          </div>
          <div className="ac-actions">
            <Link className="btn btn-primary" href="/settings">Paramètres</Link>
            <Link className="btn" href={`/u/${encodeURIComponent(name)}`}>Mon profil public</Link>
            <form action={logoutAction}><button type="submit" className="btn">Se déconnecter</button></form>
          </div>
        </div>
      </section>

      <section className="ac-card">
        <h2>Mes statistiques</h2>
        <StatsGrid stats={stats} hideEmpty />
      </section>

      <section className="ac-links" aria-label="Accès rapides">
        <Link href="/settings" className="ac-link-card"><b>⚙️ Paramètres</b><span>Pseudo, bio, config PC, badge, mot de passe, thème, notifications</span></Link>
        <Link href="/friends" className="ac-link-card"><b>👥 Mes amis</b><span>Demandes, liste d’amis, confidentialité</span></Link>
        <Link href="/help" className="ac-link-card"><b>💬 Forum d’aide</b><span>Poser une question ou aider les autres</span></Link>
        <Link href="/bug" className="ac-link-card"><b>🐞 Signaler un bug</b><span>Version, config PC et description</span></Link>
        <Link href="/roadmap" className="ac-link-card"><b>💡 Boîte à idées</b><span>Proposer et voter pour des fonctionnalités</span></Link>
        {isVip && <Link href="/beta" className="ac-link-card vip"><b>🧪 Zone bêta</b><span>Versions bêta et bugs de la bêta</span></Link>}
        {isStaff && <Link href="/admin" className="ac-link-card vip"><b>🛡️ {profile.role === "admin" ? "Administration" : "Modération"}</b><span>Panneau de gestion</span></Link>}
      </section>

      <section className={`ac-card${isVip ? " vip" : ""}`} id="beta">
        <h2>Programme Bêta-Testeur</h2>

        {canApply && (
          <>
            <p className="muted">Teste les versions en avant-première et aide à les améliorer. Dis-nous pourquoi tu veux participer.</p>
            {profile.beta_status === "rejected" && <p className="muted small">Ta précédente candidature avait été refusée : tu peux de nouveau postuler.</p>}
            <form action={applyBetaAction} className="ac-form">
              <label className="ac-field">
                <span>Ta motivation</span>
                <textarea className="ac-input" name="motivation" minLength={20} maxLength={2000} required placeholder="Ce que tu utilises dans Skript Draft, ce que tu aimerais tester…" />
              </label>
              <button type="submit" className="btn btn-primary">Postuler au programme Bêta</button>
            </form>
          </>
        )}

        {profile.beta_status === "pending" && <p className="ac-alert ok" role="status">⏳ Candidature en cours d’examen par l’administrateur. Tu recevras une réponse par e-mail.</p>}

        {profile.role === "user" && profile.beta_status === "rejected" && retry && (
          <p className="ac-alert err" role="status">Ta candidature a été refusée. Tu pourras postuler à nouveau à partir du {fmtDate(retry.toISOString())}.</p>
        )}

        {isVip && (
          <>
            <p className="muted">Tu fais partie du programme. <Link href="/beta" className="ac-underline">Ouvrir la zone Bêta-Testeur</Link></p>
            {profile.role === "beta" && (
              <details className="ac-revoke">
                <summary>Révoquer mon titre de bêta-testeur</summary>
                <p className="muted small">Tu perdras l’accès aux versions bêta. Tu pourras postuler à nouveau plus tard.</p>
                <form action={revokeBetaAction}><button type="submit" className="btn ac-btn-danger">Confirmer la révocation</button></form>
              </details>
            )}
          </>
        )}
      </section>
    </div>
  );
}
