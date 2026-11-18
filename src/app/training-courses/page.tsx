import { redirect } from 'next/navigation';

export default function LegacyTrainingCoursesRedirect({
  searchParams,
}: {
  searchParams?: Record<string, string | string[] | undefined>;
}) {
  const params = new URLSearchParams();
  if (searchParams) {
    for (const [key, val] of Object.entries(searchParams)) {
      if (typeof val === 'string') {
        params.set(key, val);
      } else if (Array.isArray(val)) {
        val.forEach((v) => params.append(key, v));
      }
    }
  }
  const qs = params.toString();
  redirect(qs ? `/training-centers?${qs}` : '/training-centers');
}
