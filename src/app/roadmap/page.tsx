import Link from "next/link";
import Flash from "@/components/Flash";
import Pill, { featureTone } from "@/components/Pill";
import ReportForm from "@/components/ReportForm";
import UserLink from "@/components/UserLink";
import { createFeatureRequestAction } from "@/app/actions";
import { voteFeatureAction } from "@/app/actions2";
import { getCurrentProfile, rest, type FeatureRequest } from "@/lib/supabase";
import { FEATURE_STATUS_LABEL, first, fmtDate } from "@/lib/format";
import { fetchUsernames } from "@/lib/users";
import { getLocks } from "@/lib/locks";

export const metadata = { title: "Boîte à idées & feuille de route" };
export const dynamic = "force-dynamic";

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function RoadmapPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const profile = await getCurrentProfile();
  const locks = await getLocks();

  const [ideasRes, votesRes, notesRes] = await Promise.all([
    rest<FeatureRequest[]>("/feature_requests?order=pinned_at.desc.nullslast,votes_count.desc,created_at.desc&limit=200", { anon: true }),
    profile ? rest<{ feature_id: string; value: number }[]>(`/feature_votes?select=feature_id,value&user_id=eq.${profile.id}`) : Promise.resolve(null),
    profile ? rest<{ feature_id: string; note: string }[]>("/idea_notes?select=feature_id,note") : Promise.resolve(null),
  ]);
  const notes: Record<string, string> = Object.fromEntries((notesRes?.data ?? []).map((n) => [n.feature_id, n.note]));
  const ideas = ideasRes.data ?? [];
  const names = await fetchUsernames(ideas.map((i) => i.user_id));
  const myVote: Record<string, number> = {};
  for (const v of votesRes?.data ?? []) myVote[v.feature_id] = v.value;

  return (
    <div className="ac-wrap page-in">
      <section className="panel ac-head">
        <div className="grow">
          <h1>Boîte à idées &amp; feuille de route</h1>
          <p className="muted">Propose des fonctionnalités, vote pour ou contre. Appuie à nouveau sur ton vote pour le retirer.</p>
        </div>
      </section>

      <Flash ok={first(sp.ok)} error={first(sp.error)} />

      <section className="ac-card">
        <h2>Proposer une idée</h2>
        {profile ? (
          <form action={createFeatureRequestAction} className="ac-form">
            <label className="ac-field"><span>Titre</span><input className="ac-input" name="title" minLength={4} maxLength={120} required /></label>
            <label className="ac-field"><span>Description (facultatif)</span><textarea className="ac-input" name="description" maxLength={2000} style={{ minHeight: 80 }} /></label>
            {locks.ideas && <p className="ac-warn" role="status">⛔ Les nouvelles idées sont temporairement désactivées (les votes restent possibles).</p>}
            <div><button type="submit" className="btn btn-primary" disabled={locks.ideas}>Proposer</button></div>
          </form>
        ) : (
          <p className="muted"><Link href="/login?next=/roadmap">Connecte-toi</Link> pour proposer une idée ou voter.</p>
        )}
      </section>

      <section>
        <h2 className="sec-title">Idées ({ideas.length})</h2>
        {ideas.length === 0 ? <p className="muted">Aucune idée pour l’instant : lance-toi !</p> : (
          <div className="ac-list">
            {ideas.map((f) => {
              const v = myVote[f.id] ?? 0;
              return (
                <article key={f.id} id={`idee-${f.id}`} className="ac-item ac-idea">
                  <div className="ac-votes">
                    {profile ? (
                      <>
                        <form action={voteFeatureAction}>
                          <input type="hidden" name="feature_id" value={f.id} /><input type="hidden" name="value" value="1" />
                          <button type="submit" className={`ac-vote${v === 1 ? " on" : ""}`} aria-pressed={v === 1} aria-label="Voter pour"><span aria-hidden="true">▲</span><b>{f.votes_up}</b></button>
                        </form>
                        <form action={voteFeatureAction}>
                          <input type="hidden" name="feature_id" value={f.id} /><input type="hidden" name="value" value="-1" />
                          <button type="submit" className={`ac-vote down${v === -1 ? " on" : ""}`} aria-pressed={v === -1} aria-label="Voter contre"><span aria-hidden="true">▼</span><b>{f.votes_down}</b></button>
                        </form>
                      </>
                    ) : (
                      <>
                        <Link href="/login?next=/roadmap" className="ac-vote" aria-label="Se connecter pour voter"><span aria-hidden="true">▲</span><b>{f.votes_up}</b></Link>
                        <Link href="/login?next=/roadmap" className="ac-vote down" aria-label="Se connecter pour voter"><span aria-hidden="true">▼</span><b>{f.votes_down}</b></Link>
                      </>
                    )}
                  </div>
                  <div className="grow">
                    <div className="ac-meta">
                      {f.pinned_at && <Pill tone="violet">📌 Épinglée</Pill>}
                      <Pill tone={featureTone[f.status]}>{FEATURE_STATUS_LABEL[f.status]}</Pill>
                      <span>Score : {f.votes_count > 0 ? `+${f.votes_count}` : f.votes_count}</span>
                      <span>par <UserLink username={names[f.user_id]} /></span>
                      <span>{fmtDate(f.created_at)}</span>
                    </div>
                    <h3 style={{ margin: 0 }}>{f.title}</h3>
                    {f.description && <p className="muted" style={{ whiteSpace: "pre-wrap", margin: 0 }}>{f.description}</p>}
                    {notes[f.id] && (
                      <p className="ac-note"><b>📝 Note de l’équipe{f.user_id === profile?.id ? " pour toi" : " (visible par l’auteur)"} :</b>{"\n"}{notes[f.id]}</p>
                    )}
                    {profile && f.user_id !== profile.id && <ReportForm targetType="idea" targetId={f.id} returnTo={`/roadmap#idee-${f.id}`} label="Signaler cette idée" />}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
