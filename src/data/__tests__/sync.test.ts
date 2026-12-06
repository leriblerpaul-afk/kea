import { coalesceOutbox, LocalStore } from '../local';
import { SyncEngine } from '../sync';
import { FakeServer, memoryDb } from './support/helpers';

const COUPLE = 'c0000000-0000-0000-0000-000000000001';
const ALICE = 'a0000000-0000-0000-0000-00000000000a';
const BOB = 'b0000000-0000-0000-0000-00000000000b';

async function device(server: FakeServer, user: string) {
  const local = new LocalStore(memoryDb(), COUPLE, user);
  await local.migrate();
  const engine = new SyncEngine(local, server.remote());
  return { local, engine };
}

describe('synchro hors ligne', () => {
  it('garde les modifications hors ligne puis les envoie au retour du réseau', async () => {
    const server = new FakeServer();
    const alice = await device(server, ALICE);
    server.offline = true;

    await alice.local.save('wishes', [{ id: 'w1', title: 'Canyoning', status: 'todo', is_favorite: true }]);
    await alice.engine.sync();
    expect(alice.engine.state.status).toBe('offline');
    expect(alice.engine.state.pending).toBe(1);
    expect((await alice.local.query('wishes'))[0].title).toBe('Canyoning');

    server.offline = false;
    await alice.engine.sync();
    expect(alice.engine.state.status).toBe('idle');
    expect(alice.engine.state.pending).toBe(0);
    const remote = server.table('wishes').get('w1')!;
    expect(remote).toMatchObject({ title: 'Canyoning', is_favorite: true, couple_id: COUPLE, created_by: ALICE });
    // la version locale reprend l'horodatage officiel du serveur
    expect((await alice.local.get('wishes', 'w1'))!.updated_at).toBe(remote.updated_at);
  });

  it('partage les données entre les deux téléphones', async () => {
    const server = new FakeServer();
    const alice = await device(server, ALICE);
    const bob = await device(server, BOB);

    await alice.local.save('events', [
      { id: 'e1', title: 'Resto', start_at: '2026-12-10T19:00:00Z', end_at: '2026-12-10T21:00:00Z', visibility: 'shared' },
    ]);
    await alice.engine.sync();
    await bob.engine.sync();
    const seen = await bob.local.query('events');
    expect(seen.map((e) => e.title)).toEqual(['Resto']);
    expect(seen[0].created_by).toBe(ALICE);
    expect(seen[0].all_day).toBe(false);
  });

  it('applique « dernière écriture gagnante »', async () => {
    const server = new FakeServer();
    const alice = await device(server, ALICE);
    const bob = await device(server, BOB);
    await alice.local.save('wishes', [{ id: 'w1', title: 'Kayak', status: 'todo' }]);
    await alice.engine.sync();
    await bob.engine.sync();

    await alice.local.save('wishes', [{ id: 'w1', title: 'Kayak sur le Doubs' }]);
    await bob.local.save('wishes', [{ id: 'w1', title: 'Kayak à Ornans' }]);
    await alice.engine.sync();
    await bob.engine.sync(); // Bob envoie en dernier : il gagne
    await alice.engine.sync();

    expect((await alice.local.get('wishes', 'w1'))!.title).toBe('Kayak à Ornans');
    expect((await bob.local.get('wishes', 'w1'))!.title).toBe('Kayak à Ornans');
    expect((await alice.local.get('wishes', 'w1'))!.status).toBe('todo'); // champs non modifiés conservés
  });

  it("n'écrase jamais une modification locale pas encore envoyée", async () => {
    const server = new FakeServer();
    const alice = await device(server, ALICE);
    const bob = await device(server, BOB);
    await alice.local.save('wishes', [{ id: 'w1', title: 'Poterie', status: 'todo' }]);
    await alice.engine.sync();
    await bob.engine.sync();

    await bob.local.save('wishes', [{ id: 'w1', status: 'done' }]);
    await alice.local.save('wishes', [{ id: 'w1', title: 'Poterie à Besançon' }]);
    await alice.engine.sync();
    // Bob reçoit la version d'Alice alors que sa propre modification attend : il la garde.
    await bob.engine.pull(COUPLE);
    expect((await bob.local.get('wishes', 'w1'))!.status).toBe('done');
  });

  it('propage les suppressions', async () => {
    const server = new FakeServer();
    const alice = await device(server, ALICE);
    const bob = await device(server, BOB);
    await alice.local.save('wishes', [{ id: 'w1', title: 'Karting', status: 'todo' }]);
    await alice.engine.sync();
    await bob.engine.sync();
    await bob.local.remove('wishes', ['w1']);
    await bob.engine.sync();
    await alice.engine.sync();
    expect(await alice.local.query('wishes')).toHaveLength(0);
    expect(server.table('wishes').get('w1')!.deleted_at).toBeTruthy();
  });

  it('une ligne refusée par le serveur ne bloque pas les autres', async () => {
    const server = new FakeServer();
    const alice = await device(server, ALICE);
    server.rejectTitle = 'INTERDIT';
    await alice.local.save('wishes', [
      { id: 'w1', title: 'Badminton', status: 'todo' },
      { id: 'w2', title: 'INTERDIT', status: 'todo' },
      { id: 'w3', title: 'Snorkeling', status: 'todo' },
    ]);
    await alice.engine.sync();
    expect([...server.table('wishes').keys()].sort()).toEqual(['w1', 'w3']);
    expect(alice.engine.rejected.map((r) => r.rowId)).toEqual(['w2']);
    expect(alice.engine.state.pending).toBe(0);
  });

  it('pagine les gros volumes', async () => {
    const server = new FakeServer();
    const alice = await device(server, ALICE);
    const bob = await device(server, BOB);
    const many = Array.from({ length: 1200 }, (_, i) => ({
      id: `e${i}`,
      title: `Nuit ${i}`,
      start_at: '2026-12-01T21:00:00Z',
      end_at: '2026-12-02T07:00:00Z',
      visibility: 'shared' as const,
    }));
    for (let i = 0; i < many.length; i += 100) {
      await alice.local.save('events', many.slice(i, i + 100));
      await alice.engine.sync();
    }
    await bob.engine.sync();
    expect(await bob.local.query('events')).toHaveLength(1200);
  });
});

