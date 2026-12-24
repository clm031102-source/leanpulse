import type { HealthDataState } from '@/types/health';
import { say } from '@/lib/say';
import {
  decryptBackupJson,
  encryptBackupJson,
  sanitizeExportJson,
  type EncryptedBackupEnvelope,
} from '@/lib/durableStorage';

export const DEFAULT_CLOUD_SYNC_URL =
  (typeof import.meta !== 'undefined' &&
    (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_CLOUD_SYNC_URL) ||
  'https://leanpulse.equilibrium1208.com';

export const CLOUD_SYNC_CONFIG_KEY = 'leanpulse-cloud-sync-config-v1';
export const CLOUD_SYNC_SESSION_PASS_KEY = 'leanpulse-cloud-sync-session-pass-v1';

const PBKDF2_ITERATIONS = 150_000;
const TOMBSTONE_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;

/** The server refuses bodies over 950,000 bytes. Leave room for the revision and device name. */
const MAX_ENVELOPE_BYTES = 930_000;

export interface CloudSyncConfig {
  enabled: boolean;
  serverUrl: string;
  namespace: string;
  passphrase: string;
  rememberPassphrase: boolean;
  deviceName: string;
  lastSyncedRev: number;
  lastSyncedAt: string | null;
  lastSyncedBy: string | null;
  /**
   * `updatedAt` of the records the cloud is known to have. If the app is closed before an
   * edit is uploaded, this is how the next start knows there is something left to send.
   */
  syncedUpdatedAt?: number;
}

/** Whether this device has records the cloud has not confirmed */
export function hasUnsentRecords(cfg: CloudSyncConfig, state: HealthDataState): boolean {
  return !state.preferences?.showDemoBanner && (state.updatedAt ?? 0) !== cfg.syncedUpdatedAt;
}

export interface DerivedVaultCredentials {
  vaultId: string;
  authProof: string;
}

export type CloudSyncRuntimeStatus =
  | 'off'
  | 'idle'
  | 'syncing'
  | 'synced'
  | 'error'
  | 'offline';

export interface CloudPullResult {
  status: 'ok' | 'unchanged' | 'not_found';
  rev: number;
  updatedAt?: string;
  updatedBy?: string;
  state?: HealthDataState;
}

export interface CloudPushResult {
  status: 'ok' | 'conflict';
  rev: number;
  updatedAt: string;
  updatedBy: string;
  remoteState?: HealthDataState;
}

export interface CloudSyncOutcome {
  ok: boolean;
  action: 'pulled' | 'pushed' | 'merged' | 'unchanged' | 'blocked_demo' | 'error';
  rev: number;
  updatedAt: string | null;
  updatedBy: string | null;
  nextState?: HealthDataState;
  message: string;
}

export function detectDefaultDeviceName(): string {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return 'LeanPulse CLI';
  }
  const win = window as Window & { leanpulseDesktop?: { platform?: string } };
  if (win.leanpulseDesktop) {
    return win.leanpulseDesktop.platform === 'darwin' ? say('macOS 桌面端', 'Mac app') : say('Windows 桌面端', 'Windows app');
  }
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iPhone';
  if (/Android/i.test(ua)) return say('Android 手机', 'Android phone');
  if (/Windows/i.test(ua)) return say('Windows 网页版', 'Windows browser');
  if (/Mac/i.test(ua)) return say('Mac 网页版', 'Mac browser');
  return say('网页版', 'Browser');
}

export function normalizeServerUrl(url: string): string {
  const trimmed = url.trim().replace(/\/+$/, '');
  return trimmed || DEFAULT_CLOUD_SYNC_URL;
}

