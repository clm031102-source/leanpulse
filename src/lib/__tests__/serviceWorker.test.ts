import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';

const SOURCE = fs.readFileSync(path.resolve(__dirname, '../../../public/sw.js'), 'utf8');
const HOME = 'https://app.test/leanpulse/';

/** The files a build puts on the server: a page, its two scripts, a library that rarely changes and an icon */
const build = (v: string): Record<string, string> => ({
  './index.html': `<script src="./assets/main-${v}.js"></script>`,
  './assets/react-abc.js': 'react',
  [`./assets/main-${v}.js`]: `main ${v}`,
  [`./assets/trends-${v}.js`]: `trends ${v}`,
  './icon.png': `icon ${v}`,
});

class FakeCache {
  store = new Map<string, Response>();
  constructor(private fetch: (key: string) => Promise<Response>) {}
  async addAll(keys: string[]) { for (const k of keys) this.store.set(url(k), await this.fetch(k)); }
  async match(key: string | Request) { return this.store.get(url(key))?.clone(); }
  async put(key: string | Request, res: Response) { this.store.set(url(key), res); }
  async keys() { return [...this.store.keys()]; }
}
const url = (key: string | { url: string }) => new URL(typeof key === 'string' ? key : key.url, HOME).href;

class Device {
  caches = new Map<string, FakeCache>();
  server: Record<string, string> | null = null;
  slow = false;
  asked: string[] = [];

  fetch = async (key: string | Request): Promise<Response> => {
    const file = `./${url(key).slice(HOME.length).replace(/[?#].*$/, '')}`.replace(/^\.\/$/, './index.html');
    this.asked.push(file);
    if (this.slow) await new Promise((r) => setTimeout(r, 60_000));
    if (!this.server) throw new TypeError('Failed to fetch');
    const body = this.server[file];
    return new Response(body ?? 'not found', { status: body === undefined ? 404 : 200 });
  };

  /** Starts the worker of one build, as the browser does when it finds a changed sw.js */
  async worker(v: string, { install = true } = {}) {
    const files = Object.keys(build(v));
    const code = SOURCE.replace("'__VERSION__'", JSON.stringify(v)).replace("['__FILES__']", JSON.stringify(files));
    const on: Record<string, (e: unknown) => void> = {};
    const all = this.caches;
    const caches = {
      open: async (name: string) => all.get(name) ?? (all.set(name, new FakeCache(this.fetch)), all.get(name)!),
      keys: async () => [...all.keys()],
      delete: async (name: string) => all.delete(name),
      match: async (key: string | Request) => {
        for (const c of all.values()) { const hit = await c.match(key); if (hit) return hit; }
        return undefined;
      },
    };
    const self = {
      location: new URL('sw.js', HOME), skipWaiting: async () => {}, clients: { claim: async () => {} },
      addEventListener: (type: string, fn: (e: unknown) => void) => { on[type] = fn; },
    };
    const shortTimeout = (fn: () => void) => setTimeout(fn, 5);
    new Function('self', 'caches', 'fetch', 'setTimeout', code)(self, caches, this.fetch, shortTimeout);
    const run = async (type: string, extra = {}) => {
      const waits: Promise<unknown>[] = [];
      let answer: Promise<Response> | undefined;
      on[type]({ waitUntil: (p: Promise<unknown>) => waits.push(p), respondWith: (p: Promise<Response>) => { answer = Promise.resolve(p); }, ...extra });
      const res = await answer;
      return { res, done: Promise.all(waits) };
    };
    if (install) { await (await run('install')).done; await (await run('activate')).done; }
    const get = async (file: string, over: { mode?: string; destination?: string } = {}) => {
      const { res, done } = await run('fetch', { request: { method: 'GET', url: url(file), mode: 'cors', destination: 'script', ...over } });
      await done;
      return res!;
    };
    return { get, open: (at = './') => get(at, { mode: 'navigate', destination: 'document' }), install: () => run('install').then((r) => r.done) };
  }
}

describe('the app without a network, and across updates', () => {
  let phone: Device;
  beforeEach(() => { phone = new Device(); phone.server = build('1'); });

  it('has every page on the device after one visit', async () => {
    const sw = await phone.worker('1');
    phone.server = null;
    expect(await (await sw.open()).text()).toContain('main-1');
    expect(await (await sw.open('./?log=两个鸡蛋')).text()).toContain('main-1');
    expect(await (await sw.get('./assets/trends-1.js')).text()).toBe('trends 1');
  });

  it('opens from the device when the network does not answer', async () => {
    const sw = await phone.worker('1');
    phone.slow = true;
    expect(await (await sw.open()).text()).toContain('main-1');
  });

  it('takes the new page as soon as it is live', async () => {
    const sw = await phone.worker('1');
    phone.server = build('2');
    expect(await (await sw.open()).text()).toContain('main-2');
  });

  it('keeps a window left open working after an update', async () => {
    await phone.worker('1');
    phone.server = build('2');
    const sw = await phone.worker('2');
    expect(await (await sw.get('./assets/trends-1.js')).text()).toBe('trends 1');
    phone.server = null;
    expect(await (await sw.open()).text()).toContain('main-2');
    expect(await (await sw.get('./icon.png', { destination: 'image' })).text()).toBe('icon 2');
  });

  it('loads the new version when an old window asks for a file that is gone', async () => {
    phone.server = build('2');
    const sw = await phone.worker('2');
    const res = await sw.get('./assets/diary-0.js');
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('text/javascript');
    expect(await res.text()).toContain('location.reload()');
    expect((await sw.get('./nothing.png', { destination: 'image' })).status).toBe(404);
  });

  it('keeps two versions at most', async () => {
    for (const v of ['1', '2', '3']) { phone.server = build(v); await phone.worker(v); }
    expect([...phone.caches.keys()]).toHaveLength(2);
    expect([...phone.caches.keys()].join()).not.toContain('-1');
  });

  it('does not mix versions when the page and the worker come from different ones', async () => {
    phone.server = { ...build('2'), './index.html': build('1')['./index.html'] };
    const sw = await phone.worker('2', { install: false });
    await expect(sw.install()).rejects.toThrow();
  });

  it('puts the files back after they were cleared', async () => {
    const sw = await phone.worker('1');
    phone.caches.clear();
    await sw.open();
    phone.server = null;
    expect(await (await sw.open()).text()).toContain('main-1');
    expect(await (await sw.get('./assets/trends-1.js')).text()).toBe('trends 1');
  });

  it('does not download again what has not changed', async () => {
    await phone.worker('1');
    phone.server = build('2');
    phone.asked = [];
    await phone.worker('2');
    expect(phone.asked).toContain('./assets/main-2.js');
    expect(phone.asked).not.toContain('./assets/react-abc.js');
    phone.server = null;
  });
});
