import { describe, expect, it } from 'vitest';
import { ARRANQUE_MS, caminoDeCambio, caminoParaAbrir, caminoQueSigue, QUIETO_MS, SANO_MS, SIN_NUEVO_MS, VigiaVideo } from './vigia-video';

const con = () => {
  let t = 1_000;
  const v = new VigiaVideo(() => t);
  return { v, pasan: (ms: number) => void (t += ms) };
};

describe('VigiaVideo', () => {
  it('al arrancar da más tiempo que cuando ya se veía', () => {
    const { v, pasan } = con();
    v.va(0);
    pasan(QUIETO_MS + 1);
    expect(v.quieto).toBe(false);
    pasan(ARRANQUE_MS);
    expect(v.quieto).toBe(true);
  });

  it('si la imagen se queda quieta, lo nota', () => {
    const { v, pasan } = con();
    v.va(0);
    v.va(1);
    pasan(QUIETO_MS - 1);
    expect(v.quieto).toBe(false);
    v.va(1);
    pasan(2);
    expect(v.quieto).toBe(true);
    v.va(2);
    expect(v.quieto).toBe(false);
  });

  it('si deja de llegar video nuevo, lo nota aunque todavía quede guardado por mostrar', () => {
    const { v, pasan } = con();
    v.llega(40);
    for (let s = 0; s * 1_000 <= SIN_NUEVO_MS; s++) {
      v.va(s);
      v.llega(40);
      expect(v.quieto).toBe(false);
      pasan(1_000);
    }
    v.va(99);
    expect(v.quieto).toBe(true);
    v.llega(41);
    expect(v.quieto).toBe(false);
  });

  it('con pedazos cortos lo nota antes', () => {
    const { v, pasan } = con();
    v.va(0);
    v.va(1);
    v.llega(40, 2);
    pasan(5_001);
    v.va(6);
    v.llega(40, 2);
    expect(v.quieto).toBe(true);
  });

  it('abrir un camino caído muestra lo guardado unos segundos: eso no es estar bien', () => {
    const { v, pasan } = con();
    for (let s = 0; s * 1_000 <= SANO_MS; s++) {
      v.va(s);
      expect(v.sano).toBe(false);
      pasan(1_000);
    }
    v.va(99);
    expect(v.sano).toBe(true);
  });

  it('en pausa no cuenta', () => {
    const { v, pasan } = con();
    v.va(0);
    v.va(1);
    v.llega(1);
    pasan(60_000);
    v.descansa();
    expect(v.quieto).toBe(false);
  });
});

describe('por cuál camino se ve', () => {
  it('a quien ya ve por uno no se le mueve aunque el servidor cambie el orden o el otro se vaya y vuelva', () => {
    let a = caminoQueSigue('mux', { fuente: 'mux', respaldo: 'propio' });
    for (const [f, r] of [['propio', 'mux'], ['mux', undefined], ['mux', 'propio'], ['propio', 'mux']] as const) a = caminoQueSigue(a, { fuente: f, respaldo: r, sinSenal: ['mux'] });
    expect(a).toBe('mux');
  });

  it('si el suyo ya no está, pasa al que quedó; si falla, al otro, y sin otro abre el mismo', () => {
    expect(caminoQueSigue('mux', { fuente: 'propio' })).toBe('propio');
    const dos = { fuente: 'mux', respaldo: 'propio' };
    expect(caminoDeCambio('mux', dos)).toBe('propio');
    expect(caminoDeCambio('propio', dos)).toBe('mux');
    expect(caminoDeCambio('mux', { fuente: 'mux' })).toBe('mux');
  });

  it('abre el que tiene señal; si ninguno la tiene, el principal', () => {
    const dos = { fuente: 'propio', respaldo: 'mux' };
    expect(caminoParaAbrir(dos)).toBe('propio');
    expect(caminoParaAbrir({ ...dos, sinSenal: ['propio'] })).toBe('mux');
    expect(caminoParaAbrir({ ...dos, sinSenal: ['propio', 'mux'] })).toBe('propio');
    expect(caminoParaAbrir({ fuente: 'propio', sinSenal: ['propio'] })).toBe('propio');
    expect(caminoQueSigue('propio-viejo', { ...dos, sinSenal: ['propio'] })).toBe('mux');
  });

  it('al fallar no se va a uno sin señal, salvo que el suyo tampoco la tenga', () => {
    const dos = { fuente: 'propio', respaldo: 'mux' };
    expect(caminoDeCambio('propio', { ...dos, sinSenal: ['mux'] })).toBe('propio');
    expect(caminoDeCambio('propio', { ...dos, sinSenal: ['propio', 'mux'] })).toBe('mux');
    expect(caminoDeCambio('mux', { ...dos, sinSenal: ['propio'] })).toBe('mux');
  });
});
