import { redirect } from "next/navigation";
import Flash from "@/components/Flash";
import Pill from "@/components/Pill";
import { logoutAction, submitAppealAction } from "@/app/actions";
import { banMessage, isBanned } from "@/lib/act";
import { getCurrentProfile, rest, type BanAppeal } from "@/lib/supabase";
import { first, fmtDateTimeSec } from "@/lib/format";
import Link from "next/link";

export const metadata = { title: "Contester mon bannissement" };
export const dynamic = "force-dynamic";

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function AppealPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login?next=/appeal&error=" + encodeURIComponent("Connecte-toi pour contester ton bannissement."));
  if (!isBanned(profile)) redirect("/dashboard");

  const res = await rest<BanAppeal[]>(`/ban_appeals?select=*&user_id=eq.${profile.id}&order=created_at.desc&limit=5`);
  const appeals = res.data ?? [];
  const hasOpen = appeals.some((a) => a.status === "open");

  return (
    <div className="ac-wrap page-in">
      <section className="panel ac-head">
        <div className="grow">
          <h1>Contester mon bannissement</h1>
          <p className="muted">{banMessage(profile)}</p>
        </div>
        <Link href="/" className="btn">Retour</Link>
      </section>
      <Flash ok={first(sp.ok)} error={first(sp.error)} />

      <section className="ac-card">
        {hasOpen ? (
          <p className="ac-alert ok" role="status">⏳ Ta contestation est en cours d’examen par les administrateurs.</p>
        ) : (
          <form action={submitAppealAction} className="ac-form">
            <p className="muted small">Ton message est envoyé uniquement aux administrateurs. Explique pourquoi tu devrais être réintégré.</p>
            <label className="ac-field">
              <span>Ton message</span>
              <textarea className="ac-input" name="message" minLength={30} maxLength={3000} required style={{ minHeight: 160 }} />
            </label>
            <div><button type="submit" className="btn btn-primary">Envoyer aux administrateurs</button></div>
          </form>
        )}
      </section>

      {appeals.length > 0 && (
        <section className="ac-card">
          <h2>Mes contestations</h2>
          <div className="ac-list">
            {appeals.map((a) => (
              <article key={a.id} className="ac-item">
                <div className="ac-meta">
                  <Pill tone={a.status === "open" ? "warn" : a.status === "accepted" ? "ok" : "err"}>{a.status === "open" ? "En cours" : a.status === "accepted" ? "Acceptée" : "Refusée"}</Pill>
                  <span>{fmtDateTimeSec(a.created_at)}</span>
                </div>
                <p className="ac-quote">{a.message}</p>
              </article>
            ))}
          </div>
        </section>
      )}

      <form action={logoutAction}><button type="submit" className="btn">Se déconnecter</button></form>
    </div>
  );
}
