import EvidenceInput from "@/components/EvidenceInput";
import Select from "@/components/Select";
import { banUserAction } from "@/app/actions";
import { BAN_REASONS, BAN_UNITS } from "@/lib/format";

// Formulaire de bannissement : motif, description, preuves (captures) et durée
export default function BanForm({ userId, moderator = false, returnTo }: { userId: string; moderator?: boolean; returnTo: string }) {
  return (
    <form action={banUserAction} className="ac-form" style={{ marginTop: ".6rem" }}>
      <input type="hidden" name="user_id" value={userId} />
      <input type="hidden" name="return_to" value={returnTo} />
      <div className="ac-field">
        <span>Motif</span>
        <Select name="reason" options={BAN_REASONS} placeholder="Choisir un motif…" />
      </div>
      <label className="ac-field">
        <span>Description (obligatoire pour « Autre »)</span>
        <textarea className="ac-input" name="description" maxLength={1500} style={{ minHeight: 80 }} />
      </label>
      <EvidenceInput />
      <div className="ac-row-split">
        <label className="ac-field"><span>Durée</span><input className="ac-input" type="number" name="amount" min={1} max={1000} defaultValue={moderator ? 7 : 7} /></label>
        <div className="ac-field"><span>Unité</span><Select name="unit" defaultValue="days" options={BAN_UNITS} /></div>
      </div>
      {moderator ? (
        <p className="muted small">En tant que modérateur, tu peux bannir pour 30 jours maximum (ni modérateur, ni administrateur).</p>
      ) : (
        <label className="ac-check"><input type="checkbox" name="permanent" /> Bannissement définitif (ignore la durée)</label>
      )}
      <div><button type="submit" className="btn ac-btn-danger">Bannir ce compte</button></div>
    </form>
  );
}
