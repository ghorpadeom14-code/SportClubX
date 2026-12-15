import { readFileSync, writeFileSync } from 'node:fs';

const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
if (!clientId) {
  if (process.env.VERCEL === '1') {
    throw new Error('Set GOOGLE_CLIENT_ID for this Vercel build environment.');
  }
} else {
  if (!/^[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(clientId)) {
    throw new Error('GOOGLE_CLIENT_ID must be a Google OAuth web client ID.');
  }

  const indexPath = new URL('../dist/sportclubx/browser/index.html', import.meta.url);
  const html = readFileSync(indexPath, 'utf8');
  const meta = /(<meta\s+name="sportclubx-google-client-id"\s+content=")[^"]*(")/g;
  if ([...html.matchAll(meta)].length !== 1) {
    throw new Error('Expected one sportclubx-google-client-id meta tag in the Angular output.');
  }
  writeFileSync(indexPath, html.replace(meta, (_, before, after) => before + clientId + after));
}
