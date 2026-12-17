import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sheetMapping from '../../config/sheetMapping.js';
import { parseCSV } from '../utils/csvParser.js';
import {
  cleanText,
  getLocalLogoIndex,
  normalizeAngelXAlumni,
  normalizeLogo,
  normalizeStatus,
  normalizeWebsiteUrl,
  parseDomains,
} from '../utils/normalizers.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..', '..', '..');

const cache = {
  data: null,
  fetchedAt: 0,
  fileMtimeMs: null,
  logosMtimeMs: null,
  source: null,
};

function resolveColumnIndex(headers, candidateHeaders, excludedSet) {
  for (const candidate of candidateHeaders) {
    const idx = headers.findIndex(
      (h) => h.toLowerCase() === candidate.toLowerCase() && !excludedSet.has(h.toLowerCase())
    );
    if (idx !== -1) return idx;
  }
  return -1;
}

function createSlugId(name, rowNumber) {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  return `${base || 'startup'}-${rowNumber}`;
}

function parseExtraField(rawValue, type) {
  const cleaned = cleanText(rawValue);
  if (!cleaned) return null;

  switch (type) {
    case 'tags':
      return cleaned
        .split(',')
        .map((t) => cleanText(t))
        .filter(Boolean);
    case 'boolean':
      return ['yes', 'true', '1', 'y'].includes(cleaned.toLowerCase());
    case 'url':
      return normalizeWebsiteUrl(cleaned);
    case 'string':
    default:
      return cleaned;
  }
}

/**
 * Transform raw CSV text into sanitized, normalized public startup objects.
 * Strictly drops all PII and financial columns.
 */
export function parseAndSanitizeStartups(csvText, logosDir = path.join(PROJECT_ROOT, 'public', 'logos')) {
  const rows = parseCSV(csvText);
  if (rows.length <= sheetMapping.dataStartRowIndex) {
    return [];
  }

  const headerRow = rows[sheetMapping.headerRowIndex].map((h) => cleanText(h));
  const excludedSet = new Set(sheetMapping.excludedColumns.map((c) => c.toLowerCase()));
  const localLogoIndex = getLocalLogoIndex(logosDir);

  // Locate public column indices via centralized config
  const colIndex = {};
  for (const [fieldKey, cfg] of Object.entries(sheetMapping.publicFields)) {
    colIndex[fieldKey] = resolveColumnIndex(headerRow, cfg.headers, excludedSet);
  }

  const adjacentDomainSpecIdx =
    colIndex.domains !== -1 && sheetMapping.publicFields.domains.adjacentSpecOffset
      ? colIndex.domains + sheetMapping.publicFields.domains.adjacentSpecOffset
      : -1;

  // Locate any extra future public columns configured in sheetMapping.extraPublicFields
  const extraCols = (sheetMapping.extraPublicFields || [])
    .map((cfg) => ({
      ...cfg,
      index: resolveColumnIndex(headerRow, [cfg.header], excludedSet),
    }))
    .filter((cfg) => cfg.index !== -1);

  const startups = [];

  for (let i = sheetMapping.dataStartRowIndex; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.every((cell) => !cleanText(cell))) continue;

    const companyName = colIndex.companyName !== -1 ? cleanText(row[colIndex.companyName]) : '';
    if (!companyName) continue;

    const rawLogo = colIndex.logo !== -1 ? row[colIndex.logo] : '';
    const rawDomain = colIndex.domains !== -1 ? row[colIndex.domains] : '';
    const rawAdjacentSpec =
      adjacentDomainSpecIdx !== -1 &&
      !excludedSet.has((headerRow[adjacentDomainSpecIdx] || '').toLowerCase())
        ? row[adjacentDomainSpecIdx]
        : '';
    const rawStage = colIndex.businessStage !== -1 ? row[colIndex.businessStage] : '';
    const rawStatus = colIndex.status !== -1 ? row[colIndex.status] : '';
    const rawWeb = colIndex.website !== -1 ? row[colIndex.website] : '';
    const rawAlumni = colIndex.angelXAlumni !== -1 ? row[colIndex.angelXAlumni] : '';

    const { domains, subDomains } = parseDomains(rawDomain, rawAdjacentSpec);
    const logo = normalizeLogo(rawLogo, companyName, localLogoIndex);
    const website = normalizeWebsiteUrl(rawWeb);
    const businessStage = cleanText(rawStage) || null;
    const status = normalizeStatus(rawStatus);
    const angelXAlumni = normalizeAngelXAlumni(rawAlumni);

    const startup = {
      id: createSlugId(companyName, i + 1),
      companyName,
      logo,
      domains,
      subDomains,
      businessStage,
      status,
      website,
      angelXAlumni,
    };

    if (extraCols.length > 0) {
      const extra = {};
      for (const col of extraCols) {
        const val = parseExtraField(row[col.index], col.type);
        if (val !== null && (!Array.isArray(val) || val.length > 0)) {
          extra[col.key] = { label: col.label || col.header, value: val, type: col.type || 'string' };
        }
      }
      if (Object.keys(extra).length > 0) {
        startup.extra = extra;
      }
    }

    startups.push(startup);
  }

  return startups;
}

function orderByCanonical(values, canonicalOrder) {
  const rank = new Map(canonicalOrder.map((item, index) => [item, index]));
  return [...values].sort((a, b) => {
    const rankA = rank.has(a) ? rank.get(a) : Number.MAX_SAFE_INTEGER;
    const rankB = rank.has(b) ? rank.get(b) : Number.MAX_SAFE_INTEGER;
    if (rankA !== rankB) return rankA - rankB;
    return a.localeCompare(b);
  });
}

