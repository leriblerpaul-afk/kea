/**
 * Base locale du web (sql.js + IndexedDB) : mêmes garanties que sur le téléphone,
 * et surtout rien de perdu au rechargement de la page.
 * @jest-environment node
 */
import { openExpoDb } from '../expoSql.web';
import { LocalStore } from '../local';

const mockFiles = new Map<string, unknown>();
jest.mock('@/lib/idb', () => ({
  idbGet: async (k: string) => mockFiles.get(k),
  idbSet: async (k: string, v: unknown) => void mockFiles.set(k, v),
  requestPersistentStorage: () => {},
}));

beforeAll(async () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const initSqlJs = require('sql.js');
  const g = globalThis as unknown as Record<string, unknown>;
  g.window = { initSqlJs: () => initSqlJs() }; // version Node : trouve son .wasm toute seule
  g.document = { addEventListener: () => {}, visibilityState: 'visible' };
});

async function openStore() {
  const s = new LocalStore(await openExpoDb('test.db'), 'couple-1', 'me');
  await s.migrate();
  return s;
}

describe('base locale web', () => {
  it('garde les données et la file d’envoi après un rechargement', async () => {
    const s1 = await openStore();
    await s1.save('wishes', [{ id: 'w1', title: 'Pique-nique', status: 'todo' }]);
    expect(mockFiles.has('db:test.db')).toBe(true);

    const s2 = await openStore(); // « rechargement de la page »
    expect(await s2.get('wishes', 'w1')).toMatchObject({ title: 'Pique-nique' });
    expect(await s2.pendingCount()).toBe(1);
  });

  it('annule une transaction en erreur sans rien enregistrer', async () => {
    const s = await openStore();
    await expect(
      s.db.transaction(async () => {
        await s.db.run(`INSERT INTO meta (key, value) VALUES ('x', '1')`);
        throw new Error('boum');
      }),
    ).rejects.toThrow('boum');
    expect(await s.getMeta('x')).toBeNull();
  });

  it('enchaîne les transactions simultanées sans les mélanger', async () => {
    const s = await openStore();
    await Promise.all(
      Array.from({ length: 5 }, (_, i) => s.save('wishes', [{ id: `c${i}`, title: `Envie ${i}`, status: 'todo' }])),
    );
    expect(await s.query('wishes', "id LIKE 'c%'")).toHaveLength(5);
  });
});