export function loadCloudSyncConfig(): CloudSyncConfig {
  const fallback: CloudSyncConfig = {
    enabled: false,
    serverUrl: DEFAULT_CLOUD_SYNC_URL,
    namespace: 'default',
    passphrase: '',
    rememberPassphrase: true,
    deviceName: detectDefaultDeviceName(),
    lastSyncedRev: 0,
    lastSyncedAt: null,
    lastSyncedBy: null,
  };
  if (typeof window === 'undefined') return fallback;

  let sessionPass = '';
  try {
    sessionPass = window.sessionStorage.getItem(CLOUD_SYNC_SESSION_PASS_KEY) || '';
  } catch {
    // ignore restricted storage
  }

  try {
    const raw = window.localStorage.getItem(CLOUD_SYNC_CONFIG_KEY);
    if (!raw) return { ...fallback, passphrase: sessionPass };
    const parsed = JSON.parse(raw) as Partial<CloudSyncConfig>;
    const rememberPassphrase = parsed.rememberPassphrase !== false;
    return {
      enabled: Boolean(parsed.enabled),
      serverUrl: normalizeServerUrl(parsed.serverUrl || DEFAULT_CLOUD_SYNC_URL),
      namespace: (parsed.namespace || 'default').trim() || 'default',
      rememberPassphrase,
      passphrase: rememberPassphrase
        ? parsed.passphrase || sessionPass || ''
        : sessionPass || '',
      deviceName: (parsed.deviceName || '').trim() || detectDefaultDeviceName(),
      lastSyncedRev: typeof parsed.lastSyncedRev === 'number' ? parsed.lastSyncedRev : 0,
      lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null,
      lastSyncedBy: typeof parsed.lastSyncedBy === 'string' ? parsed.lastSyncedBy : null,
      syncedUpdatedAt: typeof parsed.syncedUpdatedAt === 'number' ? parsed.syncedUpdatedAt : undefined,
    };
  } catch {
    return { ...fallback, passphrase: sessionPass };
  }
}

export function saveCloudSyncConfig(cfg: CloudSyncConfig): void {
  if (typeof window === 'undefined') return;
  const clean: CloudSyncConfig = {
    ...cfg,
    serverUrl: normalizeServerUrl(cfg.serverUrl),
    namespace: cfg.namespace.trim() || 'default',
    passphrase: cfg.passphrase.trim(),
    deviceName: cfg.deviceName.trim() || detectDefaultDeviceName(),
  };

  try {
    const previousPass = window.sessionStorage.getItem(CLOUD_SYNC_SESSION_PASS_KEY);
    if (!clean.rememberPassphrase && clean.passphrase) {
      window.sessionStorage.setItem(CLOUD_SYNC_SESSION_PASS_KEY, clean.passphrase);
    } else {
      window.sessionStorage.removeItem(CLOUD_SYNC_SESSION_PASS_KEY);
    }
    try {
      const persisted = clean.rememberPassphrase ? clean : { ...clean, passphrase: '' };
      window.localStorage.setItem(CLOUD_SYNC_CONFIG_KEY, JSON.stringify(persisted));
    } catch {
      // Never pair a new session passphrase with the previous vault's server and revision.
      if (previousPass === null) window.sessionStorage.removeItem(CLOUD_SYNC_SESSION_PASS_KEY);
      else window.sessionStorage.setItem(CLOUD_SYNC_SESSION_PASS_KEY, previousPass);
    }
  } catch {
    // Restricted storage. The settings page checks the result before starting sync.
  }
}

export function clearCloudSyncPassphrase(): CloudSyncConfig {
  const current = loadCloudSyncConfig();
  const next: CloudSyncConfig = {
    ...current,
    enabled: false,
    passphrase: '',
    lastSyncedRev: 0,
    lastSyncedAt: null,
    lastSyncedBy: null,
    syncedUpdatedAt: undefined,
  };
  saveCloudSyncConfig(next);
  try {
    window.sessionStorage.removeItem(CLOUD_SYNC_SESSION_PASS_KEY);
  } catch {
    // ignore
  }
  return next;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function derivePbkdf2Hex(
  passphrase: string,
  saltLabel: string,
  iterations = PBKDF2_ITERATIONS,
): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    throw new Error(say('这个浏览器不支持加密，同步用不了', 'This browser cannot encrypt, so sync is unavailable'));
  }
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: enc.encode(saltLabel),
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );
  return bytesToHex(new Uint8Array(bits));
}

/** Last credentials worked out. Polling every 45 s must not run 300,000 hash rounds each time. */
let derived: { key: string; result: Promise<DerivedVaultCredentials> } | null = null;

