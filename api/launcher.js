// /client/download: sends the visitor to the newest Dragomir Launcher installer, so the website's download
// buttons never name a version. It reads the GitHub releases of DragomirFr/Dragomir (tags launcher-v…, never
// drafts or pre-releases) and redirects to the newest one's *Setup*.exe.
//
// Vercel's cache keeps each answer for 10 minutes, so GitHub's limit of 60 requests an hour without a token
// is never reached. If GitHub can't be reached, the visitor lands on the releases page instead.

const RELEASES = 'https://api.github.com/repos/DragomirFr/Dragomir/releases?per_page=50';
const FALLBACK = 'https://github.com/DragomirFr/Dragomir/releases';
const PREFIX = 'launcher-v';

/** -1, 0 or 1, comparing dotted versions number by number ("1.10.0" is newer than "1.9.2"). */
function compareVersions(a, b) {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

/** The newest launcher installer in a GitHub releases list: { version, url }, or null. */
function newestInstaller(releases) {
  let best = null;
  for (const r of releases || []) {
    if (r.draft || r.prerelease || typeof r.tag_name !== 'string' || !r.tag_name.startsWith(PREFIX)) continue;
    const setup = (r.assets || []).find((a) => /setup.*\.exe$/i.test(a.name));
    if (!setup) continue;
    const version = r.tag_name.slice(PREFIX.length);
    if (!best || compareVersions(version, best.version) > 0) best = { version, url: setup.browser_download_url };
  }
  return best;
}

async function handler(req, res) {
  let target = FALLBACK;
  try {
    const response = await fetch(RELEASES, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'dragomir-website' },
      signal: AbortSignal.timeout(5000),
    });
    if (response.ok) {
      const best = newestInstaller(await response.json());
      if (best) target = best.url;
    }
  } catch { /* the releases page below */ }
  const found = target !== FALLBACK;
  res.statusCode = 302;
  res.setHeader('Location', target);
  // Found: cache 10 min (and serve the old answer for a day while refreshing). Not found: try again soon.
  res.setHeader('Cache-Control', found ? 'public, s-maxage=600, stale-while-revalidate=86400' : 'public, s-maxage=30');
  res.end();
}

module.exports = handler;
module.exports.newestInstaller = newestInstaller;
module.exports.compareVersions = compareVersions;