async function loadRawCSV() {
  const googleSheetUrl = cleanText(process.env.GOOGLE_SHEET_CSV_URL);
  const cacheTtlMs = Number(process.env.CACHE_TTL_MS) || 300_000;
  const logosDir = path.join(PROJECT_ROOT, 'public', 'logos');

  if (googleSheetUrl) {
    const isCacheFresh =
      cache.data && cache.source === 'google-sheet' && Date.now() - cache.fetchedAt < cacheTtlMs;
    if (isCacheFresh) {
      return { startups: cache.data, source: cache.source, lastUpdated: new Date(cache.fetchedAt).toISOString() };
    }

    try {
      const response = await fetch(googleSheetUrl);
      if (!response.ok) {
        throw new Error(`Google Sheet fetch failed with status ${response.status}`);
      }
      const csvText = await response.text();
      const startups = parseAndSanitizeStartups(csvText, logosDir);
      cache.data = startups;
      cache.fetchedAt = Date.now();
      cache.source = 'google-sheet';
      return { startups, source: 'google-sheet', lastUpdated: new Date(cache.fetchedAt).toISOString() };
    } catch (error) {
      console.warn('[startupService] Google Sheet fetch failed, falling back to local CSV:', error.message);
      if (cache.data && cache.source === 'google-sheet') {
        return { startups: cache.data, source: cache.source, lastUpdated: new Date(cache.fetchedAt).toISOString() };
      }
    }
  }

  const configuredPath = process.env.CSV_PATH || './Startups.csv';
  const csvPath = path.isAbsolute(configuredPath)
    ? configuredPath
    : path.resolve(PROJECT_ROOT, configuredPath);

  const [stat, logosStat] = await Promise.all([
    fs.stat(csvPath),
    fs.stat(logosDir).catch(() => null),
  ]);
  const logosMtimeMs = logosStat ? logosStat.mtimeMs : null;

  if (
    cache.data &&
    cache.source === 'local-csv' &&
    cache.fileMtimeMs === stat.mtimeMs &&
    cache.logosMtimeMs === logosMtimeMs
  ) {
    return { startups: cache.data, source: 'local-csv', lastUpdated: new Date(stat.mtimeMs).toISOString() };
  }

  const csvText = await fs.readFile(csvPath, 'utf8');
  const startups = parseAndSanitizeStartups(csvText, logosDir);
  cache.data = startups;
  cache.fileMtimeMs = stat.mtimeMs;
  cache.logosMtimeMs = logosMtimeMs;
  cache.fetchedAt = Date.now();
  cache.source = 'local-csv';

  return { startups, source: 'local-csv', lastUpdated: new Date(stat.mtimeMs).toISOString() };
}

/**
 * Filter startups and compute directory metadata for frontend filters.
 */
export async function getStartups(filters = {}) {
  const { startups: allStartups, source, lastUpdated } = await loadRawCSV();

  const statusFilter = cleanText(filters.status) || sheetMapping.publicFields.status.defaultFilter || 'Active';
  const domainFilter = cleanText(filters.domain);
  const stageFilter = cleanText(filters.businessStage || filters.stage);
  const searchFilter = cleanText(filters.search || filters.q).toLowerCase();
  const alumniOnly = ['true', 'yes', '1'].includes(cleanText(filters.angelXAlumni).toLowerCase());

  // Compute facet options from the status-scoped pool (or all startups if status=all)
  const statusScoped =
    statusFilter.toLowerCase() === 'all'
      ? allStartups
      : allStartups.filter((s) => s.status.toLowerCase() === statusFilter.toLowerCase());

  const domainSet = new Set();
  const subDomainSet = new Set();
  const stageSet = new Set();

  for (const s of statusScoped) {
    s.domains.forEach((d) => domainSet.add(d));
    s.subDomains.forEach((sd) => subDomainSet.add(sd));
    if (s.businessStage) stageSet.add(s.businessStage);
  }

  const filtered = statusScoped.filter((startup) => {
    if (domainFilter && domainFilter.toLowerCase() !== 'all') {
      const target = domainFilter.toLowerCase();
      const matchesDomain = startup.domains.some((d) => d.toLowerCase() === target);
      const matchesSubDomain = startup.subDomains.some((sd) => sd.toLowerCase() === target);
      if (!matchesDomain && !matchesSubDomain) return false;
    }

    if (stageFilter && stageFilter.toLowerCase() !== 'all') {
      if ((startup.businessStage || '').toLowerCase() !== stageFilter.toLowerCase()) {
        return false;
      }
    }

    if (alumniOnly && !startup.angelXAlumni) {
      return false;
    }

    if (searchFilter) {
      const nameMatch = startup.companyName.toLowerCase().includes(searchFilter);
      const logoLabelMatch = (startup.logo?.label || '').toLowerCase().includes(searchFilter);
      if (!nameMatch && !logoLabelMatch) return false;
    }

    return true;
  });

  const activeCount = allStartups.filter((s) => s.status === 'Active').length;
  const alumniCount = statusScoped.filter((s) => s.angelXAlumni).length;

  return {
    startups: filtered,
    meta: {
      totalAll: allStartups.length,
      totalActive: activeCount,
      statusScopeCount: statusScoped.length,
      filteredCount: filtered.length,
      alumniCount,
      appliedStatus: statusFilter,
      availableDomains: orderByCanonical(domainSet, sheetMapping.canonicalDomains),
      availableSubDomains: [...subDomainSet].sort((a, b) => a.localeCompare(b)),
      availableStages: orderByCanonical(stageSet, sheetMapping.canonicalBusinessStages),
      source,
      lastUpdated,
    },
  };
}
