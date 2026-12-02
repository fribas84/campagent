import { isDevLoginEnabled, safeReturnTo } from './dev-login';

describe('isDevLoginEnabled', () => {
  it('exige el flag y bloquea production aunque el flag esté en true', () => {
    expect(isDevLoginEnabled({ NODE_ENV: 'development', AUTH_DEV_LOGIN: 'true' })).toBe(true);
    expect(isDevLoginEnabled({ NODE_ENV: 'test', AUTH_DEV_LOGIN: 'true' })).toBe(true);
    expect(isDevLoginEnabled({ NODE_ENV: 'production', AUTH_DEV_LOGIN: 'true' })).toBe(false);
    expect(isDevLoginEnabled({ NODE_ENV: 'development', AUTH_DEV_LOGIN: 'false' })).toBe(false);
    expect(isDevLoginEnabled({ NODE_ENV: 'development', AUTH_DEV_LOGIN: 'TRUE' })).toBe(false);
    expect(isDevLoginEnabled({ NODE_ENV: 'development' })).toBe(false);
  });
});

describe('safeReturnTo', () => {
  it('acepta paths internos y rechaza urls absolutas', () => {
    expect(safeReturnTo('/e/camp/registro')).toBe('/e/camp/registro');
    expect(safeReturnTo('https://evil.test')).toBe('/eventos');
    expect(safeReturnTo('//evil.test')).toBe('/eventos');
    expect(safeReturnTo('eventos')).toBe('/eventos');
    expect(safeReturnTo(undefined)).toBe('/eventos');
  });
});
