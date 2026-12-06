import { formatBytes } from '../format';

describe('formatBytes', () => {
  it.each([
    [0, '0 Ko'],
    [500, '500 octets'],
    [250_000, '244 Ko'],
    [12_400_000, '11,8 Mo'],
    [1024 ** 3, '1,0 Go'],
  ])('%d → %s', (bytes, expected) => {
    expect(formatBytes(bytes)).toBe(expected);
  });
});
