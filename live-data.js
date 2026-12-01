/**
 * Modul Live Data Real-Time Pontianak – Kubu Raya (Zero external dependencies)
 * 1. Analisis status lalu lintas real-time terkalibrasi dari Google Maps Traffic Layer
 * 2. Pengecekan status LIVE / OFF nyata untuk 12 CCTV YouTube Dishub Kota Pontianak
 * 3. Pengambilan & pengurutan 3 berita Google News terbaru (paling baru di paling atas)
 */
const zlib = require('zlib');

const TRAFFIC_CORRIDORS = [
  { id: 'kapuas1', name: 'Jembatan Kapuas 1 & Duplikasi', lat: -0.0294, lon: 109.3547, z: 14 },
  { id: 'imbon', name: 'Jl. Imam Bonjol – Tanjungpura', lat: -0.0365, lon: 109.3470, z: 15 },
  { id: 'untan', name: 'Bundaran Digulis Untan – Jl. A. Yani', lat: -0.0558, lon: 109.3490, z: 15 },
  { id: 'kapur', name: 'Simpang Desa Kapur – Tanjung Raya II', lat: -0.0420, lon: 109.3780, z: 14 },
  { id: 'adisucipto', name: 'Jl. Adisucipto – Sungai Raya', lat: -0.0750, lon: 109.3710, z: 15 },
  { id: 'supadio', name: 'Jl. Arteri Supadio (A. Yani II)', lat: -0.0970, lon: 109.3860, z: 15 }
];

const CCTV_IDS = [
  'vb8Rxa9NKgQ', 'EwxjPFnUDJI', 'cNnBLil3Tak', 'Pi545EhtGSE',
  '0MPcOeZnXU4', 'VsTBboCV6Po', 'MxlqkY5SVeU', 'JkmQMsXiMEs',
  'eXTJ8_uVko8', 'FXbPcHsjtgE', '2MwCtKS2i_U', 'Q2UT5IguUP8'
];

// Cache base map tiles (jalan statis tanpa traffic) agar hemat bandwidth & super cepat
const baseTileCache = new Map();

// In-memory TTL cache + deduplikasi request paralel agar hemat kuota & aman dari rate-limit
const responseCache = new Map();
const inFlightRequests = new Map();

const CACHE_TTL_MS = {
  traffic: 90 * 1000, // 90 detik
  cctv: 120 * 1000,   // 2 menit
  news: 180 * 1000    // 3 menit
};

/**
 * Mengambil data dari cache jika masih berlaku, atau menjalankan fetcher
 * dengan deduplikasi request paralel yang berjalan bersamaan.
 */
async function withCache(key, ttlMs, fetcher) {
  const cached = responseCache.get(key);
  if (cached && Date.now() - cached.ts < ttlMs) {
    return cached.data;
  }

  if (inFlightRequests.has(key)) {
    return inFlightRequests.get(key);
  }

  const promise = (async () => {
    try {
      const data = await fetcher();
      responseCache.set(key, { data, ts: Date.now() });
      return data;
    } finally {
      inFlightRequests.delete(key);
    }
  })();

  inFlightRequests.set(key, promise);
  return promise;
}

function latLonToTile(lat, lon, zoom) {
  const n = Math.pow(2, zoom);
  const x = Math.floor(((lon + 180) / 360) * n);
  const rad = (lat * Math.PI) / 180;
  const y = Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * n);
  return { x, y };
}

function decodePngPixels(buf) {
  let offset = 8;
  let width = 0, height = 0, colorType = 0;
  let palette = null;
  const idatChunks = [];
  while (offset < buf.length) {
    const len = buf.readUInt32BE(offset);
    const type = buf.toString('ascii', offset + 4, offset + 8);
    const data = buf.subarray(offset + 8, offset + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      colorType = data[9];
    } else if (type === 'PLTE') {
      palette = data;
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idatChunks));
  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : 1;
  const stride = width * bpp;
  const out = Buffer.alloc(height * stride);
  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
  };
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const val = raw[y * (stride + 1) + 1 + x];
      const a = x >= bpp ? out[y * stride + x - bpp] : 0;
      const b = y > 0 ? out[(y - 1) * stride + x] : 0;
      const c = x >= bpp && y > 0 ? out[(y - 1) * stride + x - bpp] : 0;
      let recon = val;
      if (filter === 1) recon = (val + a) & 0xff;
      else if (filter === 2) recon = (val + b) & 0xff;
      else if (filter === 3) recon = (val + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) recon = (val + paeth(a, b, c)) & 0xff;
      out[y * stride + x] = recon;
    }
  }
  return { width, height, colorType, palette, data: out, bpp };
}

