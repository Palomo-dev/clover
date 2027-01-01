'use client';

/**
 * C6 · Resumen y pago (tableros Pago, PagoListo, PagoNequi, PagoPse, PagoTarjeta y PagoConfirmando).
 * Revisión: `?pasarela=1` abre la pasarela; `?medio=tarjeta` elige ese medio; `?demo=confirmando` muestra la espera.
 * Antes de pagar: si el registro de la norma (§3.3.2.1) no está completo o toca confirmarlo (cada 12 meses),
 * manda a «Completa tu registro». Con permiso de ubicación, la manda con el pago (RQ-109).
 * Si se paga en la página de la pasarela, ella devuelve aquí con `?referencia=` y se espera el resultado.
 * Las rifas de un lugar confirman dónde está la persona antes de abrir la pasarela (`?estado=confirma|fuera|exterior|borde|no`).
 */
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ErrorDatos,
  MEDIOS_PAGO,
  fechaHora,
  mediosPagoNorma,
  nombreLoteria,
  pesos,
  temporizador,
  type LugarVenta,
  type MedioPago,
  type MedioPagoNorma,
  type Municipio,
  type ParametrosCompra,
  type ResultadoPago,
  frenoDe,
  type CamposCobro,
  type FormularioCobro,
  type FrenoDeCompra,
} from '@clover/datos-compradores';
import { useControl } from '@/datos/control';
import { PagoTope } from '@/locales/control/en-compra';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Icono } from '@clover/ui-web';
import { AvisoFlotante } from '@/locales/kit';
import { useConsulta, useDemo } from '@/datos/consulta';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { TEXTO_RESPONSABLE } from '@/locales';
import { Aviso, SelloYFrase, useMedia } from '@/locales/f1/comun';
import { usePasoCodigo } from '@/locales/f1/cobro';
import { CabezaResumen, MarcoCompraF1, NumerosCompra, ResumenCargando, TarjetaReloj, useSegundos } from '@/locales/f1/compra';
import { CLAVES, memoria, useGuardado } from '@/locales/f1/memoria';
import { PagoCelular, PagoCelularEspera, PagoCelularProcesando } from '@/locales/f1/pago-celular';
import { Pasarela, type ResultadoPasarela } from '@/locales/f1/pasarela';
import { useCompra } from '@/locales/f1/usarCompra';
import { pedirUbicacion, permisoUbicacion, ubicacionParaCompra, type PermisoUbicacion } from '@/locales/registro/ubicacion';
import { useParametros } from '@/datos/parametros';
import { AvisoVentasEnPausa, pausaDeError, pausaDeVentas } from '@/locales/ventas-pausa';
import { FilasDePremios, esCombo } from '@/locales/compra2026/combo';
import { ResumenDeCombo } from '@/locales/compra2026/numeros';
import { UbicacionCelular } from '@/locales/compra2026/ubicacion-celular';
import {
  NoSeVendeAqui,
  PedirUbicacion,
  TarjetaUbicacion,
  lugaresDeError,
  pideUbicacion,
  veredicto,
  type LugaresDeError,
  type PasoUbicacion,
  esVecino,
} from '@/locales/compra2026/ubicacion-pago';

const MEDIO: Record<MedioPago, { apoyo: string; icono: NombreIcono }> = {
  pse: { apoyo: 'Débito desde tu cuenta', icono: 'banco' },
  tarjeta: { apoyo: 'Débito o crédito', icono: 'tarjeta' },
  nequi: { apoyo: 'Apruebas en la app de Nequi', icono: 'celular' },
  daviplata: { apoyo: 'Te llega un código por mensaje de texto', icono: 'celular' },
};

/** La hoja espera a la pasarela: si la tarjeta está mal escrita, se corrige ahí mismo. En Nequi el aviso ya llegó. */
const ESPERA_COBRO_MS = 6000;
const ESPERA_NEQUI_MS = 1500;
/** En Daviplata la hoja sigue abierta: después se escribe el código ahí mismo. */
const ESPERA_CODIGO_MS = 20_000;

const ORDEN_MEDIOS: MedioPago[] = ['nequi', 'daviplata', 'pse', 'tarjeta'];

