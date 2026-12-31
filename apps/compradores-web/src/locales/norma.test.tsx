/**
 * Norma de Coljuegos (plan A-01 a A-14) en las pantallas, con repositorios falsos:
 * huella del boleto en C15 (coincide, no coincide, sin huella), estados No vendido y Ganador (C4), ventas en pausa
 * (C2, C4, C6), plazos tomados de los parámetros (C4, C8, C3) y la declaración de C14 subida con el `File` real.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { parametrosNorma, type Comprador, type Numero, type RepositorioCompradores, type VerificacionBoleto } from '@clover/datos-compradores';
import { crearRepositorioEjemplo } from '@clover/datos-compradores/ejemplo';

const LAURA: Comprador = {
  id: 'u-laura',
  nombre: 'Laura',
  apellido: 'Restrepo',
  alias: 'laura.r',
  ciudad: 'Medellín',
  correo: 'laura@ejemplo.com',
  celular: '300 123 4567',
  documentoTerminaEn: '4821',
  intereses: [],
  siguiendo: [],
  mayorDeEdad: true,
};

const h = vi.hoisted(() => ({
  repo: null as unknown as RepositorioCompradores,
  params: {} as Record<string, string>,
  busqueda: '',
  ruta: '/',
  comprador: null as Comprador | null,
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn() }),
  useParams: () => h.params,
  useSearchParams: () => new URLSearchParams(h.busqueda),
  usePathname: () => h.ruta,
}));
vi.mock('next/link', () => ({
  default: ({ href, children, ...resto }: { href: string; children: ReactNode }) => (
    <a href={href} {...resto}>
      {children}
    </a>
  ),
}));
vi.mock('next/image', () => ({ default: () => null }));
vi.mock('@/datos/proveedor', () => ({
  obtenerRepositorio: () => h.repo,
  useRepositorio: () => h.repo,
  useSesion: () => ({ comprador: h.comprador, cargando: false, refrescar: async () => {}, salir: async () => {}, marcarIngreso: async () => {} }),
  useHidratado: () => true,
  ensayo: false,
  ProveedorDatos: ({ children }: { children: ReactNode }) => children,
}));

import { Verificador } from '@/locales/f2/verificador';
import { Cuadricula, Leyenda } from '@/locales/f1/selector';
import { fichaGarantia } from '@/locales/f1/garantias';
import { TEXTO_HUELLA_COINCIDE, TEXTO_HUELLA_NO_COINCIDE } from '@/locales/huella';
import { textoEstadoNumero } from '@/locales/estados-numero';
import PaginaFicha from '@/app/rifas/[rifa]/page';
import PaginaNumeros from '@/app/rifas/[rifa]/numeros/page';
import PaginaPago from '@/app/compra/[reserva]/pago/page';
import PaginaFallido from '@/app/compra/[reserva]/fallido/page';
import PaginaEntrega from '@/app/boletos/[boleto]/premio/entrega/page';

const MOTO = 'moto-yamaha-mt03';
const HASH = '3f2a9c1e5b7d4e6f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7bb07d44aa';

/** El repositorio de ejemplo con algunos métodos cambiados. */
function con(base: RepositorioCompradores, cambios: Partial<Record<keyof RepositorioCompradores, unknown>>): RepositorioCompradores {
  return new Proxy(base, {
    get(objetivo, clave, receptor) {
      if (clave in cambios) return cambios[clave as keyof RepositorioCompradores];
      return Reflect.get(objetivo, clave, receptor);
    },
  });
}

beforeEach(() => {
  window.sessionStorage.clear();
  h.params = {};
  h.busqueda = '';
  h.comprador = null;
});
afterEach(cleanup);

