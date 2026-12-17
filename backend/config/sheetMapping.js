/**
 * Centralized Google Sheet / CSV field-mapping configuration.
 *
 * Security & Privacy Guarantee:
 * Only fields explicitly listed in `publicFields` (or `extraPublicFields`)
 * are extracted and returned by the API. All personal contact info and
 * financial/budget/equity columns are strictly excluded at the parser layer.
 */

export const sheetMapping = {
  // Row 1 (index 0) is summary metadata ("Total,300,..."), Row 2 (index 1) has headers.
  headerRowIndex: 1,
  dataStartRowIndex: 2,

  // Explicitly blocked columns (never mapped, stripped before any response)
  excludedColumns: [
    'Contact Person',
    'Job / Role',
    'Contact',
    'Email 1',
    'Email 2',
    'Estimated Budget',
    'Funding Sought',
    'Valuation',
    'Equity',
    'Equity Percentage',
  ],

  // Public column header mappings
  publicFields: {
    companyName: {
      headers: ['Company / Product', 'Company Name', 'Startup Name'],
      required: true,
    },
    logo: {
      headers: ['Logo'],
    },
    domains: {
      headers: ['Domain', 'Domains'],
      // Adjacent unnamed column in Startups.csv holds sub-domain details when Domain is "Other"
      adjacentSpecOffset: 1,
    },
    businessStage: {
      headers: ['Business Stage', 'Stage'],
    },
    status: {
      headers: ['Active/ Inactive Status', 'Status', 'Active / Inactive Status'],
      defaultFilter: 'all',
    },
    website: {
      headers: ['Web', 'Website', 'URL'],
    },
    angelXAlumni: {
      headers: ['Angel X Alumni', 'AngelX Alumni'],
    },
  },

  /**
   * Extensible public columns for future sheet updates.
   * Add entries here (e.g., { header: 'Founded Year', key: 'foundedYear', type: 'string', label: 'Founded' })
   * without rewriting parser or frontend rendering logic.
   * Types supported: 'string' | 'tags' | 'boolean' | 'url'
   */
  extraPublicFields: [],

  // Known domains that contain internal commas and must not be split on commas
  commaProtectedDomains: ['Business, Management & Economics'],

  // Canonical domain list for consistent ordering & normalization
  canonicalDomains: [
    'Information Technology & Computer Science',
    'Medical & Healthcare Science',
    'Environmental Science & Sustainability',
    'Engineering & Technology',
    'Business, Management & Economics',
    'Food Science & Technology',
    'Ayurveda & Traditional Medicine',
    'Construction & Built Environment',
    'Transport & Automotive Technology',
    'Agriculture & Agritech',
    'Biotechnology & Life Sciences',
    'Natural & Physical Sciences',
    'Social Sciences & Humanities',
    'Other',
  ],

  // Canonical business stages
  canonicalBusinessStages: [
    'Idea / Concept Stage',
    'Pre-Launch / Prototype (MVP)',
    'Early Traction / Launched',
    'Growth / Scaling',
  ],

  // Cleanup / typo normalization for "Other" sub-domain specifications
  subDomainNormalizations: {
    'Fashion & Apperal': 'Fashion & Apparel',
    'Film,Media & Entertainment': 'Film, Media & Entertainment',
  },
};

export default sheetMapping;
