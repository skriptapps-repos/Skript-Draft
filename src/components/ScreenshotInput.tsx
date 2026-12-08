"use client";
import { useEffect, useId, useRef, useState, type ChangeEvent } from "react";

const MAX = 5 * 1024 * 1024;
const TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };

// Envoie la capture directement vers Supabase Storage (sans passer par le serveur du site), puis mémorise son nom
export default function ScreenshotInput() {
  const [state, setState] = useState<"idle" | "uploading" | "done" | "error">("idle");
  const [path, setPath] = useState("");
  const [msg, setMsg] = useState("");
  const [preview, setPreview] = useState("");
  const [fileName, setFileName] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const reset = () => {
    if (inputRef.current) inputRef.current.value = "";
    setFileName("");
    setPath("");
    setPreview("");
    setState("idle");
    setMsg("");
  };

  async function onChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return reset();
    const ext = TYPES[file.type];
    if (!ext) { e.target.value = ""; setState("error"); setMsg("Format non pris en charge (PNG, JPEG, WebP ou GIF)."); return; }
    if (file.size > MAX) { e.target.value = ""; setState("error"); setMsg("Image trop lourde (5 Mo maximum)."); return; }

    let base = "";
    try { base = new URL((process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim()).origin; } catch { /* configuration absente */ }
    const key = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();
    if (!base || !key) { setState("error"); setMsg("Envoi d’images indisponible."); return; }

    setFileName(file.name);
    setState("uploading");
    setMsg("Envoi de la capture…");
    setPath("");
    const name = `${crypto.randomUUID()}.${ext}`;
    try {
      const res = await fetch(`${base}/storage/v1/object/bug-screenshots/${name}`, {
        method: "POST",
        headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": file.type },
        body: file,
      });
      if (!res.ok) throw new Error(String(res.status));
      setPath(name);
      setPreview(URL.createObjectURL(file));
      setState("done");
      setMsg("Capture jointe.");
    } catch {
      e.target.value = "";
      setState("error");
      setMsg("Échec de l’envoi de la capture. Réessaie ou envoie le rapport sans image.");
    }
  }

  return (
    <div className="ac-field ac-shot-input">
      <span>Capture d’écran (facultatif, 5 Mo max)</span>
      <input type="hidden" name="screenshot_path" value={path} />
      <div className="ac-file">
        <input ref={inputRef} id={inputId} className="ac-sr" type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={onChange} />
        <label htmlFor={inputId} className="btn ac-file-btn"><span aria-hidden="true">📎</span> Choisir une image</label>
        <span className="ac-file-name">{fileName || "Aucun fichier choisi"}</span>
        {fileName && <button type="button" className="btn ac-btn-danger" onClick={reset}>Retirer</button>}
      </div>
      {msg && <small className={`ac-shot-msg ${state}`} role="status">{msg}{state === "uploading" ? " Attends la fin avant d’envoyer le rapport." : ""}</small>}
      {preview && state === "done" && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt="Aperçu de la capture jointe" className="ac-shot-preview" />
      )}
    </div>
  );
}
