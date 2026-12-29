import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ErrorDatos, type PorQueVideo, type Regalo } from '@clover/datos-compradores';
import { crearTraductor } from '@clover/ui-web';
import { traducida } from '@/idiomas';
import { EN } from '@/idiomas/en';
import { PT } from '@/idiomas/pt';
import { vistaDeGente, rutaPersona } from './comunidad';
import { destinoTapado, dondeMirar, motivosNoLlego } from './regalo';
import { resumenDatos } from './regalo-datos';
import { enFrase, mensajeError, nombreCorto, tituloMio } from './regalo-piezas';
import { llamado } from './regalos-lista';
import { conArticulo, juntarPedidos, opcionesNoInteresa } from './video-gustos';

const regalo = (x: Partial<Regalo>): Regalo => ({ id: 'RG-1', que: '1 bono de $ 100.000', tipo: 'bono', valor: 100_000, eligeEn: '2026-12-01T18:00:00-05:00', rifador: 'Motos del Valle S.A.S.', ...x }) as Regalo;
const video = (x: Partial<PorQueVideo>): PorQueVideo => ({ videoId: 'v', razones: [], regla: '', motivos: ['categoria', 'precio', 'repetido', 'rifador', 'video'], puedeAjustar: true, ...x });

describe('regalos', () => {
  it('dice el regalo en singular y al rifador sin su sigla', () => {
    expect([enFrase('1 bono de $ 100.000'), tituloMio('1 casco integral'), nombreCorto('Motos del Valle S.A.S.')]).toEqual(['bono de $ 100.000', 'Casco integral', 'Motos del Valle']);
  });

  it('pide lo que toca en cada etapa', () => {
    const r = regalo({ mio: { que: '1 bono de $ 100.000', datosHasta: '2026-12-08T18:00:00-05:00' } as Regalo['mio'] });
    expect(llamado(r, 'ganaste').accion).toBe('Dejar mis datos');
    expect(llamado(r, 'falta').titulo).toBe('Deja tus datos antes del 08/12/2026');
    expect(llamado(r, 'llego')).toEqual({ etiqueta: 'Falta que confirmes', titulo: '¿Ya te llegó tu bono de $ 100.000?', accion: 'Responder' });
    expect(llamado(r, 'persona').etiqueta).toBe('Con Clover');
  });

  it('manda a revisar donde de verdad llega y nunca muestra el dato completo', () => {
    const nequi = regalo({ tipo: 'dinero', mio: { datos: { medio: 'nequi', numero: '3005553333' } } as Regalo['mio'] });
    expect(dondeMirar(nequi)).toBe('Mira tu Nequi antes de responder.');
    expect(destinoTapado(nequi.mio)).toBe('*** 3333');
    expect(destinoTapado({ datos: { correo: 'laura@ejemplo.com' } } as Regalo['mio'])).toBe('lau***@ejemplo.com');
    expect(motivosNoLlego(regalo({ tipo: 'producto' }))[0]?.texto).toBe('No me ha llegado');
    expect(motivosNoLlego(nequi)[0]).toMatchObject({ texto: 'No veo la plata', apoyo: 'Revisé Nequi y no aparece' });
  });

  it('el resumen de los datos sale según el tipo', () => {
    expect(resumenDatos(regalo({}), { correo: 'a@b.co' })[0]).toEqual(['Correo', 'a@b.co']);
    expect(resumenDatos(regalo({ tipo: 'dinero' }), { medio: 'cuenta', banco: 'Banco Uno', tipoCuenta: 'ahorros', numero: '12345678', titular: 'Laura' }).map(([k]) => k)).toEqual(['Lo recibes en', 'Número', 'Tipo de cuenta', 'A nombre de', 'Documento', 'Valor']);
  });

  it('muestra lo que explica el servidor, salvo cuando es la conexión', () => {
    expect(mensajeError(new ErrorDatos('conflicto' as ErrorDatos['codigo'], 'Ya confirmaste este regalo.'), 'Intenta de nuevo.')).toBe('Ya confirmaste este regalo.');
    expect(mensajeError(new ErrorDatos('sin_conexion', 'fetch failed'), 'Intenta de nuevo.')).toBe('Intenta de nuevo.');
    expect(mensajeError(new Error('x'), 'Intenta de nuevo.')).toBe('Intenta de nuevo.');
  });
});

