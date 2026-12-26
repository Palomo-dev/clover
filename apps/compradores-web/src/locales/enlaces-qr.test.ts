import { describe, expect, it } from 'vitest';
import { DESTINO_QR } from './enlaces-qr';

describe('direcciones cortas de los códigos QR', () => {
  it('llevan a la pantalla que promete el documento', () => {
    expect(DESTINO_QR.v('clv-0427-7kq2')).toBe('/verificar?codigo=CLV-0427-7KQ2');
    expect(DESTINO_QR.r('rf-00142')).toBe('/rifas/RF-00142');
    expect(DESTINO_QR.r('mt-03')).toBe('/rifas/mt-03');
    expect(DESTINO_QR.s('rf-00231')).toBe('/rifas/RF-00231/sorteo');
    expect(DESTINO_QR.rc('00142')).toBe('/verificar?codigo=RC-00142');
  });

  it('no dejan salir del sitio ni cambiar de ruta', () => {
    expect(DESTINO_QR.r('../../x')).toBe('/rifas/..%2F..%2Fx');
    expect(DESTINO_QR.v('a&h=1')).toBe('/verificar?codigo=A%26H%3D1');
  });
});
