import { HttpParams } from '@angular/common/http';

export type ApiQuery = Readonly<Record<string, string | number | boolean | null | undefined>>;

export function apiUrl(baseUrl: string, segments: readonly string[]): string {
  if (!/^\/(?:[A-Za-z0-9_-]+\/)*api\/v1\/?$/.test(baseUrl)) {
    throw new TypeError('Expected a same-origin API v1 path.');
  }
  if (!segments.length) throw new TypeError('An API endpoint is required.');

  const path = segments.map(segment => {
    if (!segment.trim() || segment === '.' || segment === '..' || /[/%\\\u0000-\u001f\u007f]/u.test(segment)) {
      throw new TypeError('Invalid API path segment.');
    }
    return encodeURIComponent(segment);
  });
  return baseUrl.replace(/\/$/, '') + '/' + path.join('/') + '/';
}

export function apiParams(query: ApiQuery = {}): HttpParams {
  let params = new HttpParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) continue;
    if (key === 'q' && typeof value === 'string') {
      const search = value.trim();
      if (search) params = params.set(key, search);
    } else {
      params = params.set(key, value);
    }
  }
  return params;
}
