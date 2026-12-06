/**
 * Logo Tandem : un calendrier dont un jour porte deux ronds qui se chevauchent (vous deux).
 * Géométrie partagée entre le composant <Logo> et le script qui génère les icônes PNG.
 * Repère : 200 × 200.
 */
export interface LogoColors {
  page: string; // fond du calendrier
  header: string; // bandeau du haut (couleur principale du thème)
  rings: string; // anneaux de reliure
  cells: string; // jours
  dotA: string; // rond 1 (accent)
  dotB: string; // rond 2 (principal)
}

export const LOGO = {
  body: { x: 28, y: 44, w: 144, h: 128, r: 28 },
  header: 'M28 72 a28 28 0 0 1 28 -28 h88 a28 28 0 0 1 28 28 v12 h-144 Z',
  rings: [
    { x: 64, y: 28, w: 12, h: 32, r: 6 },
    { x: 124, y: 28, w: 12, h: 32, r: 6 },
  ],
  cells: [
    [58, 104], [86, 104], [114, 104], [142, 104],
    [58, 128], [86, 128],
    [58, 152], [86, 152], [114, 152], [142, 152],
  ] as [number, number][],
  cellSize: 14,
  dots: { a: [118, 128] as [number, number], b: [138, 128] as [number, number], r: 13 },
};

/** SVG complet (pour les icônes). `pad` réduit le dessin vers le centre (zone sûre Android). */
export function logoSvg(c: LogoColors, opts: { size?: number; background?: string; scale?: number } = {}): string {
  const { size = 1024, background, scale = 1 } = opts;
  const t = (200 - 200 * scale) / 2;
  const cs = LOGO.cellSize;
  const parts = [
    background ? `<rect width="200" height="200" fill="${background}"/>` : '',
    `<g transform="translate(${t} ${t}) scale(${scale})">`,
    `<rect x="${LOGO.body.x}" y="${LOGO.body.y}" width="${LOGO.body.w}" height="${LOGO.body.h}" rx="${LOGO.body.r}" fill="${c.page}"/>`,
    `<path d="${LOGO.header}" fill="${c.header}"/>`,
    ...LOGO.rings.map((r) => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" rx="${r.r}" fill="${c.rings}"/>`),
    ...LOGO.cells.map(([x, y]) => `<rect x="${x - cs / 2}" y="${y - cs / 2}" width="${cs}" height="${cs}" rx="4" fill="${c.cells}"/>`),
    `<circle cx="${LOGO.dots.a[0]}" cy="${LOGO.dots.a[1]}" r="${LOGO.dots.r}" fill="${c.dotA}"/>`,
    `<circle cx="${LOGO.dots.b[0]}" cy="${LOGO.dots.b[1]}" r="${LOGO.dots.r}" fill="${c.dotB}" fill-opacity="0.9"/>`,
    '</g>',
  ];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 200 200">${parts.join('')}</svg>`;
}
