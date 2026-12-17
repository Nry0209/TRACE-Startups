const DEFAULT_TRACE_CONTACT_URL = 'https://www.trace.lk/contact';

/**
 * Build the official TRACE Contact Page URL with `?startup=<Company Name>`
 * for inquiry routing without exposing any founder personal contact info.
 */
export function buildTraceContactUrl(companyName) {
  const base = (import.meta.env.VITE_TRACE_CONTACT_URL || DEFAULT_TRACE_CONTACT_URL).trim();
  try {
    const url = new URL(base);
    if (companyName) {
      url.searchParams.set('startup', companyName);
    }
    return url.toString();
  } catch {
    const separator = base.includes('?') ? '&' : '?';
    return companyName
      ? `${base}${separator}startup=${encodeURIComponent(companyName)}`
      : base;
  }
}

/**
 * Extract 1–2 crisp uppercase initials from a brand or company name.
 */
export function getInitials(name) {
  if (!name) return 'TR';
  const cleaned = name
    .replace(/\((pvt|private|ltd|inc)\.?.*?\)/gi, '')
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim();

  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 0) return name.slice(0, 2).toUpperCase();
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return (words[0][0] + words[1][0]).toUpperCase();
}

const MONOGRAM_THEMES = [
  { bg: '#ECFDF5', text: '#065F46', border: '#A7F3D0' },
  { bg: '#EFF6FF', text: '#1E40AF', border: '#BFDBFE' },
  { bg: '#F0FDFA', text: '#115E59', border: '#99F6E4' },
  { bg: '#F5F3FF', text: '#5B21B6', border: '#DDD6FE' },
  { bg: '#FFFBEB', text: '#92400E', border: '#FDE68A' },
  { bg: '#F0F9FF', text: '#075985', border: '#BAE6FD' },
  { bg: '#FDF2F8', text: '#9D174D', border: '#FBCFE8' },
  { bg: '#F8FAFC', text: '#1E293B', border: '#CBD5E1' },
];

export function getMonogramTheme(seedText = '') {
  let hash = 0;
  for (let i = 0; i < seedText.length; i++) {
    hash = (hash * 31 + seedText.charCodeAt(i)) >>> 0;
  }
  return MONOGRAM_THEMES[hash % MONOGRAM_THEMES.length];
}