describe('A-09 · Huella del boleto en C15', () => {
  const verificar = async (repo: RepositorioCompradores, titulo = 'Es real') => {
    render(<Verificador repo={repo} codigoInicial="CLV-0427-7KQ2" />);
    await screen.findByRole('heading', { name: titulo }, { timeout: 5000 });
  };
  const conHuella = (extra: Partial<Extract<VerificacionBoleto, { valido: true }>>) => {
    const base = crearRepositorioEjemplo({ latenciaMs: 0 });
    return con(base, {
      verificarBoleto: async (c: string) => {
        const v = await base.verificarBoleto(c);
        if (!v.valido) return v;
        // Sin sello (como hoy en la API): la huella de A-09 es la que se muestra.
        const { hash: _h, hashCoincide: _c, sello: _s, ...resto } = v;
        return { ...resto, ...extra };
      },
    });
  };

  it('la huella coincide: corta, en Geist Mono, con «Copiar huella» y la línea de que no se alteró', async () => {
    const escribir = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: escribir }, configurable: true });
    await verificar(conHuella({ hash: HASH, hashCoincide: true }));
    const huella = screen.getByRole('region', { name: 'Huella del boleto' });
    expect(within(huella).getByText('3f2a9c1e…b07d44aa').tagName).toBe('CODE');
    expect(within(huella).getByText('Prueba que el boleto no se alteró.')).toBeTruthy();
    expect(within(huella).getByText(TEXTO_HUELLA_COINCIDE)).toBeTruthy();
    await act(async () => {
      fireEvent.click(within(huella).getByRole('button', { name: 'Copiar huella' }));
    });
    expect(escribir).toHaveBeenCalledWith(HASH);
    expect(within(huella).getByText('Huella copiada.')).toBeTruthy();
  });

  it('la huella no coincide: aviso sobrio, sin decir que no se alteró', async () => {
    await verificar(conHuella({ hash: HASH, hashCoincide: false }), 'La prueba no coincide');
    expect(screen.getByText(TEXTO_HUELLA_NO_COINCIDE)).toBeTruthy();
    expect(screen.queryByText(TEXTO_HUELLA_COINCIDE)).toBeNull();
  });

  it('sin huella (la API todavía no la manda) no se muestra nada', async () => {
    await verificar(conHuella({}));
    expect(screen.queryByText('Huella del boleto')).toBeNull();
    expect(screen.queryByText('Prueba que el boleto no se alteró.')).toBeNull();
  });
});

describe('A-10 · Estados de los números con el vocabulario de la norma', () => {
  it('No vendido y Ganador salen de estadoColjuegos; «Tuyo» se conserva', () => {
    expect(textoEstadoNumero({ estado: 'disponible', estadoColjuegos: 'N' })).toBe('No vendido');
    expect(textoEstadoNumero({ estado: 'vendido', estadoColjuegos: 'G' })).toBe('Ganador');
    expect(textoEstadoNumero({ estado: 'tuyo', estadoColjuegos: 'V' })).toBe('Tuyo');
    expect(textoEstadoNumero({ estado: 'tuyo' }, { tuyoComo: 'vendido' })).toBe('Vendido');
    expect(textoEstadoNumero({ estado: 'reservado' })).toBe('Reservado');

    const celdas: Numero[] = [
      { numero: '0001', estado: 'disponible', estadoColjuegos: 'N' },
      { numero: '0058', estado: 'vendido', estadoColjuegos: 'G' },
      { numero: '0427', estado: 'tuyo' },
      { numero: '0002', estado: 'vendido', estadoColjuegos: 'V' },
    ];
    render(
      <>
        <Cuadricula celdas={celdas} elegidos={[]} columnas={10} foco={0} alFoco={() => {}} alElegir={() => {}} alCambiarBloque={() => {}} resaltado={null} etiqueta="Números" />
        <Leyenda extra={['no_vendido', 'ganador']} />
      </>,
    );
    expect(screen.getByRole('gridcell', { name: '0001, no vendido' }).className).toContain('is-no-vendido');
    expect(screen.getByRole('gridcell', { name: '0058, ganador' }).className).toContain('is-ganador');
    expect(screen.getByRole('gridcell', { name: '0427, ya es tuyo' })).toBeTruthy();
    expect(screen.getByRole('gridcell', { name: '0002, vendido' })).toBeTruthy();
    const leyenda = within(screen.getByRole('list', { name: 'Leyenda' }));
    for (const t of ['Libre', 'Elegido', 'Reservado', 'Vendido', 'Tuyo', 'No vendido', 'Ganador']) expect(leyenda.getByText(t)).toBeTruthy();
  });

  it('C4 después del cierre: los números sin vender dicen «No vendido» y la leyenda lo suma', async () => {
    const base = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: false });
    h.repo = con(base, {
      numeros: async (id: string, rango: { desde: number; hasta: number }) =>
        (await base.numeros(id, rango)).map((n) => (n.estado === 'disponible' ? { ...n, estadoColjuegos: 'N' as const } : n)),
    });
    h.params = { rifa: MOTO };
    h.ruta = `/rifas/${MOTO}/numeros`;
    render(<PaginaNumeros />);
    await screen.findByRole('grid', { name: /Números del 0000 al 0099/ }, { timeout: 5000 });
    expect(within(screen.getAllByRole('list', { name: 'Leyenda' })[0]!).getByText('No vendido')).toBeTruthy();
    expect(screen.getAllByRole('gridcell', { name: /no vendido$/ }).length).toBeGreaterThan(0);
  });
});

