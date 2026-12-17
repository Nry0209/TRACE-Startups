import fs from 'node:fs';
import path from 'node:path';
import sheetMapping from '../../config/sheetMapping.js';

const IGNORED_WEB_VALUES = new Set([
  'no',
  'none',
  'nil',
  'n/a',
  'na',
  'not yet',
  'product demo',
  '-',
  '--',
  'tbd',
]);

const IMAGE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.svg', '.webp', '.gif', '.avif'];

/**
 * Normalize whitespace and strip stray outer quotes.
 */
export function cleanText(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/\r?\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripOuterQuotes(value) {
  let str = cleanText(value);
  while (
    (str.startsWith('"') && str.endsWith('"')) ||
    (str.startsWith("'") && str.endsWith("'"))
  ) {
    str = str.slice(1, -1).trim();
  }
  return str;
}

/**
 * Parse Domain column and adjacent specification column (when Domain includes "Other").
 */
export function parseDomains(rawDomain, rawAdjacentSpec) {
  let remaining = stripOuterQuotes(rawDomain);
  if (!remaining) {
    return { domains: [], subDomains: [] };
  }

  const placeholders = new Map();

  // Replace comma-protected canonical domains (e.g. "Business, Management & Economics")
  // with tokens before splitting on commas so original tag order is preserved.
  sheetMapping.commaProtectedDomains.forEach((protectedDomain, idx) => {
    const escaped = protectedDomain.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`"?${escaped}"?`, 'gi');
    if (regex.test(remaining)) {
      const token = `__PROTECTED_DOMAIN_${idx}__`;
      placeholders.set(token, protectedDomain);
      remaining = remaining.replace(regex, token);
    }
  });

  const foundDomains = [];
  const parts = remaining
    .split(',')
    .map((part) => stripOuterQuotes(part))
    .filter(Boolean);

  for (const part of parts) {
    const resolved = placeholders.get(part) || part;
    if (!foundDomains.includes(resolved)) {
      foundDomains.push(resolved);
    }
  }

  // Combine adjacent specification column whenever Domain includes "Other"
  const subDomains = [];
  const hasOther = foundDomains.some((d) => d.toLowerCase() === 'other');
  const specCleaned = stripOuterQuotes(rawAdjacentSpec);

  if (hasOther && specCleaned) {
    const normalizedSpec =
      sheetMapping.subDomainNormalizations[specCleaned] ||
      specCleaned.replace(/,([^\s])/g, ', $1');
    subDomains.push(normalizedSpec);
  }

  return {
    domains: foundDomains,
    subDomains,
  };
}

/**
 * Validate and normalize website URLs from messy spreadsheet cells.
 * Ignores placeholders like "UNDER CONSTRUCTION", "No", "N/A", "nil", etc.
 */
export function normalizeWebsiteUrl(rawWeb) {
  const text = cleanText(rawWeb);
  if (!text) return null;

  const lower = text.toLowerCase();
  if (
    IGNORED_WEB_VALUES.has(lower) ||
    lower.includes('under construction') ||
    lower.includes('coming soon') ||
    lower.includes('not yet')
  ) {
    return null;
  }

  // Prefer explicit company URL if labeled like "(company: https://...)"
  const companyMatch = text.match(/company:\s*(https?:\/\/[^\s,;|)]+)/i);
  const explicitUrls = text.match(/https?:\/\/[^\s,;|)]+/gi);

  let candidate = null;
  if (companyMatch?.[1]) {
    candidate = companyMatch[1];
  } else if (explicitUrls?.length) {
    candidate = explicitUrls[0];
  } else {
    // Look for a bare domain like "www.rakshalabs.io" or "ideatech.lk"
    const domainMatch = text.match(
      /(?:^|[\s:(\/])((?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s,;|)]*)?)/i
    );
    if (domainMatch?.[1]) {
      candidate = `https://${domainMatch[1]}`;
    }
  }

  if (!candidate) return null;

  // Trim trailing punctuation artifacts
  candidate = candidate.replace(/[.,;)]+$/, '');

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    const host = parsed.hostname;
    if (!host || !host.includes('.') || !/\.[a-z]{2,}$/i.test(host)) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function toSlug(value) {
  return cleanText(value)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function toCoreBrandSlug(value) {
  const stripped = cleanText(value)
    .replace(/\((?:pvt|private|ltd|limited|inc|llc)\.?[^)]*\)/gi, ' ')
    .replace(/\b(?:pvt|private|ltd|limited|inc|llc)\b/gi, ' ')
    .replace(/\s*[-_]\s*(?:white|black|dark|light|logo|icon)\b/gi, ' ')
    .replace(/\s+\d+$/g, ' ');
  return toSlug(stripped);
}

