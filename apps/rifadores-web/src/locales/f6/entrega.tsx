'use client';

/**
 * R16 · Entrega del premio: coordinar con quien ganó, llenar el acta el día de la entrega, registrarla y esperar a Clover.
 * Tableros: Entrega, EntregaErrores, EntregaEnviada, EntregaConfirmada, Acta (y sus pasos, en `acta.tsx`), EntregaRegistrada,
 * EntregaObservaciones, EntregaValidada y EntregaCargando.
 *
 * Abre en lo que diga `entrega.estado`. `?estado=` para revisar: pendiente, pendiente-vacia, enviada, confirmada, acta, acta-fotos, acta-firmas,
 * acta-declaracion, acta-faltan, esperando, observaciones, validada, cargando, error.
 * En un combo abre la lista de premios; `?premio=PR-…` abre la entrega de uno.
 * El plazo sale de `reglas.plazoEntregaDias`. Los datos de la escena (`datos-locales.ts`) solo salen con los datos de ejemplo.
 */
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Fragment, useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  ErrorRepositorio,
  formatearFecha,
  formatearPesos,
  numeroBoleto,
  sumarDias,
  tamanoDe,
  type Conversacion,
  type Entrega,
  type EntregaPremio as PremioDelCombo,
  type Liquidacion,
  type ReglasRifa,
  type RepositorioRifadores,
  type ResultadoSorteo,
  type Rifa,
  type Rifador,
} from '@clover/datos-rifadores';
import { Avatar, Bloque, Boton, Calendario, Campo, Entrada, Icono, Interruptor, useIdioma } from '@clover/ui-web';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { AvisoFlotante, Dialogo, dibujoCategoria, EstadoCentrado, Migas, useCelular } from '@/locales/kit';
import { useVariante } from '@/locales/variante';
import { Acta, DialogoActa, papelTexto, textoDeclaracion, type TextosActa } from './acta';
import { firmaComoImagen, SubirPdf, useBorrador, type ArchivoActa, type Borrador, type FirmaActa } from './acta-piezas';
import { conArticulo, nombreCorto } from '../f5/combo';
import { primerNombre, rutaConversacion, textoPlazoDeclaracion, useRifaId } from './comunes';
import { ENTREGA_ESCENA, HORA_ESCENA, RESULTADO_ESCENA } from './datos-locales';
import { bajarPdf } from './pdf';
import { descargar } from '@/datos/descargas';
import { ahoraEnColombia, Acciones, CargandoRifa, Datos, diaDe, ErrorRifa, fechaYHora, Fila, Filas, LineaPasos, MarcoRifa, plural } from './piezas-sorteo';
import { horaCorta, quienResponde } from './entrega-combo';
import { EntregaVivienda, ListaEntregas, pasoVivienda } from './entrega-combo-paginas';
import { fechaDeTexto, normalizarFecha } from './fecha-texto';
import { horaDeTexto, normalizarHora } from './proponer-fecha';
import { ActaVistaApp, DeclaracionApp } from './celular/acta';
import { BarraPasosApp, CerradaCelular, CoordinadaCelular, PersonaApp, PropuestaCelular } from './celular/entrega';
import { EntregaViviendaCelular, ListaEntregasCelular } from './celular/entrega-combo';
import { MarcoEsperaApp, MarcoRifaApp } from './celular/marco-rifa';
import { EstadoApp, FilaApp, GrupoApp, HojaApp, InterruptorApp } from './celular/piezas';

export { fechaDeTexto } from './fecha-texto';

interface DatosEntrega {
  rifa: Rifa;
  resultado: ResultadoSorteo | null;
  entrega: Entrega;
  liquidacion: Liquidacion | null;
  rifador: Rifador;
  reglas: ReglasRifa;
  conversaciones: Conversacion[];
  /** Ruta del chat con quien ganó, o `/mensajes` si todavía no te ha escrito. */
  chat: string;
}

/**
 * El chat con quien ganó. El sorteo dice «Laura R.» y la bandeja dice el alias: con el servidor se reconoce por el
 * boleto ganador, que sale en la ficha de quien te escribe. Primero, quienes escriben por esta rifa.
 */
async function chatConGanador(r: RepositorioRifadores, rifaId: string, resultado: ResultadoSorteo | null, conversaciones: readonly Conversacion[]): Promise<string> {
  const g = resultado?.ganador;
  if (!g) return '/mensajes';
  if (r.origen === 'ejemplo') return rutaConversacion(conversaciones, (c) => c.tipo === 'comprador' && c.titulo === g.alias);
  const uno = conversaciones.filter((c) => c.tipo === 'comprador').sort((a, b) => Number(b.rifaId === rifaId) - Number(a.rifaId === rifaId));
  const fichas = await Promise.all(uno.slice(0, 12).map((c) => r.obtenerFichaComprador(c.id).catch(() => null)));
  const suya = fichas.findIndex((x) => x?.compras.some((k) => k.rifaId === rifaId && k.numeros.includes(resultado.boletoGanador)));
  return rutaConversacion(uno, (c) => c === uno[suya]);
}

type Etapa = 'pendiente' | 'enviada' | 'confirmada' | 'acta' | 'registrada' | 'observaciones' | 'validada';

const POR_VARIANTE: Record<string, Etapa> = {
  pendiente: 'pendiente',
  'pendiente-vacia': 'pendiente',
  enviada: 'enviada',
  confirmada: 'confirmada',
  curso: 'acta',
  acta: 'acta',
  'acta-fotos': 'acta',
  'acta-firmas': 'acta',
  'acta-declaracion': 'acta',
  'acta-faltan': 'acta',
  esperando: 'registrada',
  observaciones: 'observaciones',
  validada: 'validada',
};
const PASO_VARIANTE: Record<string, number> = { 'acta-fotos': 1, 'acta-firmas': 2, 'acta-declaracion': 3, 'acta-faltan': 3 };

/** Lo que la escena de ejemplo muestra y el servidor todavía no da. */
const ESCENA = { lugar: 'Sede Motos del Valle, Cali', telefono: '300 000 0000', chasis: '…0004321', acta: '10:35', observacion: '11:10', diasRevision: 5 };

/** Una firma de muestra para el acta de ejemplo ya registrada. */
const FIRMA_MUESTRA: FirmaActa = {
  hora: ENTREGA_ESCENA.firmaEntrega,
  trazos: ['M30 170 C60 90 90 60 96 92 S72 176 100 150 S140 70 150 100 S130 170 160 150 S190 90 204 110 S200 160 232 148 S300 118 360 124 S470 116 540 104'],
};

export function EntregaPremio() {
  const id = useRifaId();
  const variante = useVariante();
  const premioId = useSearchParams().get('premio') ?? undefined;
  const datos = useDatos<DatosEntrega>(async (r) => {
    const [rifa, resultado, entrega, liquidacion, rifador, reglas, conversaciones] = await Promise.all([
      r.obtenerRifa(id),
      r.obtenerResultado(id),
      r.obtenerEntrega(id, premioId),
      r.obtenerLiquidacion(id),
      r.obtenerRifador(),
      r.obtenerReglas(),
      r.listarConversaciones(),
    ]);
    return { rifa, resultado, entrega, liquidacion, rifador, reglas, conversaciones, chat: await chatConGanador(r, id, resultado, conversaciones) };
  }, [id, premioId]);

  const celular = useCelular();
  if (celular && (variante === 'error' || datos.estado === 'error')) return <MarcoEsperaApp id={id} titulo="Entrega del premio" cargando="Cargando la entrega" error="No pudimos abrir la entrega" alReintentar={datos.recargar} />;
  if (celular && (variante === 'cargando' || datos.estado === 'cargando')) return <MarcoEsperaApp id={id} titulo="Entrega del premio" cargando="Cargando la entrega" />;
  if (variante === 'error' || datos.estado === 'error') return <ErrorRifa id={id} tituloCelular="Entrega del premio" titulo="No pudimos cargar la entrega" alReintentar={datos.recargar} />;
  if (variante === 'cargando' || datos.estado === 'cargando') return <CargandoRifa id={id} titulo="Entrega del premio" etiqueta="Cargando la entrega" />;
  return <Entregas key={`${premioId ?? ''}${variante}`} d={datos.datos} variante={variante} premioId={premioId} alConsultar={datos.recargar} />;
}

