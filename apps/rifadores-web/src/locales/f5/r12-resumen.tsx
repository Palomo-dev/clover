'use client';

/**
 * R12 · Revisa y paga. A la izquierda, la rifa con «Editar» por bloque; a la derecha, lo que se paga ahora, el medio,
 * las casillas y el botón. «Pagar y enviar» abre la página de la pasarela (la app nunca ve datos del banco ni de la
 * tarjeta) y llama a `pagarYEnviar`. Al volver de ella (`?rifa=…&pago=…`) se dice cómo quedó ese pago. Si algo impide pagar (sin cupo, falta algo, la fecha ya no sirve, no llega al
 * mínimo), se dice arriba y el botón lleva a resolverlo.
 * Estados: `detalle`, `faltan`, `fecha`, `minimo`, `casillas`, `sin-cupo`, `abandono`, `medio`, `reglamento`,
 * `pasarela`, `pagando`, `pendiente`, `rechazado`, `sin-respuesta`, `aleatorio`, `poliza-propia`, `enviado`,
 * `error-envio`, `respaldo-info`, `respaldo-tope`, `minimo-puesto`. Los que tienen pago van con `?nivel=autorizada`; sin él, la
 * rifa es «Verificada por Clover» y se envía sin pagar.
 */
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  buscarTamano,
  capitalizar,
  ErrorRepositorio,
  formatearBoleto,
  formatearCantidad,
  formatearFecha,
  formatearFechaConDia,
  formatearHora,
  formatearPesos,
  formatearPorcentaje,
  loteria as datosLoteria,
  quienesCompran,
  textoLugar,
  type ReglasRifa,
  type Rifa,
} from '@clover/datos-rifadores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Boton, Casilla, Icono } from '@clover/ui-web';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { Dialogo, useCelular } from '@/locales/kit';
import { DialogoTerminos } from '@/locales/marcos';
import { useVariante } from '@/locales/variante';
import { AsistentePasos, useAvisoBreve } from './asistente-pasos';
import { reglaCierre, sinCortar, textoCierre } from './comun';
import { useAsistente } from './contexto';
import { filasPagoR12 } from './cuentas';
import { vigenciaMinima, type MedioPago } from './ejemplo';
import { Enlace, ErrorTexto, FotoBorrador, ListaOpciones, Nota, SIN_AUTORIZACION, useFija, VistaPrevia } from './piezas';
import { cuantosBoletos, porCompra } from './minima';
import { enumerar, nombreCorto, plazoDe, plazosDe } from './combo';
import { ListaPremios } from './combo-piezas';
import { DialogoComoFunciona, DialogosRespaldo, type PasoRespaldo } from './respaldo';
import { cupoAgotado, textoSinCupo } from './r7-premio';
import { ResumenCelular, type AvisoCelular } from './r12-celular';
import { comoSeGana, fechaSirve, loQueFalta, loQueFaltaEnCelular, MEDIOS } from './r12-datos';
import { Enviado, EnviadoEjemplo, Pagando, PagoSinTerminar, Pasarela, VueltaDelPago, type DatosEnvio, type EstadoPago } from './r12-pago';
import { FilaDesglose } from './simulador';

type Fase = 'resumen' | 'pasarela' | 'pagando' | EstadoPago;
type Capa = 'medio' | 'reglamento' | 'terminos' | null;

const FASES: readonly string[] = ['pasarela', 'pagando', 'pendiente', 'rechazado', 'sin-respuesta'];
const ENVIO_FALLIDO = 'No pudimos enviar tu rifa. Sigue guardada como borrador.';
const conPunto = (t: string) => (t.endsWith('.') ? t : `${t}.`);

export function R12Resumen() {
  const variante = useVariante();
  const q = useSearchParams();
  const [rifa, pago] = [q.get('rifa'), q.get('pago')];
  const [enviado, setEnviado] = useState<DatosEnvio | null>(null);
  if (enviado) return <Enviado datos={enviado} />;
  if (rifa && pago) return <VueltaDelPago key={pago} rifaId={rifa} referencia={pago} />;
  if (variante === 'enviado') return <EnviadoEjemplo />;
  return <Resumen alEnviar={setEnviado} variante={variante} />;
}

function Aviso({ icono, titulo, texto, mal }: { icono: NombreIcono; titulo: string; texto: string; mal?: boolean }) {
  return (
    <div className={`rw-c-tarjeta rw-c-aviso${mal ? '' : ' rw-c-aviso--neutro'}`} role="alert">
      <Icono nombre={icono} />
      <h2>{titulo}</h2>
      <p>{sinCortar(texto)}</p>
    </div>
  );
}

/** Fila del resumen: rótulo, dato, detalle y «Editar». */
function Dato({ rotulo, valor, ruta, children }: { rotulo: string; valor: string; ruta: string; children?: ReactNode }) {
  return (
    <li>
      <div>
        <small>{rotulo}</small>
        <b>{sinCortar(valor)}</b>
        {children}
      </div>
      <Enlace href={ruta} etiqueta={`Editar ${rotulo.toLowerCase()}`}>
        Editar
      </Enlace>
    </li>
  );
}

