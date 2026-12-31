import { describe, expect, it } from 'vitest';
import { conversacionDe, elementoDescubrirDe, grupoDe, mensajeDe, preguntaDe, rifadorDePerfil, solicitudMensajeDe } from './mapeo-social';

const BASE = 'https://api.ejemplo.test';
const FOTO = '/perfiles/US-200005/foto?v=0a1b2c3d';

describe('la foto de cada persona llega a todas las pantallas', () => {
  it('en la bandeja, el chat y las solicitudes, con la dirección completa', () => {
    const fila = { codigo: 'CV-1', tipo: 'rifador', nombre: 'Motos del Valle S.A.S.', ultimo_mensaje_en: '2026-12-30T10:00:00-05:00', foto_url: FOTO };
    expect(conversacionDe(fila, BASE).foto).toBe(BASE + FOTO);
    // El detalle la trae en la contraparte.
    expect(conversacionDe({ ...fila, foto_url: undefined, contraparte: { codigo: 'US-200005', nombre: 'x', foto_url: FOTO } }, BASE).foto).toBe(BASE + FOTO);
    expect(conversacionDe({ ...fila, foto_url: null }, BASE)).not.toHaveProperty('foto');
    expect(solicitudMensajeDe({ codigo: 'CV-2', de: { codigo: 'US-1', nombre: 'laura.r', foto_url: FOTO }, enviada_en: '2026-12-30T10:00:00-05:00' }, BASE).foto).toBe(BASE + FOTO);
  });

  it('la de un grupo sigue siendo una ruta: se baja con sesión', () => {
    const ruta = '/grupos/CV-000930/foto?v=3eb084ad';
    expect(conversacionDe({ codigo: 'CV-000930', tipo: 'grupo', nombre: 'Rifadores pro', creada_en: '2026-12-30T10:00:00-05:00', foto_url: ruta }, BASE).foto).toBe(ruta);
  });

  it('de quien escribe en un grupo, de sus miembros, de quien pregunta y de quien responde', () => {
    const autor = { codigo: 'US-1', nombre: 'laura.r', es_yo: false, foto_url: FOTO };
    const m = { id: 'M1', tipo: 'texto', texto: 'Hola', enviado_en: '2026-12-30T10:00:00-05:00', avisos: [], autor };
    expect(mensajeDe(m, 'CV-1', undefined, BASE).fotoAutor).toBe(BASE + FOTO);
    expect(mensajeDe({ ...m, autor: { ...autor, es_yo: true } }, 'CV-1', undefined, BASE)).not.toHaveProperty('fotoAutor');
    const g = grupoDe({ codigo: 'CV-9', nombre: 'Parche' }, [{ codigo: 'US-1', nombre: 'laura.r', foto_url: FOTO }, { codigo: 'US-2', nombre: 'andres.m', foto_url: null }], [], (u) => u, null, BASE);
    expect(g.miembros.map((x) => x.foto)).toEqual([BASE + FOTO, undefined]);
    const p = preguntaDe({ codigo: 'P1', alias: 'laura.r', texto: '¿Es nueva?', creada_en: '2026-12-30T10:00:00-05:00', autor_foto_url: FOTO, respuesta: { texto: 'Sí', automatica: false, creada_en: '2026-12-30T11:00:00-05:00', foto_url: FOTO } }, 'RF-1', BASE);
    expect([p.foto, p.respuesta?.foto]).toEqual([BASE + FOTO, BASE + FOTO]);
  });

  it('de quien rifa, en su perfil y en Descubrir', () => {
    expect(rifadorDePerfil({ codigo: 'US-200005', nombre: 'Motos del Valle S.A.S.', foto_url: FOTO }, BASE).foto).toBe(BASE + FOTO);
    const e = elementoDescubrirDe({ codigo: 'VD-1', rifa: { codigo: 'RF-1', fecha_sorteo: '2027-01-15T22:00:00-05:00', cierre_ventas_en: '2027-01-14T23:00:00-05:00' }, rifador: { codigo: 'US-200005', nombre: 'Motos', foto_url: FOTO } }, BASE);
    expect(e.rifador.foto).toBe(BASE + FOTO);
  });
});