/** La rifa de un premio va directo a su entrega; la de varios, a la lista o al premio de la dirección. */
function Entregas({ d, variante, premioId, alConsultar }: { d: DatosEntrega; variante: string; premioId: string | undefined; alConsultar: () => void }) {
  // Al guardar un papel de la vivienda el servidor devuelve la entrega al día.
  const [entrega, setEntrega] = useState(d.entrega);
  const datos = { ...d, entrega };
  const premio = premioId ? entrega.combo?.premios.find((p) => p.id === premioId) : undefined;
  const segunDatos: Etapa = entrega.estado === 'Validada' ? 'validada' : entrega.correccion && entrega.puedeRegistrarActa ? 'observaciones' : entrega.estado === 'Pendiente de validación' ? 'registrada' : entrega.fecha && (entrega.lugar || entrega.propuestaPor === 'ganador') ? (entrega.acordada === false ? 'enviada' : 'confirmada') : 'pendiente';
  const vista = entrega.combo && !premio ? 'lista' : premio && entrega.vivienda && pasoVivienda(entrega.vivienda) && segunDatos === 'pendiente' ? 'vivienda' : 'entrega';
  return <Pantalla key={vista} d={datos} variante={variante} inicial={POR_VARIANTE[variante] ?? segunDatos} vista={vista} premio={premio} alCambiarEntrega={setEntrega} alConsultar={alConsultar} />;
}

const PASOS = ['Coordinar', 'Entregar', 'Registrar', 'Validación de Clover'];
const ACTUAL: Record<Etapa, number> = { pendiente: 1, enviada: 1, confirmada: 2, acta: 3, registrada: 4, observaciones: 3, validada: 4 };

const ARTICULO: Record<string, string> = { motos: 'la moto', carros: 'el carro' };

/** «22 ene · 10:00»: la cita en grande. */
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
function citaCorta(fecha: string, hora: string): string {
  const dia = `${Number(fecha.slice(8, 10))} ${MESES[Number(fecha.slice(5, 7)) - 1] ?? ''}`;
  return hora ? `${dia} · ${hora}` : dia;
}

/** Suma días hábiles sin contar festivos: solo para la fecha de la escena de ejemplo. */
function sumarHabiles(fecha: string, dias: number): string {
  let f = fecha;
  for (let n = dias; n > 0; ) {
    f = sumarDias(f, 1);
    const d = new Date(`${f}T12:00:00Z`).getUTCDay();
    if (d !== 0 && d !== 6) n -= 1;
  }
  return f;
}

/** El servidor dice qué dato falla en `detalles.campos`: eso ayuda más que «Te falta 1 dato». */
export function motivoDe(e: ErrorRepositorio): string {
  const campos = e.detalles.campos;
  const uno = Array.isArray(campos) ? (campos[0] as { mensaje?: unknown } | undefined)?.mensaje : undefined;
  return typeof uno === 'string' && uno ? uno : e.message;
}

interface Cita {
  fecha: string;
  hora: string;
  lugar: string;
  quien: string;
  telefono: string;
}

/** El acta de ejemplo como quedó: con las observaciones, falta la foto de la tarjeta. */
function actaDeEjemplo(tarjeta: boolean): Borrador {
  return {
    permisoFotos: true,
    permisoPerfil: true,
    fotos: {
      premio: { nombre: 'foto-premio.jpg', hora: ENTREGA_ESCENA.fotoPremio },
      ganador: { nombre: 'foto-entrega.jpg', hora: ENTREGA_ESCENA.fotoGanador },
      ...(tarjeta ? { tarjeta: ENTREGA_ESCENA.tarjeta } : {}),
    },
    firmas: { entrega: FIRMA_MUESTRA, recibe: { ...FIRMA_MUESTRA, hora: ENTREGA_ESCENA.firmaRecibe } },
    declaro: true,
    guardado: HORA_ESCENA,
  };
}

function borradorInicial(variante: string, escena: boolean, etapa: Etapa): Borrador | undefined {
  if (!escena) return undefined;
  const completa = actaDeEjemplo(true);
  if (etapa === 'registrada' || etapa === 'validada') return completa;
  if (etapa === 'observaciones') return actaDeEjemplo(false);
  const soloPremio = { premio: completa.fotos.premio };
  if (variante === 'acta') return { ...completa, permisoPerfil: false, fotos: {}, firmas: {}, declaro: false };
  if (variante === 'acta-fotos') return { ...completa, fotos: soloPremio, firmas: {}, declaro: false };
  if (variante === 'acta-firmas') return { ...completa, firmas: { entrega: FIRMA_MUESTRA }, declaro: false };
  if (variante === 'acta-faltan') return { ...completa, fotos: { ...soloPremio, ganador: completa.fotos.ganador }, firmas: { entrega: FIRMA_MUESTRA } };
  return variante === 'acta-declaracion' ? completa : undefined;
}

