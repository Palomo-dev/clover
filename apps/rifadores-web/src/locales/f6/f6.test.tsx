/**
 * Flujo 6 · pruebas de R14 a R18 con el repositorio de ejemplo sin latencia.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  calcularEscenario,
  crearRepositorioEjemplo,
  formatearPesos,
  REGLAS,
  type Documento,
  type Liquidacion,
  type RepositorioRifadores,
  type ResultadoSorteo,
  type RifaPasada,
} from '@clover/datos-rifadores';
import { ProveedorDatos } from '@/datos/proveedor';

const ruta = { id: 'RF-00142', query: '' };

vi.mock('next/navigation', () => ({
  useParams: () => ({ id: ruta.id }),
  useSearchParams: () => new URLSearchParams(ruta.query),
  usePathname: () => `/rifas/${ruta.id}`,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));

import { PanelRifa } from './panel-rifa';
import { SorteoResultado } from './sorteo';
import { LiquidacionRifa } from './liquidacion';
import { EntregaPremio } from './entrega';
import { HistorialCuenta } from './historial';
import { SelloRifa } from './sello';

function montar(nodo: ReactNode) {
  return render(<ProveedorDatos repo={crearRepositorioEjemplo()}>{nodo}</ProveedorDatos>);
}

/** Espera el tablero de escritorio de R14 (el de celular también se monta, oculto por CSS). */
function tablero(): Promise<HTMLElement> {
  return waitFor(() => {
    const m = document.querySelector('main.r6-escritorio');
    if (!m) throw new Error('sin tablero');
    return m as HTMLElement;
  });
}

beforeEach(() => {
  ruta.id = 'RF-00142';
  ruta.query = '';
});
afterEach(() => cleanup());

describe('R14 · Panel de la rifa', () => {
  it('muestra 640 vendidos y $ 51.200.000 del repositorio', async () => {
    montar(<PanelRifa />);
    const escritorio = await tablero();
    const ventas = within(escritorio).getByRole('region', { name: 'Ventas en vivo' });
    expect(within(ventas).getByText('640')).toBeTruthy();
    expect(within(ventas).getByText('$ 51.200.000')).toBeTruthy();
    expect(within(ventas).getByText('38 boletos')).toBeTruthy();
    expect(within(ventas).getByText('$ 3.040.000')).toBeTruthy();
  });

  it('el mapa tiene 640 vendidos en diez bloques de 100', async () => {
    const repo = crearRepositorioEjemplo();
    const mapa = await repo.obtenerMapa('RF-00142');
    expect(mapa.estados.filter((e) => e === 'Vendido')).toHaveLength(640);
    render(
      <ProveedorDatos repo={repo}>
        <PanelRifa />
      </ProveedorDatos>,
    );
    const escritorio = await tablero();
    const mapaZona = within(escritorio).getByRole('region', { name: 'Mapa de números' });
    const bloques = within(mapaZona).getAllByRole('button', { name: /^Números \d{4} a \d{4}:/ });
    expect(bloques).toHaveLength(10);
    const suma = bloques.reduce((s, b) => s + Number(/: (\d+) vendidos/.exec(b.getAttribute('aria-label') ?? '')?.[1] ?? 0), 0);
    expect(suma).toBe(640);
    expect(within(mapaZona).getByText('640', { selector: 'b' })).toBeTruthy();
    // Vendidos en negro (clase v), nunca en verde (clase g).
    await waitFor(() => expect(mapaZona.querySelectorAll('.w6-celda.v').length).toBeGreaterThan(0));
    expect(mapaZona.querySelectorAll('.w6-celda.g')).toHaveLength(0);
  });

  it('busca un número y avisa si no existe', async () => {
    montar(<PanelRifa />);
    const escritorio = await tablero();
    const campo = within(escritorio).getByLabelText('Buscar un número');
    fireEvent.change(campo, { target: { value: '12a' } });
    expect(within(escritorio).getByText('Escribe un número entre 0000 y 0999.')).toBeTruthy();
    fireEvent.change(campo, { target: { value: '0427' } });
    await waitFor(() => expect(within(escritorio).getByText(/N\.º 0427 · Vendido · laura\.r/)).toBeTruthy());
  });

  it('con RF-00150 (100.000 boletos) muestra 10 bloques y encuentra el 35427 vendido', async () => {
    ruta.id = 'RF-00150';
    montar(<PanelRifa />);
    const escritorio = await tablero();
    const mapaZona = within(escritorio).getByRole('region', { name: 'Mapa de números' });
    expect(within(mapaZona).getAllByRole('button', { name: /^Números \d{5} a \d{5}:/ })).toHaveLength(10);
    fireEvent.change(within(escritorio).getByLabelText('Buscar un número'), { target: { value: '35427' } });
    await waitFor(() => expect(within(mapaZona).getByRole('status').textContent).toContain('N.º 35427 · Vendido · laura.r'));
    expect(within(mapaZona).getByText('Números 35400 a 35499')).toBeTruthy();
  });

  it('copia el enlace con el portapapeles y avisa', async () => {
    const escribir = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: escribir }, configurable: true });
    montar(<PanelRifa />);
    const escritorio = await tablero();
    await act(async () => {
      fireEvent.click(within(escritorio).getByRole('button', { name: 'Copiar' }));
    });
    expect(escribir).toHaveBeenCalledWith('clover.co/r/moto-mt03');
    await waitFor(() => expect(screen.getByText('Enlace copiado')).toBeTruthy());
  });
});

