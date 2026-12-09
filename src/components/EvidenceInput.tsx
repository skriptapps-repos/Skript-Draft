"use client";
import { useId, useRef, useState, type ChangeEvent } from "react";

const MAX = 5 * 1024 * 1024;
const MAX_FILES = 5;
const TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };

interface Item {
  path: string;
  label: string;
}

// Captures servant de preuves (jusqu'à 5) : envoyées directement vers Supabase Storage (bucket ban-evidence)
export default function EvidenceInput() {
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();

  async function onChange(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;
    if (items.length + files.length > MAX_FILES) return setMsg(`${MAX_FILES} captures maximum.`);

    let base = "";
    try { base = new URL((process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim()).origin; } catch { /* configuration absente */ }
    const key = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();
    if (!base || !key) return setMsg("Envoi d’images indisponible.");

    setBusy(true);
    setMsg("Envoi en cours…");
    const added: Item[] = [];
    let error = "";
    for (const file of files) {
      const ext = TYPES[file.type];
      if (!ext) { error = "Format non pris en charge (PNG, JPEG, WebP ou GIF)."; continue; }
      if (file.size > MAX) { error = "Image trop lourde (5 Mo maximum)."; continue; }
      const name = `${crypto.randomUUID()}.${ext}`;
      try {
        const res = await fetch(`${base}/storage/v1/object/ban-evidence/${name}`, {
          method: "POST",
          headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": file.type },
          body: file,
        });
        if (!res.ok) throw new Error(String(res.status));
        added.push({ path: name, label: file.name });
      } catch {
        error = "Échec de l’envoi d’une capture.";
      }
    }
    setItems((cur) => [...cur, ...added]);
    setBusy(false);
    setMsg(error || (added.length ? `${added.length} capture(s) jointe(s).` : ""));
  }

  return (
    <div className="ac-field ac-shot-input">
      <span>Preuves : captures d’écran (facultatif, {MAX_FILES} max., 5 Mo chacune)</span>
      <input type="hidden" name="evidence_paths" value={items.map((i) => i.path).join(",")} />
      <div className="ac-file">
        <input ref={inputRef} id={inputId} className="ac-sr" type="file" multiple accept="image/png,image/jpeg,image/webp,image/gif" onChange={onChange} />
        <label htmlFor={inputId} className="btn ac-file-btn"><span aria-hidden="true">📎</span> Ajouter des captures</label>
        <span className="ac-file-name">{items.length ? `${items.length} fichier(s)` : "Aucun fichier choisi"}</span>
      </div>
      {items.length > 0 && (
        <ul className="ac-evidence-list">
          {items.map((i) => (
            <li key={i.path}>
              <span className="ac-file-name">{i.label}</span>
              <button type="button" className="btn ac-btn-danger" onClick={() => setItems((cur) => cur.filter((x) => x.path !== i.path))}>Retirer</button>
            </li>
          ))}
        </ul>
      )}
      {msg && <small className="ac-shot-msg" role="status">{msg}{busy ? " Attends la fin avant d’envoyer." : ""}</small>}
    </div>
  );
}