function Pantalla({
  d,
  variante,
  inicial,
  vista,
  premio,
  alCambiarEntrega,
  alConsultar,
}: {
  d: DatosEntrega;
  variante: string;
  inicial: Etapa;
  vista: 'lista' | 'vivienda' | 'entrega';
  /** El premio del combo que se está entregando. */
  premio: PremioDelCombo | undefined;
  alCambiarEntrega: (e: Entrega) => void;
  /** Vuelve a pedir la entrega. */
  alConsultar: () => void;
}) {
  const celular = useCelular();
  const { t: tr } = useIdioma();
  const repo = useRepositorio();
  const escena = repo.origen === 'ejemplo';
  const { rifa: completa, resultado, entrega, liquidacion, rifador, reglas, conversaciones, chat } = d;
  // En un combo, el acta y la cita son del premio que se está entregando.
  const rifa: Rifa = premio ? { ...completa, premio: { ...completa.premio, nombre: premio.nombre, categoria: premio.categoria, valor: premio.valor } } : completa;
  const combo = entrega.combo;
  const [etapa, setEtapa] = useState<Etapa>(inicial);
  const [acta, setActa] = useState({ paso: PASO_VARIANTE[variante] ?? 0, intento: variante === 'acta-faltan' });
  const { b, cambiar, borrar } = useBorrador(premio ? `${rifa.id}-${premio.id}` : rifa.id, borradorInicial(variante, escena, inicial));
  const representante = rifador.representante?.nombre ?? rifador.nombre;
  const [cita, setCita] = useState<Cita>(() => variante === 'pendiente-vacia' ? { fecha: '', hora: '', lugar: '', quien: '', telefono: '300' } : ({
    fecha: entrega.fecha ?? '',
    hora: escena ? ENTREGA_ESCENA.hora : (entrega.franja ?? ''),
    lugar: escena && !premio ? ESCENA.lugar : (entrega.lugar ?? ''),
    quien: entrega.quienEntrega || representante,
    telefono: escena ? ESCENA.telefono : (entrega.telefonoEntrega ?? ''),
  }));
  const [registrado, setRegistrado] = useState<string | null>(null);
  const [dia] = useState(() => diaDe(Date.now()));
  const [verActa, setVerActa] = useState(false);
  const [aviso, setAviso] = useState('');
  const [enviando, setEnviando] = useState(false);
  /** Quien ganó respondió con otra fecha o lugar: falta que la persona que rifa la acepte. */
  const [contrapropuesta, setContrapropuesta] = useState(!escena && entrega.acordada === false && entrega.propuestaPor === 'ganador');
  /** Acepta la fecha de quien ganó y solo falta decirle dónde y con quién. */
  const [aceptando, setAceptando] = useState(false);
  /** Desde dónde se abrió la propuesta: ahí lleva «Atrás» en celular. */
  const [desde, setDesde] = useState<Etapa | null>(null);
  const cerrarActa = useCallback(() => setVerActa(false), [setVerActa]);

  const g = resultado?.ganador;
  const ge = resultado?.ganadorEntrega;
  const ganador = ge?.nombreCompleto || g?.nombre || '';
  const corto = primerNombre(ganador);
  const verificada = ge ? ge.verificacionIdentidad === 'verificada' : Boolean(g?.verificado);
  const dibujo = dibujoCategoria(rifa.premio.categoria);
  const vehiculo = dibujo === 'motos' || dibujo === 'carros';
  const premioCorto = premio ? conArticulo(premio) : (dibujo && ARTICULO[dibujo]) || 'el premio';
  const volver = `/rifas/${encodeURIComponent(rifa.id)}/entrega`;
  const canal = rutaConversacion(conversaciones, (c) => c.tipo === 'canal' && c.rifaId === rifa.id);

  // En la escena, quien ganó responde la propuesta un momento después. Con el servidor falta ese aviso.
  const [espera, setEspera] = useState(false);
  useEffect(() => {
    if (!espera || etapa !== 'enviada') return;
    const t = setTimeout(() => {
      setEspera(false);
      setEtapa('confirmada');
      setAviso(`${corto} confirmó la entrega.`);
    }, 5000);
    return () => clearTimeout(t);
  }, [espera, etapa, corto]);

  const ir = (e: Etapa) => {
    setEtapa(e);
    window.scrollTo?.(0, 0);
  };

  /** Lo que hace el servidor en la coordinación. Si no lo acepta, se dice por qué y no se avanza. */
  const coordinar = async (accion: () => Promise<Entrega>, sigueEn: Etapa) => {
    setEnviando(true);
    try {
      await accion();
      setContrapropuesta(false);
      ir(sigueEn);
    } catch (e) {
      setAviso(e instanceof ErrorRepositorio && e.codigo !== 'red' ? motivoDe(e) : 'No pudimos enviarlo. Revisa tu conexión e intenta de nuevo.');
    } finally {
      setEnviando(false);
    }
  };

  const avisoApp = aviso ? <AvisoFlotante texto={aviso} alCerrar={() => setAviso('')} /> : null;
  const enCelular = (contenido: ReactNode, { capas, aire = 24 }: { capas?: ReactNode; aire?: 14 | 24 } = {}) => {
    const atras = etapa === 'pendiente' && desde ? () => (setDesde(null), ir(desde)) : premio ? volver : undefined;
    return (
      <MarcoRifaApp rifa={completa} tono={null} propio titulo={vista === 'lista' ? 'Entrega del combo' : premio ? premio.nombre : 'Entrega del premio'} aire={aire} {...(atras ? { atras } : {})} capas={<>{capas}{avisoApp}</>}>
        {contenido}
      </MarcoRifaApp>
    );
  };

  const envoltura = (contenido: ReactNode, capas?: ReactNode) => (
    <MarcoRifa
      rifa={completa}
      activa="entrega"
      tituloCelular={vista === 'lista' ? 'Entrega del combo' : 'Entrega del premio'}
      etapa={rifa.estado === 'Liquidada' ? 'terminada' : 'cerrada'}
      vendidos={resultado?.vendidosAlCierre ?? rifa.vendidos}
      canal={canal}
      capas={
        <>
          {capas}
          {aviso ? <AvisoFlotante texto={aviso} alCerrar={() => setAviso('')} /> : null}
        </>
      }
    >
      {premio && vista === 'entrega' ? <Migas className="rw-ec-migas" pasos={[{ texto: 'Entrega del combo', href: volver }, { texto: premio.nombre }]} /> : null}
      {contenido}
    </MarcoRifa>
  );

  // Las rifas viejas del ejemplo ya se entregaron, aunque no traigan el resultado: la app las muestra así.
  const yaEntregada = celular && escena && !resultado && !combo && etapa === 'validada';
  // Sin nadie verificado todavía no hay a quién entregarle.
  if (!yaEntregada && (!resultado || !resultado.vendido || !ganador || (!verificada && etapa === 'pendiente'))) {
    const esperaVerificacion = Boolean(resultado?.vendido && ganador);
    if (celular)
      return enCelular(
        <EstadoApp
          nivel={1}
          icono={esperaVerificacion ? 'verificado' : 'premio'}
          titulo={esperaVerificacion ? 'Falta verificar a quien ganó' : 'La entrega empieza después del sorteo'}
          texto={esperaVerificacion ? 'Clover está verificando su identidad. Podrás coordinar la entrega cuando termine.' : 'Cuando alguien gane y Clover verifique su identidad, aquí coordinas la entrega.'}
          acciones={<Boton variante="secundario" bloque onClick={alConsultar}>{tr('Volver a consultar')}</Boton>}
        />,
      );
    return envoltura(
      <EstadoCentrado
        icono={esperaVerificacion ? 'verificado' : 'premio'}
        nivel={2}
        titulo={esperaVerificacion ? 'Falta verificar al ganador' : 'La entrega empieza después del sorteo'}
        texto={
          esperaVerificacion
            ? `${ge?.verificacionTexto || 'Clover está verificando su identidad'}. Podrás coordinar la entrega cuando termine.`
            : 'Cuando haya ganador y Clover verifique su identidad, aquí coordinas la entrega y haces el acta.'
        }
        acciones={
          <Boton href={`/rifas/${encodeURIComponent(rifa.id)}/sorteo`} comoEnlace={Link}>
            Ver el sorteo
          </Boton>
        }
      />,
    );
  }

  const quien = { nombre: ganador, ciudad: ge?.ciudad || g?.ciudad || 'Ciudad por confirmar', chat };
  const boleto = resultado ? numeroBoleto(resultado.boletoGanador, tamanoDe(rifa.boletos, reglas.tamanos).cifras) : '';
  if (celular && vista === 'lista') return enCelular(<ListaEntregasCelular rifa={completa} entrega={entrega} quien={quien} boleto={boleto} hoy={escena ? completa.fechaSorteo : dia} />);
  if (celular && vista === 'vivienda' && premio)
    return enCelular(
      <EntregaViviendaCelular
        rifa={completa}
        premio={premio}
        entrega={entrega}
        quien={quien}
        escena={escena}
        hoy={escena ? completa.fechaSorteo : dia}
        dialogo={variante === 'paso'}
        alCambiar={(e) => {
          alCambiarEntrega(e);
          setAviso('Guardado.');
        }}
      />,
    );
  const pagado = escena ? undefined : liquidacion?.linea.find((l) => l.estado === 'Transferido')?.fecha;
  if (vista === 'lista' && resultado) return envoltura(<ListaEntregas rifa={completa} entrega={entrega} resultado={resultado} reglas={reglas} quien={quien} escena={escena} pago={liquidacion?.devuelto ? { texto: 'El banco la devolvió', estado: 'observacion' } : pagado ? { texto: `Transferido el ${formatearFecha(pagado)}`, estado: 'hecho' } : undefined} />);
  if (vista === 'vivienda' && premio) {
    return envoltura(
      <EntregaVivienda
        rifa={completa}
        premio={premio}
        entrega={entrega}
        quien={quien}
        escena={escena}
        dialogo={variante === 'paso'}
        alCambiar={(e) => {
          alCambiarEntrega(e);
          setAviso('Guardado.');
        }}
      />,
    );
  }

  const conEscena = escena && !ge;
  /** La app abre los premios de un combo con la vista del servidor, también en el ejemplo. */
  const propia = escena && !premio;
  const ciudad = ge?.ciudad || g?.ciudad || 'Ciudad por confirmar';
  const vence = (premio?.vence ?? (escena ? undefined : d.entrega.vence))?.slice(0, 10);
  // El plazo corre desde que Clover verifica a quien ganó, no desde el sorteo.
  const dias = reglas.plazoEntregaDias;
  const limitePlan = vence ?? (dias !== undefined ? sumarDias(rifa.fechaSorteo, dias) : undefined);
  // Con el plazo vencido todavía se puede entregar: el servidor recibe una fecha cercana y ahí ya no hay tope que mostrar.
  const vencio = !escena && limitePlan && dia > limitePlan ? limitePlan : undefined;
  const limite = vencio ? undefined : limitePlan;
  const plazoHabiles = textoPlazoDeclaracion(reglas);
  // Con el servidor el acta lleva el día en que se firma, que puede no ser el de la cita.
  const delActa = !escena && (etapa === 'acta' || registrado) ? dia : cita.fecha;
  const fecha = delActa ? formatearFecha(delActa) : '';
  const plazo = !plazoHabiles ? '' : conEscena && cita.fecha ? `hasta el ${formatearFecha(sumarHabiles(cita.fecha, reglas.plazoDeclaracionDiasHabiles ?? 0))}` : `hasta ${plazoHabiles} después del acta`;
  const partesLugar = cita.lugar.split(',').map((x) => x.trim()).filter(Boolean);
  const t: TextosActa = {
    corto,
    ganador,
    documento: conEscena ? `C.C. terminada en ${RESULTADO_ESCENA.cedulaTermina}` : undefined,
    entrega: cita.quien || representante,
    empresa: rifador.nombre,
    nit: rifador.nit ? `NIT ${rifador.nit}` : '',
    premioCorto,
    premio: rifa.premio.nombre,
    vehiculo,
    serial: conEscena && vehiculo ? ESCENA.chasis : undefined,
    rifaId: rifa.id,
    nivel: rifa.autorizacion ? `5 garantías · ${rifa.autorizacion}` : 'Verificada por Clover',
    fecha,
    ciudad: partesLugar[partesLugar.length - 1] ?? '',
    plazo,
  };

  const registrar = async () => {
    if (!escena) {
      const firma = async (f: FirmaActa | undefined, nombre: string) => (f ? (await repo.subirArchivo('foto_entrega', await firmaComoImagen(f.trazos), nombre)).referencia : undefined);
      const [entregaRef, recibeRef] = [await firma(b.firmas.entrega, 'firma-entrega.png'), await firma(b.firmas.recibe, 'firma-recibe.png')];
      const serial = rifa.evidencias.find((x) => x.id === 'serial')?.datos;
      const numero = serial?.vin ?? serial?.serial ?? serial?.imei;
      await repo.registrarActa(rifa.id, {
        ...(b.codigo ? { codigo: b.codigo.trim() } : {}),
        ...(cita.lugar ? { lugar: cita.lugar } : {}),
        ...(numero ? { serial: String(numero) } : {}),
        ...(b.fotos.premio?.referencia ? { fotoPremioRef: b.fotos.premio.referencia } : {}),
        ...(b.permisoFotos && b.fotos.ganador?.referencia ? { fotoConGanadorRef: b.fotos.ganador.referencia } : {}),
        ...(b.fotos.tarjeta?.referencia ? { tarjetaPropiedadRef: b.fotos.tarjeta.referencia } : {}),
        ...(entregaRef ? { firmaEntregaRef: entregaRef } : {}),
        ...(recibeRef ? { firmaRecibeRef: recibeRef } : {}),
        autorizaFotos: b.permisoFotos,
        autorizaPublicar: b.permisoPerfil,
        aceptaDeclaracion: b.declaro,
        cedulaVistaEnPersona: !!b.cedulaVista,
      }, premio?.id);
      // El acta ya quedó: si la declaración de quien ganó no sube, se puede volver a subir desde la pantalla.
      if (b.declaracionGanador?.referencia) await repo.guardarDeclaracionGanador(rifa.id, b.declaracionGanador.referencia, premio?.id).catch(() => undefined);
      setAviso('');
      setRegistrado(ahoraEnColombia());
      borrar();
      ir('registrada');
      return;
    }
    const archivos = [b.fotos.premio, b.fotos.ganador, b.fotos.tarjeta].flatMap((a) => (a ? [a.nombre] : []));
    if (premio) await repo.registrarActa(rifa.id, { lugar: cita.lugar, aceptaDeclaracion: b.declaro }, premio.id);
    else await repo.registrarEntrega(rifa.id, {
      fecha: cita.fecha,
      lugar: cita.lugar,
      acta: archivos.join(' · '),
      declaracion: `Firmada por ${t.entrega}${b.declaracionGanador ? ` · ${b.declaracionGanador.nombre}` : ''}`,
    });
    setAviso('');
    setRegistrado(ahoraEnColombia());
    borrar();
    ir('registrada');
  };

  if (etapa === 'acta') {
    return <Acta t={t} b={b} cambiar={cambiar} pasoInicial={acta.paso} intentoInicial={acta.intento} servidor={celular ? (propia ? undefined : { pideCodigo: !escena && entrega.pideCodigo !== false, exigePapel: entrega.exigeTarjetaPropiedad !== false, declaracionLista: Boolean(entrega.declaracion) }) : escena ? undefined : { pideCodigo: entrega.pideCodigo !== false, exigePapel: entrega.exigeTarjetaPropiedad !== false, declaracionLista: !!entrega.declaracion }} alSalir={() => ir(inicial === 'observaciones' ? 'observaciones' : 'confirmada')} alRegistrar={registrar} />;
  }

  // ---------------------------------------------------------------- piezas de la página

  const persona = (
    <>
      <section className="rw-persona" aria-label="Quién ganó">
        <Avatar nombre={ganador} tamano={72} decorativo />
        <div>
          <h3>{ganador}</h3>
          <p>{enTrozos([t.documento, ciudad])}</p>
          <p>{enTrozos([`Boleto ${boleto}`, conEscena ? RESULTADO_ESCENA.celularGanador : undefined])}</p>
          {entrega.direccionGanador ? <p>{entrega.direccionGanador}</p> : null}
        </div>
        <Link className="cl-btn-icono cl-btn-icono--tinta" aria-label={`Escribirle a ${corto}`} href={chat}>
          <Icono nombre="mensajes" />
        </Link>
      </section>
      <p className="rw-nota rw-aire-12">Usa estos datos solo para la entrega del premio.</p>
    </>
  );

  const elPremio = premio ? conArticulo(premio) : 'el premio';
  const personaApp = ganador ? (
    <PersonaApp
      nombre={ganador}
      corto={corto}
      chat={chat}
      lineas={
        conEscena && propia
          ? [`${t.documento} · ${ciudad}`, `Boleto ${boleto} · ${RESULTADO_ESCENA.celularGanador}`, g?.verificado ? `Identidad verificada el ${formatearFecha(g.verificado)}` : undefined]
          : [`Boleto ${boleto} · ${ciudad}`, ge?.verificacionTexto || undefined, entrega.direccionGanador]
      }
    />
  ) : null;
  const barraApp = <BarraPasosApp actual={ACTUAL[etapa]} nombres={PASOS} />;
  /** El calendario, que la propuesta abre en su hoja. */
  const franjas = escena ? [] : (entrega.franjas ?? []);

  const sigue = (
    <section aria-label="Lo que sigue">
      <h2 className="rw-h2">Lo que sigue</h2>
      <Filas>
        {limite && dias !== undefined ? <Fila icono="reloj" titulo={`Tienes hasta el ${formatearFecha(limite)}`} detalle={`${plural(dias, 'día', 'días')} desde que Clover verificó a quien ganó`} /> : null}
        {vencio && etapa !== 'registrada' ? <Fila icono="alerta" titulo={`Tenías hasta el ${formatearFecha(vencio)}`} detalle="Entrégalo cuanto antes" /> : null}
        <Fila icono="candado" titulo="La plata sigue guardada" detalle={combo ? `Sale cuando estén los ${combo.total}` : 'Se libera cuando Clover valide el acta'} {...(etapa === 'registrada' ? { href: `/rifas/${encodeURIComponent(rifa.id)}/liquidacion` } : {})} />
      </Filas>
    </section>
  );

  const barra = (
    <div className="rw-tramos">
      <div role="progressbar" aria-label="Avance de la entrega" aria-valuemin={1} aria-valuemax={4} aria-valuenow={ACTUAL[etapa]} aria-valuetext={`Paso ${ACTUAL[etapa]} de 4: ${PASOS[ACTUAL[etapa] - 1]}`}>
        {PASOS.map((p, i) => (
          <i key={p} className={i < ACTUAL[etapa] ? 'is-hecho' : undefined} />
        ))}
      </div>
      <p>
        {PASOS[ACTUAL[etapa] - 1]} · paso {ACTUAL[etapa]} de 4
      </p>
    </div>
  );

  const pagina = (principal: ReactNode, lateral: ReactNode, capas?: ReactNode) =>
    envoltura(
      <div className="rw-dos rw-dos--ancho">
        <div className="rw-dos__principal">
          {barra}
          {principal}
        </div>
        {lateral ? <div className="rw-dos__lateral">{lateral}</div> : null}
      </div>,
      capas,
    );

  if (etapa === 'pendiente') {
    // Con la API, la identidad verificada trae su fecha; hoy es el reloj real.
    const hoy = conEscena ? g?.verificado || rifa.fechaSorteo : dia;
    const propuesta = (
      <Propuesta
        elPremio={elPremio}
        personaApp={personaApp}
        franjas={franjas}
        escena={propia}
        {...(!aceptando && !escena && entrega.puedeProponer === false && entrega.ayuda ? { bloqueo: entrega.ayuda } : {})}
        corto={corto}
        premioCorto={premioCorto}
        persona={persona}
        inicial={{ ...cita, lugar: cita.lugar || entrega.direccionGanador || '', hora: celular && franjas.length ? cita.hora : normalizarHora(cita.hora.split('-')[0] ?? '') }}
        hoy={hoy}
        enviando={enviando}
        {...(aceptando ? { aceptar: citaCorta(cita.fecha, cita.hora) } : {})}
        {...(limite && dias !== undefined ? { limite, dias, incluido: !escena } : {})}
        {...(vencio ? { vencio: `Se venció el plazo. Todavía puedes entregarlo tú. Si ${corto} lo pide, lo entrega ${quienResponde(completa)} y te cobra lo que cueste.`, vencioApp: `Se venció el plazo el ${formatearFecha(vencio)}. Todavía puedes entregarlo tú. Si ${corto} lo pide, lo entrega ${quienResponde(completa)} y te cobra lo que cueste.` } : {})}
        alEnviar={(c) => {
          setCita(aceptando ? { ...c, hora: cita.hora } : c);
          if (aceptando) {
            void coordinar(() => repo.aceptarEntrega(rifa.id, premio?.id, { lugar: c.lugar, quienEntrega: c.quien, telefono: c.telefono.replace(/\D/g, '') }), 'confirmada');
            return;
          }
          if (!escena) {
            void coordinar(() => repo.proponerEntrega(rifa.id, { fecha: c.fecha, ...(franjas.includes(c.hora) ? { franja: c.hora } : { hora: c.hora }), lugar: c.lugar, quienEntrega: c.quien, telefono: c.telefono.replace(/\D/g, '') }, premio?.id), 'enviada');
            return;
          }
          if (premio) void repo.proponerEntrega(rifa.id, { fecha: c.fecha, franja: c.hora, lugar: c.lugar, quienEntrega: c.quien, telefono: c.telefono.replace(/\D/g, '') }, premio.id).catch(() => undefined);
          setEspera(true);
          ir('enviada');
        }}
      />
    );
    return celular ? enCelular(<>{barraApp}{propuesta}</>) : pagina(propuesta, sigue);
  }

  if (etapa === 'enviada' || etapa === 'confirmada') {
    const lista = etapa === 'confirmada';
    const empezar = () => {
      setActa({ paso: 0, intento: false });
      ir('acta');
    };
    const cambiarCita = () => {
      setAceptando(false);
      setDesde(etapa);
      ir('pendiente');
    };
    const aceptar = () => {
      if (entrega.faltaParaAceptar) {
        setAceptando(true);
        setDesde(etapa);
        ir('pendiente');
      } else void coordinar(() => repo.aceptarEntrega(rifa.id, premio?.id), 'confirmada');
    };
    if (celular) {
      // El servidor abre el acta el día de la cita: el botón apagado dice desde cuándo.
      const cerrada = !propia && entrega.puedeRegistrarActa === false;
      return enCelular(
        <>
          {barraApp}
          <CoordinadaCelular
            momento={lista ? 'confirmada' : contrapropuesta ? 'contrapropuesta' : 'enviada'}
            corto={corto}
            elPremio={elPremio}
            persona={personaApp}
            cifra={citaCorta(cita.fecha, escena ? cita.hora : horaCorta(cita.hora))}
            lugar={cita.lugar}
            quien={contrapropuesta && !cita.lugar ? '' : cita.quien}
            comentario={entrega.comentarioGanador}
            limite={propia ? undefined : limitePlan}
            ayuda={cerrada ? entrega.ayuda : undefined}
            acta={{ texto: cerrada && cita.fecha > dia ? `El acta se abre el ${formatearFecha(cita.fecha)}` : !escena && b.guardado ? 'Seguir con el acta' : 'Empezar el acta', abierta: !cerrada, alEmpezar: empezar }}
            alAceptar={aceptar}
            alCambiar={(lista && propia) || (!propia && entrega.puedeProponer === false) ? undefined : cambiarCita}
            enviando={enviando}
          />
        </>,
      );
    }
    return pagina(
      <>
        <h2 className="rw-titulo">{lista ? (!escena && entrega.propuestaPor === 'ganador' ? `Cita acordada con ${corto}` : `${corto} confirmó`) : contrapropuesta ? `${corto} te propone ${entrega.faltaParaAceptar ? 'una' : 'otra'} cita` : `Esperamos a ${corto}`}</h2>
        <p className="rw-titulo__apoyo">{lista ? `Lleva ${premioCorto}, los papeles y tu celular con batería.` : contrapropuesta ? 'Acéptala o cambia la propuesta.' : 'Te avisamos cuando confirme o te proponga otra hora.'}</p>
        <Bloque tono="menta" className="rw-aire-16" aria-label="La cita">
          <div className="rw-cita">
            <span>{lista ? 'Se ven el' : contrapropuesta ? 'Te propone' : 'Le propusiste'}</span>
            <b>{citaCorta(cita.fecha, cita.hora)}</b>
            {cita.lugar ? <span>{cita.lugar}</span> : null}
            {contrapropuesta && !cita.lugar ? null : <span>Entrega {cita.quien}</span>}
            {contrapropuesta && !lista && entrega.comentarioGanador ? <span>«{entrega.comentarioGanador}»</span> : null}
          </div>
        </Bloque>
        <div className="rw-aire-12">{persona}</div>
        <Acciones>
          {lista ? (
            <Boton
              variante="compra"
              onClick={empezar}
            >
              Empezar el acta
            </Boton>
          ) : (
            <>
              <Boton variante="secundario" onClick={cambiarCita}>
                Cambiar la propuesta
              </Boton>
              {contrapropuesta ? (
                <Boton cargando={enviando} onClick={aceptar}>
                  Aceptar
                </Boton>
              ) : null}
            </>
          )}
        </Acciones>
      </>,
      <>
        {lista ? (
          <section aria-label="Ese día" className="rw-ese-dia">
            <h2 className="rw-h2">Ese día</h2>
            <LineaPasos
              etiqueta="Ese día"
              pasos={[
                { titulo: 'Pide permiso y toma las fotos', estado: 'actual' },
                { titulo: 'Firman los dos', estado: 'pendiente' },
                { titulo: 'Registras la entrega', detalle: 'Antes de irte', estado: 'pendiente' },
              ]}
            />
          </section>
        ) : null}
        {sigue}
      </>,
    );
  }

  // ---------------------------------------------------------------- registrada, con observaciones o validada
  const cuando = registrado ? fechaYHora(registrado).split(' · ')[1] : conEscena ? ESCENA.acta : '';
  const fotos = Object.values(b.fotos).filter(Boolean).length + (etapa === 'observaciones' ? 1 : 0);
  const firmas = Object.values(b.firmas).length;
  const validado = premio ? premio.validada?.slice(0, 10) : liquidacion?.linea.find((l) => l.estado === 'Aprobado')?.fecha;
  const faltanOtros = Boolean(premio && combo && combo.entregados < combo.total);
  const recibida = b.declaracionGanador ? `${b.declaracionGanador.nombre} · ${b.declaracionGanador.hora}` : conEscena && !registrado ? `Recibida ${fecha} · ${ENTREGA_ESCENA.declaracionGanador}` : !escena && entrega.declaracion ? entrega.declaracion : '';
  const declaraciones = [
    { concepto: 'Tu declaración', valor: entrega.declaracion && escena && !registrado && !conEscena ? entrega.declaracion : `Firmada ${fecha}${cuando ? ` · ${cuando}` : ''}` },
    { concepto: `Declaración de ${corto}`, valor: recibida || 'Pendiente' },
  ];
  const bajarActa = async () => {
    const r = await descargar(repo, { clave: 'acta_entrega', rifaId: rifa.id, ...(premio ? { premioId: premio.id } : {}) }, () => bajarPdf(`acta-${rifa.id}${premio ? `-${nombreCorto(premio)}` : ''}.pdf`, {
      titulo: 'Acta de entrega del premio',
      renglones: [
        ['Premio', t.premio],
        ...(t.serial ? [['Chasis', t.serial] as const] : []),
        ['Rifa', `${rifa.titulo} · ${rifa.id}`],
        ['Nivel', t.nivel],
        ['Boleto ganador', boleto],
        ['Recibió', [ganador, t.documento].filter(Boolean).join(' · ')],
        ['Entregó', [t.entrega, t.empresa].filter((x, i, l) => l.indexOf(x) === i).join(' · ')],
        ['Fecha', `${fecha}${cuando ? ` · ${cuando}` : ''}`],
        ['Lugar', cita.lugar],
        ['Fotos y firmas', `${plural(fotos, 'foto', 'fotos')} · ${plural(firmas, 'firma', 'firmas')}`],
        ...declaraciones.map((x) => [x.concepto, x.valor] as const),
        '',
        textoDeclaracion(t),
      ],
    }));
    setAviso(r.ok ? 'Acta descargada.' : r.mensaje);
  };

  /** La declaración de quien ganó, que también se puede subir después del acta. */
  const guardarDeclaracion = (a: ArchivoActa | undefined) => {
    if (escena || !a?.referencia) return cambiar({ declaracionGanador: a });
    void repo.guardarDeclaracionGanador(rifa.id, a.referencia, premio?.id).then(
      () => cambiar({ declaracionGanador: a }),
      (e: unknown) => setAviso(e instanceof Error ? e.message : 'No pudimos guardar la declaración. Intenta de nuevo.'),
    );
  };

  if (celular) {
    const revision = reglas.revisionActaDiasHabiles ?? (conEscena ? ESCENA.diasRevision : undefined);
    const quienEntrego = escena ? (premio ? entrega.quienEntrega : representante) : entrega.quienEntrega;
    return enCelular(
      <>
        {barraApp}
        <CerradaCelular
          etapa={etapa}
          enGrande={conEscena && !premio}
          texto={
            etapa === 'validada'
              ? conEscena && !premio
                ? `Clover validó el acta${validado ? ` el ${formatearFecha(validado)}` : ''}. Ya estamos preparando tu desembolso.`
                : 'Clover validó el acta.'
              : revision ? `Te avisamos en máximo ${plural(revision, 'día hábil', 'días hábiles')}.` : 'Te avisamos apenas termine.'
          }
          destino={premio ? { texto: 'Ver los otros premios', href: volver } : { texto: 'Ver la liquidación', href: `/rifas/${encodeURIComponent(rifa.id)}/liquidacion` }}
          observacion={{
            titulo: conEscena ? 'Corrige una foto' : 'Corrige el acta',
            texto: conEscena ? `En la ${papelTexto(t).toLowerCase()} no se alcanza a leer el nombre de ${corto}.` : (entrega.correccion ?? 'Clover revisó tu acta y pide un cambio. Mira el mensaje que te enviamos.'),
            pie: conEscena && cita.fecha ? `Equipo de Clover · ${formatearFecha(sumarDias(cita.fecha, 1))} · ${ESCENA.observacion}` : undefined,
          }}
          perfil={etapa === 'validada' && b.permisoPerfil ? <MostrarEnPerfil celular apoyo={`Sale ${elPremio}, sin el nombre de ${corto || 'quien ganó'}`} /> : undefined}
          filas={[
            { concepto: 'Premio', valor: t.premio },
            ...(ganador ? [{ concepto: 'Recibió', valor: ganador }] : []),
            ...(quienEntrego ? [{ concepto: 'Entregó', valor: quienEntrego }] : []),
            ...(fecha ? [{ concepto: 'Fecha', valor: `${fecha}${cuando ? ` · ${cuando}` : ''}`, ...(!escena && cita.lugar ? { detalle: cita.lugar } : {}) }] : []),
          ]}
          {...(firmas ? { fotosYFirmas: <GrupoApp><FilaApp icono="firma" titulo="Fotos y firmas" detalle={`${plural(fotos, 'foto', 'fotos')} · ${plural(firmas, 'firma', 'firmas')}`} alTocar={() => setVerActa(true)} /></GrupoApp> } : {})}
          bajar={<Boton variante="secundario" bloque icono="descargar" onClick={() => void bajarActa()}>{tr('Descargar el acta')}</Boton>}
          {...(!escena && !entrega.declaracion && etapa !== 'observaciones' ? { declaracion: <DeclaracionApp corto={corto} plazo={plazo} archivo={b.declaracionGanador} alCambiar={guardarDeclaracion} /> } : {})}
          persona={personaApp}
          alCorregir={() => {
            setActa({ paso: 1, intento: true });
            ir('acta');
          }}
        />
      </>,
      { aire: 14, capas: verActa ? <ActaVistaApp t={t} b={b} declaraciones={declaraciones.map((x) => ({ ...x, valor: x.valor.replace(/^(Firmada|Recibida) /, '') }))} alCerrar={cerrarActa} /> : null },
    );
  }

  return pagina(
    <>
      {etapa === 'registrada' ? (
        <Bloque tono="menta" role="status">
          <h2 className="rw-bloque-t">Clover está revisando tu acta</h2>
          <p className="rw-bloque-p">Te avisamos en {reglas.revisionActaDiasHabiles ? `máximo ${plural(reglas.revisionActaDiasHabiles, 'día hábil', 'días hábiles')}` : '1 a 2 días hábiles'}.</p>
        </Bloque>
      ) : etapa === 'validada' ? (
        <Bloque tono="trebol" className="rw-validada">
          <h2 className="rw-bloque-t">Premio entregado</h2>
          <p className="rw-bloque-p">Clover validó el acta{validado ? ` el ${formatearFecha(validado)}` : ''}. {faltanOtros ? `Cuando estén los ${combo?.total ?? 0}, te enviamos la plata.` : pagado ? `Te transferimos ${formatearPesos(liquidacion?.desembolso ?? 0)} el ${formatearFecha(pagado)}.` : 'Ya estamos preparando tu desembolso.'}</p>
          <Boton bloque className="rw-aire-16" href={faltanOtros ? volver : `/rifas/${encodeURIComponent(rifa.id)}/liquidacion`} comoEnlace={Link}>
            {faltanOtros ? 'Ver los otros premios' : 'Ver la liquidación'}
          </Boton>
        </Bloque>
      ) : (
        <section className="rw-filas rw-filas--suelta" role="alert">
          <h2 className="rw-corrige">
            <Icono nombre="alerta" />
            {conEscena ? 'Corrige una foto' : 'Corrige el acta'}
          </h2>
          <p>{conEscena ? `En la ${papelTexto(t).toLowerCase()} no se alcanza a leer el nombre de ${corto}.` : (entrega.correccion ?? 'Clover revisó tu acta y pide un cambio. Mira el mensaje que te enviamos.')}</p>
          <p className="rw-nota rw-aire-8">Equipo de Clover{conEscena && cita.fecha ? ` · ${formatearFecha(sumarDias(cita.fecha, 1))} · ${ESCENA.observacion}` : ''}</p>
        </section>
      )}
      {etapa === 'validada' && b.permisoPerfil ? <MostrarEnPerfil apoyo={`Sale ${premioCorto}, sin el nombre de ${corto}`} /> : null}
      <Datos
        className="rw-filas rw-aire-12"
        filas={[
          { concepto: 'Premio', valor: t.premio },
          { concepto: 'Recibió', valor: ganador },
          { concepto: 'Entregó', valor: t.entrega },
          { concepto: 'Fecha', valor: `${fecha}${cuando ? ` · ${cuando}` : ''}` },
          {
            concepto: 'Fotos y firmas',
            valor: firmas ? (
              <button type="button" className="rw-dato-boton" onClick={() => setVerActa(true)}>
                {plural(fotos, 'foto', 'fotos')} · {plural(firmas, 'firma', 'firmas')}
              </button>
            ) : (
              'En el acta'
            ),
          },
          ...(etapa === 'validada' || recibida ? [] : [{ concepto: `Declaración de ${corto}`, valor: 'Pendiente', apoyo: plazo ? mayuscula(plazo) : undefined }]),
        ]}
      />
      {etapa === 'registrada' && !recibida ? <SubirPdf etiqueta={`Declaración de ${corto} en PDF`} proposito="declaracion_jurada" archivo={b.declaracionGanador} alCambiar={guardarDeclaracion} /> : null}
      <Boton className="rw-aire-12" variante="secundario" bloque icono="descargar" onClick={() => void bajarActa()}>
        Descargar el acta
      </Boton>
      {etapa === 'observaciones' ? (
        <Acciones>
          <Boton
            variante="compra"
            onClick={() => {
              setActa({ paso: 1, intento: true });
              ir('acta');
            }}
          >
            Corregir el acta
          </Boton>
        </Acciones>
      ) : null}
    </>,
    etapa === 'validada' ? null : sigue,
    <DialogoActa abierto={verActa} alCerrar={cerrarActa} t={t} b={b} declaraciones={declaraciones} />,
  );
}

