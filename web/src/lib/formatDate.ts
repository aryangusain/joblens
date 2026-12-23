// undefined means the user's own locale. Created once, since it is slow to build.
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

export function formatDate(isoDate: string): string {
  return dateFormat.format(new Date(isoDate));
}
