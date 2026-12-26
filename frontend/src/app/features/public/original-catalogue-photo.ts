const originalSlugs = {
  sports: new Set(['cricket', 'football', 'badminton', 'basketball', 'tennis']),
  coaches: new Set(['arjun-deshmukh', 'rohan-mehta', 'ananya-patil', 'kabir-malhotra', 'meera-iyer']),
};

export function originalCataloguePhoto(kind: keyof typeof originalSlugs, slug: string): string | undefined {
  return originalSlugs[kind].has(slug) ? `/images/originals/${kind}/${slug}.png` : undefined;
}
