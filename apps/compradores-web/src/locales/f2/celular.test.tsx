/** Boletos, premio, verificador y respaldo en celular: lo que dice cada pantalla según el caso. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { Regalo, Reclamo, RepositorioCompradores } from '@clover/datos-compradores';
import { crearRepositorioEjemplo } from '@clover/datos-compradores/ejemplo';

const ctx = vi.hoisted(() => ({ consulta: '', repo: null as unknown as RepositorioCompradores }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, back: () => {}, prefetch: () => {} }),
  usePathname: () => '/verificar',
  useParams: () => ({}),
  useSearchParams: () => new URLSearchParams(ctx.consulta),
}));
vi.mock('next/link', () => ({ default: ({ href, children, ...resto }: { href: string; children: ReactNode }) => <a href={href} {...resto}>{children}</a> }));
vi.mock('@/datos/proveedor', () => ({
  useRepositorio: () => ctx.repo,
  obtenerRepositorio: () => ctx.repo,
  useSesion: () => ({ comprador: null, cargando: false, salir: async () => {} }),
  useMiFoto: () => null,
  ProveedorDatos: ({ children }: { children: ReactNode }) => children,
}));

import PaginaBoletos from '@/app/boletos/page';
import PaginaVerificar from '@/app/verificar/page';
import { pasosDelAviso } from '@/locales/cuenta2026/regalo-celular';
import { BoletosCelular } from './boletos-celular';
import { mensajeCedula } from './camara-celular';
import { diasParaProponer } from './entrega-celular';
import { textoFaltan } from './identidad-celular';
import { estadoPremio } from './premio-celular';
import { comoSeEligio } from './resultado-celular';
import { pasosDelVerificador } from './verificador-celular';

const plano = (x: unknown): string => JSON.stringify(x);
const ahora = new Date('2026-12-04T15:00:00Z'); // viernes

describe('lo que dice cada paso', () => {
  it('propone cinco días desde mañana, sin domingos ni el que ya se propuso', () => {
    const d = diasParaProponer(ahora, '2026-12-26T23:59:00-05:00', '2026-12-08');
    expect(d.minimo).toBe('2026-12-05');
    expect(d.maximo).toBe('2026-12-26');
    expect(d.dias).toEqual(['2026-12-05', '2026-12-07', '2026-12-09', '2026-12-10', '2026-12-11']);
    // Con el plazo vencido todavía se puede acordar un día.
    expect(diasParaProponer(ahora, '2026-12-01T23:59:00-05:00').dias).toHaveLength(5);
  });

  it('dice qué falta para enviar la identidad', () => {
    expect(textoFaltan(() => true, true)).toBe('');
    expect(textoFaltan((c) => c !== 'selfie', false)).toMatch(/^Faltan: .+ y autorización\.$/);
  });

  it('la cámara guía: encuadrar, voltear y lo que falló', () => {
    const base = { quieta: false, lista: false, sola: false };
    expect(mensajeCedula({ ...base, frente: true })[0]).toBe('Encuadra el frente de tu cédula');
    expect(mensajeCedula({ ...base, frente: false })[0]).toBe('Ahora, dale la vuelta');
    expect(mensajeCedula({ ...base, frente: true, encuadrada: true })).toEqual(['Así está perfecta', 'Toma la foto ahora']);
    expect(mensajeCedula({ ...base, frente: true, quieta: true, lista: true })[0]).toBe('Se lee bien');
  });

  it('el premio abre el paso que toca y cierra el plazo vencido', async () => {
    const r = await crearRepositorioEjemplo({ latenciaMs: 0 }).reclamo('b-0058');
    const con = (identidad: Reclamo['pasos']['identidad']): Reclamo => ({ ...r, entrega: undefined as never, pasos: { identidad, entrega: 'pendiente', declaracion: 'pendiente' } });
    expect(plano(estadoPremio(con('pendiente'), 'Electro Hogar', ahora))).toContain('Por hacer');
    expect(plano(estadoPremio(con('en_revision'), 'Electro Hogar', ahora))).toContain('Recibimos tus fotos');
    expect(plano(estadoPremio(con('pendiente'), 'Electro Hogar', new Date('2030-01-01')))).toContain('"vencido":true');
  });

  it('explica cómo se eligió con las cifras que contaron', () => {
    const resultado = { premioMayor: '4058', numeroGanador: '0058', vendidosAlCierre: 100 } as Parameters<typeof comoSeEligio>[1];
    const texto = plano(comoSeEligio({ cantidadBoletos: 100, cifras: 4, loteria: 'Bogotá' }, resultado));
    expect(texto).toContain('premio mayor de la Lotería de Bogotá');
    expect(texto).toContain('"0058"');
    expect(plano(comoSeEligio({ cantidadBoletos: 100, cifras: 4, loteria: '' as never }, resultado))).toContain('número al azar');
  });

  it('si Clover entra antes del plazo, no dice que se venció', () => {
    const base = { rifador: 'Motos del Valle S.A.S.', estado: 'elegido', mio: { elegidoEn: '2026-12-01T18:00:00-05:00' } } as unknown as Regalo;
    expect(pasosDelAviso({ ...base, mio: undefined } as unknown as Regalo, ahora)).toEqual([]);
    expect(pasosDelAviso(base, ahora).map((p) => p.titulo)).toEqual(['Te salió el regalo', 'Dejaste tus datos', 'Clover lo revisa']);
  });

  it('la historia de la rifa queda «en venta» hasta el cierre', async () => {
    const v = await crearRepositorioEjemplo({ latenciaMs: 0 }).verificarBoleto('CLV-0427-7KQ2');
    if (!v.valido) throw new Error('debería existir');
    const pasos = pasosDelVerificador(v);
    expect(pasos.filter((p) => p.estado === 'actual').map((p) => p.titulo)).toEqual(['En venta']);
    expect(pasos.find((p) => p.titulo === 'Resultado')?.texto).toBe('Se publica aquí después del sorteo');
  });
});

describe('el verificador en celular', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('max-width: 767px'), media: q, addEventListener: () => {}, removeEventListener: () => {} }));
    ctx.repo = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: false });
    ctx.consulta = '';
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('muestra el titular con iniciales y nunca su documento, tampoco en el sello', async () => {
    ctx.consulta = 'codigo=CLV-0427-7KQ2';
    render(<PaginaVerificar />);
    expect(await screen.findByRole('heading', { name: 'Es real' })).toBeTruthy();
    expect(screen.getByText('Laura R.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ver el sello público' }));
    expect(screen.getByRole('button', { name: 'Copiar huella' })).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/Restrepo|\*\d{4}|Documento/);
  });

  it('un código que no existe se queda en la misma pantalla', async () => {
    ctx.consulta = 'codigo=CLV-9999-1AB2';
    render(<PaginaVerificar />);
    expect(await screen.findByRole('heading', { name: 'No encontramos ese código' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 1, name: '¿Es real este boleto?' })).toBeTruthy();
  });

  it('un respaldo falso pide no pagar', async () => {
    ctx.consulta = 'codigo=RC-99999';
    render(<PaginaVerificar />);
    expect(await screen.findByRole('heading', { name: 'Ese respaldo no existe' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Escribirlo de nuevo' }));
    expect((screen.getByLabelText('Código de verificación') as HTMLInputElement).value).toBe('');
  });
});

describe('Boletos en celular', () => {
  it('la tarjeta del premio dice con cuántos boletos jugó: el total cuadra con lo que se ve', async () => {
    const lista = await crearRepositorioEjemplo({ latenciaMs: 0 }).boletos();
    const ganador = lista.find((b) => b.boleto.estado === 'ganador')!;
    const items = [ganador, ...Array.from({ length: 9 }, (_, i) => ({ ...ganador, boleto: { ...ganador.boleto, id: `n-${i}`, numero: `090${i}`, estado: 'no_ganador' as const } }))];
    ctx.repo = crearRepositorioEjemplo({ latenciaMs: 0 });
    render(<BoletosCelular estado="listo" grupos={[{ rifaId: ganador.rifa.id, items, seccion: 'accion' }]} total={10} filtro="todos" alFiltrar={() => {}} alReintentar={() => {}} excluida={false} pedido={null} />);
    expect(screen.getByText('1 rifa · 10 boletos')).toBeTruthy();
    expect(screen.getByText('Jugaste con 10 boletos')).toBeTruthy();
    cleanup();
  });
});

describe('sin cuenta, en celular', () => {
  it('Boletos invita a ingresar ahí mismo y vuelve a la misma dirección', async () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('max-width: 767px'), media: q, addEventListener: () => {}, removeEventListener: () => {} }));
    ctx.repo = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada: false });
    ctx.consulta = 'boleto=b-0427';
    render(<PaginaBoletos />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Ingresa a tu cuenta' })).toBeTruthy();
    expect(screen.getAllByRole('link', { name: 'Ingresar' }).map((a) => a.getAttribute('href'))).toContain(`/ingresar?volver=${encodeURIComponent('/verificar?boleto=b-0427')}`);
    cleanup();
    vi.unstubAllGlobals();
  });
});