describe('A-14 · Ventas en pausa', () => {
  const MOTIVO = 'Revisión de Coljuegos';

  it('C4: lo dice con el motivo y «Reservar» queda deshabilitado con la explicación', async () => {
    h.repo = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: false, ventasSuspendidas: { motivo: MOTIVO } });
    h.params = { rifa: MOTO };
    h.ruta = `/rifas/${MOTO}/numeros`;
    render(<PaginaNumeros />);
    await screen.findByRole('grid', { name: /Números del 0000 al 0099/ }, { timeout: 5000 });
    expect(await screen.findByText('Las ventas están en pausa')).toBeTruthy();
    expect(screen.getByText(MOTIVO)).toBeTruthy();
    fireEvent.click(screen.getAllByRole('gridcell', { name: /disponible$/ })[0]!);
    const reservar = screen.getAllByRole('button', { name: 'Reservar 1' });
    expect(reservar.length).toBeGreaterThan(0);
    for (const b of reservar) {
      expect(b).toHaveProperty('disabled', true);
      expect(b.getAttribute('aria-describedby')).toBe('c4-pausa');
    }
    expect(document.getElementById('c4-pausa')?.textContent).toContain('no se puede reservar ni pagar');
  });

  it('C2: el botón «Elegir números» se ve, deshabilitado, junto al aviso', async () => {
    h.repo = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: false, ventasSuspendidas: { motivo: MOTIVO } });
    h.params = { rifa: MOTO };
    h.ruta = `/rifas/${MOTO}`;
    render(<PaginaFicha />);
    await screen.findAllByRole('heading', { name: 'Moto Yamaha MT-03 2027' }, { timeout: 5000 });
    expect((await screen.findAllByText('Las ventas están en pausa')).length).toBeGreaterThan(0);
    const botones = screen.getAllByRole('button', { name: 'Elegir números' });
    expect(botones.length).toBeGreaterThan(0);
    for (const b of botones) expect(b).toHaveProperty('disabled', true);
    expect(screen.queryByRole('link', { name: 'Elegir números' })).toBeNull();
  });

  it('C6: con una reserva hecha, dice que no se cobró y «Pagar» queda deshabilitado', async () => {
    const base = crearRepositorioEjemplo({ latenciaMs: 0 });
    const reserva = await base.reservar(MOTO, ['0500']);
    h.repo = con(base, {
      rifa: async (id: string) => {
        const f = await base.rifa(id);
        return { ...f, rifa: { ...f.rifa, ventasSuspendidas: { motivo: MOTIVO } } };
      },
    });
    h.comprador = LAURA;
    h.params = { reserva: reserva.id };
    h.ruta = `/compra/${reserva.id}/pago`;
    render(<PaginaPago />);
    const aviso = await screen.findByText('Las ventas están en pausa', undefined, { timeout: 5000 });
    expect(aviso.closest('#c6-pausa')?.textContent).toContain('Tu reserva no se cobró.');
    // El de la columna y el de la barra de abajo (celular).
    const botones = screen.getAllByRole('button', { name: /^Pagar/ });
    for (const pagar of botones) {
      expect(pagar.getAttribute('aria-disabled') === 'true' || (pagar as HTMLButtonElement).disabled).toBe(true);
    }
    expect(botones.some((b) => b.getAttribute('aria-describedby') === 'c6-pausa')).toBe(true);
  });
});

