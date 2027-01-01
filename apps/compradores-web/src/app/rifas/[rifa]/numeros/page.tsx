'use client';

/**
 * C4 · Elegir números (tableros Numeros*). Con más de 1.000 boletos, primero se entra a un bloque de 1.000.
 * Variantes de revisión: `?numeros=0427` preselecciona; `?demo=tomado` simula que otra persona
 * reserva un número de tu selección.
 * En vivo: `suscribirConteos` avisa cada cambio de la rifa (otra persona reserva, paga o libera) y entonces se
 * vuelven a leer los bloques y las celdas que se ven; no hay sondeo propio. Si la conexión falla, se queda lo último.
 * «Al azar» pide al servidor un número libre que no esté ya en tu selección (`alAzar(…, excluir)`) sin reservarlo.
 */
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { aLoSumo } from '@clover/tokens/red';
import Link from 'next/link';
import {
  ErrorDatos,
  MAXIMO_NUMEROS,
  fecha,
  miles,
  numeroBoleto,
  pesos,
  validarNumeroBuscado,
  type BloqueNumeros,
  type Numero,
  type RangoNumeros,
  type FrenoDeCompra,
} from '@clover/datos-compradores';
import { BotonIcono, Icono } from '@clover/ui-web';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Marco, Migas } from '@/locales';
import { BarraAccion, Cargando, Dialogo, Encabezado, Esqueleto, EstadoCentrado } from '@/locales/kit';
import { useConsulta, useDemo } from '@/datos/consulta';
import { useControl } from '@/datos/control';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { CompraCerca, DialogoFreno, SinComprar } from '@/locales/control/en-compra';
import { AvisoLinea } from '@/locales/cuenta-celular/piezas';
import { Aviso, SelloYFrase, conConteos, disponibles, hrefGrupo, useConteosEnVivo, useMedia } from '@/locales/f1/comun';
import { CabezaResumen } from '@/locales/f1/compra';
import { memoria } from '@/locales/f1/memoria';
import { BloquesMil, ColumnaBloques, Cuadricula, Leyenda } from '@/locales/f1/selector';
import { BarraCompra, EstadoCelular } from '@/locales/f1/celular-piezas';
import { BarraNumeros, BuscarCelular, CambiarBloque, ConflictoCelular, EncontradoCelular, FlotaCelular, HojaComoFunciona, LeyendaCelular, ListaBloques, SinRedCelular, TiraRangos } from '@/locales/f1/numeros-celular';
import { UbicacionCelular } from '@/locales/compra2026/ubicacion-celular';
import { pedirUbicacion } from '@/locales/registro/ubicacion';
import { useParametros } from '@/datos/parametros';
import { estadoVisible, type EstadoVisibleNumero } from '@/locales/estados-numero';
import { AvisoVentasEnPausa, pausaDeVentas, type pausaDeError } from '@/locales/ventas-pausa';
import { FilasDePremios, cuantosPremios, esCombo } from '@/locales/compra2026/combo';
import { DialogoMinimo, minimoDe } from '@/locales/compra2026/minimo';
import { AzarConMinimo, ComoElegir, LlevasDe, NumeroDeCombo, ResumenDeCombo, UltimosNumeros, type ModoNumeros } from '@/locales/compra2026/numeros';
import { useReservar } from '@/locales/compra2026/reservar';
import { NoSeVendeAqui, PedirUbicacion, type lugaresDeError } from '@/locales/compra2026/ubicacion-pago';

interface AvisoC4 {
  tipo: 'info' | 'error';
  texto: string;
  accion?: { texto: string; tipo: 'reintentar' | 'azar' | 'deshacer' | 'pagar'; numero?: string; reservaId?: string };
  ms?: number;
  clase?: string;
}

type Busqueda =
  | { tipo: 'disponible'; numero: string }
  | { tipo: 'ocupado'; numero: string; estado: EstadoVisibleNumero; reservaId?: string; cercanos: string[]; terminan: string[] }
  | { tipo: 'error'; texto: string }
  | null;

function lista(nums: string[]): string {
  return nums.length <= 1 ? (nums[0] ?? '') : `${nums.slice(0, -1).join(', ')} y ${nums[nums.length - 1]}`;
}

const CIEN = 100;
const MIL = 1000;
/** Bloques de 1.000 que se ven antes de «Ver más bloques». */
const BLOQUES_POR_TANDA = 20;

/** Dónde se está mirando: el bloque de 1.000 (null: eligiéndolo) y, dentro, el de 100. */
interface Lugar {
  mil: number | null;
  cien: number;
}

function lugarDe(n: number, grande: boolean): Lugar {
  return grande ? { mil: Math.floor(n / MIL), cien: Math.floor((n % MIL) / CIEN) } : { mil: null, cien: Math.floor(n / CIEN) };
}

function rangosDe(cantidad: number, grande: boolean, lugar: Lugar): { bloques: RangoNumeros; celdas: RangoNumeros | null } {
  const todo = { desde: 0, hasta: cantidad - 1 };
  if (grande && lugar.mil === null) return { bloques: todo, celdas: null };
  const mil = lugar.mil ?? 0;
  const bloques = grande ? { desde: mil * MIL, hasta: Math.min(cantidad - 1, (mil + 1) * MIL - 1) } : todo;
  const desde = Math.min(bloques.desde + lugar.cien * CIEN, bloques.hasta);
  return { bloques, celdas: { desde, hasta: Math.min(bloques.hasta, desde + CIEN - 1) } };
}

const TITULO_OCUPADO: Record<EstadoVisibleNumero, string> = {
  vendido: 'Ya se vendió',
  reservado: 'Está reservado',
  tuyo: 'Ya es tuyo',
  no_vendido: 'No se vendió',
  ganador: 'Es el número ganador',
  disponible: 'Está libre',
};
const CLASE_OCUPADO: Record<EstadoVisibleNumero, string> = {
  vendido: 'is-vendido',
  reservado: 'is-reservado',
  tuyo: 'is-mio',
  no_vendido: 'is-no-vendido',
  ganador: 'is-ganador',
  disponible: 'is-libre',
};

