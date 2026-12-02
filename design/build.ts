// Generates design/tokens.css (web) and design/tokens.ts (mobile app) from design/tokens.json.
// Nobody edits the generated files; they are rebuilt from the one source.
import { readFileSync, writeFileSync } from 'node:fs';

const dir = new URL('./', import.meta.url).pathname;
const t = JSON.parse(readFileSync(dir + 'tokens.json', 'utf8'));
delete t.$comment;

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
const px = (group: string, v: unknown) => (typeof v === 'number' && group !== 'weight' ? `${v}px` : String(v));

const lines: string[] = [];
for (const [group, val] of Object.entries(t)) {
  if (typeof val !== 'object') { lines.push(`  --${kebab(group)}: ${px(group, val)};`); continue; }
  for (const [k, v] of Object.entries(val as Record<string, unknown>)) lines.push(`  --${kebab(group)}-${kebab(k)}: ${px(group, v)};`);
}
const header = '/* GENERATED from design/tokens.json — do not edit. Run: npm run design:build */\n';
writeFileSync(dir + 'tokens.css', `${header}:root {\n${lines.join('\n')}\n}\n`);
writeFileSync(dir + 'tokens.ts', `${header.replace('/*', '//').replace(' */', '')}export const tokens = ${JSON.stringify(t, null, 2)} as const;\nexport type Tokens = typeof tokens;\n`);
console.log(`design tokens: ${lines.length} values → tokens.css, tokens.ts`);
