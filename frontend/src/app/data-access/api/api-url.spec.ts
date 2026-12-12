import { apiParams, apiUrl } from './api-url';

describe('API URL and query parameters', () => {
  it('keeps the version and trailing slash and encodes dynamic segments', () => {
    expect(apiUrl('/api/v1/', ['health'])).toBe('/api/v1/health/');
    expect(apiUrl('/club/api/v1', ['public', 'sports', 'café?#'])).toBe('/club/api/v1/public/sports/caf%C3%A9%3F%23/');
  });

  it('rejects cross-origin bases and segments that could change the endpoint hierarchy', () => {
    for (const base of ['https://example.invalid/api/v1/', '//example.invalid/api/v1/', '/other/api/v2/', '/api/v1/?debug']) {
      expect(() => apiUrl(base, ['health'])).toThrow(TypeError);
    }
    for (const segment of ['', ' ', '.', '..', '../staff', 'a\\b', '%2e%2e', 'a\nb']) {
      expect(() => apiUrl('/api/v1/', ['public', 'sports', segment])).toThrow(TypeError);
    }
    expect(() => apiUrl('/api/v1/', [])).toThrow(TypeError);
  });

  it('trims search, preserves meaningful falsy values, and omits empty search and nullish values', () => {
    const cursor = 'opaque+part/==?%';
    const params = apiParams({ q: '  court & pitch  ', cursor, limit: 25, unread: false, size: 0, sort: '-name', optional: null, missing: undefined });
    const decoded = new URLSearchParams(params.toString());
    expect(Object.fromEntries(decoded)).toEqual({
      q: 'court & pitch', cursor, limit: '25', unread: 'false', size: '0', sort: '-name',
    });
    expect(apiParams({ q: '    ' }).keys()).toEqual([]);
  });
});
