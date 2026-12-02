'use client';

/**
 * C4 · Selector de números (diseno/cweb/f1/C4-1440*.html y C4-390.html).
 * Variantes de revisión: `?numeros=0427` preselecciona; `?demo=tomado` simula que otra persona
 * reserva un número de tu selección.
 * En vivo: `suscribirConteos` avisa cada cambio de la rifa (otra persona reserva, paga o libera) y entonces se
 * vuelven a leer los bloques y las celdas que se ven; no hay sondeo propio. Si la conexión falla, se queda lo último.
 * «Al azar» pide al servidor un número libre que no esté ya en tu selección (`alAzar(…, excluir)`) sin reservarlo.
 */
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ErrorDatos,
  MAXIMO_NUMEROS,
  fecha,
  fechaHora,
  miles,
  nombreLoteria,
  numeroBoleto,
  pesos,
  validarNumeroBuscado,
  type BloqueNumeros,
  type Numero,
  type RangoNumeros,
} from '@clover/datos-compradores';
import { Dialogo, Icono, Marco, Responsable } from '@/locales';
import { useConsulta, useDemo } from '@/datos/consulta';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { Aviso, conConteos, disponibles, useConteosEnVivo, useMedia } from '@/locales/f1/comun';
import { CabezaResumen } from '@/locales/f1/compra';
import { memoria } from '@/locales/f1/memoria';
import { Cuadricula, Leyenda, TiraRangos, nivelesDe, textoRango } from '@/locales/f1/selector';
import { ubicacionParaCompra } from '@/locales/registro/ubicacion';
import { textoGuardamosReserva, useParametros } from '@/datos/parametros';
import { estadoVisible, type EstadoVisibleNumero } from '@/locales/estados-numero';
import { AvisoVentasEnPausa, pausaDeError, pausaDeVentas } from '@/locales/ventas-pausa';

interface AvisoC4 {
  tipo: 'info' | 'error';
  texto: string;
  accion?: { texto: string; tipo: 'reintentar' | 'azar' | 'deshacer'; numero?: string };
  ms?: number;
  clase?: string;
}

type Busqueda =
  | { tipo: 'disponible'; numero: string }
  | { tipo: 'ocupado'; numero: string; estado: EstadoVisibleNumero; cercanos: string[] }
  | { tipo: 'error'; texto: string }
  | null;

function lista(nums: string[]): string {
  return nums.length <= 1 ? (nums[0] ?? '') : `${nums.slice(0, -1).join(', ')} y ${nums[nums.length - 1]}`;
}

function textoTotal(n: number): string {
  return n === 1 ? '1 número' : `${n} números`;
}

/** Rangos de cada nivel y de la cuadrícula a partir del índice elegido en cada nivel. */
function rangosDe(cantidad: number, tamanos: number[], ruta: number[]): { niveles: RangoNumeros[]; cuadricula: RangoNumeros } {
  const niveles: RangoNumeros[] = [];
  let rango: RangoNumeros = { desde: 0, hasta: cantidad - 1 };
  tamanos.forEach((t, i) => {
    niveles.push(rango);
    const maxIndice = Math.floor((rango.hasta - rango.desde) / t);
    const k = Math.min(Math.max(0, ruta[i] ?? 0), maxIndice);
    const desde = rango.desde + k * t;
    rango = { desde, hasta: Math.min(rango.hasta, desde + t - 1) };
  });
  return { niveles, cuadricula: rango };
}

/** Índices de cada nivel que llevan al bloque del número `n`. */
function rutaDe(n: number, tamanos: number[]): number[] {
  let desde = 0;
  return tamanos.map((t) => {
    const k = Math.floor((n - desde) / t);
    desde += k * t;
    return k;
  });
}

