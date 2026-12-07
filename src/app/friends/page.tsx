import { redirect } from "next/navigation";
import Flash from "@/components/Flash";
import UserLink from "@/components/UserLink";
import { removeFriendAction, respondFriendRequestAction, sendFriendRequestByNameAction } from "@/app/actions2";
import { getCurrentProfile, rest, type Friendship } from "@/lib/supabase";
import { first, fmtDate } from "@/lib/format";
import { fetchUsernames } from "@/lib/users";

export const metadata = { title: "Mes amis" };
export const dynamic = "force-dynamic";

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function FriendsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const me = await getCurrentProfile();
  if (!me) redirect("/login?next=/friends&error=" + encodeURIComponent("Connecte-toi pour gérer tes amis."));

  const r = await rest<Friendship[]>(`/friendships?select=*&or=(requester.eq.${me.id},addressee.eq.${me.id})&order=created_at.desc`);
  const rows = r.data ?? [];
  const names = await fetchUsernames(rows.flatMap((f) => [f.requester, f.addressee]));
  const other = (f: Friendship) => (f.requester === me.id ? f.addressee : f.requester);
  const friends = rows.filter((f) => f.status === "accepted");
  const incoming = rows.filter((f) => f.status === "pending" && f.addressee === me.id);
  const outgoing = rows.filter((f) => f.status === "pending" && f.requester === me.id);

  return (
    <div className="ac-wrap page-in">
      <section className="panel ac-head">
        <div className="grow">
          <h1>Mes amis</h1>
          <p className="muted">Qui peut voir ta liste d’amis se règle dans Paramètres › Confidentialité.</p>
        </div>
      </section>
      <Flash ok={first(sp.ok)} error={first(sp.error)} />

      <section className="ac-card">
        <h2>Ajouter un ami</h2>
        <form action={sendFriendRequestByNameAction} className="ac-form row">
          <label className="ac-field"><span>Pseudo exact</span><input className="ac-input" name="username" maxLength={24} required /></label>
          <button type="submit" className="btn btn-primary">Envoyer la demande</button>
        </form>
      </section>

      {incoming.length > 0 && (
        <section className="ac-card vip">
          <h2>Demandes reçues ({incoming.length})</h2>
          <div className="ac-list">
            {incoming.map((f) => (
              <article key={f.id} className="ac-item">
                <div className="ac-meta"><UserLink username={names[other(f)]} /><span>{fmtDate(f.created_at)}</span></div>
                <div className="ac-actions">
                  <form action={respondFriendRequestAction}><input type="hidden" name="id" value={f.id} /><input type="hidden" name="decision" value="accept" /><button type="submit" className="btn btn-primary">Accepter</button></form>
                  <form action={respondFriendRequestAction}><input type="hidden" name="id" value={f.id} /><input type="hidden" name="decision" value="decline" /><button type="submit" className="btn ac-btn-danger">Refuser</button></form>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      <section className="ac-card">
        <h2>Mes amis ({friends.length})</h2>
        {friends.length === 0 ? <p className="muted">Pas encore d’amis.</p> : (
          <div className="ac-list">
            {friends.map((f) => (
              <article key={f.id} className="ac-item ac-item-row">
                <UserLink username={names[other(f)]} />
                <form action={removeFriendAction}><input type="hidden" name="id" value={f.id} /><button type="submit" className="btn ac-btn-danger">Retirer</button></form>
              </article>
            ))}
          </div>
        )}
      </section>

      {outgoing.length > 0 && (
        <section className="ac-card">
          <h2>Demandes envoyées ({outgoing.length})</h2>
          <div className="ac-list">
            {outgoing.map((f) => (
              <article key={f.id} className="ac-item ac-item-row">
                <UserLink username={names[other(f)]} />
                <form action={removeFriendAction}><input type="hidden" name="id" value={f.id} /><button type="submit" className="btn">Annuler</button></form>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
