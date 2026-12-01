const { app, BrowserWindow, Tray, Menu, ipcMain, screen, shell, globalShortcut, nativeImage, session } = require('electron');
const http = require('http');
const fs = require('fs');
const path = require('path');
const {
  fetchGoogleMapsTrafficStatus,
  fetchCctvLiveStatuses,
  fetchSortedGoogleNews
} = require('./live-data');

app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');

const REMOTE_APP_URL = 'https://bulevar.vercel.app/';

let mainWindow = null;
let tray = null;
let localServer = null;
let localPort = 4789;

let isAlwaysOnTop = false;
let isMiniMode = false;
let lastMiniHeight = 230;

let userFullWidth = 490;
let userFullHeight = 790;

const MIN_WIDTH = 330;
const MAX_WIDTH = 1400;
const MIN_FULL_HEIGHT = 320;
const MIN_MINI_HEIGHT = 165;
const MAX_HEIGHT = 1200;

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

function startInternalHttpServer() {
  return new Promise((resolve) => {
    localServer = http.createServer(async (req, res) => {
      const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

      if (parsedUrl.pathname === '/api.php' || parsedUrl.pathname.startsWith('/api/')) {
        const action = parsedUrl.searchParams.get('action') || parsedUrl.pathname.replace('/api/', '');
        res.writeHead(200, {
          'Content-Type': 'application/json; charset=utf-8',
          'Access-Control-Allow-Origin': '*'
        });
        try {
          if (action === 'traffic') {
            const traffic = await fetchGoogleMapsTrafficStatus();
            res.end(JSON.stringify({ status: 'ok', traffic }));
          } else if (action === 'cctv') {
            const statuses = await fetchCctvLiveStatuses();
            res.end(JSON.stringify({ status: 'ok', statuses }));
          } else {
            const liveNews = await fetchSortedGoogleNews(3);
            res.end(JSON.stringify({ status: 'ok', updatedAt: new Date().toISOString(), liveNews }));
          }
        } catch (err) {
          res.end(JSON.stringify({ status: 'offline', error: err.message }));
        }
        return;
      }

      let filePath = parsedUrl.pathname === '/' ? '/index.html' : parsedUrl.pathname;
      const safePath = path.normalize(filePath).replace(/^(\.\.[\/\\])+/, '');
      const absPath = path.join(__dirname, safePath);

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
    });

    localServer.once('error', () => {
      localServer.listen(0, '0.0.0.0', () => {
        localPort = localServer.address().port;
        resolve(localPort);
      });
    });

    localServer.listen(4789, '0.0.0.0', () => {
      localPort = localServer.address().port;
      resolve(localPort);
    });
  });
}

function createTrayIcon() {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
    <rect width="32" height="32" rx="8" fill="#0f172a"/>
    <circle cx="16" cy="16" r="9" fill="none" stroke="#38bdf8" stroke-width="3"/>
    <line x1="5" y1="16" x2="27" y2="16" stroke="#38bdf8" stroke-width="2.5"/>
    <line x1="16" y1="5" x2="16" y2="27" stroke="#f8fafc" stroke-width="2.5"/>
  </svg>`;
  return nativeImage.createFromDataURL(
    `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`
  );
}

function positionWindow(place = 'top-center') {
  if (!mainWindow) return;
  const display = screen.getPrimaryDisplay();
  const { width: workWidth, height: workHeight, x: workX, y: workY } = display.workArea;
  const bounds = mainWindow.getBounds();
  const margin = 18;

  let targetX = Math.round(workX + (workWidth - bounds.width) / 2);
  let targetY = workY + margin;

  if (place === 'top-right') {
    targetX = workX + workWidth - bounds.width - margin;
    targetY = workY + margin;
  } else if (place === 'top-left') {
    targetX = workX + margin;
    targetY = workY + margin;
  } else if (place === 'bottom-right') {
    targetX = workX + workWidth - bounds.width - margin;
    targetY = workY + workHeight - bounds.height - margin;
  }

  mainWindow.setBounds({
    x: Math.max(0, targetX),
    y: Math.max(0, targetY),
    width: bounds.width,
    height: bounds.height
  });
}

function configureEmbedHeaders(originUrl) {
  session.defaultSession.webRequest.onBeforeSendHeaders(
    {
      urls: [
        '*://*.youtube.com/*',
        '*://*.youtube-nocookie.com/*',
        '*://*.googlevideo.com/*'
      ]
    },
    (details, callback) => {
      const requestHeaders = { ...details.requestHeaders };
      if (!requestHeaders.Referer || requestHeaders.Referer.startsWith('file:')) {
        requestHeaders.Referer = `${originUrl}/`;
      }
      if (!requestHeaders.Origin || requestHeaders.Origin === 'null' || requestHeaders.Origin.startsWith('file:')) {
        requestHeaders.Origin = originUrl;
      }
      callback({ requestHeaders });
    }
  );
}

function createOverlayWindow(targetUrl) {
  const display = screen.getPrimaryDisplay();
  const { width: workWidth, x: workX, y: workY } = display.workArea;

  mainWindow = new BrowserWindow({
    width: userFullWidth,
    height: userFullHeight,
    x: Math.round(workX + (workWidth - userFullWidth) / 2),
    y: workY + 18,
    type: 'toolbar',
    frame: false,
    transparent: true,
    resizable: false,
    thickFrame: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    hasShadow: false,
    roundedCorners: false,
    backgroundMaterial: 'none',
    alwaysOnTop: isAlwaysOnTop,
    skipTaskbar: true,
    autoHideMenuBar: true,
    backgroundColor: '#00000000',
    title: '',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  mainWindow.on('page-title-updated', (e) => {
    e.preventDefault();
  });

  mainWindow.on('blur', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setBackgroundColor('#00000000');
    }
  });

  mainWindow.on('focus', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setBackgroundColor('#00000000');
    }
  });

  mainWindow.on('minimize', () => {
    setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.restore();
      }
    }, 60);
  });

  mainWindow.setAlwaysOnTop(isAlwaysOnTop);
  mainWindow.loadURL(targetUrl);

  let fallbackTriggered = false;
  mainWindow.webContents.on('did-fail-load', async (_event, errorCode, _desc, validatedUrl) => {
    if (fallbackTriggered || errorCode === -3) return;
    if (validatedUrl && validatedUrl.startsWith(REMOTE_APP_URL)) {
      fallbackTriggered = true;
      const port = await startInternalHttpServer();
      configureEmbedHeaders(`http://localhost:${port}`);
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.loadURL(`http://localhost:${port}/index.html`);
      }
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, Math.round(val)));
}

