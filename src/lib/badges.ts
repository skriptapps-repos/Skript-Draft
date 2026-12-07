// Catalogue des badges. Les conditions sont calculées dans la base (fonction SQL all_badges) : garder les identifiants identiques.
export interface BadgeDef {
  id: string;
  label: string;
  emoji: string;
  condition: string;
}

export const BADGES: BadgeDef[] = [
  { id: "founder", label: "Fondateur", emoji: "👑", condition: "Jamais automatique : attribué par un administrateur." },
  { id: "cofounder", label: "Co-fondateur", emoji: "🌟", condition: "Jamais automatique : attribué par un administrateur." },
  { id: "administrator", label: "Administrateur", emoji: "🛡️", condition: "Avoir le rôle Administrateur (donné par un admin)." },
  { id: "moderator", label: "Modérateur", emoji: "🔨", condition: "Avoir le rôle Modérateur (donné par un admin)." },
  { id: "beta_emeritus", label: "Bêta-Testeur Émérite", emoji: "🧪", condition: "Avoir le rôle Bêta-testeur (candidature approuvée)." },
  { id: "bug_hunter", label: "Chasseur de Bugs", emoji: "🐛", condition: "10 bugs signalés puis résolus." },
  { id: "bug_exterminator", label: "Exterminateur de Bugs", emoji: "💥", condition: "5 bugs signalés puis résolus." },
  { id: "eagle_eye", label: "Œil de Lynx", emoji: "👁️", condition: "1 bug signalé puis résolu." },
  { id: "ideator", label: "Idéateur", emoji: "💡", condition: "10 idées proposées puis acceptées." },
  { id: "visionary", label: "Visionnaire", emoji: "🔭", condition: "5 idées proposées puis acceptées." },
  { id: "contributor", label: "Contributeur", emoji: "🤝", condition: "1 idée proposée puis acceptée." },
  { id: "translator", label: "Traducteur", emoji: "🌍", condition: "Attribué par un administrateur." },
  { id: "designer", label: "Designer", emoji: "🎨", condition: "Attribué par un administrateur." },
  { id: "windows_tester", label: "Testeur Windows", emoji: "💻", condition: "Attribué par un administrateur." },
  { id: "mentor", label: "Mentor", emoji: "🎓", condition: "10 solutions validées sur le forum d’aide." },
  { id: "ambassador", label: "Ambassadeur", emoji: "📣", condition: "Avoir 5 amis." },
  { id: "supporter", label: "Supporter", emoji: "💜", condition: "Avoir mis 10 cœurs sur des actualités." },
  { id: "pioneer", label: "Pionnier", emoji: "🚀", condition: "Faire partie des 20 premiers membres inscrits." },
  { id: "perfectionist", label: "Perfectionniste", emoji: "✨", condition: "Débloquer tous les autres badges, sauf Fondateur, Co-fondateur, Administrateur et Modérateur." },
  { id: "regular", label: "Habitué", emoji: "🌱", condition: "Compte créé depuis 30 jours." },
  { id: "loyal", label: "Fidèle", emoji: "🌿", condition: "Compte créé depuis 6 mois." },
  { id: "veteran", label: "Vétéran", emoji: "🏅", condition: "Compte créé depuis 1 an." },
  { id: "elder", label: "Ancien", emoji: "🌳", condition: "Compte créé depuis 2 ans." },
  { id: "dean", label: "Doyen", emoji: "🏰", condition: "Compte créé depuis 3 ans." },
];

export function badgeById(id: string | null | undefined): BadgeDef | null {
  return BADGES.find((b) => b.id === id) ?? null;
}

const ALWAYS_MYTHIC = ["founder", "cofounder", "administrator", "moderator", "perfectionist"];

/** mythic = dégradé animé · gold = or · normal */
export function badgeTier(id: string, pct: number | null | undefined): "mythic" | "gold" | "normal" {
  if (ALWAYS_MYTHIC.includes(id) || (pct != null && pct < 1)) return "mythic";
  if (id === "beta_emeritus" || (pct != null && pct < 10)) return "gold";
  return "normal";
}

export function fmtPct(p: number): string {
  return `${p < 10 ? p.toFixed(1).replace(".", ",") : Math.round(p)} %`;
}

export const PROTECTED_BADGES = ["founder", "cofounder", "administrator"];
