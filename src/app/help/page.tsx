import Link from "next/link";
import Flash from "@/components/Flash";
import Pill from "@/components/Pill";
import UserLink from "@/components/UserLink";
import { createHelpPostAction } from "@/app/actions2";
import { getCurrentProfile, rest, type HelpPost } from "@/lib/supabase";
import { first, fmtDate } from "@/lib/format";
import { fetchUsernames } from "@/lib/users";
import { getLocks } from "@/lib/locks";

export const metadata = { title: "Forum d’aide" };
export const dynamic = "force-dynamic";

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function HelpPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const profile = await getCurrentProfile();
  const locks = await getLocks();
  const res = await rest<HelpPost[]>("/help_posts?select=*&order=created_at.desc&limit=200", { anon: true });
  const posts = [...(res.data ?? [])].sort((a, b) => (a.status === b.status ? 0 : a.status === "open" ? -1 : 1));
  const ids = posts.map((p) => p.id);
  const [names, comments] = await Promise.all([
    fetchUsernames(posts.map((p) => p.user_id)),
    ids.length ? rest<{ post_id: string }[]>(`/help_comments?select=post_id&post_id=in.(${ids.join(",")})`, { anon: true }) : Promise.resolve(null),
  ]);
  const counts: Record<string, number> = {};
  for (const c of comments?.data ?? []) counts[c.post_id] = (counts[c.post_id] ?? 0) + 1;

  return (
    <div className="ac-wrap page-in">
      <section className="panel ac-head">
        <div className="grow">
          <h1>Forum d’aide</h1>
          <p className="muted">Pose une question, les autres membres et l’équipe te répondent. L’auteur du sujet choisit la réponse qui l’a aidé : le sujet est alors résolu.</p>
        </div>
      </section>
      <Flash ok={first(sp.ok)} error={first(sp.error)} />

      <section className="ac-card">
        <h2>Poser une question</h2>
        {profile ? (
          <form action={createHelpPostAction} className="ac-form">
            <label className="ac-field"><span>Sujet</span><input className="ac-input" name="title" minLength={4} maxLength={140} required /></label>
            <label className="ac-field"><span>Description</span><textarea className="ac-input" name="description" minLength={10} maxLength={5000} required /></label>
            {locks.help && <p className="ac-warn" role="status">⛔ La création de nouveaux sujets est temporairement désactivée (tu peux toujours répondre aux sujets existants).</p>}
            <div><button type="submit" className="btn btn-primary" disabled={locks.help}>Publier</button></div>
          </form>
        ) : (
          <p className="muted"><Link href="/login?next=/help">Connecte-toi</Link> pour poser une question ou répondre.</p>
        )}
      </section>

      <section>
        <h2 className="sec-title">Sujets ({posts.length})</h2>
        {posts.length === 0 ? <p className="muted">Aucun sujet pour l’instant.</p> : (
          <div className="ac-list">
            {posts.map((p) => (
              <article key={p.id} className="ac-item hover">
                <div className="ac-meta">
                  <Pill tone={p.status === "open" ? "warn" : "ok"}>{p.status === "open" ? "Ouvert" : "Résolu"}</Pill>
                  <UserLink username={names[p.user_id]} />
                  <span>{fmtDate(p.created_at)}</span>
                  <span>💬 {counts[p.id] ?? 0}</span>
                </div>
                <h3 style={{ margin: 0 }}><Link href={`/help/${p.id}`} className="ac-user">{p.title}</Link></h3>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
