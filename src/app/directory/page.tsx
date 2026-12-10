import { redirect } from 'next/navigation';

export default function LegacyDirectoryRedirect({
  searchParams,
}: {
  searchParams?: Record<string, string | string[] | undefined>;
}) {
  const rawType = String(
    searchParams?.type ?? searchParams?.tab ?? searchParams?.category ?? ''
  )
    .toLowerCase()
    .trim();
  const hasKeywordQuery = Boolean(searchParams?.q || searchParams?.search);

  const params = new URLSearchParams();
  if (searchParams) {
    for (const [key, val] of Object.entries(searchParams)) {
      if (!hasKeywordQuery && (key === 'type' || key === 'tab' || key === 'category')) {
        continue;
      }
      if (typeof val === 'string') {
        params.set(key, val);
      } else if (Array.isArray(val)) {
        val.forEach((v) => params.append(key, v));
      }
    }
  }

  let base = '/assessment-centers';
  if (!hasKeywordQuery) {
    if (rawType === 'assessment' || rawType === 'assessment-centers') {
      base = '/assessment-centers';
    } else if (
      rawType === 'training' ||
      rawType === 'training-centers' ||
      rawType === 'courses'
    ) {
      base = '/training-centers';
    } else if (
      rawType === 'assessor' ||
      rawType === 'assessors' ||
      rawType === 'assessors-trainers'
    ) {
      base = '/assessors-trainers';
    }
  }

  const qs = params.toString();
  redirect(qs ? `${base}?${qs}` : base);
}
