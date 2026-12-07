import Link from "next/link";
import Flash from "@/components/Flash";
import PasswordInput from "@/components/PasswordInput";
import RecoveryBridge from "@/components/RecoveryBridge";
import { resetPasswordAction } from "@/app/actions";
import { getCurrentUser } from "@/lib/supabase";
import { first } from "@/lib/format";

export const metadata = { title: "Nouveau mot de passe" };
export const dynamic = "force-dynamic";

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function ResetPasswordPage({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const user = await getCurrentUser();

  return (
    <div className="ac-wrap page-in">
      <section className="panel ac-head">
        <div className="grow">
          <h1>Choisir un nouveau mot de passe</h1>
          <p className="muted">Page de réinitialisation du mot de passe.</p>
        </div>
      </section>

      <Flash ok={first(sp.ok)} error={first(sp.error)} />

      {user ? (
        <section className="ac-card">
          <form action={resetPasswordAction} className="ac-form">
            <label className="ac-field">
              <span>Nouveau mot de passe</span>
              <PasswordInput name="new_password" minLength={8} autoComplete="new-password" required rules />
            </label>
            <label className="ac-field">
              <span>Confirmer le mot de passe</span>
              <PasswordInput name="confirm_password" minLength={8} autoComplete="new-password" required />
            </label>
            <div><button type="submit" className="btn btn-primary">Enregistrer le mot de passe</button></div>
          </form>
        </section>
      ) : (
        <section className="ac-card">
          {/* Le lien de l'e-mail contient les jetons dans le « # » : ce composant les lit et ouvre la session */}
          <RecoveryBridge />
          <p className="muted small" style={{ marginTop: ".8rem" }}>
            Pas de lien en cours ? <Link href="/forgot-password">Demander un nouvel e-mail</Link>
          </p>
        </section>
      )}
    </div>
  );
}
