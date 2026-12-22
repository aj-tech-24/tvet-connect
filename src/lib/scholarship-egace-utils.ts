export const SCHOLARSHIP_EGACE_PROGRAMS = [
  'TWSP-RO',
  'TWSP-CO',
  'PESFA',
  'STEP',
  'RCEF-RTES',
  'CFSP',
  'TTSP-RO',
  'TTSP-CO',
  'CDWS',
  'LEAP',
] as const;

export type ScholarshipProgramName = (typeof SCHOLARSHIP_EGACE_PROGRAMS)[number];

export interface ScholarshipEgaceRow {
  program: string;
  slots: number; // Col D (Approved Slots / NQMs)
  enrolled: number; // Col O
  ongoing: number; // Col P
  dropped: number; // Col Q
  graduates: number; // Col R
  assessed: number; // Col S
  certified: number; // Col T
  employed: number; // Col U
  utilizationRate: number | null; // Col V (Enrolled / Slots)
  completionRate: number | null; // Col W (Graduates / Enrolled)
  assessmentRate: number | null; // Col X (Assessed / Graduates)
  certificationRate: number | null; // Col Y (Certified / Assessed)
  employmentRate: number | null; // Col Z (Employed / Graduates)
}

export interface ScholarshipEgaceDataset {
  overall: ScholarshipEgaceRow; // Row B25 (Davao del Sur)
  programs: ScholarshipEgaceRow[]; // Rows B6:B15 (10 programs in exact order)
  lastSyncedAt: string;
  sheetTab: string;
}

export interface EgaceRateTone {
  badgeClass: string;
  barClass: string;
  textClass: string;
  label: string;
}

export function formatEgaceCount(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return Math.round(value || 0).toLocaleString('en-US');
}

export function formatEgaceRate(rate: number | null): string {
  if (rate === null || !Number.isFinite(rate)) return 'N/A';
  return `${rate.toFixed(1)}%`;
}

export function clampEgacePercent(rate: number | null): number {
  if (rate === null || !Number.isFinite(rate)) return 0;
  return Math.min(100, Math.max(0, rate));
}

export function getEgaceRateTone(rate: number | null): EgaceRateTone {
  if (rate === null || !Number.isFinite(rate)) {
    return {
      badgeClass: 'bg-[#E4EBF3] text-slate-600 border-slate-300/80',
      barClass: 'bg-slate-300',
      textClass: 'text-slate-500',
      label: 'N/A',
    };
  }

  if (rate <= 0) {
    return {
      badgeClass: 'bg-rose-50 text-rose-800 border-rose-300/80',
      barClass: 'bg-rose-600',
      textClass: 'text-rose-700',
      label: 'None',
    };
  }

  if (rate < 50) {
    return {
      badgeClass: 'bg-amber-50 text-amber-800 border-amber-300/80',
      barClass: 'bg-amber-500',
      textClass: 'text-amber-700',
      label: 'Low',
    };
  }

  if (rate < 80) {
    return {
      badgeClass: 'bg-blue-50 text-[#1E3A8A] border-blue-200',
      barClass: 'bg-[#1D4ED8]',
      textClass: 'text-[#1E3A8A]',
      label: 'On Track',
    };
  }

  return {
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    barClass: 'bg-emerald-600',
    textClass: 'text-emerald-700',
    label: 'Strong',
  };
}
