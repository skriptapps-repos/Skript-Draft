"use client";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

export interface SelectOption {
  value: string;
  label: string;
}

// Menu déroulant au style du site (remplace le <select> natif). La valeur est envoyée par un champ caché.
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
  const [active, setActive] = useState(-1);
  const ref = useRef<HTMLDivElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const current = options.find((o) => o.value === value);

  const choose = (v: string) => {
    setValue(v);
    setOpen(false);
  };

  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const idx = options.findIndex((o) => o.value === value);
      const base = open ? active : idx;
      const next = Math.min(options.length - 1, Math.max(0, base + (e.key === "ArrowDown" ? 1 : -1)));
      setOpen(true);
      setActive(next);
    } else if (e.key === "Enter" && open && active >= 0) {
      e.preventDefault();
      choose(options[active].value);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div className={`ac-select${open ? " open" : ""}${disabled ? " disabled" : ""} ${className}`.trim()} ref={ref}>
      <input type="hidden" name={name} value={value} />
      <button
        type="button"
        className="ac-select-btn"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => {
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
      {open && (
        <ul id={listId} role="listbox" className="ac-select-list">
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
            >
              {o.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
