import Link from "next/link";
import type { ReactNode } from "react";

// Bouton / lien de téléchargement qui se grise quand l'administrateur a bloqué la fonction
export default function DlLink({
  href,
  locked = false,
  className = "btn",
  internal = false,
  children,
}: {
  href: string;
  locked?: boolean;
  className?: string;
  internal?: boolean;
  children: ReactNode;
}) {
  if (locked) {
    return (
      <span className={`${className} is-locked`} aria-disabled="true" title="Temporairement indisponible">
        {children}
      </span>
    );
  }
  return internal ? (
    <Link className={className} href={href}>{children}</Link>
  ) : (
    <a className={className} href={href} rel="noopener noreferrer">{children}</a>
  );
}