export default function PaginaNumeros() {
  const { rifa: id } = useParams<{ rifa: string }>();
  const repo = useRepositorio();
  const router = useRouter();
  const params = useSearchParams();
  const demo = useDemo();
  const { comprador, cargando: cargandoSesion } = useSesion();
  const movil = useMedia('(max-width: 767px)');

  const fichaC = useConsulta((r) => r.rifa(id), [id]);
  const ficha = fichaC.estado === 'listo' ? fichaC.datos : null;
  // Selección inicial: ?numeros=, la que quedó sin reservar o ninguna; solo los que siguen libres.
  const pedidosQ = params.get('numeros');
  const inicial = useConsulta(async (r) => {
    const pedidos = (pedidosQ?.split(',') ?? memoria.seleccion(id)).filter(Boolean);
    const validos: string[] = [];
    // De a diez: una compra puede traer hasta cien. Un número fuera de la rifa se ignora.
    for (let i = 0; i < Math.min(pedidos.length, MAXIMO_NUMEROS); i += 10) {
      const grupo = await Promise.all(pedidos.slice(i, Math.min(i + 10, MAXIMO_NUMEROS)).map((p) => r.buscarNumero(id, p).catch(() => null)));
      for (const n of grupo) if (n?.estado === 'disponible') validos.push(n.numero);
    }
    if (demo === 'tomado' && validos.length === 1) {
      const { rifa: f } = await r.rifa(id);
      validos.push(numeroBoleto(Number(validos[0]) + 1, f.cifras));
    }
    // Empieza donde todavía hay: en una rifa muy vendida, las primeras centenas no tienen libres.
    let conLibres = 0;
    if (validos.length === 0 && (await r.rifa(id)).rifa.cantidadBoletos <= MIL) {
      const cien = await r.bloques(id).catch(() => []);
      conLibres = Math.max(0, cien.findIndex((b) => b.disponibles > 0));
    }
    return { validos, conLibres };
  }, [id, pedidosQ, demo]);
  const elegidosIniciales = useMemo(() => (inicial.estado === 'listo' ? inicial.datos.validos : []), [inicial.estado, inicial.datos]);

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
  // En una rifa muy movida llegan muchos seguidos: se lee de una y después máximo cada dos segundos y medio.
  const [relectura] = useState(() => aLoSumo(() => setVueltaLectura((v) => v + 1), 2500));
  useEffect(() => relectura.parar, [relectura]);
  const { conteos } = useConteosEnVivo(repo, id, ficha !== null, relectura.pedir);
  const parametros = useParametros();
  // Ventas en pausa (A-14): la de la rifa, la de los conteos o la global; o la que dijo la API al reservar.
  // Su límite, su pausa o su autoexclusión no dejaron reservar.
  const { control } = useControl();
  const [freno, setFreno] = useState<FrenoDeCompra | null>(null);
  const detenida = control !== null && control.estado !== 'libre';
  const [pausaAlReservar, setPausaAlReservar] = useState<ReturnType<typeof pausaDeError>>(null);
  const pausa = pausaDeVentas(ficha?.rifa, conteos, parametros) ?? pausaAlReservar;
  const guardamos = `Al reservar, guardamos tus números${parametros ? ` ${parametros.textos.reserva}` : ''} mientras pagas.`;
  // Memorizada: el lugar depende de la rifa y no debe cambiar en cada dibujo.
  const rifa = useMemo(() => (ficha ? conConteos(ficha.rifa, conteos) : undefined), [ficha, conteos]);
  const cantidad = rifa?.cantidadBoletos ?? 0;
  const hayFicha = ficha !== null;
  const grande = cantidad > MIL;
  const desde = params.get('desde');
  const origen = desde && desde.startsWith('/') ? desde : `/rifas/${id}`;
  const apartar = useReservar(id, origen);

  const [lugarUsuario, setLugar] = useState<Lugar | null>(null);
  const lugarInicial = useMemo((): Lugar | null => {
    // Depende de que la ficha esté, no de los conteos en vivo: así un cambio de conteos no mueve el bloque.
    if (inicial.estado !== 'listo' || !hayFicha) return null;
    const primero = inicial.datos.validos[0];
    return primero ? lugarDe(Number(primero), grande) : { mil: null, cien: inicial.datos.conLibres };
  }, [inicial.estado, inicial.datos, hayFicha, grande]);
  const lugar = lugarUsuario ?? lugarInicial;
  const eligeMil = grande && lugar?.mil === null;
  const [tandas, setTandas] = useState(1);

  const [errorLectura, setErrorLectura] = useState(false);
  const errorCarga = fichaC.estado === 'error' || inicial.estado === 'error' || errorLectura;
  const [sinConexion, setSinConexion] = useState(false);
  const [lectura, setLectura] = useState<{ clave: string; bloques: BloqueNumeros[]; celdas: Numero[] } | null>(null);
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

  // Compra mínima: se empieza al azar con el mínimo; a mano se completa. Si quedan menos, se venden sueltos.
  const minimoRifa = rifa?.compraMinima ?? 1;
  const libresRifa = rifa ? disponibles(rifa) : 0;
  const enVenta = rifa?.estado === 'en_venta';
  const ultimos = enVenta && minimoRifa > 1 && libresRifa > 0 && libresRifa < minimoRifa;
  const minimo = rifa ? minimoDe(rifa, libresRifa) : 1;
  const [modoUsuario, setModoUsuario] = useState<ModoNumeros | null>(null);
  const modo: ModoNumeros = minimo <= 1 || !enVenta ? 'mano' : (modoUsuario ?? (pedidosQ || params.get('modo') === 'mano' ? 'mano' : 'azar'));
  const [cantidadUsuario, setCantidadUsuario] = useState<number | null>(null);
  const cantidadAzar = Math.min(MAXIMO_NUMEROS, Math.max(minimo, cantidadUsuario ?? Math.max(minimo, Number(params.get('cantidad')) || 0, elegidosIniciales.length)), libresRifa || MAXIMO_NUMEROS);
  const [porQue, setPorQue] = useState(false);
  const [verTodos, setVerTodos] = useState(false);
  const combo = rifa && esCombo(rifa) ? cuantosPremios(rifa) : 0;
  const vistaCombo = combo > 0 && grande && enVenta && !verTodos && elegidosIniciales.length < 2;
  const [fueraDeLugar, setFueraDeLugar] = useState<ReturnType<typeof lugaresDeError>>(null);
  // La rifa es local y no se sabe dónde está la persona: se pide la ubicación y se vuelve a reservar.
  const [faltaUbicacion, setFaltaUbicacion] = useState<{ tipo: 'confirma' | 'no'; numeros: string[] } | null>(null);

  // Al azar, los números siguen a la cantidad: se piden los que faltan y se quitan los que sobran.
  const faltanAzar = modo === 'azar' && inicial.estado === 'listo' && hayFicha ? cantidadAzar - elegidos.length : 0;
  useEffect(() => {
    if (faltanAzar === 0) return;
    let vigente = true;
    const alinear = async () => {
      if (faltanAzar < 0) return setElegidosUsuario(elegidos.slice(0, cantidadAzar));
      try {
        const nuevos = await repo.alAzar(id, faltanAzar, elegidos);
        if (vigente && nuevos.length > 0) setElegidosUsuario([...elegidos, ...nuevos]);
      } catch {
        if (vigente) setAviso({ tipo: 'error', texto: 'Sin conexión. Los números pueden haber cambiado.', clase: 'conexion', accion: { texto: 'Reintentar', tipo: 'reintentar' } });
      }
    };
    void alinear();
    return () => {
      vigente = false;
    };
  }, [faltanAzar, cantidadAzar, elegidos, repo, id, vueltaLectura]);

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
    if (lugar) memoria.guardarSeleccion(id, elegidos);
  }, [elegidos, id, lugar]);

  const rangos = useMemo(() => (lugar && cantidad ? rangosDe(cantidad, grande, lugar) : null), [lugar, cantidad, grande]);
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
  // Mientras se reserva y se abre la página siguiente, tus números ya salen reservados: son los tuyos, no de otra persona.
  const reservandoRef = useRef(false);
  useEffect(() => {
    quitarTomadosRef.current = quitarTomados;
    reservandoRef.current = reservando;
  });

  // Bloques y celdas del bloque activo: al cambiar de bloque y cuando cambia la disponibilidad.
  // Cada lectura revisa que tu selección siga libre.
  useEffect(() => {
    if (!rangos || !clave || demo === 'cargando') return;
    let vigente = true;
    const leer = async () => {
      try {
        const [bs, cs] = await Promise.all([
          repo.bloques(id, rangos.bloques, rangos.celdas ? CIEN : MIL),
          rangos.celdas ? repo.numeros(id, rangos.celdas) : [],
        ]);
        if (!vigente) return;
        setLectura({ clave, bloques: bs, celdas: cs });
        setSinConexion(false);
        setErrorLectura(false);
        setAviso((a) => (a?.clase === 'conexion' ? null : a));
        const ocupados = elegidosRef.current.filter((n) => cs.some((c) => c.numero === n && c.estado !== 'disponible'));
        if (!reservandoRef.current) quitarTomadosRef.current(ocupados);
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
  }, [clave, rangos, repo, id, demo, vueltaLectura]);

  const celdas = lectura && lectura.clave === clave ? lectura.celdas : null;
  // Al pasar de un bloque de 100 a otro, la columna sigue a la vista mientras se lee.
  const bloques = lectura && rangos && lectura.bloques[0] && Number(lectura.bloques[0].desde) === rangos.bloques.desde && (lectura.celdas.length > 0) === (rangos.celdas !== null) ? lectura.bloques : null;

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
    if (accion?.tipo === 'pagar' && accion.reservaId) router.push(`/compra/${accion.reservaId}/${comprador ? 'pago' : 'ingreso'}`);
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
    // En celular flota sobre la barra: ninguno se queda, salvo el de la conexión.
    const ms = aviso?.ms ?? (movil && aviso && aviso.clase !== 'conexion' ? 6000 : 0);
    if (!ms) return;
    const t = window.setTimeout(() => setAviso(null), ms);
    return () => window.clearTimeout(t);
  }, [aviso, movil]);

  useEffect(() => {
    if (!resaltado) return;
    const t = window.setTimeout(() => setResaltado(null), 2000);
    return () => window.clearTimeout(t);
  }, [resaltado]);

  // En celular, el número que se buscó o salió al azar queda a la vista.
  const aLaVista = movil && resaltado !== null && celdasVistas !== null;
  useEffect(() => {
    if (aLaVista) document.querySelector('.ca-num .is-resaltado')?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, [aLaVista, resaltado]);

  const irANumero = (numero: string) => {
    if (!rifa) return;
    const n = Number(numero);
    setLugar(lugarDe(n, grande));
    setFoco(n % CIEN);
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
    if (n.reservaId) {
      setAviso({ tipo: 'info', texto: `El ${n.numero} está guardado para ti. Falta pagarlo.`, ms: 6000, accion: { texto: 'Ir a pagar', tipo: 'pagar', reservaId: n.reservaId } });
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
    if (!rifa || (movil && !texto)) return;
    const error = validarNumeroBuscado(texto, cantidad, rifa.cifras);
    if (error) {
      setBusqueda({ tipo: 'error', texto: movil ? error.replace(/va del (\S+) al /, 'va de $1 a ') : error });
      return;
    }
    try {
      const n = await repo.buscarNumero(id, texto);
      irANumero(n.numero);
      const visible = estadoVisible(n);
      if (visible === 'disponible') {
        setBusqueda(elegidos.includes(n.numero) && !movil ? null : { tipo: 'disponible', numero: n.numero });
        return;
      }
      const i = Number(n.numero);
      const libre = (c: Numero) => estadoVisible(c) === 'disponible' && !elegidos.includes(c.numero);
      const cercania = (a: Numero, b: Numero) => Math.abs(Number(a.numero) - i) - Math.abs(Number(b.numero) - i);
      const seis = (l: Numero[]) => l.filter(libre).sort(cercania).slice(0, 6).map((c) => c.numero).sort();
      // Los que terminan igual: los diez más cercanos, de 100 en 100.
      const centena = Math.floor(i / CIEN);
      const primera = Math.max(0, Math.min(centena - 5, Math.ceil(cantidad / CIEN) - 10));
      const iguales = Array.from({ length: 10 }, (_, k) => (primera + k) * CIEN + (i % CIEN)).filter((x) => x !== i && x < cantidad);
      const [cerca, terminan] = await Promise.all([
        repo.numeros(id, { desde: Math.max(0, i - 30), hasta: Math.min(cantidad - 1, i + 30) }),
        Promise.all(iguales.map((x) => repo.buscarNumero(id, numeroBoleto(x, rifa.cifras)))),
      ]);
      setBusqueda({ tipo: 'ocupado', numero: n.numero, estado: visible, ...(n.reservaId ? { reservaId: n.reservaId } : {}), cercanos: seis(cerca), terminan: seis(terminan) });
    } catch (e) {
      setBusqueda({ tipo: 'error', texto: e instanceof ErrorDatos ? e.message : 'Escribe un número.' });
    }
  };

  const cambiarBloque = (paso: 1 | -1) => {
    if (!rangos?.celdas) return;
    const inicio = rangos.celdas.desde + paso * CIEN;
    if (inicio < 0 || inicio > cantidad - 1) return;
    setLugar(lugarDe(inicio, grande));
    setFoco(0);
  };

  const elegirBloque = (cien: number) => {
    if (!lugar) return;
    setLugar({ ...lugar, cien });
    setFoco(0);
    setBusqueda(null);
    setEnfocar((x) => x + 1);
  };

  const entrarMil = (mil: number) => {
    setLugar({ mil, cien: 0 });
    setFoco(0);
    setBusqueda(null);
    window.scrollTo({ top: 0 });
  };

  const borrarBusqueda = () => {
    setTexto('');
    setBusqueda(null);
  };

  const agregar = (numero: string) => {
    elegir({ numero, estado: 'disponible' });
    irANumero(numero);
    borrarBusqueda();
  };

  /** Completa la selección al azar, sin tocar los que ya están. */
  const completar = async (base: string[]) => {
    const faltan = minimo - base.length;
    if (faltan <= 0) return;
    try {
      const nuevos = await repo.alAzar(id, faltan, base);
      setElegidosUsuario([...base, ...nuevos].sort());
      setAviso({ tipo: 'info', texto: nuevos.length === 1 ? `Te elegimos el ${nuevos[0]}.` : `Te elegimos el ${lista(nuevos)}.`, ms: 6000 });
    } catch {
      setAviso({ tipo: 'error', texto: 'Sin conexión. Los números pueden haber cambiado.', clase: 'conexion', accion: { texto: 'Reintentar', tipo: 'reintentar' } });
    }
  };

  const reservar = async (numeros: string[]) => {
    if (!rifa || numeros.length === 0) return;
    setReservando(true);
    setTomados(null);
    const primero = numeros[0];
    if (demo === 'conflicto' && primero) {
      setElegidos(numeros.slice(1));
      setTomados({ ocupados: [primero], libres: numeros.slice(1) });
      setModoUsuario('mano');
      setReservando(false);
      return;
    }
    const fallo = await apartar(numeros);
    if (fallo?.tipo === 'freno') setFreno(fallo.freno);
    else if (fallo?.tipo === 'pausa') setPausaAlReservar(fallo.pausa);
    else if (fallo?.tipo === 'tomados') {
      setElegidos((el) => el.filter((x) => !fallo.ocupados.includes(x)));
      setTomados({ ocupados: fallo.ocupados, libres: fallo.libres });
      if (minimo > 1) setModoUsuario('mano');
      setVueltaLectura((v) => v + 1);
    } else if (fallo?.tipo === 'ubicacion') setFaltaUbicacion({ tipo: 'confirma', numeros });
    else if (fallo?.tipo === 'lugar') setFueraDeLugar(fallo.lugares);
    // La compra mínima, la venta que cerró o un lugar que el servidor no detalla: se dice tal cual.
    else if (fallo?.tipo === 'mensaje' || fallo?.tipo === 'cerrada') setAviso({ tipo: 'error', texto: fallo.texto });
    else if (fallo) setAviso({ tipo: 'error', texto: 'Sin conexión. Los números pueden haber cambiado.', clase: 'conexion', accion: { texto: 'Reintentar', tipo: 'reintentar' } });
    setReservando(false);
  };

  const total = (rifa?.precioBoleto ?? 0) * elegidos.length;
  const cargandoTodo = !rifa || !celdasVistas;
  const ventaCerrada = rifa ? rifa.estado !== 'en_venta' : false;
  const puedeReservar = elegidos.length >= minimo && !sinConexion && !reservando && !ventaCerrada && !cargandoSesion && !pausa && !detenida;
  const del = (r: RangoNumeros) => `${numeroBoleto(r.desde, rifa?.cifras)} al ${numeroBoleto(r.hasta, rifa?.cifras)}`;
  // Estados de la norma que se ven en el bloque: la leyenda los suma (No vendido al cierre, Ganador).
  const extraLeyenda = useMemo(() => {
    const vistos = new Set(celdasVistas?.map((c) => estadoVisible(c)) ?? []);
    return (['no_vendido', 'ganador'] as const).filter((e) => vistos.has(e));
  }, [celdasVistas]);
  const n = elegidos.length;
  const faltanTrasConflicto = tomados ? minimo - tomados.libres.length : 0;
  const rotuloTotal = n === 0 ? 'Total' : `Total por ${n} ${n === 1 ? 'boleto' : 'boletos'}`;

  const fichas = (
    <span className="cw-num__fichas">
      {elegidos.map((x) => (
        <button key={x} type="button" className="cl-numero is-seleccionado" aria-label={`Quitar ${x}`} onClick={() => setElegidos(elegidos.filter((y) => y !== x))}>
          {x}
          <Icono nombre="cerrar" tamano={16} />
        </button>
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
      {reservando
        ? 'Reservando…'
        : vistaCombo
          ? 'Continuar'
          : minimo > 1 && n < minimo
            ? n === 0
              ? `Elige al menos ${minimo}`
              : `Te faltan ${minimo - n}`
            : n === 0
              ? ultimos
                ? 'Elige un boleto'
                : 'Elige un número'
              : `Reservar ${n}`}
      {puedeReservar && <Icono nombre="adelante" tamano={20} className="cw-desde-1024" />}
    </button>
  );

  const buscador = (
    <div className="cw-num__buscar">
      <form
        className={`cl-campo${busqueda?.tipo === 'error' ? ' is-error' : ''}`}
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          void buscar();
        }}
      >
        <label className="cl-entrada cl-entrada--buscar">
          <Icono nombre="buscar" tamano={20} />
          <input
            type="text"
            inputMode="numeric"
            enterKeyHint="search"
            maxLength={rifa?.cifras ?? 4}
            placeholder={`${movil ? 'Número' : 'Escribe un número'}, ej.: ${numeroBoleto(427, rifa?.cifras ?? 4)}`}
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
          {texto && (
            <button type="button" className="cw-num__borrar" aria-label="Borrar" onClick={borrarBusqueda}>
              <Icono nombre="cerrar" tamano={20} />
            </button>
          )}
        </label>
        {busqueda?.tipo === 'error' && (
          <p className="cl-campo__error" id="c4-error-busqueda" role="alert">
            <Icono nombre="alerta" tamano={16} />
            {busqueda.texto}
          </p>
        )}
      </form>
      <button className="cl-btn cl-btn--suave" type="button" disabled={cargandoTodo || ventaCerrada} onClick={() => void azar()}>
        <Icono nombre="azar" tamano={20} />
        Al azar
      </button>
    </div>
  );

  const avisos: ReactNode = (
    <>
      {pausa && <AvisoVentasEnPausa pausa={pausa} id="c4-pausa" />}
      {ventaCerrada && !pausa && <Aviso>Las ventas de esta rifa ya cerraron. Puedes ver los números, pero no reservarlos.</Aviso>}
      {aviso && (
        <Aviso
          tipo={aviso.tipo}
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
      )}
    </>
  );

  const parecidos = (titulo: string, nums: string[]) =>
    nums.length > 0 && (
      <>
        <h2 className="cw-num__h2">{titulo}</h2>
        <div className="cw-num__parecidos">
          {nums.map((x) => (
            <button key={x} type="button" className="cl-numero is-libre" aria-label={`Elegir ${x}`} disabled={ventaCerrada} onClick={() => agregar(x)}>
              {x}
            </button>
          ))}
        </div>
      </>
    );

  const rangoVisto = rangos?.celdas ?? null;
  const bloqueVisto = bloques?.[lugar?.cien ?? 0];
  const centro = errorCarga ? (
    <EstadoCentrado
      tono="error"
      titulo="No pudimos cargar los números"
      texto="Revisa tu conexión e inténtalo de nuevo."
      acciones={
        <button className="cl-btn" type="button" onClick={reintentar}>
          Reintentar
        </button>
      }
    />
  ) : rifa && vistaCombo ? (
    <NumeroDeCombo
      key={rifa.id}
      rifa={rifa}
      elegido={elegidos[0]}
      libres={libresRifa}
      alElegir={(x) => setElegidosUsuario(x ? [x] : [])}
      alVerTodos={() => setVerTodos(true)}
    />
  ) : rifa && ultimos ? (
    <UltimosNumeros rifa={rifa} libres={libresRifa} elegidos={elegidos} vuelta={vueltaLectura} alAlternar={(x) => setElegidos((e) => (e.includes(x) ? e.filter((y) => y !== x) : [...e, x].sort()))} />
  ) : modo === 'azar' && rifa ? (
    <AzarConMinimo
      cantidad={cantidadAzar}
      minimo={minimo}
      libres={libresRifa}
      numeros={elegidos}
      alCambiarCantidad={setCantidadUsuario}
      alCambiarNumeros={() => {
        setCantidadUsuario(cantidadAzar);
        setElegidosUsuario([]);
      }}
    />
  ) : eligeMil ? (
    <section aria-labelledby="c4-miles">
      <h2 className="cw-num__h2" id="c4-miles">
        {rifa && `${miles(disponibles(rifa))} disponibles`}
      </h2>
      <p className="cw-num__apoyo">Escribe tu número o entra a un bloque de 1.000.</p>
      <BloquesMil bloques={bloques} cuantos={tandas * BLOQUES_POR_TANDA} alElegir={entrarMil} />
      {bloques && (
        <div className="cw-num__pie">
          <span>
            Bloques 1 a {Math.min(bloques.length, tandas * BLOQUES_POR_TANDA)} de {miles(bloques.length)}
          </span>
          {bloques.length > tandas * BLOQUES_POR_TANDA && (
            <button type="button" className="cl-btn cl-btn--secundario" onClick={() => setTandas((t) => t + 1)}>
              <Icono nombre="abajo" tamano={20} />
              Ver más bloques
            </button>
          )}
        </div>
      )}
    </section>
  ) : busqueda?.tipo === 'ocupado' ? (
    <section aria-label={`Resultado de buscar el ${busqueda.numero}`} role="status">
      <div className="cw-num__ocupado cw-tarjeta">
        <span className={`cl-numero ${CLASE_OCUPADO[busqueda.estado]}`} aria-hidden="true">
          {busqueda.numero}
        </span>
        <p>
          <b>
            <span className="cl-oculto">{busqueda.numero}: </span>
            {busqueda.reservaId ? 'Guardado para ti, falta pagarlo' : TITULO_OCUPADO[busqueda.estado]}
          </b>
          {busqueda.cercanos.length + busqueda.terminan.length > 0 ? 'Estos son los más parecidos' : 'No hay parecidos libres'}
        </p>
        {busqueda.reservaId && (
          <button type="button" className="cl-btn cl-btn--texto" onClick={() => hacerAccion({ texto: '', tipo: 'pagar', ...(busqueda.reservaId ? { reservaId: busqueda.reservaId } : {}) })}>
            Ir a pagar
          </button>
        )}
        <button type="button" className="cl-btn cl-btn--texto" onClick={borrarBusqueda}>
          Ver el bloque
        </button>
      </div>
      {parecidos(`Cerca del ${busqueda.numero}`, busqueda.cercanos)}
      {parecidos(`Terminan en ${busqueda.numero.slice(-2)}`, busqueda.terminan)}
    </section>
  ) : (
    <div>
      {busqueda?.tipo === 'disponible' && (
        <div className="cw-num__libre cw-tarjeta" role="status">
          <span className="cl-numero is-libre" aria-hidden="true">
            {busqueda.numero}
          </span>
          <p>
            <b>
              <span className="cl-oculto">{busqueda.numero}: </span>
              Está libre
            </b>
          </p>
          <button type="button" className="cl-btn" disabled={ventaCerrada} onClick={() => agregar(busqueda.numero)}>
            Elegir
          </button>
        </div>
      )}
      {!celdasVistas ? (
        <Cargando etiqueta="Cargando los números">
          <div className="cw-num__grilla">
            {Array.from({ length: 10 }, (_, f) => (
              <div key={f}>
                {Array.from({ length: movil ? 5 : 10 }, (_, c) => (
                  <span key={c} className="cl-esqueleto cl-numero" />
                ))}
              </div>
            ))}
          </div>
        </Cargando>
      ) : (
        <Cuadricula
          celdas={celdasVistas}
          elegidos={elegidos}
          columnas={movil ? 5 : 10}
          foco={Math.min(foco, celdasVistas.length - 1)}
          alFoco={setFoco}
          alElegir={elegir}
          alCambiarBloque={cambiarBloque}
          resaltado={resaltado}
          etiqueta={rangoVisto ? `Números del ${del(rangoVisto)}` : 'Números'}
          atenuada={sinConexion}
          enfocar={enfocar}
        />
      )}
      {rangoVisto && rifa && (
        <div className="cw-num__pie">
          <span>
            {del(rangoVisto)}
            {bloqueVisto && ` · ${miles(bloqueVisto.disponibles)} ${bloqueVisto.disponibles === 1 ? 'libre' : 'libres'}`}
            {rifa && bloqueVisto && !ventaCerrada && ` de ${miles(disponibles(rifa))} en toda la rifa`}
          </span>
          {cantidad > CIEN && (
            <div>
              <button type="button" className="cl-btn cl-btn--secundario" disabled={rangoVisto.desde === 0} onClick={() => cambiarBloque(-1)}>
                <Icono nombre="atras" tamano={20} />
                Anteriores
              </button>
              <button type="button" className="cl-btn cl-btn--secundario" disabled={rangoVisto.hasta >= cantidad - 1} onClick={() => cambiarBloque(1)}>
                Siguientes
                <Icono nombre="adelante" tamano={20} />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );

  const enBloqueMil = grande && !eligeMil && rangos !== null;
  // Al azar, los últimos y el combo no miran bloques: sin buscador, columna ni leyenda.
  const sinCuadricula = vistaCombo || ultimos || modo === 'azar';
  const titulo = enBloqueMil && !sinCuadricula ? del(rangos.bloques) : vistaCombo ? 'Elige tu número' : 'Elige tus números';
  const conBarra = n > 0 && !ventaCerrada;
  const porQueMinimo = minimoRifa > 1 && (
    <button className="cl-btn cl-btn--secundario" type="button" onClick={() => setPorQue(true)}>
      <Icono nombre="info" tamano={20} />
      Por qué hay un mínimo
    </button>
  );
  const apoyoRifa = rifa && (combo ? `Combo de ${combo} premios · ${pesos(rifa.precioBoleto, rifa.moneda)} por boleto` : `${rifa.nombre} · ${pesos(rifa.precioBoleto, rifa.moneda)} por boleto${minimoRifa > 1 ? ` · desde ${minimoRifa} boletos` : ''}`);

  const dialogoFreno = rifa && freno && (
    <DialogoFreno
      freno={freno}
      rifa={rifa}
      alCerrar={() => setFreno(null)}
      llevando={reservando}
      {...(freno.tipo === 'limite' && freno.alcanzan >= minimo
        ? {
            alLlevar: (cuantos: number) => {
              const estos = elegidos.slice(0, cuantos);
              setFreno(null);
              setElegidos(estos);
              void reservar(estos);
            },
          }
        : {})}
    />
  );

  if (faltaUbicacion && rifa) {
    const usar = async () => {
      setReservando(true);
      const { ubicacion } = await pedirUbicacion();
      setReservando(false);
      if (!ubicacion) return setFaltaUbicacion({ ...faltaUbicacion, tipo: 'no' });
      setFaltaUbicacion(null);
      void reservar(faltaUbicacion.numeros);
    };
    if (movil) return <UbicacionCelular paso={{ tipo: faltaUbicacion.tipo }} lugar={rifa.lugar} rifaId={id} mirando={reservando} alUsar={() => void usar()} alCerrar={() => setFaltaUbicacion(null)} />;
    return (
      <Marco activa="rifas" pie sinPestanas={false} celular={{ titulo: 'Elige tus números', atras: () => setFaltaUbicacion(null) }}>
        <PedirUbicacion paso={{ tipo: faltaUbicacion.tipo }} lugar={rifa.lugar} pidiendo={reservando} alUsar={() => void usar()} alDejar={() => setFaltaUbicacion(null)} />
      </Marco>
    );
  }
  if (fueraDeLugar && movil) return <UbicacionCelular paso={{ tipo: 'fuera', lugares: fueraDeLugar }} lugar={rifa?.lugar} rifaId={id} mirando={false} alUsar={() => {}} alCerrar={() => setFueraDeLugar(null)} />;
  if (fueraDeLugar)
    return (
      <Marco activa="rifas" pie sinPestanas={false} celular={{ titulo: 'Elige tus números', atras: `/rifas/${id}` }}>
        <NoSeVendeAqui lugares={fueraDeLugar} rifaId={id} />
      </Marco>
    );

  if (movil) {
    const encima = (
      <>
        <CompraCerca total={total} {...(rifa?.moneda ? { moneda: rifa.moneda } : {})} />
        <SinComprar />
      </>
    );
    const conexionCaida = sinConexion || aviso?.clase === 'conexion';
    const flota = aviso && aviso.clase !== 'conexion' ? aviso : null;
    const aMano = !sinCuadricula;
    const abreAlAzar = minimo > 1 && enVenta && (eligeMil || !grande) ? setModoUsuario : undefined;
    const sigue = rangoVisto && rangoVisto.hasta < cantidad - 1 ? rangoVisto.hasta + 1 : null;
    const quitar = (x: string) => setElegidos((e) => e.filter((y) => y !== x));
    const precio = pesos(rifa?.precioBoleto ?? 0, rifa?.moneda);
    const boletos = (cuantos: number) => (cuantos === 1 ? '1 boleto' : `${cuantos} boletos de ${precio}`);
    return (
      <Marco
        activa="rifas"
        pie
        sinPestanas
        celular={{
          titulo: vistaCombo ? 'Elige tu número' : 'Elige tus números',
          ...(rifa ? { subtitulo: `${combo ? `Combo de ${combo} premios` : rifa.nombre} · ${precio}` } : {}),
          atras: verTodos ? () => setVerTodos(false) : origen,
          acciones: <BotonIcono icono="info" variante="relleno" etiqueta={minimo > 1 ? 'Por qué hay un mínimo' : 'Cómo funciona'} onClick={() => (minimo > 1 ? setPorQue(true) : setComo(true))} />,
        }}
      >
        <div className="ca-num">
          {errorCarga ? (
            <EstadoCelular error icono="alerta" titulo="No pudimos cargar esto" texto="Revisa tu conexión e inténtalo de nuevo.">
              <button className="cl-btn" type="button" onClick={reintentar}>
                Reintentar
              </button>
            </EstadoCelular>
          ) : !rifa || inicial.estado !== 'listo' ? (
            <Cargando etiqueta="Cargando los números">
              <div className="ca-num__esq">
                <span className="cl-esqueleto" style={{ height: 48 }} />
                <span className="cl-esqueleto" style={{ height: 60 }} />
                <span className="cl-esqueleto" style={{ height: 440 }} />
              </div>
            </Cargando>
          ) : (
            <>
              {aMano && (
                <BuscarCelular
                  cifras={rifa.cifras}
                  texto={texto}
                  apagado={false}
                  sinAzar={ventaCerrada}
                  alEscribir={(v) => {
                    setTexto(v);
                    setBusqueda(null);
                  }}
                  alBuscar={() => void buscar()}
                  alAzar={() => void azar()}
                  {...(abreAlAzar ? { modo: abreAlAzar } : {})}
                />
              )}
              <div className="ca-num__avisos">
                {pausa && <AvisoVentasEnPausa pausa={pausa} id="c4-pausa" />}
                {ventaCerrada && !pausa && <Aviso>Las ventas de esta rifa ya cerraron. Puedes ver los números, pero no reservarlos.</Aviso>}
                {aMano && busqueda?.tipo === 'error' && (
                  <AvisoLinea tono="alerta" icono="alerta">
                    {busqueda.texto}
                  </AvisoLinea>
                )}
                {aMano && busqueda && busqueda.tipo !== 'error' && (
                  <EncontradoCelular
                    numero={busqueda.numero}
                    estado={busqueda.tipo === 'ocupado' ? busqueda.estado : 'disponible'}
                    elegido={elegidos.includes(busqueda.numero)}
                    parecidos={busqueda.tipo === 'ocupado' ? busqueda.cercanos : []}
                    cerrada={ventaCerrada}
                    alElegir={agregar}
                    {...(busqueda.tipo === 'ocupado' && busqueda.reservaId ? { alPagar: () => hacerAccion({ texto: '', tipo: 'pagar', reservaId: busqueda.reservaId ?? '' }) } : {})}
                  />
                )}
                {conexionCaida && <SinRedCelular alReintentar={() => setVueltaLectura((v) => v + 1)} />}
                {aMano && enBloqueMil && <CambiarBloque rango={del(rangos.bloques)} alCambiar={() => setLugar({ mil: null, cien: 0 })} />}
              </div>
              {vistaCombo ? (
                <NumeroDeCombo key={rifa.id} celular minutos={parametros?.reservaMinutos} rifa={rifa} elegido={elegidos[0]} libres={libresRifa} alElegir={(x) => setElegidosUsuario(x ? [x] : [])} alVerTodos={() => setVerTodos(true)} />
              ) : ultimos ? (
                <div className="ca-ultimos">
                  <UltimosNumeros rifa={rifa} libres={libresRifa} elegidos={elegidos} vuelta={vueltaLectura} alReintentar={() => setVueltaLectura((v) => v + 1)} alAlternar={(x) => setElegidos((e) => (e.includes(x) ? e.filter((y) => y !== x) : [...e, x].sort()))} />
                </div>
              ) : modo === 'azar' ? (
                <div className="ca-azar">
                  <ComoElegir modo="azar" alCambiar={setModoUsuario} />
                  <AzarConMinimo
                    cantidad={cantidadAzar}
                    minimo={minimo}
                    libres={libresRifa}
                    numeros={elegidos}
                    alCambiarCantidad={setCantidadUsuario}
                    alCambiarNumeros={() => {
                      setCantidadUsuario(cantidadAzar);
                      setElegidosUsuario([]);
                    }}
                  />
                </div>
              ) : eligeMil ? (
                <ListaBloques bloques={bloques} disponibles={libresRifa} alElegir={entrarMil} />
              ) : (
                <>
                  {cantidad > CIEN && <TiraRangos bloques={bloques} activo={lugar?.cien ?? 0} alElegir={elegirBloque} />}
                  <div className={`ca-num__cuerpo${conexionCaida ? ' is-atenuado' : ''}`}>
                    <LeyendaCelular extra={extraLeyenda} />
                    {celdasVistas ? (
                      <Cuadricula
                        celdas={celdasVistas}
                        elegidos={elegidos}
                        columnas={5}
                        foco={Math.min(foco, celdasVistas.length - 1)}
                        alFoco={setFoco}
                        alElegir={elegir}
                        alCambiarBloque={cambiarBloque}
                        resaltado={resaltado}
                        etiqueta={rangoVisto ? `Números del ${del(rangoVisto)}` : 'Números'}
                        enfocar={enfocar}
                      />
                    ) : (
                      <Cargando etiqueta="Cargando los números">
                        <div className="cw-num__grilla">
                          {Array.from({ length: 8 }, (_, f) => (
                            <div key={f}>
                              {Array.from({ length: 5 }, (_, c) => (
                                <span key={c} className="cl-esqueleto cl-numero" />
                              ))}
                            </div>
                          ))}
                        </div>
                      </Cargando>
                    )}
                    {sigue !== null && celdasVistas && (
                      <button
                        type="button"
                        className="cl-btn cl-btn--secundario cl-btn--bloque"
                        aria-label={`Ver los siguientes, ${numeroBoleto(sigue, rifa.cifras)}–${numeroBoleto(Math.min(cantidad - 1, sigue + CIEN - 1), rifa.cifras)}`}
                        onClick={() => {
                          cambiarBloque(1);
                          window.scrollTo({ top: 0 });
                        }}
                      >
                        Ver los siguientes
                      </button>
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </div>

        {flota && <FlotaCelular {...(flota.accion ? { accion: { texto: flota.accion.texto, alTocar: () => hacerAccion(flota.accion) } } : {})}>{flota.texto}</FlotaCelular>}
        {rifa &&
          !errorCarga &&
          (ventaCerrada ? (
            <BarraCompra etiqueta="Ventas cerradas" className="ca-dock-uno">
              <Link className="cl-btn cl-btn--bloque" href={hrefGrupo(rifa)}>
                Ver rifas parecidas
              </Link>
            </BarraCompra>
          ) : vistaCombo ? (
            <BarraCompra encima={encima} total={precio} detalle="1 número">
              <button type="button" className="cl-btn" disabled={!puedeReservar} aria-busy={reservando} onClick={() => void reservar(elegidos)}>
                Continuar
              </button>
            </BarraCompra>
          ) : ultimos || modo === 'azar' ? (
            <BarraCompra encima={encima} total={pesos((rifa.precioBoleto || 0) * (ultimos ? Math.max(1, n) : cantidadAzar), rifa.moneda)} detalle={ultimos && n === 0 ? 'cada boleto' : boletos(ultimos ? n : cantidadAzar)}>
              <button type="button" className="cl-btn cl-btn--compra" disabled={!puedeReservar || (!ultimos && n !== cantidadAzar)} aria-busy={reservando} onClick={() => void reservar(elegidos)}>
                {ultimos && n === 0 ? 'Elige un boleto' : `Reservar ${ultimos ? n : cantidadAzar}`}
                {!(ultimos && n === 0) && <Icono nombre="adelante" tamano={20} />}
              </button>
            </BarraCompra>
          ) : (
            <BarraNumeros
              rifa={rifa}
              elegidos={elegidos}
              minimo={minimo}
              eligeBloque={eligeMil}
              minutos={parametros?.reservaMinutos}
              sinConexion={conexionCaida}
              pausada={pausa !== null}
              puede={puedeReservar}
              reservando={reservando}
              encima={encima}
              alQuitar={quitar}
              alCompletar={() => void completar(elegidos)}
              alReservar={() => void reservar(elegidos)}
            />
          ))}
        <span className="cl-oculto" aria-live="polite">
          {n > 0 ? `Tus números: ${lista(elegidos)}. ${rotuloTotal}, ${pesos(total, rifa?.moneda)}.` : ''}
        </span>

        <HojaComoFunciona abierta={como} alCerrar={() => setComo(false)} minutos={parametros?.reservaMinutos} extra={extraLeyenda} />
        {rifa && <DialogoMinimo rifa={rifa} abierto={porQue} alCerrar={() => setPorQue(false)} />}
        {dialogoFreno}
        {tomados && (
          <ConflictoCelular
            ocupados={tomados.ocupados}
            quedan={tomados.libres}
            minimo={minimo}
            alCerrar={() => setTomados(null)}
            alReservar={() => void reservar(tomados.libres)}
            alCompletar={() => {
              setTomados(null);
              void completar(tomados.libres);
            }}
          />
        )}
      </Marco>
    );
  }

  return (
    <Marco
      activa="rifas"
      pie
      menuAngosto
      sinPestanas={conBarra}
      celular={{
        titulo,
        atras: verTodos && !enBloqueMil ? () => setVerTodos(false) : enBloqueMil && !sinCuadricula ? () => setLugar({ mil: null, cien: 0 }) : origen,
        acciones: <BotonIcono icono="info" etiqueta={minimoRifa > 1 ? 'Por qué hay un mínimo' : 'Cómo funciona'} onClick={() => (minimoRifa > 1 ? setPorQue(true) : setComo(true))} />,
      }}
    >
      <div className="cw-pagina">
        <div className="cw-contenedor cw-num">
          <Migas
            pasos={[
              { texto: 'Rifas', href: '/rifas' },
              ...(combo ? [{ texto: 'Combos', href: '/rifas?grupo=combos' }] : []),
              { texto: rifa?.nombre ?? 'Rifa', href: `/rifas/${id}` },
              ...(enBloqueMil && !sinCuadricula ? [{ texto: titulo }] : [{ texto: 'Números' }]),
            ]}
          />
          {!ultimos && <Encabezado
            titulo={titulo}
            apoyo={apoyoRifa || <Esqueleto ancho={280} alto={18} />}
            soloEscritorio
            acciones={
              <>
                {enBloqueMil && !sinCuadricula && (
                  <button className="cl-btn cl-btn--secundario" type="button" onClick={() => setLugar({ mil: null, cien: 0 })}>
                    <Icono nombre="rifas" tamano={20} />
                    Cambiar de bloque
                  </button>
                )}
                {porQueMinimo || (
                  <button className="cl-btn cl-btn--secundario" type="button" onClick={() => setComo(true)}>
                    <Icono nombre="info" tamano={20} />
                    Cómo funciona
                  </button>
                )}
              </>
            }
          />}
          {rifa && (
            <p className="cw-num__rifa cw-solo-celular">
              <Link href={`/rifas/${rifa.id}`}>{rifa.nombre}</Link> · {pesos(rifa.precioBoleto, rifa.moneda)} por boleto
            </p>
          )}
          {minimo > 1 && enVenta && (modo === 'azar' || eligeMil) && <ComoElegir modo={modo} alCambiar={setModoUsuario} />}
          {!sinCuadricula && (
            <div className="cw-num__arriba">
              {buscador}
              <Leyenda extra={extraLeyenda} />
            </div>
          )}
          <div className={`cw-num__cols${sinCuadricula || eligeMil || errorCarga || (cantidad > 0 && cantidad <= CIEN) ? ' is-sin-bloques' : ''}`}>
            {!sinCuadricula && !eligeMil && !(cantidad > 0 && cantidad <= CIEN) && !errorCarga && (
              <ColumnaBloques bloques={bloques} activo={lugar?.cien ?? 0} alElegir={elegirBloque} titulo={grande ? 'De 100 en 100' : 'Bloques'} />
            )}
            <div className="cw-num__centro">
              <div className="cw-num__avisos">{avisos}</div>
              {centro}
            </div>
            <aside className={`cw-num__lado${conBarra ? ' con-barra' : ''}`} aria-label="Resumen de compra">
              {rifa && vistaCombo ? (
                <>
                  <div className="cw-num__resumen cw-num__resumen--combo">
                    <ResumenDeCombo rifa={rifa} numeros={elegidos}>
                      <CompraCerca total={total} {...(rifa?.moneda ? { moneda: rifa.moneda } : {})} />
                      <SinComprar />
                      {botonReservar('cl-btn--bloque cl-btn--grande')}
                    </ResumenDeCombo>
                  </div>
                  <FilasDePremios premios={rifa.premios ?? []} />
                </>
              ) : (
              <div className="cw-num__resumen cw-tarjeta">
                {ficha ? <CabezaResumen rifa={ficha.rifa} apoyo={ficha.rifador.nombre} enlace /> : <Esqueleto alto={72} />}
                {rifa && (
                  <dl>
                    <div>
                      <dt>{ventaCerrada ? 'Sorteo' : 'Sortea el'}</dt>
                      <dd>{fecha(rifa.fechaSorteo)}</dd>
                    </div>
                    <div>
                      <dt>Boleto</dt>
                      <dd>{pesos(rifa.precioBoleto, rifa.moneda)}</dd>
                    </div>
                    {minimo > 1 && enVenta && (
                      <div>
                        <dt>Mínimo</dt>
                        <dd>{minimo}</dd>
                      </div>
                    )}
                  </dl>
                )}
                {ventaCerrada && rifa ? (
                  <div className="cw-num__tuyos">
                    <h2>Ventas cerradas</h2>
                    <p>Ya no se pueden reservar números de esta rifa.</p>
                    <Link className="cl-btn cl-btn--bloque cl-btn--grande" href={hrefGrupo(rifa)}>
                      Ver rifas parecidas
                    </Link>
                  </div>
                ) : (
                  <>
                    {minimo > 1 && modo === 'mano' ? (
                      <LlevasDe numeros={elegidos} minimo={minimo} alQuitar={(x) => setElegidos((e) => e.filter((y) => y !== x))} alPorQue={() => setPorQue(true)} />
                    ) : (
                      modo === 'mano' &&
                      !ultimos && <div className="cw-num__tuyos">
                      {n === 0 ? (
                        <>
                          <h2>Elige tus números</h2>
                          <p>Toca los que quieras o pídelos al azar. Aquí los vas viendo.</p>
                        </>
                      ) : (
                        <>
                          <div>
                            <h2>Tus números</h2>
                            {n > 1 && (
                              <button type="button" className="cl-enlace" onClick={() => setElegidos([])}>
                                Quitar todos
                              </button>
                            )}
                          </div>
                          {fichas}
                        </>
                      )}
                    </div>
                    )}
                    <p className="cw-num__total">
                      <span>{rotuloTotal}</span>
                      <b>{pesos(total, rifa?.moneda)}</b>
                    </p>
                    <CompraCerca total={total} {...(rifa?.moneda ? { moneda: rifa.moneda } : {})} />
                    <SinComprar />
                    {botonReservar('cl-btn--bloque cl-btn--grande')}
                    {minimo > 1 && modo === 'mano' && n < minimo && !pausa && (
                      <button type="button" className="cl-btn cl-btn--bloque cl-btn--grande" onClick={() => void completar(elegidos)}>
                        <Icono nombre="azar" tamano={20} />
                        {n === 0 ? `Dame ${minimo} al azar` : 'Completar al azar'}
                      </button>
                    )}
                    {pausa ? (
                      <p className="cw-num__reloj">Las ventas están en pausa: no se puede reservar por ahora.</p>
                    ) : sinConexion ? (
                      <p className="cw-num__reloj" id="c4-sin-conexion">
                        Necesitas conexión para reservar.
                      </p>
                    ) : (
                      <p className="cw-num__reloj">
                        <Icono nombre="reloj" tamano={20} />
                        {guardamos}
                      </p>
                    )}
                  </>
                )}
              </div>
              )}
              {rifa && <SelloYFrase rifa={rifa} />}
            </aside>
          </div>
        </div>
      </div>

      {conBarra && (
        <BarraAccion
          etiqueta="Tu compra"
          valor={n < minimo ? `Llevas ${n} de ${minimo}` : pesos(total, rifa?.moneda)}
          apoyo={minimoRifa > 1 && n >= minimo ? `${n} ${n === 1 ? 'boleto' : 'boletos'} de ${pesos(rifa?.precioBoleto ?? 0, rifa?.moneda)}` : rotuloTotal}
          accion={
            n < minimo && modo === 'mano' ? (
              <button type="button" className="cl-btn" onClick={() => void completar(elegidos)}>
                <Icono nombre="azar" tamano={20} />
                Completar
              </button>
            ) : (
              botonReservar('')
            )
          }
        >
          {!sinCuadricula && fichas}
          <CompraCerca total={total} {...(rifa?.moneda ? { moneda: rifa.moneda } : {})} />
          <SinComprar />
        </BarraAccion>
      )}
      <span className="cl-oculto" aria-live="polite">
        {n > 0 ? `Tus números: ${lista(elegidos)}. ${rotuloTotal}, ${pesos(total, rifa?.moneda)}.` : 'No has elegido números.'}
      </span>

      <Dialogo
        abierto={como}
        alCerrar={() => setComo(false)}
        titulo="Elegir es fácil"
        className="cw-num__como"
        pie={
          <button type="button" className="cl-btn cl-btn--grande cl-btn--bloque" onClick={() => setComo(false)}>
            Entendido
          </button>
        }
      >
        <ul>
          {(
            [
              ['buscar', 'Busca o toca', `Los que quieras, si están libres. Hasta ${MAXIMO_NUMEROS} por compra`],
              ['azar', 'Al azar', 'Clover propone y tú decides'],
              ['reloj', parametros ? `Tienes ${parametros.textos.reserva}` : 'Tienes un rato', 'Guardamos tus números mientras pagas. Si no pagas a tiempo, vuelven a quedar libres'],
              ['perfil', 'Quedan a tu nombre', 'Nadie más puede usarlos'],
            ] as [NombreIcono, string, string][]
          ).map(([icono, t, apoyo]) => (
            <li key={t}>
              <span className="cl-icono-caja">
                <Icono nombre={icono} />
              </span>
              <span>
                <b>{t}</b>
                <small>{apoyo}</small>
              </span>
            </li>
          ))}
        </ul>
        <Leyenda extra={extraLeyenda} />
      </Dialogo>

      {rifa && <DialogoMinimo rifa={rifa} abierto={porQue} alCerrar={() => setPorQue(false)} />}
      {dialogoFreno}

      <Dialogo
        abierto={tomados !== null}
        alCerrar={() => setTomados(null)}
        titulo={
          tomados && tomados.libres.length === 0
            ? 'Tus números ya no están disponibles'
            : tomados && tomados.ocupados.length > 1
              ? `El ${lista(tomados.ocupados)} se nos fueron`
              : `El ${tomados?.ocupados[0] ?? ''} se nos fue`
        }
        pie={
          tomados && faltanTrasConflicto > 0 && tomados.libres.length > 0 ? (
            <>
              <button type="button" className="cl-btn cl-btn--secundario" onClick={() => setTomados(null)}>
                Elegir {faltanTrasConflicto === 1 ? 'otro' : 'otros'}
              </button>
              <button
                type="button"
                className="cl-btn cl-btn--compra"
                onClick={() => {
                  setTomados(null);
                  void completar(tomados.libres);
                }}
              >
                {tomados.ocupados.length === 1 ? 'Cambiarlo' : 'Cambiarlos'} al azar
              </button>
            </>
          ) : tomados && tomados.libres.length > 0 ? (
            <>
              <button type="button" className="cl-btn cl-btn--secundario" onClick={() => setTomados(null)}>
                Elegir otro
              </button>
              <button type="button" className="cl-btn cl-btn--compra" onClick={() => tomados && void reservar(tomados.libres)}>
                Reservar solo el {lista(tomados.libres)}
              </button>
            </>
          ) : (
            <button type="button" className="cl-btn" onClick={() => setTomados(null)}>
              Elegir otros
            </button>
          )
        }
      >
        {tomados && faltanTrasConflicto > 0 && tomados.libres.length > 0 ? (
          <p>
            Otra persona {tomados.ocupados.length > 1 ? 'los' : 'lo'} reservó mientras elegías. Guardamos {tomados.libres.length === 1 ? 'el otro' : `los otros ${tomados.libres.length}`} y te {faltanTrasConflicto === 1 ? 'falta' : 'faltan'} {faltanTrasConflicto} para completar {minimo}.
          </p>
        ) : tomados && tomados.libres.length > 0 ? (
          <p>
            Otra persona {tomados.ocupados.length > 1 ? 'los' : 'lo'} reservó mientras elegías. El {lista(tomados.libres)} {tomados.libres.length > 1 ? 'siguen siendo tuyos' : 'sigue siendo tuyo'}.
          </p>
        ) : (
          <p>Otra persona los reservó mientras elegías. Elige otros.</p>
        )}
      </Dialogo>
    </Marco>
  );
}
