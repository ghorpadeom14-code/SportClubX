export function cataloguePhotoPayload<T extends object>(fields: T, photo: File | null | undefined): T | (T & { photo: null }) | FormData {
  if (!photo) return photo === null ? { ...fields, photo: null } : fields;
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined) data.set(key, Array.isArray(value) ? JSON.stringify(value) : String(value ?? ''));
  }
  data.set('photo', photo);
  return data;
}

export function cataloguePhotoUrl(url: string | null | undefined, kind: 'sports' | 'facilities' | 'programs' | 'coaches'): string | undefined {
  return url?.startsWith(`/api/v1/public/${kind}/`) && /^\/api\/v1\/public\/[a-z]+\/\d+\/photo\/\?v=[a-f0-9]{32}$/.test(url)
    ? url : undefined;
}
