interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  run(): Promise<{ success: boolean; meta: { changes?: number } }>;
}

interface D1Database {
  prepare(query: string): D1PreparedStatement;
}

interface ExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

interface WorkerEnv {
  VAULT_DB: D1Database;
}

interface VaultRow {
  vault_id: string;
  auth_hash: string;
  rev: number;
  updated_at: string;
  updated_by: string;
  envelope_json: string;
  created_at: string;
}

interface RateLimitRow {
  ip_key: string;
  fail_count: number;
  window_start: number;
  locked_until: number;
}

interface EncryptedEnvelope {
  format: 'leanpulse-encrypted-backup';
  version: number;
  algorithm: 'AES-GCM-256';
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  createdAt: string;
  containsApiKey: false;
  saltBase64: string;
  ivBase64: string;
  ciphertextBase64: string;
}

const MAX_BODY_BYTES = 950_000;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_MAX_FAILS = 12;
const RATE_LOCK_MS = 15 * 60 * 1000;

const VAULT_ID_RE = /^[0-9a-f]{32,64}$/;
const AUTH_PROOF_RE = /^[0-9a-f]{32,128}$/;

function corsHeaders(): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Device',
    'Access-Control-Max-Age': '86400',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  };
}

function jsonResponse(body: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders(),
      ...(extraHeaders ?? {}),
    },
  });
}

async function sha256Bytes(input: string): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return new Uint8Array(digest);
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = await sha256Bytes(input);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function timingSafeEqualsHex(a: string, b: string): Promise<boolean> {
  const [hashA, hashB] = await Promise.all([sha256Bytes(a), sha256Bytes(b)]);
  const subtle = crypto.subtle as SubtleCrypto & {
    timingSafeEqual?: (a: ArrayBufferView, b: ArrayBufferView) => boolean;
  };
  if (typeof subtle.timingSafeEqual === 'function') {
    return subtle.timingSafeEqual(hashA, hashB);
  }
  let diff = 0;
  for (let i = 0; i < hashA.length; i++) {
    diff |= hashA[i] ^ hashB[i];
  }
  return diff === 0;
}

function extractBearerToken(request: Request): string | null {
  const header = request.headers.get('Authorization') ?? '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim().toLowerCase();
  return AUTH_PROOF_RE.test(token) ? token : null;
}

function getClientIpKey(request: Request): string {
  const ip =
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    'unknown';
  return `ip:${ip}`;
}

async function checkRateLimit(env: WorkerEnv, ipKey: string): Promise<number> {
  const now = Date.now();
  const row = await env.VAULT_DB.prepare(
    'SELECT ip_key, fail_count, window_start, locked_until FROM rate_limits WHERE ip_key = ?',
  )
    .bind(ipKey)
    .first<RateLimitRow>();

  if (!row) return 0;
  if (row.locked_until > now) {
    return Math.ceil((row.locked_until - now) / 1000);
  }
  return 0;
}

async function recordFailure(env: WorkerEnv, ipKey: string): Promise<void> {
  const now = Date.now();
  const row = await env.VAULT_DB.prepare(
    'SELECT ip_key, fail_count, window_start, locked_until FROM rate_limits WHERE ip_key = ?',
  )
    .bind(ipKey)
    .first<RateLimitRow>();

  if (!row || now - row.window_start > RATE_WINDOW_MS) {
    await env.VAULT_DB.prepare(
      `INSERT INTO rate_limits (ip_key, fail_count, window_start, locked_until)
       VALUES (?, 1, ?, 0)
       ON CONFLICT(ip_key) DO UPDATE SET fail_count = 1, window_start = excluded.window_start, locked_until = 0`,
    )
      .bind(ipKey, now)
      .run();
    return;
  }

  const nextCount = row.fail_count + 1;
  const lockedUntil = nextCount >= RATE_MAX_FAILS ? now + RATE_LOCK_MS : 0;
  await env.VAULT_DB.prepare(
    'UPDATE rate_limits SET fail_count = ?, locked_until = ? WHERE ip_key = ?',
  )
    .bind(nextCount, lockedUntil, ipKey)
    .run();
}

async function clearFailure(env: WorkerEnv, ipKey: string): Promise<void> {
  await env.VAULT_DB.prepare('DELETE FROM rate_limits WHERE ip_key = ?').bind(ipKey).run();
}

function isValidEnvelope(value: unknown): value is EncryptedEnvelope {
  if (!value || typeof value !== 'object') return false;
  const env = value as Record<string, unknown>;
  return (
    env.format === 'leanpulse-encrypted-backup' &&
    env.algorithm === 'AES-GCM-256' &&
    env.kdf === 'PBKDF2-SHA256' &&
    env.containsApiKey === false &&
    typeof env.iterations === 'number' &&
    env.iterations >= 100_000 &&
    typeof env.saltBase64 === 'string' &&
    env.saltBase64.length >= 16 &&
    typeof env.ivBase64 === 'string' &&
    env.ivBase64.length >= 12 &&
    typeof env.ciphertextBase64 === 'string' &&
    env.ciphertextBase64.length >= 16
  );
}