export default function PaginaNumeros() {
  const { rifa: id } = useParams<{ rifa: string }>();
  const repo = useRepositorio();
  const router = useRouter();
  const params = useSearchParams();
  const demo = useDemo();
  const { comprador, cargando: cargandoSesion } = useSesion();
  const movil = useMedia('(max-width: 767px)');
  const ancho = useMedia('(min-width: 1280px)', true);

  const fichaC = useConsulta((r) => r.rifa(id), [id]);
  const ficha = fichaC.estado === 'listo' ? fichaC.datos : null;
  // Selección inicial: ?numeros=, la que quedó sin reservar o ninguna; solo los que siguen libres.
  const pedidosQ = params.get('numeros');
  const inicial = useConsulta(async (r) => {
    const pedidos = (pedidosQ?.split(',') ?? memoria.seleccion(id)).filter(Boolean);
    const validos: string[] = [];
    for (const p of pedidos.slice(0, MAXIMO_NUMEROS)) {
      try {
        const n = await r.buscarNumero(id, p);
        if (n.estado === 'disponible') validos.push(n.numero);
      } catch {
        /* número fuera de la rifa: se ignora */
      }
    }
    if (demo === 'tomado' && validos.length === 1) {
      const { rifa: f } = await r.rifa(id);
      validos.push(numeroBoleto(Number(validos[0]) + 1, f.cifras));
    }
    return validos;
  }, [id, pedidosQ, demo]);
  const elegidosIniciales = useMemo(() => (inicial.estado === 'listo' ? inicial.datos : []), [inicial.estado, inicial.datos]);

  const [elegidosUsuario, setElegidosUsuario] = useState<string[] | null>(null);
  const elegidos = elegidosUsuario ?? elegidosIniciales;
  const setElegidos = (cambio: string[] | ((e: string[]) => string[])) =>
    setElegidosUsuario((previos) => {
      const base = previos ?? elegidosIniciales;
      return typeof cambio === 'function' ? cambio(base) : cambio;
    });

  const [vueltaLectura, setVueltaLectura] = useState(0);
  // Disponibilidad en vivo de la rifa: se suscribe cuando la ficha cargó; cancela al salir o al cambiar de rifa.
  // Cada cambio (otra versión de los conteos) vuelve a leer los bloques y las celdas que se ven.
  const { conteos } = useConteosEnVivo(repo, id, ficha !== null, () => setVueltaLectura((v) => v + 1));
  const parametros = useParametros();
  // Ventas en pausa (A-14): la de la rifa, la de los conteos o la global; o la que dijo la API al reservar.
  const [pausaAlReservar, setPausaAlReservar] = useState<ReturnType<typeof pausaDeError>>(null);
  const pausa = pausaDeVentas(ficha?.rifa, conteos, parametros) ?? pausaAlReservar;
  const guardamos = textoGuardamosReserva(parametros);
  // Memorizada: la ruta de bloques depende de la rifa y no debe cambiar en cada dibujo.
  const rifa = useMemo(() => (ficha ? conConteos(ficha.rifa, conteos) : undefined), [ficha, conteos]);
  const cantidad = rifa?.cantidadBoletos ?? 0;
  const hayFicha = ficha !== null;
  const tamanos = useMemo(() => nivelesDe(cantidad), [cantidad]);
  const desde = params.get('desde');
  const origen = desde && desde.startsWith('/') ? desde : `/rifas/${id}`;

  const [rutaUsuario, setRuta] = useState<number[] | null>(null);
  const rutaInicial = useMemo(() => {
    // Depende de que la ficha esté, no de los conteos en vivo: así un cambio de conteos no cambia la ruta.
    if (inicial.estado !== 'listo' || !hayFicha) return null;
    const primero = inicial.datos[0];
    return primero ? rutaDe(Number(primero), tamanos) : tamanos.map(() => 0);
  }, [inicial.estado, inicial.datos, hayFicha, tamanos]);
  const ruta = rutaUsuario ?? rutaInicial;

  const [errorLectura, setErrorLectura] = useState(false);
  const errorCarga = fichaC.estado === 'error' || inicial.estado === 'error' || errorLectura;
  const [sinConexion, setSinConexion] = useState(false);
  const [lectura, setLectura] = useState<{ clave: string; niveles: BloqueNumeros[][]; celdas: Numero[] } | null>(null);
  const [foco, setFoco] = useState(0);
  const [enfocar, setEnfocar] = useState(0);
  const [resaltado, setResaltado] = useState<string | null>(null);
  const [aviso, setAviso] = useState<AvisoC4 | null>(null);
  const [busqueda, setBusqueda] = useState<Busqueda>(null);
  const [texto, setTexto] = useState('');
  const [como, setComo] = useState(false);
  const [reservando, setReservando] = useState(false);
  const [tomados, setTomados] = useState<{ ocupados: string[]; libres: string[] } | null>(null);
  const [tomadosDemo, setTomadosDemo] = useState<string[]>([]);

  // Lo que las lecturas en segundo plano necesitan saber sin volver a suscribirse.
  const elegidosRef = useRef(elegidos);
  const claveLeida = useRef<string | null>(null);
  useEffect(() => {
    elegidosRef.current = elegidos;
  }, [elegidos]);
  useEffect(() => {
    claveLeida.current = lectura?.clave ?? null;
  }, [lectura]);

  useEffect(() => {
    if (desde?.startsWith('/')) memoria.guardarOrigen(id, desde);
  }, [id, desde]);
  useEffect(() => {
    if (ruta) memoria.guardarSeleccion(id, elegidos);
  }, [elegidos, id, ruta]);

  const rangos = useMemo(() => (ruta && cantidad ? rangosDe(cantidad, tamanos, ruta) : null), [ruta, cantidad, tamanos]);
  const clave = rangos ? JSON.stringify(rangos) : null;

  const quitarTomados = (ocupados: string[]) => {
    if (ocupados.length === 0) return;
    setElegidos((e) => e.filter((x) => !ocupados.includes(x)));
    setAviso({
      tipo: 'info',
      texto:
        ocupados.length === 1
          ? `Alguien reservó el ${ocupados[0]} antes que tú. Lo quitamos de tu selección.`
          : `Alguien reservó el ${lista(ocupados)} antes que tú. Los quitamos de tu selección.`,
      accion: { texto: 'Elegir otro al azar', tipo: 'azar' },
      ms: 6000,
      clase: 'tomado',
    });
  };
  const quitarTomadosRef = useRef(quitarTomados);
  useEffect(() => {
    quitarTomadosRef.current = quitarTomados;
  });

  // Bloques de cada nivel y celdas del bloque activo: al cambiar de bloque y cuando cambia la disponibilidad.
  // Cada lectura revisa que tu selección siga libre.
  useEffect(() => {
    if (!rangos || !clave || demo === 'cargando') return;
    let vigente = true;
    const leer = async () => {
      try {
        const [bs, cs] = await Promise.all([
          Promise.all(rangos.niveles.map((r, i) => repo.bloques(id, r, tamanos[i]))),
          repo.numeros(id, rangos.cuadricula),
        ]);
        if (!vigente) return;
        setLectura({ clave, niveles: bs, celdas: cs });
        setSinConexion(false);
        setErrorLectura(false);
        setAviso((a) => (a?.clase === 'conexion' ? null : a));
        const ocupados = elegidosRef.current.filter((n) => cs.some((c) => c.numero === n && c.estado !== 'disponible'));
        quitarTomadosRef.current(ocupados);
      } catch {
        if (!vigente) return;
        if (claveLeida.current === clave) {
          setSinConexion(true);
          setAviso({ tipo: 'error', texto: 'Sin conexión. Los números pueden haber cambiado.', clase: 'conexion', accion: { texto: 'Reintentar', tipo: 'reintentar' } });
        } else setErrorLectura(true);
      }
    };
    void leer();
    return () => {
      vigente = false;
    };
  }, [clave, rangos, repo, id, tamanos, demo, vueltaLectura]);

  const celdas = lectura && lectura.clave === clave ? lectura.celdas : null;
  const niveles: (BloqueNumeros[] | null)[] = lectura?.niveles ?? [];

  // ?demo=tomado: a los 1,5 s otra persona reserva el último número de tu selección.
  const hayLectura = lectura !== null;
  useEffect(() => {
    if (demo !== 'tomado' || !hayLectura) return;
    const t = window.setTimeout(() => {
      const el = elegidosRef.current;
      const ultimo = el[el.length - 1];
      if (el.length < 2 || !ultimo) return;
      setTomadosDemo([ultimo]);
      quitarTomadosRef.current([ultimo]);
    }, 1500);
    return () => window.clearTimeout(t);
  }, [demo, hayLectura]);

  const hacerAccion = (accion: AvisoC4['accion']) => {
    if (accion?.tipo === 'reintentar') setVueltaLectura((v) => v + 1);
    if (accion?.tipo === 'azar') void azar();
    if (accion?.tipo === 'deshacer') {
      setElegidos((e) => e.filter((x) => x !== accion.numero));
      setAviso(null);
    }
  };

  const reintentar = () => {
    setErrorLectura(false);
    setVueltaLectura((v) => v + 1);
    if (fichaC.estado === 'error') fichaC.recargar();
    if (inicial.estado === 'error') inicial.recargar();
  };

  const celdasVistas = useMemo(
    () => celdas?.map((c) => (tomadosDemo.includes(c.numero) ? { ...c, estado: 'reservado' as const } : c)) ?? null,
    [celdas, tomadosDemo],
  );

  // El aviso se va solo cuando tiene tiempo.
  useEffect(() => {
    if (!aviso?.ms) return;
    const t = window.setTimeout(() => setAviso(null), aviso.ms);
    return () => window.clearTimeout(t);
  }, [aviso]);

  useEffect(() => {
    if (!resaltado) return;
    const t = window.setTimeout(() => setResaltado(null), 2000);
    return () => window.clearTimeout(t);
  }, [resaltado]);

  const irANumero = (numero: string) => {
    if (!rifa) return;
    const n = Number(numero);
    setRuta(rutaDe(n, tamanos));
    setFoco(n % 100);
    setResaltado(numero);
  };

  const elegir = (n: Numero) => {
    const estado: EstadoVisibleNumero = tomadosDemo.includes(n.numero) ? 'reservado' : estadoVisible(n);
    if (elegidos.includes(n.numero)) {
      setElegidos(elegidos.filter((x) => x !== n.numero));
      return;
    }
    if (estado === 'reservado') {
      setAviso({
        tipo: 'info',
        texto: `El ${n.numero} está reservado. Si no se paga${parametros ? ` en ${parametros.textos.reserva}` : ' a tiempo'}, vuelve a estar disponible.`,
        ms: 6000,
      });
      return;
    }
    if (estado === 'no_vendido') {
      setAviso({ tipo: 'info', texto: `El ${n.numero} no se vendió: las ventas ya cerraron.`, ms: 6000 });
      return;
    }
    if (estado === 'ganador') {
      setAviso({ tipo: 'info', texto: `El ${n.numero} es el número ganador.`, ms: 6000 });
      return;
    }
    if (estado === 'vendido') {
      setAviso({ tipo: 'info', texto: `El ${n.numero} ya se vendió.`, ms: 6000 });
      return;
    }
    if (estado === 'tuyo') {
      setAviso({ tipo: 'info', texto: `El ${n.numero} ya es tuyo.`, ms: 6000 });
      return;
    }
    if (elegidos.length >= MAXIMO_NUMEROS) {
      setAviso({ tipo: 'info', texto: `Puedes elegir hasta ${MAXIMO_NUMEROS} números por compra.`, ms: 6000 });
      return;
    }
    setElegidos([...elegidos, n.numero].sort());
  };

  async function azar() {
    if (!rifa) return;
    if (elegidos.length >= MAXIMO_NUMEROS) {
      setAviso({ tipo: 'info', texto: `Puedes elegir hasta ${MAXIMO_NUMEROS} números por compra.`, ms: 6000 });
      return;
    }
    try {
      // El servidor elige entre los libres, sin los que ya tienes, y no reserva nada.
      const [nuevo] = await repo.alAzar(id, 1, elegidos);
      if (!nuevo) return;
      setElegidos((e) => [...e, nuevo].sort());
      irANumero(nuevo);
      setAviso({
        tipo: 'info',
        texto: `Te elegimos el ${nuevo}.`,
        ms: 6000,
        accion: { texto: 'Deshacer', tipo: 'deshacer', numero: nuevo },
      });
    } catch {
      setAviso({ tipo: 'error', texto: 'Sin conexión. Los números pueden haber cambiado.', clase: 'conexion', accion: { texto: 'Reintentar', tipo: 'reintentar' } });
    }
  }

  const buscar = async () => {
    if (!rifa) return;
    const error = validarNumeroBuscado(texto, cantidad, rifa.cifras);
    if (error) {
      setBusqueda({ tipo: 'error', texto: error });
      return;
    }
    try {
      const n = await repo.buscarNumero(id, texto);
      irANumero(n.numero);
      const visible = estadoVisible(n);
      if (visible === 'disponible' && !elegidos.includes(n.numero)) {
        setBusqueda({ tipo: 'disponible', numero: n.numero });
      } else if (visible === 'disponible') {
        setBusqueda(null);
      } else {
        const i = Number(n.numero);
        const cerca = await repo.numeros(id, { desde: Math.max(0, i - 30), hasta: Math.min(cantidad - 1, i + 30) });
        const cercanos = cerca
          .filter((c) => estadoVisible(c) === 'disponible' && !elegidos.includes(c.numero))
          .sort((a, b) => Math.abs(Number(a.numero) - i) - Math.abs(Number(b.numero) - i))
          .slice(0, 3)
          .map((c) => c.numero)
          .sort();
        setBusqueda({ tipo: 'ocupado', numero: n.numero, estado: visible, cercanos });
      }
    } catch (e) {
      setBusqueda({ tipo: 'error', texto: e instanceof ErrorDatos ? e.message : 'Escribe un número.' });
    }
  };

  const cambiarBloque = (paso: 1 | -1) => {
    if (!rangos) return;
    const inicio = rangos.cuadricula.desde + paso * 100;
    if (inicio < 0 || inicio > cantidad - 1) return;
    setRuta(rutaDe(inicio, tamanos));
    setFoco(0);
  };

  const elegirNivel = (nivel: number, i: number) => {
    if (!ruta) return;
    setRuta([...ruta.slice(0, nivel), i, ...tamanos.slice(nivel + 1).map(() => 0)]);
    setFoco(0);
    if (nivel === tamanos.length - 1) setEnfocar((x) => x + 1);
  };

  const reservar = async (numeros: string[]) => {
    if (!rifa || numeros.length === 0) return;
    setReservando(true);
    setTomados(null);
    try {
      // Ubicación al reservar (RQ-109), solo si ya dio el permiso: aquí no se pregunta.
      const { ubicacion } = await ubicacionParaCompra();
      const reserva = await repo.reservar(id, numeros, ubicacion ? { ubicacion } : undefined);
      memoria.guardarCompra(reserva.id, { rifaId: id, numeros: reserva.numeros, origen: memoria.origen(id) ?? origen });
      memoria.guardarSeleccion(id, []);
      router.push(comprador ? `/compra/${reserva.id}/pago` : `/compra/${reserva.id}/ingreso`);
    } catch (e) {
      const enPausa = pausaDeError(e);
      if (enPausa) {
        setPausaAlReservar(enPausa);
        setReservando(false);
        return;
      }
      if (e instanceof ErrorDatos && e.codigo === 'no_disponible') {
        const det = e.detalle as { numeros?: string[] } | undefined;
        const ocupados = det?.numeros?.filter((n) => numeros.includes(n)) ?? [];
        if (ocupados.length > 0) {
          setElegidos((el) => el.filter((x) => !ocupados.includes(x)));
          setTomados({ ocupados, libres: numeros.filter((n) => !ocupados.includes(n)) });
          setVueltaLectura((v) => v + 1);
          setReservando(false);
          return;
        }
      }
      setAviso({ tipo: 'error', texto: 'Sin conexión. Los números pueden haber cambiado.', clase: 'conexion', accion: { texto: 'Reintentar', tipo: 'reintentar' } });
    }
    setReservando(false);
  };

  const total = (rifa?.precioBoleto ?? 0) * elegidos.length;
  const cargandoTodo = !rifa || !celdasVistas;
  const etiquetaGrid = rangos ? `Números del ${numeroBoleto(rangos.cuadricula.desde, rifa?.cifras)} al ${numeroBoleto(rangos.cuadricula.hasta, rifa?.cifras)}` : 'Números';
  const ultimo = tamanos.length - 1;
  const ventaCerrada = rifa ? rifa.estado !== 'en_venta' : false;
  const puedeReservar = elegidos.length > 0 && !sinConexion && !reservando && !ventaCerrada && !cargandoSesion && !pausa;
  // Estados de la norma que se ven en el bloque: la leyenda los suma (No vendido al cierre, Ganador).
  const extraLeyenda = useMemo(() => {
    const vistos = new Set(celdasVistas?.map((c) => estadoVisible(c)) ?? []);
    return (['no_vendido', 'ganador'] as const).filter((e) => vistos.has(e));
  }, [celdasVistas]);

  const chips = (quitar: boolean) => (
    <span className="cw-f1-chips-num">
      {elegidos.map((n) => (
        <span key={n} className="cw-f1-chip-num">
          {n}
          {quitar && (
            <button type="button" aria-label={`Quitar ${n}`} onClick={() => setElegidos(elegidos.filter((x) => x !== n))}>
              <Icono nombre="cerrar" />
            </button>
          )}
        </span>
      ))}
    </span>
  );

  const botonReservar = (clase: string) => (
    <button
      className={`cl-btn ${puedeReservar ? 'cl-btn--compra' : ''} ${clase}`}
      type="button"
      disabled={!puedeReservar}
      aria-describedby={pausa ? 'c4-pausa' : sinConexion ? 'c4-sin-conexion' : undefined}
      onClick={() => reservar(elegidos)}
    >
      {reservando ? 'Reservando…' : 'Reservar'}
    </button>
  );

  const avisoArriba: ReactNode = aviso ? (
    <Aviso
      tipo={aviso.tipo}
      className="cw-f1-aviso-c4 cw-f1-m8"
      accion={
        aviso.accion ? (
          <button className="cl-btn cl-btn--texto" type="button" onClick={() => hacerAccion(aviso.accion)}>
            {aviso.accion.texto}
          </button>
        ) : undefined
      }
    >
      {aviso.texto}
    </Aviso>
  ) : null;

  const placeholder = `Número, ej.: ${numeroBoleto(427, rifa?.cifras ?? 4)}`;

  const buscador = (
    <div className="cw-f1-busqueda-zona">
      <div className="cw-f1-busqueda">
        <form
          className={`cl-campo${busqueda?.tipo === 'error' ? ' is-error' : ''}`}
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            void buscar();
          }}
        >
          <label className="cl-entrada">
            <Icono nombre="buscar" tam={20} />
            <input
              type="text"
              inputMode="numeric"
              maxLength={rifa?.cifras ?? 4}
              placeholder={placeholder}
              aria-label="Busca un número"
              aria-describedby={busqueda?.tipo === 'error' ? 'c4-error-busqueda' : undefined}
              aria-invalid={busqueda?.tipo === 'error' ? true : undefined}
              value={texto}
              disabled={cargandoTodo}
              onChange={(e) => {
                setTexto(e.target.value.replace(/\D/g, ''));
                setBusqueda(null);
              }}
            />
          </label>
        </form>
        <button className="cl-btn cl-btn--secundario" type="button" disabled={cargandoTodo || ventaCerrada} onClick={() => void azar()}>
          <Icono nombre="balota" />
          Al azar
        </button>
      </div>
      {busqueda && (
        <div className="cw-f1-globo" role={busqueda.tipo === 'error' ? 'alert' : 'status'}>
          {busqueda.tipo === 'error' ? (
            <p className="cl-campo__error" id="c4-error-busqueda">
              <Icono nombre="alerta" tam={16} />
              {busqueda.texto}
            </p>
          ) : busqueda.tipo === 'disponible' ? (
            <div className="cw-f1-entre">
              <span className="cl-dato">{busqueda.numero} · Disponible</span>
              <button
                type="button"
                className="cl-btn cl-btn--secundario cw-f1-btn-corto"
                onClick={() => {
                  elegir({ numero: busqueda.numero, estado: 'disponible' });
                  setBusqueda(null);
                }}
              >
                Elegir
              </button>
            </div>
          ) : (
            <div className="cw-f1-col" style={{ gap: 8 }}>
              <span className="cl-cuerpo">
                {busqueda.estado === 'vendido'
                  ? `${busqueda.numero} ya se vendió.`
                  : busqueda.estado === 'tuyo'
                    ? `${busqueda.numero} ya es tuyo.`
                    : busqueda.estado === 'no_vendido'
                      ? `${busqueda.numero} no se vendió.`
                      : busqueda.estado === 'ganador'
                        ? `${busqueda.numero} es el número ganador.`
                        : `${busqueda.numero} está reservado.`}{' '}
                {busqueda.cercanos.length > 0 ? 'Cercanos disponibles:' : ''}
              </span>
              <span className="cw-f1-fila">
                {busqueda.cercanos.map((c) => (
                  <button
                    key={c}
                    type="button"
                    className="cl-chip"
                    onClick={() => {
                      elegir({ numero: c, estado: 'disponible' });
                      irANumero(c);
                      setBusqueda(null);
                    }}
                  >
                    {c}
                  </button>
                ))}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const tirasArriba = tamanos.slice(0, ancho ? ultimo : tamanos.length).map((t, nivel) => (
    <TiraRangos
      key={t}
      id={`c4-nivel-${nivel}`}
      bloques={niveles[nivel] ?? null}
      activo={ruta?.[nivel] ?? 0}
      alElegir={(i) => elegirNivel(nivel, i)}
      etiqueta={`Bloques de ${miles(t)} números`}
      cargando={cargandoTodo}
    />
  ));

  const enfocarNivel = (nivel: number) =>
    document.querySelector<HTMLElement>(`#c4-nivel-${nivel} [aria-pressed="true"]`)?.focus();

  /** Migas de bloque: la rifa entera y el bloque elegido en cada nivel; llevan el foco a esa tira. */
  const migas =
    tamanos.length > 1 && rifa ? (
      <nav className="cw-f1-migas-bloque" aria-label="Bloque">
        <button type="button" className="cl-btn cl-btn--texto cw-f1-btn-corto" onClick={() => enfocarNivel(0)}>
          {numeroBoleto(0, rifa.cifras)}–{numeroBoleto(cantidad - 1, rifa.cifras)}
        </button>
        {tamanos.slice(0, -1).map((t, nivel) => {
          const b = niveles[nivel]?.[ruta?.[nivel] ?? 0];
          return b ? (
            <button
              key={t}
              type="button"
              className="cl-btn cl-btn--texto cw-f1-btn-corto"
              aria-current={nivel === tamanos.length - 2 ? 'location' : undefined}
              onClick={() => enfocarNivel(nivel + 1)}
            >
              {textoRango(b)}
            </button>
          ) : null;
        })}
      </nav>
    ) : null;

  const tiraCentenas =
    ancho && tamanos.length > 0 ? (
      <TiraRangos
        vertical
        id={`c4-nivel-${ultimo}`}
        bloques={niveles[ultimo] ?? null}
        activo={ruta?.[ultimo] ?? 0}
        alElegir={(i) => elegirNivel(ultimo, i)}
        etiqueta="Bloques de 100 números"
        cargando={cargandoTodo}
      />
    ) : null;

  const siguiente = rangos && rangos.cuadricula.hasta < cantidad - 1 && rifa ? `${numeroBoleto(rangos.cuadricula.hasta + 1, rifa.cifras)}–${numeroBoleto(Math.min(cantidad - 1, rangos.cuadricula.hasta + 100), rifa.cifras)}` : null;

  const cuadricula = errorCarga ? (
    <div className="cw-f1-estado-zona" role="alert">
      <span className="cl-icono-caja">
        <Icono nombre="alerta" />
      </span>
      <h2 className="cl-h3">No pudimos cargar los números</h2>
      <p className="cl-cuerpo cl-texto-2">Revisa tu conexión e inténtalo de nuevo.</p>
      <button className="cl-btn cl-btn--secundario" type="button" onClick={reintentar}>
        Reintentar
      </button>
    </div>
  ) : !celdasVistas ? (
    <div className={movil ? 'cw-f1-cuadricula-movil' : 'cw-f1-cuadricula'} aria-busy="true">
      <span className="cl-oculto" role="status">
        Cargando
      </span>
      {Array.from({ length: movil ? 30 : 100 }, (_, i) => (
        <span key={i} className="cl-esqueleto cw-f1-celda-esq" aria-hidden="true" />
      ))}
    </div>
  ) : (
    <div className="cw-f1-col cw-f1-cuadricula-zona">
      <Cuadricula
        celdas={celdasVistas}
        elegidos={elegidos}
        columnas={movil ? 5 : 10}
        foco={Math.min(foco, celdasVistas.length - 1)}
        alFoco={setFoco}
        alElegir={elegir}
        alCambiarBloque={cambiarBloque}
        resaltado={resaltado}
        etiqueta={etiquetaGrid}
        atenuada={sinConexion}
        movil={movil}
        enfocar={enfocar}
      />
      {movil && siguiente && (
        <button type="button" className="cl-btn cl-btn--secundario cl-btn--bloque cw-f1-m16" onClick={() => cambiarBloque(1)}>
          Siguiente bloque: {siguiente}
        </button>
      )}
    </div>
  );

  const anunciar = <span className="cl-oculto" aria-live="polite">{elegidos.length > 0 ? `Tus números: ${lista(elegidos)}. ${textoTotal(elegidos.length)}, ${pesos(total)}.` : 'No has elegido números.'}</span>;

  return (
    <Marco
      activa="rifas"
      celular={{
        titulo: 'Elige tus números',
        atras: origen,
        acciones: (
          <button className="cl-btn-icono" type="button" aria-label="Cómo funciona" onClick={() => setComo(true)}>
            <Icono nombre="info" />
          </button>
        ),
      }}
    >
      {rifa && ficha && (
        <Link className="cw-f1-resumen-movil cw-f1-solo-movil" href={`/rifas/${rifa.id}`}>
          <span className="cw-f1-entre">
            <span className="cl-cuerpo-fuerte">{rifa.nombre}</span>
            <span className="cw-f1-vivo cw-f1-mono12">{miles(disponibles(rifa))} disponibles</span>
          </span>
          <span className="cw-f1-mono12 cl-texto-2">
            {pesos(rifa.precioBoleto)} · {miles(rifa.cantidadBoletos)} boletos · Sorteo {fecha(rifa.fechaSorteo)} · {nombreLoteria(rifa.loteria)}
          </span>
        </Link>
      )}
      <div className="cw-pagina cw-f1-c4">
        <div className="cw-contenedor cw-reticula">
          <section className="cw-c8 cw-f1-col cw-f1-c4-principal" aria-label="Elige tus números">
            <div className="cw-f1-titulo-fila cw-solo-escritorio">
              <button className="cl-btn-icono" type="button" aria-label="Atrás" onClick={() => router.push(origen)}>
                <Icono nombre="atras" />
              </button>
              <h1 className="cl-h2">Elige tus números</h1>
              <button className="cl-btn-icono" type="button" aria-label="Cómo funciona" onClick={() => setComo(true)}>
                <Icono nombre="info" />
              </button>
              {rifa && (
                <span className="cw-f1-vivo cl-dato" aria-live="polite">
                  {miles(disponibles(rifa))} disponibles
                </span>
              )}
            </div>
            <div className="cw-f1-m16 cw-f1-c4-busqueda">{buscador}</div>
            {migas && <div className="cw-f1-m16">{migas}</div>}
            {tirasArriba.length > 0 && <div className="cw-f1-col cw-f1-m16 cw-f1-tiras-arriba">{tirasArriba}</div>}
            <div className="cw-f1-m16 cw-f1-c4-leyenda">
              <Leyenda extra={extraLeyenda} />
            </div>
            {pausa && <AvisoVentasEnPausa pausa={pausa} id="c4-pausa" className="cw-f1-m16" />}
            {avisoArriba}
            <div className="cw-f1-selector" style={{ marginTop: aviso ? 16 : 24 }}>
              {tiraCentenas}
              {cuadricula}
            </div>
          </section>

          <aside className="cw-c4 cw-fija cw-f1-resumen cw-f1-c4-resumen" aria-label="Resumen de compra">
            {ficha ? <CabezaResumen rifa={ficha.rifa} rifador={ficha.rifador} enlace /> : <span className="cl-esqueleto" style={{ height: 48 }} />}
            {rifa && (
              <dl className="cw-f1-filas cw-f1-m16">
                <div>
                  <dt>Sorteo</dt>
                  <dd>{fechaHora(rifa.fechaSorteo)}</dd>
                </div>
                <div>
                  <dt>Lotería</dt>
                  <dd>{nombreLoteria(rifa.loteria)}</dd>
                </div>
                <div>
                  <dt>Precio por boleto</dt>
                  <dd>{pesos(rifa.precioBoleto)}</dd>
                </div>
              </dl>
            )}
            {elegidos.length > 0 ? (
              <>
                <p className="cl-pie cl-texto-2 cw-f1-m16">Tus números</p>
                <div className="cw-f1-m8">{chips(true)}</div>
              </>
            ) : (
              <p className="cl-pie cl-texto-2 cw-f1-m16">Toca los números que quieras. {guardamos}</p>
            )}
            <div className="cw-f1-entre cw-f1-m16 cw-f1-total-c4">
              <span className="cl-pie cl-texto-2">{textoTotal(elegidos.length)}</span>
              <span className="cw-f1-mono20">{pesos(total)}</span>
            </div>
            {botonReservar('cl-btn--bloque cw-f1-m16')}
            {pausa ? (
              <p className="cl-pie cl-texto-2 cw-f1-m8">Las ventas están en pausa: no se puede reservar por ahora.</p>
            ) : sinConexion ? (
              <p className="cl-pie cl-texto-2 cw-f1-m8" id="c4-sin-conexion">
                Necesitas conexión para reservar.
              </p>
            ) : (
              <p className="cl-pie cl-texto-2 cw-f1-m8">{guardamos}</p>
            )}
            <div className="cw-f1-m12">
              <Responsable />
            </div>
          </aside>
        </div>
      </div>

      <div className="cw-f1-zona-fija cw-f1-c4-fija">
        {elegidos.length > 0 ? (
          <div className="cw-f1-fila cw-f1-fila-chips">
            <span className="cl-pie cl-texto-2">Tus números</span>
            {chips(true)}
          </div>
        ) : (
          <p className="cl-pie cl-texto-2">{pausa ? 'Las ventas están en pausa: no se puede reservar por ahora.' : `Toca los números que quieras. ${guardamos}`}</p>
        )}
        <div className="cw-f1-entre">
          <span className="cw-f1-col">
            <span className="cl-pie cl-texto-2">{textoTotal(elegidos.length)}</span>
            <span className="cw-f1-mono20">{pesos(total)}</span>
          </span>
          {botonReservar('cw-f1-btn-reservar')}
        </div>
        <Responsable />
      </div>
      {anunciar}

      <Dialogo
        abierto={como}
        alCerrar={() => setComo(false)}
        titulo="Cómo funciona"
        pie={
          <button type="button" className="cl-btn cl-btn--principal" onClick={() => setComo(false)}>
            Entendido
          </button>
        }
      >
        <div className="cw-f1-col" style={{ gap: 12 }}>
          <p className="cl-cuerpo">Toca los números que quieras, hasta {MAXIMO_NUMEROS}.</p>
          <p className="cl-cuerpo">{guardamos}</p>
          <p className="cl-cuerpo">Si no pagas a tiempo, vuelven a estar disponibles para otras personas.</p>
          <div className="cw-f1-m8">
            <Leyenda grande extra={extraLeyenda} />
          </div>
        </div>
      </Dialogo>

      <Dialogo
        abierto={tomados !== null}
        alCerrar={() => setTomados(null)}
        sinCerrar
        titulo={tomados && tomados.libres.length === 0 ? 'Tus números ya no están disponibles' : 'Un número ya no está disponible'}
        pie={
          tomados && tomados.libres.length > 0 ? (
            <>
              <button type="button" className="cl-btn cl-btn--texto" onClick={() => setTomados(null)}>
                Elegir otro
              </button>
              <button type="button" className="cl-btn cl-btn--principal" onClick={() => tomados && void reservar(tomados.libres)}>
                Reservar {lista(tomados.libres)}
              </button>
            </>
          ) : (
            <button type="button" className="cl-btn cl-btn--principal" onClick={() => setTomados(null)}>
              Elegir otros
            </button>
          )
        }
      >
        {tomados && tomados.libres.length > 0 ? (
          <p>
            El {lista(tomados.ocupados)} lo reservó otra persona mientras elegías. ¿Quieres reservar solo el {lista(tomados.libres)}?
          </p>
        ) : (
          <p>Tus números ya no están disponibles. Elige otros.</p>
        )}
      </Dialogo>
    </Marco>
  );
}
