import Link from "next/link";
import { redirect } from "next/navigation";
import BadgePill from "@/components/BadgePill";
import BanForm from "@/components/BanForm";
import PcConfigFields from "@/components/PcConfigFields";
import Flash from "@/components/Flash";
import Pill, { bugTone, featureTone, roleTone, severityTone } from "@/components/Pill";
import Select from "@/components/Select";
import UserLink from "@/components/UserLink";
import {
  adminUpdateProfileAction,
  createAnnouncementAction,
  createChangelogAction,
  createNewsAction,
  deleteAccountAction,
  deleteAnnouncementAction,
  deleteBugAction,
  deleteChangelogAction,
  deleteFeatureRequestAction,
  deleteNewsAction,
  handleAppealAction,
  togglePinIdeaAction,
  updateNewsAction,
  reviewBetaApplicationAction,
  saveLocksAction,
  setBadgesAction,
  unbanUserAction,
  updateAnnouncementAction,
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
  type Announcement,
  type Ban,
  type BanAppeal,
  type BugReport,
  type Changelog,
  type FeatureRequest,
  type HelpPost,
  type NewsItem,
  type Profile,
  type Report,
  type SiteSetting,
} from "@/lib/supabase";
import { LOCK_DEFS } from "@/lib/locks";
import {
  ANNOUNCE_LEVELS,
  BAN_UNITS,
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
  ["bans", "Bannissements", "admin"],
  ["announcements", "Annonces", "admin"],
  ["settings", "Restrictions", "admin"],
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
      {tab === "bans" && <BansTab />}
      {tab === "announcements" && <AnnouncementsTab />}
      {tab === "settings" && <SettingsTab />}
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
  const isSelf = me.id === target.id;
  const locked = target.role === "admin" && !isSelf; // le compte d'un autre administrateur n'est jamais modifiable ici
  const [grants, protectedMsg] = await Promise.all([
    locked ? Promise.resolve(null) : rest<{ badge_id: string; status: string }[]>(`/user_badges?user_id=eq.${target.id}&select=badge_id,status`),
    locked || isSelf ? Promise.resolve(null) : checkCanManage(me, target.id, "delete"),
  ]);
  const state: Record<string, string> = {};
  for (const g of grants?.data ?? []) state[g.badge_id] = g.status;
  const banned = isBanned(target);
  const canSanction = !locked && !isSelf && !protectedMsg;
  const back = `/admin?tab=members&user=${target.id}`;

  return (
    <section className="ac-card vip" id="manage">
      <div className="ac-meta">
        <h2 style={{ margin: 0 }}>Gérer : {target.username}{isSelf ? " (toi)" : ""}</h2>
        <Pill tone={roleTone[target.role]}>{ROLE_LABEL[target.role]}</Pill>
        {banned && <Pill tone="err">{target.ban_permanent ? "Banni définitivement" : `Banni jusqu’au ${fmtDateTime(target.banned_until)}`}</Pill>}
        {target.username && <Link href={`/u/${encodeURIComponent(target.username)}`} className="ac-underline">Voir le profil</Link>}
        <Link href="/admin?tab=members" className="muted small">Fermer</Link>
      </div>
      <p className="muted small">{target.email} · inscrit le {fmtDate(target.created_at)}</p>

      {locked && <p className="ac-alert err" role="status">🔒 Compte d’un autre administrateur : aucune modification n’est possible depuis le panneau (chaque administrateur gère son propre compte).</p>}
      {protectedMsg && <p className="ac-alert err" role="status">{protectedMsg} Seuls le profil et les badges peuvent être modifiés.</p>}

      {!locked && !isSelf && !protectedMsg && (
        <form action={updateRoleAction} className="ac-form row">
          <input type="hidden" name="user_id" value={target.id} />
          <div className="ac-field">
            <span>Rôle</span>
            <Select name="role" defaultValue={target.role} options={[{ value: "user", label: "Membre" }, { value: "beta", label: "Bêta-testeur" }, { value: "moderator", label: "Modérateur" }, { value: "admin", label: "Administrateur" }]} />
          </div>
          <button type="submit" className="btn btn-primary">Changer le rôle</button>
        </form>
      )}

      {!locked && (
        <details className="ac-edit">
          <summary>Modifier le profil (pseudo, bio, infos)</summary>
          <form action={adminUpdateProfileAction} className="ac-form" style={{ marginTop: ".6rem" }}>
            <input type="hidden" name="user_id" value={target.id} />
            <div className="ac-row-split">
              <label className="ac-field"><span>Pseudo</span><input className="ac-input" name="username" defaultValue={target.username ?? ""} minLength={3} maxLength={24} required /></label>
              <label className="ac-field"><span>Version de Windows</span><input className="ac-input" name="windows_version" defaultValue={target.windows_version ?? ""} maxLength={120} /></label>
            </div>
            <label className="ac-field"><span>Bio</span><textarea className="ac-input" name="bio" defaultValue={target.bio ?? ""} maxLength={500} style={{ minHeight: 80 }} /></label>
            <PcConfigFields value={target.pc_config} />
            <div><button type="submit" className="btn btn-primary">Enregistrer le profil</button></div>
          </form>
        </details>
      )}

      {!locked && (
        <details className="ac-edit">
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
      )}

      {canSanction && (
        <>
          <details className="ac-edit">
            <summary>{banned ? "Bannissement en cours : nouvelle sanction ou levée" : "Bannir ce compte"}</summary>
            {banned && target.ban_reason && <p className="muted small" style={{ marginTop: ".5rem" }}>Motif actuel : {target.ban_reason}</p>}
            <BanForm userId={target.id} returnTo={back} />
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
  const res = await rest<FeatureRequest[]>("/feature_requests?order=pinned_at.desc.nullslast,votes_count.desc,created_at.desc&limit=300");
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
                {f.pinned_at && <Pill tone="violet">📌 Épinglée</Pill>}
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
              <form action={togglePinIdeaAction}>
                <input type="hidden" name="id" value={f.id} />
                <input type="hidden" name="pin" value={f.pinned_at ? "0" : "1"} />
                <button type="submit" className="btn">{f.pinned_at ? "📌 Désépingler" : "📌 Épingler en haut du fil"}</button>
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
                        {isAdmin && r.target_user_id && <Link className="btn" href={`/admin?tab=members&user=${r.target_user_id}`}>Gérer le compte</Link>}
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
                      {r.target_user_id && (
                        <details className="ac-revoke">
                          <summary>Sanctionner : bannir ce compte</summary>
                          <BanForm userId={r.target_user_id} moderator={!isAdmin} returnTo="/admin?tab=reports" />
                        </details>
                      )}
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

// ---------------------------------------------------------------------------
// Bannissements et contestations
// ---------------------------------------------------------------------------
function BanDetails({ ban, names, fallbackReason }: { ban: Ban | undefined; names: Record<string, string>; fallbackReason?: string | null }) {
  if (!ban) return <p className="muted small">Aucun détail enregistré (bannissement fait hors du site){fallbackReason ? ` · motif : ${fallbackReason}` : ""}.</p>;
  return (
    <div className="ac-ban-details">
      <p><b>Banni par</b> {ban.banned_by ? <UserLink username={names[ban.banned_by]} /> : "—"} <b>le</b> {fmtDateTimeSec(ban.created_at)}</p>
      <p><b>Raison :</b> {ban.reason}</p>
      <p><b>Durée :</b> {ban.permanent ? "Définitif" : `jusqu’au ${fmtDateTimeSec(ban.banned_until)}`}</p>
      {ban.description && <p className="ac-quote">{ban.description}</p>}
      {ban.screenshots.length > 0 && (
        <div className="ac-evidence-grid">
          {ban.screenshots.map((p) => (
            <a key={p} href={`${SUPABASE_URL}/storage/v1/object/public/ban-evidence/${p}`} target="_blank" rel="noopener noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`${SUPABASE_URL}/storage/v1/object/public/ban-evidence/${p}`} alt="Preuve" className="ac-shot-preview" loading="lazy" />
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

async function BansTab() {
  const nowIso = encodeURIComponent(new Date().toISOString());
  const [profilesRes, bansRes, appealsRes] = await Promise.all([
    rest<Profile[]>(`/profiles?select=*&or=(ban_permanent.eq.true,banned_until.gt.${nowIso})&limit=500`),
    rest<Ban[]>("/bans?select=*&order=created_at.desc&limit=1000"),
    rest<BanAppeal[]>("/ban_appeals?select=*&order=created_at.desc&limit=200"),
  ]);
  const banned = profilesRes.data ?? [];
  const bans = bansRes.data ?? [];
  const appeals = appealsRes.data ?? [];
  const names = await fetchUsernames([...banned.map((p) => p.id), ...bans.flatMap((b) => [b.banned_by, b.user_id]), ...appeals.flatMap((a) => [a.user_id, a.handled_by])]);
  const banById = Object.fromEntries(bans.map((b) => [b.id, b]));
  const activeBanOf = (uid: string) => bans.find((b) => b.user_id === uid && !b.lifted_at);

  const open = appeals.filter((a) => a.status === "open");
  const done = appeals.filter((a) => a.status !== "open").slice(0, 20);

  return (
    <>
      <section className="ac-card vip">
        <h2>Contestations en attente ({open.length})</h2>
        {open.length === 0 ? <p className="muted">Aucune contestation à examiner.</p> : (
          <div className="ac-list">
            {open.map((a) => (
              <article key={a.id} className="ac-item hot">
                <div className="ac-meta"><UserLink username={names[a.user_id]} /><span>{fmtDateTimeSec(a.created_at)}</span></div>
                <p className="ac-quote">{a.message}</p>
                <BanDetails ban={a.ban_id ? banById[a.ban_id] : activeBanOf(a.user_id)} names={names} />
                <div className="ac-actions">
                  <form action={handleAppealAction}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="decision" value="accept" /><button type="submit" className="btn btn-primary">Accepter et débannir</button></form>
                  <form action={handleAppealAction}><input type="hidden" name="id" value={a.id} /><input type="hidden" name="decision" value="reject" /><button type="submit" className="btn ac-btn-danger">Refuser</button></form>
                  <Link className="btn" href={`/admin?tab=members&user=${a.user_id}`}>Gérer le compte</Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="ac-card">
        <h2>Comptes bannis ({banned.length})</h2>
        {banned.length === 0 ? <p className="muted">Aucun compte banni.</p> : (
          <div className="ac-list">
            {banned.map((p) => (
              <article key={p.id} className="ac-item">
                <div className="ac-meta"><UserLink username={p.username} /><span>{p.email}</span><Pill tone="err">{p.ban_permanent ? "Définitif" : `Jusqu’au ${fmtDateTime(p.banned_until)}`}</Pill></div>
                <BanDetails ban={activeBanOf(p.id)} names={names} fallbackReason={p.ban_reason} />
                <div className="ac-actions">
                  <Link className="btn" href={`/admin?tab=members&user=${p.id}`}>Gérer le compte</Link>
                  <form action={unbanUserAction}><input type="hidden" name="user_id" value={p.id} /><input type="hidden" name="return_to" value="/admin?tab=bans" /><button type="submit" className="btn btn-primary">Débannir</button></form>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {done.length > 0 && (
        <section className="ac-card">
          <h2>Contestations traitées</h2>
          <div className="ac-list">
            {done.map((a) => (
              <article key={a.id} className="ac-item">
                <div className="ac-meta">
                  <Pill tone={a.status === "accepted" ? "ok" : "err"}>{a.status === "accepted" ? "Acceptée" : "Refusée"}</Pill>
                  <UserLink username={names[a.user_id]} />
                  <span>{fmtDateTimeSec(a.created_at)}</span>
                  {a.handled_by && <span>traitée par <UserLink username={names[a.handled_by]} /> le {fmtDateTimeSec(a.handled_at)}</span>}
                </div>
                <p className="ac-quote">{a.message}</p>
              </article>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Restrictions du site
// ---------------------------------------------------------------------------
async function SettingsTab() {
  const res = await rest<SiteSetting[]>("/site_settings?select=*");
  const state = Object.fromEntries((res.data ?? []).map((r) => [r.key, r]));
  const activeCount = LOCK_DEFS.filter((d) => state[d.key]?.enabled).length;
  return (
    <section className="ac-card">
      <h2>Restrictions du site ({activeCount} active{activeCount > 1 ? "s" : ""})</h2>
      <p className="muted small">Coche une catégorie pour bloquer la fonction : les boutons correspondants sont grisés pour tout le monde. Décoche pour la réactiver à tout moment. La connexion d’un compte administrateur n’est jamais bloquée.</p>
      <form action={saveLocksAction} className="ac-form">
        <div className="ac-list">
          {LOCK_DEFS.map((d) => {
            const on = !!state[d.key]?.enabled;
            return (
              <label key={d.key} className={`ac-item ac-lock${on ? " on" : ""}`}>
                <span className="ac-lock-top">
                  <input type="checkbox" name={d.key} defaultChecked={on} />
                  <b>{d.label}</b>
                  <Pill tone={on ? "err" : "ok"}>{on ? "Bloqué" : "Actif"}</Pill>
                </span>
                <span className="muted small">{d.help}</span>
              </label>
            );
          })}
        </div>
        <div><button type="submit" className="btn btn-primary">Enregistrer les restrictions</button></div>
      </form>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Annonces importantes
// ---------------------------------------------------------------------------
async function AnnouncementsTab() {
  const res = await rest<Announcement[]>("/announcements?select=*&order=created_at.desc&limit=100");
  const items = res.data ?? [];
  const now = Date.now();
  const tone = { low: "ok", medium: "warn", high: "err" } as const;
  const levelLabel = { low: "Faible", medium: "Modérée", high: "Grave" } as const;
  return (
    <>
      <section className="ac-card">
        <h2>Publier une annonce</h2>
        <p className="muted small">L’annonce s’affiche tout en haut du site pendant la durée choisie : verte (faible), jaune (modérée) ou rouge (grave, non masquable).</p>
        <form action={createAnnouncementAction} className="ac-form">
          <div className="ac-row-split">
            <label className="ac-field"><span>Titre (facultatif)</span><input className="ac-input" name="title" maxLength={120} placeholder="Maintenance prévue" /></label>
            <div className="ac-field"><span>Importance</span><Select name="level" defaultValue="low" options={ANNOUNCE_LEVELS} /></div>
          </div>
          <label className="ac-field"><span>Message</span><textarea className="ac-input" name="message" minLength={3} maxLength={600} required style={{ minHeight: 80 }} /></label>
          <div className="ac-row-split">
            <label className="ac-field"><span>Durée d’affichage</span><input className="ac-input" type="number" name="amount" min={1} max={1000} defaultValue={1} /></label>
            <div className="ac-field"><span>Unité</span><Select name="unit" defaultValue="days" options={BAN_UNITS.filter((u) => u.value !== "years")} /></div>
          </div>
          <div><button type="submit" className="btn btn-primary">Publier l’annonce</button></div>
        </form>
      </section>

      <section className="ac-card">
        <h2>Annonces ({items.length})</h2>
        {items.length === 0 ? <p className="muted">Aucune annonce.</p> : (
          <div className="ac-list">
            {items.map((a) => {
              const active = Date.parse(a.starts_at) <= now && Date.parse(a.ends_at) > now;
              return (
                <article key={a.id} className="ac-item">
                  <div className="ac-meta">
                    <Pill tone={tone[a.level]}>{levelLabel[a.level]}</Pill>
                    <Pill tone={active ? "ok" : "neutral"}>{active ? "Affichée" : "Terminée"}</Pill>
                    <span>jusqu’au {fmtDateTime(a.ends_at)}</span>
                  </div>
                  {a.title && <h4>{a.title}</h4>}
                  <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{a.message}</p>
                  <details className="ac-edit">
                    <summary>Modifier cette annonce</summary>
                    <form action={updateAnnouncementAction} className="ac-form" style={{ marginTop: ".6rem" }}>
                      <input type="hidden" name="id" value={a.id} />
                      <div className="ac-row-split">
                        <label className="ac-field"><span>Titre</span><input className="ac-input" name="title" defaultValue={a.title} maxLength={120} /></label>
                        <div className="ac-field"><span>Importance</span><Select name="level" defaultValue={a.level} options={ANNOUNCE_LEVELS} /></div>
                        <label className="ac-field"><span>Fin de l’affichage</span><input className="ac-input" type="datetime-local" name="ends_at" defaultValue={toInputDateTime(a.ends_at)} required /></label>
                      </div>
                      <label className="ac-field"><span>Message</span><textarea className="ac-input" name="message" defaultValue={a.message} minLength={3} maxLength={600} required style={{ minHeight: 80 }} /></label>
                      <div><button type="submit" className="btn btn-primary">Enregistrer les modifications</button></div>
                    </form>
                  </details>
                  <form action={deleteAnnouncementAction}><input type="hidden" name="id" value={a.id} /><button type="submit" className="btn ac-btn-danger">Supprimer</button></form>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
