import { describe, expect, it } from 'vitest';
import {
  checkForAppUpdate,
  compareSemver,
  parseGitHubReleasePayload,
} from '@/lib/appUpdater';

describe('appUpdater SemVer comparison & GitHub Release parsing', () => {
  it('compares semantic versions accurately with or without leading v', () => {
    expect(compareSemver('1.3.0', '1.4.0')).toBe(-1);
    expect(compareSemver('v1.3.0', '1.3.0')).toBe(0);
    expect(compareSemver('1.10.0', '1.9.9')).toBe(1);
    expect(compareSemver('2.0.0', '1.9.9')).toBe(1);
  });

  it('extracts Windows .exe, Android .apk, and iOS .ipa asset URLs from GitHub Release JSON', () => {
    const result = parseGitHubReleasePayload(
      {
        tag_name: 'v1.4.0',
        name: 'LeanPulse v1.4.0',
        body: '- 新增安卓与 Windows 更新支持',
        html_url: 'https://github.com/clm031102-source/leanpulse/releases/tag/v1.4.0',
        published_at: '2026-12-02T08:00:00Z',
        assets: [
          {
            name: 'LeanPulse-Windows-Portable.exe',
            size: 72 * 1024 * 1024,
            browser_download_url: 'https://example.com/LeanPulse-Windows-Portable.exe',
          },
          {
            name: 'LeanPulse-Android.apk',
            size: 4.5 * 1024 * 1024,
            browser_download_url: 'https://example.com/LeanPulse-Android.apk',
          },
          {
            name: 'LeanPulse-iOS-Unsigned.ipa',
            size: 1.3 * 1024 * 1024,
            browser_download_url: 'https://example.com/LeanPulse-iOS-Unsigned.ipa',
          },
        ],
      },
      '1.3.0',
    );

    expect(result.ok).toBe(true);
    expect(result.hasUpdate).toBe(true);
    expect(result.latestVersion).toBe('1.4.0');
    expect(result.assets.windowsExeUrl).toContain('.exe');
    expect(result.assets.androidApkUrl).toContain('.apk');
    expect(result.assets.iosIpaUrl).toContain('.ipa');
  });

  it('handles offline / network error gracefully without throwing', async () => {
    const failingFetch = () => Promise.reject(new Error('offline'));
    const res = await checkForAppUpdate('1.3.0', failingFetch as unknown as typeof fetch);
    expect(res.ok).toBe(false);
    expect(res.hasUpdate).toBe(false);
    expect(res.error).toContain('检查更新失败');
  });
});