/**
 * Derive domain-separated vaultId and authProof purely on the client.
 * Neither the passphrase nor plaintext data is ever transmitted to the server.
 */
export async function deriveVaultCredentials(
  passphrase: string,
  namespace = 'default',
): Promise<DerivedVaultCredentials> {
  const cleanPass = passphrase.trim();
  if (cleanPass.length < 4) {
    throw new Error(say('同步口令至少 4 位', 'The sync passphrase needs at least 4 characters'));
  }
  const cleanNs = (namespace.trim() || 'default').toLowerCase();
  const key = `${cleanNs}\n${cleanPass}`;
  if (derived?.key !== key) {
    const result = Promise.all([
      derivePbkdf2Hex(cleanPass, `leanpulse-vault-id-v1:${cleanNs}`),
      derivePbkdf2Hex(cleanPass, `leanpulse-vault-auth-v1:${cleanNs}`),
    ]).then(([vaultId, authProof]) => ({ vaultId, authProof }));
    derived = { key, result };
    result.catch(() => {
      if (derived?.result === result) derived = null;
    });
  }
  return derived.result;
}

function pruneTombstones(
  a?: Record<string, number>,
  b?: Record<string, number>,
  nowMs = Date.now(),
): Record<string, number> {
  const merged: Record<string, number> = {};
  const cutoff = nowMs - TOMBSTONE_RETENTION_MS;
  for (const src of [a, b]) {
    if (!src) continue;
    for (const [id, ts] of Object.entries(src)) {
      if (typeof ts === 'number' && ts >= cutoff) {
        merged[id] = Math.max(merged[id] ?? 0, ts);
      }
    }
  }
  return merged;
}

/** When a record last changed. Records from before 3.1 only know when they were made. */
const editTime = (x: { timestamp?: number; updatedAt?: number }) => x.updatedAt ?? x.timestamp ?? 0;

function mergeById<T extends { id: string }>(
  localItems: T[],
  remoteItems: T[],
  deletedIds: Record<string, number>,
  getTs: (item: T) => number,
  prefer: 'local' | 'remote',
): T[] {
  const byId = new Map<string, { item: T; ts: number; source: 'local' | 'remote' }>();

  const consider = (item: T, source: 'local' | 'remote') => {
    const ts = getTs(item);
    const delTs = deletedIds[item.id];
    if (typeof delTs === 'number' && delTs >= ts) {
      return;
    }
    const existing = byId.get(item.id);
    if (!existing) {
      byId.set(item.id, { item, ts, source });
      return;
    }
    if (ts > existing.ts || (ts === existing.ts && source === prefer)) {
      byId.set(item.id, { item, ts, source });
    }
  };

  for (const item of remoteItems) consider(item, 'remote');
  for (const item of localItems) consider(item, 'local');

  return Array.from(byId.values()).map((entry) => entry.item);
}

