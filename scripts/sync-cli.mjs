#!/usr/bin/env node
/**
 * LeanPulse E2EE Cloud Sync CLI
 * Uses the exact same WebCrypto PBKDF2-SHA256 + AES-256-GCM protocol as src/lib/cloudSync.ts.
 *
 * Passphrase lookup priority (never commit passphrases into git!):
 *   1. --passphrase <value>
 *   2. env LEANPULSE_SYNC_PASSPHRASE
 *   3. F:/个人/leanpulse-data/.sync-config.json (or --config <path>)
 *
 * Commands (Node 24):
 *   node scripts/sync-cli.mjs status
 *   node scripts/sync-cli.mjs pull-to <output.json>
 *   node scripts/sync-cli.mjs push-file <state.json> [--force-replace]
 *   node scripts/sync-cli.mjs add-records <patch.json>
 */
import fs from 'node:fs';
import path from 'node:path';
import { dateTimeMs, formatTime, setClock, toLocalIsoDate } from '../src/lib/date.ts';
import { closeFastOnMeal } from '../src/lib/mealFasting.ts';
import { gunzip, gzip } from '../src/lib/gzip.ts';

const DEFAULT_SERVER_URL = 'https://leanpulse.equilibrium1208.com';
const DEFAULT_CONFIG_PATH = 'F:/个人/leanpulse-data/.sync-config.json';
const PBKDF2_ITERATIONS = 150_000;
// Same limit as src/lib/cloudSync.ts: compress only a vault the server would refuse.
const MAX_ENVELOPE_BYTES = 930_000;

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        flags[key] = true;
      } else {
        flags[key] = next;
        i++;
      }
    } else {
      positional.push(arg);
    }
  }
  return { command: positional[0], args: positional.slice(1), flags };
}

function loadConfig(flags) {
  const cfgPath = typeof flags.config === 'string' ? flags.config : DEFAULT_CONFIG_PATH;
  let fileCfg = {};
  if (fs.existsSync(cfgPath)) {
    try {
      fileCfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    } catch {
      // ignore invalid config
    }
  }
  const passphrase = String(
    (typeof flags.passphrase === 'string' ? flags.passphrase : '') ||
      process.env.LEANPULSE_SYNC_PASSPHRASE ||
      fileCfg.passphrase ||
      '',
  ).trim();
  const serverUrl = String(
    (typeof flags.server === 'string' ? flags.server : '') ||
      process.env.LEANPULSE_SYNC_URL ||
      fileCfg.serverUrl ||
      DEFAULT_SERVER_URL,
  )
    .trim()
    .replace(/\/+$/, '');
  const namespace = String(
    (typeof flags.namespace === 'string' ? flags.namespace : '') ||
      fileCfg.namespace ||
      'default',
  )
    .trim()
    .toLowerCase();
  const deviceName = String(
    (typeof flags.device === 'string' ? flags.device : '') ||
      fileCfg.deviceName ||
      'Antigravity AI 助手',
  ).trim();

  if (passphrase.length < 4) {
    throw new Error(
      `Missing sync passphrase (min 4 chars). Provide --passphrase, LEANPULSE_SYNC_PASSPHRASE, or ${cfgPath}`,
    );
  }
  return { passphrase, serverUrl, namespace, deviceName };
}

function bytesToHex(bytes) {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function derivePbkdf2Hex(passphrase, saltLabel) {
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
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );
  return bytesToHex(new Uint8Array(bits));
}

async function deriveVaultCredentials(passphrase, namespace) {
  const [vaultId, authProof] = await Promise.all([
    derivePbkdf2Hex(passphrase, `leanpulse-vault-id-v1:${namespace}`),
    derivePbkdf2Hex(passphrase, `leanpulse-vault-auth-v1:${namespace}`),
  ]);
  return { vaultId, authProof };
}

