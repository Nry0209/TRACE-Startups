import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAndSanitizeStartups, getStartups } from '../src/services/startupService.js';
import { normalizeWebsiteUrl, parseDomains } from '../src/utils/normalizers.js';
import { createApp } from '../src/server.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..', '..');

test('parseDomains preserves "Business, Management & Economics" and combines "Other" sub-domain', () => {
  const multi = parseDomains(
    '"Information Technology & Computer Science, ""Business, Management & Economics"""',
    ''
  );
  assert.deepEqual(multi.domains, [
    'Information Technology & Computer Science',
    'Business, Management & Economics',
  ]);
  assert.deepEqual(multi.subDomains, []);

  const otherBeauty = parseDomains('Other', 'Beauty, Personal Care & Wellness');
  assert.deepEqual(otherBeauty.domains, ['Other']);
  assert.deepEqual(otherBeauty.subDomains, ['Beauty, Personal Care & Wellness']);

  const otherTypo = parseDomains('Other', 'Fashion & Apperal');
  assert.deepEqual(otherTypo.subDomains, ['Fashion & Apparel']);

  const otherFilm = parseDomains('Other', 'Film,Media & Entertainment');
  assert.deepEqual(otherFilm.subDomains, ['Film, Media & Entertainment']);
});

test('normalizeWebsiteUrl validates real URLs and discards placeholders', () => {
  assert.equal(normalizeWebsiteUrl('WWW.CCNCLIMATECATALYSTNETWORK.COM UNDER CONSTRUCTION'), null);
  assert.equal(normalizeWebsiteUrl('No'), null);
  assert.equal(normalizeWebsiteUrl('Not yet'), null);
  assert.equal(normalizeWebsiteUrl('nil'), null);
  assert.equal(normalizeWebsiteUrl('-'), null);
  assert.equal(normalizeWebsiteUrl('N/A'), null);
  assert.equal(normalizeWebsiteUrl('Product Demo'), null);
  assert.equal(normalizeWebsiteUrl('Priyaum naanum vavuniya'), null);

  assert.equal(normalizeWebsiteUrl('ideatech.lk'), 'https://ideatech.lk/');
  assert.equal(normalizeWebsiteUrl('www.rakshalabs.io'), 'https://www.rakshalabs.io/');
  assert.equal(
    normalizeWebsiteUrl('https://news.finebaselabs.com (company: https://www.finebaselabs.com)'),
    'https://www.finebaselabs.com/'
  );
  assert.equal(
    normalizeWebsiteUrl('Download it and try: mahasen.app'),
    'https://mahasen.app/'
  );
});

test('parseAndSanitizeStartups strips all PII and financial fields from Startups.csv', () => {
  const csvPath = path.join(PROJECT_ROOT, 'Startups.csv');
  const csvText = fs.readFileSync(csvPath, 'utf8');
  const startups = parseAndSanitizeStartups(csvText);

  assert.ok(startups.length > 250, 'Should parse startups skipping row 1 Total=300');

  const serialized = JSON.stringify(startups);
  // Check forbidden PII emails and phone numbers do not leak anywhere
  assert.equal(serialized.includes('sajjad.nextec21@gmail.com'), false);
  assert.equal(serialized.includes('info@tickpop.com'), false);
  assert.equal(serialized.includes('0778856373'), false);
  assert.equal(serialized.includes('Sajjad Naeem'), false);

  const allowedKeys = new Set([
    'id',
    'companyName',
    'logo',
    'domains',
    'subDomains',
    'businessStage',
    'status',
    'website',
    'angelXAlumni',
    'extra',
  ]);

  for (const s of startups) {
    for (const key of Object.keys(s)) {
      assert.ok(allowedKeys.has(key), `Unexpected field exposed: ${key}`);
    }
  }
});

test('getStartups defaults to all startups and filters by status, domain, stage, search, and alumni', async () => {
  const allRes = await getStartups({});
  assert.equal(allRes.meta.appliedStatus, 'all');
  assert.equal(allRes.startups.length, 309);

  const activeRes = await getStartups({ status: 'Active' });
  assert.equal(activeRes.meta.appliedStatus, 'Active');
  assert.equal(activeRes.startups.length, 114);
  assert.ok(activeRes.startups.every((s) => s.status === 'Active'));

  const unspecifiedRes = await getStartups({ status: 'Unspecified' });
  assert.equal(unspecifiedRes.meta.appliedStatus, 'Unspecified');
  assert.equal(unspecifiedRes.startups.length, 195);
  assert.ok(unspecifiedRes.startups.every((s) => s.status === 'Unspecified'));

  const bizRes = await getStartups({ domain: 'Business, Management & Economics' });
  assert.ok(bizRes.startups.length >= 8);
  assert.ok(
    bizRes.startups.every((s) => s.domains.includes('Business, Management & Economics'))
  );

  const otherRes = await getStartups({ domain: 'Other' });
  assert.ok(otherRes.startups.length >= 6);
  assert.ok(otherRes.startups.some((s) => s.subDomains.includes('Beauty, Personal Care & Wellness')));

  const stageRes = await getStartups({ businessStage: 'Growth / Scaling', angelXAlumni: 'true' });
  assert.ok(stageRes.startups.every((s) => s.businessStage === 'Growth / Scaling' && s.angelXAlumni));

  const searchRes = await getStartups({ search: 'Tickpop' });
  assert.equal(searchRes.startups.length, 1);
  assert.equal(searchRes.startups[0].companyName, 'Tickpop (Pvt) Ltd');
});

test('GET /api/startups returns sanitized JSON over HTTP with zero PII and serves frontend', async () => {
  const app = createApp();
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;

    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.status, 'ok');

    const apiRes = await fetch(`${baseUrl}/api/startups`);
    assert.equal(apiRes.status, 200);
    const bodyText = await apiRes.text();

    // Ensure no email addresses or PII column labels leak in raw HTTP payload
    assert.equal(
      /@gmail\.com|@tickpop\.com|@sillarapoint\.com|Contact Person|Email 1|Email 2/i.test(bodyText),
      false
    );

    const json = JSON.parse(bodyText);
    assert.equal(json.meta.appliedStatus, 'all');
    assert.equal(json.startups.length, 309);
    assert.equal(json.meta.totalActive, 114);
    assert.equal(json.meta.availableDomains.length, 14);

    // Check "Other" domain filter over HTTP
    const otherRes = await fetch(`${baseUrl}/api/startups?domain=Other`);
    const otherJson = await otherRes.json();
    assert.equal(otherJson.startups.length, 6);
    assert.ok(otherJson.startups.every((s) => s.domains.includes('Other')));

    // Verify production frontend bundle is served
    const htmlRes = await fetch(`${baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.ok(html.includes('TRACE Sri Lanka'));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
