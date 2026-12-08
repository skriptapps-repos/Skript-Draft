import { redirect } from "next/navigation";
import BadgePill from "@/components/BadgePill";
import Flash from "@/components/Flash";
import PasswordInput from "@/components/PasswordInput";
import PcConfigFields from "@/components/PcConfigFields";
import Select from "@/components/Select";
import ThemeSwitch from "@/components/ThemeSwitch";
import {
  changePasswordAction,
  equipBadgeAction,
  updateNotificationsAction,
  updatePrivacyAction,
  updateProfileAction,
} from "@/app/actions";
import { BADGES, badgeTier, fmtPct } from "@/lib/badges";
import { banMessage, isBanned } from "@/lib/act";
import { getCurrentProfile, rest } from "@/lib/supabase";
import { first } from "@/lib/format";
import { getBadgesOf, getRarity } from "@/lib/users";

export const metadata = { title: "Paramètres" };
export const dynamic = "force-dynamic";

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function SettingsPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login?next=/settings&error=" + encodeURIComponent("Connecte-toi pour accéder aux paramètres."));

  const [rarity, unlocked, blockedRes] = await Promise.all([
    getRarity(),
    getBadgesOf(profile.id),
    rest<{ badge_id: string }[]>(`/user_badges?user_id=eq.${profile.id}&status=eq.blocked&select=badge_id`),
  ]);
  const blocked = new Set((blockedRes.data ?? []).map((b) => b.badge_id));
  const have = new Set(unlocked);

  return (
    <div className="ac-wrap page-in">
      <section className="panel ac-head">
        <div className="grow">
          <h1>Paramètres du compte</h1>
          <nav className="ac-tabs" aria-label="Sections">
            {[["profil", "Profil"], ["badges", "Badges"], ["notifications", "Notifications"], ["confidentialite", "Confidentialité"], ["apparence", "Apparence"], ["securite", "Sécurité"]].map(([id, label]) => (
              <a key={id} href={`#${id}`} className="ac-tab">{label}</a>
            ))}
          </nav>
        </div>
      </section>

      <Flash ok={first(sp.ok)} error={first(sp.error)} />
      {isBanned(profile) && <p className="ac-alert err" role="alert">{banMessage(profile)}</p>}

      <section className="ac-card" id="profil">
        <h2>Profil</h2>
        <form action={updateProfileAction} className="ac-form">
          <div className="ac-row-split">
            <label className="ac-field">
              <span>Pseudo (lettres, chiffres, . _ -)</span>
              <input className="ac-input" name="username" defaultValue={profile.username ?? ""} minLength={3} maxLength={24} pattern="[A-Za-z0-9._\-]{3,24}" required />
            </label>
            <label className="ac-field">
              <span>Version de Windows</span>
              <input className="ac-input" name="windows_version" defaultValue={profile.windows_version ?? ""} maxLength={120} placeholder="Windows 11 24H2" />
            </label>
          </div>
          <label className="ac-field">
            <span>Bio (500 caractères max.)</span>
            <textarea className="ac-input" name="bio" defaultValue={profile.bio ?? ""} maxLength={500} style={{ minHeight: 90 }} />
          </label>
          <PcConfigFields value={profile.pc_config} />
          <div><button type="submit" className="btn btn-primary">Enregistrer le profil</button></div>
        </form>
      </section>

      <section className="ac-card" id="badges">
        <h2>Badge affiché</h2>
        <p className="muted small">Choisis le badge affiché sur ton profil parmi ceux que tu as débloqués. Le pourcentage indique la part des comptes qui le possèdent.</p>
        <div className="ac-badge-grid">
          {BADGES.map((b) => {
            const isOn = have.has(b.id);
            const isBlocked = blocked.has(b.id);
            const pct = rarity[b.id] ?? 0;
            const equipped = profile.badge_title === b.id;
            return (
              <article key={b.id} className={`ac-badge-card${isOn ? " on" : " off"}${equipped ? " equipped" : ""}`}>
                <div className="ac-badge-top">
                  <BadgePill id={b.id} pct={pct} />
                </div>
                <p className="muted small">{b.condition}</p>
                <p className="small">
                  {isBlocked ? "⛔ Bloqué par un administrateur" : isOn ? "✅ Débloqué" : "🔒 Verrouillé"}
                  {" · "}
                  <span className={`tier-${badgeTier(b.id, pct)}`}>{fmtPct(pct)} des comptes</span>
                </p>
                {isOn && !equipped && (
                  <form action={equipBadgeAction}>
                    <input type="hidden" name="badge_id" value={b.id} />
                    <button type="submit" className="btn">Équiper</button>
                  </form>
                )}
                {equipped && (
                  <form action={equipBadgeAction}>
                    <input type="hidden" name="badge_id" value="" />
                    <button type="submit" className="btn">Retirer (équipé)</button>
                  </form>
                )}
              </article>
            );
          })}
        </div>
      </section>

      <section className="ac-card" id="notifications">
        <h2>Notifications par e-mail</h2>
        <form action={updateNotificationsAction} className="ac-form">
          <label className="ac-check"><input type="checkbox" name="notify_major" defaultChecked={profile.notify_major} /> Recevoir un e-mail à chaque mise à jour majeure</label>
          <label className="ac-check"><input type="checkbox" name="notify_beta" defaultChecked={profile.notify_beta} /> Bêta-testeurs : recevoir un e-mail à chaque nouvelle bêta</label>
          <div><button type="submit" className="btn btn-primary">Enregistrer</button></div>
        </form>
      </section>

      <section className="ac-card" id="confidentialite">
        <h2>Confidentialité</h2>
        <form action={updatePrivacyAction} className="ac-form">
          <label className="ac-check"><input type="checkbox" name="show_config" defaultChecked={profile.show_config} /> Afficher ma version de Windows et ma configuration PC sur mon profil public</label>
          <div className="ac-field" style={{ maxWidth: 360 }}>
            <span>Qui peut voir ma liste d’amis ?</span>
            <Select
              name="friends_visibility"
              defaultValue={profile.friends_visibility}
              options={[{ value: "public", label: "Tout le monde" }, { value: "friends", label: "Mes amis uniquement" }, { value: "private", label: "Personne (moi seul)" }]}
            />
          </div>
          <div><button type="submit" className="btn btn-primary">Enregistrer</button></div>
        </form>
      </section>

      <section className="ac-card ac-settings-theme" id="apparence">
        <h2>Apparence</h2>
        <p className="muted small">Thème du site : clair, sombre ou AMOLED.</p>
        <ThemeSwitch />
      </section>

      <section className="ac-card" id="securite">
        <h2>Changer mon mot de passe</h2>
        <form action={changePasswordAction} className="ac-form">
          <div className="ac-row-split ac-row-top">
            <label className="ac-field"><span>Mot de passe actuel</span><PasswordInput name="current_password" autoComplete="current-password" required /></label>
            <label className="ac-field"><span>Nouveau mot de passe</span><PasswordInput name="new_password" minLength={8} autoComplete="new-password" required rules /></label>
            <label className="ac-field"><span>Confirmer le nouveau</span><PasswordInput name="confirm_password" minLength={8} autoComplete="new-password" required /></label>
          </div>
          <div><button type="submit" className="btn btn-primary">Modifier le mot de passe</button></div>
        </form>
      </section>
    </div>
  );
}