async function deriveAesKey(passphrase, saltBytes, iterations) {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

function sanitizeState(state) {
  const copy = { ...state };
  delete copy.apiKey;
  delete copy.aiConfig;
  delete copy.aiVisionConfig;
  return copy;
}

export async function encryptState(state, passphrase) {
  const text = new TextEncoder().encode(JSON.stringify(sanitizeState(state)));
  const squeeze = Math.ceil(((text.length + 16) * 4) / 3) + 500 > MAX_ENVELOPE_BYTES;
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(passphrase, salt, PBKDF2_ITERATIONS);
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    squeeze ? await gzip(text) : text,
  );
  return {
    format: 'leanpulse-encrypted-backup',
    version: squeeze ? 2 : 1,
    ...(squeeze ? { compression: 'gzip' } : {}),
    algorithm: 'AES-GCM-256',
    kdf: 'PBKDF2-SHA256',
    iterations: PBKDF2_ITERATIONS,
    createdAt: new Date().toISOString(),
    containsApiKey: false,
    saltBase64: Buffer.from(salt).toString('base64'),
    ivBase64: Buffer.from(iv).toString('base64'),
    ciphertextBase64: Buffer.from(new Uint8Array(encrypted)).toString('base64'),
  };
}

export async function decryptEnvelope(envelope, passphrase) {
  const salt = new Uint8Array(Buffer.from(envelope.saltBase64, 'base64'));
  const iv = new Uint8Array(Buffer.from(envelope.ivBase64, 'base64'));
  const ciphertext = new Uint8Array(Buffer.from(envelope.ciphertextBase64, 'base64'));
  const iterations = typeof envelope.iterations === 'number' ? envelope.iterations : PBKDF2_ITERATIONS;
  const key = await deriveAesKey(passphrase, salt, iterations);
  const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext);
  const bytes = new Uint8Array(decrypted);
  return JSON.parse(new TextDecoder().decode(envelope.compression === 'gzip' ? await gunzip(bytes) : bytes));
}

async function pullVault(cfg) {
  const { vaultId, authProof } = await deriveVaultCredentials(cfg.passphrase, cfg.namespace);
  const res = await fetch(`${cfg.serverUrl}/v1/vault/${vaultId}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${authProof}` },
  });
  if (res.status === 404) {
    return { exists: false, rev: 0, state: null };
  }
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Pull failed (${res.status}): ${body}`);
  }
  const data = await res.json();
  const state = await decryptEnvelope(data.envelope, cfg.passphrase);
  return {
    exists: true,
    rev: data.rev,
    updatedAt: data.updatedAt,
    updatedBy: data.updatedBy,
    state,
  };
}

async function pushVault(cfg, state, baseRev) {
  const { vaultId, authProof } = await deriveVaultCredentials(cfg.passphrase, cfg.namespace);
  const envelope = await encryptState(state, cfg.passphrase);
  const res = await fetch(`${cfg.serverUrl}/v1/vault/${vaultId}`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${authProof}`,
    },
    body: JSON.stringify({
      baseRev,
      updatedBy: cfg.deviceName,
      envelope,
    }),
  });
  const data = await res.json();
  if (res.status === 409) {
    const remoteState = data.envelope
      ? await decryptEnvelope(data.envelope, cfg.passphrase)
      : null;
    return { conflict: true, rev: data.rev, remoteState };
  }
  if (!res.ok) {
    throw new Error(`Push failed (${res.status}): ${JSON.stringify(data)}`);
  }
  return { conflict: false, rev: data.rev, updatedAt: data.updatedAt, updatedBy: data.updatedBy };
}

function mergeById(existing = [], incoming = [], deletedIds = {}) {
  const map = new Map();
  for (const item of existing) {
    if (!deletedIds[item.id]) map.set(item.id, item);
  }
  for (const item of incoming) {
    if (!deletedIds[item.id]) map.set(item.id, item);
  }
  return Array.from(map.values());
}

