const originalSlugs = {
  sports: new Set(['cricket', 'football', 'badminton', 'basketball', 'tennis']),
  coaches: new Set(['arjun-deshmukh', 'rohan-mehta', 'ananya-patil', 'kabir-malhotra', 'meera-iyer']),
};

const newSlugs = {
  facilities: new Set(['badminton-court-01', 'cricket-practice-nets']),
  programs: new Set(['badminton-skills-academy', 'cricket-performance-training']),
  events: new Set(['sportclubx-badminton-open', 'sportclubx-cricket-challenge']),
};

export function originalCataloguePhoto(kind: keyof typeof originalSlugs | keyof typeof newSlugs, slug?: string): string | undefined {
  if (!slug) return undefined;
  if (kind === 'sports' || kind === 'coaches') {
    return originalSlugs[kind].has(slug) ? `/images/originals/${kind}/${slug}.png` : undefined;
  }
  return newSlugs[kind].has(slug) ? `/images/originals/${kind}/${slug}.webp` : undefined;
}