/**
 * Medios habilitados por los parámetros (A-12), en el orden del diseño (el mismo de la app de celular), con su código de la norma (BC, CR, IN) cuando la fuente
 * lo da: no se le muestra a la persona; va en `data-codigo-coljuegos` y en la memoria del pago. Mientras cargan los
 * parámetros (o si fallan), los cuatro de siempre.
 */
function mediosDe(p: ParametrosCompra | null): MedioPagoNorma[] {
  const lista = p?.mediosPago.filter((m) => m.codigo in MEDIOS_PAGO);
  const habilitados = lista && lista.length > 0 ? lista : mediosPagoNorma(undefined, false);
  return [...habilitados].sort((a, b) => ORDEN_MEDIOS.indexOf(a.codigo) - ORDEN_MEDIOS.indexOf(b.codigo));
}

function FilasMedio({ medios, medio, alElegir, nombre }: { medios: MedioPagoNorma[]; medio: MedioPago | null; alElegir: (m: MedioPago) => void; nombre: string }) {
  return (
    <div className="cw-formas cw-tarjeta" role="radiogroup" aria-label="Medio de pago">
      {medios.map((m) => (
        <label key={m.codigo} data-codigo-coljuegos={m.codigoColjuegos}>
          <span className="cl-icono-caja">
            <Icono nombre={MEDIO[m.codigo].icono} />
          </span>
          <span>
            <b>{m.codigo === 'tarjeta' ? 'Tarjeta' : MEDIOS_PAGO[m.codigo]}</b>
            <small>{MEDIO[m.codigo].apoyo}</small>
          </span>
          <input type="radio" name={nombre} checked={medio === m.codigo} onChange={() => alElegir(m.codigo)} />
        </label>
      ))}
    </div>
  );
}

/** Para revisar los estados de la ubicación sin moverse de sitio. */
function pasoDeMuestra(estado: string | null, lugar: LugarVenta | undefined): PasoUbicacion | null {
  if (estado === 'confirma' || estado === 'no') return { tipo: estado };
  if (estado === 'borde') return { tipo: 'borde', municipio: 'Itagüí' };
  const base = lugar ? { lugar } : {};
  if (estado === 'exterior') return { tipo: 'fuera', lugares: { ...base, tuLugar: { origen: 'dispositivo' } } };
  if (estado === 'fuera')
    return { tipo: 'fuera', lugares: { ...base, tuLugar: { municipio: '05266', municipioNombre: 'Envigado', departamento: '05', departamentoNombre: 'Antioquia', origen: 'dispositivo' } } };
  return null;
}

