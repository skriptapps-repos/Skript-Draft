import { notFound } from "next/navigation";
import { UnsignedNote } from "@/components/UnsignedNote";
import { getAppLive } from "@/lib/app-data";
import { getLocks } from "@/lib/locks";
import DlLink from "@/components/DlLink";

export const metadata = { title: "Télécharger" };

export default async function DownloadPage({ params }) {
  const app = await getAppLive((await params).slug);
  if (!app) notFound();
  const v = app.versions[0];
  const locks = await getLocks();
  return (
    <>
      <section className="panel dl-head">
        <div>
          <h2>Version {v.version}</h2>
          <p className="muted">Publiée le {v.date}</p>
        </div>
        <span className="badge current-ver">Actuelle</span>
      </section>
      <div className="stack">
        <article className="cl-entry os">
          <div>
            <h3>Windows</h3>
            <span className="muted small">{app.architecture}</span>
          </div>
          <div className="file-btns">
            <DlLink locked={locks.allDl} className="btn btn-primary" href={v.setup.url}>Installateur</DlLink>
            {v.portable && <DlLink locked={locks.allDl} className="btn" href={v.portable.url}>Version portable</DlLink>}
          </div>
        </article>
      </div>
      {locks.allDl && <p className="ac-warn" role="status">⛔ Les téléchargements sont temporairement désactivés.</p>}
      <UnsignedNote variant="full" />
      <p className="muted small">Une autre version ? Consulte les <a className="link-btn" href={`/${app.slug}/archives`}>anciennes versions</a>.</p>
    </>
  );
}