function TuRifa({ reglas, cumple }: { reglas: ReglasRifa; cumple: boolean }) {
  const sinPoliza = !!reglas.porcentajes.sinPagoPrevio;
  const { borrador: b, locales: l } = useAsistente();
  const t = b.boletos ? buscarTamano(b.boletos, reglas.tamanos) : undefined;
  const aleatorio = b.tipoSorteo === 'aleatorio';
  const lot = !aleatorio && b.loteria ? datosLoteria(b.loteria) : null;
  const f = b.fechaSorteo;
  const hora = aleatorio ? b.horaSorteo : lot?.hora;
  const listas = b.evidencias.filter((e) => e.estado !== 'Pendiente').length;
  // A-01: el cierre lo da el borrador guardado; si aún no hay, se dice la regla.
  const cierre = f ? textoCierre(b.cierreVentas) : null;
  const propia = b.poliza?.modo === 'propia';
  const vigente = propia && l.polizaPropia.vigencia ? l.polizaPropia.vigencia : f ? vigenciaMinima(f) : null;
  const hasta = vigente?.includes('-') ? formatearFecha(vigente) : vigente;
  const minimo = formatearPorcentaje(reglas.porcentajes.premioMinimo.valor);
  const gana = comoSeGana(b, t);
  const combo = b.combo;
  const conPapeles = combo?.premios.filter((p) => p.pruebas.every((x) => x.lista)).length ?? 0;
  const lentos = combo && new Set(combo.premios.map(plazoDe)).size > 1 ? combo.premios.filter((p) => p.tipo === 'vivienda') : [];
  return (
    <ul className="rw-c-tarjeta rw-c-tarjeta--lista rw-c-datos" aria-label="Tu rifa">
      <Dato rotulo="Números y precio" valor={b.boletos && b.precio ? `${formatearCantidad(b.boletos)} boletos a ${formatearPesos(b.precio)}` : 'Sin completar'} ruta="/crear/numeros">
        {b.boletos && b.precio ? <p>{sinCortar(`Total emitido ${formatearPesos(b.boletos * b.precio)}`)}</p> : null}
        {t ? <p>{`Del ${formatearBoleto(0, t.cifras).slice(4)} al ${formatearBoleto(t.boletos - 1, t.cifras).slice(4)}`}</p> : null}
        {combo && b.boletos && b.precio ? <p>{sinCortar(`${formatearPorcentaje(Math.round((combo.suma * 100) / (b.boletos * b.precio)))} va en premios`)}</p> : null}
        {b.precio ? cumple ? <p>{sinCortar(`Cumple el mínimo del ${minimo}`)}</p> : <ErrorTexto>{`${combo ? 'El combo' : 'El premio'} no cumple el mínimo del ${minimo}.`}</ErrorTexto> : null}
      </Dato>
      {(b.compraMinima?.cantidad ?? 1) > 1 && b.precio ? (
        <Dato rotulo="Compra mínima" valor={`Desde ${cuantosBoletos(b.compraMinima?.cantidad ?? 1)}`} ruta="/crear/numeros">
          <p>{sinCortar(porCompra(b.compraMinima?.cantidad ?? 1, b.precio))}</p>
        </Dato>
      ) : null}
      <Dato rotulo="Dónde se vende" valor={b.lugar ? textoLugar(b.lugar) : 'Sin elegir'} ruta="/crear/donde">
        {b.lugar ? <p>{quienesCompran(b.lugar)}</p> : null}
      </Dato>
      <Dato rotulo="Sorteo" valor={f ? `${capitalizar(formatearFechaConDia(f))}${hora ? ` · ${hora}` : ''}` : 'Sin fecha'} ruta="/crear/sorteo">
        <p>{aleatorio ? 'Número al azar en vivo' : (lot?.nombre ?? 'Sin lotería')}</p>
        {gana ? <p>{gana}</p> : null}
        {f ? <p>{cierre ? `Ventas hasta el ${cierre}` : reglaCierre(reglas).texto}</p> : null}
      </Dato>
      {combo ? (
        <>
          <Dato rotulo="Gastos e impuesto" valor={combo.gastos?.quienPaga ? (combo.gastos.quienPaga === 'rifador' ? 'Los pagas tú' : 'Los paga quien gane') : 'Sin elegir'} ruta="/crear/gastos" />
          <Dato rotulo="Entrega" valor={plazosDe(combo.premios)} ruta="/crear/premio?sigue=1">
            {lentos.length ? <p>{`${enumerar(lentos.map((p) => `El ${nombreCorto(p)}`))} tarda más por la escritura`}</p> : null}
          </Dato>
          <Dato rotulo="Evidencias" valor={`${conPapeles} de ${combo.premios.length} premios con papeles listos`} ruta="/crear/evidencias" />
        </>
      ) : (
        <Dato rotulo="Evidencias" valor={`${listas} de ${b.evidencias.length} pruebas listas`} ruta="/crear/evidencias" />
      )}
      {sinPoliza ? null : <Dato rotulo="Póliza" valor={!b.poliza ? 'Sin elegir' : propia ? 'Póliza propia' : 'Con la aseguradora aliada'} ruta="/crear/poliza">
        {propia && b.poliza?.numero ? <p>{[l.polizaPropia.aseguradora, `N.º\u00a0${b.poliza.numero}`].filter(Boolean).join(' · ')}</p> : null}
        {b.poliza ? <p>{sinCortar(`Cubre ${formatearPesos((propia ? b.poliza.valorAsegurado : combo?.suma) ?? b.poliza.valorAsegurado ?? b.premio.valor ?? 0)}${hasta ? ` hasta el ${hasta}` : ''}`)}</p> : null}
      </Dato>}
    </ul>
  );
}

