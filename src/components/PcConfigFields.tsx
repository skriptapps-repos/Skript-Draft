import type { ReactNode } from "react";
import Select from "@/components/Select";
import { CPU_BRANDS, GPU_BRANDS, PC_TYPES, STORAGE_TECHS, STORAGE_TYPES, type PcConfig } from "@/lib/pc";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="ac-field">
      <span>{label}</span>
      {children}
    </div>
  );
}

// Champs de configuration PC : type, CPU, RAM, GPU, stockage (noms de champs : pc_*)
export default function PcConfigFields({ value }: { value?: PcConfig | null }) {
  const v = value ?? {};
  return (
    <fieldset className="ac-pc">
      <legend>Configuration PC</legend>
      <div className="ac-row-split">
        <Field label="Type"><Select name="pc_type" options={PC_TYPES} defaultValue={v.type ?? ""} placeholder="Fixe ou portable" /></Field>
        <Field label="Processeur : marque"><Select name="pc_cpu_brand" options={CPU_BRANDS} defaultValue={v.cpu_brand ?? ""} placeholder="Marque" /></Field>
        <Field label="Processeur : modèle"><input className="ac-input" name="pc_cpu_model" defaultValue={v.cpu_model ?? ""} maxLength={60} placeholder="Core i7-13700K" /></Field>
        <Field label="RAM : quantité"><input className="ac-input" name="pc_ram_size" defaultValue={v.ram_size ?? ""} maxLength={60} placeholder="16 Go" /></Field>
        <Field label="RAM : vitesse"><input className="ac-input" name="pc_ram_speed" defaultValue={v.ram_speed ?? ""} maxLength={60} placeholder="3200 MHz" /></Field>
        <Field label="Carte graphique : marque"><Select name="pc_gpu_brand" options={GPU_BRANDS} defaultValue={v.gpu_brand ?? ""} placeholder="Marque" /></Field>
        <Field label="Carte graphique : modèle"><input className="ac-input" name="pc_gpu_model" defaultValue={v.gpu_model ?? ""} maxLength={60} placeholder="RTX 4070" /></Field>
        <Field label="Stockage : type"><Select name="pc_storage_type" options={STORAGE_TYPES} defaultValue={v.storage_type ?? ""} placeholder="SSD / HDD" /></Field>
        <Field label="Stockage : quantité"><input className="ac-input" name="pc_storage_size" defaultValue={v.storage_size ?? ""} maxLength={60} placeholder="1 To" /></Field>
        <Field label="Stockage : technologie"><Select name="pc_storage_tech" options={STORAGE_TECHS} defaultValue={v.storage_tech ?? ""} placeholder="NVMe, SATA…" /></Field>
      </div>
    </fieldset>
  );
}
