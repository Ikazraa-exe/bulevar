<?php
/**
 * Live Data API Proxy untuk Pontianak – Kubu Raya Daily Widget (Laragon PHP)
 * Mengembalikan 3 berita Google News terbaru yang sudah diurutkan dari yang paling baru di atas.
 */
header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Cache-Control: public, max-age=120');

date_default_timezone_set('Asia/Jakarta');

function fetchUrl(string $url, int $timeout = 6): ?string {
    $ctx = stream_context_create([
        'http' => [
            'method' => 'GET',
            'timeout' => $timeout,
            'header' => "User-Agent: Mozilla/5.0 (Windows NT 10.0; Win64; x64) PontianakDailyWidget/2.1\r\n"
        ],
        'ssl' => [
            'verify_peer' => false,
            'verify_peer_name' => false
        ]
    ]);
    $res = @file_get_contents($url, false, $ctx);
    return $res !== false ? $res : null;
}

function parseSortedGoogleNews(string $xmlString, int $limit = 3): array {
    $items = [];
    $xml = @simplexml_load_string($xmlString);
    if (!$xml || !isset($xml->channel->item)) {
        return $items;
    }
    foreach ($xml->channel->item as $item) {
        $rawTitle = (string)$item->title;
        $sourceName = isset($item->source) ? (string)$item->source : 'Google News';
        $cleanTitle = preg_replace('/\s+-\s+' . preg_quote($sourceName, '/') . '$/i', '', $rawTitle);
        $ts = isset($item->pubDate) ? (strtotime((string)$item->pubDate) ?: 0) : 0;
        $items[] = [
            'title' => $cleanTitle ?: $rawTitle,
            'link' => (string)$item->link,
            'source' => $sourceName,
            'category' => 'Lokal',
            'timestamp' => $ts ? date('d M, H.i', $ts) . ' WIB' : 'Terkini',
            'ts' => $ts
        ];
    }
    // Urutkan terbaru di paling atas
    usort($items, fn($a, $b) => $b['ts'] <=> $a['ts']);
    return array_slice($items, 0, $limit);
}

$action = $_GET['action'] ?? 'news';

if ($action === 'cctv') {
    $ids = [
        'vb8Rxa9NKgQ', 'EwxjPFnUDJI', 'cNnBLil3Tak', 'Pi545EhtGSE',
        '0MPcOeZnXU4', 'VsTBboCV6Po', 'MxlqkY5SVeU', 'JkmQMsXiMEs',
        'eXTJ8_uVko8', 'FXbPcHsjtgE', '2MwCtKS2i_U', 'Q2UT5IguUP8'
    ];
    $statuses = [];
    foreach ($ids as $id) {
        $html = fetchUrl('https://www.youtube.com/watch?v=' . $id, 4);
        $isLive = $html && (str_contains($html, '"isLiveNow":true') || str_contains($html, '"isLive":true'))
            && !str_contains($html, '"status":"ERROR"') && !str_contains($html, 'Video unavailable');
        $statuses[$id] = (bool)$isLive;
    }
    echo json_encode(['status' => 'ok', 'statuses' => $statuses], JSON_UNESCAPED_UNICODE);
    exit;
}

$news = [];
$rssLokal = fetchUrl('https://news.google.com/rss/search?q=Pontianak+OR+%22Kubu+Raya%22+when:7d&hl=id&gl=ID&ceid=ID:id');
if ($rssLokal) {
    $news = parseSortedGoogleNews($rssLokal, 3);
}

echo json_encode([
    'status' => 'ok',
    'updatedAt' => date('c'),
    'liveNews' => $news
], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
