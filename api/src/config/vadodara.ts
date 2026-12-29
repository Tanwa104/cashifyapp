export interface VadodaraZone {
  pincode: string;
  areas: string[];
}

export const VADODARA_PINCODES: VadodaraZone[] = [
  { pincode: '390001', areas: ['Sayajigunj', 'Raopura', 'Mandvi', 'Dandia Bazar'] },
  { pincode: '390002', areas: ['Fatehgunj', 'Nizampura', 'Pratapgunj'] },
  { pincode: '390004', areas: ['Manjalpur', 'Makarpura'] },
  { pincode: '390005', areas: ['Karelibaug', 'Harni'] },
  { pincode: '390007', areas: ['Alkapuri', 'Race Course', 'Ellora Park', 'Subhanpura'] },
  { pincode: '390011', areas: ['Manjalpur', 'Tarsali'] },
  { pincode: '390012', areas: ['Atladara', 'Kalali'] },
  { pincode: '390015', areas: ['Vasna-Bhayli', 'Gotri', 'Sevasi'] },
  { pincode: '390016', areas: ['Gorwa', 'Refinery Road'] },
  { pincode: '390018', areas: ['Waghodia Road', 'Ajwa Road'] },
  { pincode: '390019', areas: ['Ajwa Road', 'Kishanwadi'] },
  { pincode: '390020', areas: ['Akota', 'Productivity Road', 'OP Road'] },
  { pincode: '390021', areas: ['Gotri', 'Diwalipura', 'Tandalja'] },
  { pincode: '390022', areas: ['Sama', 'Sama-Savli Road', 'Chhani'] },
  { pincode: '390023', areas: ['Subhanpura', 'New Alkapuri'] },
  { pincode: '390024', areas: ['Chhani', 'Sama'] },
  { pincode: '390025', areas: ['Waghodia', 'Bapod'] },
];

const PINCODE_SET = new Set(VADODARA_PINCODES.map((z) => z.pincode));

export function isVadodaraPincode(pincode: string): boolean {
  return PINCODE_SET.has(pincode.trim());
}

export function getVadodaraAreas(pincode: string): string[] {
  return VADODARA_PINCODES.find((z) => z.pincode === pincode.trim())?.areas ?? [];
}

/**
 * Deterministic instant quote estimator (INR) for buyback leads.
 */
export function estimateBuybackPriceInr(input: {
  brand: string;
  storageGb: number;
  conditionGrade: string;
  issues: string[];
}): number {
  const brandBase: Record<string, number> = {
    Apple: 32000,
    Samsung: 24000,
    OnePlus: 19000,
    Google: 21000,
    Xiaomi: 12000,
    Vivo: 11000,
    Oppo: 11000,
    Realme: 10000,
  };

  const base = brandBase[input.brand] ?? 10000;
  const storageBonus = input.storageGb >= 512 ? 7000 : input.storageGb >= 256 ? 3500 : 0;

  const gradeMultiplier: Record<string, number> = {
    like_new: 1.15,
    good: 1.0,
    fair: 0.78,
    damaged: 0.52,
  };

  const multiplier = gradeMultiplier[input.conditionGrade] ?? 0.8;
  const issuePenalty = Math.min(input.issues.length * 1800, base * 0.45);
  const raw = Math.round((base + storageBonus) * multiplier - issuePenalty);
  return Math.max(raw, 2000);
}