export default function PaginaPago() {
  const router = useRouter();
  const params = useSearchParams();
  const repo = useRepositorio();
  const demo = useDemo();
  const movil = useMedia('(max-width: 767px)');
  const { comprador, cargando: cargandoSesion } = useSesion();
  const compra = useCompra();
  const parametros = useParametros();
  const medios = mediosDe(parametros);
  // Ventas en pausa (A-14): la de la rifa o la global; o la que respondió la API al pagar.
  const [pausaAlPagar, setPausaAlPagar] = useState<ReturnType<typeof pausaDeError>>(null);
  const pausa = (compra.estado === 'listo' ? pausaDeVentas(compra.rifa, null, parametros) : null) ?? pausaAlPagar;
  // Su límite o su pausa no dejan pagar: no se cobra y los números quedan libres.
  const { recargar: recargarControl } = useControl();
  const [freno, setFreno] = useState<FrenoDeCompra | null>(null);
  const [medioUsuario, setMedio] = useState<MedioPago | null>(null);
  const [hoja, setHoja] = useState(false);
  const [pasarela, setPasarela] = useState(params.get('pasarela') === '1');
  // Vuelve de la página de la pasarela: falta saber cómo quedó el pago.
  const referencia = params.get('referencia');
  const [procesando, setProcesando] = useState(demo === 'confirmando' || Boolean(referencia));
  const externo = useConsulta((r) => r.pagoExterno(), []);
  const [errorPasarela, setErrorPasarela] = useState(false);
  // Si la pasarela deja pagar aquí mismo: su formulario, y cómo va el cobro.
  const [formulario, setFormulario] = useState<FormularioCobro | null>(null);
  const [abriendo, setAbriendo] = useState(false);
  const [pagando, setPagando] = useState(false);
  const [errorCobro, setErrorCobro] = useState<string | null>(null);
  const avisoGuardado = useGuardado<string>('session', CLAVES.aviso);
  const [avisoCerrado, setAvisoCerrado] = useState(false);
  const aviso = avisoCerrado ? null : avisoGuardado;
  const medioGuardado = useGuardado<MedioPago>('local', CLAVES.medio);
  const historial = useConsulta(async (r) => (comprador ? (await r.boletos()).length : 0), [comprador]);
  // Registro del jugador: se consulta con sesión; si falta o toca confirmarlo, va al paso de registro.
  const registro = useConsulta(async (r) => (comprador ? r.estadoRegistro() : null), [comprador?.id], {
    activa: !cargandoSesion && Boolean(comprador),
  });
  const [permiso, setPermiso] = useState<PermisoUbicacion | null>(null);
  useEffect(() => {
    let vigente = true;
    void permisoUbicacion().then((p) => vigente && setPermiso(p));
    return () => {
      vigente = false;
    };
  }, []);

  const lugarRifa = compra.estado === 'listo' ? compra.rifa.lugar : undefined;
  const local = Boolean(lugarRifa && lugarRifa.tipo !== 'pais');
  // Dónde está la persona según el dispositivo: solo si ya dio el permiso.
  const [municipio, setMunicipio] = useState<Municipio | null>(null);
  const [pasoUbicacion, setPasoUbicacion] = useState<PasoUbicacion | null>(null);
  const [pidiendo, setPidiendo] = useState(false);
  useEffect(() => {
    if (permiso !== 'concedido') return;
    let vigente = true;
    ubicacionParaCompra()
      .then(({ ubicacion }) => (ubicacion ? repo.municipioPorUbicacion(ubicacion) : null))
      .then((m) => vigente && setMunicipio(m))
      // Sin este dato la tarjeta dice que la ubicación está lista; al pagar decide el servidor.
      .catch(() => undefined);
    return () => {
      vigente = false;
    };
  }, [permiso, repo]);

  const reserva = compra.estado === 'listo' ? compra.reserva : null;
  const irAVencida = useCallback(() => {
    // Si ya se soltaron los números por el lugar, no hay reserva que vencer.
    if (!procesando && !pagando && !freno && pasoUbicacion?.tipo !== 'fuera') router.replace(`/compra/${compra.idReserva}/fallido?motivo=vencida`);
  }, [router, compra.idReserva, procesando, pagando, pasoUbicacion, freno]);
  const seg = useSegundos(reserva?.vence, irAVencida);

  const combo = compra.estado === 'listo' && esCombo(compra.rifa);
  // Medio: el elegido aquí, el de la URL, el último usado o, si ya compró antes, PSE.
  const medioPedido = params.get('medio') as MedioPago | null;
  const habilitado = (m: MedioPago | null) => (m && medios.some((x) => x.codigo === m) ? m : null);
  const medio: MedioPago | null =
    habilitado(medioUsuario) ??
    habilitado(medioPedido && medioPedido in MEDIOS_PAGO ? medioPedido : null) ??
    habilitado(medioGuardado) ??
    (historial.estado === 'listo' && historial.datos > 0 ? habilitado('pse') : null);
  const codigoColjuegos = medios.find((m) => m.codigo === medio)?.codigoColjuegos;

  const reservandoNueva = useRef(false);
  // Sin sesión, al ingreso. Con `nueva`, se reserva al entrar y la dirección pasa a ser la de la reserva.
  useEffect(() => {
    if (cargandoSesion || compra.estado !== 'listo' || referencia) return;
    if (!comprador) {
      const q = compra.reserva ? '' : `?rifa=${compra.rifa.id}&numeros=${compra.numeros.join(',')}`;
      router.replace(`/compra/${compra.idReserva}/ingreso${q}`);
      return;
    }
    if (!compra.reserva && !reservandoNueva.current) {
      reservandoNueva.current = true;
      ubicacionParaCompra()
        .then(({ ubicacion }) => repo.reservar(compra.rifa.id, compra.numeros, ubicacion ? { ubicacion } : undefined))
        .then((r) => {
          memoria.guardarCompra(r.id, { rifaId: compra.rifa.id, numeros: r.numeros, origen: compra.origen });
          const resto = new URLSearchParams(params.toString());
          resto.delete('rifa');
          resto.delete('numeros');
          const q = resto.toString();
          router.replace(`/compra/${r.id}/pago${q ? `?${q}` : ''}`);
        })
        .catch((e: unknown) => {
          const porControl = frenoDe(e);
          if (porControl) {
            void recargarControl();
            return setFreno(porControl);
          }
          const lugares = lugaresDeError(e);
          if (lugares) return setPasoUbicacion({ tipo: 'fuera', lugares });
          if (pideUbicacion(e)) return setPasoUbicacion({ tipo: 'confirma' });
          router.replace(`/rifas/${compra.rifa.id}/numeros?numeros=${compra.numeros.join(',')}`);
        });
    }
  }, [cargandoSesion, comprador, compra, repo, router, params, recargarControl, referencia]);

  useEffect(() => {
    if (!freno && !referencia && compra.estado === 'error' && compra.codigo === 'reserva_vencida') router.replace(`/compra/${compra.idReserva}/fallido?motivo=vencida`);
  }, [compra, router, freno, referencia]);

  useEffect(() => {
    if (registro.estado !== 'listo' || !registro.datos || compra.estado !== 'listo' || !compra.reserva) return;
    if (!registro.datos.completo || registro.datos.requiereConfirmacion) router.replace(`/compra/${compra.reserva.id}/registro`);
  }, [registro, compra, router]);

  const cerrarAviso = useCallback(() => {
    setAvisoCerrado(true);
    memoria.borrarAviso();
  }, [setAvisoCerrado]);

  const elegir = (m: MedioPago) => {
    setMedio(m);
    memoria.guardarMedio(m);
    setHoja(false);
  };

  /** La rifa no se vende donde está la persona: se sueltan los números y no se cobra. */
  const soltarPorLugar = async (lugares: LugaresDeError) => {
    setPasoUbicacion({ tipo: 'fuera', lugares });
    if (reserva) await repo.liberarReserva(reserva.id).catch(() => undefined);
  };

  const terminar = useCallback(
    (id: string, pago: ResultadoPago, conMedio: MedioPago) => {
      const fecha = new Date().toISOString();
      if (pago.estado === 'aprobado') {
        memoria.guardarPago(id, {
          boletos: pago.boletos.map((b) => b.id),
          medio: conMedio,
          ...(codigoColjuegos ? { codigoColjuegos } : {}),
          fecha,
          referencia: pago.referencia,
        });
        router.replace(`/compra/${id}/boleto`);
      } else if (pago.estado === 'rechazado') {
        // Rechazado: no hay cobro y la reserva sigue hasta que venza, para intentarlo de nuevo.
        memoria.guardarPago(id, { boletos: [], medio: conMedio, fecha, referencia: pago.referencia });
        router.replace(`/compra/${id}/fallido?motivo=pago`);
      } else router.replace(`/compra/${id}/fallido?motivo=vencida`);
    },
    [router, codigoColjuegos],
  );

  const conSesion = Boolean(comprador);
  const medioDeVuelta = medio ?? 'pse';
  useEffect(() => {
    if (!referencia || !conSesion) return;
    let vigente = true;
    repo
      .resultadoPago(compra.idReserva, referencia)
      .then((pago) => {
        if (!vigente) return;
        // Falta el código de Daviplata: puede pagar de nuevo, con este medio o con otro.
        if (pago.estado === 'codigo') setProcesando(false);
        else terminar(compra.idReserva, pago, medioDeVuelta);
      })
      .catch(() => {
        if (!vigente) return;
        setProcesando(false);
        setErrorPasarela(true);
      });
    return () => {
      vigente = false;
    };
  }, [referencia, conSesion, repo, compra.idReserva, terminar, medioDeVuelta]);

  // Con «atrás» desde la página de la pasarela, el navegador muestra esta como quedó, esperando: se carga de nuevo.
  useEffect(() => {
    const alMostrar = (e: PageTransitionEvent) => {
      if (e.persisted) window.location.reload();
    };
    window.addEventListener('pageshow', alMostrar);
    return () => window.removeEventListener('pageshow', alMostrar);
  }, []);

  const codigo = usePasoCodigo(compra.idReserva, {
    esperaMs: ESPERA_COBRO_MS,
    alEsperar: () => {
      setPasarela(false);
      setProcesando(true);
    },
    alVolver: () => {
      setProcesando(false);
      setPasarela(true);
    },
    alTerminar: (pago) => {
      void recargarControl();
      terminar(compra.idReserva, pago, 'daviplata');
    },
  });
  const cerrarPasarela = () => {
    setPasarela(false);
    codigo.cerrar();
  };

  const resultado = async (r: ResultadoPasarela, campos?: CamposCobro) => {
    if (!reserva || !medio) return;
    const aqui = campos && formulario ? { formulario, campos } : null;
    const esperar = () => {
      setPasarela(false);
      setProcesando(true);
    };
    let espera: ReturnType<typeof setTimeout> | undefined;
    if (aqui) {
      setErrorCobro(null);
      setPagando(true);
      espera = setTimeout(esperar, medio === 'nequi' ? ESPERA_NEQUI_MS : medio === 'daviplata' ? ESPERA_CODIGO_MS : ESPERA_COBRO_MS);
    } else esperar();
    try {
      // Con el dato de prueba que rechaza, la pasarela simulada rechaza este pago. Con permiso, va la ubicación.
      const { ubicacion } = await ubicacionParaCompra();
      const opciones = { ...(r === 'rechazar' ? { simularRechazo: true } : {}), ...(ubicacion ? { ubicacion } : {}), ...(aqui ? { cobro: aqui } : {}) };
      const pago = await repo.pagar(reserva.id, medio, Object.keys(opciones).length ? opciones : undefined);
      if (pago.estado === 'codigo') {
        setProcesando(false);
        codigo.abrir();
        return setPasarela(true);
      }
      void recargarControl();
      terminar(reserva.id, pago, medio);
    } catch (e) {
      clearTimeout(espera);
      setProcesando(false);
      if (aqui && e instanceof ErrorDatos && e.codigo === 'datos_invalidos') {
        setErrorCobro(e.message);
        return setPasarela(true);
      }
      setPasarela(false);
      if (e instanceof ErrorDatos && (e.codigo === 'registro_incompleto' || e.codigo === 'registro_por_actualizar')) {
        return router.replace(`/compra/${reserva.id}/registro`);
      }
      const porControl = frenoDe(e);
      if (porControl) {
        setFreno(porControl);
        void repo
          .liberarReserva(reserva.id)
          .catch(() => undefined)
          .then(recargarControl);
        return;
      }
      const enPausa = pausaDeError(e);
      if (enPausa) return setPausaAlPagar(enPausa);
      const lugares = lugaresDeError(e);
      if (lugares) return void soltarPorLugar(lugares);
      if (pideUbicacion(e)) return setPasoUbicacion({ tipo: permiso === 'negado' || permiso === 'sin-soporte' ? 'no' : 'confirma' });
      setErrorPasarela(true);
    } finally {
      clearTimeout(espera);
      setPagando(false);
    }
  };

  const usarUbicacion = async () => {
    const { ubicacion, negado } = await pedirUbicacion();
    setPermiso(ubicacion ? 'concedido' : negado ? 'negado' : 'preguntar');
    return ubicacion;
  };

  /**
   * En una rifa de un lugar, mira dónde está la persona antes de abrir la pasarela. Devuelve si se puede seguir.
   * La respuesta que vale es la del servidor al pagar: esto evita cobrar y devolver.
   */
  const confirmarLugar = async (): Promise<boolean> => {
    setPidiendo(true);
    try {
      const ubicacion = await usarUbicacion();
      if (!ubicacion) {
        setPasoUbicacion({ tipo: 'no' });
        return false;
      }
      const m = await repo.municipioPorUbicacion(ubicacion);
      setMunicipio(m);
      const v = veredicto(lugarRifa, m, ubicacion.precision);
      if (v === 'borde') {
        setPasoUbicacion({ tipo: 'borde', ...(m && esVecino(lugarRifa, m.codigoDane) ? { municipio: m.nombre } : {}) });
        return false;
      }
      if (v !== 'aqui') {
        await soltarPorLugar({
          ...(lugarRifa ? { lugar: lugarRifa } : {}),
          tuLugar: { ...(m ? { municipio: m.codigoDane, municipioNombre: m.nombre, departamentoNombre: m.departamento } : {}), origen: 'dispositivo' },
        });
        return false;
      }
      setPasoUbicacion(null);
      return true;
    } catch {
      // No se pudo consultar el municipio: se sigue, y el servidor revisa el lugar al pagar.
      setPasoUbicacion(null);
      return true;
    } finally {
      setPidiendo(false);
    }
  };

  const moneda = compra.estado === 'listo' ? compra.rifa.moneda : undefined;
  const total = compra.estado === 'listo' ? compra.rifa.precioBoleto * compra.numeros.length : 0;
  const bloqueado = !medio || !reserva || Boolean(pausa);
  const pasarAPagar = async () => {
    if (externo.estado !== 'listo' || !externo.datos || !reserva || !medio) return setPasarela(true);
    setAbriendo(true);
    const f = await repo.formularioPago(reserva.id, medio).catch(() => null);
    setAbriendo(false);
    setFormulario(f);
    setErrorCobro(null);
    if (f) setPasarela(true);
    else void resultado('aprobar');
  };
  const cobroAqui = formulario ? { formulario, pagando, error: errorCobro, paso: codigo.paso, alCobrar: (campos: CamposCobro) => void resultado('aprobar', campos) } : null;
  const abrirPago = async () => {
    if (!reserva || pausa || abriendo) return;
    if (!medio) {
      // En celular los medios van en una hoja; desde 768 px ya están a la vista.
      const primero = document.querySelector<HTMLElement>('.cw-com__form .cw-formas input');
      if (primero?.offsetParent) return primero.focus();
      return setHoja(true);
    }
    setErrorPasarela(false);
    if (local) {
      if (permiso !== 'concedido') return setPasoUbicacion({ tipo: permiso === 'negado' ? 'no' : 'confirma' });
      if (!(await confirmarLugar())) return;
    }
    await pasarAPagar();
  };
  const botonPagar = (clase: string) => (
    <button
      className={`cl-btn ${clase}${bloqueado ? '' : ' cl-btn--compra'}`}
      type="button"
      aria-disabled={bloqueado}
      aria-describedby={pausa ? 'c6-pausa' : undefined}
      aria-busy={pidiendo || abriendo}
      onClick={() => void abrirPago()}
    >
      {pidiendo ? 'Mirando dónde estás…' : medio ? `Pagar ${pesos(total, moneda)}` : 'Elige cómo pagar'}
    </button>
  );

  if (freno && compra.estado === 'listo') return <PagoTope freno={freno} total={total} rifaId={compra.rifa.id} />;

  // En Nequi la acción está en la otra app: la misma pantalla en Trébol de la app y del computador.
  if (procesando && movil && !(formulario && medio === 'nequi'))
    return (
      <PagoCelularProcesando
        desdeApp={Boolean(referencia) && !cargandoSesion && !comprador}
        {...(referencia && comprador
          ? {
              alReintentar: () => {
                setProcesando(false);
                router.replace(`/compra/${compra.idReserva}/pago`);
              },
            }
          : {})}
      />
    );
  if (procesando) {
    const enApp = medio === 'nequi' || (medio === 'daviplata' && !formulario) ? MEDIOS_PAGO[medio] : null;
    return (
      <div className="cw-confirma">
        <header>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/marca/clover_horizontal_mono_negro.svg" alt="Clover" />
        </header>
        <main id="contenido">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/marca/clover_simbolo_mono_negro.svg" alt="" />
          <div role="status">
            <h1>{enApp ? `Aprueba el pago en ${enApp}` : 'Estamos confirmando tu pago'}</h1>
            <p>
              {enApp ? `Abre la app y acepta ${total ? pesos(total, moneda) : 'el pago'}. Apenas confirme, te mostramos tu boleto.` : 'Puede tardar unos minutos. Apenas confirme, te mostramos tu boleto.'}
            </p>
            {/* Pagó desde la app del celular y la página de la pasarela abrió este navegador, que no tiene su cuenta. */}
            {referencia && !cargandoSesion && !comprador && <p>Si compraste desde la app, ya puedes volver a ella: ahí sale tu boleto.</p>}
            <p>
              No cierres esta ventana. Tus números siguen guardados
              {typeof seg === 'number' && seg > 0 && <span aria-hidden="true" data-duracion>: {temporizador(seg)}</span>}
            </p>
          </div>
        </main>
      </div>
    );
  }

  const paso = pasoUbicacion ?? (compra.estado === 'listo' ? pasoDeMuestra(params.get('estado'), lugarRifa) : null);
  if (paso && compra.estado === 'listo') {
    const cerrar = () => {
      setPasoUbicacion(null);
      if (params.get('estado')) router.replace(`/compra/${compra.idReserva}/pago`);
    };
    const usarYSeguir = () =>
      void confirmarLugar().then((sigue) => {
        if (!sigue) return;
        if (!reserva) {
          // Faltaba la ubicación para reservar: ahora sí.
          reservandoNueva.current = false;
          compra.recargar();
        } else if (medio) void pasarAPagar();
      });
    if (movil) return <UbicacionCelular paso={paso} lugar={lugarRifa} rifaId={compra.rifa.id} seg={reserva ? seg : null} mirando={pidiendo} alUsar={usarYSeguir} alCerrar={cerrar} />;
    return (
      <MarcoCompraF1
        paso={3}
        reserva={paso.tipo === 'fuera' ? undefined : (reserva ?? undefined)}
        seg={paso.tipo === 'fuera' ? null : seg}
        celular={{ titulo: '', atras: paso.tipo === 'fuera' ? `/rifas/${compra.rifa.id}` : cerrar }}
      >
        <div className="cw-pagina">
          {paso.tipo === 'fuera' ? (
            <NoSeVendeAqui lugares={paso.lugares} rifaId={compra.rifa.id} />
          ) : (
            <PedirUbicacion
              paso={paso}
              lugar={lugarRifa}
              seg={seg}
              pidiendo={pidiendo}
              alDejar={cerrar}
              alUsar={usarYSeguir}
            />
          )}
        </div>
      </MarcoCompraF1>
    );
  }

  if (movil) {
    const faltaRegistro = registro.estado === 'listo' && registro.datos && (!registro.datos.completo || registro.datos.requiereConfirmacion);
    if (compra.estado !== 'listo' || !reserva || typeof seg !== 'number' || faltaRegistro)
      return (
        <PagoCelularEspera
          atras={compra.estado === 'listo' ? `/rifas/${compra.rifa.id}/numeros` : () => router.back()}
          {...(compra.estado === 'error' && compra.codigo !== 'reserva_vencida' ? { alReintentar: compra.recargar } : {})}
        />
      );
    return (
      <PagoCelular
        compra={compra}
        reserva={reserva}
        seg={seg}
        comprador={comprador}
        medios={medios}
        medio={medio}
        apoyo={MEDIO}
        eligiendo={hoja}
        alAbrirMedios={() => setHoja(true)}
        alCerrarMedios={() => setHoja(false)}
        alElegir={elegir}
        {...(lugarRifa ? { lugar: lugarRifa } : {})}
        permiso={permiso ?? 'preguntar'}
        municipio={municipio}
        mirando={pidiendo || abriendo}
        alMirar={() => void confirmarLugar()}
        errorPasarela={errorPasarela}
        {...(pausa ? { pausa: <AvisoVentasEnPausa pausa={pausa} id="c6-pausa" sinCobro /> } : {})}
        alPagar={() => void abrirPago()}
        pasarela={pasarela}
        alCerrarPasarela={cerrarPasarela}
        alResultado={(r) => void resultado(r)}
        {...(cobroAqui ? { cobro: cobroAqui } : {})}
      >
        {aviso && <AvisoFlotante texto={aviso} icono="check-circulo" alCerrar={cerrarAviso} />}
      </PagoCelular>
    );
  }

  const n = compra.estado === 'listo' ? compra.numeros.length : 0;
  const rotulo = `Total por ${n} ${n === 1 ? 'boleto' : 'boletos'}`;
  return (
    <MarcoCompraF1
      paso={3}
      reserva={reserva ?? undefined}
      seg={seg}
      celular={{
        titulo: combo ? 'Revisa y paga' : 'Resumen y pago',
        atras: compra.estado === 'listo' ? `/rifas/${compra.rifa.id}/numeros` : undefined,
      }}
    >
      <div className="cw-pagina">
        <div className="cw-contenedor cw-com cw-pago">
          <section className="cw-com__form">
            <h1>{combo ? 'Revisa y paga' : 'Resumen y pago'}</h1>
            {compra.estado === 'listo' && combo && (
              <>
                <p className="cw-juegas-por">Juegas por</p>
                <FilasDePremios premios={compra.rifa.premios ?? []} />
              </>
            )}
            {comprador?.nombre.trim() && (
              <div className="cw-tarjeta cw-pago__dato">
                <span className="cl-icono-caja">
                  <Icono nombre="perfil" />
                </span>
                <span>
                  <b>
                    A nombre de {comprador.nombre} {comprador.apellido}
                  </b>
                  <small>C.C. terminada en {comprador.documentoTerminaEn}</small>
                </span>
              </div>
            )}
            {/* Ubicación al comprar (RQ-109). Negada: se avisa y se puede seguir (todavía sin exigirla). */}
            {permiso && permiso !== 'sin-soporte' && <TarjetaUbicacion permiso={permiso} lugar={lugarRifa} municipio={municipio} alUsar={() => void usarUbicacion()} />}
            <h2 className="cw-pago__titulo">¿Cómo pagas?</h2>
            <FilasMedio medios={medios} medio={medio} alElegir={elegir} nombre="medio" />
            <p className="cw-pago__nota">
              <Icono nombre="candado" tamano={20} />
              <span>El pago lo procesa la pasarela. Clover no ve los datos de tu tarjeta ni de tu cuenta.</span>
            </p>
          </section>

          <aside className="cw-com__lado" aria-label="Resumen de compra">
            {compra.estado === 'listo' ? (
              <>
                <div className="cw-pago__arriba">
                  {typeof seg === 'number' && <TarjetaReloj seg={seg} />}
                  {combo ? (
                    <ResumenDeCombo rifa={compra.rifa} numeros={compra.numeros}>
                      {botonPagar('cl-btn--bloque cl-btn--grande cw-solo-escritorio')}
                    </ResumenDeCombo>
                  ) : (
                  <div className="cw-pago__total cl-bloque--negro">
                    <CabezaResumen rifa={compra.rifa} apoyo={`${fechaHora(compra.rifa.fechaSorteo)} · ${nombreLoteria(compra.rifa.loteria)}`} />
                    <p>{rotulo}</p>
                    <strong>{pesos(total, moneda)}</strong>
                    <div>
                      <NumerosCompra numeros={compra.numeros} sobreNegro />
                      <span>{pesos(compra.rifa.precioBoleto, compra.rifa.moneda)} cada uno</span>
                    </div>
                  </div>
                  )}
                </div>
                <div className="cw-pago__cierre">
                  <SelloYFrase rifa={compra.rifa} legal={false} />
                  {errorPasarela && <Aviso tipo="error">No pudimos abrir la pasarela de pagos. Inténtalo de nuevo.</Aviso>}
                  {pausa && <AvisoVentasEnPausa pausa={pausa} id="c6-pausa" sinCobro={Boolean(reserva)} />}
                  {!combo && botonPagar('cl-btn--bloque')}
                  <p className="cw-pago__acepta">
                    Al pagar aceptas el{' '}
                    <a className="cl-enlace" href={`/rifas/${compra.rifa.id}?ver=reglamento`} target="_blank" rel="noreferrer">
                      reglamento
                    </a>{' '}
                    de esta rifa.
                    <b>{TEXTO_RESPONSABLE}</b>
                  </p>
                </div>
              </>
            ) : compra.estado === 'error' ? (
              <Aviso tipo="error">No encontramos tu reserva. Vuelve a elegir tus números.</Aviso>
            ) : (
              <ResumenCargando />
            )}
          </aside>
        </div>
      </div>

      {compra.estado === 'listo' && medio && (
        <Pasarela
          abierto={pasarela}
          medio={medio}
          total={total}
          {...(moneda ? { moneda } : {})}
          concepto={`${n === 1 ? 'Boleto' : 'Boletos'} ${compra.numeros.join(', ')} · ${compra.rifa.nombre}`}
          {...(cobroAqui ? { cobro: cobroAqui } : {})}
          alResultado={(r) => void resultado(r)}
          alCancelar={cerrarPasarela}
        />
      )}
      {aviso && <AvisoFlotante texto={aviso} icono="check-circulo" alCerrar={cerrarAviso} />}
    </MarcoCompraF1>
  );
}