function Resumen({ alEnviar, variante }: { alEnviar: (d: DatosEnvio) => void; variante: string }) {
  const a = useAsistente();
  const celular = useCelular();
  const repo = useRepositorio();
  const router = useRouter();
  const { borrador: b, locales: l, reglas, hoy, titular } = a;
  const [casillas, setCasillas] = useState<[boolean, boolean] | null>(variante === 'casillas' ? [true, false] : null);
  const [faltaMarcar, setFaltaMarcar] = useState(variante === 'casillas');
  const [detalle, setDetalle] = useState(variante === 'detalle');
  const [fase, setFase] = useState<Fase>(FASES.includes(variante) ? (variante as Fase) : 'resumen');
  const [capa, setCapa] = useState<Capa>(variante === 'medio' || variante === 'reglamento' ? variante : null);
  const cerrar = useFija(() => setCapa(null));
  const [breve, avisar] = useAvisoBreve();
  const [respaldo, setRespaldo] = useState<PasoRespaldo | null>(variante === 'respaldo-info' ? 'info' : variante === 'respaldo-tope' ? 'tope' : null);
  const [medio, setMedio] = useState<MedioPago>(l.medio);
  const [aviso, setAviso] = useState<{ tipo: 'sin-cupo' | 'cancelado' | 'error'; texto: string; red?: boolean } | null>(
    variante === 'abandono' ? { tipo: 'cancelado', texto: 'No completaste el pago. Tu rifa sigue guardada como borrador.' } : variante === 'error-envio' ? { tipo: 'error', texto: ENVIO_FALLIDO, red: true } : null,
  );

  // Los estados del tablero, sobre el borrador que haya.
  const sembrada = useRef(false);
  useEffect(() => {
    if (sembrada.current || a.estado !== 'listo') return;
    sembrada.current = true;
    if (variante === 'faltan') a.cambiar(({ fechaSorteo: _f, cierreVentas: _c, ...x }) => ({ ...x, evidencias: x.evidencias.map((e) => (e.id === 'factura' ? { ...e, estado: 'Pendiente' as const } : e)) }));
    if (variante === 'fecha') a.cambiar(({ cierreVentas: _c, ...x }) => ({ ...x, fechaSorteo: '2026-12-04' }));
    if (variante === 'minimo') a.cambiar((x) => ({ ...x, precio: 120_000 }));
    if (variante === 'aleatorio') a.cambiar(({ loteria: _l, cierreVentas: _c, ...x }) => ({ ...x, tipoSorteo: 'aleatorio', fechaSorteo: '2027-02-05', horaSorteo: '20:00' }));
    if (variante === 'minimo-puesto') a.cambiar((x) => ({ ...x, boletos: 10_000, precio: 5_000, compraMinima: { cantidad: 5 } }));
    if (variante === 'respaldo-tope') a.cambiar((x) => ({ ...x, premio: { ...x.premio, nombre: 'Renault Kwid 2027', categoria: 'Carros', valor: 62_000_000 } }));
    if (variante === 'poliza-propia') a.cambiar((x) => ({ ...x, poliza: { modo: 'propia', numero: '0000000', valorAsegurado: x.premio.valor ?? 0, costo: 0, vigente: true } }));
  }, [variante, a]);

  const marcadas = casillas ?? [a.ejemplo, a.ejemplo];
  const propia = b.poliza?.modo === 'propia';
  // «Verificada por Clover»: se envía sin pasarela; la comisión sale de lo vendido.
  const sinPago = !!reglas?.porcentajes.sinPagoPrevio;
  // El tope del respaldo lo dice el repositorio; se pregunta con el borrador ya guardado.
  const valorPremio = b.premio.valor ?? 0;
  const cubre = useDatos(async (r) => (sinPago && valorPremio ? r.obtenerRespaldo(b.id).catch(() => null) : null), [sinPago, b.id, a.guardadoA, valorPremio]);
  const suRespaldo = cubre.estado === 'listo' ? cubre.datos : null;
  // El respaldo se pregunta sobre el borrador guardado: el estado del tablero lo guarda antes.
  const guardarTope = useFija(() => void a.guardar(6));
  const topePuesto = variante === 'respaldo-tope' && valorPremio === 62_000_000;
  useEffect(() => {
    if (topePuesto) guardarTope();
  }, [topePuesto, guardarTope]);
  const pago = reglas ? filasPagoR12({ boletos: b.boletos ?? 0, precio: b.precio ?? 0, valorPremio: b.premio.valor ?? 0, polizaPropia: propia, reglas }) : null;
  const total = pago?.r.adelanto.total ?? 0;
  const cumple = !!pago?.r.cumplePremioMinimo;
  const cupo = a.cupo && (variante === 'sin-cupo' || aviso?.tipo === 'sin-cupo') ? cupoAgotado(a.cupo, hoy) : a.cupo;
  const sinCupo = (cupo ? cupo.usadas >= cupo.maximo : false) || aviso?.tipo === 'sin-cupo';
  const combo = b.combo;
  // En la app se puede enviar y resolver el respaldo después: el servidor lo mira antes de publicar.
  const pideTope = !celular && !!combo && sinPago && !!suRespaldo?.topeSuperado && !suRespaldo.cumple;
  const faltan = [
    ...(celular ? loQueFaltaEnCelular(b, sinPago) : loQueFalta(b, sinPago)),
    ...(pideTope
      ? [{ titulo: suRespaldo.poliza ? 'Tu póliza está en revisión' : suRespaldo.topePedido ? 'Una persona de Clover mira tu combo' : 'Respalda la entrega de los premios', icono: 'poliza' as const, paso: 6, nombre: 'Garantía', ruta: '/crear/poliza' }]
      : []),
  ];
  const estado = sinCupo ? 'sin-cupo' : faltan.length ? 'faltan' : reglas && !fechaSirve(b, reglas, hoy) ? 'fecha' : !cumple ? 'minimo' : 'listo';
  const corto = estado === 'sin-cupo' || estado === 'fecha';
  const minimo = reglas ? formatearPorcentaje(reglas.porcentajes.premioMinimo.valor) : '';
  const datosMedio = MEDIOS.find((m) => m.clave === l.medio) ?? MEDIOS[0];

  const pagar = async () => {
    setFase('pagando');
    const guardado = await a.guardar(6);
    if (!guardado) {
      setFase('resumen');
      setAviso({ tipo: 'error', texto: sinPago ? 'No pudimos guardar el borrador, así que no enviamos la rifa. Intenta de nuevo.' : 'No pudimos guardar el borrador, así que no hicimos ningún cobro. Revisa tu conexión e intenta de nuevo.', red: true });
      return;
    }
    try {
      const { rifa, pago: hecho } = await repo.pagarYEnviar(guardado.id, datosMedio.api);
      if (!hecho.aprobado) return setFase(hecho.pendiente ? 'pendiente' : 'rechazado');
      const hora = formatearHora(guardado.actualizado);
      a.reiniciar();
      alEnviar({ rifa, referencia: hecho.referencia, medio: l.medio, hora, ...(hecho.sinPago ? { sinPago: true } : {}) });
    } catch (e) {
      // La pasarela no abrió: no hubo cobro, y el servidor lo dice con sus palabras.
      const sinAbrir = e instanceof ErrorRepositorio && e.codigoApi === 'PASARELA_NO_RESPONDE';
      const codigo = e instanceof ErrorRepositorio && !sinAbrir ? e.codigo : '';
      // Si se cayó la conexión, el pago pudo haber pasado: no se ofrece pagar otra vez sin revisar.
      if (codigo === 'red' && !sinPago) return setFase('sin-respuesta');
      setFase('resumen');
      setAviso({ tipo: codigo === 'sin-cupo' ? 'sin-cupo' : 'error', texto: e instanceof ErrorRepositorio && codigo !== 'red' ? e.message : ENVIO_FALLIDO, red: codigo === 'red' });
    }
  };
  const entro = (rifa: Rifa) => {
    const hora = formatearHora(b.actualizado);
    a.reiniciar();
    alEnviar({ rifa, referencia: '', medio: l.medio, hora });
  };

  // Sin pago, en celular se espera en el mismo botón.
  if (a.estado === 'listo' && fase === 'pagando' && !(celular && sinPago)) return <Pagando total={total} medio={l.medio} sinPago={sinPago} />;
  if (a.estado === 'listo' && (fase === 'pendiente' || fase === 'rechazado' || fase === 'sin-respuesta'))
    return (
      <PagoSinTerminar
        estado={fase}
        id={b.id}
        total={total}
        medio={l.medio}
        {...(fase === 'rechazado' ? { alCerrar: () => setFase('resumen') } : {})}
        alEntrar={entro}
        alReintentar={() => setFase('pasarela')}
        alCambiarMedio={() => {
          setMedio(l.medio);
          setFase('resumen');
          setCapa('medio');
        }}
      />
    );

  const abrirPago = () => {
    if (!marcadas[0] || !marcadas[1]) {
      setFaltaMarcar(true);
      return;
    }
    setAviso(null);
    if (sinPago) void pagar();
    else setFase('pasarela');
  };
  const accion =
    estado === 'sin-cupo'
      ? {
          texto: 'Guardar y salir',
          variante: 'principal' as const,
          alPresionar: () => void a.guardar().then((g) => (g ? router.push('/inicio') : setAviso({ tipo: 'error', texto: 'No pudimos guardar el borrador. Revisa tu conexión e intenta de nuevo.' }))),
        }
      : estado === 'faltan'
        ? { texto: 'Completar lo que falta', alPresionar: () => router.push(faltan[0]?.ruta ?? '/crear/premio') }
        : estado === 'fecha'
          ? { texto: 'Elegir otra fecha', alPresionar: () => router.push('/crear/sorteo') }
          : estado === 'minimo'
            ? { texto: 'Ajustar números y precio', alPresionar: () => router.push('/crear/numeros') }
            : { texto: aviso?.tipo === 'error' && !celular ? 'Intentar de nuevo' : sinPago ? 'Enviar a revisión' : 'Pagar y enviar', alPresionar: abrirPago, cargando: fase === 'pagando' };
  const marcar = (i: 0 | 1, v: boolean) => {
    const c: [boolean, boolean] = [marcadas[0], marcadas[1]];
    c[i] = v;
    setCasillas(c);
    if (c[0] && c[1]) setFaltaMarcar(false);
  };
  const t = b.boletos && reglas ? buscarTamano(b.boletos, reglas.tamanos) : undefined;
  const gana = comoSeGana(b, t);
  const reglamento: [string, string][] = [
    ['Quién rifa', titular.nit ? `${titular.nombre}, NIT ${titular.nit}.` : conPunto(titular.nombre)],
    ['Qué se rifa', combo ? `${enumerar(combo.premios.map((p) => p.nombre))}: ${combo.premios.length} premios nuevos por ${formatearPesos(combo.suma)}, todos para una sola persona.` : b.premio.nombre ? `${b.premio.nombre}, premio nuevo de ${formatearPesos(b.premio.valor ?? 0)}.` : 'El premio que registres.'],
    ['Cómo se gana', gana && b.fechaSorteo ? `${gana}${b.tipoSorteo === 'aleatorio' || !b.loteria ? '' : `, ${datosLoteria(b.loteria).nombre}`}, el ${formatearFecha(b.fechaSorteo)}.` : 'Con el número del sorteo que elijas.'],
    ['Si cae en un boleto sin vender', `No hay ganador en ese intento. ${b.tipoSorteo === 'aleatorio' ? 'Se propone una nueva fecha y Clover la aprueba.' : 'Se sortea de nuevo entre los boletos vendidos, con el siguiente sorteo de la misma lotería.'}`],
    ['Quién puede jugar', celular && b.lugar ? `${quienesCompran(b.lugar)}, desde los ${reglas?.edadMinima ?? 18} años.` : `Mayores de ${reglas?.edadMinima ?? 18} años.`],
    ...(celular && (b.compraMinima?.cantidad ?? 1) > 1 ? [['Compra mínima', `Cada compra es desde ${cuantosBoletos(b.compraMinima?.cantidad ?? 1)}. Si quedan menos, se pueden llevar los que queden.`] as [string, string]] : []),
  ];
  const sinCupoTexto = cupo ? textoSinCupo(cupo) : null;

  const falloEnvio = sinPago && aviso?.tipo === 'error';
  const avisos: AvisoCelular[] = !celular
    ? []
    : [
        ...(aviso && aviso.tipo !== 'sin-cupo' ? [aviso.tipo === 'error' ? { icono: 'alerta' as const, mal: true, titulo: 'No pudimos enviarla', texto: aviso.texto } : { icono: 'info' as const, titulo: 'No completaste el pago', texto: 'Tu rifa sigue guardada como borrador.' }] : []),
        ...(estado === 'sin-cupo' && sinCupoTexto
          ? [{ icono: 'fecha' as const, titulo: sinCupoTexto.titulo, texto: cupo?.proximaFecha ? `Puedes enviarla desde el ${formatearFecha(cupo.proximaFecha)}. Queda guardada, lista para ese día.` : sinCupoTexto.detalle }]
          : estado === 'fecha'
            ? [{ icono: 'fecha' as const, mal: true, titulo: 'La fecha del sorteo ya está muy cerca', texto: 'Necesitamos tiempo para revisar tu rifa. Elige otra.' }]
            : estado === 'minimo'
              ? [{ icono: 'alerta' as const, mal: true, titulo: `${combo ? 'Los premios no llegan' : 'El premio no llega'} al mínimo del ${minimo}`, texto: combo ? 'Baja el precio o la cantidad de boletos, o agrega otro premio.' : 'Baja el precio o la cantidad de boletos, o cambia el valor del premio.' }]
              : []),
      ];
  const acuerdos = (
    <>
      <Nota>{`${SIN_AUTORIZACION} Clover revisa tu identidad${combo ? ' y los papeles de cada premio' : ', la factura, el serial y la prueba de propiedad'}. ${reglas?.nivelGarantias === 'cinco_garantias' ? 'Después pide la autorización, y los compradores verán las 5 garantías' : 'Los compradores verán «Verificada por Clover»'}.`}</Nota>
      <div className="rw-c-tarjeta rw-r-lista">
        {(
          [
            ['reglamento', 'Reglamento de tu rifa'],
            ['terminos', 'Términos para rifadores'],
          ] as const
        ).map(([clave, titulo]) => (
          <button key={clave} type="button" onClick={() => setCapa(clave)}>
            <span className="cl-icono-caja">
              <Icono nombre="documento" />
            </span>
            <span className="rw-c-fila__texto">
              <b>{titulo}</b>
            </span>
            <Icono nombre="adelante" tamano={20} />
          </button>
        ))}
      </div>
      <div className="rw-c-casillas">
        <Casilla marcada={marcadas[0]} alCambiar={(v) => marcar(0, v)}>
          {combo
            ? `Los ${combo.premios.length} premios son nuevos, están a nombre de ${titular.nit ? 'mi empresa' : 'quien rifa'} y no cambiarán después de publicar. La información y los documentos son verdaderos.`
            : `Confirmo que la información y los documentos son verdaderos, y que el premio es nuevo y está a nombre de ${conPunto(titular.nombre)}`}
        </Casilla>
        <Casilla marcada={marcadas[1]} alCambiar={(v) => marcar(1, v)}>
          Leí y acepto el reglamento y los términos.
        </Casilla>
        <ErrorTexto id="r12-casillas">{faltaMarcar ? 'Marca las dos casillas para seguir.' : null}</ErrorTexto>
        {cupo ? (
          <p className="rw-c-pequeno">
            Al enviarla, usas 1 de tus {cupo.maximo} rifas de {cupo.mes}.
          </p>
        ) : null}
      </div>
    </>
  );

  const respaldoEntrega =
    sinPago && !corto && valorPremio ? (
      <section className="rw-c-menta rw-c-respalda" aria-label="Respaldo de entrega">
        <span className="cl-icono-caja">
          <Icono nombre="autorizacion" />
        </span>
        <div>
          {suRespaldo?.topeSuperado ? (
            <>
              <h2>Tu premio pasa el tope del respaldo</h2>
              <p>{sinCortar(suRespaldo.poliza ? 'Recibimos tu póliza y la estamos revisando.' : suRespaldo.topePedido ? 'Le avisamos al equipo de Clover. Te escribe una persona.' : (suRespaldo.topeTexto ?? 'Para este premio te pedimos una póliza de una aseguradora, o te acompaña una persona de Clover.'))}</p>
              {suRespaldo.poliza || suRespaldo.topePedido ? null : <Enlace onClick={() => setRespaldo('tope')}>Ver qué puedes hacer</Enlace>}
            </>
          ) : (
            <>
              <h2>Entrega respaldada por Clover</h2>
              <p>{sinCortar(`Si el premio no se entrega, Clover responde ante quien gane hasta por ${formatearPesos(valorPremio)}. Va incluido en la comisión.`)}</p>
              <Enlace onClick={() => setRespaldo('info')}>Cómo funciona</Enlace>
            </>
          )}
        </div>
      </section>
    ) : null;

  const lateral =
    pago && reglas ? (
      <>
        {combo ? <ListaPremios titulo="Lo que lleva" premios={combo.premios} /> : (b.compraMinima?.cantidad ?? 1) > 1 && !corto ? <VistaPrevia hasta="sorteo" borrador={b} /> : null}
        {sinPago && !corto ? (
          <section className="rw-c-menta rw-c-pagas rw-c-sin-pago" aria-label="Lo que pagas">
            <h2>Enviar tu rifa no te cuesta nada hoy</h2>
            {falloEnvio ? null : <p>{sinCortar(`La comisión, ${formatearPorcentaje(reglas.porcentajes.comision.valor)}, se descuenta al final, solo de lo que vendas.`)}</p>}
            {b.tipoSorteo === 'aleatorio' ? <p className="rw-c-pequeno">Si el número cae en un boleto sin vender, eliges una nueva fecha y Clover la aprueba.</p> : null}
          </section>
        ) : null}
        {corto || sinPago ? null : (
          <section className="rw-c-menta rw-c-pagas" aria-label="Pagas ahora">
            <h2>Pagas ahora</h2>
            <strong>{sinCortar(pago.total)}</strong>
            <p>{propia ? 'Derechos y comisión de Clover' : 'Derechos, comisión de Clover y póliza'}</p>
            <button type="button" className="rw-c-enlace" aria-expanded={detalle} onClick={() => setDetalle((v) => !v)}>
              {detalle ? 'Ocultar el detalle' : 'Ver el detalle'}
            </button>
            {detalle ? (
              <div className="rw-c-tarjeta rw-c-pagas__detalle">
                <dl>
                  <FilaDesglose f={{ concepto: 'Total emitido', base: `${formatearCantidad(b.boletos ?? 0)} boletos × ${formatearPesos(b.precio ?? 0)}`, valor: formatearPesos(pago.r.totalEmitido) }} />
                  {pago.filas.map((f) => (
                    <FilaDesglose key={f.concepto} f={f} conOrigen />
                  ))}
                  <FilaDesglose f={{ concepto: 'Total a pagar', valor: pago.total, total: true }} />
                </dl>
                <p className="rw-c-pequeno">Son valores estimados. Los valores finales los confirma Clover.</p>
              </div>
            ) : null}
          </section>
        )}
        {sinPago ? null : <section className="rw-c-medio">
          <h2>Medio de pago</h2>
          <div className="rw-c-tarjeta rw-r-lista">
            <button
              type="button"
              aria-label={`Medio de pago: ${datosMedio.titulo}. Cambiar`}
              onClick={() => {
                setMedio(l.medio);
                setCapa('medio');
              }}
            >
              <span className="cl-icono-caja">
                <Icono nombre={datosMedio.icono} />
              </span>
              <span className="rw-c-fila__texto">
                <b>{datosMedio.titulo}</b>
                <small>A nombre de {titular.nombre}</small>
              </span>
              <Icono nombre="adelante" tamano={20} />
            </button>
          </div>
          {corto || estado === 'faltan' ? null : (
            <>
              <p className="rw-c-pequeno">{pago.notaAjuste} Si Clover no aprueba la rifa, te devolvemos los derechos y la comisión.</p>
              {b.tipoSorteo === 'aleatorio' ? <p className="rw-c-pequeno">Si el número cae en un boleto sin vender, eliges una nueva fecha y Clover la aprueba.</p> : null}
            </>
          )}
        </section>}
        {corto || sinPago || combo ? null : acuerdos}
        {aviso && aviso.tipo !== 'sin-cupo' && !falloEnvio ? (
          <p className="rw-c-tira" role="alert">
            <Icono nombre={aviso.tipo === 'error' ? 'alerta' : 'info'} tamano={20} />
            <span>{aviso.texto}</span>
          </p>
        ) : null}
      </>
    ) : null;

  return (
    <AsistentePasos
      paso={7}
      titulo={sinPago ? 'Revisa y envía' : 'Revisa y paga'}
      apoyo={sinPago ? (celular ? 'El equipo de Clover la revisa y te avisa.' : 'Al enviarla, el equipo de Clover la revisa.') : 'Al pagar, la enviamos a revisión.'}
      pieEnLateral={!combo && !sinPago && !celular}
      etiquetaLateral={sinPago ? 'Enviar a revisión' : 'Lo que pagas'}
      lateral={celular ? null : lateral}
      accion={accion}
      {...(estado === 'listo' && pago && !sinPago ? { monto: { valor: pago.total, apoyo: 'Total a pagar' } } : {})}
      {...(faltaMarcar ? { ayuda: 'Marca las dos casillas para seguir.' } : {})}
      capas={
        <>
          {fase === 'pasarela' ? (
            <Pasarela
              total={total}
              medio={l.medio}
              alCerrar={() => {
                setFase('resumen');
                if (celular) avisar('No completaste el pago. Tu rifa sigue guardada como borrador.');
                else setAviso({ tipo: 'cancelado', texto: 'No completaste el pago. Tu rifa sigue guardada como borrador.' });
              }}
              alPagar={() => void pagar()}
            />
          ) : null}
          <Dialogo
            abierto={capa === 'medio'}
            alCerrar={cerrar}
            titulo="¿Cómo quieres pagar?"
            pie={
              <Boton
                onClick={() => {
                  a.cambiarLocales((x) => ({ ...x, medio }));
                  setCapa(null);
                }}
              >
                {medio === 'Tarjeta débito o crédito' ? 'Usar tarjeta' : `Usar ${medio}`}
              </Boton>
            }
          >
            <ListaOpciones
              etiqueta="Medio de pago"
              opciones={MEDIOS.map((m) => ({
                clave: m.clave,
                titulo: m.titulo,
                detalle: m.detalle,
                figura: (
                  <span className="cl-icono-caja">
                    <Icono nombre={m.icono} />
                  </span>
                ),
              }))}
              elegida={medio}
              alElegir={(c) => setMedio(c as MedioPago)}
            />
            <p className="rw-c-pequeno">Paga desde una cuenta o tarjeta a nombre de {conPunto(titular.nombre)} Clover no ve ni guarda los datos de tu banco.</p>
          </Dialogo>
          <Dialogo abierto={capa === 'reglamento'} alCerrar={cerrar} titulo="Reglamento de tu rifa" pie={<Boton onClick={cerrar}>Entendido</Boton>}>
            <dl className="rw-c-reglamento">
              {reglamento.map(([q, r]) => (
                <div key={q}>
                  <dt>{q}</dt>
                  <dd>{sinCortar(r)}</dd>
                </div>
              ))}
            </dl>
          </Dialogo>
          <DialogoTerminos abierto={capa === 'terminos'} alCerrar={cerrar} />
          {respaldo && suRespaldo ? (
            <DialogosRespaldo
              rifa={{ id: b.id, fechaSorteo: b.fechaSorteo ?? '', premio: { valor: valorPremio } }}
              respaldo={suRespaldo}
              paso={respaldo}
              alPaso={setRespaldo}
              alCambiar={(_r, que) => {
                cubre.recargar();
                if (que === 'poliza') avisar('Recibimos tu póliza. Te avisamos cuando la revisemos.');
              }}
            />
          ) : (
            <DialogoComoFunciona abierto={respaldo === 'info'} alCerrar={() => setRespaldo(null)} valor={valorPremio} />
          )}
          {breve}
        </>
      }
    >
      {celular ? (reglas && pago ? (
        <ResumenCelular
          reglas={reglas}
          cumple={cumple}
          corto={corto}
          sinCupo={estado === 'sin-cupo'}
          avisos={avisos}
          faltan={estado === 'faltan' ? faltan : []}
          pago={{ total: pago.total, filas: pago.filas, notaAjuste: pago.notaAjuste, totalEmitido: pago.r.totalEmitido }}
          detalle={detalle}
          alDetalle={() => setDetalle((v) => !v)}
          medio={datosMedio}
          alMedio={() => {
            setMedio(l.medio);
            setCapa('medio');
          }}
          alAbrir={setCapa}
          marcadas={[marcadas[0], marcadas[1]]}
          alMarcar={marcar}
          faltaMarcar={faltaMarcar}
          usa={cupo ? `Al enviarla, usas 1 de tus ${cupo.maximo} rifas de ${cupo.mes}.` : null}
          alIr={(ruta) => router.push(ruta)}
        />
      ) : null) : (
      <>
      {combo ? null : <section className="rw-c-tarjeta rw-c-premio" aria-label="Premio">
        <FotoBorrador foto={l.fotos[0]} categoria={b.premio.categoria} nombre={b.premio.nombre} className="rw-c-premio__foto" />
        <div className="rw-c-fila__texto">
          <b>{b.premio.nombre || 'Sin nombre'}</b>
          <small>
            {sinCortar(`Premio de ${formatearPesos(b.premio.valor ?? 0)}`)}
            {b.premio.categoria ? ` · ${b.premio.categoria}` : ''}
          </small>
          <small>
            {b.premio.fotos ?? 0} {b.premio.fotos === 1 ? 'foto' : 'fotos'}
            {b.premio.tieneVideo ? ' y 1 video' : ''}
          </small>
        </div>
        <Enlace href="/crear/premio?sigue=1" etiqueta="Editar premio">
          Editar
        </Enlace>
      </section>}

      {estado === 'sin-cupo' && sinCupoTexto ? (
        <Aviso icono="fecha" titulo={sinCupoTexto.titulo} texto={cupo?.proximaFecha ? `Puedes enviarla desde el ${formatearFecha(cupo.proximaFecha)}. Queda guardada, lista para ese día.` : sinCupoTexto.detalle} />
      ) : estado === 'faltan' ? (
        <section className="rw-c-tarjeta rw-c-faltan">
          <h2>{faltan.length === 1 ? 'Te falta una cosa para enviarla' : `Te faltan ${faltan.length} cosas para enviarla`}</h2>
          <div className="rw-r-lista">
            {faltan.map((x) => (
              <button key={x.titulo} type="button" onClick={() => router.push(x.ruta)}>
                <span className="cl-icono-caja">
                  <Icono nombre={x.icono} />
                </span>
                <span className="rw-c-fila__texto">
                  <b>{x.titulo}</b>
                  <small>
                    Paso {sinPago && !combo && x.paso > 6 ? x.paso - 1 : x.paso} · {x.nombre}
                  </small>
                </span>
                <Icono nombre="adelante" tamano={20} />
              </button>
            ))}
          </div>
        </section>
      ) : estado === 'fecha' ? (
        <Aviso mal icono="fecha" titulo="La fecha del sorteo ya está muy cerca" texto="Necesitamos tiempo para revisar tu rifa. Elige otra." />
      ) : estado === 'minimo' ? (
        <Aviso mal icono="alerta" titulo={sinCortar(`${combo ? 'El combo' : 'El premio'} no llega al mínimo del ${minimo}`)} texto={combo ? 'Baja el precio o la cantidad de boletos, o agrega otro premio.' : 'Baja el precio o la cantidad de boletos, o cambia el valor del premio.'} />
      ) : null}

      {falloEnvio && aviso ? (
        <p className="rw-c-tarjeta rw-c-fallo" role="alert">
          <Icono nombre={aviso.red ? 'sin-red' : 'alerta'} tamano={24} />
          <span>{aviso.texto}</span>
        </p>
      ) : null}
      {reglas ? <TuRifa reglas={reglas} cumple={cumple} /> : null}
      {respaldoEntrega}
      {(sinPago || combo) && !corto ? <div className="rw-c-acuerdos">{acuerdos}</div> : null}
      </>
      )}
    </AsistentePasos>
  );
}
