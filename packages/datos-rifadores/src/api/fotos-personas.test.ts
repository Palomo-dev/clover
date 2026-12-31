import { describe, expect, it } from 'vitest';
import { ventaDesdeApi } from './repositorio-api';
import { conversacionDesdeApi, grupoDesdeApi, mensajeDesdeApi, type ConversacionApi } from './social';

const BASE = 'https://api.ejemplo.test';
const FOTO = '/perfiles/US-200051/foto?v=0a1b2c3d';
const FILA: ConversacionApi = {
  codigo: 'CV-1', tipo: 'directa', nombre: 'laura.r', contraparte: null, rifa: null, miembros: null, vista_previa: 'Hola',
  ultimo_mensaje_en: '2026-12-30T10:00:00-05:00', no_leidos: 0, silenciada: false, estado: 'activa', solicitud: null,
};

describe('la foto de cada persona llega a la app de quien rifa', () => {
  it('en la bandeja, y la del grupo como ruta con sesión', () => {
    expect(conversacionDesdeApi({ ...FILA, foto_url: FOTO }, BASE).foto).toBe(BASE + FOTO);
    expect(conversacionDesdeApi({ ...FILA, contraparte: { codigo: 'US-200051', nombre: 'laura.r', foto_url: FOTO } }, BASE).foto).toBe(BASE + FOTO);
    expect(conversacionDesdeApi(FILA, BASE)).not.toHaveProperty('foto');
    const grupo = '/grupos/CV-2/foto?v=3eb084ad';
    expect(conversacionDesdeApi({ ...FILA, tipo: 'grupo', foto_url: grupo }, BASE).foto).toBe(grupo);
    expect(grupoDesdeApi({ codigo: 'CV-2', nombre: 'Parche', miembros: 2, foto_url: grupo })).toMatchObject({ conFoto: true, foto: grupo });
  });

  it('en cada mensaje de un grupo y en cada venta', () => {
    const m = { id: 'M1', tipo: 'texto', autor: { codigo: 'US-200051', nombre: 'laura.r', es_yo: false, foto_url: FOTO }, texto: 'Hola', avisos: [], estado: 'visible', enviado_en: '2026-12-30T10:00:00-05:00' };
    expect(mensajeDesdeApi(m, 'CV-2', BASE)).toMatchObject({ alias: 'laura.r', fotoAutor: BASE + FOTO });
    const venta = { alias: 'laura.r', numeros: '0427', total: 10_000, hora: '2026-12-30T10:00:00-05:00', medio: 'pse' } as never as Parameters<typeof ventaDesdeApi>[0];
    expect(ventaDesdeApi({ ...venta, foto_url: FOTO }, BASE).comprador.foto).toBe(BASE + FOTO);
    expect(ventaDesdeApi({ ...venta, foto_url: null }, BASE).comprador).not.toHaveProperty('foto');
  });
});