export function applyPatchToState(baseState, patch) {
  const now = Date.now();
  const deletedIds = { ...(baseState.deletedIds ?? {}), ...(patch.deletedIds ?? {}) };
  const next = {
    ...baseState,
    profile: patch.profile ? { ...baseState.profile, ...patch.profile } : baseState.profile,
    preferences: {
      ...(baseState.preferences ?? { theme: 'dark', locale: 'zh', weightUnit: 'kg', showDemoBanner: false }),
      ...(patch.preferences ?? {}),
      showDemoBanner: false,
    },
    customFoods: mergeById(baseState.customFoods, patch.customFoods, deletedIds),
    favoriteFoodIds: Array.from(
      new Set([...(patch.favoriteFoodIds ?? []), ...(baseState.favoriteFoodIds ?? [])]),
    ),
    foodLogs: mergeById(baseState.foodLogs, patch.foodLogs, deletedIds).sort(
      (a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0),
    ),
    exerciseLogs: mergeById(baseState.exerciseLogs, patch.exerciseLogs, deletedIds).sort(
      (a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0),
    ),
    weightLogs: mergeById(baseState.weightLogs, patch.weightLogs, deletedIds).sort((a, b) =>
      a.date < b.date ? -1 : a.date > b.date ? 1 : (a.createdAt ?? 0) - (b.createdAt ?? 0),
    ),
    waterLogs: mergeById(baseState.waterLogs, patch.waterLogs, deletedIds).sort(
      (a, b) => (a.timestamp ?? 0) - (b.timestamp ?? 0),
    ),
    bodyMeasurements: mergeById(baseState.bodyMeasurements, patch.bodyMeasurements, deletedIds),
    sleepLogs: mergeById(baseState.sleepLogs, patch.sleepLogs, deletedIds),
    dailySteps: { ...(baseState.dailySteps ?? {}), ...(patch.dailySteps ?? {}) },
    deletedIds,
    updatedAt: now,
  };
  return next;
}

// Only add-records reports a new meal. A full snapshot may contain years of old logs.
export function applyRecordPatch(baseState, patch, reportedAt = Date.now()) {
  if (!patch.foodLogs?.length) return applyPatchToState(baseState, patch);

  // File meals on the day the app would: Beijing's, or this computer's if the profile follows the device
  setClock(baseState.profile?.clock);
  const knownIds = new Set((baseState.foodLogs ?? []).map((food) => food.id));
  const deletedIds = { ...baseState.deletedIds, ...patch.deletedIds };
  const newMeals = mergeById([], patch.foodLogs, deletedIds)
    .filter((food) => !knownIds.has(food.id))
    .map((food) => {
      if (typeof food.id !== 'string' || !food.id.trim()) {
        throw new Error('Each food log needs a stable, non-empty id.');
      }
      const timestamp = food.timestamp ?? reportedAt;
      const time = food.eatenAt ?? timestamp;
      const day = typeof time === 'number' ? time : timestamp;
      const date = food.date || (day > 0 && Number.isFinite(day) && toLocalIsoDate(new Date(day)))
        || toLocalIsoDate(new Date(reportedAt));
      // v3 stores HH:mm separately from the time the record was created.
      const at = typeof time === 'string' ? dateTimeMs(date, time) : time;
      const eatenAt = Number.isFinite(at) && at > 0 && at <= reportedAt &&
        toLocalIsoDate(new Date(at)) === date ? formatTime(at) : undefined;
      return { ...food, date, timestamp, eatenAt };
    });

  const next = applyPatchToState(baseState, { ...patch, foodLogs: newMeals });
  const timedMeals = newMeals.filter((food) => food.eatenAt !== undefined);
  if (timedMeals.length) {
    next.fastingSessions = closeFastOnMeal(baseState.fastingSessions ?? [], timedMeals, reportedAt).sessions;
  }
  return next;
}

