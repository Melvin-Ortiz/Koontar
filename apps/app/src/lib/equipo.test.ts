import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({ Platform: { OS: 'web' } }));
const { leerEquipo } = await import('./equipo');

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS';
const KIT = 'like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko)';

describe('equipo', () => {
  it.each([
    // Safari 26 sigue diciendo iOS 18.
    [`${IPHONE} 18_6 ${KIT} Version/26.0 Mobile/15E148 Safari/604.1`, 5, 'ios', 'safari', 26],
    [`${IPHONE} 16_3 ${KIT} Version/16.3 Mobile/15E148 Safari/604.1`, 5, 'ios', 'safari', 16.3],
    [
      `${IPHONE} 18_5 ${KIT} CriOS/140.0.7339.39 Mobile/15E148 Safari/604.1`,
      5,
      'ios',
      'chrome',
      18.5,
    ],
    [`${IPHONE} 18_5 ${KIT} Mobile/15E148 Instagram 300.0`, 5, 'ios', 'dentro', 18.5],
    [`${IPHONE} 18_5 ${KIT} Mobile/15E148`, 5, 'ios', 'dentro', 18.5],
    [
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.4 Safari/605.1.15',
      5,
      'ios',
      'safari',
      18.4,
    ],
    [
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.4 Safari/605.1.15',
      0,
      'mac',
      'safari',
      18.4,
    ],
    [`${ANDROID} Chrome/140.0.0.0 Mobile Safari/537.36`, 5, 'android', 'chrome', null],
    [
      `${ANDROID} SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36`,
      5,
      'android',
      'samsung',
      null,
    ],
    [
      'Mozilla/5.0 (Android 15; Mobile; rv:140.0) Gecko/140.0 Firefox/140.0',
      5,
      'android',
      'firefox',
      null,
    ],
    [
      'Mozilla/5.0 (Linux; Android 15; SM-S921 Build/X; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/140.0.0.0 Mobile Safari/537.36',
      5,
      'android',
      'dentro',
      null,
    ],
    [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0',
      0,
      'otro',
      'edge',
      null,
    ],
  ])('%s', (ua, toques, sistema, navegador, version) => {
    expect(leerEquipo(ua, toques)).toMatchObject({ sistema, navegador, version });
  });

  it('distingue la tableta', () => {
    expect(leerEquipo(`${ANDROID} Chrome/140.0.0.0 Safari/537.36`, 5).tableta).toBe(true);
    expect(leerEquipo(`${ANDROID} Chrome/140.0.0.0 Mobile Safari/537.36`, 5).tableta).toBe(false);
  });
});
