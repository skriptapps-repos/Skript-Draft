"use client";
import Link from "next/link";
import { useState } from "react";
import CategoryBlock from "./CategoryBlock";
import Chev from "./Chev";
import { UnsignedNote } from "./UnsignedNote";

export default function ChangelogList({ slug, versions, dlAll = false, dlOld = false }) {
  const keysOf = (v) => v.sections.map((s) => `${v.version}:${s.kind}`);
  const allV = versions.map((v) => v.version);
  const allC = versions.flatMap(keysOf);
  const [openV, setOpenV] = useState(() => new Set([versions[0].version]));
  const [openC, setOpenC] = useState(() => new Set(allC));
  const allOpen = openV.size === allV.length && openC.size === allC.length;

  const flip = (set, key) => { const n = new Set(set); n.has(key) ? n.delete(key) : n.add(key); return n; };
  const toggleVersion = (v) => {
    if (!openV.has(v.version)) setOpenC((c) => new Set([...c, ...keysOf(v)])); // on rouvre aussi ses catégories
    setOpenV((s) => flip(s, v.version));
  };
  const toggleAll = () => {
    setOpenV(new Set(allOpen ? [] : allV));
    setOpenC(new Set(allOpen ? [] : allC));
  };

  return (
    <>
      <div className="cl-tools">
        <span className="muted small">{versions.length} versions</span>
        <button type="button" className="btn" onClick={toggleAll}>{allOpen ? "Tout replier" : "Tout déplier"}</button>
      </div>
      <div className="stack">
        {versions.map((v, i) => {
          const isOpen = openV.has(v.version);
          return (
            <article key={v.version} style={{ "--i": i }} className={`cl-entry${i === 0 ? " current" : ""}${isOpen ? " open" : ""}`}>
              <button type="button" className="cl-head" onClick={() => toggleVersion(v)} aria-expanded={isOpen}>
                <span className={`badge${i === 0 ? " current-ver" : ""}`}>v{v.version}</span>
                <span className="badge">{v.nom}</span>
                <span className="muted small">{v.date}</span>
                <Chev />
                <strong className="cl-title">{v.titre}</strong>
              </button>
              <div className="acc" inert={!isOpen}>
                <div>
                  <div className="acc-in">
                    {v.sections.map((s) => {
                      const k = `${v.version}:${s.kind}`;
                      const o = openC.has(k);
                      return <CategoryBlock key={k} section={s} open={o} onToggle={() => setOpenC((c) => flip(c, k))} />;
                    })}
                    <div className="cl-foot">
                      {(i === 0 ? dlAll : dlAll || dlOld) ? (
                        <span className="btn btn-primary is-locked" aria-disabled="true" title="Temporairement indisponible">Télécharger cette version</span>
                      ) : (
                        <Link className="btn btn-primary" href={`/${slug}/archives#v${v.version}`}>Télécharger cette version</Link>
                      )}
                      {v.releaseUrl && <a className="btn" href={v.releaseUrl} target="_blank" rel="noopener noreferrer">Notes sur GitHub</a>}
                      <UnsignedNote />
                    </div>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </>
  );
}
