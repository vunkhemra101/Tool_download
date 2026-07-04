import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { Readable } from 'stream';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Helper to resolve redirected TikTok short URLs
async function resolveTikTokUrl(url) {
  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    return url;
  }
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
      redirect: 'follow',
    });
    return res.url;
  } catch (err) {
    console.error('Error resolving URL:', err);
    return url;
  }
}

// Route to extract info (detects single video or user profile)
app.post('/api/extract', async (req, res) => {
  let { inputUrl } = req.body;
  if (!inputUrl) {
    return res.status(400).json({ error: 'Input is required' });
  }

  inputUrl = inputUrl.trim();

  try {
    let resolvedUrl = inputUrl;
    let isProfile = false;
    let username = '';

    // Check if it's a plain username or starts with @
    if (!inputUrl.startsWith('http://') && !inputUrl.startsWith('https://')) {
      if (inputUrl.startsWith('@')) {
        isProfile = true;
        username = inputUrl.slice(1);
      } else if (/^[a-zA-Z0-9_\.]+$/.test(inputUrl)) {
        isProfile = true;
        username = inputUrl;
      } else {
        return res.status(400).json({ error: 'Invalid URL or username format' });
      }
    } else {
      // It's a URL. Resolve redirects (critical for short urls like vt.tiktok.com)
      resolvedUrl = await resolveTikTokUrl(inputUrl);

      // Parse the resolved URL to determine if it is a video or profile
      const parsedUrl = new URL(resolvedUrl);
      const pathname = parsedUrl.pathname;

      if (pathname.includes('/video/') || pathname.includes('/v/')) {
        isProfile = false;
      } else {
        // Look for username pattern (starts with @ in pathname, e.g., /@username)
        const match = pathname.match(/^\/(@[a-zA-Z0-9_\.]+)/);
        if (match) {
          isProfile = true;
          username = match[1].slice(1);
        } else {
          // Fallback check: if it contains an @ somewhere in path
          const altMatch = pathname.match(/@([a-zA-Z0-9_\.]+)/);
          if (altMatch) {
            isProfile = true;
            username = altMatch[1];
          } else {
            return res.status(400).json({ error: 'Could not determine if video or profile from URL' });
          }
        }
      }
    }

    if (isProfile) {
      console.log(`Fetching user profile posts for: ${username}`);
      const tikwmRes = await fetch('https://www.tikwm.com/api/user/posts', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          unique_id: username,
          count: '20'
        })
      });

      const tikwmData = await tikwmRes.json();
      return res.json({
        type: 'profile',
        username,
        data: tikwmData
      });
    } else {
      console.log(`Fetching single video info for: ${resolvedUrl}`);
      const tikwmRes = await fetch('https://www.tikwm.com/api/', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          url: resolvedUrl,
          hd: '1'
        })
      });

      const tikwmData = await tikwmRes.json();
      return res.json({
        type: 'video',
        data: tikwmData
      });
    }
  } catch (err) {
    console.error('Extraction error:', err);
    return res.status(500).json({ error: 'Failed to extract video/profile. Please try again.' });
  }
});

// Route to fetch more profile posts (pagination)
app.post('/api/profile-posts', async (req, res) => {
  const { username, cursor } = req.body;
  if (!username) {
    return res.status(400).json({ error: 'Username is required' });
  }

  try {
    console.log(`Fetching more posts for: ${username}, cursor: ${cursor}`);
    const tikwmRes = await fetch('https://www.tikwm.com/api/user/posts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        unique_id: username,
        count: '20',
        cursor: cursor || '0'
      })
    });

    const tikwmData = await tikwmRes.json();
    return res.json(tikwmData);
  } catch (err) {
    console.error('Pagination fetch error:', err);
    return res.status(500).json({ error: 'Failed to fetch more profile posts.' });
  }
});

// Proxy download endpoint to stream video/audio bypass CORS and force download
app.get('/api/proxy', async (req, res) => {
  const mediaUrl = req.query.url;
  const fileName = req.query.name || 'tiktok-media';

  if (!mediaUrl) {
    return res.status(400).send('Missing url parameter');
  }

  try {
    console.log(`Proxying download for URL: ${mediaUrl.substring(0, 80)}...`);
    const response = await fetch(mediaUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Referer': 'https://www.tiktok.com/',
      }
    });

    if (!response.ok) {
      return res.status(response.status).send(`Failed to download media: ${response.statusText}`);
    }

    const contentType = response.headers.get('content-type') || 'application/octet-stream';
    const contentLength = response.headers.get('content-length');

    // Set download headers
    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(fileName)}"`);
    if (contentLength) {
      res.setHeader('Content-Length', contentLength);
    }
    res.setHeader('Access-Control-Allow-Origin', '*');

    // Stream the body using Readable.fromWeb
    if (response.body) {
      Readable.fromWeb(response.body).pipe(res);
    } else {
      res.status(500).send('No response body available from source');
    }
  } catch (err) {
    console.error('Proxy download error:', err);
    res.status(500).send('Error proxying media download');
  }
});

app.listen(PORT, () => {
  console.log(`TikTok Downloader server is running on http://localhost:${PORT}`);
});
