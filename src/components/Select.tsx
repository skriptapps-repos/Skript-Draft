"use client";
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";

export interface SelectOption {
  value: string;
  label: string;
}

interface Pos {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxH: number;
}

// Menu déroulant au style du site (remplace le <select> natif).
// La liste est affichée dans <body> (portail) : toujours au premier plan, avec une animation de glissement
// (vers le bas ou vers le haut sur ordinateur, feuille qui monte du bas de l'écran sur mobile).
export default function Select({
  name,
  options,
  defaultValue = "",
  placeholder = "Choisir…",
  disabled = false,
  className = "",
}: {
  name: string;
  options: readonly SelectOption[];
  defaultValue?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}) {
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [closing, setClosing] = useState(false);
  const [active, setActive] = useState(-1);
  const [pos, setPos] = useState<Pos | null>(null);
  const [sheet, setSheet] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();

  const place = useCallback(() => {
    const r = btnRef.current?.getBoundingClientRect();
    if (!r) return;
    const below = window.innerHeight - r.bottom;
    const up = below < 240 && r.top > below;
    setPos(
      up
        ? { left: r.left, width: r.width, bottom: window.innerHeight - r.top + 6, maxH: Math.min(260, r.top - 16) }
        : { left: r.left, width: r.width, top: r.bottom + 6, maxH: Math.min(260, below - 16) },
    );
  }, []);

  // montage / démontage différé : laisse jouer l'animation de fermeture
  useEffect(() => {
    if (open) {
      setMounted(true);
      setClosing(false);
      return;
    }
    if (!mounted) return;
    setClosing(true);
    const t = setTimeout(() => {
      setMounted(false);
      setClosing(false);
    }, sheet ? 280 : 180);
    return () => clearTimeout(t);
  }, [open, mounted, sheet]);

  useEffect(() => {
    if (!open) return;
    if (!sheet) place();
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node;
      if (btnRef.current?.contains(t) || listRef.current?.contains(t)) return;
      if ((t as HTMLElement).classList?.contains("ac-sheet-backdrop")) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, place, sheet]);

  const current = options.find((o) => o.value === value);

  const choose = (v: string) => {
    setValue(v);
    setOpen(false);
    btnRef.current?.focus();
  };

  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const idx = options.findIndex((o) => o.value === value);
      const base = open ? active : idx;
      setOpen(true);
      setActive(Math.min(options.length - 1, Math.max(0, base + (e.key === "ArrowDown" ? 1 : -1))));
    } else if (e.key === "Enter" && open && active >= 0) {
      e.preventDefault();
      choose(options[active].value);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  const up = pos?.bottom !== undefined;

  return (
    <div className={`ac-select${open ? " open" : ""}${disabled ? " disabled" : ""} ${className}`.trim()}>
      <input type="hidden" name={name} value={value} />
      <button
        ref={btnRef}
        type="button"
        className="ac-select-btn"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => {
          setSheet(window.matchMedia("(max-width: 640px)").matches);
          setActive(options.findIndex((o) => o.value === value));
          setOpen((o) => !o);
        }}
        onKeyDown={onKey}
      >
        <span className={current ? "" : "ph"}>{current ? current.label : placeholder}</span>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {mounted &&
        (sheet || pos) &&
        createPortal(
          <>
            {sheet && <div className={`ac-sheet-backdrop${closing ? " closing" : ""}`} onClick={() => setOpen(false)} />}
            <ul
              ref={listRef}
              id={listId}
              role="listbox"
              className={`ac-select-list${sheet ? " sheet" : up ? " up" : ""}${closing ? " closing" : ""}`}
              style={sheet || !pos ? undefined : { left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, maxHeight: pos.maxH }}
            >
              {options.map((o, i) => (
                <li
                  key={o.value}
                  role="option"
                  aria-selected={o.value === value}
                  className={`${o.value === value ? "sel" : ""}${i === active ? " act" : ""}`.trim()}
                  onMouseEnter={() => setActive(i)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    choose(o.value);
                  }}
                  onClick={() => sheet && choose(o.value)}
                >
                  {o.label}
                </li>
              ))}
            </ul>
          </>,
          document.body,
        )}
    </div>
  );
}
