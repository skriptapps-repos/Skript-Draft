// Règles de mot de passe (utilisées côté navigateur pour l'aide et côté serveur pour la validation)
export const PASSWORD_RULES = [
  { id: "len", label: "8 caractères minimum", test: (p: string) => p.length >= 8 },
  { id: "upper", label: "Une majuscule", test: (p: string) => /\p{Lu}/u.test(p) },
  { id: "lower", label: "Une minuscule", test: (p: string) => /\p{Ll}/u.test(p) },
  { id: "digit", label: "Un chiffre", test: (p: string) => /\d/.test(p) },
  { id: "special", label: "Un caractère spécial (ex. ! ? # @ $ %)", test: (p: string) => /[^\p{L}\p{N}\s]/u.test(p) },
] as const;

/** Retourne un message d'erreur, ou null si le mot de passe est valide */
export function validatePassword(p: string): string | null {
  const missing = PASSWORD_RULES.filter((r) => !r.test(p)).map((r) => r.label.toLowerCase());
  return missing.length ? `Mot de passe trop faible. Il manque : ${missing.join(", ")}.` : null;
}
