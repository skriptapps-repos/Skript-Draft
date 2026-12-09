import Link from "next/link";
import { logoutAction } from "@/app/actions";
import { banMessage } from "@/lib/act";
import type { Profile } from "@/lib/supabase";

// Seul écran accessible à un compte banni
export default function BanScreen({ profile }: { profile: Profile }) {
  return (
    <section className="panel ban-screen">
      <div className="ban-icon" aria-hidden="true">⛔</div>
      <h1>Compte suspendu</h1>
      <p className="lead">{banMessage(profile)}</p>
      <p className="muted">Tu n’as accès ni à ton profil ni au reste du site pendant la durée de la sanction. Si tu penses qu’il s’agit d’une erreur, tu peux écrire aux administrateurs.</p>
      <div className="ac-actions" style={{ justifyContent: "center" }}>
        <Link href="/appeal" className="btn btn-primary">Contester mon bannissement</Link>
        <form action={logoutAction}><button type="submit" className="btn">Se déconnecter</button></form>
      </div>
    </section>
  );
}