/** One record per day. The one written later wins; without times, the newer device's. */
function mergeByDate<T extends { id: string; date: string; updatedAt?: number }>(
  localItems: T[],
  remoteItems: T[],
  deletedIds: Record<string, number>,
  prefer: 'local' | 'remote',
): T[] {
  const byDate = new Map<string, T>();
  const first = prefer === 'local' ? remoteItems : localItems;
  const second = prefer === 'local' ? localItems : remoteItems;

  for (const item of [...first, ...second]) {
    const at = item.updatedAt ?? 0;
    if (deletedIds[item.id] && deletedIds[item.id] >= at) continue;
    const other = byDate.get(item.date);
    if (!other || at >= (other.updatedAt ?? 0)) byDate.set(item.date, item);
  }
  return Array.from(byDate.values()).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

function dedupeStrings(a: string[], b: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of [...a, ...b]) {
    if (!seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

/**
 * Smart multi-device union merge with:
 * 1) Demo-data replacement guard (fresh devices never pollute real cloud data)
 * 2) Record-level union by ID with deletion tombstones
 * 3) Preservation of device-local UI preferences (theme, locale, weightUnit)
 */
export function mergeHealthStates(
  local: HealthDataState,
  remote: HealthDataState,
  options: { preferProfile?: 'local' | 'remote'; nowMs?: number } = {},
): HealthDataState {
  const nowMs = options.nowMs ?? Date.now();
  const localIsDemo = Boolean(local.preferences?.showDemoBanner);
  const remoteIsDemo = Boolean(remote.preferences?.showDemoBanner);

  // Guard: fresh device still on demo data immediately adopts real cloud data
  if (localIsDemo && !remoteIsDemo) {
    return {
      ...remote,
      preferences: {
        ...remote.preferences,
        theme: local.preferences.theme,
        locale: local.preferences.locale,
        weightUnit: local.preferences.weightUnit,
        showDemoBanner: false,
      },
      deletedIds: pruneTombstones(remote.deletedIds, undefined, nowMs),
      updatedAt: Math.max(remote.updatedAt ?? 0, nowMs),
    };
  }

  const localUpdated = local.updatedAt ?? 0;
  const remoteUpdated = remote.updatedAt ?? 0;
  const prefer: 'local' | 'remote' =
    options.preferProfile ?? (localUpdated >= remoteUpdated ? 'local' : 'remote');

  const deletedIds = pruneTombstones(local.deletedIds, remote.deletedIds, nowMs);

  const foodLogs = mergeById(
    local.foodLogs ?? [],
    remote.foodLogs ?? [],
    deletedIds,
    editTime,
    prefer,
  ).sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0));

  const exerciseLogs = mergeById(
    local.exerciseLogs ?? [],
    remote.exerciseLogs ?? [],
    deletedIds,
    editTime,
    prefer,
  ).sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0));

  const weightLogs = mergeById(
    local.weightLogs ?? [],
    remote.weightLogs ?? [],
    deletedIds,
    (w) => w.updatedAt ?? w.createdAt ?? 0,
    prefer,
  ).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.createdAt ?? 0) - (b.createdAt ?? 0)));

  const waterLogs = mergeById(
    local.waterLogs ?? [],
    remote.waterLogs ?? [],
    deletedIds,
    editTime,
    prefer,
  ).sort((a, b) => (a.timestamp ?? 0) - (b.timestamp ?? 0));

  const customFoods = mergeById(
    local.customFoods ?? [],
    remote.customFoods ?? [],
    deletedIds,
    (x) => x.updatedAt ?? 1,
    prefer,
  );

  const mealTemplates = mergeById(
    local.mealTemplates ?? [],
    remote.mealTemplates ?? [],
    deletedIds,
    (x) => x.updatedAt ?? 1,
    prefer,
  );

  const habits = mergeById(
    local.habits ?? [],
    remote.habits ?? [],
    deletedIds,
    (x) => x.updatedAt ?? 1,
    prefer,
  );

  const fastingSessions = mergeById(
    local.fastingSessions ?? [],
    remote.fastingSessions ?? [],
    deletedIds,
    // Undo may re-open a fast. Older clients only have the start/end timestamps.
    (f) => f.updatedAt ?? f.endAt ?? f.startAt ?? 0,
    prefer,
  ).sort((a, b) => a.startAt - b.startAt);

  const checkInHistory = mergeById(
    local.checkInHistory ?? [],
    remote.checkInHistory ?? [],
    deletedIds,
    (x) => x.updatedAt ?? 1,
    prefer,
  ).sort((a, b) => (a.date > b.date ? -1 : a.date < b.date ? 1 : 0));

  const bodyMeasurements = mergeByDate(
    local.bodyMeasurements ?? [],
    remote.bodyMeasurements ?? [],
    deletedIds,
    prefer,
  );

  const sleepLogs = mergeByDate(
    local.sleepLogs ?? [],
    remote.sleepLogs ?? [],
    deletedIds,
    prefer,
  );

  const dailySteps: Record<string, number> = { ...(remote.dailySteps ?? {}) };
  for (const [date, steps] of Object.entries(local.dailySteps ?? {})) {
    dailySteps[date] = Math.max(dailySteps[date] ?? 0, steps);
  }

  const habitCheckIns: Record<string, string[]> = {};
  const allHabitDates = new Set([
    ...Object.keys(remote.habitCheckIns ?? {}),
    ...Object.keys(local.habitCheckIns ?? {}),
  ]);
  for (const date of allHabitDates) {
    const l = local.habitCheckIns?.[date];
    const r = remote.habitCheckIns?.[date];
    if (l && r) {
      habitCheckIns[date] = prefer === 'local' ? dedupeStrings(l, []) : dedupeStrings(r, []);
      // If one side has entries and the other is completely empty while remote/local were both initialized fresh, preserve checked entries
      if (habitCheckIns[date].length === 0 && (l.length > 0 || r.length > 0)) {
        habitCheckIns[date] = dedupeStrings(l, r);
      }
    } else {
      habitCheckIns[date] = dedupeStrings(l ?? [], r ?? []);
    }
  }

  return {
    version: Math.max(local.version ?? 1, remote.version ?? 1),
    profile: prefer === 'local' ? { ...local.profile } : { ...remote.profile },
    preferences: {
      theme: local.preferences?.theme ?? remote.preferences?.theme ?? 'dark',
      locale: local.preferences?.locale ?? remote.preferences?.locale ?? 'zh',
      weightUnit: local.preferences?.weightUnit ?? remote.preferences?.weightUnit ?? 'kg',
      showDemoBanner: false,
    },
    favoriteFoodIds: dedupeStrings(
      prefer === 'local' ? (local.favoriteFoodIds ?? []) : (remote.favoriteFoodIds ?? []),
      prefer === 'local' ? (remote.favoriteFoodIds ?? []) : (local.favoriteFoodIds ?? []),
    ).filter((id) => !deletedIds[id] || customFoods.some((f) => f.id === id)),
    customFoods,
    mealTemplates,
    foodLogs,
    weightLogs,
    bodyMeasurements,
    waterLogs,
    exerciseLogs,
    sleepLogs,
    dailySteps,
    habits,
    habitCheckIns,
    streakFreezeDates: dedupeStrings(local.streakFreezeDates ?? [], remote.streakFreezeDates ?? []),
    fastingSessions,
    checkInHistory,
    commandPaletteConfig:
      prefer === 'local'
        ? (local.commandPaletteConfig ?? remote.commandPaletteConfig)
        : (remote.commandPaletteConfig ?? local.commandPaletteConfig),
    deletedIds,
    updatedAt: Math.max(localUpdated, remoteUpdated, nowMs),
  };
}

