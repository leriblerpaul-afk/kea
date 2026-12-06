import { LocalStore } from '../local';
import { groupByMonth, memoryCard, memoryTimeline } from '../memories';
import { queuePhotos } from '../photos';
import { memoryDb } from './support/helpers';

async function setup() {
  const s = new LocalStore(memoryDb(), 'couple-1', 'me');
  await s.migrate();
  await s.save('wish_categories', [{ id: 'wc', name: 'Nature', emoji: '🌲' }]);
  await s.save('wishes', [
    { id: 'w1', title: 'Lac de Vouglans', category_id: 'wc', status: 'done' },
    { id: 'w2', title: 'Saut du Doubs', category_id: 'wc', status: 'done' },
    { id: 'w3', title: 'Montgolfière', status: 'todo' },
  ]);
  await s.save('memories', [
    { id: 'm1', wish_id: 'w1', happened_on: '2026-07-14', notes: 'Baignade' },
    { id: 'm2', wish_id: 'w2', happened_on: '2026-08-02' },
    { id: 'm3', wish_id: 'w3', happened_on: '2026-06-01' },
  ]);
  return s;
}

describe('souvenirs', () => {
  it('frise du plus récent au plus ancien, sans les envies remises à faire', async () => {
    const s = await setup();
    await queuePhotos(s, 'm1', [{ id: 'p1', uri: 'file:///p1.jpg', width: 10, height: 10, size: 1 }]);
    const t = await memoryTimeline(s);
    expect(t.map((c) => [c.wishTitle, c.emoji, c.photos.length])).toEqual([
      ['Saut du Doubs', '🌲', 0],
      ['Lac de Vouglans', '🌲', 1],
    ]);
    expect(t[1].memory.notes).toBe('Baignade');
  });

  it('fiche détaillée', async () => {
    const s = await setup();
    expect(await memoryCard(s, 'm1')).toMatchObject({ wishTitle: 'Lac de Vouglans', categoryName: 'Nature' });
    await s.remove('memories', ['m1']);
    expect(await memoryCard(s, 'm1')).toBeNull();
  });

  it('regroupe par mois', () => {
    const g = groupByMonth([{ memory: { happened_on: '2026-08-02' } }, { memory: { happened_on: '2026-08-01' } }, { memory: { happened_on: '2026-07-14' } }]);
    expect(g.map((x) => [x.key, x.data.length])).toEqual([
      ['2026-08', 2],
      ['2026-07', 1],
    ]);
  });
});
