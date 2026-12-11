import { notFound } from "next/navigation";
import { UnsignedNote } from "@/components/UnsignedNote";
import { getAppLive } from "@/lib/app-data";
import { getLocks } from "@/lib/locks";
import DlLink from "@/components/DlLink";

export const metadata = { title: "Anciennes versions" };

export default async function ArchivesPage({ params }) {
  const app = await getAppLive((await params).slug);
  if (!app) notFound();
  const locks = await getLocks();
  return (
    <>
    <UnsignedNote variant="full" />
    <div className="stack">
      {app.versions.map((v, i) => (
        <article key={v.version} id={`v${v.version}`} style={{ "--i": i }} className={`cl-entry${i === 0 ? " current" : ""}`}>
          <div className="ar-top">
            <strong className="ar-title">Version {v.version}</strong>
            <span className="badge">{v.nom}</span>
            {i === 0 && <span className="badge current-ver">Actuelle</span>}
            <span className="muted small">{v.date}</span>
          </div>
          <p className="ar-note">{v.titre}</p>
          <div className="file-btns">
            <DlLink locked={i === 0 ? locks.allDl : locks.oldDl} className="chip" href={v.setup.url}>Installateur (.exe)</DlLink>
            {v.portable && <DlLink locked={i === 0 ? locks.allDl : locks.oldDl} className="chip" href={v.portable.url}>Portable (.exe)</DlLink>}
            {v.releaseUrl && <a className="chip" href={v.releaseUrl} target="_blank" rel="noopener noreferrer">Notes sur GitHub</a>}
          </div>
        </article>
      ))}
    </div>
    </>
  );
}
