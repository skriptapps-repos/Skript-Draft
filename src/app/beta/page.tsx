import Link from "next/link";
import { redirect } from "next/navigation";
import BugForm from "@/components/BugForm";
import Flash from "@/components/Flash";
import Pill from "@/components/Pill";
import TextBlock from "@/components/TextBlock";
import BetaDownloadLink from "@/components/BetaDownloadLink";
import { getLocks } from "@/lib/locks";
import { revokeBetaAction } from "@/app/actions";
import { betaSupersededBy, getBetaVersions, getPublicVersions } from "@/lib/app-data";
import { getCurrentProfile, rest, type Changelog } from "@/lib/supabase";
import { RELEASE_TYPE_LABEL, first, fmtDate } from "@/lib/format";

export const metadata = { title: "Zone bêta" };
export const dynamic = "force-dynamic";

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function BetaPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login?next=/beta&error=" + encodeURIComponent("Connecte-toi pour accéder à la zone bêta."));
  if (profile.role !== "beta" && profile.role !== "admin") {
    redirect("/dashboard?error=" + encodeURIComponent("La zone bêta est réservée aux bêta-testeurs. Postule depuis ton profil."));
  }

  const locks = await getLocks();
  const [res, versions, stableVersions] = await Promise.all([
    rest<Changelog[]>("/changelogs?channel=eq.beta&is_published=eq.true&order=published_at.desc&limit=30"),
    getBetaVersions(),
    getPublicVersions(),
  ]);
  const items = res.data ?? [];

  return (
    <div className="ac-wrap page-in">
      <section className="panel ac-head">
        <div className="grow">
          <h1>Zone Bêta-Testeur</h1>
          <p className="muted">Versions bêta exclusives et notes de version. Merci de ne pas partager ces liens.</p>
        </div>
        <Link className="btn" href="/dashboard">Retour au profil</Link>
      </section>
      <Flash ok={first(sp.ok)} error={first(sp.error)} />

      <section className="ac-card vip">
        <h2>Versions bêta</h2>
        {items.length === 0 ? <p className="muted">Aucune version bêta publiée pour l’instant.</p> : (
          <div className="ac-list">
            {items.map((v) => {
              const supersededBy = betaSupersededBy(v.version, stableVersions);
              return (
              <article key={v.id} className={`ac-item${supersededBy ? " outdated" : ""}`}>
                <div className="ac-meta"><Pill tone="violet">v{v.version}</Pill><Pill>{RELEASE_TYPE_LABEL[v.release_type]}</Pill><span>{fmtDate(v.published_at)}</span></div>
                <h3>{v.title}</h3>
                {supersededBy && (
                  <p className="ac-warn strong" role="alert">
                    🚫 La version stable {supersededBy} est sortie, alors que cette bêta n’est pas stable : son téléchargement n’est pas recommandé. Passe plutôt sur la version stable.
                  </p>
                )}
                <p className="ac-warn" role="note">
                  ⚠️ Version non stable, téléchargement non recommandé si vous avez des fichiers importants : une perte de données peut arriver sur une version bêta.
                </p>
                <TextBlock text={v.content} />
                <div className="ac-actions">
                  {v.download_url && <BetaDownloadLink locked={locks.betaDl} className="btn btn-primary" href={v.download_url}>Installateur (setup)</BetaDownloadLink>}
                  {v.portable_url && <BetaDownloadLink locked={locks.betaDl} className="btn" href={v.portable_url}>Version portable</BetaDownloadLink>}
                </div>
              </article>
              );
            })}
          </div>
        )}
      </section>

      <section className="ac-card" id="beta-bugs">
        <h2>Signaler un bug de la bêta</h2>
        <p className="muted small">Seules les versions bêta publiées sont proposées.</p>
        {locks.bugs ? (
          <p className="ac-warn" role="status">⛔ Les rapports de bug sont temporairement désactivés.</p>
        ) : (
          <BugForm channel="beta" versions={versions} windowsVersion={profile.windows_version ?? ""} pc={profile.pc_config} />
        )}
      </section>

      {profile.role === "beta" && (
        <details className="ac-revoke">
          <summary>Révoquer mon titre de bêta-testeur</summary>
          <p className="muted small">Tu perdras l’accès aux versions bêta. Tu pourras postuler à nouveau plus tard.</p>
          <form action={revokeBetaAction}><button type="submit" className="btn ac-btn-danger">Confirmer la révocation</button></form>
        </details>
      )}
    </div>
  );
}
