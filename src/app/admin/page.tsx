import Link from "next/link";
import { redirect } from "next/navigation";
import BadgePill from "@/components/BadgePill";
import Flash from "@/components/Flash";
import Pill, { bugTone, featureTone, roleTone, severityTone } from "@/components/Pill";
import Select from "@/components/Select";
import UserLink from "@/components/UserLink";
import {
  banUserAction,
  createChangelogAction,
  createNewsAction,
  deleteAccountAction,
  deleteBugAction,
  deleteChangelogAction,
  deleteFeatureRequestAction,
  deleteNewsAction,
  updateNewsAction,
  reviewBetaApplicationAction,
  setBadgesAction,
  unbanUserAction,
  updateBugAction,
  updateChangelogAction,
  saveIdeaNoteAction,
  updateFeatureStatusAction,
  updateRoleAction,
} from "@/app/actions";
import { deleteReportedContentAction, setHelpStatusAction, deleteHelpPostAction, updateReportAction } from "@/app/actions2";
import { checkCanManage, isBanned, isUuid } from "@/lib/act";
import { BADGES } from "@/lib/badges";
import {
  SUPABASE_URL,
  getCurrentProfile,
  rest,
  supabaseCount,
  type BugReport,
  type Changelog,
  type FeatureRequest,
  type HelpPost,
  type NewsItem,
  type Profile,
  type Report,
} from "@/lib/supabase";
import {
  BUG_STATUS_LABEL,
  FEATURE_STATUS_LABEL,
  REPORT_REASONS,
  REPORT_TARGET_LABEL,
  RELEASE_TYPE_LABEL,
  ROLE_LABEL,
  SEVERITY_LABEL,
  first,
  fmtDate,
  fmtDateTime,
  fmtDateTimeSec,
  toInputDateTime,
} from "@/lib/format";
import { describePc } from "@/lib/pc";
import { fetchUsernames, getRarity } from "@/lib/users";

export const dynamic = "force-dynamic";

type SP = Promise<Record<string, string | string[] | undefined>>;

const ALL_TABS = [
  ["members", "Membres & candidatures", "admin"],
  ["changelogs", "Changelogs", "admin"],
  ["news", "Actualités", "admin"],
  ["bugs", "Bugs", "staff"],
  ["ideas", "Boîte à idées", "staff"],
  ["reports", "Signalements", "staff"],
  ["help", "Forum d’aide", "staff"],
] as const;
type TabKey = (typeof ALL_TABS)[number][0];

export default async function AdminPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const me = await getCurrentProfile();
  if (!me) redirect("/login?error=" + encodeURIComponent("Connecte-toi pour continuer."));
  if (me.role !== "admin" && me.role !== "moderator") redirect("/dashboard");
  const isAdmin = me.role === "admin";

  const tabs = ALL_TABS.filter((t) => t[2] === "staff" || isAdmin);
  const requested = first(sp.tab);
  const tab: TabKey = (tabs.find(([k]) => k === requested)?.[0] ?? tabs[0][0]) as TabKey;

  const [members, openBugs, pendingBeta, ideas, openReports, openHelp] = await Promise.all([
    isAdmin ? supabaseCount("/profiles") : Promise.resolve(0),
    supabaseCount("/bug_reports?status=eq.open"),
    isAdmin ? supabaseCount("/profiles?beta_status=eq.pending") : Promise.resolve(0),
    supabaseCount("/feature_requests"),
    supabaseCount("/reports?status=eq.open"),
    supabaseCount("/help_posts?status=eq.open"),
  ]);

  return (
    <>
      <Flash ok={first(sp.ok)} error={first(sp.error)} />

      <div className="ac-stats">
        {isAdmin && <div className="ac-stat"><b>{members}</b><span>Inscrits</span></div>}
        <div className="ac-stat"><b>{openBugs}</b><span>Bugs ouverts</span></div>
        {isAdmin && <div className="ac-stat"><b>{pendingBeta}</b><span>Candidatures Bêta</span></div>}
        <div className="ac-stat"><b>{ideas}</b><span>Idées proposées</span></div>
        <div className="ac-stat"><b>{openReports}</b><span>Signalements ouverts</span></div>
        <div className="ac-stat"><b>{openHelp}</b><span>Sujets d’aide ouverts</span></div>
      </div>

      <nav className="ac-tabs" aria-label="Sections d’administration">
        {tabs.map(([key, label]) => (
          <Link key={key} href={`/admin?tab=${key}`} className={`ac-tab${tab === key ? " on" : ""}`} aria-current={tab === key ? "page" : undefined}>
            {label}
          </Link>
        ))}
      </nav>

      {tab === "members" && <MembersTab me={me} q={first(sp.q)} roleFilter={first(sp.role)} userId={first(sp.user)} />}
      {tab === "changelogs" && <ChangelogsTab />}
      {tab === "news" && <NewsTab />}
      {tab === "bugs" && <BugsTab />}
      {tab === "ideas" && <IdeasTab />}
      {tab === "reports" && <ReportsTab isAdmin={isAdmin} />}
      {tab === "help" && <HelpTab />}
    </>
  );
}