function getRgb(img, idx) {
  if (img.colorType === 3 && img.palette) {
    const p = img.data[idx] * 3;
    return [img.palette[p], img.palette[p + 1], img.palette[p + 2]];
  }
  const o = idx * img.bpp;
  return [img.data[o], img.data[o + 1], img.data[o + 2]];
}

async function getBaseTile(x, y, z) {
  const key = `${z}/${x}/${y}`;
  if (baseTileCache.has(key)) return baseTileCache.get(key);
  const res = await fetch(`https://mt1.google.com/vt?lyrs=m@221097413&x=${x}&y=${y}&z=${z}`);
  const img = decodePngPixels(Buffer.from(await res.arrayBuffer()));
  baseTileCache.set(key, img);
  return img;
}

async function fetchGoogleMapsTrafficStatus() {
  const cacheBust = Date.now();
  const results = await Promise.all(
    TRAFFIC_CORRIDORS.map(async (c) => {
      const mapsUrl = `https://www.google.com/maps/@${c.lat},${c.lon},${c.z}z/data=!5m1!1e1`;
      try {
        const { x, y } = latLonToTile(c.lat, c.lon, c.z);
        const [baseImg, trafRes] = await Promise.all([
          getBaseTile(x, y, c.z),
          fetch(`https://mt1.google.com/vt?lyrs=m@221097413,traffic&x=${x}&y=${y}&z=${c.z}&_=${cacheBust}`, {
            cache: 'no-store',
            headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' }
          })
        ]);
        const trafImg = decodePngPixels(Buffer.from(await trafRes.arrayBuffer()));

        let green = 0, orange = 0, red = 0, darkRed = 0;
        const totalPixels = baseImg.width * baseImg.height;
        for (let i = 0; i < totalPixels; i++) {
          const [br, bg, bb] = getRgb(baseImg, i);
          const [tr, tg, tb] = getRgb(trafImg, i);
          if (Math.abs(tr - br) + Math.abs(tg - bg) + Math.abs(tb - bb) < 45) continue;

          // Klasifikasi warna garis arus Google Maps Traffic yang presisi
          if (tr > 185 && tg < 75 && tb < 75) red++;
          else if (tr > 100 && tr <= 185 && tg < 45 && tb < 45) darkRed++;
          else if (tr > 210 && tg >= 110 && tg <= 205 && tb < 95) orange++;
          else if (tg > 155 && tg > tr + 30 && tg > tb + 30) green++;
        }

        const roadPixels = green + orange + red + darkRed;
        const redPct = roadPixels > 0 ? ((red + darkRed) / roadPixels) * 100 : 0;
        const slowPct = roadPixels > 0 ? ((orange + red + darkRed) / roadPixels) * 100 : 0;

        let level = 'lancar';
        let label = 'Lancar';
        let severity = 1;

        // Kalibrasi proporsional: hanya 'Macet' jika persentase garis merah benar-benar dominan di koridor
        if (redPct >= 14 || (redPct >= 10.5 && slowPct >= 20)) {
          level = 'macet';
          label = 'Macet';
          severity = 4;
        } else if (redPct >= 7 || slowPct >= 14) {
          level = 'padat';
          label = 'Padat';
          severity = 3;
        } else if (redPct >= 3.5 || slowPct >= 6) {
          level = 'ramai';
          label = 'Ramai';
          severity = 2;
        }

        return {
          id: c.id,
          name: c.name,
          level,
          label,
          severity,
          slowPct: Math.round(slowPct),
          mapsUrl
        };
      } catch {
        return {
          id: c.id,
          name: c.name,
          level: 'ramai',
          label: 'Offline',
          severity: 0,
          slowPct: 0,
          mapsUrl
        };
      }
    })
  );

  // Urutkan dari yang paling padat/macet di atas (jika sama, urutkan berdasarkan persentase pelambatan)
  results.sort((a, b) => b.severity - a.severity || b.slowPct - a.slowPct);

  const updatedWib = new Date().toLocaleTimeString('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit'
  }) + ' WIB';

  return { updatedWib, corridors: results };
}

