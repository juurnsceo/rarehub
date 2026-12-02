import type { Http } from './types.ts';

const CONTACT = process.env.RAREHUB_CONTACT ?? '';
const UA = `RareHub research engine (https://github.com/juurnsceo/rarehub${CONTACT ? '; mailto:' + CONTACT : ''})`;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** JSON fetch with retries and backoff. Public research APIs rate-limit; be polite. */
export const http: Http = async (url, init) => {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(url, {
        method: init?.method ?? 'GET',
        headers: { 'user-agent': UA, accept: 'application/json', ...(init?.body ? { 'content-type': 'application/json' } : {}) },
        body: init?.body ? JSON.stringify(init.body) : undefined,
        signal: AbortSignal.timeout(60_000),
      });
      if (res.status === 429 || res.status >= 500) throw new Error(`HTTP ${res.status} ${url}`);
      if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status} ${url}: ${(await res.text()).slice(0, 300)}`), { fatal: true });
      return await res.json();
    } catch (e: any) {
      if (e?.fatal) throw e;
      lastErr = e;
      await sleep(1000 * 2 ** attempt);
    }
  }
  throw lastErr;
};
