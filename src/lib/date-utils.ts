/**
 * Formats ISO strings or timestamps (e.g. 2027-03-03T16:00:00.000Z or 2027-03-03)
 * into human-readable format: "Mar 3, 2027"
 */
export function formatReadableDate(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return 'N/A';
  try {
    // If it's a date-only string like YYYY-MM-DD, parse parts directly to avoid timezone shift
    if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}/.test(dateInput)) {
      const parts = dateInput.substring(0, 10).split('-');
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      const d = new Date(year, month, day);
      return d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    }

    const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
    if (isNaN(d.getTime())) return String(dateInput);
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return String(dateInput);
  }
}
