import { describe, expect, it, beforeEach } from 'vitest';
import {
  decryptBackupJson,
  encryptBackupJson,
  isEncryptedBackupJson,
  sanitizeExportJson,
} from '@/lib/durableStorage';
import { AI_CONFIG_STORAGE_KEY, AI_SESSION_KEY_STORAGE_KEY } from '@/lib/aiKey';
import {
  clearStoredApiKey,
  loadAiConfig,
  maskApiKey,
  saveAiConfig,
} from '@/lib/aiScreenshotImport';
import { useHealthStore } from '@/store/useHealthStore';

describe('durableStorage & API key anti-leak guarantees', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });

  it('encrypts and decrypts backup JSON with AES-256-GCM and rejects wrong passphrase', async () => {
    const sample = JSON.stringify({
      version: 2,
      profile: { name: '测试用户', targetWeightKg: 70 },
      foodLogs: [{ id: 'f1', name: '鸡胸肉丸', calories: 249 }],
      apiKey: 'sk-should-never-be-exported-99999',
    });

    const encrypted = await encryptBackupJson(sample, 'MySafePass2026');
    expect(isEncryptedBackupJson(encrypted)).toBe(true);
    // Ciphertext envelope must NEVER leak raw secret or plaintext food name
    expect(encrypted).not.toContain('sk-should-never-be-exported-99999');
    expect(encrypted).not.toContain('鸡胸肉丸');

    const decrypted = await decryptBackupJson(encrypted, 'MySafePass2026');
    const parsed = JSON.parse(decrypted) as Record<string, unknown>;
    expect(parsed.apiKey).toBeUndefined();
    expect(decrypted).toContain('鸡胸肉丸');

    await expect(decryptBackupJson(encrypted, 'WrongPass123')).rejects.toThrow('解密失败');
  });

  it('compresses only what would not fit, and reads both kinds back', async () => {
    const big = JSON.stringify({ profile: { name: '我' }, foodLogs: Array.from({ length: 4000 }, (_, i) => ({ id: `fl-${i}`, name: '香煎鸡胸肉', calories: 200 })) });
    const plain = await encryptBackupJson(big, 'MySafePass2026');
    expect(JSON.parse(plain)).toMatchObject({ version: 1 });
    expect(JSON.parse(plain).compression).toBeUndefined();

    const packed = await encryptBackupJson(big, 'MySafePass2026', { maxBytes: 50_000 });
    expect(JSON.parse(packed)).toMatchObject({ version: 2, compression: 'gzip' });
    expect(packed.length).toBeLessThan(plain.length / 5);
    expect(await decryptBackupJson(packed, 'MySafePass2026')).toBe(big);
    await expect(decryptBackupJson(packed, 'WrongPass123')).rejects.toThrow('解密失败');
  });

  it('sanitizeExportJson strips any accidental secret fields and store backup excludes API keys', () => {
    const fakeSecret = 'sk-deepseek-ultra-secret-12345678';
    saveAiConfig({
      providerId: 'deepseek',
      baseUrl: 'https://api.deepseek.com/v1',
      model: 'deepseek-flash',
      apiKey: fakeSecret,
      sessionOnly: false,
    });

    const exported = useHealthStore.getState().exportJsonBackup();
    expect(exported).not.toContain(fakeSecret);

    const sanitized = sanitizeExportJson(
      JSON.stringify({ profile: { name: 'A' }, apiKey: fakeSecret, aiConfig: { apiKey: fakeSecret } }),
    );
    expect(sanitized).not.toContain(fakeSecret);
  });

  it('sessionOnly mode keeps API key out of localStorage and clearStoredApiKey scrubs both storages', () => {
    const secret = 'sk-ephemeral-session-98765432';
    saveAiConfig({
      providerId: 'deepseek',
      baseUrl: 'https://api.deepseek.com/v1',
      model: 'deepseek-flash',
      apiKey: secret,
      sessionOnly: true,
    });

    const rawLocal = window.localStorage.getItem(AI_CONFIG_STORAGE_KEY) || '';
    expect(rawLocal).not.toContain(secret);
    expect(window.sessionStorage.getItem(AI_SESSION_KEY_STORAGE_KEY)).toBe(secret);
    expect(loadAiConfig().apiKey).toBe(secret);
    expect(maskApiKey(secret)).toBe('sk-e••••5432');

    clearStoredApiKey();
    expect(loadAiConfig().apiKey).toBe('');
    expect(window.sessionStorage.getItem(AI_SESSION_KEY_STORAGE_KEY)).toBeNull();
  });
});
