// Configuration PC structurée (profil et rapports de bug)
export interface PcConfig {
  type?: string;
  cpu_brand?: string;
  cpu_model?: string;
  ram_size?: string;
  ram_speed?: string;
  gpu_brand?: string;
  gpu_model?: string;
  storage_type?: string;
  storage_size?: string;
  storage_tech?: string;
}

const opt = (list: string[]) => list.map((v) => ({ value: v, label: v }));

export const PC_TYPES = [
  { value: "desktop", label: "PC fixe" },
  { value: "laptop", label: "PC portable" },
];
export const CPU_BRANDS = opt(["Intel", "AMD", "Apple", "Qualcomm", "Autre"]);
export const GPU_BRANDS = opt(["NVIDIA", "AMD", "Intel", "Apple", "Autre"]);
export const STORAGE_TYPES = opt(["SSD", "HDD", "SSHD (hybride)"]);
export const STORAGE_TECHS = opt(["NVMe (M.2)", "SATA", "UFS", "PCIe", "USB / externe", "Autre"]);

const KEYS = ["type", "cpu_brand", "cpu_model", "ram_size", "ram_speed", "gpu_brand", "gpu_model", "storage_type", "storage_size", "storage_tech"] as const;

/** Lit les champs pc_type, pc_cpu_brand, pc_cpu_model… d'un formulaire */
export function readPcConfig(fd: FormData): PcConfig {
  const out: PcConfig = {};
  for (const k of KEYS) {
    const v = String(fd.get(`pc_${k}`) ?? "").trim().slice(0, 60);
    if (v) out[k] = v;
  }
  return out;
}

/** Lignes lisibles : [{ label: "Processeur", value: "Intel Core i7-13700K" }, …] */
export function describePc(c: PcConfig | null | undefined): { label: string; value: string }[] {
  if (!c) return [];
  const rows: { label: string; value: string }[] = [];
  const join = (...p: (string | undefined)[]) => p.filter(Boolean).join(" ");
  if (c.type) rows.push({ label: "Type", value: PC_TYPES.find((t) => t.value === c.type)?.label ?? c.type });
  if (c.cpu_brand || c.cpu_model) rows.push({ label: "Processeur", value: join(c.cpu_brand, c.cpu_model) });
  if (c.ram_size || c.ram_speed) rows.push({ label: "Mémoire (RAM)", value: [c.ram_size, c.ram_speed].filter(Boolean).join(" · ") });
  if (c.gpu_brand || c.gpu_model) rows.push({ label: "Carte graphique", value: join(c.gpu_brand, c.gpu_model) });
  if (c.storage_type || c.storage_size || c.storage_tech) {
    rows.push({ label: "Stockage", value: [join(c.storage_type, c.storage_size), c.storage_tech].filter(Boolean).join(" · ") });
  }
  return rows;
}

export function pcOneLine(c: PcConfig | null | undefined): string {
  const rows = describePc(c);
  return rows.length ? rows.map((r) => `${r.label} : ${r.value}`).join(" | ") : "non renseignée";
}
