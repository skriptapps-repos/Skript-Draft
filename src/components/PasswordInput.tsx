"use client";
import { useState, type ChangeEvent, type InputHTMLAttributes } from "react";
import { PASSWORD_RULES } from "@/lib/password";

// Champ mot de passe : œil pour afficher / masquer + (option) liste des règles qui se coche en direct
export default function PasswordInput({
  rules = false,
  onChange,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "className"> & { rules?: boolean }) {
  const [shown, setShown] = useState(false);
  const [val, setVal] = useState("");
  const handle = (e: ChangeEvent<HTMLInputElement>) => {
    setVal(e.target.value);
    onChange?.(e);
  };
  return (
    <>
      <span className="ac-pw">
        <input {...props} onChange={handle} className="ac-input" type={shown ? "text" : "password"} />
        <button
          type="button"
          className="ac-pw-btn"
          onClick={() => setShown((v) => !v)}
          aria-label={shown ? "Masquer le mot de passe" : "Afficher le mot de passe"}
          aria-pressed={shown}
          title={shown ? "Masquer le mot de passe" : "Afficher le mot de passe"}
        >
          {shown ? (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
              <path d="M1 1l22 22" />
            </svg>
          ) : (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          )}
        </button>
      </span>
      {rules && (
        <ul className="ac-rules" aria-label="Règles du mot de passe">
          {PASSWORD_RULES.map((r) => (
            <li key={r.id} className={r.test(val) ? "ok" : ""}>
              <span aria-hidden="true">{r.test(val) ? "✓" : "•"}</span> {r.label}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
