import { cache } from "react";
import { rest } from "@/lib/supabase";

export interface Locks {
  ideas: boolean;
  bugs: boolean;
  help: boolean;
  signup: boolean;
  login: boolean;
  betaDl: boolean;
  oldDl: boolean;
  allDl: boolean;
}

export const LOCK_DEFS = [
  { key: "lock_ideas", label: "Nouvelles idées", help: "Grise le formulaire « Proposer une idée » et refuse toute nouvelle idée (les votes restent possibles)." },
  { key: "lock_bugs", label: "Rapports de bug", help: "Grise les formulaires de rapport de bug (public et bêta)." },
  { key: "lock_help", label: "Nouveaux sujets d’aide", help: "Grise le formulaire « Poser une question » du forum d’aide (les réponses aux sujets existants restent possibles)." },
  { key: "lock_signup", label: "Création de compte", help: "Grise le bouton « Créer mon compte » et ferme les inscriptions." },
  { key: "lock_login", label: "Connexion à un compte", help: "Grise le bouton Connexion. Les administrateurs peuvent toujours se connecter (via la page /login)." },
  { key: "lock_beta_dl", label: "Téléchargement des versions bêta", help: "Grise les boutons de téléchargement de la zone bêta." },
  { key: "lock_old_dl", label: "Téléchargement des anciennes versions", help: "Grise les téléchargements de toutes les versions sauf la dernière." },
  { key: "lock_all_dl", label: "Tous les téléchargements", help: "Grise tous les boutons de téléchargement du site (stable, anciennes versions et bêta)." },
] as const;

export const getLocks = cache(async (): Promise<Locks> => {
  const r = await rest<{ key: string; enabled: boolean }[]>("/site_settings?select=key,enabled", { anon: true, revalidate: 15, tags: ["locks"] });
  const on = new Set((r.data ?? []).filter((x) => x.enabled).map((x) => x.key));
  return {
    ideas: on.has("lock_ideas"),
    bugs: on.has("lock_bugs"),
    help: on.has("lock_help"),
    signup: on.has("lock_signup"),
    login: on.has("lock_login"),
    betaDl: on.has("lock_beta_dl") || on.has("lock_all_dl"),
    oldDl: on.has("lock_old_dl") || on.has("lock_all_dl"),
    allDl: on.has("lock_all_dl"),
  };
});