/** «C.C. terminada en 4821 · Medellín»: si no cabe, se parte en el punto y no en la mitad de un dato. */
function enTrozos(partes: (string | undefined)[]): ReactNode {
  const hay = partes.filter(Boolean);
  return hay.map((x, i) => (
    <Fragment key={x}>
      <span className="rw-junto">{x}</span>
      {i < hay.length - 1 ? <span className="rw-punto"> · </span> : null}
    </Fragment>
  ));
}

const mayuscula = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

/** Las fotos de la entrega en el perfil público. Falta guardarlo en el servidor: hoy queda en esta pantalla. */
function MostrarEnPerfil({ apoyo, celular }: { apoyo: string; celular?: boolean }) {
  const [activo, setActivo] = useState(true);
  if (celular) return <InterruptorApp titulo="Mostrar en mi perfil" detalle={apoyo} activo={activo} alCambiar={setActivo} />;
  return (
    <div className="rw-interruptor rw-aire-12">
      <Interruptor etiqueta="Mostrar en mi perfil" activo={activo} alCambiar={setActivo} aria-describedby="r16-perfil-apoyo" />
      <small id="r16-perfil-apoyo">{apoyo}</small>
    </div>
  );
}

// ---------------------------------------------------------------- la propuesta

function Propuesta({
  corto,
  premioCorto,
  elPremio,
  persona,
  personaApp,
  franjas,
  escena,
  bloqueo,
  vencioApp,
  inicial,
  hoy,
  limite,
  incluido,
  vencio,
  dias,
  enviando = false,
  aceptar,
  alEnviar,
}: {
  corto: string;
  premioCorto: string;
  /** Cómo lo dice la app. */
  elPremio: string;
  persona: ReactNode;
  personaApp: ReactNode;
  /** Las horas que recibe el servidor: en celular se escoge una. */
  franjas: readonly string[];
  escena: boolean;
  /** Por qué el servidor todavía no recibe la propuesta. */
  bloqueo?: string;
  vencioApp?: string;
  inicial: Cita;
  hoy: string;
  limite?: string;
  /** Con el servidor el último día del plazo todavía sirve. */
  incluido?: boolean;
  /** El aviso de que ya pasó el plazo. */
  vencio?: string;
  dias?: number;
  enviando?: boolean;
  /** La cita que propuso quien ganó: la fecha ya está y solo se pide dónde y con quién. */
  aceptar?: string;
  alEnviar: (c: Cita) => void;
}) {
  const celular = useCelular();
  const conFranjas = celular && franjas.length > 0;
  const tope = limite && incluido ? sumarDias(limite, 1) : limite;
  const [f, setF] = useState({ ...inicial, fecha: inicial.fecha ? formatearFecha(inicial.fecha) : '' });
  const [errores, setErrores] = useState<Partial<Record<keyof Cita, string>>>({});
  const [calendario, setCalendario] = useState(false);
  const cerrar = useCallback(() => setCalendario(false), []);
  const cambiar = (k: keyof Cita, normalizar?: (v: string) => string) => (v: string) => {
    setF((x) => ({ ...x, [k]: normalizar ? normalizar(v) : v }));
    setErrores((x) => ({ ...x, [k]: '' }));
  };
  const conError = (k: keyof Cita) => (errores[k] ? { error: errores[k] } : {});
  const enviar = () => {
    const e: typeof errores = {};
    const iso = fechaDeTexto(f.fecha);
    const hora = conFranjas ? (franjas.includes(f.hora) ? f.hora : null) : horaDeTexto(f.hora);
    const lugar = f.lugar.trim();
    // Al aceptar, el día y la hora son los de quien ganó: no se escriben aquí.
    if (!aceptar) {
      if (!f.fecha.trim()) e.fecha = 'Elige la fecha.';
      else if (!iso) e.fecha = 'Esa fecha no existe. Escríbela así: dd/mm/aaaa.';
      else if (iso < hoy) e.fecha = 'Elige una fecha a partir de hoy.';
      else if (tope && iso >= tope) e.fecha = `La fecha debe ser antes del ${formatearFecha(tope)}.`;
      if (!f.hora.trim()) e.hora = 'Elige la hora.';
      else if (!hora) e.hora = conFranjas ? 'Elige una hora.' : 'Escribe la hora así: hh:mm.';
    }
    if (!lugar) e.lugar = 'Escribe el lugar.';
    else if (lugar.length < 10 || !lugar.includes(',') || !lugar.split(',').pop()?.trim()) e.lugar = 'Escribe la dirección completa, con ciudad.';
    if (f.quien.trim().length < 3) e.quien = 'Escribe quién entrega.';
    if (f.telefono.replace(/\D/g, '').length !== 10) e.telefono = 'El teléfono tiene 10 números.';
    setErrores(e);
    if (Object.keys(e).length === 0) alEnviar({ ...f, fecha: iso ?? inicial.fecha, hora: hora ?? inicial.hora, lugar, quien: f.quien.trim() });
  };
  const elegida = fechaDeTexto(f.fecha);
  const calendarioDe = (titulo: string) => (
    <Calendario
      etiqueta={titulo}
      {...(elegida ? { valor: elegida } : {})}
      minimo={hoy}
      {...(tope ? { maximo: sumarDias(tope, -1) } : {})}
      alElegir={(x) => {
        cambiar('fecha')(formatearFecha(x));
        setCalendario(false);
      }}
    />
  );
  if (celular)
    return (
      <>
        <PropuestaCelular
          corto={corto}
          elPremio={elPremio}
          persona={personaApp}
          f={f}
          errores={errores}
          cambiar={cambiar}
          normalizar={{ fecha: normalizarFecha, hora: normalizarHora }}
          abrirCalendario={() => setCalendario(true)}
          enviar={enviar}
          enviando={enviando}
          aceptar={aceptar}
          limite={limite}
          dias={dias}
          escena={escena}
          vencio={vencioApp}
          franjas={franjas}
          bloqueo={bloqueo}
        />
        {calendario ? <HojaApp titulo="Fecha" alCerrar={cerrar}><div className="rwa-calendario">{calendarioDe('Días para la entrega')}</div></HojaApp> : null}
      </>
    );
  return (
    <>
      <h2 className="rw-titulo">Coordina con {corto}</h2>
      <p className="rw-titulo__apoyo">{aceptar ? `Se ven el ${aceptar}. Dile dónde y quién le entrega ${premioCorto}.` : `Propón cuándo y dónde le entregas ${premioCorto}.`}</p>
      {vencio ? (
        <div className="rw-c-tarjeta rw-ec-aviso rw-aire-16">
          <Icono nombre="alerta" tamano={20} />
          <p>{vencio}</p>
        </div>
      ) : null}
      <div className="rw-aire-16">{persona}</div>
      <form
        className="rw-form"
        aria-label="Datos de la entrega"
        noValidate
        onSubmit={(ev) => {
          ev.preventDefault();
          enviar();
        }}
      >
        {aceptar ? null : (
          <div>
            <div className="rw-form__dos">
              <Campo etiqueta="Fecha" {...conError('fecha')}>
                <Entrada
                  valor={f.fecha}
                  alCambiar={cambiar('fecha', normalizarFecha)}
                  inputMode="numeric"
                  placeholder="dd/mm/aaaa"
                  autoComplete="off"
                  final={
                    <button type="button" className="rw-entrada-boton" aria-label="Abrir el calendario" onClick={() => setCalendario(true)}>
                      <Icono nombre="fecha" tamano={20} />
                    </button>
                  }
                />
              </Campo>
              <Campo etiqueta="Hora" {...conError('hora')}>
                <Entrada valor={f.hora} alCambiar={cambiar('hora', normalizarHora)} inputMode="numeric" placeholder="hh:mm" autoComplete="off" iconoFinal="reloj" />
              </Campo>
            </div>
            {limite && dias !== undefined ? (
              <p className="rw-form__ayuda">
                {incluido ? 'Hasta el' : 'Antes del'} {formatearFecha(limite)}, {plural(dias, 'día', 'días')} desde que Clover verificó a quien ganó.
              </p>
            ) : null}
          </div>
        )}
        <Campo etiqueta="Lugar" {...conError('lugar')}>
          <Entrada valor={f.lugar} alCambiar={cambiar('lugar')} placeholder="Dirección y ciudad" autoComplete="off" />
        </Campo>
        <Campo etiqueta="Quién entrega" {...conError('quien')}>
          <Entrada valor={f.quien} alCambiar={cambiar('quien')} placeholder="Nombre completo" autoComplete="off" />
        </Campo>
        <Campo etiqueta="Teléfono de quien entrega" ayuda={`Solo lo ve ${corto}.`} {...conError('telefono')}>
          <Entrada tipo="telefono" valor={f.telefono} alCambiar={cambiar('telefono')} autoComplete="off" />
        </Campo>
        <Acciones>
          <Boton type="submit" variante="compra" cargando={enviando}>
            {aceptar ? 'Aceptar la cita' : 'Enviar la propuesta'}
          </Boton>
        </Acciones>
      </form>
      <Dialogo abierto={calendario} alCerrar={cerrar} titulo="Fecha de la entrega" ancho={440}>
        {calendarioDe('Días para la entrega')}
      </Dialogo>
    </>
  );
}
