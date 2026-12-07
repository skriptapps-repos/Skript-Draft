import Link from "next/link";
import Collapsible from "@/components/Collapsible";
import Flash from "@/components/Flash";
import TextBlock from "@/components/TextBlock";
import UserLink from "@/components/UserLink";
import { toggleNewsHeartAction } from "@/app/actions2";
import { getCurrentProfile, rest, type NewsItem } from "@/lib/supabase";
import { first, fmtDate } from "@/lib/format";
import { fetchUsernames } from "@/lib/users";

export const metadata = { title: "Actualités" };
export const dynamic = "force-dynamic";

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function NewsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const me = await getCurrentProfile();
  const res = await rest<NewsItem[]>("/news?is_published=eq.true&order=published_at.desc&limit=100");
  const items = res.data ?? [];
  const ids = items.map((n) => n.id);
  const [names, hearts] = await Promise.all([
    fetchUsernames(items.map((n) => n.author_id)),
    ids.length ? rest<{ user_id: string; news_id: string }[]>(`/news_hearts?select=user_id,news_id&news_id=in.(${ids.join(",")})`, { anon: true }) : Promise.resolve(null),
  ]);
  const count: Record<string, number> = {};
  const mine = new Set<string>();
  for (const h of hearts?.data ?? []) {
    count[h.news_id] = (count[h.news_id] ?? 0) + 1;
    if (me && h.user_id === me.id) mine.add(h.news_id);
  }

  return (
    <div className="ac-wrap page-in">
      <section className="panel ac-head">
        <div className="grow">
          <h1>Actualités</h1>
          <p className="muted">Les dernières nouvelles de Skript Draft.</p>
        </div>
      </section>
      <Flash ok={first(sp.ok)} error={first(sp.error)} />

      {items.length === 0 ? (
        <p className="muted">Aucune actualité pour l’instant.</p>
      ) : (
        <div className="ac-list">
          {items.map((n) => (
            <article key={n.id} id={n.slug} className="ac-item hover">
              <div className="ac-meta">
                <span>{fmtDate(n.published_at)}</span>
                {n.author_id && <span>par <UserLink username={names[n.author_id]} /></span>}
              </div>
              <h2 style={{ margin: 0 }}>{n.title}</h2>
              {n.summary && <p className="lead">{n.summary}</p>}
              {n.content && <Collapsible><TextBlock text={n.content} /></Collapsible>}
              <div className="ac-actions">
                {me ? (
                  <form action={toggleNewsHeartAction}>
                    <input type="hidden" name="news_id" value={n.id} />
                    <input type="hidden" name="slug" value={n.slug} />
                    <button type="submit" className={`ac-heart${mine.has(n.id) ? " on" : ""}`} aria-pressed={mine.has(n.id)} aria-label={mine.has(n.id) ? "Retirer mon cœur" : "Mettre un cœur"}>♥ {count[n.id] ?? 0}</button>
                  </form>
                ) : (
                  <Link href="/login?next=/news" className="ac-heart" aria-label="Se connecter pour mettre un cœur">♥ {count[n.id] ?? 0}</Link>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
