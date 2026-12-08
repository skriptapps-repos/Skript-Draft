import PcConfigFields from "@/components/PcConfigFields";
import ScreenshotInput from "@/components/ScreenshotInput";
import Select from "@/components/Select";
import { submitBugReportAction } from "@/app/actions";
import type { PcConfig } from "@/lib/pc";

export default function BugForm({
  channel,
  versions,
  windowsVersion = "",
  pc,
  anonymous = false,
}: {
  channel: "stable" | "beta";
  versions: string[];
  windowsVersion?: string;
  pc?: PcConfig | null;
  anonymous?: boolean;
}) {
  if (versions.length === 0) {
    return <p className="muted">Aucune version {channel === "beta" ? "bêta" : "publique"} disponible pour l’instant : le signalement est impossible.</p>;
  }
  return (
    <form action={submitBugReportAction} className="ac-form">
      <input type="hidden" name="channel" value={channel} />
      {/* champ piège anti-spam : doit rester vide */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="ac-hp" />
      <div className="ac-row-split">
        <label className="ac-field">
          <span>Titre</span>
          <input className="ac-input" name="title" minLength={4} maxLength={140} required />
        </label>
        <div className="ac-field">
          <span>Sévérité</span>
          <Select name="severity" defaultValue="normal" options={[{ value: "low", label: "Faible" }, { value: "normal", label: "Normale" }, { value: "critical", label: "Critique" }]} />
        </div>
        <div className="ac-field">
          <span>Version de l’application</span>
          <Select name="app_version" options={versions.map((v) => ({ value: v, label: `v${v}` }))} placeholder="Choisir une version…" />
        </div>
        <label className="ac-field">
          <span>Version de Windows</span>
          <input className="ac-input" name="windows_version" maxLength={120} defaultValue={windowsVersion} placeholder="Windows 11 24H2" />
        </label>
      </div>
      <PcConfigFields value={pc} />
      {anonymous && (
        <label className="ac-field">
          <span>Contact (facultatif : e-mail pour te répondre)</span>
          <input className="ac-input" name="contact" type="email" maxLength={200} />
        </label>
      )}
      <label className="ac-field">
        <span>Description (étapes pour reproduire, résultat attendu, résultat obtenu)</span>
        <textarea className="ac-input" name="description" minLength={15} maxLength={4000} required />
      </label>
      <ScreenshotInput />
      <div><button type="submit" className="btn btn-primary">Envoyer le rapport</button></div>
    </form>
  );
}
