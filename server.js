/**
 * Local Node.js Server untuk Pontianak – Kubu Raya Daily Widget
 * Mendukung live Google Maps traffic text, status LIVE/OFF 12 CCTV, dan 3 berita Google News terurut terbaru.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const {
  fetchGoogleMapsTrafficStatus,
  fetchCctvLiveStatuses,
  fetchSortedGoogleNews
} = require('./live-data');

const PORT = process.env.PORT || 4789;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

const STATIC_FILES = {
  '/': path.join(__dirname, 'index.html'),
  '/index.html': path.join(__dirname, 'index.html'),
  '/icon.svg': path.join(__dirname, 'icon.svg'),
  '/icon.png': path.join(__dirname, 'icon.png'),
  '/icon.ico': path.join(__dirname, 'icon.ico'),
  '/manifest.webmanifest': path.join(__dirname, 'manifest.webmanifest'),
  '/sw.js': path.join(__dirname, 'sw.js')
};

const requestHandler = async (req, res) => {
  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

  if (parsedUrl.pathname === '/api.php' || parsedUrl.pathname.startsWith('/api/')) {
    const action = parsedUrl.searchParams.get('action') || parsedUrl.pathname.replace('/api/', '');
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'public, max-age=60, s-maxage=60, stale-while-revalidate=120'
    });
    try {
      if (action === 'traffic') {
        const traffic = await fetchGoogleMapsTrafficStatus();
        res.end(JSON.stringify({ status: 'ok', traffic }));
      } else if (action === 'cctv') {
        const statuses = await fetchCctvLiveStatuses();
        res.end(JSON.stringify({ status: statuses ? 'ok' : 'unverified', statuses }));
      } else {
        const liveNews = await fetchSortedGoogleNews(3);
        res.end(JSON.stringify({ status: 'ok', updatedAt: new Date().toISOString(), liveNews }));
      }
    } catch (err) {
      res.end(JSON.stringify({ status: 'offline', error: err.message }));
    }
    return;
  }

  let absPath = STATIC_FILES[parsedUrl.pathname];
  if (!absPath) {
    const safePath = path.normalize(parsedUrl.pathname).replace(/^(\.\.[\/\\])+/, '');
    absPath = path.join(__dirname, safePath);
  }

  fs.readFile(absPath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }
    const ext = path.extname(absPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache'
    });
    res.end(content);
  });
};

const server = http.createServer(requestHandler);

if (require.main === module) {
  server.listen(PORT, '0.0.0.0', () => {
    const nets = os.networkInterfaces();
    let lanIp = 'localhost';
    for (const name of Object.keys(nets)) {
      for (const net of nets[name]) {
        if (net.family === 'IPv4' && !net.internal) {
          lanIp = net.address;
          break;
        }
      }
    }
    console.log('==============================================================');
    console.log('  PONTIANAK - KUBU RAYA WIDGET SERVER AKTIF');
    console.log(`  - Akses Desktop : http://localhost:${PORT}`);
    console.log(`  - Akses Android : http://${lanIp}:${PORT}`);
    console.log('==============================================================');
  });
}

module.exports = requestHandler;
