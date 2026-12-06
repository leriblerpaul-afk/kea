/** Formate une taille en octets : « 245 Ko », « 12,4 Mo », « 1 Go ». */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 Ko';
  const units = ['octets', 'Ko', 'Mo', 'Go'];
  let value = bytes;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i++;
  }
  if (i === 0) return `${Math.round(value)} octets`;
  const digits = value < 100 && i >= 2 ? 1 : 0;
  return `${value.toFixed(digits).replace('.', ',')} ${units[i]}`;
}

/** Quota du stockage gratuit Supabase. */
export const STORAGE_QUOTA_BYTES = 1024 * 1024 * 1024;
