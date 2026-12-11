import Link from "next/link";
import Pill from "@/components/Pill";
import TextBlock from "@/components/TextBlock";
import DlLink from "@/components/DlLink";
import { getLocks } from "@/lib/locks";
import { getCurrentProfile, rest, type Changelog } from "@/lib/supabase";
import { RELEASE_TYPE_LABEL, fmtDate } from "@/lib/format";

export const metadata = { title: "Changelogs" };
export const dynamic = "force-dynamic";

export default async function ChangelogsPage() {
  const profile = await getCurrentProfile();
  const locks = await getLocks();
  const isBeta = profile?.role === "beta" || profile?.role === "admin";

  const [stableRes, betaRes] = await Promise.all([
    rest<Changelog[]>("/changelogs?channel=eq.stable&is_published=eq.true&order=published_at.desc&limit=100"),
    isBeta ? rest<Changelog[]>("/changelogs?channel=eq.beta&is_published=eq.true&order=published_at.desc&limit=100") : Promise.resolve(null),
  ]);
  const stable = stableRes.data ?? [];
  const beta = betaRes?.data ?? [];

  return (
    <div className="ac-wrap page-in">
      <section className="panel ac-head">
        <div className="grow">
          <h1>Changelogs</h1>
          <p className="muted">Toutes les versions stables publiées de Skript Draft.</p>
        </div>
      </section>

      {isBeta && (
        <aside className="ac-card vip" role="note">
          <h3>Zone Bêta-Testeur</h3>
          <p>
            {beta.length > 0
              ? `${beta.length} version${beta.length > 1 ? "s" : ""} bêta disponible${beta.length > 1 ? "s" : ""}, la dernière étant la v${beta[0].version}.`
              : "Aucune version bêta publiée pour l’instant."}{" "}
            <Link href="/dashboard#beta" className="ac-underline">Ouvrir la zone Bêta-Testeur</Link>
          </p>
        </aside>
      )}

      {stable.length === 0 ? (
        <p className="muted">Aucune version publiée pour l’instant.</p>
      ) : (
        <div className="ac-list">
          {stable.map((c, i) => (
            <article key={c.id} id={`v${c.version}`} className="ac-item">
              <div className="ac-meta">
                <Pill tone={i === 0 ? "violet" : "neutral"}>v{c.version}</Pill>
                <Pill>{RELEASE_TYPE_LABEL[c.release_type]}</Pill>
                {i === 0 && <Pill tone="ok">Dernière version</Pill>}
                <span>{fmtDate(c.published_at)}</span>
              </div>
              <h3>{c.title}</h3>
              <TextBlock text={c.content} />
              {(c.download_url || c.portable_url) && (
                <div className="ac-actions">
                  {c.download_url && <DlLink locked={i === 0 ? locks.allDl : locks.oldDl} className={i === 0 ? "btn btn-primary" : "btn"} href={c.download_url}>Installateur (setup)</DlLink>}
                  {c.portable_url && <DlLink locked={i === 0 ? locks.allDl : locks.oldDl} className="btn" href={c.portable_url}>Version portable</DlLink>}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
