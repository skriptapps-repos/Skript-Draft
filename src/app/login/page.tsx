import Link from "next/link";
import { redirect } from "next/navigation";
import Flash from "@/components/Flash";
import PasswordInput from "@/components/PasswordInput";
import { loginAction, signupAction } from "@/app/actions";
import { getCurrentProfile } from "@/lib/supabase";
import { first } from "@/lib/format";
import { getLocks } from "@/lib/locks";

export const metadata = { title: "Connexion" };
export const dynamic = "force-dynamic";

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function LoginPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  if (await getCurrentProfile()) redirect("/dashboard");
  const next = first(sp.next);
  const locks = await getLocks();

  return (
    <div className="ac-wrap page-in">
      <section className="panel ac-head">
        <div className="grow">
          <h1>Mon compte Skript Draft</h1>
          <p className="muted">Connecte-toi pour signaler un bug, voter pour des idées ou postuler au programme Bêta-Testeur.</p>
        </div>
      </section>

      <Flash ok={first(sp.ok)} error={first(sp.error)} />

      <div className="ac-grid2">
        <section className="ac-card" id="connexion">
          <h2>Connexion</h2>
          <form action={loginAction} className="ac-form">
            <input type="hidden" name="next" value={next} />
            <label className="ac-field">
              <span>Adresse e-mail</span>
              <input className="ac-input" type="email" name="email" autoComplete="email" required />
            </label>
            <label className="ac-field">
              <span>Mot de passe</span>
              <PasswordInput name="password" autoComplete="current-password" required />
            </label>
            {locks.login && <p className="ac-warn" role="status">🔒 La connexion est temporairement réservée aux administrateurs.</p>}
            <button type="submit" className="btn btn-primary">Se connecter</button>
            <Link href="/forgot-password" className="muted small">Mot de passe oublié ?</Link>
          </form>
        </section>

        <section className="ac-card" id="inscription">
          <h2>Créer un compte</h2>
          <form action={signupAction} className="ac-form">
            <label className="ac-field">
              <span>Pseudo (3 à 24 car. : lettres, chiffres, . _ -)</span>
              <input className="ac-input" type="text" name="username" minLength={3} maxLength={24} pattern="[A-Za-z0-9._\-]{3,24}" title="Lettres, chiffres, point, tiret ou underscore" autoComplete="nickname" required />
            </label>
            <label className="ac-field">
              <span>Adresse e-mail</span>
              <input className="ac-input" type="email" name="email" autoComplete="email" required />
            </label>
            <label className="ac-field">
              <span>Mot de passe</span>
              <PasswordInput name="password" minLength={8} autoComplete="new-password" required rules />
            </label>
            {locks.signup && <p className="ac-warn" role="status">⛔ Les inscriptions sont temporairement fermées.</p>}
            <button type="submit" className="btn btn-primary" disabled={locks.signup}>Créer mon compte</button>
          </form>
        </section>
      </div>
    </div>
  );
}
