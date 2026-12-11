import Link from "next/link";
import { SkriptLogo } from "@/components/Logo";
import { UnsignedNote } from "@/components/UnsignedNote";
import { getScreenshots } from "@/lib/screenshots";
import { getAllAppsLive } from "@/lib/app-data";
import { getLocks } from "@/lib/locks";
import DlLink from "@/components/DlLink";

export default async function HomePage() {
  const apps = await getAllAppsLive();
  const locks = await getLocks();
  const hero = apps[0];
  const shot = getScreenshots(hero.screenshotsVersion)[0];
  return (
    <div className="page-in">
      <section className="panel hero">
        <SkriptLogo className="hero-logo" />
        <Link href={`/${hero.slug}/latest`} className="badge current-ver">Dernière version : v{hero.version}, le {hero.dateVersion}</Link>
        <h1><span className="grad-text">{hero.nom}</span></h1>
        <p className="lead">{hero.slogan}</p>
        <p className="sub">{hero.description}</p>
        <div className="row">
          <DlLink internal locked={locks.allDl} href={`/${hero.slug}/download`} className="top-btn lg ai-top-btn">Télécharger pour Windows</DlLink>
          <Link href={`/${hero.slug}`} className="top-btn lg">Découvrir le logiciel</Link>
        </div>
        <UnsignedNote />
        <div className="row">
          {hero.plateformes.map((p) => <span className="badge" key={p}>{p}</span>)}
        </div>
        {shot && <img className="hero-shot" src={shot.src} alt={shot.alt} />}
      </section>

      <h2 className="sec-title">Nos applications</h2>
      <div className="stack">
        {apps.map((app) => (
          <article className="cl-entry app-card" key={app.slug} style={{ "--i": 2 }}>
            <SkriptLogo className="card-logo" />
            <div className="grow">
              <strong>{app.nom}</strong> <span className="badge">v{app.version}</span>
              <p className="muted">{app.description}</p>
            </div>
            <div className="file-btns">
              <Link className="btn" href={`/${app.slug}`}>Présentation</Link>
              <Link className="btn" href={`/${app.slug}/changelogs`}>Nouveautés</Link>
              <DlLink internal locked={locks.allDl} className="btn btn-primary" href={`/${app.slug}/download`}>Télécharger</DlLink>
            </div>
            <UnsignedNote />
          </article>
        ))}
      </div>
    </div>
  );
}
