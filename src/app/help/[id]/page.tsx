import Link from "next/link";
import { notFound } from "next/navigation";
import Flash from "@/components/Flash";
import Pill from "@/components/Pill";
import ReportForm from "@/components/ReportForm";
import UserLink from "@/components/UserLink";
import {
  addHelpCommentAction,
  deleteHelpCommentAction,
  deleteHelpPostAction,
  markSolutionAction,
  setHelpStatusAction,
  toggleHelpHeartAction,
} from "@/app/actions2";
import { getCurrentProfile, rest, type HelpComment, type HelpPost } from "@/lib/supabase";
import { first, fmtDateTime } from "@/lib/format";
import { isUuid } from "@/lib/act";
import { fetchUsernames } from "@/lib/users";

export const dynamic = "force-dynamic";

type SP = Promise<Record<string, string | string[] | undefined>>;

export const metadata = { title: "Forum d’aide" };

function Heart({ kind, targetId, postId, count, mine, canVote }: { kind: "post" | "comment"; targetId: string; postId: string; count: number; mine: boolean; canVote: boolean }) {
  if (!canVote) return <span className="ac-heart">♥ {count}</span>;
  return (
    <form action={toggleHelpHeartAction} style={{ display: "inline" }}>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="target_id" value={targetId} />
      <input type="hidden" name="post_id" value={postId} />
      <button type="submit" className={`ac-heart${mine ? " on" : ""}`} aria-pressed={mine} aria-label={mine ? "Retirer mon cœur" : "Mettre un cœur"}>♥ {count}</button>
    </form>
  );
}

export default async function HelpThreadPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { id } = await params;
  const sp = await searchParams;
  if (!isUuid(id)) notFound();

  const [me, postRes, commentsRes] = await Promise.all([
    getCurrentProfile(),
    rest<HelpPost[]>(`/help_posts?select=*&id=eq.${id}`, { anon: true }),
    rest<HelpComment[]>(`/help_comments?select=*&post_id=eq.${id}&order=created_at.asc`, { anon: true }),
  ]);
  const post = postRes.data?.[0];
  if (!post) notFound();
  const comments = commentsRes.data ?? [];

  const targetIds = [post.id, ...comments.map((c) => c.id)];
  const [names, heartsRes] = await Promise.all([
    fetchUsernames([post.user_id, ...comments.map((c) => c.user_id)]),
    rest<{ user_id: string; kind: string; target_id: string }[]>(`/help_hearts?select=user_id,kind,target_id&target_id=in.(${targetIds.join(",")})`, { anon: true }),
  ]);
  const count: Record<string, number> = {};
  const mine = new Set<string>();
  for (const h of heartsRes.data ?? []) {
    count[h.target_id] = (count[h.target_id] ?? 0) + 1;
    if (me && h.user_id === me.id) mine.add(h.target_id);
  }

  const isStaff = me?.role === "admin" || me?.role === "moderator";
  const isOwner = me?.id === post.user_id;
  const open = post.status === "open";
  const back = `/help/${post.id}`;

  return (
    <div className="ac-wrap page-in">
      <Flash ok={first(sp.ok)} error={first(sp.error)} />
      <p><Link href="/help" className="ac-underline">← Tous les sujets</Link></p>

      <section className="panel">
        <div className="ac-meta">
          <Pill tone={open ? "warn" : "ok"}>{open ? "Ouvert" : "Résolu"}</Pill>
          <UserLink username={names[post.user_id]} />
          <span>{fmtDateTime(post.created_at)}</span>
          <Heart kind="post" targetId={post.id} postId={post.id} count={count[post.id] ?? 0} mine={mine.has(post.id)} canVote={!!me} />
        </div>
        <h1 style={{ margin: ".4rem 0" }}>{post.title}</h1>
        <p style={{ whiteSpace: "pre-wrap" }}>{post.description}</p>
        <div className="ac-actions">
          {me && !isOwner && <ReportForm targetType="help_post" targetId={post.id} returnTo={back} label="Signaler ce sujet" />}
          {isStaff && (
            <form action={setHelpStatusAction}>
              <input type="hidden" name="post_id" value={post.id} />
              <input type="hidden" name="status" value={open ? "resolved" : "open"} />
              <input type="hidden" name="return_to" value={back} />
              <button type="submit" className="btn">{open ? "Marquer comme résolu" : "Rouvrir le sujet"}</button>
            </form>
          )}
          {(isStaff || isOwner) && (
            <details className="ac-revoke">
              <summary>Supprimer le sujet</summary>
              <form action={deleteHelpPostAction}>
                <input type="hidden" name="post_id" value={post.id} />
                <input type="hidden" name="return_to" value="/help" />
                <button type="submit" className="btn ac-btn-danger">Confirmer la suppression</button>
              </form>
            </details>
          )}
        </div>
      </section>

      <section>
        <h2 className="sec-title">Réponses ({comments.length})</h2>
        <div className="ac-list">
          {comments.map((c) => (
            <article key={c.id} id={`c-${c.id}`} className={`ac-item${c.is_solution ? " solution" : ""}`}>
              <div className="ac-meta">
                {c.is_solution && <Pill tone="ok">✅ Solution</Pill>}
                <UserLink username={names[c.user_id]} />
                <span>{fmtDateTime(c.created_at)}</span>
                <Heart kind="comment" targetId={c.id} postId={post.id} count={count[c.id] ?? 0} mine={mine.has(c.id)} canVote={!!me} />
              </div>
              <p style={{ whiteSpace: "pre-wrap", margin: 0 }}>{c.body}</p>
              <div className="ac-actions">
                {isOwner && open && (
                  <form action={markSolutionAction}>
                    <input type="hidden" name="post_id" value={post.id} />
                    <input type="hidden" name="comment_id" value={c.id} />
                    <button type="submit" className="btn btn-primary">C’est la solution</button>
                  </form>
                )}
                {me && c.user_id !== me.id && <ReportForm targetType="help_comment" targetId={c.id} returnTo={back} label="Signaler" />}
                {(isStaff || c.user_id === me?.id) && (
                  <form action={deleteHelpCommentAction}>
                    <input type="hidden" name="post_id" value={post.id} />
                    <input type="hidden" name="comment_id" value={c.id} />
                    <button type="submit" className="btn ac-btn-danger">Supprimer</button>
                  </form>
                )}
              </div>
            </article>
          ))}
          {comments.length === 0 && <p className="muted">Aucune réponse pour l’instant.</p>}
        </div>
      </section>

      <section className="ac-card">
        {!open ? (
          <p className="muted">Ce sujet est résolu et fermé : il n’accepte plus de réponses.</p>
        ) : me ? (
          <form action={addHelpCommentAction} className="ac-form">
            <input type="hidden" name="post_id" value={post.id} />
            <label className="ac-field"><span>Ta réponse</span><textarea className="ac-input" name="body" minLength={2} maxLength={3000} required /></label>
            <div><button type="submit" className="btn btn-primary">Répondre</button></div>
          </form>
        ) : (
          <p className="muted"><Link href={`/login?next=${encodeURIComponent(back)}`}>Connecte-toi</Link> pour répondre.</p>
        )}
      </section>
    </div>
  );
}
