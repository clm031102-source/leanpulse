const { contextBridge, ipcRenderer } = require('electron');

let appVersion = '1.3.0';
try {
  // Read version injected via additionalArguments if present
  const arg = process.argv.find((a) => a.startsWith('--lp-version='));
  if (arg) appVersion = arg.slice('--lp-version='.length);
} catch {
  // fallback
}

contextBridge.exposeInMainWorld('__LEANPULSE_DESKTOP__', {
  platform: 'windows-exe',
  version: appVersion,
  openExternal: (url) => {
    if (typeof url === 'string' && /^https:\/\//i.test(url)) {
      ipcRenderer.send('lp:open-external', url);
    }
  },
});
