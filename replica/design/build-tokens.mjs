// Gera tokens.css a partir de tokens.json (.
// node replica/design/build-tokens.mjs  →  escreve tokens.css ao lado e src/design-system/tokens.css
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const noite = JSON.parse(readFileSync(join(here, 'tokens.json'), 'utf8'));

const colorVars = (t) => Object.entries(t.color).map(([k, v]) => `  --mds-${k}: ${v};`).join('\n');
const shadowVars = (t) => Object.entries(t.shadow).map(([k, v]) => `  --mds-shadow-${k}: ${v};`).join('\n');

const shared = [];
for (const [k, v] of Object.entries(noite.font)) shared.push(`  --mds-font-${k}: ${v};`);
for (const [k, s] of Object.entries(noite.type)) {
  shared.push(`  --mds-type-${k}-size: ${s.size}px;`);
  shared.push(`  --mds-type-${k}-line: ${s.line}px;`);
  shared.push(`  --mds-type-${k}-weight: ${s.weight};`);
  shared.push(`  --mds-type-${k}-tracking: ${s.tracking};`);
  shared.push(`  --mds-type-${k}-font: var(--mds-font-${s.font});`);
}
noite.space.forEach((v) => shared.push(`  --mds-space-${v}: ${v}px;`));
for (const [k, v] of Object.entries(noite.radius)) shared.push(`  --mds-radius-${k}: ${v}px;`);
for (const [k, v] of Object.entries(noite.control)) shared.push(`  --mds-control-${k}: ${v}px;`);
for (const [k, v] of Object.entries(noite.motion)) shared.push(`  --mds-motion-${k}: ${v};`);
for (const [k, v] of Object.entries(noite.layout)) if (typeof v === 'number') shared.push(`  --mds-layout-${k}: ${v}px;`);

const css = `/* GERADO por replica/design/build-tokens.mjs — não editar à mão. */
.mds {
  color-scheme: dark;
${colorVars(noite)}
${shadowVars(noite)}
}
.mds {
${shared.join('\n')}
}
`;
writeFileSync(join(here, 'tokens.css'), css);
const out = join(here, '../../src/design-system/tokens.css');
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, css);
console.log('tokens.css gerado:', css.split('\n').length, 'linhas');