export function statesSemanticallyEqual(a: HealthDataState, b: HealthDataState): boolean {
  const strip = (s: HealthDataState) => {
    const copy = { ...s };
    delete copy.updatedAt;
    return JSON.stringify(copy);
  };
  return strip(a) === strip(b);
}

export async function checkCloudSyncHealth(
  serverUrl = DEFAULT_CLOUD_SYNC_URL,
  fetchImpl: typeof fetch = fetch,
): Promise<{ ok: boolean; service?: string; error?: string }> {
  try {
    const res = await fetchImpl(`${normalizeServerUrl(serverUrl)}/health`, {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    const data = (await res.json()) as { ok?: boolean; service?: string };
    return { ok: Boolean(data.ok), service: data.service };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : say('网络不通', 'no network') };
  }
}

export async function pullCloudVault(
  config: Pick<CloudSyncConfig, 'serverUrl' | 'namespace' | 'passphrase'>,
  sinceRev?: number,
  fetchImpl: typeof fetch = fetch,
): Promise<CloudPullResult> {
  const { vaultId, authProof } = await deriveVaultCredentials(config.passphrase, config.namespace);
  const query = typeof sinceRev === 'number' && sinceRev > 0 ? `?sinceRev=${sinceRev}` : '';
  const url = `${normalizeServerUrl(config.serverUrl)}/v1/vault/${vaultId}${query}`;

  const res = await fetchImpl(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${authProof}`,
    },
    cache: 'no-store',
  });

  if (res.status === 404) {
    return { status: 'not_found', rev: 0 };
  }
  if (res.status === 401) {
    throw new Error(say('口令对不上，检查一下有没有输错', 'That passphrase does not match. Check it for typos'));
  }
  if (res.status === 429) {
    const body = (await res.json().catch(() => ({}))) as { retryAfterSec?: number };
    throw new Error(say(`试得太频繁了，${body.retryAfterSec ?? 60} 秒后再来`, `Too many tries. Wait ${body.retryAfterSec ?? 60} seconds`));
  }
  if (!res.ok) {
    throw new Error(say(`服务器没给数据（${res.status}）`, `The server did not answer (${res.status})`));
  }

  const data = (await res.json()) as {
    ok: boolean;
    unchanged?: boolean;
    rev: number;
    updatedAt?: string;
    updatedBy?: string;
    envelope?: EncryptedBackupEnvelope;
  };

  if (data.unchanged) {
    return {
      status: 'unchanged',
      rev: data.rev,
      updatedAt: data.updatedAt,
      updatedBy: data.updatedBy,
    };
  }

  if (!data.envelope) {
    throw new Error(say('服务器返回的是空的', 'The server sent nothing back'));
  }

  const decryptedRaw = await decryptBackupJson(JSON.stringify(data.envelope), config.passphrase.trim());
  const parsed = JSON.parse(decryptedRaw) as HealthDataState;
  if (!parsed || !parsed.profile || !Array.isArray(parsed.foodLogs)) {
    throw new Error(say('云端那份数据不完整', 'The cloud copy is incomplete'));
  }

  return {
    status: 'ok',
    rev: data.rev,
    updatedAt: data.updatedAt,
    updatedBy: data.updatedBy,
    state: parsed,
  };
}

export async function pushCloudVault(
  config: Pick<CloudSyncConfig, 'serverUrl' | 'namespace' | 'passphrase' | 'deviceName'>,
  state: HealthDataState,
  baseRev: number,
  fetchImpl: typeof fetch = fetch,
): Promise<CloudPushResult> {
  const { vaultId, authProof } = await deriveVaultCredentials(config.passphrase, config.namespace);
  const sanitized = sanitizeExportJson(JSON.stringify(state));
  const envelopeStr = await encryptBackupJson(sanitized, config.passphrase.trim(), { maxBytes: MAX_ENVELOPE_BYTES });
  const envelope = JSON.parse(envelopeStr) as EncryptedBackupEnvelope;

  const url = `${normalizeServerUrl(config.serverUrl)}/v1/vault/${vaultId}`;
  const res = await fetchImpl(url, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authProof}`,
    },
    body: JSON.stringify({
      baseRev,
      updatedBy: config.deviceName || detectDefaultDeviceName(),
      envelope,
    }),
  });

  if (res.status === 409) {
    const conflictBody = (await res.json()) as {
      rev: number;
      updatedAt: string;
      updatedBy: string;
      envelope?: EncryptedBackupEnvelope;
    };
    let remoteState: HealthDataState | undefined;
    if (conflictBody.envelope) {
      const plain = await decryptBackupJson(
        JSON.stringify(conflictBody.envelope),
        config.passphrase.trim(),
      );
      remoteState = JSON.parse(plain) as HealthDataState;
    }
    return {
      status: 'conflict',
      rev: conflictBody.rev,
      updatedAt: conflictBody.updatedAt,
      updatedBy: conflictBody.updatedBy,
      remoteState,
    };
  }

  if (res.status === 401) {
    throw new Error(say('口令对不上，没有写入', 'That passphrase does not match. Nothing was written'));
  }
  if (res.status === 413) {
    throw new Error(say('记录太多，这台设备的系统又太旧，压缩不了。更新系统后再同步', 'Too many records for this older system to compress. Update it, then sync again'));
  }
  if (res.status === 429) {
    throw new Error(say('试得太频繁了，过一会儿再来', 'Too many tries. Come back in a while'));
  }
  if (!res.ok) {
    throw new Error(say(`服务器没收下（${res.status}）`, `The server did not accept it (${res.status})`));
  }

  const okBody = (await res.json()) as {
    rev: number;
    updatedAt: string;
    updatedBy: string;
  };
  return {
    status: 'ok',
    rev: okBody.rev,
    updatedAt: okBody.updatedAt,
    updatedBy: okBody.updatedBy,
  };
}