function applyWindowDimensions(targetWidth, targetHeight) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const bounds = mainWindow.getBounds();
  const minH = isMiniMode ? MIN_MINI_HEIGHT : MIN_FULL_HEIGHT;
  const newWidth = clamp(targetWidth ?? bounds.width, MIN_WIDTH, MAX_WIDTH);
  const newHeight = clamp(targetHeight ?? bounds.height, minH, MAX_HEIGHT);

  mainWindow.setBounds({
    x: bounds.x,
    y: bounds.y,
    width: newWidth,
    height: newHeight
  });
  mainWindow.setBackgroundColor('#00000000');
  mainWindow.webContents.send('window-bounds-changed', {
    x: bounds.x,
    y: bounds.y,
    width: newWidth,
    height: newHeight,
    isMiniMode
  });
}

function rebuildTrayMenu() {
  if (!tray) return;
  const contextMenu = Menu.buildFromTemplate([
    {
      label: mainWindow && mainWindow.isVisible() ? 'Sembunyikan Overlay (Ctrl+Shift+P)' : 'Tampilkan Overlay (Ctrl+Shift+P)',
      click: () => {
        if (!mainWindow) return;
        if (mainWindow.isVisible()) mainWindow.hide();
        else mainWindow.showInactive();
        rebuildTrayMenu();
      }
    },
    {
      label: 'Mode MIN-MAX (Mini Pill)',
      type: 'checkbox',
      checked: isMiniMode,
      click: (item) => {
        isMiniMode = item.checked;
        applyWindowDimensions(userFullWidth, isMiniMode ? lastMiniHeight : userFullHeight);
        if (mainWindow) {
          mainWindow.webContents.send('toggle-mini-mode', isMiniMode);
        }
      }
    },
    {
      label: 'Pin di Atas Aplikasi Lain',
      type: 'checkbox',
      checked: isAlwaysOnTop,
      click: (item) => {
        isAlwaysOnTop = item.checked;
        if (mainWindow) mainWindow.setAlwaysOnTop(isAlwaysOnTop);
      }
    },
    {
      label: 'Jalankan Otomatis saat Windows Nyala',
      type: 'checkbox',
      checked: app.getLoginItemSettings().openAtLogin,
      click: (item) => {
        app.setLoginItemSettings({ openAtLogin: item.checked });
      }
    },
    { type: 'separator' },
    {
      label: 'Ukuran Standar (490 x 790)',
      click: () => {
        userFullWidth = 490;
        userFullHeight = 790;
        applyWindowDimensions(userFullWidth, isMiniMode ? lastMiniHeight : userFullHeight);
      }
    },
    {
      label: 'Ukuran Lebar Dashboard (880 x 740)',
      click: () => {
        userFullWidth = 880;
        userFullHeight = 740;
        applyWindowDimensions(userFullWidth, isMiniMode ? lastMiniHeight : userFullHeight);
      }
    },
    { type: 'separator' },
    {
      label: 'Posisi Tengah Atas Desktop',
      click: () => positionWindow('top-center')
    },
    {
      label: 'Posisi Pojok Kanan Atas',
      click: () => positionWindow('top-right')
    },
    {
      label: 'Posisi Pojok Kiri Atas',
      click: () => positionWindow('top-left')
    },
    { type: 'separator' },
    {
      label: 'Muat Ulang Data',
      click: () => mainWindow && mainWindow.reload()
    },
    {
      label: 'Keluar',
      click: () => app.quit()
    }
  ]);
  tray.setContextMenu(contextMenu);
}

