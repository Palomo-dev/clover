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

  it('ventas cerradas: cierre a las 20:00 y el botón de entrega deshabilitado', async () => {
    ruta.query = 'estado=cerradas';
    montar(<SorteoResultado />);
    await waitFor(() => expect(screen.getByText('Reporte previo al sorteo')).toBeTruthy());
    expect(screen.getByText('15/01/2027 · 20:00')).toBeTruthy();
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

