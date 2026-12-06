import { frenchError } from '../errors';

describe('frenchError', () => {
  it('traduit une coupure réseau', () => {
    expect(frenchError(new TypeError('Network request failed'))).toMatch(/Pas de connexion/);
  });
  it('garde les messages SQL déjà en français', () => {
    expect(frenchError({ message: 'Cet espace a déjà deux membres' })).toBe('Cet espace a déjà deux membres');
    expect(frenchError({ message: 'Code introuvable' })).toBe('Code introuvable');
  });
  it('donne un message générique sinon', () => {
    expect(frenchError(null)).toBe('Une erreur inattendue est survenue.');
    expect(frenchError(new Error('boom'))).toBe('Une erreur est survenue (boom).');
  });
});
