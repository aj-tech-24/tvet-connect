import { redirect } from 'next/navigation';

export default function SearchPage({
  searchParams,
}: {
  searchParams?: Record<string, string | string[] | undefined>;
}) {
  const rawType = String(
    searchParams?.type ?? searchParams?.tab ?? searchParams?.category ?? ''
  )
    .toLowerCase()
    .trim();

  let dest = '/assessment-centers';
  if (rawType === 'training' || rawType === 'training-centers' || rawType === 'courses') {
    dest = '/training-centers';
  } else if (rawType === 'cbtvet' || rawType === 'cbtvet-centers') {
    dest = '/cbtvet-centers';
  } else if (
    rawType === 'assessor' ||
    rawType === 'assessors' ||
    rawType === 'assessors-trainers'
  ) {
    dest = '/assessors-trainers';
  }

  const forwarded = new URLSearchParams();
  for (const [key, val] of Object.entries(searchParams || {})) {
    if (key === 'type' || key === 'tab' || key === 'category') continue;
    if (typeof val === 'string') forwarded.set(key, val);
    else if (Array.isArray(val)) val.forEach((v) => forwarded.append(key, v));
  }
  const qs = forwarded.toString();
  redirect(qs ? `${dest}?${qs}` : dest);
}
