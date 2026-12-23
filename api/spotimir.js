// /spotimir/download: sends the visitor to the newest Spotimir installer for Windows, so the website's download
// button never names a version. It reads the latest GitHub release of DragomirFr/spotimir (never a draft or a
// pre-release) and redirects to its setup .exe.
//
// Vercel's cache keeps each answer for 10 minutes, so GitHub's limit of 60 requests an hour without a token
// is never reached. If GitHub can't be reached, the visitor lands on the releases page instead.

const LATEST = 'https://api.github.com/repos/DragomirFr/spotimir/releases/latest';
const FALLBACK = 'https://github.com/DragomirFr/spotimir/releases/latest';

/** The Windows installer's address in a GitHub release, or null. */
function installer(release) {
  const setup = ((release && release.assets) || []).find((a) => /windows.*setup.*\.exe$/i.test(a.name));
  return setup ? setup.browser_download_url : null;
}

async function handler(req, res) {
  let target = FALLBACK;
  try {
    const response = await fetch(LATEST, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'dragomir-website' },
      signal: AbortSignal.timeout(5000),
    });
    if (response.ok) target = installer(await response.json()) || FALLBACK;
  } catch { /* the releases page below */ }
  const found = target !== FALLBACK;
  res.statusCode = 302;
  res.setHeader('Location', target);
  // Found: cache 10 min (and serve the old answer for a day while refreshing). Not found: try again soon.
  res.setHeader('Cache-Control', found ? 'public, s-maxage=600, stale-while-revalidate=86400' : 'public, s-maxage=30');
  res.end();
}

module.exports = handler;
module.exports.installer = installer;
