/**
 * Génère les icônes PNG (app, Android adaptative, splash, web app) à partir du logo.
 * Usage : node --experimental-strip-types scripts/make-icons.ts
 * Nécessite Chrome (ou Chromium), playwright-core (PLAYWRIGHT_CORE=chemin du module) et ImageMagick.
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

import { logoSvg, type LogoColors } from '../src/components/logoShape.ts';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_CORE ?? 'playwright-core');

const BG = '#F6F4EC';
const COLORS: LogoColors = {
  page: '#FFFFFF',
  header: '#566628',
  rings: '#2B3010',
  cells: '#CDD0C3',
  dotA: '#F2711C',
  dotB: '#566628',
};
/** Icône monochrome Android (« icônes à thème ») : silhouette pleine ; le blanc est rendu transparent ensuite. */
function monochrome(): string {
  return logoSvg({ page: '#000', header: '#000', rings: '#000', cells: '#fff', dotA: '#fff', dotB: '#fff' }, { size: 1024, scale: 0.62 });
}

const outputs: { file: string; svg: string; size: number }[] = [
  { file: 'assets/images/icon.png', size: 1024, svg: logoSvg(COLORS, { size: 1024, background: BG, scale: 0.92 }) },
  // Android : le dessin doit tenir dans le cercle central (66 %)
  { file: 'assets/images/android-icon-foreground.png', size: 1024, svg: logoSvg(COLORS, { size: 1024, scale: 0.62 }) },
  { file: 'assets/images/android-icon-monochrome.png', size: 1024, svg: monochrome() },
  { file: 'assets/images/splash-icon.png', size: 512, svg: logoSvg(COLORS, { size: 512 }) },
  { file: 'public/icons/apple-touch-icon.png', size: 180, svg: logoSvg(COLORS, { size: 180, background: BG, scale: 0.86 }) },
  { file: 'public/icons/icon-192.png', size: 192, svg: logoSvg(COLORS, { size: 192, background: BG, scale: 0.92 }) },
  { file: 'public/icons/icon-512.png', size: 512, svg: logoSvg(COLORS, { size: 512, background: BG, scale: 0.92 }) },
  { file: 'public/icons/icon-maskable-512.png', size: 512, svg: logoSvg(COLORS, { size: 512, background: BG, scale: 0.7 }) },
];

const browser = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await browser.newPage();
for (const o of outputs) {
  await page.setViewportSize({ width: o.size, height: o.size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${o.svg}</body></html>`);
  const png = await page.locator('svg').screenshot({ omitBackground: true });
  writeFileSync(o.file, png);
  if (o.file.includes('monochrome')) execFileSync('convert', [o.file, '-fuzz', '20%', '-transparent', 'white', o.file]);
  console.log('✓', o.file);
}
await browser.close();
