import Link from "next/link";
import { notFound } from "next/navigation";
import Gallery from "@/components/Gallery";
import LatestNotes from "@/components/LatestNotes";
import { UnsignedNote } from "@/components/UnsignedNote";
import { getScreenshots } from "@/lib/screenshots";
import { describeVersion } from "@/data/logiciels";
import { getAppLive } from "@/lib/app-data";
import { getLocks } from "@/lib/locks";
import DlLink from "@/components/DlLink";

export const metadata = { title: "Dernière version" };

export default async function LatestPage({ params }) {
  const { slug } = await params;
  const app = await getAppLive(slug);
  if (!app) notFound();
  const v = app.versions[0];
  const locks = await getLocks();
  const shots = getScreenshots(app.screenshotsVersion);
  return (
    <>
      <section className="panel latest-head">
        <span className="badge current-ver">Dernière version</span>
        <h2>{v.titre}</h2>
        <p className="muted small">Version {v.version}, {v.nom}, publiée le {v.date}</p>
        <p className="lead">{describeVersion(v)}</p>
        <div className="stats">
          {v.sections.map((s) => <span key={s.kind} className={`stat cat-${s.kind}`}>{s.items.length} {s.label.toLowerCase()}</span>)}
        </div>
        <div className="file-btns">
          <DlLink internal locked={locks.allDl} className="top-btn ai-top-btn" href={`/${slug}/download`}>Télécharger la {v.version}</DlLink>
          <Link className="btn" href={`/${slug}/changelogs`}>Voir tout l’historique</Link>
        </div>
        <UnsignedNote />
      </section>
      {shots.length > 0 && (
        <>
          <h2 className="sec-title">{app.screenshotsVersion === v.version ? `Aperçu de la version ${v.version}` : "Aperçu de l’application"}</h2>
          <Gallery shots={shots} />
        </>
      )}
      <h2 className="sec-title">Ce qui change</h2>
      <LatestNotes sections={v.sections} />
    </>
  );
}
