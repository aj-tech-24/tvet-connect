/**
 * Invalidates both Public Directory and Admin Console TanStack Query caches
 * after curator mutations or TMIS bulk imports.
 */
export function invalidateTvetQueries(queryClient: {
  invalidateQueries: (opts: { queryKey: string[] }) => void;
}) {
  const keys = [
    ['pub-assessment-centers-all'],
    ['pub-training-programs-all'],
    ['pub-training-programs-v4'],
    ['pub-practitioners-all'],
    ['pub-directory-stats'],
    ['pub-beneficiaries'],
    ['pub-cbtvet-centers'],
    ['admin-centers'],
    ['admin-cbtvet-centers'],
    ['admin-programs'],
    ['admin-practitioners'],
    ['admin-institution-suggestions'],
    ['admin-stats'],
    ['admin-expiry-alerts'],
    ['admin-audit-logs'],
  ];
  for (const queryKey of keys) {
    queryClient.invalidateQueries({ queryKey });
  }
}
