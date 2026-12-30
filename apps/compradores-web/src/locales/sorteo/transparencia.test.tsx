/**
 * Transparencia del sorteo (TC1–TC5) con el repositorio de ejemplo o uno falso:
 * - TC1: la tarjeta del sello en sus tres estados y la huella única (el sello manda sobre A-09);
 * - TC2: código válido con su prueba de inclusión comprobada en el navegador, PDF que no coincide y su reporte;
 * - TC4: antes → en vivo → resultado con la suscripción, que se cancela al salir; número sin vender;
 * - TC5: la página pública sin sesión.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { ErrorDatos, type RepositorioCompradores, type SorteoRifa } from '@clover/datos-compradores';
import { crearRepositorioEjemplo } from '@clover/datos-compradores/ejemplo';

const h = vi.hoisted(() => ({
  repo: null as unknown as RepositorioCompradores,
  params: {} as Record<string, string>,
  busqueda: '',
  ruta: '/',
  comprador: null as unknown,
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

import { HuellaBoleto } from '@/locales/huella';
import { Verificador } from '@/locales/f2/verificador';
import { TarjetaSello, leerSello } from './sello';
import { TEXTO_PRUEBA_FALLA, TEXTO_PRUEBA_NAVEGADOR } from './comprobacion';
import PaginaSorteo from '@/app/rifas/[rifa]/sorteo/page';
import PaginaPublica from '@/app/sorteos/[rifa]/page';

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
  h.params = {};
  h.busqueda = '';
  h.ruta = '/';
  h.comprador = null;
  h.repo = crearRepositorioEjemplo({ latenciaMs: 0 });
});
afterEach(cleanup);

describe('TC1 · Boleto con sello público', () => {
  const tarjeta = async (simular: 'sellado' | 'sellando' | 'demorado') => {
    const sello = await h.repo.selloBoleto('b-0427', { simular });
    render(<TarjetaSello sello={sello} boletoId="b-0427" alAviso={() => undefined} />);
    return sello;
  };

  it('sellado: bloque, huella corta, «Comprobar el sello» con el código y la huella, y la prueba completa', async () => {
    const sello = await tarjeta('sellado');
    expect(screen.getByRole('heading', { name: 'Tu boleto tiene sello público' })).toBeTruthy();
    expect(screen.getByText('Sellado el 30/11/2026 · 23:58')).toBeTruthy();
    const comprobar = screen.getByRole('link', { name: 'Comprobar el sello' });
    expect(comprobar.getAttribute('href')).toBe(`/verificar?codigo=CLV-0427-7KQ2&huella=${sello.huella}`);
    fireEvent.click(screen.getByRole('button', { name: 'Ver la prueba completa' }));
    const dialogo = await screen.findByRole('dialog', { name: 'La prueba de tu sello' });
    expect(within(dialogo).getByText('a3f91c07 8e2d4b19 c05f7a36 91e8d2b4 07c3f5a1 6b9e2d08 4f17c6a3 9d2e5e2b')).toBeTruthy();
    expect(within(dialogo).getByText('978.416')).toBeTruthy();
    expect(within(dialogo).getByText('Bitcoin, con OpenTimestamps')).toBeTruthy();
    expect(within(dialogo).getByRole('button', { name: 'Copiar huella' })).toBeTruthy();
  });

  it('sellando: tranquilo, avisa los cambios (aria-live) y el bloque queda pendiente', async () => {
    await tarjeta('sellando');
    const tarjetaSello = screen.getByRole('region', { name: 'Estamos sellando tu boleto' });
    expect(tarjetaSello.getAttribute('aria-live')).toBe('polite');
    expect(screen.getByText(/Tu boleto ya es válido y participa en el sorteo/)).toBeTruthy();
    expect(screen.queryByText('Comprobar el sello')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Qué es el sello público' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Qué es el sello público' });
    expect(within(dialogo).getByText('Pendiente')).toBeTruthy();
    expect(within(dialogo).getByText('Enviada al registro público', { exact: false, selector: '.cw-historia__titulo' })).toBeTruthy();
    expect(within(dialogo).getByText('a3f9…5e2b')).toBeTruthy();
  });

  it('demorado: el boleto sigue válido, intentos y «Escribir a soporte»', async () => {
    await tarjeta('demorado');
    expect(screen.getByRole('heading', { name: 'El sello público se está demorando' })).toBeTruthy();
    expect(screen.getByText(/^Tu boleto es válido y participa: .*el próximo intento es a las 02:10\.$/)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Escribir a soporte' }).getAttribute('href')).toBe('/perfil/cuenta/reclamo?tipo=boleto&boleto=b-0427');
    fireEvent.click(screen.getByRole('button', { name: 'Qué es el sello público' }));
    expect(within(await screen.findByRole('dialog')).getByText('3 · el próximo a las 02:10')).toBeTruthy();
  });

  it('huella única: sin sello queda la huella de A-09; en revisión se usa el sello de las mesas', async () => {
    const sinRuta = con(h.repo, {
      selloBoleto: async (id: string, o?: unknown) => {
        if (id === 'b-0427') return h.repo.selloBoleto(id, o as never);
        throw new ErrorDatos('no_encontrado', 'No encontramos ese boleto.');
      },
    });
    expect(await leerSello(sinRuta, 'uuid-de-la-api')).toBeNull();
    expect((await leerSello(sinRuta, 'uuid-de-la-api', 'sellando'))?.estado).toBe('sellando');
    // Sin sello, la sección A-09 se pinta como antes.
    render(<HuellaBoleto hash="3f2a9c1e5b7d4e6f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7bb07d44aa" />);
    expect(screen.getByRole('region', { name: 'Huella del boleto' })).toBeTruthy();
  });
});

describe('TC2 · Verificador público', () => {
  it('por código: válido y sellado, con la prueba de inclusión comprobada en el navegador', async () => {
    render(<Verificador repo={h.repo} />);
    fireEvent.change(screen.getByLabelText('Código de verificación'), { target: { value: 'CLV-0427-7KQ2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verificar' }));
    expect(await screen.findByRole('heading', { name: 'Es real' })).toBeTruthy();
    expect(screen.getByText(TEXTO_PRUEBA_NAVEGADOR)).toBeTruthy();
    expect(screen.getByText('Bitcoin · Bloque 978.416')).toBeTruthy();
  });

  it('si la prueba no llega a la raíz sellada, lo dice (la cuenta se hace aquí, no en el servidor)', async () => {
    const alterado = con(h.repo, {
      verificarBoleto: async (c: string) => {
        const v = await h.repo.verificarBoleto(c);
        if (!v.valido || !v.sello?.sello.prueba) return v;
        const prueba = { ...v.sello.sello.prueba, raiz: '0'.repeat(64) };
        // El servidor dice que vale: la web no le cree, la recalcula.
        return { ...v, sello: { ...v.sello, pruebaValida: true, sello: { ...v.sello.sello, prueba } } };
      },
    });
    render(<Verificador repo={alterado} codigoInicial="CLV-0427-7KQ2" />);
    expect(await screen.findByText(TEXTO_PRUEBA_FALLA)).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'La prueba no coincide' })).toBeTruthy();
    expect(screen.queryByText(TEXTO_PRUEBA_NAVEGADOR)).toBeNull();
  });

  it('PDF que no coincide: tabla de diferencias, aviso y «Reportar este archivo»', async () => {
    const reportar = vi.fn(async () => ({ id: 'RPA-0001', mensaje: 'Gracias. El reporte va al equipo de Clover y queda en la bitácora que revisa la autoridad.' }));
    const repo = con(h.repo, { reportarArchivo: reportar });
    render(<Verificador repo={repo} />);
    fireEvent.click(screen.getByRole('tab', { name: 'PDF' }));
    const zona = screen.getByText('Arrastra aquí el PDF del boleto').closest('label')!;
    const archivo = new File(['%PDF-1.4'], 'boleto-0472.pdf', { type: 'application/pdf' });
    fireEvent.drop(zona, { dataTransfer: { files: [archivo] } });
    expect(await screen.findByRole('heading', { name: 'Este PDF fue cambiado' })).toBeTruthy();
    const tabla = screen.getByRole('table');
    expect(within(tabla).getByText('Carlos M.')).toBeTruthy();
    expect(within(tabla).getByText('0472')).toBeTruthy();
    expect(screen.getByText('No uses este archivo como prueba')).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Reportar este archivo' }));
    });
    expect(reportar).toHaveBeenCalledWith(expect.objectContaining({ codigo: 'CLV-0427-7KQ2' }));
    expect(screen.getByRole('button', { name: 'Archivo reportado' })).toBeTruthy();
    expect(screen.getByText(/Gracias\. El reporte va al equipo/)).toBeTruthy();
  });

  it('el PDF también se elige con el teclado: la entrada de archivo recibe el foco y tiene nombre', async () => {
    render(<Verificador repo={h.repo} />);
    fireEvent.click(screen.getByRole('tab', { name: 'PDF' }));
    const entrada = screen.getByLabelText(/Arrastra aquí el PDF del boleto/) as HTMLInputElement;
    expect(entrada.type).toBe('file');
    entrada.focus();
    expect(document.activeElement).toBe(entrada);
    fireEvent.change(entrada, { target: { files: [new File(['%PDF-1.4'], 'boleto-0427.pdf', { type: 'application/pdf' })] } });
    expect(await screen.findByRole('heading', { name: 'El PDF es auténtico' })).toBeTruthy();
  });
});

describe('TC4 · Sorteo en vivo', () => {
  it('pasa de antes a en vivo y a resultado con la suscripción, y la cancela al salir', async () => {
    const base = crearRepositorioEjemplo({ latenciaMs: 0, transparencia: { guionSorteoMs: 600 } });
    const cancelar = vi.fn();
    let avisos = 0;
    h.repo = con(base, {
      suscribirSorteo: (id: string, alCambiar: (s: SorteoRifa) => void, alError: (e: unknown) => void, o: unknown) => {
        const fin = base.suscribirSorteo(
          id,
          (s) => {
            avisos += 1;
            alCambiar(s);
          },
          alError,
          o as never,
        );
        return () => {
          cancelar();
          fin();
        };
      },
    });
    h.params = { rifa: 'yamaha-tracer-9gt' };
    h.busqueda = 'estado=antes';
    const { unmount } = render(<PaginaSorteo />);
    expect(await screen.findByText('Empieza en')).toBeTruthy();
    expect(document.querySelector('[role=timer]')).toBeTruthy();
    await waitFor(() => expect(screen.getAllByText('Qué está pasando').length).toBeGreaterThan(0), { timeout: 5000 });
    // El cambio de estado se anuncia una vez (aria-live), no cada segundo.
    await waitFor(() => expect(screen.getAllByText(/Ganó el boleto/).length).toBeGreaterThan(0), { timeout: 5000 });
    expect(screen.getAllByText('31508').length).toBeGreaterThan(0);
    expect(document.querySelector('[aria-live="polite"][aria-atomic="true"]')?.textContent).toBe('Número ganador: 31508.');
    expect(avisos).toBeGreaterThanOrEqual(3);
    unmount();
    expect(cancelar).toHaveBeenCalledTimes(1);
  });

  it('número sin vender: no hay ganador, el boleto sigue participando y se reprograma', async () => {
    h.comprador = { id: 'u-laura', nombre: 'Laura', apellido: 'Restrepo', alias: 'laura.r', correo: 'laura@ejemplo.com' };
    h.params = { rifa: 'yamaha-tracer-9gt' };
    h.busqueda = 'estado=sin_vender';
    render(<PaginaSorteo />);
    expect(await screen.findByRole('heading', { name: 'No hubo ganador en este intento' })).toBeTruthy();
    expect(screen.getByText('86203')).toBeTruthy();
    expect(screen.getByText('Boleto sin vender')).toBeTruthy();
    expect(screen.getByText(/Tu boleto 00427 sigue participando\./)).toBeTruthy();
    expect(screen.getByText('Por definir')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ver la prueba de este intento' }).getAttribute('href')).toBe('/rifas/yamaha-tracer-9gt/sorteo/prueba?estado=sin_vender');
  });

  it('con lotería (TC4f): sin transmisión de Clover', async () => {
    h.params = { rifa: 'moto-yamaha-mt03' };
    render(<PaginaSorteo />);
    expect(await screen.findByRole('heading', { name: 'Esta rifa se sortea con la Lotería de Medellín' })).toBeTruthy();
    expect(screen.queryByRole('img', { name: /Transmisión/ })).toBeNull();
  });
});

describe('TC5 · Página pública del sorteo', () => {
  it('sin sesión: el enlace único, el número recibido, los pasos y la invitación a ingresar', async () => {
    h.repo = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: false });
    h.params = { rifa: 'RF-00231' };
    h.ruta = '/sorteos/RF-00231';
    h.busqueda = 'estado=numero_recibido';
    render(<PaginaPublica />);
    expect(await screen.findByRole('heading', { name: 'Sorteo: Yamaha Tracer 9 GT 2027' })).toBeTruthy();
    expect(screen.getByText('goclover.app/sorteos/RF-00231')).toBeTruthy();
    expect(screen.getAllByText('31508').length).toBeGreaterThan(0);
    expect(screen.getByText('Verificando el boleto 31508')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ingresa' }).getAttribute('href')).toBe('/ingresar?volver=%2Fsorteos%2FRF-00231%3Festado%3Dnumero_recibido');
    expect(screen.queryByText(/Tu boleto/)).toBeNull();
  });
});