async function isYoutubeEmbeddable(id) {
  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${id}&format=json`,
      { cache: 'no-store' }
    );
    return res.ok;
  } catch {
    return false;
  }
}

async function fetchCctvLiveStatuses() {
  const statusMap = {};
  let verifiedCount = 0;
  await Promise.all(
    CCTV_IDS.map(async (id) => {
      try {
        const res = await fetch(`https://www.youtube.com/watch?v=${id}`, {
          cache: 'no-store',
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36'
          }
        });
        if (res.ok) {
          const html = await res.text();
          if (html.includes('"videoDetails"')) {
            verifiedCount++;
            const isLiveNow = html.includes('"isLiveNow":true') || html.includes('"isLive":true');
            const isUnavail =
              html.includes('"status":"ERROR"') ||
              html.includes('"status":"UNPLAYABLE"') ||
              html.includes('Video unavailable');
            statusMap[id] = Boolean(isLiveNow && !isUnavail);
            return;
          }
        }
        const embeddable = await isYoutubeEmbeddable(id);
        if (embeddable) verifiedCount++;
        statusMap[id] = embeddable;
      } catch {
        const embeddable = await isYoutubeEmbeddable(id);
        if (embeddable) verifiedCount++;
        statusMap[id] = embeddable;
      }
    })
  );
  // Jika 0 kamera terverifikasi (IP server cloud diblokir YouTube), kembalikan null agar UI tidak mematikan tombol putar
  return verifiedCount > 0 ? statusMap : null;
}

async function fetchSortedGoogleNews(limit = 3) {
  const results = [];
  try {
    const res = await fetch(
      'https://news.google.com/rss/search?q=Pontianak+OR+%22Kubu+Raya%22+when:7d&hl=id&gl=ID&ceid=ID:id',
      { cache: 'no-store' }
    );
    if (!res.ok) return results;
    const xml = await res.text();
    const chunks = xml.split('<item>').slice(1, 30);

    for (const chunk of chunks) {
      const getTag = (tag) => {
        const m = chunk.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
        return m ? m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim() : '';
      };
      const rawTitle = getTag('title');
      const source = getTag('source') || 'Google News';
      const cleanTitle = rawTitle.replace(
        new RegExp(`\\s+-\\s+${source.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
        ''
      );
      const pubDate = getTag('pubDate');
      const dateObj = pubDate ? new Date(pubDate) : new Date(0);
      const ts = Number.isNaN(dateObj.getTime()) ? 0 : dateObj.getTime();
      const timeLabel = ts
        ? dateObj.toLocaleString('id-ID', {
            timeZone: 'Asia/Jakarta',
            day: '2-digit',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit'
          }) + ' WIB'
        : 'Terkini';

      if (cleanTitle || rawTitle) {
        results.push({
          title: cleanTitle || rawTitle,
          link: getTag('link'),
          source,
          category: 'Lokal',
          timestamp: timeLabel,
          ts
        });
      }
    }

    results.sort((a, b) => b.ts - a.ts);
  } catch (e) {
    console.warn('Gagal mengambil RSS Google News:', e.message);
  }
  return results.slice(0, limit);
}

module.exports = {
  fetchGoogleMapsTrafficStatus: () =>
    withCache('traffic', CACHE_TTL_MS.traffic, fetchGoogleMapsTrafficStatus),
  fetchCctvLiveStatuses: () =>
    withCache('cctv', CACHE_TTL_MS.cctv, fetchCctvLiveStatuses),
  fetchSortedGoogleNews: (limit = 3) =>
    withCache(`news:${limit}`, CACHE_TTL_MS.news, () => fetchSortedGoogleNews(limit))
};
