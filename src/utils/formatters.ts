import { getLanguageMeta } from '../i18n/languages';

export function formatLocalizedDate(
  date: Date = new Date(),
  langCode = 'fr'
): string {
  const meta = getLanguageMeta(langCode);
  return new Intl.DateTimeFormat(meta.intlLocale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatLocalizedTime(isoString: string, langCode = 'fr'): string {
  try {
    const meta = getLanguageMeta(langCode);
    return new Intl.DateTimeFormat(meta.intlLocale, {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(new Date(isoString));
  } catch {
    return isoString;
  }
}

export function formatFrenchDate(date: Date = new Date()): string {
  return formatLocalizedDate(date, 'fr');
}

export function formatTimeIsoToFrench(isoString: string): string {
  return formatLocalizedTime(isoString, 'fr');
}

export function validateEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 o';
  const units = ['o', 'Ko', 'Mo', 'Go'];
  const idx = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1
  );
  const val = bytes / 1024 ** idx;
  return `${val >= 10 || idx === 0 ? Math.round(val) : val.toFixed(1)} ${units[idx]}`;
}
