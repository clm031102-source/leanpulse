const { app, BrowserWindow, ipcMain, shell } = require('electron');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const APP_ID = 'io.github.clm031102.leanpulse';
const PREFERRED_PORT = 47921;
const DIST_DIR = path.resolve(__dirname, '../dist');

let pkgVersion = '1.3.0';
try {
  const pkg = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, '../package.json'), 'utf8'),
  );
  if (pkg.version) pkgVersion = pkg.version;
} catch {
  // keep default
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.woff2': 'font/woff2',
};

/**
 * Serve the bundled dist/ directory from a fixed loopback origin (127.0.0.1:47921).
 * This guarantees:
 * 1) Stable localStorage & IndexedDB persistence across portable .exe runs and upgrades.
 * 2) Full W3C Secure Context (WebCrypto AES-256-GCM works natively).
 * 3) Standard HTTPS CORS compatibility with DeepSeek API and GitHub Releases API.
 */
function startLocalAssetServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      let relPath = 'index.html';
      try {
        const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
        relPath = decodeURIComponent(reqUrl.pathname).replace(/^\/+/, '') || 'index.html';
      } catch {
        res.writeHead(400, {
          'Content-Type': 'text/plain; charset=utf-8',
          'X-Content-Type-Options': 'nosniff',
        });
        res.end('Bad Request');
        return;
      }

      const resolved = path.resolve(DIST_DIR, relPath);
      const isInsideDist = resolved === DIST_DIR || resolved.startsWith(DIST_DIR + path.sep);
      const safePath =
        isInsideDist &&
        fs.existsSync(resolved) &&
        fs.statSync(resolved).isFile()
          ? resolved
          : path.join(DIST_DIR, 'index.html');

      const ext = path.extname(safePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'no-referrer',
      });
      fs.createReadStream(safePath).pipe(res);
    });

    // Both listen attempts share one listener. Resolving with the requested
    // port after EADDRINUSE would open the other process's UI.
    server.once('listening', () => {
      const address = server.address();
      if (address && typeof address === 'object') resolve({ server, port: address.port });
      else reject(new Error('Unable to determine LeanPulse server address'));
    });
    server.once('error', (err) => {
      if (err.code !== 'EADDRINUSE') return reject(err);
      server.once('error', reject);
      server.listen(0, '127.0.0.1');
    });
    server.listen(PREFERRED_PORT, '127.0.0.1');
  });
}

// Keep user data strictly in a stable %APPDATA%\LeanPulse directory even for portable .exe
app.setName('LeanPulse');
app.setAppUserModelId(APP_ID);

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

let mainWindow = null;
let localServer = null;

async function createMainWindow() {
  const started = await startLocalAssetServer();
  localServer = started.server;

  const iconCandidate = path.resolve(__dirname, '../build/icon.ico');
  const win = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 920,
    minHeight: 620,
    title: `LeanPulse 轻律 v${pkgVersion} — 科学减脂与健康管理`,
    backgroundColor: '#1f1120',
    autoHideMenuBar: true,
    icon: fs.existsSync(iconCandidate) ? iconCandidate : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      additionalArguments: [`--lp-version=${pkgVersion}`],
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });

  const localOrigin = `http://127.0.0.1:${started.port}`;
  win.on('page-title-updated', (event) => event.preventDefault());
  if (started.port !== PREFERRED_PORT) {
    win.setTitle(`LeanPulse 轻律 v${pkgVersion} · 临时端口（原档案需释放 ${PREFERRED_PORT} 端口后重开）`);
  }

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//i.test(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, targetUrl) => {
    if (!targetUrl.startsWith(localOrigin + '/')) {
      event.preventDefault();
      if (/^https:\/\//i.test(targetUrl)) {
        void shell.openExternal(targetUrl);
      }
    }
  });

  await win.loadURL(`${localOrigin}/`);
  mainWindow = win;
}

ipcMain.on('lp:open-external', (_event, url) => {
  if (typeof url === 'string' && /^https:\/\//i.test(url)) {
    void shell.openExternal(url);
  }
});

app.on('second-instance', () => {
  if (mainWindow) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

if (gotLock) app.whenReady().then(() => {
  void createMainWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createMainWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (localServer) {
    localServer.close();
    localServer = null;
  }
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
