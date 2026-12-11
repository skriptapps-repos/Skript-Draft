import Link from "next/link";
import { getAppLive } from "@/lib/app-data";

// Bouton « Télécharger la vX.Y.Z » : mène à la page de téléchargement (pas de téléchargement direct)
export default async function LatestDownloadButton({
  slug = "skript-draft",
  className = "top-btn ai-top-btn",
  locked = false,
}: {
  slug?: string;
  className?: string;
  locked?: boolean;
}) {
  const app = await getAppLive(slug);
  const label = app ? `Télécharger la v${app.version}` : "Télécharger";
  if (locked) {
    return (
      <span className={`${className} is-locked`} aria-disabled="true" title="Temporairement indisponible">
        {label}
      </span>
    );
  }
  return (
    <Link className={className} href={`/${slug}/download`}>
      {label}
    </Link>
  );
}
