import { describe, expect, it } from 'vitest';
import { fotoEnAncho, opcionesDeFoto } from './fotos';

const API = 'https://api.test';

describe('fotos en el ancho que se ve', () => {
  it('pide el menor ancho que alcanza', () => {
    const foto = `${API}/rifas/RF-1/premios/2/fotos/1`;
    expect([48, 320, 321, 1200, 4000].map((p) => fotoEnAncho(foto, p).split('ancho=')[1])).toEqual(['320', '320', '800', '1600', '1600']);
  });

  it('reconoce las fotos del servidor y respeta su consulta', () => {
    for (const ruta of ['/rifas/RF-1/portada', '/rifas/RF-1/fotos/3', '/rifas/RF-1/video/portada', '/videos/V-1/portada', '/perfiles/P-1/foto']) {
      expect(fotoEnAncho(API + ruta, 100)).toBe(`${API}${ruta}?ancho=320`);
    }
    expect(fotoEnAncho('/grupos/CV-9/foto?enlace=ab', 100)).toBe('/grupos/CV-9/foto?enlace=ab&ancho=320');
    expect(fotoEnAncho('/grupos/CV-9/foto?ancho=800', 100)).toBe('/grupos/CV-9/foto?ancho=800');
  });

  it('no toca lo que no sale en varios anchos', () => {
    for (const url of ['blob:https://x/1', 'data:image/png;base64,AA', '/moto.jpg', `${API}/videos/V-1/contenido`, 'file:///a/portada.jpg']) {
      expect(fotoEnAncho(url, 100)).toBe(url);
      expect(opcionesDeFoto(url)).toBeUndefined();
    }
  });
});