// ---------------------------------------------------------------------------
// Membres
// ---------------------------------------------------------------------------
const ROLE_ORDER = { admin: 0, moderator: 1, beta: 2, user: 3 } as const;

async function MembersTab({ me, q, roleFilter, userId }: { me: Profile; q: string; roleFilter: string; userId: string }) {
  const [pendingRes, membersRes, rarity] = await Promise.all([
    rest<Profile[]>("/profiles?beta_status=eq.pending&order=created_at.asc"),
    rest<Profile[]>("/profiles?select=*&limit=2000"),
    getRarity(),
  ]);
  const pending = pendingRes.data ?? [];
  const all = membersRes.data ?? [];

  const needle = q.trim().toLowerCase();
  const list = all
    .filter((m) => (roleFilter && roleFilter in ROLE_ORDER ? m.role === roleFilter : true))
    .filter((m) => !needle || (m.username ?? "").toLowerCase().includes(needle) || (m.email ?? "").toLowerCase().includes(needle))
    .sort((a, b) => {
      const byRole = ROLE_ORDER[a.role] - ROLE_ORDER[b.role];
      if (byRole) return byRole;
      const ra = a.badge_title ? rarity[a.badge_title] ?? 100 : 101;
      const rb = b.badge_title ? rarity[b.badge_title] ?? 100 : 101;
      if (ra !== rb) return ra - rb;
      const byAge = Date.parse(a.created_at) - Date.parse(b.created_at);
      if (byAge) return byAge;
      return (a.username ?? "").localeCompare(b.username ?? "", "fr");
    });

  const target = isUuid(userId) ? all.find((m) => m.id === userId) : undefined;

  return (
    <>
      {target && <ManagePanel me={me} target={target} />}

      <section className="ac-card">
        <h2>Candidatures Bêta en attente ({pending.length})</h2>
        {pending.length === 0 ? <p className="muted">Aucune candidature à examiner.</p> : (
          <div className="ac-list">
            {pending.map((p) => (
              <article key={p.id} className="ac-item">
                <div className="ac-meta"><b>{p.username}</b><span>{p.email}</span><span>{p.windows_version || "Windows non renseigné"}</span><span>Inscrit le {fmtDate(p.created_at)}</span></div>
                <p className="ac-quote">{p.beta_motivation}</p>
                <div className="ac-actions">
                  <form action={reviewBetaApplicationAction}><input type="hidden" name="user_id" value={p.id} /><input type="hidden" name="decision" value="approve" /><button type="submit" className="btn btn-primary">Accepter</button></form>
                  <form action={reviewBetaApplicationAction}><input type="hidden" name="user_id" value={p.id} /><input type="hidden" name="decision" value="reject" /><button type="submit" className="btn ac-btn-danger">Refuser</button></form>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="ac-card">
        <h2>Membres ({list.length}{list.length !== all.length ? ` sur ${all.length}` : ""})</h2>
        <form method="get" action="/admin" className="ac-form row">
          <input type="hidden" name="tab" value="members" />
          <label className="ac-field"><span>Recherche (pseudo ou e-mail)</span><input className="ac-input" name="q" defaultValue={q} maxLength={80} /></label>
          <div className="ac-field">
            <span>Rôle</span>
            <Select name="role" defaultValue={roleFilter} options={[{ value: "", label: "Tous les rôles" }, { value: "admin", label: "Administrateurs" }, { value: "moderator", label: "Modérateurs" }, { value: "beta", label: "Bêta-testeurs" }, { value: "user", label: "Membres" }]} />
          </div>
          <button type="submit" className="btn btn-primary">Filtrer</button>
        </form>
        <p className="muted small">Tri : rôle (admin → membre), puis rareté du badge affiché, puis ancienneté, puis ordre alphabétique.</p>
        <div className="ac-list">
          {list.map((m) => (
            <article key={m.id} className="ac-item ac-item-row">
              <div className="ac-meta">
                <b>{m.username}</b>
                <span>{m.email}</span>
                <Pill tone={roleTone[m.role]}>{ROLE_LABEL[m.role]}</Pill>
                <BadgePill id={m.badge_title} pct={m.badge_title ? rarity[m.badge_title] : null} />
                {isBanned(m) && <Pill tone="err">Banni</Pill>}
                <span>{fmtDate(m.created_at)}</span>
              </div>
              <Link className="btn" href={`/admin?tab=members&user=${m.id}${q ? `&q=${encodeURIComponent(q)}` : ""}${roleFilter ? `&role=${roleFilter}` : ""}`}>Gérer</Link>
            </article>
          ))}
          {list.length === 0 && <p className="muted">Aucun membre ne correspond.</p>}
        </div>
      </section>
    </>
  );
}

async function ManagePanel({ me, target }: { me: Profile; target: Profile }) {
  const [refused, grants] = await Promise.all([
    checkCanManage(me, target.id),
    rest<{ badge_id: string; status: string }[]>(`/user_badges?user_id=eq.${target.id}&select=badge_id,status`),
  ]);
  const state: Record<string, string> = {};
  for (const g of grants.data ?? []) state[g.badge_id] = g.status;
  const banned = isBanned(target);

  return (
    <section className="ac-card vip" id="manage">
      <div className="ac-meta">
        <h2 style={{ margin: 0 }}>Gérer : {target.username}</h2>
        <Pill tone={roleTone[target.role]}>{ROLE_LABEL[target.role]}</Pill>
        {banned && <Pill tone="err">{target.ban_permanent ? "Banni définitivement" : `Banni jusqu’au ${fmtDateTime(target.banned_until)}`}</Pill>}
        {target.username && <Link href={`/u/${encodeURIComponent(target.username)}`} className="ac-underline">Voir le profil</Link>}
        <Link href="/admin?tab=members" className="muted small">Fermer</Link>
      </div>
      <p className="muted small">{target.email} · inscrit le {fmtDate(target.created_at)}</p>
      {refused && <p className="ac-alert err" role="status">{refused} Seuls les badges peuvent être modifiés.</p>}

      {!refused && (
        <form action={updateRoleAction} className="ac-form row">
          <input type="hidden" name="user_id" value={target.id} />
          <div className="ac-field">
            <span>Rôle</span>
            <Select name="role" defaultValue={target.role} options={[{ value: "user", label: "Membre" }, { value: "beta", label: "Bêta-testeur" }, { value: "moderator", label: "Modérateur" }, { value: "admin", label: "Administrateur" }]} />
          </div>
          <button type="submit" className="btn btn-primary">Changer le rôle</button>
        </form>
      )}

      <details className="ac-edit" open>
        <summary>Badges (bloquer, débloquer, accorder)</summary>
        <form action={setBadgesAction} className="ac-form" style={{ marginTop: ".6rem" }}>
          <input type="hidden" name="user_id" value={target.id} />
          <p className="muted small">Auto : selon les conditions du badge · Accordé : débloqué par un admin · Bloqué : impossible à obtenir. Les admins ont tous les badges par défaut.</p>
          <div className="ac-badge-admin">
            {BADGES.map((b) => (
              <div key={b.id} className="ac-field">
                <span>{b.emoji} {b.label}</span>
                <Select name={`badge_${b.id}`} defaultValue={state[b.id] ?? "auto"} options={[{ value: "auto", label: "Auto" }, { value: "granted", label: "Accordé" }, { value: "blocked", label: "Bloqué" }]} />
              </div>
            ))}
          </div>
          <div><button type="submit" className="btn btn-primary">Enregistrer les badges</button></div>
        </form>
      </details>

      {!refused && (
        <>
          <details className="ac-edit">
            <summary>{banned ? "Modifier / lever le bannissement" : "Bannir ce compte"}</summary>
            <form action={banUserAction} className="ac-form" style={{ marginTop: ".6rem" }}>
              <input type="hidden" name="user_id" value={target.id} />
              <div className="ac-row-split">
                <label className="ac-field"><span>Durée</span><input className="ac-input" type="number" name="amount" min={1} max={1000} defaultValue={7} /></label>
                <div className="ac-field"><span>Unité</span><Select name="unit" defaultValue="days" options={[{ value: "hours", label: "Heures" }, { value: "days", label: "Jours" }, { value: "weeks", label: "Semaines" }, { value: "months", label: "Mois" }, { value: "years", label: "Années" }]} /></div>
              </div>
              <label className="ac-check"><input type="checkbox" name="permanent" /> Bannissement définitif (ignore la durée)</label>
              <label className="ac-field"><span>Motif (visible par le membre)</span><input className="ac-input" name="reason" maxLength={300} /></label>
              <div><button type="submit" className="btn ac-btn-danger">{banned ? "Appliquer ce nouveau bannissement" : "Bannir"}</button></div>
            </form>
            {banned && (
              <form action={unbanUserAction} style={{ marginTop: ".5rem" }}>
                <input type="hidden" name="user_id" value={target.id} />
                <button type="submit" className="btn btn-primary">Débannir</button>
              </form>
            )}
          </details>

          <details className="ac-revoke">
            <summary>Supprimer définitivement ce compte</summary>
            <p className="muted small">Irréversible : le compte, son profil, ses bugs, idées, messages et votes sont effacés.</p>
            <form action={deleteAccountAction}>
              <input type="hidden" name="user_id" value={target.id} />
              <button type="submit" className="btn ac-btn-danger">Confirmer la suppression du compte</button>
            </form>
          </details>
        </>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Changelogs
// ---------------------------------------------------------------------------
const TYPE_OPTIONS = [{ value: "major", label: "Majeure" }, { value: "minor", label: "Mineure" }, { value: "patch", label: "Correctif" }, { value: "hotfix", label: "Hotfix" }, { value: "beta", label: "Bêta" }];
const CHANNEL_OPTIONS = [{ value: "stable", label: "Stable (public)" }, { value: "beta", label: "Bêta (réservé aux bêta-testeurs)" }];

function ChangelogFields({ c }: { c?: Changelog }) {
  return (
    <>
      <div className="ac-row-split">
        <label className="ac-field"><span>Version</span><input className="ac-input" name="version" defaultValue={c?.version} placeholder="1.4.0" maxLength={30} required /></label>
        <label className="ac-field"><span>Titre</span><input className="ac-input" name="title" defaultValue={c?.title} maxLength={140} required /></label>
        <div className="ac-field"><span>Type</span><Select name="release_type" defaultValue={c?.release_type ?? "minor"} options={TYPE_OPTIONS} /></div>
        <div className="ac-field"><span>Canal</span><Select name="channel" defaultValue={c?.channel ?? "stable"} options={CHANNEL_OPTIONS} /></div>
        <label className="ac-field"><span>Date de publication {c ? "" : "(facultatif)"}</span><input className="ac-input" type="datetime-local" name="published_at" defaultValue={c ? toInputDateTime(c.published_at) : ""} /></label>
      </div>
      <div className="ac-row-split">
        <label className="ac-field"><span>Lien du setup (installateur .exe)</span><input className="ac-input" type="url" name="download_url" defaultValue={c?.download_url ?? ""} placeholder="https://github.com/…/Setup.exe" maxLength={500} /></label>
        <label className="ac-field"><span>Lien de la version portable (.exe)</span><input className="ac-input" type="url" name="portable_url" defaultValue={c?.portable_url ?? ""} placeholder="https://github.com/…/Portable.exe" maxLength={500} /></label>
      </div>
      <label className="ac-field">
        <span>Contenu (« ## Nouveautés », « ## Modifications », « ## Corrections » puis une puce « - » par ligne)</span>
        <textarea className="ac-input" name="content" defaultValue={c?.content ?? ""} maxLength={10000} placeholder={"## Nouveautés\n- Palette de commandes\n## Corrections\n- Correction du PDF"} />
      </label>
    </>
  );
}

async function ChangelogsTab() {
  const res = await rest<Changelog[]>("/changelogs?order=published_at.desc&limit=100");
  const items = res.data ?? [];
  return (
    <>
      <section className="ac-card">
        <h2>Publier une version</h2>
        <p className="muted small">Une version <b>majeure stable</b> envoie un e-mail à tous les membres qui l’ont activé ; une version du canal <b>bêta</b> en envoie un à tous les bêta-testeurs concernés.</p>
        <form action={createChangelogAction} className="ac-form">
          <ChangelogFields />
          <div><button type="submit" className="btn btn-primary">Publier</button></div>
        </form>
      </section>

      <section className="ac-card">
        <h2>Versions publiées ({items.length})</h2>
        {items.length === 0 ? <p className="muted">Aucune version pour l’instant.</p> : (
          <div className="ac-list">
            {items.map((c) => (
              <article key={c.id} className="ac-item">
                <div className="ac-meta">
                  <Pill tone={c.channel === "beta" ? "violet" : "ok"}>{c.channel === "beta" ? "Bêta" : "Stable"}</Pill>
                  <Pill>{RELEASE_TYPE_LABEL[c.release_type]}</Pill>
                  <b>v{c.version}</b>
                  {!c.is_published && <Pill tone="warn">Brouillon</Pill>}
                  <span>{fmtDateTime(c.published_at)}</span>
                </div>
                <h4>{c.title}</h4>
                <details className="ac-edit">
                  <summary>Modifier cette version</summary>
                  <form action={updateChangelogAction} className="ac-form" style={{ marginTop: ".6rem" }}>
                    <input type="hidden" name="id" value={c.id} />
                    <ChangelogFields c={c} />
                    <label className="ac-check"><input type="checkbox" name="is_published" defaultChecked={c.is_published} /> Publiée (décoche pour la masquer sans la supprimer)</label>
                    <div><button type="submit" className="btn btn-primary">Enregistrer les modifications</button></div>
                  </form>
                </details>
                <form action={deleteChangelogAction}><input type="hidden" name="id" value={c.id} /><button type="submit" className="btn ac-btn-danger">Supprimer</button></form>
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

// ---------------------------------------------------------------------------
// Actualités
// ---------------------------------------------------------------------------
async function NewsTab() {
  const res = await rest<NewsItem[]>("/news?order=published_at.desc&limit=100");
  const items = res.data ?? [];
  const names = await fetchUsernames(items.map((n) => n.author_id));
  return (
    <>
      <section className="ac-card">
        <h2>Publier une actualité</h2>
        <form action={createNewsAction} className="ac-form">
          <div className="ac-row-split">
            <label className="ac-field"><span>Titre</span><input className="ac-input" name="title" maxLength={160} required /></label>
            <label className="ac-field"><span>Slug (vide = généré depuis le titre)</span><input className="ac-input" name="slug" maxLength={100} placeholder="ma-super-actu" /></label>
          </div>
          <label className="ac-field"><span>Résumé</span><input className="ac-input" name="summary" maxLength={400} /></label>
          <label className="ac-field"><span>Contenu</span><textarea className="ac-input" name="content" maxLength={20000} /></label>
          <div><button type="submit" className="btn btn-primary">Publier</button></div>
        </form>
      </section>
      <section className="ac-card">
        <h2>Actualités ({items.length})</h2>
        {items.length === 0 ? <p className="muted">Aucune actualité.</p> : (
          <div className="ac-list">
            {items.map((n) => (
              <article key={n.id} className="ac-item">
                <div className="ac-meta"><b>{n.title}</b><span>/{n.slug}</span><span>{fmtDate(n.published_at)}</span>{!n.is_published && <Pill tone="warn">Brouillon</Pill>}{n.author_id && <span>par <UserLink username={names[n.author_id]} /></span>}</div>
                {n.summary && <p className="muted">{n.summary}</p>}
                <details className="ac-edit">
                  <summary>Modifier cette actualité</summary>
                  <form action={updateNewsAction} className="ac-form" style={{ marginTop: ".6rem" }}>
                    <input type="hidden" name="id" value={n.id} />
                    <div className="ac-row-split">
                      <label className="ac-field"><span>Titre</span><input className="ac-input" name="title" defaultValue={n.title} maxLength={160} required /></label>
                      <label className="ac-field"><span>Slug</span><input className="ac-input" name="slug" defaultValue={n.slug} maxLength={100} /></label>
                    </div>
                    <label className="ac-field"><span>Résumé</span><input className="ac-input" name="summary" defaultValue={n.summary ?? ""} maxLength={400} /></label>
                    <label className="ac-field"><span>Contenu</span><textarea className="ac-input" name="content" defaultValue={n.content ?? ""} maxLength={20000} /></label>
                    <label className="ac-check"><input type="checkbox" name="is_published" defaultChecked={n.is_published} /> Publiée (décoche pour la masquer sans la supprimer)</label>
                    <div><button type="submit" className="btn btn-primary">Enregistrer les modifications</button></div>
                  </form>
                </details>
                <form action={deleteNewsAction}><input type="hidden" name="id" value={n.id} /><button type="submit" className="btn ac-btn-danger">Supprimer</button></form>
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

// ---------------------------------------------------------------------------
// Bugs
// ---------------------------------------------------------------------------
async function BugsTab() {
  const res = await rest<BugReport[]>("/bug_reports?select=*&order=created_at.desc&limit=300");
  const rank = { critical: 0, normal: 1, low: 2 } as const;
  const active = (b: BugReport) => (b.status === "open" || b.status === "in_progress" ? 0 : 1);
  const bugs = [...(res.data ?? [])].sort((a, b) => active(a) - active(b) || rank[a.severity] - rank[b.severity] || Date.parse(b.created_at) - Date.parse(a.created_at));
  const names = await fetchUsernames(bugs.map((b) => b.user_id));

  return (
    <section className="ac-card">
      <h2>Rapports de bugs ({bugs.length})</h2>
      <p className="muted small">Triés : bugs actifs d’abord, puis par sévérité, puis par date.</p>
      {bugs.length === 0 ? <p className="muted">Aucun bug signalé.</p> : (
        <div className="ac-list">
          {bugs.map((b) => {
            const pcRows = describePc(b.pc_config);
            return (
              <article key={b.id} className={`ac-item${b.severity === "critical" && active(b) === 0 ? " hot" : ""}`}>
                <div className="ac-meta">
                  <Pill tone={bugTone[b.status]}>{BUG_STATUS_LABEL[b.status]}</Pill>
                  <Pill tone={severityTone[b.severity]}>{SEVERITY_LABEL[b.severity]}</Pill>
                  {b.channel === "beta" && <Pill tone="violet">Bêta</Pill>}
                  {b.user_id ? <UserLink username={names[b.user_id]} /> : <b>Anonyme{b.contact ? ` (${b.contact})` : ""}</b>}
                  {b.app_version && <span>v{b.app_version}</span>}
                  <span>{fmtDateTimeSec(b.created_at)}</span>
                </div>
                <h4>{b.title}</h4>
                <p className="ac-quote">{b.description}</p>
                {b.screenshot_path && (
                  <a href={`${SUPABASE_URL}/storage/v1/object/public/bug-screenshots/${b.screenshot_path}`} target="_blank" rel="noopener noreferrer" className="ac-shot-link">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`${SUPABASE_URL}/storage/v1/object/public/bug-screenshots/${b.screenshot_path}`} alt="Capture d’écran jointe" className="ac-shot-preview" loading="lazy" />
                  </a>
                )}
                <ul className="ac-kv">
                  <li><b>Windows</b><span>{b.windows_version || "non renseigné"}</span></li>
                  {pcRows.map((r) => <li key={r.label}><b>{r.label}</b><span>{r.value}</span></li>)}
                </ul>
                <form action={updateBugAction} className="ac-form">
                  <input type="hidden" name="id" value={b.id} />
                  <div className="ac-field" style={{ maxWidth: 260 }}>
                    <span>Statut</span>
                    <Select name="status" defaultValue={b.status} options={[{ value: "open", label: "Ouvert" }, { value: "in_progress", label: "En cours" }, { value: "resolved", label: "Résolu" }, { value: "closed", label: "Fermé" }]} />
                  </div>
                  <label className="ac-field"><span>Note visible par le membre</span><textarea className="ac-input" name="admin_note" defaultValue={b.admin_note ?? ""} maxLength={2000} style={{ minHeight: 70 }} /></label>
                  <div><button type="submit" className="btn btn-primary">Enregistrer</button></div>
                </form>
                <details className="ac-revoke">
                  <summary>Supprimer ce bug</summary>
                  <p className="muted small">Suppression définitive.</p>
                  <form action={deleteBugAction}><input type="hidden" name="id" value={b.id} /><button type="submit" className="btn ac-btn-danger">Confirmer la suppression</button></form>
                </details>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Idées
// ---------------------------------------------------------------------------
async function IdeasTab() {
  const res = await rest<FeatureRequest[]>("/feature_requests?order=votes_count.desc,created_at.desc&limit=300");
  const ideas = res.data ?? [];
  const names = await fetchUsernames(ideas.map((i) => i.user_id));
  const notesRes = await rest<{ feature_id: string; note: string }[]>("/idea_notes?select=feature_id,note");
  const notes = Object.fromEntries((notesRes.data ?? []).map((n) => [n.feature_id, n.note]));
  return (
    <section className="ac-card">
      <h2>Idées de la communauté ({ideas.length})</h2>
      {ideas.length === 0 ? <p className="muted">Aucune idée proposée.</p> : (
        <div className="ac-list">
          {ideas.map((f) => (
            <article key={f.id} className="ac-item">
              <div className="ac-meta">
                <Pill tone={featureTone[f.status]}>{FEATURE_STATUS_LABEL[f.status]}</Pill>
                <b>▲ {f.votes_up} · ▼ {f.votes_down}</b>
                <UserLink username={names[f.user_id]} />
                <span>{fmtDate(f.created_at)}</span>
              </div>
              <h4>{f.title}</h4>
              {f.description && <p className="muted" style={{ whiteSpace: "pre-wrap" }}>{f.description}</p>}
              <form action={updateFeatureStatusAction} className="ac-actions">
                <input type="hidden" name="id" value={f.id} />
                <div style={{ minWidth: 200 }}>
                  <Select name="status" defaultValue={f.status} options={[{ value: "under_review", label: "À l’étude" }, { value: "planned", label: "Planifié" }, { value: "in_progress", label: "En cours" }, { value: "completed", label: "Terminé" }, { value: "declined", label: "Refusé" }]} />
                </div>
                <button type="submit" className="btn">Mettre à jour</button>
              </form>
              <form action={saveIdeaNoteAction} className="ac-form">
                <input type="hidden" name="feature_id" value={f.id} />
                <label className="ac-field">
                  <span>📝 Note pour l’auteur de l’idée (visible par lui seul, vide = supprimer)</span>
                  <textarea className="ac-input" name="note" defaultValue={notes[f.id] ?? ""} maxLength={1000} style={{ minHeight: 70 }} />
                </label>
                <div><button type="submit" className="btn">Enregistrer la note</button></div>
              </form>
              <form action={deleteFeatureRequestAction}><input type="hidden" name="id" value={f.id} /><button type="submit" className="btn ac-btn-danger">Supprimer du fil</button></form>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Signalements
// ---------------------------------------------------------------------------
const GROUPS = [
  { key: "profiles", label: "Profils, pseudos et bios", types: ["profile", "username", "bio"] },
  { key: "ideas", label: "Idées", types: ["idea"] },
  { key: "forum", label: "Forum d’aide", types: ["help_post", "help_comment"] },
] as const;

async function ReportsTab({ isAdmin }: { isAdmin: boolean }) {
  const res = await rest<Report[]>("/reports?select=*&order=created_at.desc&limit=300");
  const all = res.data ?? [];
  const names = await fetchUsernames(all.flatMap((r) => [r.reporter_id, r.target_user_id]));
  const commentIds = all.filter((r) => r.target_type === "help_comment").map((r) => r.target_id);
  const cmts = commentIds.length ? await rest<{ id: string; post_id: string }[]>(`/help_comments?select=id,post_id&id=in.(${commentIds.join(",")})`) : null;
  const postOf = Object.fromEntries((cmts?.data ?? []).map((c) => [c.id, c.post_id]));

  const linkOf = (r: Report): string | null => {
    if (r.target_type === "idea") return `/roadmap#idee-${r.target_id}`;
    if (r.target_type === "help_post") return `/help/${r.target_id}`;
    if (r.target_type === "help_comment") return postOf[r.target_id] ? `/help/${postOf[r.target_id]}#c-${r.target_id}` : null;
    const n = r.target_user_id ? names[r.target_user_id] : null;
    return n ? `/u/${encodeURIComponent(n)}` : null;
  };

  return (
    <>
      {GROUPS.map((g) => {
        const list = all.filter((r) => (g.types as readonly string[]).includes(r.target_type));
        const open = list.filter((r) => r.status === "open");
        return (
          <section key={g.key} className="ac-card">
            <h2>{g.label} ({open.length} ouvert{open.length > 1 ? "s" : ""} · {list.length} au total)</h2>
            {list.length === 0 ? <p className="muted">Aucun signalement.</p> : (
              <div className="ac-list">
                {list.map((r) => {
                  const link = linkOf(r);
                  return (
                    <article key={r.id} className={`ac-item${r.status === "open" ? " hot" : ""}`}>
                      <div className="ac-meta">
                        <Pill tone={r.status === "open" ? "err" : r.status === "actioned" ? "ok" : "neutral"}>{r.status === "open" ? "Ouvert" : r.status === "actioned" ? "Traité" : "Classé"}</Pill>
                        <Pill>{REPORT_TARGET_LABEL[r.target_type]}</Pill>
                        <b>{REPORT_REASONS.find((x) => x.value === r.reason)?.label ?? r.reason}</b>
                        <span>par <UserLink username={r.reporter_id ? names[r.reporter_id] : null} /></span>
                        {r.target_user_id && <span>contre <UserLink username={names[r.target_user_id]} /></span>}
                        <span>{fmtDateTimeSec(r.created_at)}</span>
                      </div>
                      {r.details && <p style={{ margin: 0, whiteSpace: "pre-wrap" }}><b>Description :</b> {r.details}</p>}
                      {r.snapshot && <p className="ac-quote">{r.snapshot}</p>}
                      <div className="ac-actions">
                        {link && <Link className="btn" href={link}>Voir le contenu</Link>}
                        {isAdmin && r.target_user_id && <Link className="btn ac-btn-danger" href={`/admin?tab=members&user=${r.target_user_id}`}>Bannir / gérer le compte</Link>}
                        {(r.target_type === "idea" || r.target_type === "help_post" || r.target_type === "help_comment") && (
                          <form action={deleteReportedContentAction}><input type="hidden" name="id" value={r.id} /><button type="submit" className="btn ac-btn-danger">Supprimer le contenu</button></form>
                        )}
                        {r.status === "open" ? (
                          <>
                            <form action={updateReportAction}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="status" value="actioned" /><button type="submit" className="btn btn-primary">Marquer traité</button></form>
                            <form action={updateReportAction}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="status" value="dismissed" /><button type="submit" className="btn">Classer sans suite</button></form>
                          </>
                        ) : (
                          <form action={updateReportAction}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="status" value="open" /><button type="submit" className="btn">Rouvrir</button></form>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
    </>
  );
}

// ---------------------------------------------------------------------------
// Forum d'aide
// ---------------------------------------------------------------------------
async function HelpTab() {
  const res = await rest<HelpPost[]>("/help_posts?select=*&status=eq.open&order=created_at.asc&limit=200");
  const posts = res.data ?? [];
  const names = await fetchUsernames(posts.map((p) => p.user_id));
  return (
    <section className="ac-card">
      <h2>Sujets d’aide ouverts ({posts.length})</h2>
      <p className="muted small">Ouvre un sujet pour y répondre, puis marque-le comme résolu ou supprime-le.</p>
      {posts.length === 0 ? <p className="muted">Aucun sujet ouvert.</p> : (
        <div className="ac-list">
          {posts.map((p) => (
            <article key={p.id} className="ac-item">
              <div className="ac-meta"><UserLink username={names[p.user_id]} /><span>{fmtDateTime(p.created_at)}</span></div>
              <h4><Link href={`/help/${p.id}`} className="ac-user">{p.title}</Link></h4>
              <div className="ac-actions">
                <Link className="btn btn-primary" href={`/help/${p.id}`}>Ouvrir et répondre</Link>
                <form action={setHelpStatusAction}><input type="hidden" name="post_id" value={p.id} /><input type="hidden" name="status" value="resolved" /><input type="hidden" name="return_to" value="/admin?tab=help" /><button type="submit" className="btn">Marquer résolu</button></form>
                <details className="ac-revoke">
                  <summary>Supprimer</summary>
                  <form action={deleteHelpPostAction}><input type="hidden" name="post_id" value={p.id} /><input type="hidden" name="return_to" value="/admin?tab=help" /><button type="submit" className="btn ac-btn-danger">Confirmer la suppression</button></form>
                </details>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