/**
 * Build a lookup index of files currently inside /public/logos/
 */
export function getLocalLogoIndex(logosDir) {
  const index = new Map();
  if (!logosDir || !fs.existsSync(logosDir)) {
    return index;
  }

  const files = fs.readdirSync(logosDir);
  for (const file of files) {
    const rawExt = path.extname(file);
    const ext = rawExt.toLowerCase();
    if (!IMAGE_EXTENSIONS.includes(ext)) continue;

    const publicUrl = `/logos/${encodeURIComponent(file)}`;
    const rawBase = path.basename(file, rawExt);
    const exactSlug = toSlug(rawBase);
    const coreSlug = toCoreBrandSlug(rawBase);

    index.set(file.toLowerCase(), publicUrl);
    if (exactSlug && !index.has(exactSlug)) {
      index.set(exactSlug, publicUrl);
    }
    if (coreSlug && !index.has(coreSlug)) {
      index.set(coreSlug, publicUrl);
    }
  }
  return index;
}

/**
 * Resolve Logo cell into { url, label }.
 * Supports full URLs, /logos/... paths, image filenames, or auto-matched local files.
 * Returns url: null when Logo is plain text or blank (frontend renders monogram badge).
 */
export function normalizeLogo(rawLogo, companyName, localLogoIndex = new Map()) {
  const label = cleanText(rawLogo);

  if (label) {
    // 1. Remote image URL
    if (/^https?:\/\/\S+/i.test(label)) {
      return { url: label, label };
    }

    // 2. Explicit local /logos/... path
    if (/^\/?logos\/\S+/i.test(label)) {
      const normalized = label.startsWith('/') ? label : `/${label}`;
      return { url: normalized, label };
    }

    // 3. Explicit image filename (e.g., "tickpop.png")
    const ext = path.extname(label).toLowerCase();
    if (IMAGE_EXTENSIONS.includes(ext)) {
      return { url: `/logos/${encodeURIComponent(label)}`, label };
    }

    // 4. Match text label (exact or core brand slug) against files in /public/logos/
    const labelExact = toSlug(label);
    const labelCore = toCoreBrandSlug(label);
    if (labelExact && localLogoIndex.has(labelExact)) {
      return { url: localLogoIndex.get(labelExact), label };
    }
    if (labelCore && localLogoIndex.has(labelCore)) {
      return { url: localLogoIndex.get(labelCore), label };
    }
  }

  // 5. Fallback: check company name (exact or core brand slug) against /public/logos/
  const companyExact = toSlug(companyName);
  const companyCore = toCoreBrandSlug(companyName);
  if (companyExact && localLogoIndex.has(companyExact)) {
    return { url: localLogoIndex.get(companyExact), label: label || companyName };
  }
  if (companyCore && localLogoIndex.has(companyCore)) {
    return { url: localLogoIndex.get(companyCore), label: label || companyName };
  }

  return {
    url: null,
    label: label || null,
  };
}

export function normalizeStatus(rawStatus) {
  const val = cleanText(rawStatus);
  if (!val) return 'Unspecified';
  const lower = val.toLowerCase();
  if (lower === 'active') return 'Active';
  if (lower === 'inactive' || lower === 'nil') return 'Inactive';
  return val;
}

export function normalizeAngelXAlumni(rawAlumni) {
  const val = cleanText(rawAlumni).toLowerCase();
  return val === 'yes' || val === 'true' || val === 'y';
}