describe('¿Qué no te gustó?', () => {
  it('pone el artículo a cada categoría', () => {
    expect(['Carros', 'Motos', 'Tecnología', 'Hogar', 'El apartamento', 'Herramientas'].map(conArticulo)).toEqual(['Los carros', 'Las motos', 'La tecnología', 'El hogar', 'El apartamento', 'Las herramientas']);
  });

  it('solo ofrece los motivos que el servidor atiende', () => {
    expect(opcionesNoInteresa(video({ categoria: 'las motos' })).map((o) => o.texto)).toEqual(['No me interesan las motos', 'Está muy caro para mí', 'Ya lo vi muchas veces', 'No quiero ver a este rifador', 'Solo este video']);
    expect(opcionesNoInteresa(video({ motivos: ['categoria', 'video'] })).map((o) => o.clave)).toEqual(['categoria', 'video']);
  });

  it('en un combo pregunta por categoría y junta los premios en un solo pedido', () => {
    const combo = video({
      motivos: ['categoria', 'varios_premios', 'precio'],
      premios: [
        { id: 'p1', categoria: 'Vivienda' },
        { id: 'p2', categoria: 'Carros' },
        { id: 'p3', categoria: 'Carros' },
      ] as PorQueVideo['premios'],
    });
    const opciones = opcionesNoInteresa(combo);
    expect(opciones.map((o) => o.texto)).toEqual(['La vivienda', 'Los carros', 'Las rifas con varios premios', 'El precio del boleto']);
    expect(juntarPedidos(opciones)).toEqual([{ motivo: 'categoria', premios: ['p1', 'p2', 'p3'] }, { motivo: 'varios_premios' }, { motivo: 'precio' }]);
    expect(juntarPedidos(opciones.slice(3))).toEqual([{ motivo: 'precio' }]);
  });
});

describe('gente', () => {
  it('cada dirección abre su lista y cada persona su perfil', () => {
    expect(['amigos', 'siguiendo', 'seguidores', 'publico', null].map(vistaDeGente)).toEqual(['amigos', 'rifadores', 'seguidores', null, null]);
    expect(rutaPersona({ id: 'x', tipo: 'comprador', nombre: 'caro.g', alias: 'caro.g' }, 'comunidad')).toBe('/compradores/caro.g?desde=comunidad');
    expect(rutaPersona({ id: 'motos-del-valle', tipo: 'rifador', nombre: 'Motos del Valle' }, 'perfil')).toBe('/rifadores/motos-del-valle?desde=perfil');
  });
});

describe('idiomas', () => {
  const traducir = crearTraductor('en', EN);
  /** Estas las traduce el paquete de componentes. */
  const DEL_PAQUETE = ['Reintentar', 'Entendido', 'Atrás'];
  const huecos = (t: string) => (t.match(/\{\w+\}/g) ?? []).sort().join();
  it('inglés y portugués tienen las mismas frases, con los mismos huecos', () => {
    expect(Object.keys(PT).sort()).toEqual(Object.keys(EN).sort());
    for (const [es, en] of Object.entries(EN)) {
      expect(huecos(en), es).toBe(huecos(es));
      expect(huecos(PT[es] as string), es).toBe(huecos(es));
    }
  });

  it('solo dice traducidas las pantallas que lo están', () => {
    expect(['/rifas', '/rifas/moto', '/perfil/idioma', '/bienvenida'].every(traducida)).toBe(true);
    expect(['/rifas/para-ti', '/rifas/moto/numeros', '/boletos', '/perfil', '/comunidad'].some(traducida)).toBe(false);
  });

  it('las frases fijas de Rifas y de la ficha están en el diccionario', () => {
    const faltan: string[] = [];
    for (const archivo of ['src/app/rifas/page.tsx', 'src/app/rifas/[rifa]/page.tsx', 'src/locales/cuenta2026/region.tsx']) {
      for (const [, frase] of readFileSync(archivo, 'utf8').matchAll(/\bt\('((?:[^'\\]|\\.)*)'\)/g)) if (frase && traducir(frase) === frase && !DEL_PAQUETE.includes(frase)) faltan.push(`${archivo}: ${frase}`);
    }
    expect(faltan).toEqual([]);
  });
});
