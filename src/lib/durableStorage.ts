/**
 * Dual-layer Local-First Vault (localStorage + IndexedDB automatic mirror)
 * and AES-256-GCM Encrypted Cross-Device Backup (strictly excluding API keys).
 */

const IDB_NAME = 'LeanPulseVaultDB';
const IDB_VERSION = 1;
const IDB_STORE = 'snapshots';
const MAIN_SNAPSHOT_KEY = 'leanpulse-health-os-v2';

export interface VaultStatus {
  storageMode: 'local-only';
  persistedByOs: boolean | null;
  indexedDbReady: boolean;
  lastMirrorAt: string | null;
}

export interface EncryptedBackupEnvelope {
  format: 'leanpulse-encrypted-backup';
  version: 1;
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

function openVaultDb(): Promise<IDBDatabase | null> {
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
 * Restore localStorage from IndexedDB mirror if localStorage was accidentally cleared
 * (e.g. iOS Safari cache sweep), BEFORE Zustand hydrates.
 */
export async function bootstrapLocalVaultRecovery(): Promise<boolean> {
  void requestOsPersistentStorage();
  try {
    const current = window.localStorage.getItem(MAIN_SNAPSHOT_KEY);
    if (current && current.length > 50) {
      // Refresh mirror asynchronously so IndexedDB is always up to date
      void mirrorSnapshotToIndexedDb(current);
      return false;
    }
    const mirrored = await readSnapshotFromIndexedDb();
    if (mirrored?.rawJson) {
      window.localStorage.setItem(MAIN_SNAPSHOT_KEY, mirrored.rawJson);
      return true;
    }
  } catch {
    // ignore restricted storage contexts
  }
  return false;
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

/**
 * Encrypt a LeanPulse JSON backup with AES-256-GCM + PBKDF2-SHA256.
 * Strictly strips any API keys before encryption so backup files can be safely
 * transferred across Windows / Android / iPhone devices.
 */
export async function encryptBackupJson(
  plainJson: string,
  passphrase: string,
): Promise<string> {
  if (!passphrase || passphrase.trim().length < 4) {
    throw new Error('加密口令至少需要 4 位字符');
  }
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('当前环境不支持 WebCrypto 加密，请使用 HTTPS 或原生桌面/手机版');
  }

  const sanitized = sanitizeExportJson(plainJson);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const iterations = 150000;
  const key = await deriveAesKey(passphrase, salt, iterations);

  const encoded = new TextEncoder().encode(sanitized);
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    key,
    encoded,
  );

  const envelope: EncryptedBackupEnvelope = {
    format: 'leanpulse-encrypted-backup',
    version: 1,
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
    throw new Error('不是有效的 LeanPulse 加密备份文件');
  }
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error('当前环境不支持 WebCrypto 解密');
  }

  const salt = base64ToBytes(envelope.saltBase64);
  const iv = base64ToBytes(envelope.ivBase64);
  const ciphertext = base64ToBytes(envelope.ciphertextBase64);
  const iterations = typeof envelope.iterations === 'number' ? envelope.iterations : 150000;
  const key = await deriveAesKey(passphrase, salt, iterations);

  try {
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: iv as unknown as BufferSource },
      key,
      ciphertext as unknown as BufferSource,
    );
    return new TextDecoder().decode(decrypted);
  } catch {
    throw new Error('解密失败：口令不正确或备份文件已损坏');
  }
}