describe('R15 · Sorteo y resultado', () => {
  it('muestra el premio mayor 5427 y el ganador N.º 0427', async () => {
    montar(<SorteoResultado />);
    await waitFor(() => expect(screen.getByRole('region', { name: 'Boleto ganador' })).toBeTruthy());
    expect(within(screen.getByRole('region', { name: 'Boleto ganador' })).getByText('N.º 0427')).toBeTruthy();
    expect(screen.getByText('Las últimas tres cifras del número 5427: 0427.')).toBeTruthy();
  });

  it('con RF-00150 muestra la serie 123 y el ganador N.º 35427', async () => {
    ruta.id = 'RF-00150';
    montar(<SorteoResultado />);
    await waitFor(() => expect(screen.getByRole('region', { name: 'Boleto ganador' })).toBeTruthy());
    expect(screen.getByRole('img', { name: /^Serie 123/ })).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'Boleto ganador' })).getByText('N.º 35427')).toBeTruthy();
    expect(screen.getByText('La última cifra de la serie 123 y las cuatro cifras del número 5427: 3 y 5427 → 35427.')).toBeTruthy();
  });

  it('ventas cerradas: el cierre se lee de la rifa (14/01/2027 · 23:00) y el botón de entrega deshabilitado', async () => {
    ruta.query = 'estado=cerradas';
    montar(<SorteoResultado />);
    await waitFor(() => expect(screen.getByText('Reporte previo al sorteo')).toBeTruthy());
    expect(screen.getByText('14/01/2027 · 23:00')).toBeTruthy();
    expect(screen.queryByText(/horas antes/)).toBeNull();
    const cierre = screen.getByRole('region', { name: 'Cierre de ventas' });
    expect(cierre.textContent).toContain('Ventas cerradas el 14/01/2027 a las 23:00, el día hábil anterior al sorteo');
    expect(cierre.textContent).toContain('No vendidos');
    expect((screen.getByRole('button', { name: 'Coordinar la entrega' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('R16 · Entrega del premio', () => {
  it('registra la entrega con los archivos locales y pasa a esperar la validación', async () => {
    const repo = crearRepositorioEjemplo();
    const registrar = vi.spyOn(repo, 'registrarEntrega');
    render(
      <ProveedorDatos repo={repo}>
        <EntregaPremio />
      </ProveedorDatos>,
    );
    await waitFor(() => expect(screen.getByText('Acta de entrega')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Registrar la entrega' }));
    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: 'Registrar' }));
    });
    expect(registrar).toHaveBeenCalledWith('RF-00142', expect.objectContaining({ fecha: '2027-01-22', acta: expect.stringContaining('tarjeta-propiedad-0427.pdf') }));
    await waitFor(() => expect(screen.getByText('Esperando validación')).toBeTruthy());
  });
});

describe('R17 · Liquidación', () => {
  it('muestra $ 71.672.000, igual a la cuenta del paquete con 900 vendidos', async () => {
    const esperado = calcularEscenario({ boletos: 1000, precio: 80_000, valorPremio: 32_000_000, porcentajes: REGLAS.porcentajes }, 900).desembolso;
    expect(esperado).toBe(71_672_000);
    montar(<LiquidacionRifa />);
    const cifra = await waitFor(() => {
      const n = document.querySelector('[data-prueba="desembolso"]');
      if (!n) throw new Error('sin cifra');
      return n;
    });
    expect(cifra.textContent).toBe(formatearPesos(esperado));
    expect(cifra.textContent).toBe('$ 71.672.000');
    expect(screen.getByText('Con doble aprobación, por ser más de', { exact: false })).toBeTruthy();
  });
});

describe('R18 · Historial y cuenta', () => {
  it('lista el historial del repositorio y cambia de pestaña', async () => {
    montar(<HistorialCuenta />);
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Rifas' }).getAttribute('aria-selected')).toBe('true'));
    const repo = crearRepositorioEjemplo();
    const historial = await repo.listarHistorial();
    for (const r of historial) expect(screen.getAllByText(r.titulo).length).toBeGreaterThan(0);
  });

  it('abre la sección de soporte con ?seccion=soporte', async () => {
    ruta.query = 'seccion=soporte';
    montar(<HistorialCuenta />);
    await waitFor(() => expect(screen.getByText('Tus casos')).toBeTruthy());
    const casos = await crearRepositorioEjemplo().listarCasosSoporte();
    for (const c of casos) expect(screen.getByText(c.asunto)).toBeTruthy();
  });
});

// ---------------------------------------------------------------- datos de la API (segunda ronda)

/** Repositorio de ejemplo que se hace pasar por la API, con métodos sobreescritos. */
function comoApi(cambios: Partial<RepositorioRifadores>): RepositorioRifadores {
  return { ...crearRepositorioEjemplo(), origen: 'api', ...cambios };
}

function montarCon(repo: RepositorioRifadores, nodo: ReactNode) {
  return render(<ProveedorDatos repo={repo}>{nodo}</ProveedorDatos>);
}

const BASE_RESULTADO: ResultadoSorteo = {
  rifaId: 'RF-00142',
  loteria: 'medellin',
  fecha: '2027-01-15',
  numeroPremioMayor: '5427',
  cifras: 3,
  boletoGanador: 427,
  vendido: true,
  cierreVentas: '2027-01-15T20:00:00-05:00',
  vendidosAlCierre: 900,
};

/** Resultado como lo da la API con la identidad del ganador pendiente y sin ciudad. */
const RESULTADO_PENDIENTE: ResultadoSorteo = {
  ...BASE_RESULTADO,
  ganador: { alias: 'Compradora D.', nombre: 'Compradora De Prueba', ciudad: '', verificado: '' },
  ganadorEntrega: {
    numero: '0427',
    nombrePublico: 'Compradora D.',
    nombreCompleto: 'Compradora De Prueba',
    ciudad: '',
    verificacionIdentidad: 'pendiente',
    verificacionTexto: 'Verificando identidad',
  },
  ventasCerradas: '2027-01-15T20:01:00-05:00',
  resultadoPublicado: '2027-01-15T23:40:00-05:00',
  lineaGanador: [
    { paso: 'resultado_publicado', titulo: 'Resultado publicado', estado: 'hecho', fecha: '2027-01-15T23:40:00-05:00' },
    { paso: 'ganador_notificado', titulo: 'Ganador notificado', estado: 'pendiente' },
    { paso: 'verificando_identidad', titulo: 'Verificando identidad', estado: 'pendiente' },
    { paso: 'identidad_verificada', titulo: 'Identidad verificada', estado: 'pendiente' },
  ],
};

describe('R14 · Panel de la rifa con datos de la API', () => {
  it('sin ventas recientes muestra el estado vacío y no ofrece ver compradores', async () => {
    montarCon(comoApi({ listarVentasRecientes: async () => [] }), <PanelRifa />);
    const escritorio = await tablero();
    const compradores = within(escritorio).getByRole('region', { name: 'Compradores' });
    expect(within(compradores).getByRole('status').textContent).toBe('Aún no hay ventas en esta rifa. Cuando alguien compre, lo verás aquí.');
    expect(within(compradores).queryByRole('table')).toBeNull();
    expect(within(compradores).queryByRole('button', { name: /^Ver los/ })).toBeNull();
  });
});

describe('R15 · Sorteo con datos de la API', () => {
  it('muestra el nombre completo, «Ciudad por confirmar», «Verificando identidad» y la hora real de publicación', async () => {
    montarCon(comoApi({ obtenerResultado: async () => RESULTADO_PENDIENTE }), <SorteoResultado />);
    const tarjeta = await screen.findByRole('region', { name: 'Boleto ganador' });
    expect(within(tarjeta).getByText('Compradora De Prueba')).toBeTruthy();
    expect(within(tarjeta).getByText('Compradora D. · Ciudad por confirmar')).toBeTruthy();
    // Sin cédula ni horas de la escena.
    expect(screen.queryByText(/C\.C\. terminada en/)).toBeNull();
    expect(screen.queryByText(/23:41/)).toBeNull();
    const evidencia = screen.getByRole('region', { name: 'Evidencia oficial' });
    expect(within(evidencia).getByText('15/01/2027 · 23:40')).toBeTruthy();
    // La línea del ganador es la de la API y el aviso dice el estado de la identidad.
    const verificacion = screen.getByRole('region', { name: 'Verificación del ganador' });
    const pasos = within(verificacion).getAllByRole('listitem');
    expect(pasos.map((p) => p.querySelector('.cl-paso__titulo')?.textContent)).toEqual(['Resultado publicado', 'Ganador notificado', 'Verificando identidad', 'Identidad verificada']);
    expect(within(verificacion).getAllByLabelText('Hecho')).toHaveLength(1);
    expect(within(verificacion).getByRole('status').textContent).toContain('Verificando identidad');
    expect(screen.queryByText(/Clover ya le avisó al ganador/)).toBeNull();
    // Mientras la identidad esté pendiente no se puede coordinar la entrega.
    expect((screen.getByRole('button', { name: 'Coordinar la entrega' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('con la identidad verificada usa su fecha y deja coordinar la entrega', async () => {
    const verificado: ResultadoSorteo = {
      ...RESULTADO_PENDIENTE,
      ganador: { alias: 'Compradora D.', nombre: 'Compradora De Prueba', ciudad: 'Pereira', verificado: '2027-01-17' },
      ganadorEntrega: { ...RESULTADO_PENDIENTE.ganadorEntrega!, ciudad: 'Pereira', verificacionIdentidad: 'verificada', verificacionTexto: 'Identidad verificada', notificado: '2027-01-15T23:45:00-05:00', identidadVerificada: '2027-01-17T10:00:00-05:00' },
    };
    montarCon(comoApi({ obtenerResultado: async () => verificado }), <SorteoResultado />);
    const tarjeta = await screen.findByRole('region', { name: 'Boleto ganador' });
    expect(within(tarjeta).getByText('Compradora D. · Pereira')).toBeTruthy();
    expect(screen.getByText(/Clover ya le avisó al ganador/)).toBeTruthy();
    expect(screen.getByText('17/01/2027', { selector: '.cl-aviso .w6-dato' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Coordinar la entrega' }).getAttribute('href')).toBe('/rifas/RF-00142/entrega');
  });

  it('ventas cerradas: usa la hora real del cierre y no muestra el código de la escena', async () => {
    ruta.query = 'estado=cerradas';
    montarCon(comoApi({ obtenerResultado: async () => RESULTADO_PENDIENTE }), <SorteoResultado />);
    await screen.findByText('Reporte previo al sorteo');
    expect(screen.getByText('15/01/2027 · 20:01')).toBeTruthy();
    expect(screen.queryByText('Código del reporte')).toBeNull();
    expect(screen.queryByText(/20:05|20:12/)).toBeNull();
  });

  it('con la fuente de ejemplo sigue como antes: Laura Restrepo, cédula de la escena y hora 23:41', async () => {
    montar(<SorteoResultado />);
    const tarjeta = await screen.findByRole('region', { name: 'Boleto ganador' });
    expect(within(tarjeta).getByText('Laura Restrepo')).toBeTruthy();
    expect(within(tarjeta).getByText(/C\.C\. terminada en/)).toBeTruthy();
    expect(within(screen.getByRole('region', { name: 'Evidencia oficial' })).getByText('15/01/2027 · 23:41')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Coordinar la entrega' })).toBeTruthy();
  });
});

describe('R16 · Entrega con datos de la API', () => {
  it('la tarjeta del ganador usa el nombre completo, no inventa ciudad ni celular y dice el estado de la identidad', async () => {
    montarCon(comoApi({ obtenerResultado: async () => RESULTADO_PENDIENTE }), <EntregaPremio />);
    const tarjeta = await screen.findByRole('region', { name: 'Ganador' });
    expect(within(tarjeta).getByText('Compradora De Prueba')).toBeTruthy();
    expect(within(tarjeta).getByText('Ciudad por confirmar')).toBeTruthy();
    expect(within(tarjeta).getByText('Verificando identidad')).toBeTruthy();
    expect(within(tarjeta).queryByText('Celular')).toBeNull();
    expect(within(tarjeta).queryByText(/C\.C\./)).toBeNull();
  });
});

describe('R17 · Liquidación con datos de la API', () => {
  it('muestra la cuenta de destino, el texto de doble aprobación y el paso actual sin fecha en curso', async () => {
    const base = await crearRepositorioEjemplo().obtenerLiquidacion('RF-00142');
    const liquidacion: Liquidacion = {
      ...base!,
      linea: [{ estado: 'Entrega registrada', actual: true, nota: 'Se desembolsa cuando la entrega del premio esté registrada.' }],
      textoDobleAprobacion: 'Por ser mayor que $ 20.000.000, tu desembolso lo aprueban dos personas de Clover.',
      cuentaDestino: { banco: 'Banco Ejemplo', tipo: 'Ahorros', titular: 'Paula Andrea Prueba Web', terminaEn: '0112' },
      cuentaTerminaEn: '0112',
      estadoTexto: 'Espera la entrega del premio',
    };
    montarCon(comoApi({ obtenerLiquidacion: async () => liquidacion }), <LiquidacionRifa />);
    const pasos = await screen.findByRole('list', { name: 'Pasos del desembolso' });
    const items = within(pasos).getAllByRole('listitem');
    expect(items).toHaveLength(4);
    // El paso actual sin fecha va en curso, no hecho; los siguientes, pendientes.
    expect(items[0]!.getAttribute('aria-current')).toBe('step');
    expect(within(items[0]!).getByLabelText('En curso')).toBeTruthy();
    expect(within(items[0]!).getByText('Se desembolsa cuando la entrega del premio esté registrada.')).toBeTruthy();
    expect(within(pasos).queryAllByLabelText('Hecho')).toHaveLength(0);
    expect(within(pasos).getAllByLabelText('Pendiente')).toHaveLength(3);
    expect(within(pasos).getByText('Por ser mayor que $ 20.000.000, tu desembolso lo aprueban dos personas de Clover.')).toBeTruthy();
    // Cuenta de destino de la API.
    const nota = screen.getByText((_, el) => el?.classList.contains('w6-cifra__nota') === true && (el.textContent ?? '').includes('Banco Ejemplo'));
    expect(nota.textContent).toBe('A Banco Ejemplo · Ahorros terminada en 0112 · Paula Andrea Prueba Web');
    expect(screen.getByText('Espera la entrega del premio')).toBeTruthy();
  });
});

describe('R18 · Historial y documentos con datos de la API', () => {
  const historial: RifaPasada[] = [
    { id: 'RF-00203', titulo: 'Carro Renault Duster 2027', boletos: 100_000, precio: 2000, vendidos: 7, loteria: 'medellin', fechaSorteo: '2027-01-15', boletoGanador: 35427, cifras: 5, entregado: '', estado: 'Sorteada', ganadorTexto: 'Ganó el N.º 35427' },
    { id: 'RF-00204', titulo: 'Moto Honda XR190L 2027', boletos: 1000, precio: 80_000, vendidos: 25, loteria: 'medellin', fechaSorteo: '2027-01-08', boletoGanador: -1, entregado: '', estado: 'Sorteada', ganadorTexto: 'El número ganador no se vendió' },
  ];

  it('formatea el boleto ganador con sus cifras y nunca muestra «N.º -1»', async () => {
    montarCon(comoApi({ listarHistorial: async () => historial }), <HistorialCuenta />);
    const detalle = await screen.findByRole('complementary', { name: 'Detalle de Carro Renault Duster 2027' });
    expect(within(detalle).getByText('N.º 35427')).toBeTruthy();
    expect(within(detalle).getByText('Pendiente')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Ver el detalle de Moto Honda XR190L 2027' }));
    const otro = await screen.findByRole('complementary', { name: 'Detalle de Moto Honda XR190L 2027' });
    expect(within(otro).getByText('El número ganador no se vendió')).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/N\.º\s?-1/);
  });

  it('muestra estado, detalle y vencimiento de cada documento, agrupados', async () => {
    ruta.query = 'seccion=documentos';
    const documentos: Documento[] = [
      { id: 'certificado_camara', nombre: 'Certificado de cámara de comercio', fecha: '2025-03-03', tipo: 'certificado_camara', grupo: 'empresa', estado: 'Verificado', detalle: 'Subido 03/03/2025' },
      { id: 'poliza-RF-00142', nombre: 'Póliza N.º 000000', fecha: '2026-11-10', tipo: 'poliza', grupo: 'rifas', estado: 'Vigente', detalle: 'Moto Yamaha MT-03 2027 · Aseguradora aliada', vence: '2027-05-17', rifaId: 'RF-00142' },
    ];
    montarCon(comoApi({ listarDocumentos: async () => documentos }), <HistorialCuenta />);
    const empresa = await screen.findByRole('list', { name: 'Documentos de tu empresa' });
    expect(within(empresa).getByText('Verificado')).toBeTruthy();
    expect(within(empresa).getByText('Subido 03/03/2025')).toBeTruthy();
    const rifas = screen.getByRole('list', { name: 'Documentos de tus rifas' });
    expect(within(rifas).getByText('Póliza N.º 000000')).toBeTruthy();
    expect(within(rifas).getByText('Vigente')).toBeTruthy();
    expect(within(rifas).getByText('Moto Yamaha MT-03 2027 · Aseguradora aliada')).toBeTruthy();
    expect(within(rifas).getByText((_, el) => el?.tagName === 'SMALL' && el.textContent === 'Actualizado 10/11/2026 · Vence 17/05/2027')).toBeTruthy();
    // El certificado no trae vencimiento: no se muestra el aviso de la escena.
    expect(screen.queryByText(/Tu certificado de cámara de comercio vence/)).toBeNull();
  });
});

// ---------------------------------------------------------------- Coljuegos 2025 (docs/coljuegos/PLAN.md, bloque a)

/** Texto de un elemento (para frases partidas en varios `<span>`). */
function conTexto(frase: string) {
  return (_: string, el: Element | null) => el?.tagName === 'P' && (el.textContent ?? '').includes(frase);
}

describe('Coljuegos · R14 cierre de ventas leído de la rifa (A-01)', () => {
  it('muestra el cierre de la rifa (14/01/2027 a las 23:00, el día hábil anterior al sorteo) y nada de «horas antes»', async () => {
    montar(<PanelRifa />);
    const escritorio = await tablero();
    const cierre = within(escritorio).getByRole('region', { name: 'Cierre de ventas' });
    expect(cierre.textContent).toContain('Las ventas cierran el 14/01/2027 a las 23:00, el día hábil anterior al sorteo. Después ya no se puede comprar.');
    // La cuenta regresiva va hasta el cierre de la rifa: de 30/11/2026 09:41 a 14/01/2027 23:00.
    expect(within(cierre).getByRole('timer').textContent).toMatch(/^45 días 13:(19:00|18:5\d)$/);
    expect(document.body.textContent).not.toMatch(/horas antes del sorteo/);
    // Los minutos de la reserva salen de las reglas.
    expect(within(escritorio).getByRole('region', { name: 'Ventas en vivo' }).textContent).toContain('si no se paga en 10 minutos');
  });

  it('con la regla anterior y sin cierre en la rifa dice solo la regla, sin hora inventada ni cuenta regresiva', async () => {
    const base = crearRepositorioEjemplo();
    const rifa = await base.obtenerRifa('RF-00142');
    const { cierreVentas: _sinCierre, ...sinCierre } = rifa;
    montarCon(
      comoApi({
        obtenerRifa: async () => sinCierre,
        obtenerReglas: async () => ({ ...REGLAS, cierreVentas: { regla: 'horas_antes', origen: 'supuesto' }, horasCierreAntesDelSorteo: 3 }),
      }),
      <PanelRifa />,
    );
    const escritorio = await tablero();
    const cierre = within(escritorio).getByRole('region', { name: 'Cierre de ventas' });
    expect(cierre.textContent).toContain('Las ventas cierran 3 horas antes del sorteo. Después ya no se puede comprar.');
    expect(within(cierre).queryByRole('timer')).toBeNull();
    expect(cierre.textContent).not.toMatch(/\d{2}:\d{2}/);
  });

  it('ventas cerradas: la leyenda dice Vendido, No vendido y Ganador, y el ganador va en verde', async () => {
    ruta.query = 'estado=cerradas';
    montar(<PanelRifa />);
    const escritorio = await tablero();
    expect(within(escritorio).getByRole('region', { name: 'Ventas cerradas' }).textContent).toContain('Las ventas se cerraron el 14/01/2027 a las 23:00, el día hábil anterior al sorteo.');
    const mapaZona = within(escritorio).getByRole('region', { name: 'Mapa de números' });
    const leyenda = within(mapaZona).getByRole('list', { name: 'Leyenda' });
    const items = within(leyenda).getAllByRole('listitem').map((li) => li.textContent?.replace(/\s*[\d.]+$/, ''));
    expect(items).toEqual(['Vendido', 'No vendido', 'Ganador']);
    expect(leyenda.textContent).not.toMatch(/Reservado|Disponible/);
    await waitFor(() => expect(mapaZona.querySelectorAll('.w6-celda.g')).toHaveLength(1));
    expect(within(mapaZona).getByRole('button', { name: 'Número 0427, ganador' })).toBeTruthy();
    expect(within(mapaZona).getAllByRole('button', { name: /^Números \d{4} a \d{4}: \d+ vendidos, \d+ no vendidos$/ })).toHaveLength(10);
  });
});

describe('Coljuegos · R15 resultado (A-10, A-20, A-02)', () => {
  it('con el ganador no vendido dice «Próximo a reprogramar» y que el sorteo se reprograma', async () => {
    montarCon(comoApi({ obtenerResultado: async () => ({ ...BASE_RESULTADO, vendido: false }) }), <SorteoResultado />);
    const tarjeta = await screen.findByRole('region', { name: 'Número ganador no vendido' });
    expect(within(tarjeta).getByText('Próximo a reprogramar')).toBeTruthy();
    expect(tarjeta.textContent).toContain('no se vendió. El sorteo se reprograma con el operador y Clover te avisa la nueva fecha.');
    // También en la etiqueta del título, en lugar de «Sorteada».
    expect(screen.getAllByText('Próximo a reprogramar')).toHaveLength(2);
    expect(screen.queryByText('Sorteada')).toBeNull();
    expect(document.body.textContent).not.toMatch(/se sortea de nuevo/);
    // Sin ganador vendido, la leyenda no ofrece «Ganador».
    const leyenda = within(screen.getByRole('region', { name: 'Mapa al cierre' })).getByRole('list', { name: 'Leyenda' });
    expect(within(leyenda).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Vendido', 'No vendido']);
  });

  it('después del cierre el mapa usa «No vendido» y «Ganador» en la leyenda y en las celdas', async () => {
    montar(<SorteoResultado />);
    const mapa = await screen.findByRole('region', { name: 'Mapa al cierre' });
    const leyenda = within(mapa).getByRole('list', { name: 'Leyenda' });
    expect(within(leyenda).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Vendido', 'No vendido', 'Ganador']);
    expect(mapa.textContent).not.toMatch(/Sin vender|sin vender/);
    await waitFor(() => expect(within(mapa).getByLabelText('Número 0427, ganador')).toBeTruthy());
    expect(within(mapa).getAllByLabelText(/^Número \d{4}, no vendido$/).length).toBeGreaterThan(0);
  });

  it('el plazo para reclamar sale de reglas.plazoReclamoPremio', async () => {
    montar(<SorteoResultado />);
    await screen.findByRole('region', { name: 'Boleto ganador' });
    expect(screen.getAllByText(conTexto('Tiene 12 meses para reclamarlo.'))).toHaveLength(1);
    // El plazo de entrega sale de reglas.plazoEntregaDias (30): 15/01/2027 + 30 días.
    expect(screen.getAllByText(conTexto('Debes entregar el premio antes del 14/02/2027, 30 días después del sorteo.'))).toHaveLength(1);
    cleanup();

    montarCon(comoApi({ obtenerReglas: async () => ({ ...REGLAS, plazoReclamoPremio: { dias: 365, origen: 'ley' } }) }), <SorteoResultado />);
    await screen.findByRole('region', { name: 'Boleto ganador' });
    expect(screen.getAllByText(conTexto('Tiene 365 días para reclamarlo.'))).toHaveLength(1);
    cleanup();

    const { plazoReclamoPremio: _sinPlazo, ...sinPlazo } = REGLAS;
    montarCon(comoApi({ obtenerReglas: async () => sinPlazo }), <SorteoResultado />);
    await screen.findByRole('region', { name: 'Boleto ganador' });
    expect(document.body.textContent).not.toMatch(/para reclamarlo/);
  });
});

describe('Coljuegos · R16 entrega (A-13, A-19, A-02)', () => {
  const NO_ES_PDF = 'Este archivo no es PDF. Sube un archivo PDF.';
  const jpg = () => new File(['x'], 'acta.jpg', { type: 'image/jpeg' });

  it('el acta y la declaración aceptan solo PDF y rechazan un .jpg', async () => {
    montar(<EntregaPremio />);
    await screen.findByRole('region', { name: 'Declaración jurada' });
    const acta = screen.getByLabelText('Tarjeta de propiedad o trámite de matrícula a nombre de Laura', { selector: 'input' }) as HTMLInputElement;
    const declaracion = screen.getByLabelText('Declaración jurada firmada', { selector: 'input' }) as HTMLInputElement;
    expect(acta.getAttribute('accept')).toBe('application/pdf,.pdf');
    expect(declaracion.getAttribute('accept')).toBe('application/pdf,.pdf');
    // La ayuda antes de subir sale del paquete (`textoArchivosPermitidos`).
    expect(screen.getAllByText('Solo PDF, hasta 10 MB.')).toHaveLength(2);
    // Las fotos siguen como imagen.
    expect((screen.getByLabelText('Foto del premio entregado', { selector: 'input' }) as HTMLInputElement).getAttribute('accept')).toBe('image/jpeg,image/png,image/webp');

    fireEvent.change(declaracion, { target: { files: [jpg()] } });
    expect(within(screen.getByRole('region', { name: 'Declaración jurada' })).getByRole('alert').textContent).toBe(NO_ES_PDF);
    fireEvent.change(acta, { target: { files: [jpg()] } });
    expect(within(screen.getByRole('region', { name: 'Acta de entrega' })).getByRole('alert').textContent).toBe(NO_ES_PDF);

    // Un PDF sí entra.
    fireEvent.change(declaracion, { target: { files: [new File(['%PDF'], 'declaracion.pdf', { type: 'application/pdf' })] } });
    expect(within(screen.getByRole('region', { name: 'Declaración jurada' })).queryByRole('alert')).toBeNull();
    expect(screen.getByText('declaracion.pdf')).toBeTruthy();
  });

  it('dice el plazo de la declaración jurada de reglas.plazoDeclaracionDiasHabiles', async () => {
    montarCon(comoApi({ obtenerReglas: async () => ({ ...REGLAS, plazoDeclaracionDiasHabiles: 7 }) }), <EntregaPremio />);
    const seccion = await screen.findByRole('region', { name: 'Declaración jurada' });
    expect(seccion.textContent).toContain('Tienes 7 días hábiles después del acta para subir la declaración jurada en PDF.');
    cleanup();

    montar(<EntregaPremio />);
    const ejemplo = await screen.findByRole('region', { name: 'Declaración jurada' });
    expect(ejemplo.textContent).toContain('Tienes 5 días hábiles después del acta para subir la declaración jurada en PDF.');
  });

  it('la fecha límite de la entrega sale de reglas.plazoEntregaDias', async () => {
    ruta.query = 'estado=pendiente';
    montarCon(comoApi({ obtenerReglas: async () => ({ ...REGLAS, plazoEntregaDias: 20 }) }), <EntregaPremio />);
    await screen.findByRole('form', { name: 'Datos de la entrega' });
    expect(screen.getByText((_, el) => el?.classList.contains('cl-campo__ayuda') === true && el.textContent === 'Debe ser antes del 04/02/2027, 20 días después del sorteo.')).toBeTruthy();
  });
});

// ---------------------------------------------------------------- transparencia del sorteo (diseno/sorteo)

describe('TR2 · Día del sorteo con número aleatorio (Yamaha Tracer 9 GT 2027)', () => {
  beforeEach(() => {
    ruta.id = 'RF-00231';
  });

  it('TR2a: hoy a las 20:00, faltan 3 h 12 min desde la escena, los 5 pasos, el enlace y los 4.812 avisados', async () => {
    montar(<SorteoResultado />);
    expect(await screen.findByRole('heading', { name: 'Hoy a las 20:00' })).toBeTruthy();
    expect(document.querySelector('.r6-meta')?.textContent).toBe('Faltan 3 h 12 min · número aleatorio en vivo');
    const pasos = within(screen.getByRole('list', { name: 'Todo listo para el sorteo' })).getAllByRole('listitem');
    expect(pasos.map((p) => p.querySelector('.cl-paso__titulo')?.textContent)).toEqual([
      'Ventas cerradas',
      'Boletería reportada a la autoridad',
      'Lista de vendidos sellada',
      'Prueba de transmisión',
      'Sorteo en vivo',
    ]);
    // Estado legible, no solo el color de la marca.
    expect(pasos[0]?.textContent).toContain('Hecho.');
    expect(pasos[0]?.textContent).toContain('04/02/2027 · 20:00 · 71.904 de 100.000');
    expect(pasos[3]?.textContent).toContain('Hoy 14:00 · canal alterno · sin fallas');
    expect(pasos[4]?.getAttribute('aria-current')).toBe('step');
    expect(pasos[4]?.textContent).toContain('En curso.');
    expect(screen.getByText('sorteos.clover.co/RF-00231')).toBeTruthy();
    expect(screen.getByText(/Ya avisamos a los 4\.812 compradores\./).textContent).toBe('También sale en YouTube y Facebook de Clover. Ya avisamos a los 4.812 compradores.');
    // La franja no inventa una lotería para una rifa con número aleatorio.
    expect(screen.getByRole('group', { name: 'Datos legales de la rifa' }).textContent).toContain('Número aleatorio en vivo');
    expect(screen.getByRole('group', { name: 'Datos legales de la rifa' }).textContent).not.toContain('Lotería');
    // «Ver la transmisión» no lleva a ninguna parte inventada y dice por qué.
    const ver = screen.getByRole('button', { name: 'Ver la transmisión' });
    expect((ver as HTMLButtonElement).disabled).toBe(true);
    expect(ver.getAttribute('aria-describedby')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /número/i })).toBeNull();
  });

  it('TR2a: «Copiar» copia el enlace del sorteo y avisa', async () => {
    const escribir = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: escribir }, configurable: true });
    montar(<SorteoResultado />);
    await screen.findByRole('heading', { name: 'Hoy a las 20:00' });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copiar' }));
    });
    expect(escribir).toHaveBeenCalledWith('sorteos.clover.co/RF-00231');
    await waitFor(() => expect(screen.getByText('Enlace copiado')).toBeTruthy());
  });

  it('TR2a con la API: cuenta desde el reloj real y no dice «Hoy» si el sorteo no es hoy', async () => {
    montarCon(comoApi({}), <SorteoResultado />);
    expect(await screen.findByRole('heading', { name: 'El 05/02/2027 a las 20:00' })).toBeTruthy();
    expect(document.querySelector('.r6-meta')?.textContent).toMatch(/^Faltan \d+ días \d+ h · número aleatorio en vivo$/);
  });

  it('TR2c: en vivo con texto «En vivo», la audiencia por canal y el paso a paso', async () => {
    ruta.query = 'estado=en-vivo';
    montar(<SorteoResultado />);
    const viendo = await screen.findByRole('region', { name: 'Quién lo está viendo' });
    const filas = Array.from(viendo.querySelectorAll('dl > div')).map((d) => [d.querySelector('dt')?.textContent, d.querySelector('dd')?.textContent]);
    expect(filas).toEqual([
      ['Clover (app y web)', '3.218'],
      ['YouTube', '1.040'],
      ['Facebook', '512'],
    ]);
    const video = screen.getByRole('group', { name: 'Transmisión del sorteo' });
    expect(within(video).getByText('En vivo')).toBeTruthy();
    expect(video.textContent).toContain('Lo están viendo 4.770 personas');
    const pasos = within(screen.getByRole('list', { name: 'Paso a paso' })).getAllByRole('listitem');
    expect(pasos.map((p) => p.textContent)).toEqual(['Número pedidoHecho.20:03:12', '2Esperando el número con su pruebaEn curso.', '3Boleto ganadorPendiente.']);
  });

  it('TR2d: boleto ganador 31508 vendido, con su prueba, y el paso a la entrega del premio', async () => {
    ruta.query = 'estado=ganador';
    montar(<SorteoResultado />);
    const ganador = await screen.findByRole('region', { name: 'Boleto ganador' });
    expect(within(ganador).getByText('31508')).toBeTruthy();
    expect(within(ganador).getByText('Vendido')).toBeTruthy();
    expect(screen.getByText('Ana P. · Bucaramanga')).toBeTruthy();
    expect(screen.getByText('05/02/2027 · 20:04:41')).toBeTruthy();
    expect(screen.getByText('0x7f3c…a9e1')).toBeTruthy();
    expect(screen.getByText('No tienes que registrar nada')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ir a la entrega del premio' }).getAttribute('href')).toBe('/rifas/RF-00231/entrega');
    expect(screen.queryByRole('button', { name: /número/i })).toBeNull();
  });

  it('TR2e: «Enviar la solicitud» manda la fecha y la hora editadas y muestra la confirmación', async () => {
    ruta.query = 'estado=sin-vender';
    const repo = crearRepositorioEjemplo();
    const pedir = vi.spyOn(repo, 'pedirReprogramacion');
    montarCon(repo, <SorteoResultado />);
    const numero = await screen.findByRole('region', { name: 'Número sorteado' });
    expect(within(numero).getByText('86203')).toBeTruthy();
    expect(within(numero).getByText('Sin vender · próximo a reprogramar')).toBeTruthy();
    expect(screen.getByText(/\(DUDAS D-22\)/)).toBeTruthy();
    const fecha = screen.getByLabelText('Nueva fecha propuesta') as HTMLInputElement;
    const hora = screen.getByLabelText('Hora') as HTMLInputElement;
    expect([fecha.value, hora.value]).toEqual(['12/02/2027', '20:00']);

    // Una fecha que no existe no se envía.
    fireEvent.change(fecha, { target: { value: '31/02/2027' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Enviar la solicitud' }));
    });
    expect(pedir).not.toHaveBeenCalled();
    expect(fecha.getAttribute('aria-invalid')).toBe('true');

    fireEvent.change(fecha, { target: { value: '19/02/2027' } });
    fireEvent.change(hora, { target: { value: '19:00' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Enviar la solicitud' }));
    });
    expect(pedir).toHaveBeenCalledWith('RF-00231', { fecha: '2027-02-19', hora: '19:00' });
    await waitFor(() => expect(screen.getByText('Solicitud enviada')).toBeTruthy());
    expect(screen.getByText('Solicitud enviada').parentElement?.textContent).toContain('Pediste el 19/02/2027 a las 19:00.');
    expect(screen.queryByRole('button', { name: 'Enviar la solicitud' })).toBeNull();
  });
});

describe('R15 con lotería sigue igual', () => {
  it('RF-00142 (lotería) muestra el resultado de la lotería y nada del día del sorteo con número aleatorio', async () => {
    montar(<SorteoResultado />);
    await waitFor(() => expect(screen.getByRole('region', { name: 'Boleto ganador' })).toBeTruthy());
    expect(screen.getByText('Sorteo y resultado')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Evidencia oficial' })).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Datos legales de la rifa' }).textContent).toContain('Lotería de Medellín');
    expect(screen.queryByText('Todo listo para el sorteo')).toBeNull();
    expect(screen.queryByText('No tienes que registrar nada')).toBeNull();
  });
});

describe('TR3 · Sello de los boletos de la rifa', () => {
  it('TR3a: 634 de 640 sellados con su barra, las cifras y el CSV como archivo', async () => {
    const repo = crearRepositorioEjemplo();
    const reporte = vi.spyOn(repo, 'reporteSellos');
    const crear = vi.fn(() => 'blob:sellos');
    const soltar = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { value: crear, configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: soltar, configurable: true });
    const descargas: string[] = [];
    const clic = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      descargas.push(`${this.download}|${this.getAttribute('href')}`);
    });
    montarCon(repo, <SelloRifa />);
    expect(await screen.findByRole('heading', { name: 'Tus 640 boletos vendidos tienen huella' })).toBeTruthy();
    expect(screen.getByText('Mis rifas / Moto Yamaha MT-03 2027 / Sello')).toBeTruthy();
    const barra = screen.getByRole('progressbar', { name: 'Boletos sellados' });
    expect([barra.getAttribute('aria-valuenow'), barra.getAttribute('aria-valuemin'), barra.getAttribute('aria-valuemax')]).toEqual(['634', '0', '640']);
    expect(barra.getAttribute('aria-valuetext')).toBe('634 de 640 boletos sellados');
    const filas = Array.from(document.querySelectorAll('.r6-datos > div')).map((d) => [d.querySelector('dt')?.textContent, d.querySelector('dd')?.textContent]);
    expect(filas).toEqual([
      ['Sellados', '634'],
      ['Sellando (normal, unas horas)', '6'],
      ['Con sello demorado', '0'],
      ['Último sello', '30/11/2026 · 23:58'],
    ]);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Descargar el reporte de sellos (CSV)' }));
    });
    await waitFor(() => expect(descargas).toEqual(['sellos-RF-00142.csv|blob:sellos']));
    expect(reporte).toHaveBeenCalledWith('RF-00142');
    const blob = (crear.mock.calls[0] as unknown as [Blob])[0];
    expect(blob.type).toBe('text/csv;charset=utf-8');
    const csv = await new Promise<string>((listo) => {
      const lector = new FileReader();
      lector.onload = () => listo(String(lector.result));
      lector.readAsText(blob);
    });
    expect(csv.split('\n')[0]).toBe('numero,huella,estado,registro,fecha');
    expect(csv.trim().split('\n')).toHaveLength(641);
    clic.mockRestore();
  });

  it('TR3a: «Compartir el verificador» copia su enlace y avisa', async () => {
    const escribir = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: escribir }, configurable: true });
    montar(<SelloRifa />);
    await screen.findByRole('heading', { name: 'Tus 640 boletos vendidos tienen huella' });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Compartir el verificador' }));
    });
    expect(escribir).toHaveBeenCalledWith('clover.co/verificar');
    await waitFor(() => expect(screen.getByText('Enlace copiado')).toBeTruthy());
  });

  it('TR3b: con demorados, el aviso y el 0611 y el 0612 en su intento 3 de 6', async () => {
    ruta.query = 'estado=demorados';
    montar(<SelloRifa />);
    expect(await screen.findByText('2 boletos con sello demorado')).toBeTruthy();
    const lista = screen.getByRole('list', { name: 'Demorados' });
    const filas = within(lista).getAllByRole('listitem').map((li) => li.textContent);
    expect(filas).toEqual(['Boleto 0611Intento 3 de 6El próximo a las 02:10', 'Boleto 0612Intento 3 de 6El próximo a las 02:10']);
    expect(screen.getByText('Si en 24 horas siguen sin sello, los revisa el equipo de Clover y te avisamos. El sorteo no se mueve por esto.')).toBeTruthy();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('sin datos del sello (API, cuenta no sembrada) muestra un estado vacío honesto', async () => {
    montarCon(comoApi({ obtenerSello: async () => null }), <SelloRifa />);
    expect(await screen.findByText('Todavía no hay datos del sello')).toBeTruthy();
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Descargar el reporte de sellos (CSV)' })).toBeNull();
  });

  it('R14 tiene un acceso «Sello de tus boletos» con 634 de 640 sellados', async () => {
    montar(<PanelRifa />);
    const escritorio = await tablero();
    const acceso = await within(escritorio).findByRole('link', { name: /Sello de tus boletos/ });
    expect(acceso.textContent).toContain('634 de 640 sellados');
    expect(acceso.getAttribute('href')).toBe('/rifas/RF-00142/sello');
  });
});
