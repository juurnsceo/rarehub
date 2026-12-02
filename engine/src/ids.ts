import { createHash } from 'node:crypto';

/** Deterministic UUID (v5-style) from a key, so the same record always gets the same id. */
export function uuidFor(namespace: string, key: string): string {
  const h = createHash('sha1').update(`rarehub:${namespace}:${key}`).digest();
  h[6] = (h[6] & 0x0f) | 0x50;
  h[8] = (h[8] & 0x3f) | 0x80;
  const x = h.subarray(0, 16).toString('hex');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20, 32)}`;
}

export const normDoi = (d?: string | null) =>
  d ? d.trim().toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//, '').replace(/^doi:/, '') || undefined : undefined;

export const normOrcid = (o?: string | null) => {
  const m = o?.match(/(\d{4}-\d{4}-\d{4}-\d{3}[\dX])/i);
  return m ? m[1].toUpperCase() : undefined;
};

export const normOpenAlex = (id?: string | null) => (id ? id.replace('https://openalex.org/', '') : undefined);
export const normRor = (id?: string | null) => (id ? id.replace('https://ror.org/', '') : undefined);

export const stripAccents = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
export const normText = (s: string) => stripAccents(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** "hayflick|s" — surname + first initial; bridges "Hayflick SJ", "Susan J. Hayflick", "SUSAN HAYFLICK". */
export function personNameKey(fullName: string, first?: string, last?: string): string | undefined {
  let f = first?.trim();
  let l = last?.trim();
  if (!l) {
    const name = fullName.trim();
    if (name.includes(',')) {
      [l, f] = name.split(',').map((s) => s.trim());
    } else {
      const parts = name.split(/\s+/);
      // "Hayflick SJ" (Europe PMC authorString style): trailing all-caps initials
      if (parts.length === 2 && /^[A-Z]{1,3}$/.test(parts[1])) [l, f] = [parts[0], parts[1]];
      else { l = parts[parts.length - 1]; f = parts[0]; }
    }
  }
  if (!l || !f) return undefined;
  return `${normText(l).replace(/ /g, '')}|${normText(f)[0] ?? ''}`;
}
