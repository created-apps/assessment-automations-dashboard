import masterlist from './data/masterlist-competitions-2026.json';

export interface Listing {
  id: string;
  name: string;
  slug: string;
  base_slug: string;
  region: string;
  region_code: string;
  cycle: string | null;
  current: boolean;
  is_worldwide: boolean;
  official_urls: string[];
  masterlist_index_status: 'pending' | 'indexed' | null;
}

export interface Template {
  id: string;
  name: string;
  slug: string;
  comp_ai_slug: string | null;
  active: boolean;
  section_count: number;
  default_count: number;
}

export interface Catalog {
  listings: Listing[];
  templates: Template[];
}

function canonicalWebsite(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return (url.host.replace(/^www\./i, '') + url.pathname.replace(/\/+$/, '')).toLowerCase();
  } catch {
    return null;
  }
}

function canonicalName(value: string): string {
  return value.replace(/\s*\([A-Z][A-Z0-9]{1,8}\)(?=\s|$)/g, '')
    .replace(/\s*[-–—]\s*(?:upper|lower) division\b.*$/i, '')
    .normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/\s*\((?:india|usa|us|u\.s\.|worldwide|global)\)\s*$/, '')
    .replace(/&/g, ' and ')
    .replace(/\b(20\d{2})\s*[-–—]\s*(\d{2})\b/g, '$1 20$2')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function competitionName(value: string): string {
  return canonicalName(value).replace(/^the\s+/, '').replace(/\b20\d{2}\b/g, ' ').replace(/\s+/g, ' ').trim();
}

function nameTokens(value: string): Set<string> {
  return new Set(competitionName(value).replace(/entrepreneurship/g, 'entrepreneur')
    .split(' ').filter((token) => token.length >= 2 && !['the', 'and', 'student', 'competition'].includes(token)));
}

function relatedNames(left: Set<string>, right: Set<string>): boolean {
  const common = [...left].filter((word) => right.has(word));
  return (common.length >= 3 && common.length / Math.min(left.size, right.size) >= 0.75)
    || (common.length >= 2 && common.some((word) => /\d/.test(word)) && common.some((word) => word.length >= 10));
}

function listingWebsites(listing: Listing): Set<string> {
  return new Set(
    listing.official_urls.flatMap((value) => value.split(/\s*;\s*/))
      .map(canonicalWebsite).filter((url): url is string => url !== null),
  );
}

function templateIsLinked(template: Template, listings: Listing[]): boolean {
  return listings.some((listing) => listing.slug === (template.comp_ai_slug || template.slug));
}

function templateNameMatches(template: Template, names: Set<string>): boolean {
  const name = competitionName(template.name);
  if (names.has(name)) return true;
  return [...names].some((competition) =>
    competition.length >= 8 && name.startsWith(`${competition} `)
    && /\b(?:stage|round|division)\b/.test(name.slice(competition.length)),
  );
}

export function compareMasterlist(catalog: Catalog) {
  const listings = catalog.listings.map((listing) => ({
    listing, name: canonicalName(listing.name), tokens: nameTokens(listing.name), websites: listingWebsites(listing),
  }));
  const covered = new Set<string>();
  const rows = masterlist.map(({ source_row, ...source }) => {
    const website = canonicalWebsite(source.official_url);
    const name = canonicalName(source.name);
    const tokens = nameTokens(source.name);
    const matches = listings.flatMap((candidate) => {
      const sameWebsite = website !== null && candidate.websites.has(website);
      // A homepage and a competition-specific path can describe the same
      // competition. Corroborate with the name on shared organization hosts.
      const relatedWebsite = website !== null && relatedNames(tokens, candidate.tokens)
        && [...candidate.websites].some((url) => url.split('/')[0] === website.split('/')[0]);
      if (!sameWebsite && !relatedWebsite && candidate.name !== name) return [];
      covered.add(candidate.listing.id);
      return [{ ...candidate.listing, matched_by: sameWebsite ? 'Website' : relatedWebsite ? 'Website and name' : 'Name' }];
    });
    const names = new Set([source.name, ...matches.map((listing) => listing.name)].map(competitionName));
    const templates = catalog.templates.filter((template) =>
      templateIsLinked(template, matches) || templateNameMatches(template, names),
    );
    return {
      key: `masterlist-${source_row}`, source_row, source, listings: matches, templates,
    };
  });
  const supplemental = catalog.listings
    .filter((listing) => listing.masterlist_index_status !== null && !covered.has(listing.id))
    .map((listing) => ({
      key: listing.id, source_row: null,
      source: { name: listing.name, official_url: listing.official_urls[0] ?? '', cycle: listing.cycle },
      listings: [{ ...listing, matched_by: 'Created here' }],
      templates: catalog.templates.filter((template) => templateIsLinked(template, [listing])),
    }));
  return [...rows, ...supplemental];
}