describe('Pago rechazado, reglamento y números por pagar', () => {
  const rechazada = async () => {
    const base = crearRepositorioEjemplo({ latenciaMs: 0 });
    const reserva = await base.reservar(MOTO, ['0500']);
    await base.pagar(reserva.id, 'pse', { simularRechazo: true });
    const liberarReserva = vi.fn(base.liberarReserva);
    h.repo = con(base, { liberarReserva });
    h.comprador = LAURA;
    h.params = { reserva: reserva.id };
    return { base, reserva, liberarReserva };
  };

  it('C8: con la reserva viva, «Intentar de nuevo» vuelve al pago y no suelta los números', async () => {
    const { reserva, liberarReserva } = await rechazada();
    h.busqueda = 'motivo=pago';
    render(<PaginaFallido />);
    const otra = await screen.findByRole('link', { name: 'Intentar de nuevo' }, { timeout: 5000 });
    expect(otra.getAttribute('href')).toBe(`/compra/${reserva.id}/pago`);
    expect(screen.getByText('Reservado para ti')).toBeTruthy();
    expect(screen.getByText(/Tu número sigue reservado mientras se acaba el tiempo\./)).toBeTruthy();
    expect(liberarReserva).not.toHaveBeenCalled();
  });

  it('C8: si la reserva ya no sirve, se vuelve a elegir', async () => {
    const { base, reserva } = await rechazada();
    await base.liberarReserva(reserva.id);
    h.busqueda = 'motivo=pago';
    render(<PaginaFallido />);
    expect(await screen.findByText('Disponible', undefined, { timeout: 5000 })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Volver a elegir' }).getAttribute('href')).toBe(`/rifas/${MOTO}/numeros?numeros=0500`);
  });

  it('C6: el reglamento es el de esa rifa y se abre al llegar a la ficha', async () => {
    await rechazada();
    render(<PaginaPago />);
    const enlace = await screen.findByRole('link', { name: 'reglamento' }, { timeout: 5000 });
    expect(enlace.getAttribute('href')).toBe(`/rifas/${MOTO}?ver=reglamento`);
    cleanup();
    h.params = { rifa: MOTO };
    h.busqueda = 'ver=reglamento';
    render(<PaginaFicha />);
    const { rifa } = await h.repo.rifa(MOTO);
    const dialogo = await screen.findByRole('dialog', { name: 'Reglamento completo' }, { timeout: 5000 });
    expect(within(dialogo).getAllByRole('listitem')).toHaveLength(rifa.reglas.length);
  });

  it('C4: un número tuyo sin pagar no se ve como uno que ya compraste', () => {
    const nada = () => undefined;
    const celdas: Numero[] = [{ numero: '0001', estado: 'tuyo' }, { numero: '0002', estado: 'tuyo', reservaId: 'R-1' }];
    render(<Cuadricula celdas={celdas} elegidos={[]} columnas={2} foco={0} alFoco={nada} alElegir={nada} alCambiarBloque={nada} resaltado={null} etiqueta="Números" />);
    expect(screen.getByRole('gridcell', { name: '0001, ya es tuyo' }).className).toContain('is-mio');
    const porPagar = screen.getByRole('gridcell', { name: '0002, guardado para ti, falta pagarlo' });
    expect(porPagar.className).toContain('is-reservado');
    expect(porPagar.className).not.toContain('is-mio');
  });
});

describe('A-01 a A-03 · Plazos tomados de los parámetros', () => {
  it('C4 dice los minutos de la reserva que dan los parámetros', async () => {
    h.repo = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: false, parametros: { reservaMinutos: 15 } });
    h.params = { rifa: MOTO };
    h.ruta = `/rifas/${MOTO}/numeros`;
    render(<PaginaNumeros />);
    await waitFor(() => expect(screen.getAllByText(/guardamos tus números 15 minutos mientras pagas/).length).toBeGreaterThan(0), { timeout: 5000 });
    expect(screen.queryByText(/10 minutos/)).toBeNull();
  });

  it('C8 (reserva vencida) dice los minutos de los parámetros', async () => {
    h.repo = crearRepositorioEjemplo({ latenciaMs: 0, parametros: { reservaMinutos: 15 } });
    h.params = { reserva: 'nueva' };
    h.busqueda = `motivo=vencida&rifa=${MOTO}&numeros=0500`;
    render(<PaginaFallido />);
    expect(await screen.findByText(/Pasaron los 15 minutos sin recibir el pago/, undefined, { timeout: 5000 })).toBeTruthy();
    expect(await screen.findByText('Disponible')).toBeTruthy();
  });

  it('C3: los derechos y el premio mínimo salen de los parámetros; sin ellos, sin cifra', async () => {
    const repo = crearRepositorioEjemplo({ latenciaMs: 0 });
    // Con las cinco garantías: en una «Verificada por Clover» no se afirma que haya derechos pagados.
    const { rifa, rifador } = await repo.rifa('carro-electrico-2027');
    const p = { ...parametrosNorma(), derechosExplotacionPb: 1500 };
    p.textos = { ...p.textos, derechosExplotacion: '15 %' };
    const derechos = fichaGarantia('derechos', rifa, rifador, p);
    expect(derechos.descripcion).toContain('el 15 % del total de boletos');
    expect(derechos.filas.find((f) => f.rotulo === 'Base')?.valor).toMatch(/^15 % de \$/);
    expect(fichaGarantia('premio', rifa, rifador, parametrosNorma()).descripcion).toContain('el mínimo exigido es el 30 %');
    const sin = fichaGarantia('derechos', rifa, rifador, null);
    expect(sin.descripcion).not.toMatch(/\d+ %/);
    expect(sin.filas.some((f) => f.rotulo === 'Base')).toBe(false);
    const moto = await repo.rifa(MOTO);
    expect(fichaGarantia('derechos', moto.rifa, moto.rifador, p).descripcion).toBe('Todavía no. Se pagan al autorizar la rifa.');
  });
});

