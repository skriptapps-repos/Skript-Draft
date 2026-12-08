import Link from "next/link";
import { getAppLive } from "@/lib/app-data";

// Bouton « Télécharger la vX.Y.Z » : mène à la page de téléchargement (pas de téléchargement direct)
export default async function LatestDownloadButton({
  slug = "skript-draft",
  className = "top-btn ai-top-btn",
}: {
  slug?: string;
  className?: string;
}) {
  const app = await getAppLive(slug);
  return (
    <Link className={className} href={`/${slug}/download`}>
      {app ? `Télécharger la v${app.version}` : "Télécharger"}
    </Link>
  );
}
