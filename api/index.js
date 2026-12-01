const {
  fetchGoogleMapsTrafficStatus,
  fetchCctvLiveStatuses,
  fetchSortedGoogleNews
} = require('../live-data');

module.exports = async (req, res) => {
  const url = new URL(req.url, `https://${req.headers.host || 'localhost'}`);
  const action =
    url.searchParams.get('action') ||
    url.pathname.replace(/^\/api\/?/, '') ||
    'news';

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=120');

  try {
    if (action === 'traffic') {
      const traffic = await fetchGoogleMapsTrafficStatus();
      res.status(200).json({ status: 'ok', traffic });
      return;
    }

    if (action === 'cctv') {
      const statuses = await fetchCctvLiveStatuses();
      res.status(200).json({ status: 'ok', statuses });
      return;
    }

    const liveNews = await fetchSortedGoogleNews(3);
    res.status(200).json({
      status: 'ok',
      updatedAt: new Date().toISOString(),
      liveNews
    });
  } catch (err) {
    res.status(200).json({ status: 'offline', error: err.message });
  }
};
