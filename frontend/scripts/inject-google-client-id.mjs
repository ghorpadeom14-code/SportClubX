import { readFileSync, writeFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const selector = 'meta[name="sportclubx-google-client-id"]';

export function injectGoogleClientId(html, clientId) {
  if (!/^[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(clientId)) {
    throw new Error('GOOGLE_CLIENT_ID must be a Google OAuth web client ID.');
  }

  const dom = new JSDOM(html, { includeNodeLocations: true });
  const tags = dom.window.document.querySelectorAll(selector);
  if (tags.length !== 1 || !tags[0].hasAttribute('content')) {
    throw new Error(`Expected one sportclubx-google-client-id meta tag with a content attribute in Angular output. Found ${tags.length} matching tags.`);
  }
  const tag = tags[0];
  const { startOffset, endOffset } = dom.nodeLocation(tag);
  tag.setAttribute('content', clientId);
  return html.slice(0, startOffset) + tag.outerHTML + html.slice(endOffset);
}

const indexPath = new URL('../dist/sportclubx/browser/index.html', import.meta.url);

if (import.meta.main && process.argv.includes('--frontend-only')) {
  const html = readFileSync(indexPath, 'utf8');
  const preview = html.replace('</head>', '<meta name="sportclubx-frontend-only" content="true"></head>');
  if (preview === html) throw new Error('Expected a head element in the Angular output.');
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  writeFileSync(indexPath, clientId ? injectGoogleClientId(preview, clientId) : preview);
} else if (import.meta.main) {
  let clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  if (!clientId && process.env.VERCEL === '1') {
    throw new Error('Set GOOGLE_CLIENT_ID for this Vercel build environment.');
  }
  if (!clientId) {
    const localPath = new URL('../src/index.html', import.meta.url);
    const local = new JSDOM(readFileSync(localPath, 'utf8'));
    clientId = local.window.document.querySelector(selector)?.getAttribute('content')?.trim();
  }
  if (clientId) {
    const html = readFileSync(indexPath, 'utf8');
    writeFileSync(indexPath, injectGoogleClientId(html, clientId));
  }
}
