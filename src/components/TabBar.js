"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

// Onglets avec la « pastille » qui glisse (même comportement que le ruban de l'app)
export default function TabBar({ items, label }) {
  const pathname = usePathname();
  const host = useRef(null);
  const [pill, setPill] = useState({ x: 0, w: 0, anim: false });
  const [notice, setNotice] = useState(null);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (!notice) return;
    setLeaving(false);
    const a = setTimeout(() => setLeaving(true), 4200);
    const b = setTimeout(() => { setNotice(null); setLeaving(false); }, 4500);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [notice]);
  const active = items.find((i) => !i.disabled && (i.exact ? pathname === i.href : pathname === i.href || pathname.startsWith(i.href + "/")));

  useLayoutEffect(() => {
    const measure = (anim) => {
      const el = host.current?.querySelector(".rb-tab.on");
      if (el && host.current && host.current.scrollWidth > host.current.clientWidth) {
        host.current.scrollLeft = el.offsetLeft - (host.current.clientWidth - el.offsetWidth) / 2;
      }
      setPill(el ? { x: el.offsetLeft, w: el.offsetWidth, anim } : { x: 0, w: 0, anim });
    };
    measure(false);
    const id = requestAnimationFrame(() => setPill((p) => ({ ...p, anim: true })));
    const onResize = () => measure(false);
    window.addEventListener("resize", onResize);
    return () => { cancelAnimationFrame(id); window.removeEventListener("resize", onResize); };
  }, [active?.href]);

  return (
    <nav className="rb-tabs" ref={host} aria-label={label}>
      <span className="rb-pill" style={{ width: pill.w, opacity: pill.w ? 1 : 0, transform: `translateX(${pill.x - 3}px)`, transition: pill.anim ? undefined : "none" }} />
      {items.map((i) =>
        i.disabled ? (
          <button key={i.href} type="button" className="rb-tab is-disabled" aria-disabled="true" onClick={() => setNotice(i.notice || "Indisponible pour le moment.")}>
            {i.label}
            <span className="rb-dot" aria-hidden="true" />
          </button>
        ) : (
          <Link key={i.href} href={i.href} className={`rb-tab${i === active ? " on" : ""}`} aria-current={i === active ? "page" : undefined}>
            {i.label}
          </Link>
        ),
      )}
    {notice && createPortal(<span className={`rb-notice${leaving ? " leaving" : ""}`} role="status">🔒 {notice}</span>, document.body)}
    </nav>
  );
}
