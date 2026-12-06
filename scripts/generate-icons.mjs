// Génère l'icône, l'icône adaptative Android et l'image de démarrage à partir de assets/svg/mascot.svg.
// Usage : npm i --no-save sharp && node scripts/generate-icons.mjs
import { readFileSync } from 'node:fs';
import sharp from 'sharp';

const mascot = readFileSync(new URL('../assets/svg/mascot.svg', import.meta.url), 'utf8');
const inner = mascot.replace(/<svg[^>]*>/, '').replace('</svg>', '');
const out = (f) => new URL(`../assets/images/${f}`, import.meta.url).pathname;

// Icône iOS / générique : fond dégradé crème, kea centré, coins gérés par le système.
const icon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
  <defs><radialGradient id="g" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="#FFF6E6"/><stop offset="1" stop-color="#F5D9A8"/></radialGradient></defs>
  <rect width="1024" height="1024" fill="url(#g)"/>
  <circle cx="512" cy="540" r="360" fill="#F2711C" opacity="0.12"/>
  <g transform="translate(112 112) scale(4)">${inner}</g>
</svg>`;
// Premier plan adaptatif Android : zone sûre = 66 % centraux.
const fg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><g transform="translate(232 222) scale(2.8)">${inner}</g></svg>`;
const mono = fg.replace(/fill="#[0-9A-Fa-f]{6}"/g, 'fill="#000000"').replace(/stroke="#[0-9A-Fa-f]{6}"/g, 'stroke="#000000"');
const splash = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200">${inner}</svg>`;

await sharp(Buffer.from(icon)).resize(1024, 1024).png().toFile(out('icon.png'));
await sharp(Buffer.from(fg)).resize(1024, 1024).png().toFile(out('android-icon-foreground.png'));
await sharp(Buffer.from(mono)).resize(1024, 1024).png().toFile(out('android-icon-monochrome.png'));
await sharp(Buffer.from(splash)).resize(512, 512).png().toFile(out('splash-icon.png'));
console.log('Icônes générées.');