async function main() {
  const { command, args, flags } = parseArgs(process.argv.slice(2));
  const cfg = loadConfig(flags);

  if (command === 'status') {
    const pulled = await pullVault(cfg);
    if (!pulled.exists) {
      console.log(JSON.stringify({ ok: true, exists: false, rev: 0 }, null, 2));
      return;
    }
    const st = pulled.state;
    const foodKcal = (st.foodLogs ?? []).reduce((s, f) => s + (f.calories || 0), 0);
    const exKcal = (st.exerciseLogs ?? []).reduce((s, e) => s + (e.caloriesBurned || 0), 0);
    console.log(
      JSON.stringify(
        {
          ok: true,
          exists: true,
          rev: pulled.rev,
          updatedAt: pulled.updatedAt,
          updatedBy: pulled.updatedBy,
          profile: {
            name: st.profile?.name,
            weightKg: st.profile?.startWeightKg,
            targetWeightKg: st.profile?.targetWeightKg,
            bodyFatPct: st.profile?.bodyFatPct,
          },
          counts: {
            foodLogs: st.foodLogs?.length ?? 0,
            exerciseLogs: st.exerciseLogs?.length ?? 0,
            weightLogs: st.weightLogs?.length ?? 0,
            waterLogs: st.waterLogs?.length ?? 0,
            customFoods: st.customFoods?.length ?? 0,
          },
          totalsAllTime: { foodKcal, exKcal },
        },
        null,
        2,
      ),
    );
    return;
  }

  if (command === 'pull-to') {
    const outPath = args[0];
    if (!outPath) throw new Error('Usage: sync-cli.mjs pull-to <output.json>');
    const pulled = await pullVault(cfg);
    if (!pulled.exists) throw new Error('Cloud vault does not exist yet');
    fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(pulled.state, null, 2), 'utf8');
    console.log(JSON.stringify({ ok: true, rev: pulled.rev, writtenTo: outPath }));
    return;
  }

  if (command === 'push-file') {
    const inPath = args[0];
    if (!inPath) throw new Error('Usage: sync-cli.mjs push-file <state.json>');
    const incoming = JSON.parse(fs.readFileSync(inPath, 'utf8'));
    const pulled = await pullVault(cfg);
    const baseRev = pulled.exists ? pulled.rev : 0;
    const payload =
      pulled.exists && !flags['force-replace']
        ? applyPatchToState(pulled.state, incoming)
        : { ...incoming, updatedAt: Date.now() };
    const pushed = await pushVault(cfg, payload, baseRev);
    if (pushed.conflict && pushed.remoteState) {
      const merged = applyPatchToState(pushed.remoteState, incoming);
      const retry = await pushVault(cfg, merged, pushed.rev);
      if (retry.conflict) throw new Error('Persistent conflict on push');
      console.log(JSON.stringify({ ok: true, merged: true, ...retry }, null, 2));
      return;
    }
    console.log(JSON.stringify({ ok: true, ...pushed }, null, 2));
    return;
  }

  if (command === 'add-records') {
    const patchPath = args[0];
    if (!patchPath) throw new Error('Usage: sync-cli.mjs add-records <patch.json>');
    const patch = JSON.parse(fs.readFileSync(patchPath, 'utf8'));
    // Keep one timestamp through the pull and any retry, including at midnight.
    const reportedAt = Date.now();
    const pulled = await pullVault(cfg);
    if (!pulled.exists) {
      throw new Error('Cloud vault not initialized yet. Push an initial profile state first.');
    }
    const merged = applyRecordPatch(pulled.state, patch, reportedAt);
    const pushed = await pushVault(cfg, merged, pulled.rev);
    if (pushed.conflict && pushed.remoteState) {
      const reMerged = applyRecordPatch(pushed.remoteState, patch, reportedAt);
      const retry = await pushVault(cfg, reMerged, pushed.rev);
      if (retry.conflict) throw new Error('Persistent conflict on add-records');
      console.log(JSON.stringify({ ok: true, merged: true, ...retry }, null, 2));
      return;
    }
    console.log(JSON.stringify({ ok: true, ...pushed }, null, 2));
    return;
  }

  console.error('Unknown command. Use: status | pull-to | push-file | add-records');
  process.exit(1);
}

if (import.meta.main) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