describe('C14 · Mostrar mis premios en mi perfil', () => {
  it('empieza como está en Privacidad y guarda el cambio', async () => {
    const base = crearRepositorioEjemplo({ latenciaMs: 0 });
    const guardarPrivacidad = vi.fn(base.guardarPrivacidad.bind(base));
    h.repo = con(base, { guardarPrivacidad });
    h.comprador = LAURA;
    h.params = { boleto: 'b-0058' };
    h.busqueda = 'reclamo=completo';
    h.ruta = '/boletos/b-0058/premio/entrega';
    render(<PaginaEntrega />);
    const opcion = await screen.findByRole('switch', { name: 'Mostrar mis premios en mi perfil' }, { timeout: 5000 });
    expect(opcion.getAttribute('aria-checked') ?? String((opcion as HTMLInputElement).checked)).toBe('true');
    await act(async () => {
      fireEvent.click(opcion);
    });
    await waitFor(() => expect(guardarPrivacidad).toHaveBeenCalledTimes(1));
    expect(guardarPrivacidad.mock.calls[0]![0]).toMatchObject({ mostrarPremios: false });
  });
});

describe('C14 · Declaración jurada', () => {
  it('sube el File real (no solo el nombre y el tamaño)', async () => {
    const base = crearRepositorioEjemplo({ latenciaMs: 0 });
    const subirDeclaracion = vi.fn(base.subirDeclaracion.bind(base));
    h.repo = con(base, { subirDeclaracion });
    h.comprador = LAURA;
    h.params = { boleto: 'b-0058' };
    h.busqueda = 'reclamo=declaracion';
    h.ruta = '/boletos/b-0058/premio/entrega';
    render(<PaginaEntrega />);
    fireEvent.click(await screen.findByRole('button', { name: 'Subir' }, { timeout: 5000 }));
    const zona = (await screen.findByText('Arrastra aquí el archivo')).closest('label')!;
    const entrada = document.getElementById(zona.htmlFor) as HTMLInputElement;
    const archivo = new File(['%PDF-1.4'], 'declaracion.pdf', { type: 'application/pdf' });
    await act(async () => {
      fireEvent.change(entrada, { target: { files: [archivo] } });
    });
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Sube la declaración' })).getByRole('button', { name: 'Subir' }));
    await waitFor(() => expect(subirDeclaracion).toHaveBeenCalledTimes(1), { timeout: 3000 });
    const [boleto, enviado] = subirDeclaracion.mock.calls[0]!;
    expect(boleto).toBe('b-0058');
    expect(enviado).toMatchObject({ nombre: 'declaracion.pdf', tamano: archivo.size });
    expect((enviado as { contenido?: unknown }).contenido).toBe(archivo);
  });
});
