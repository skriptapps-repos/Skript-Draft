import Link from "next/link";
import BugForm from "@/components/BugForm";
import Flash from "@/components/Flash";
import Pill, { bugTone, severityTone } from "@/components/Pill";
import { getPublicVersions } from "@/lib/app-data";
import { getLocks } from "@/lib/locks";
import { SUPABASE_URL, getCurrentProfile, rest, type BugReport } from "@/lib/supabase";
import { BUG_STATUS_LABEL, SEVERITY_LABEL, first, fmtDateTime } from "@/lib/format";

export const metadata = { title: "Signaler un bug" };
export const dynamic = "force-dynamic";

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function BugPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const profile = await getCurrentProfile();
  const locks = await getLocks();
  const [versions, mine] = await Promise.all([
    getPublicVersions(),
    profile ? rest<BugReport[]>(`/bug_reports?user_id=eq.${profile.id}&order=created_at.desc`) : Promise.resolve(null),
  ]);
  const bugs = mine?.data ?? [];

  return (
    <div className="ac-wrap page-in">
      <section className="panel ac-head">
        <div className="grow">
          <h1>Signaler un bug</h1>
          <p className="muted">
            {profile ? "Ton rapport sera lié à ton compte : tu pourras suivre son statut ci-dessous." : (
              <>Tu n’as pas besoin de compte : ton rapport peut être envoyé de façon anonyme. <Link href="/login">Connecte-toi</Link> si tu veux suivre son statut.</>
            )}
          </p>
        </div>
      </section>

      <Flash ok={first(sp.ok)} error={first(sp.error)} />

      <section className="ac-card">
        <p className="muted small">Seules les versions publiées publiquement sont proposées.</p>
        {locks.bugs ? (
          <p className="ac-warn" role="status">⛔ Les rapports de bug sont temporairement désactivés. Réessaie plus tard.</p>
        ) : (
          <BugForm channel="stable" versions={versions} windowsVersion={profile?.windows_version ?? ""} pc={profile?.pc_config} anonymous={!profile} />
        )}
      </section>

      {profile && (
        <section className="ac-card">
          <h2>Mes rapports ({bugs.length})</h2>
          {bugs.length === 0 ? <p className="muted">Tu n’as encore signalé aucun bug.</p> : (
            <div className="ac-list">
              {bugs.map((b) => (
                <article key={b.id} className={`ac-item${b.severity === "critical" && b.status !== "closed" && b.status !== "resolved" ? " hot" : ""}`}>
                  <div className="ac-meta">
                    <Pill tone={bugTone[b.status]}>{BUG_STATUS_LABEL[b.status]}</Pill>
                    <Pill tone={severityTone[b.severity]}>{SEVERITY_LABEL[b.severity]}</Pill>
                    {b.channel === "beta" && <Pill tone="violet">Bêta</Pill>}
                    {b.app_version && <span>v{b.app_version}</span>}
                    {b.windows_version && <span>{b.windows_version}</span>}
                    <span>{fmtDateTime(b.created_at)}</span>
                  </div>
                  <h4>{b.title}</h4>
                  <p className="ac-quote">{b.description}</p>
                  {b.screenshot_path && (
                    <a href={`${SUPABASE_URL}/storage/v1/object/public/bug-screenshots/${b.screenshot_path}`} target="_blank" rel="noopener noreferrer">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={`${SUPABASE_URL}/storage/v1/object/public/bug-screenshots/${b.screenshot_path}`} alt="Capture d’écran jointe" className="ac-shot-preview" loading="lazy" />
                    </a>
                  )}
                  {b.admin_note && <p className="ac-note"><b>Réponse de l’équipe :</b>{"\n"}{b.admin_note}</p>}
                </article>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
