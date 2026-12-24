/**
 * Dual-layer Local-First Vault (localStorage + IndexedDB automatic mirror)
 * and AES-256-GCM Encrypted Cross-Device Backup (strictly excluding API keys).
 */

import { canGzip, gunzip, gzip } from './gzip.ts';
import { say } from './say.ts';

const IDB_NAME = 'LeanPulseVaultDB';
const IDB_VERSION = 1;
export const IDB_STORE = 'snapshots';
export const MAIN_SNAPSHOT_KEY = 'leanpulse-health-os-v2';

export interface VaultStatus {
  storageMode: 'local-only';
  persistedByOs: boolean | null;
  indexedDbReady: boolean;
  lastMirrorAt: string | null;
}

export interface EncryptedBackupEnvelope {
  format: 'leanpulse-encrypted-backup';
  version: 1 | 2;
  /** Version 2 only: the text was compressed before it was encrypted */
  compression?: 'gzip';
  algorithm: 'AES-GCM-256';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  createdAt: string;
  containsApiKey: false;
  saltBase64: string;
  ivBase64: string;
  ciphertextBase64: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function openVaultDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function mirrorSnapshotToIndexedDb(
  rawJson: string,
  key = MAIN_SNAPSHOT_KEY,
): Promise<boolean> {
  const db = await openVaultDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(
        {
          rawJson,
          updatedAt: new Date().toISOString(),
        },
        key,
      );
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function readSnapshotFromIndexedDb(
  key = MAIN_SNAPSHOT_KEY,
): Promise<{ rawJson: string; updatedAt: string } | null> {
  const db = await openVaultDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => {
        db.close();
        const val = req.result as { rawJson?: string; updatedAt?: string } | undefined;
        if (val?.rawJson) {
          resolve({ rawJson: val.rawJson, updatedAt: val.updatedAt || '' });
        } else {
          resolve(null);
        }
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function requestOsPersistentStorage(): Promise<boolean | null> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) return null;
  try {
    const already = await navigator.storage.persisted?.();
    if (already) return true;
    return await navigator.storage.persist();
  } catch {
    return null;
  }
}

export async function inspectVaultStatus(): Promise<VaultStatus> {
  const persistedByOs = await requestOsPersistentStorage();
  const mirrored = await readSnapshotFromIndexedDb();
  return {
    storageMode: 'local-only',
    persistedByOs,
    indexedDbReady: typeof indexedDB !== 'undefined',
    lastMirrorAt: mirrored?.updatedAt ?? null,
  };
}

/**
 * Strip any accidental secret/apiKey fields defensively before exporting.
 */
export function sanitizeExportJson(rawJson: string): string {
  const parsed = JSON.parse(rawJson) as Record<string, unknown>;
  delete parsed.apiKey;
  delete parsed.aiConfig;
  delete parsed.aiVisionConfig;
  return JSON.stringify(parsed);
}

async function deriveAesKey(passphrase: string, salt: Uint8Array, iterations: number) {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as unknown as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** Base64 of the ciphertext is 4/3 of the text, plus the few fields around it */
const envelopeBytes = (plainBytes: number) => Math.ceil(((plainBytes + 16) * 4) / 3) + 500;

/**
 * Encrypt a LeanPulse JSON backup with AES-256-GCM + PBKDF2-SHA256.
 * Strictly strips any API keys before encryption so backup files can be safely
 * transferred across Windows / Android / iPhone devices.
 *
 * `maxBytes` compresses first, but only when the plain envelope would not fit. Versions
 * before 3.1 cannot read a compressed one, so small vaults stay readable everywhere.
 */
export async function encryptBackupJson(
  plainJson: string,
  passphrase: string,
  { maxBytes = Infinity }: { maxBytes?: number } = {},
): Promise<string> {
  if (!passphrase || passphrase.trim().length < 4) {
    throw new Error(say('口令至少 4 位', 'Use a passphrase of at least 4 characters'));
  }
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error(say('这个浏览器不支持加密，换成 https 地址或安装版', 'This browser cannot encrypt here. Use the https address or the installed app'));
  }

  const sanitized = sanitizeExportJson(plainJson);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const iterations = 150000;
  const key = await deriveAesKey(passphrase, salt, iterations);

  const text = new TextEncoder().encode(sanitized);
  const squeeze = envelopeBytes(text.length) > maxBytes && canGzip();
  const encoded = squeeze ? await gzip(text) : text;
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    key,
    encoded as unknown as BufferSource,
  );

  const envelope: EncryptedBackupEnvelope = {
    format: 'leanpulse-encrypted-backup',
    version: squeeze ? 2 : 1,
    ...(squeeze ? { compression: 'gzip' as const } : {}),
    algorithm: 'AES-GCM-256',
    kdf: 'PBKDF2-SHA256',
    iterations,
    createdAt: new Date().toISOString(),
    containsApiKey: false,
    saltBase64: bytesToBase64(salt),
    ivBase64: bytesToBase64(iv),
    ciphertextBase64: bytesToBase64(new Uint8Array(encrypted)),
  };

  return JSON.stringify(envelope, null, 2);
}

export function isEncryptedBackupJson(raw: string): boolean {
  try {
    const parsed = JSON.parse(raw) as Partial<EncryptedBackupEnvelope>;
    return parsed?.format === 'leanpulse-encrypted-backup' && Boolean(parsed.ciphertextBase64);
  } catch {
    return false;
  }
}

export async function decryptBackupJson(
  rawEnvelope: string,
  passphrase: string,
): Promise<string> {
  const envelope = JSON.parse(rawEnvelope) as Partial<EncryptedBackupEnvelope>;
  if (
    envelope?.format !== 'leanpulse-encrypted-backup' ||
    !envelope.saltBase64 ||
    !envelope.ivBase64 ||
    !envelope.ciphertextBase64
  ) {
    throw new Error(say('这不是轻律的加密备份', 'This is not a LeanPulse encrypted backup'));
  }
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error(say('这个浏览器不支持解密', 'This browser cannot decrypt'));
  }

  const salt = base64ToBytes(envelope.saltBase64);
  const iv = base64ToBytes(envelope.ivBase64);
  const ciphertext = base64ToBytes(envelope.ciphertextBase64);
  const iterations = typeof envelope.iterations === 'number' ? envelope.iterations : 150000;
  const key = await deriveAesKey(passphrase, salt, iterations);

  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(
      await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: iv as unknown as BufferSource },
        key,
        ciphertext as unknown as BufferSource,
      ),
    );
  } catch {
    throw new Error(say('解密失败：口令不对，或者文件坏了', 'Could not decrypt: wrong passphrase or a damaged file'));
  }
  if (envelope.compression === 'gzip') {
    if (!canGzip()) throw new Error(say('这台设备的系统太旧，读不了压缩过的数据，先更新系统或浏览器', 'This system is too old to read compressed records. Update it first'));
    bytes = await gunzip(bytes);
  }
  return new TextDecoder().decode(bytes);
}
