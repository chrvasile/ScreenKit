// Adds Tabler outline icons to the design system by name, then re-runs the icon importer.
//
//   npm run add:icons -- rocket planet confetti
//
// Browse names at https://tabler.io/icons (outline style). Each SVG is saved to icons/tabler/ (so
// the set can always be rebuilt) and then becomes available as <LineIcon name="rocket" />.
// For the rare icon that should be solid (a record dot), end the name with "-filled" to take
// Tabler's filled drawing instead: npm run add:icons -- player-record-filled
// Tabler is MIT-licensed; its licence is kept in icons/tabler/LICENSE.
import { existsSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

// Pinned so every machine gets identical drawings. Bump deliberately.
const TABLER_VERSION = '3.55.0';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const folder = join(root, 'icons', 'tabler');
const FILLED_SUFFIX = '-filled';
const names = process.argv.slice(2).map((n) => n.trim().toLowerCase()).filter(Boolean);

if (!names.length) {
  console.error('Usage: npm run add:icons -- <tabler-icon-name> [more names…]');
  process.exit(1);
}

let added = 0;
for (const name of names) {
  if (!/^[a-z0-9-]+$/.test(name)) {
    console.error(`  ✗ "${name}" isn't a valid icon name`);
    continue;
  }
  const file = join(folder, `${name}.svg`);
  if (existsSync(file)) {
    console.log(`  • ${name} is already in the set`);
    continue;
  }
  const filled = name.endsWith(FILLED_SUFFIX);
  const source = filled ? `filled/${name.slice(0, -FILLED_SUFFIX.length)}` : `outline/${name}`;
  const url = `https://cdn.jsdelivr.net/npm/@tabler/icons@${TABLER_VERSION}/icons/${source}.svg`;
  const response = await fetch(url);
  const svg = response.ok ? await response.text() : '';
  if (!svg.trimStart().startsWith('<svg')) {
    console.error(`  ✗ ${name}: not found in Tabler ${TABLER_VERSION} (check the name at tabler.io/icons)`);
    continue;
  }
  writeFileSync(file, svg, 'utf8');
  console.log(`  ✓ ${name}`);
  added += 1;
}

if (added) execFileSync(process.execPath, [join(root, 'scripts', 'import-svg-icons.mjs'), folder], { stdio: 'inherit' });
