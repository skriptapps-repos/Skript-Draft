import Link from "next/link";
import { notFound } from "next/navigation";
import BadgePill from "@/components/BadgePill";
import Flash from "@/components/Flash";
import Pill, { roleTone } from "@/components/Pill";
import ReportForm from "@/components/ReportForm";
import StatsGrid from "@/components/StatsGrid";
import UserLink from "@/components/UserLink";
import { removeFriendAction, sendFriendRequestAction } from "@/app/actions2";
import { BADGES } from "@/lib/badges";
import { getCurrentProfile, rest, supabaseFetch, type Friendship } from "@/lib/supabase";
import { FEATURE_STATUS_LABEL } from "@/lib/format";
import { ROLE_LABEL, first, fmtDate } from "@/lib/format";
import { describePc } from "@/lib/pc";
import { getBadgesOf, getPublicProfile, getRarity, getUserStats } from "@/lib/users";

export const dynamic = "force-dynamic";

type SP = Promise<Record<string, string | string[] | undefined>>;

export async function generateMetadata({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  return { title: `Profil de ${decodeURIComponent(username)}` };
}

export default async function PublicProfilePage({ params, searchParams }: { params: Promise<{ username: string }>; searchParams: SP }) {
  const { username: raw } = await params;
  const sp = await searchParams;
  const username = decodeURIComponent(raw);
  const target = await getPublicProfile(username);
  if (!target) notFound();

  const me = await getCurrentProfile();
  const isMe = me?.id === target.id;

  const [stats, postedNews, postedIdeas] = await Promise.all([
    getUserStats(target.id),
    rest<{ id: string; title: string; slug: string; published_at: string }[]>(`/news?select=id,title,slug,published_at&author_id=eq.${target.id}&is_published=eq.true&order=published_at.desc&limit=10`, { anon: true }),
    rest<{ id: string; title: string; status: keyof typeof FEATURE_STATUS_LABEL; votes_count: number }[]>(`/feature_requests?select=id,title,status,votes_count&user_id=eq.${target.id}&order=created_at.desc&limit=20`, { anon: true }),
  ]);

  const [rarity, unlocked, hearts, votes, friends, link] = await Promise.all([
    getRarity(),
    getBadgesOf(target.id),
    rest<{ news_id: string }[]>(`/news_hearts?select=news_id&user_id=eq.${target.id}`, { anon: true }),
    rest<{ feature_id: string; value: number }[]>(`/feature_votes?select=feature_id,value&user_id=eq.${target.id}`, { anon: true }),
    supabaseFetch<{ friend_id: string; friend_username: string }[]>("/rest/v1/rpc/visible_friends", { method: "POST", body: { target: target.id } }),
    me && !isMe
      ? rest<Friendship[]>(`/friendships?select=*&or=(and(requester.eq.${me.id},addressee.eq.${target.id}),and(requester.eq.${target.id},addressee.eq.${me.id}))`)
      : Promise.resolve(null),
  ]);

  const newsIds = (hearts.data ?? []).map((h) => h.news_id);
  const ideaIds = (votes.data ?? []).map((v) => v.feature_id);
  const [newsRes, ideasRes] = await Promise.all([
    newsIds.length ? rest<{ id: string; title: string; slug: string }[]>(`/news?select=id,title,slug&id=in.(${newsIds.join(",")})`, { anon: true }) : Promise.resolve(null),
    ideaIds.length ? rest<{ id: string; title: string }[]>(`/feature_requests?select=id,title&id=in.(${ideaIds.join(",")})`, { anon: true }) : Promise.resolve(null),
  ]);
  const newsMap = Object.fromEntries((newsRes?.data ?? []).map((n) => [n.id, n]));
  const ideaMap = Object.fromEntries((ideasRes?.data ?? []).map((i) => [i.id, i.title]));
  const rel = link?.data?.[0];
  const pcRows = describePc(target.pc_config);
  const friendList = friends.data ?? [];

  return (
    <div className="ac-wrap page-in">
      <Flash ok={first(sp.ok)} error={first(sp.error)} />
      {target.is_banned && <p className="ac-alert err" role="alert">Ce compte est actuellement suspendu.</p>}

      <section className="panel">
        <div className="ac-head">
          <div className="grow">
            <h1>{target.username}</h1>
            <div className="ac-badges">
              <Pill tone={roleTone[target.role]}>{ROLE_LABEL[target.role]}</Pill>
              <BadgePill id={target.badge_title} pct={target.badge_title ? rarity[target.badge_title] : null} />
              <span className="muted small">Inscrit le {fmtDate(target.created_at)}</span>
            </div>
            {target.bio ? <p className="ac-bio">{target.bio}</p> : <p className="muted small">Aucune bio.</p>}
          </div>
          <div className="ac-actions">
            {isMe && <Link className="btn btn-primary" href="/settings">Modifier mon profil</Link>}
            {me?.role === "admin" && <Link className="btn btn-primary" href={`/admin?tab=members&user=${target.id}`}>Gérer le compte</Link>}
            {me && !isMe && !rel && (
              <form action={sendFriendRequestAction}>
                <input type="hidden" name="target_id" value={target.id} />
                <input type="hidden" name="return_to" value={`/u/${encodeURIComponent(target.username ?? "")}`} />
                <button type="submit" className="btn btn-primary">Ajouter en ami</button>
              </form>
            )}
            {me && !isMe && rel?.status === "pending" && rel.requester === me.id && <span className="ac-pill info">Demande envoyée</span>}
            {me && !isMe && rel?.status === "pending" && rel.addressee === me.id && <Link className="btn btn-primary" href="/friends">Répondre à sa demande</Link>}
            {me && !isMe && rel?.status === "accepted" && (
              <form action={removeFriendAction}>
                <input type="hidden" name="id" value={rel.id} />
                <input type="hidden" name="return_to" value={`/u/${encodeURIComponent(target.username ?? "")}`} />
                <button type="submit" className="btn">Retirer des amis</button>
              </form>
            )}
          </div>
        </div>
        {me && !isMe && <ReportForm targetType="profile" targetId={target.id} returnTo={`/u/${encodeURIComponent(target.username ?? "")}`} profileChoice label="Signaler ce profil, ce pseudo ou cette bio" />}
        {!me && <p className="muted small" style={{ marginTop: ".6rem" }}><Link href="/login">Connecte-toi</Link> pour ajouter en ami ou signaler.</p>}
      </section>

      <section className="ac-card">
        <h2>Statistiques</h2>
        <StatsGrid stats={stats} />
      </section>

      <div className="ac-grid2">
        <section className="ac-card">
          <h2>Configuration</h2>
          {!target.show_config && !isMe ? (
            <p className="muted">Ce membre ne partage pas sa configuration.</p>
          ) : (
            <>
              <p><b>Windows :</b> {target.windows_version || <span className="muted">non renseigné</span>}</p>
              {pcRows.length === 0 ? (
                <p className="muted">Configuration PC non renseignée.</p>
              ) : (
                <ul className="ac-kv">{pcRows.map((r) => <li key={r.label}><b>{r.label}</b><span>{r.value}</span></li>)}</ul>
              )}
            </>
          )}
        </section>

        <section className="ac-card">
          <h2>Badges débloqués ({unlocked.length})</h2>
          <div className="ac-badges">
            {BADGES.filter((b) => unlocked.includes(b.id)).map((b) => <BadgePill key={b.id} id={b.id} pct={rarity[b.id]} />)}
            {unlocked.length === 0 && <span className="muted">Aucun badge pour l’instant.</span>}
          </div>
        </section>
      </div>

      <div className="ac-grid2">
        <section className="ac-card">
          <h2>Cœurs sur des actus ({newsIds.length})</h2>
          {newsIds.length === 0 ? <p className="muted">Aucun cœur.</p> : (
            <ul className="ac-simple">
              {newsIds.map((id) => newsMap[id] && <li key={id}>♥ <Link href={`/news#${newsMap[id].slug}`}>{newsMap[id].title}</Link></li>)}
            </ul>
          )}
        </section>
        <section className="ac-card">
          <h2>Votes sur des idées ({ideaIds.length})</h2>
          {ideaIds.length === 0 ? <p className="muted">Aucun vote.</p> : (
            <ul className="ac-simple">
              {(votes.data ?? []).map((v) => ideaMap[v.feature_id] && (
                <li key={v.feature_id}><span className={v.value === 1 ? "vote-up" : "vote-down"}>{v.value === 1 ? "▲ Pour" : "▼ Contre"}</span> <Link href={`/roadmap#idee-${v.feature_id}`}>{ideaMap[v.feature_id]}</Link></li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="ac-grid2">
        <section className="ac-card">
          <h2>Idées proposées ({(postedIdeas.data ?? []).length})</h2>
          {(postedIdeas.data ?? []).length === 0 ? <p className="muted">Aucune idée proposée.</p> : (
            <ul className="ac-simple">
              {(postedIdeas.data ?? []).map((i) => (
                <li key={i.id}><Link href={`/roadmap#idee-${i.id}`}>{i.title}</Link> <span className="muted small">· {FEATURE_STATUS_LABEL[i.status]} · score {i.votes_count > 0 ? `+${i.votes_count}` : i.votes_count}</span></li>
              ))}
            </ul>
          )}
        </section>
        <section className="ac-card">
          <h2>Actus publiées ({(postedNews.data ?? []).length})</h2>
          {(postedNews.data ?? []).length === 0 ? <p className="muted">Aucune actualité publiée.</p> : (
            <ul className="ac-simple">
              {(postedNews.data ?? []).map((n) => <li key={n.id}><Link href={`/news#${n.slug}`}>{n.title}</Link> <span className="muted small">· {fmtDate(n.published_at)}</span></li>)}
            </ul>
          )}
        </section>
      </div>

      <section className="ac-card">
        <h2>Amis</h2>
        {friendList.length === 0 ? (
          <p className="muted">
            {target.friends_visibility === "public" || isMe ? "Aucun ami pour l’instant." : target.friends_visibility === "friends" ? "La liste d’amis est visible uniquement par ses amis (ou vide)." : "La liste d’amis est privée (ou vide)."}
          </p>
        ) : (
          <div className="ac-badges">{friendList.map((f) => <UserLink key={f.friend_id} username={f.friend_username} className="ac-chip" />)}</div>
        )}
      </section>
    </div>
  );
}
