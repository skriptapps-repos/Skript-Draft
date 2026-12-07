import Select from "@/components/Select";
import { submitReportAction } from "@/app/actions2";
import { REPORT_REASONS, REPORT_TARGET_LABEL } from "@/lib/format";
import type { ReportTarget } from "@/lib/supabase";

// Formulaire de signalement repliable. Pour un profil : choix entre profil / pseudo / bio.
export default function ReportForm({
  targetType,
  targetId,
  returnTo,
  profileChoice = false,
  label = "Signaler",
}: {
  targetType: ReportTarget;
  targetId: string;
  returnTo: string;
  profileChoice?: boolean;
  label?: string;
}) {
  return (
    <details className="ac-edit ac-report">
      <summary>{label}</summary>
      <form action={submitReportAction} className="ac-form" style={{ marginTop: ".5rem" }}>
        <input type="hidden" name="target_id" value={targetId} />
        <input type="hidden" name="return_to" value={returnTo} />
        {profileChoice ? (
          <div className="ac-field">
            <span>Que signaler ?</span>
            <Select
              name="target_type"
              defaultValue="profile"
              options={[
                { value: "profile", label: REPORT_TARGET_LABEL.profile },
                { value: "username", label: REPORT_TARGET_LABEL.username },
                { value: "bio", label: REPORT_TARGET_LABEL.bio },
              ]}
            />
          </div>
        ) : (
          <input type="hidden" name="target_type" value={targetType} />
        )}
        <div className="ac-field">
          <span>Motif</span>
          <Select name="reason" options={REPORT_REASONS} placeholder="Choisir un motif…" />
        </div>
        <label className="ac-field">
          <span>Description (facultative, obligatoire pour « Autre »)</span>
          <textarea className="ac-input" name="details" maxLength={1000} style={{ minHeight: 70 }} />
        </label>
        <div><button type="submit" className="btn ac-btn-danger">Envoyer le signalement</button></div>
      </form>
    </details>
  );
}