export async function deleteCloudVault(
  config: Pick<CloudSyncConfig, 'serverUrl' | 'namespace' | 'passphrase'>,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  const { vaultId, authProof } = await deriveVaultCredentials(config.passphrase, config.namespace);
  const url = `${normalizeServerUrl(config.serverUrl)}/v1/vault/${vaultId}`;
  const res = await fetchImpl(url, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${authProof}` },
  });
  if (!res.ok) {
    throw new Error(say(`云端没删掉（${res.status}）`, `Could not delete the cloud copy (${res.status})`));
  }
  return true;
}

/**
 * High-level bidirectional sync coordinator with automatic 409 merge-and-retry.
 */
export async function syncCloudVault(params: {
  config: CloudSyncConfig;
  localState: HealthDataState;
  localDirty: boolean;
  mode: 'connect' | 'pull' | 'push';
  fetchImpl?: typeof fetch;
}): Promise<CloudSyncOutcome> {
  const { config, localState, localDirty, mode, fetchImpl = fetch } = params;
  const localIsDemo = Boolean(localState.preferences?.showDemoBanner);

  // 1. Connect or Pull mode: always pull first
  if (mode === 'connect' || mode === 'pull') {
    const sinceRev = mode === 'pull' && !localDirty ? config.lastSyncedRev : undefined;
    const pulled = await pullCloudVault(config, sinceRev, fetchImpl);

    if (pulled.status === 'unchanged') {
      return {
        ok: true,
        action: 'unchanged',
        rev: pulled.rev,
        updatedAt: pulled.updatedAt ?? config.lastSyncedAt,
        updatedBy: pulled.updatedBy ?? config.lastSyncedBy,
        message: say('已经是最新的', 'Already up to date'),
      };
    }

    if (pulled.status === 'not_found') {
      if (localIsDemo) {
        return {
          ok: false,
          action: 'blocked_demo',
          rev: 0,
          updatedAt: null,
          updatedBy: null,
          message: say('这个口令下还没有记录。现在看的是示范数据，先点“开始我的记录”再同步', 'Nothing is stored under this passphrase yet. This is the sample, so tap “Start mine” first'),
        };
      }
      const pushed = await pushCloudVault(config, localState, 0, fetchImpl);
      if (pushed.status === 'ok') {
        return {
          ok: true,
          action: 'pushed',
          rev: pushed.rev,
          updatedAt: pushed.updatedAt,
          updatedBy: pushed.updatedBy,
          message: say('同步开好了，记录已加密上传', 'Sync is on. Your records are uploaded, encrypted'),
        };
      }
      if (pushed.remoteState) {
        const merged = mergeHealthStates(localState, pushed.remoteState);
        const retry = await pushCloudVault(config, merged, pushed.rev, fetchImpl);
        if (retry.status === 'ok') {
          return {
            ok: true,
            action: 'merged',
            rev: retry.rev,
            updatedAt: retry.updatedAt,
            updatedBy: retry.updatedBy,
            nextState: merged,
            message: say('和云端合并好了', 'Merged with the cloud'),
          };
        }
      }
      throw new Error(say('另一台设备也在同步，再点一次就好', 'Another device is syncing too. Try once more'));
    }

    // Cloud has a vault (pulled.status === 'ok')
    const remoteState = pulled.state!;
    if (localIsDemo) {
      const adopted = mergeHealthStates(localState, remoteState, { preferProfile: 'remote' });
      return {
        ok: true,
        action: 'pulled',
        rev: pulled.rev,
        updatedAt: pulled.updatedAt ?? new Date().toISOString(),
        updatedBy: pulled.updatedBy ?? say('云端', 'the cloud'),
        nextState: adopted,
        message: say('你的记录取回来了', 'Your records are back'),
      };
    }

    // If local has no unpushed changes and we're simply pulling newer cloud updates, adopt remote directly (keeping device UI prefs)
    if (mode === 'pull' && !localDirty) {
      const adopted: HealthDataState = {
        ...remoteState,
        preferences: {
          ...remoteState.preferences,
          theme: localState.preferences.theme,
          locale: localState.preferences.locale,
          weightUnit: localState.preferences.weightUnit,
          showDemoBanner: false,
        },
      };
      return {
        ok: true,
        action: 'pulled',
        rev: pulled.rev,
        updatedAt: pulled.updatedAt ?? new Date().toISOString(),
        updatedBy: pulled.updatedBy ?? say('云端', 'the cloud'),
        nextState: adopted,
        message: say(`收到${pulled.updatedBy ?? '另一台设备'}的新记录`, `New records from ${pulled.updatedBy ?? 'another device'}`),
      };
    }

    // Merge real local + real remote
    // On first contact the side with more history knows the person better. A new phone's
    // quick set-up must not replace a goal and burn rate worked out over months.
    const firstContact = config.lastSyncedRev === 0;
    const merged = mergeHealthStates(localState, remoteState, {
      preferProfile: firstContact
        ? (remoteState.foodLogs?.length ?? 0) >= (localState.foodLogs?.length ?? 0) ? 'remote' : 'local'
        : mode === 'connect' && !localDirty ? 'remote' : undefined,
    });
    if (statesSemanticallyEqual(merged, remoteState)) {
      return {
        ok: true,
        action: 'pulled',
        rev: pulled.rev,
        updatedAt: pulled.updatedAt ?? new Date().toISOString(),
        updatedBy: pulled.updatedBy ?? say('云端', 'the cloud'),
        nextState: merged,
        message: say('同步好了', 'Synced'),
      };
    }

    const pushed = await pushCloudVault(config, merged, pulled.rev, fetchImpl);
    if (pushed.status === 'ok') {
      return {
        ok: true,
        action: 'merged',
        rev: pushed.rev,
        updatedAt: pushed.updatedAt,
        updatedBy: pushed.updatedBy,
        nextState: merged,
        message: say('两边的记录合到一起了', 'Records from both sides joined'),
      };
    }
    if (pushed.remoteState) {
      const reMerged = mergeHealthStates(merged, pushed.remoteState);
      const retry = await pushCloudVault(config, reMerged, pushed.rev, fetchImpl);
      if (retry.status === 'ok') {
        return {
          ok: true,
          action: 'merged',
          rev: retry.rev,
          updatedAt: retry.updatedAt,
          updatedBy: retry.updatedBy,
          nextState: reMerged,
          message: say('两边的记录合到一起了', 'Records from both sides joined'),
        };
      }
    }
    throw new Error(say('几台设备同时在改，过一会儿会再试', 'Several devices are writing at once. It will try again shortly'));
  }

  // 2. Push mode (local edits debounced push)
  if (localIsDemo) {
    return {
      ok: false,
      action: 'blocked_demo',
      rev: config.lastSyncedRev,
      updatedAt: config.lastSyncedAt,
      updatedBy: config.lastSyncedBy,
      message: say('现在看的是示范数据，不会上传', 'This is the sample. It is never uploaded'),
    };
  }

  const pushed = await pushCloudVault(config, localState, config.lastSyncedRev, fetchImpl);
  if (pushed.status === 'ok') {
    return {
      ok: true,
      action: 'pushed',
      rev: pushed.rev,
      updatedAt: pushed.updatedAt,
      updatedBy: pushed.updatedBy,
      message: say('同步好了', 'Synced'),
    };
  }

  // 409 Conflict -> merge with latest remote and retry once
  if (pushed.remoteState) {
    const merged = mergeHealthStates(localState, pushed.remoteState, { preferProfile: 'local' });
    const retry = await pushCloudVault(config, merged, pushed.rev, fetchImpl);
    if (retry.status === 'ok') {
      return {
        ok: true,
        action: 'merged',
        rev: retry.rev,
        updatedAt: retry.updatedAt,
        updatedBy: retry.updatedBy,
        nextState: merged,
        message: say('和另一台设备的记录合好了', 'Joined with records from another device'),
      };
    }
  }

  throw new Error(say('几台设备同时在改，再点一次同步就好', 'Several devices are writing at once. Sync once more'));
}