async function readBoundedText(request: Request, maxBytes: number): Promise<string | null> {
  const lenHeader = request.headers.get('Content-Length');
  if (lenHeader && Number(lenHeader) > maxBytes) {
    return null;
  }
  const reader = request.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder().decode(merged);
}

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: ExecutionContext): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }

    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, '') || '/';

    try {
      if (request.method === 'GET' && (pathname === '/' || pathname === '/health')) {
        return jsonResponse({
          ok: true,
          service: 'leanpulse-cloud-sync',
          version: '1.0.0',
          e2ee: 'AES-GCM-256',
          storage: 'D1',
        });
      }

      const match = pathname.match(/^\/v1\/vault\/([0-9a-f]+)$/i);
      if (!match) {
        return jsonResponse({ ok: false, error: 'Not found' }, 404);
      }

      const vaultId = match[1].toLowerCase();
      if (!VAULT_ID_RE.test(vaultId)) {
        return jsonResponse({ ok: false, error: 'Invalid vault identifier' }, 400);
      }

      const authProof = extractBearerToken(request);
      if (!authProof) {
        return jsonResponse({ ok: false, error: 'Missing or invalid authorization token' }, 401);
      }

      const ipKey = getClientIpKey(request);
      const retryAfter = await checkRateLimit(env, ipKey);
      if (retryAfter > 0) {
        return jsonResponse(
          { ok: false, error: 'Too many failed attempts, please wait and retry', retryAfterSec: retryAfter },
          429,
          { 'Retry-After': String(retryAfter) },
        );
      }

      const authHash = await sha256Hex(authProof);

      // GET /v1/vault/:vaultId
      if (request.method === 'GET') {
        const row = await env.VAULT_DB.prepare(
          'SELECT vault_id, auth_hash, rev, updated_at, updated_by, envelope_json, created_at FROM vaults WHERE vault_id = ?',
        )
          .bind(vaultId)
          .first<VaultRow>();

        if (!row) {
          ctx.waitUntil(recordFailure(env, ipKey));
          return jsonResponse({ ok: false, exists: false, rev: 0, error: 'Vault not initialized' }, 404);
        }

        const authed = await timingSafeEqualsHex(authHash, row.auth_hash);
        if (!authed) {
          ctx.waitUntil(recordFailure(env, ipKey));
          return jsonResponse({ ok: false, error: 'Invalid sync credentials' }, 401);
        }

        ctx.waitUntil(clearFailure(env, ipKey));

        const sinceRevParam = url.searchParams.get('sinceRev');
        if (sinceRevParam !== null && Number(sinceRevParam) === row.rev) {
          return jsonResponse({
            ok: true,
            exists: true,
            unchanged: true,
            rev: row.rev,
            updatedAt: row.updated_at,
            updatedBy: row.updated_by,
          });
        }

        console.log(JSON.stringify({ event: 'vault_pull', vaultPrefix: vaultId.slice(0, 8), rev: row.rev }));
        return jsonResponse({
          ok: true,
          exists: true,
          unchanged: false,
          rev: row.rev,
          updatedAt: row.updated_at,
          updatedBy: row.updated_by,
          envelope: JSON.parse(row.envelope_json) as EncryptedEnvelope,
        });
      }

      // PUT /v1/vault/:vaultId
      if (request.method === 'PUT') {
        const rawText = await readBoundedText(request, MAX_BODY_BYTES);
        if (rawText === null) {
          return jsonResponse({ ok: false, error: 'Encrypted payload exceeds 950 KB limit' }, 413);
        }

        let payload: { baseRev?: unknown; updatedBy?: unknown; envelope?: unknown };
        try {
          payload = JSON.parse(rawText) as { baseRev?: unknown; updatedBy?: unknown; envelope?: unknown };
        } catch {
          return jsonResponse({ ok: false, error: 'Malformed JSON body' }, 400);
        }

        if (!isValidEnvelope(payload.envelope)) {
          return jsonResponse(
            { ok: false, error: 'Invalid E2EE envelope (only AES-GCM-256 encrypted backups without API keys are accepted)' },
            400,
          );
        }

        const baseRev =
          typeof payload.baseRev === 'number' && Number.isInteger(payload.baseRev) && payload.baseRev >= 0
            ? payload.baseRev
            : 0;
        const updatedByRaw =
          typeof payload.updatedBy === 'string' && payload.updatedBy.trim()
            ? payload.updatedBy.trim().slice(0, 64)
            : (request.headers.get('X-Client-Device') || 'LeanPulse').slice(0, 64);
        const nowIso = new Date().toISOString();
        const envelopeJson = JSON.stringify(payload.envelope);

        const existing = await env.VAULT_DB.prepare(
          'SELECT vault_id, auth_hash, rev, updated_at, updated_by, envelope_json, created_at FROM vaults WHERE vault_id = ?',
        )
          .bind(vaultId)
          .first<VaultRow>();

        if (!existing) {
          if (baseRev > 0) {
            return jsonResponse({ ok: false, error: 'Base revision mismatch on empty vault' }, 409);
          }
          try {
            await env.VAULT_DB.prepare(
              `INSERT INTO vaults (vault_id, auth_hash, rev, updated_at, updated_by, envelope_json, created_at)
               VALUES (?, ?, 1, ?, ?, ?, ?)`,
            )
              .bind(vaultId, authHash, nowIso, updatedByRaw, envelopeJson, nowIso)
              .run();
          } catch {
            // Concurrent create race: return latest row as 409 conflict
            const raced = await env.VAULT_DB.prepare(
              'SELECT vault_id, auth_hash, rev, updated_at, updated_by, envelope_json, created_at FROM vaults WHERE vault_id = ?',
            )
              .bind(vaultId)
              .first<VaultRow>();
            if (raced && (await timingSafeEqualsHex(authHash, raced.auth_hash))) {
              return jsonResponse(
                {
                  ok: false,
                  conflict: true,
                  rev: raced.rev,
                  updatedAt: raced.updated_at,
                  updatedBy: raced.updated_by,
                  envelope: JSON.parse(raced.envelope_json) as EncryptedEnvelope,
                },
                409,
              );
            }
            return jsonResponse({ ok: false, error: 'Conflict creating vault' }, 409);
          }

          ctx.waitUntil(clearFailure(env, ipKey));
          console.log(JSON.stringify({ event: 'vault_create', vaultPrefix: vaultId.slice(0, 8), rev: 1 }));
          return jsonResponse({
            ok: true,
            rev: 1,
            updatedAt: nowIso,
            updatedBy: updatedByRaw,
          });
        }

        // Existing vault: verify auth proof
        const authed = await timingSafeEqualsHex(authHash, existing.auth_hash);
        if (!authed) {
          ctx.waitUntil(recordFailure(env, ipKey));
          return jsonResponse({ ok: false, error: 'Invalid sync credentials' }, 401);
        }

        const updateRes = await env.VAULT_DB.prepare(
          `UPDATE vaults
           SET rev = rev + 1, updated_at = ?, updated_by = ?, envelope_json = ?
           WHERE vault_id = ? AND rev = ?`,
        )
          .bind(nowIso, updatedByRaw, envelopeJson, vaultId, baseRev)
          .run();

        if (!updateRes.meta?.changes || updateRes.meta.changes === 0) {
          const latest = await env.VAULT_DB.prepare(
            'SELECT vault_id, auth_hash, rev, updated_at, updated_by, envelope_json, created_at FROM vaults WHERE vault_id = ?',
          )
            .bind(vaultId)
            .first<VaultRow>();
          if (!latest) {
            return jsonResponse({ ok: false, error: 'Vault not found' }, 404);
          }
          return jsonResponse(
            {
              ok: false,
              conflict: true,
              rev: latest.rev,
              updatedAt: latest.updated_at,
              updatedBy: latest.updated_by,
              envelope: JSON.parse(latest.envelope_json) as EncryptedEnvelope,
            },
            409,
          );
        }

        const nextRev = baseRev + 1;
        ctx.waitUntil(clearFailure(env, ipKey));
        console.log(
          JSON.stringify({
            event: 'vault_push',
            vaultPrefix: vaultId.slice(0, 8),
            rev: nextRev,
            bytes: envelopeJson.length,
          }),
        );
        return jsonResponse({
          ok: true,
          rev: nextRev,
          updatedAt: nowIso,
          updatedBy: updatedByRaw,
        });
      }

      // DELETE /v1/vault/:vaultId
      if (request.method === 'DELETE') {
        const existing = await env.VAULT_DB.prepare(
          'SELECT vault_id, auth_hash FROM vaults WHERE vault_id = ?',
        )
          .bind(vaultId)
          .first<Pick<VaultRow, 'vault_id' | 'auth_hash'>>();

        if (!existing) {
          return jsonResponse({ ok: true, deleted: false });
        }

        const authed = await timingSafeEqualsHex(authHash, existing.auth_hash);
        if (!authed) {
          ctx.waitUntil(recordFailure(env, ipKey));
          return jsonResponse({ ok: false, error: 'Invalid sync credentials' }, 401);
        }

        await env.VAULT_DB.prepare('DELETE FROM vaults WHERE vault_id = ?').bind(vaultId).run();
        ctx.waitUntil(clearFailure(env, ipKey));
        console.log(JSON.stringify({ event: 'vault_delete', vaultPrefix: vaultId.slice(0, 8) }));
        return jsonResponse({ ok: true, deleted: true });
      }

      return jsonResponse({ ok: false, error: 'Method not allowed' }, 405);
    } catch (error) {
      console.error(
        JSON.stringify({
          event: 'worker_error',
          path: pathname,
          error: error instanceof Error ? error.message : String(error),
        }),
      );
      return jsonResponse({ ok: false, error: 'Internal server error' }, 500);
    }
  },
};