ipcMain.handle('toggle-always-on-top', () => {
  isAlwaysOnTop = !isAlwaysOnTop;
  if (mainWindow) {
    mainWindow.setAlwaysOnTop(isAlwaysOnTop);
  }
  rebuildTrayMenu();
  return isAlwaysOnTop;
});

ipcMain.handle('get-window-bounds', () => {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return { x: 0, y: 0, width: userFullWidth, height: userFullHeight, isMiniMode };
  }
  return { ...mainWindow.getBounds(), isMiniMode };
});

ipcMain.on('set-window-bounds', (_event, reqBounds) => {
  if (!mainWindow || mainWindow.isDestroyed() || !reqBounds) return;
  const current = mainWindow.getBounds();
  const minH = isMiniMode ? MIN_MINI_HEIGHT : MIN_FULL_HEIGHT;

  const nextWidth = reqBounds.width !== undefined ? clamp(reqBounds.width, MIN_WIDTH, MAX_WIDTH) : current.width;
  const nextHeight = reqBounds.height !== undefined ? clamp(reqBounds.height, minH, MAX_HEIGHT) : current.height;
  const nextX = reqBounds.x !== undefined ? Math.round(reqBounds.x) : current.x;
  const nextY = reqBounds.y !== undefined ? Math.round(reqBounds.y) : current.y;

  userFullWidth = nextWidth;
  if (!isMiniMode) {
    userFullHeight = nextHeight;
  } else {
    lastMiniHeight = nextHeight;
  }

  mainWindow.setBounds({
    x: nextX,
    y: nextY,
    width: nextWidth,
    height: nextHeight
  });
  mainWindow.setBackgroundColor('#00000000');

  mainWindow.webContents.send('window-bounds-changed', {
    x: nextX,
    y: nextY,
    width: nextWidth,
    height: nextHeight,
    isMiniMode
  });
});

ipcMain.on('set-mini-mode', (_event, payload) => {
  const enabled = typeof payload === 'object' ? Boolean(payload.enabled) : Boolean(payload);
  const exactHeight = typeof payload === 'object' && payload.exactHeight ? Number(payload.exactHeight) : null;
  isMiniMode = enabled;
  if (enabled && exactHeight) {
    lastMiniHeight = exactHeight;
  }
  applyWindowDimensions(userFullWidth, isMiniMode ? lastMiniHeight : userFullHeight);
  rebuildTrayMenu();
});

ipcMain.on('set-content-height', (_event, exactHeight) => {
  if (isMiniMode && exactHeight) {
    lastMiniHeight = Number(exactHeight);
    applyWindowDimensions(userFullWidth, lastMiniHeight);
  }
});

ipcMain.on('hide-to-tray', () => {
  if (mainWindow) {
    mainWindow.hide();
    rebuildTrayMenu();
  }
});

ipcMain.handle('fetch-live-news', () => fetchSortedGoogleNews(3));
ipcMain.handle('fetch-live-traffic', () => fetchGoogleMapsTrafficStatus());
ipcMain.handle('fetch-cctv-statuses', () => fetchCctvLiveStatuses());

app.whenReady().then(async () => {
  const useRemote = app.isPackaged || process.env.BULEVAR_REMOTE === '1';
  if (useRemote) {
    configureEmbedHeaders('https://bulevar.vercel.app');
    createOverlayWindow(REMOTE_APP_URL);
  } else {
    const port = await startInternalHttpServer();
    configureEmbedHeaders(`http://localhost:${port}`);
    createOverlayWindow(`http://localhost:${port}/index.html`);
  }

  try {
    tray = new Tray(createTrayIcon());
    tray.setToolTip('Bulevar — Pontianak & Kubu Raya');
    tray.on('click', () => {
      if (!mainWindow) return;
      if (mainWindow.isVisible()) mainWindow.hide();
      else mainWindow.show();
      rebuildTrayMenu();
    });
    rebuildTrayMenu();
  } catch (e) {
    console.warn('Tray icon skip:', e.message);
  }

  globalShortcut.register('CommandOrControl+Shift+P', () => {
    if (!mainWindow) return;
    if (mainWindow.isVisible()) {
      mainWindow.hide();
    } else {
      mainWindow.show();
    }
    rebuildTrayMenu();
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  if (localServer) {
    try {
      localServer.close();
    } catch {}
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