describe('coalesceOutbox', () => {
  it('garde la position de la 1re modification et le dernier contenu', () => {
    const groups = coalesceOutbox([
      { id: 1, table_name: 'wishes', row_id: 'A', payload: '{"title":"v1"}' },
      { id: 2, table_name: 'events', row_id: 'B', payload: '{"wish_id":"A"}' },
      { id: 3, table_name: 'wishes', row_id: 'A', payload: '{"title":"v2"}' },
    ]);
    expect(groups.map((g) => [g.table, g.rowId, g.payload, g.ids])).toEqual([
      ['wishes', 'A', { title: 'v2' }, [1, 3]],
      ['events', 'B', { wish_id: 'A' }, [2]],
    ]);
  });
});

describe('nouvelle colonne pas encore créée sur Supabase', () => {
  it("envoie quand même l'événement, sans la colonne inconnue (aucune perte)", async () => {
    const server = new FakeServer();
    server.unknownColumns.set('events', ['reminders']);
    const alice = await device(server, ALICE);
    await alice.local.save('events', [
      { id: 'e1', title: 'Dentiste', start_at: '2026-12-10T08:00:00Z', end_at: '2026-12-10T09:00:00Z', visibility: 'shared', reminders: '60' },
    ]);
    await alice.engine.sync();
    expect(alice.engine.state.status).toBe('idle');
    expect(alice.engine.rejected).toEqual([]);
    expect(server.table('events').get('e1')).toMatchObject({ title: 'Dentiste' });
    expect(server.table('events').get('e1')).not.toHaveProperty('reminders');
    expect(alice.engine.state.pending).toBe(0);
  });
});

describe('base locale d’une version précédente', () => {
  it('ajoute les nouvelles colonnes sans toucher aux données', async () => {
    const db = memoryDb();
    await db.exec(`CREATE TABLE events (id TEXT PRIMARY KEY NOT NULL, couple_id TEXT, title TEXT, start_at TEXT, end_at TEXT, deleted_at TEXT)`);
    await db.run(`INSERT INTO events (id, couple_id, title, start_at, end_at) VALUES ('old', ?, 'Ciné', '2026-12-01T20:00:00Z', '2026-12-01T22:00:00Z')`, [COUPLE]);
    const local = new LocalStore(db, COUPLE, ALICE);
    await local.migrate();
    expect(await local.get('events', 'old')).toMatchObject({ title: 'Ciné', reminders: null });
    await local.save('events', [{ id: 'old', reminders: '1440' }]);
    expect(await local.get('events', 'old')).toMatchObject({ title: 'Ciné', reminders: '1440' });
  });
});
