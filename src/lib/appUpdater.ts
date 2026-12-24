export type RuntimePlatform =
  | 'windows-exe'
  | 'android-apk'
  | 'ios-ipa'
  | 'ios-pwa'
  | 'web';

export interface ReleaseAssetLinks {
  windowsExeUrl: string | null;
  windowsExeSizeMb: string | null;
  androidApkUrl: string | null;
  androidApkSizeMb: string | null;
  iosIpaUrl: string | null;
  iosIpaSizeMb: string | null;
}

export interface UpdateCheckResult {
  ok: boolean;
  checkedAt: string;
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseTitle: string;
  releaseNotes: string;
  releaseUrl: string;
  publishedAt: string | null;
  assets: ReleaseAssetLinks;
  error?: string;
}

export const GITHUB_REPO = 'clm031102-source/leanpulse';
export const GITHUB_LATEST_RELEASE_API = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
export const GITHUB_RELEASES_PAGE = `https://github.com/${GITHUB_REPO}/releases/latest`;
export const LIVE_PWA_URL = 'https://clm031102-source.github.io/leanpulse/';

export const APP_VERSION: string =
  typeof __APP_VERSION__ !== 'undefined' && __APP_VERSION__ ? __APP_VERSION__ : '3.0.0';

export function detectRuntimePlatform(): RuntimePlatform {
  if (typeof window === 'undefined') return 'web';
  if (window.__LEANPULSE_DESKTOP__?.platform === 'windows-exe') {
    return 'windows-exe';
  }
  const capPlatform = window.Capacitor?.getPlatform?.();
  if (capPlatform === 'android') return 'android-apk';
  if (capPlatform === 'ios') return 'ios-ipa';

  const ua = navigator.userAgent || '';
  if (/Electron/i.test(ua)) return 'windows-exe';
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true;
  if (isIos && isStandalone) return 'ios-pwa';
  return 'web';
}

export function getPlatformLabelZh(platform: RuntimePlatform): string {
  switch (platform) {
    case 'windows-exe':
      return 'Windows 桌面端 (.exe)';
    case 'android-apk':
      return 'Android 原生端 (.apk)';
    case 'ios-ipa':
      return 'iPhone 原生端 (.ipa)';
    case 'ios-pwa':
      return 'iPhone 桌面 App';
    default:
      return 'Web / 离线 PWA 版';
  }
}

export function normalizeSemver(raw: string): [number, number, number] {
  const clean = raw.trim().replace(/^v/i, '').split('-')[0];
  const parts = clean.split('.').map((p) => Number.parseInt(p, 10));
  return [
    Number.isFinite(parts[0]) ? parts[0] : 0,
    Number.isFinite(parts[1]) ? parts[1] : 0,
    Number.isFinite(parts[2]) ? parts[2] : 0,
  ];
}

/**
 * Returns -1 if a < b, 0 if equal, 1 if a > b.
 */
export function compareSemver(a: string, b: string): -1 | 0 | 1 {
  const va = normalizeSemver(a);
  const vb = normalizeSemver(b);
  for (let i = 0; i < 3; i++) {
    if (va[i] < vb[i]) return -1;
    if (va[i] > vb[i]) return 1;
  }
  return 0;
}

interface GitHubReleaseAsset {
  name?: string;
  size?: number;
  browser_download_url?: string;
}

interface GitHubReleasePayload {
  tag_name?: string;
  name?: string;
  body?: string;
  html_url?: string;
  published_at?: string;
  assets?: GitHubReleaseAsset[];
}

function formatSizeMb(bytes?: number): string | null {
  if (!bytes || !Number.isFinite(bytes)) return null;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function parseGitHubReleasePayload(
  payload: GitHubReleasePayload,
  currentVersion = APP_VERSION,
): UpdateCheckResult {
  const latestVersion = (payload.tag_name || currentVersion).replace(/^v/i, '');
  const assetsList = Array.isArray(payload.assets) ? payload.assets : [];

  const exeAsset = assetsList.find((a) => /\.exe$/i.test(a.name || ''));
  const apkAsset = assetsList.find((a) => /\.apk$/i.test(a.name || ''));
  const ipaAsset = assetsList.find((a) => /\.ipa$/i.test(a.name || ''));

  return {
    ok: true,
    checkedAt: new Date().toISOString(),
    currentVersion,
    latestVersion,
    hasUpdate: compareSemver(currentVersion, latestVersion) < 0,
    releaseTitle: payload.name || `v${latestVersion}`,
    releaseNotes: (payload.body || '').trim(),
    releaseUrl: payload.html_url || GITHUB_RELEASES_PAGE,
    publishedAt: payload.published_at || null,
    assets: {
      windowsExeUrl: exeAsset?.browser_download_url || null,
      windowsExeSizeMb: formatSizeMb(exeAsset?.size),
      androidApkUrl: apkAsset?.browser_download_url || null,
      androidApkSizeMb: formatSizeMb(apkAsset?.size),
      iosIpaUrl: ipaAsset?.browser_download_url || null,
      iosIpaSizeMb: formatSizeMb(ipaAsset?.size),
    },
  };
}

export async function checkForAppUpdate(
  currentVersion = APP_VERSION,
  fetchImpl: typeof fetch = fetch,
): Promise<UpdateCheckResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetchImpl(GITHUB_LATEST_RELEASE_API, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`GitHub API 返回 HTTP ${res.status}`);
    }
    const payload = (await res.json()) as GitHubReleasePayload;
    return parseGitHubReleasePayload(payload, currentVersion);
  } catch (err) {
    return {
      ok: false,
      checkedAt: new Date().toISOString(),
      currentVersion,
      latestVersion: currentVersion,
      hasUpdate: false,
      releaseTitle: `v${currentVersion}`,
      releaseNotes: '',
      releaseUrl: GITHUB_RELEASES_PAGE,
      publishedAt: null,
      assets: {
        windowsExeUrl: null,
        windowsExeSizeMb: null,
        androidApkUrl: null,
        androidApkSizeMb: null,
        iosIpaUrl: null,
        iosIpaSizeMb: null,
      },
      error:
        err instanceof Error
          ? `检查更新失败（${err.message}），可直接点开 GitHub Releases 查看`
          : '网络连接超时，请稍后再试',
    };
  } finally {
    clearTimeout(timer);
  }
}

export function openExternalLink(url: string): void {
  if (typeof window === 'undefined') return;
  if (window.__LEANPULSE_DESKTOP__?.openExternal) {
    window.__LEANPULSE_DESKTOP__.openExternal(url);
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

/** A reload always asks the network first. The files for offline use are kept, or the next start without a network is blank. */
export async function applyPwaReloadUpdate(): Promise<void> {
  try {
    const regs = (await navigator.serviceWorker?.getRegistrations()) ?? [];
    await Promise.race([Promise.all(regs.map((r) => r.update())), new Promise((done) => setTimeout(done, 5000))]);
  } catch {
    // The reload alone brings the new version too
  }
  window.location.reload();
}
