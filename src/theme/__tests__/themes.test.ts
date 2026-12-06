import { contrastRatio, readableTextOn } from '../contrast';
import { THEMES, THEME_ORDER } from '../themes';

describe('thèmes', () => {
  it('propose les 5 thèmes demandés', () => {
    expect(THEME_ORDER).toEqual(['kea', 'jura', 'polynesie', 'nuit', 'pastel']);
    expect(THEMES.nuit.dark).toBe(true);
  });

  describe.each(THEME_ORDER)('contrastes du thème %s', (id) => {
    const c = THEMES[id].colors;
    const pairs: [string, string, string, number][] = [
      ['texte / fond', c.text, c.background, 4.5],
      ['texte / surface', c.text, c.surface, 4.5],
      ['texte / surface secondaire', c.text, c.surfaceAlt, 4.5],
      ['texte secondaire / fond', c.textMuted, c.background, 4.5],
      ['texte secondaire / surface', c.textMuted, c.surface, 4.5],
      ['bouton principal', c.onPrimary, c.primary, 4.5],
      ['accent', c.onAccent, c.accent, 4.5],
      ['danger', c.onDanger, c.danger, 4.5],
    ];
    it.each(pairs)('%s ≥ AA', (_label, fg, bg, min) => {
      expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(min);
    });
  });

  it('choisit un texte lisible sur une couleur de catégorie', () => {
    expect(readableTextOn('#FFE066')).toBe('#1A1A1A');
    expect(readableTextOn('#1E3A8A')).toBe('#FFFFFF');
  });
});
