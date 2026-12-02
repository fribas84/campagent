import { slugifyName } from './slug';

describe('slugifyName', () => {
  it('saca acentos y agrega un sufijo', () => {
    expect(slugifyName('Campamento de Verano 2026', 'a1b2')).toBe('campamento-de-verano-2026-a1b2');
    expect(slugifyName('¡El Durazno!', 'zz')).toBe('el-durazno-zz');
    expect(slugifyName('***', 'x')).toBe('evento-x');
  });
});
