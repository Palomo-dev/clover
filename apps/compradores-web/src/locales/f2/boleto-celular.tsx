'use client';

/**
 * C10 · El boleto en celular, con el orden y las piezas de la app: el boleto (o el carrusel, si son varios), en qué va,
 * los datos, cómo sale el ganador, el recordatorio, los regalos, «Cómo va la rifa» y la rifa. Abajo, la acción que toca y
 * «Verificar»; en «…», guardar, compartir, copiar y el sello público.
 */
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import {
  anchoAvance,
  avancePremio,
  fecha,
  fechaHora,
  hora,
  miles,
  nivelDe,
  nombreLoteria,
  numeroBoleto,
  pesos,
  premioRecibido,
  textoPorcentaje,
  type BoletoConRifa,
  type EventoLinea,
  type Reclamo,
} from '@clover/datos-compradores';
import { Boleto, BotonIcono, SelloGarantias, useIdioma } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { useDescargar } from '@/datos/documentos';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { CambioDeFecha } from '@/locales/cambio-fecha';
import { QrEnlace } from '@/locales/compra2026/qr';
import { RegalosDeLaRifa } from '@/locales/cuenta2026/regalo-entradas';
import { AsiSaleElGanador } from '@/locales/f1/ficha';
import { HuellaBoleto } from '@/locales/huella';
import { Marco } from '@/locales/marco';
import { EnlaceSorteo } from '@/locales/sorteo/enlace';
import { TarjetaSello, useSellos } from '@/locales/sorteo/sello';
import { descargarBoleto } from './boleto';
import { Columna, DatosCelular, DockCelular, EnlaceCelular, EnlacesCelular, EstadoCelular, FichaChica, Fila, Grupo, HojaCelular, PasosCelular, Seccion, type PasoCelular } from './celular';
import { copiarTexto, useAviso, useCompartirEnlace, useRecordar } from './comunes';
import { textoCuenta } from './formato';
import { useCuenta } from './piezas';

export interface DatosBoleto {
  actual: BoletoConRifa;
  mios: BoletoConRifa[];
  linea: EventoLinea[];
  reclamo: Reclamo | null;
  sinVender: { numero: string; nuevaFecha?: string } | null;
}

const ESTADO = { en_venta: 'vigente', sorteo_pendiente: 'por-confirmar', ganador: 'ganador', no_ganador: 'no-ganador' } as const;
/** Con más boletos que estos, el resto de los números se abre con «Ver los N». */
const NUMEROS_A_LA_VISTA = 12;
const CABECERA = { titulo: 'Tu boleto', atras: '/boletos' };

export function BoletoCelularCargando({ alReintentar }: { alReintentar?: () => void }) {
  const { t } = useIdioma();
  return (
    <Marco activa="boletos" sinPestanas celular={CABECERA}>
      <Columna>
        {alReintentar ? (
          <EstadoCelular
            error
            icono="alerta"
            titulo="No pudimos abrir tu boleto"
            texto="Revisa tu conexión e intenta de nuevo."
            acciones={
              <button type="button" className="cl-btn" onClick={alReintentar}>
                {t('Intentar de nuevo')}
              </button>
            }
          />
        ) : (
          <div className="cb-carga" role="status" aria-label={t('Cargando tu boleto')}>
            <span className="cl-esqueleto" style={{ height: 440 }} />
            <span className="cl-esqueleto cl-esqueleto--texto" style={{ width: 160, height: 24 }} />
            <span className="cl-esqueleto cl-esqueleto--texto" style={{ width: '80%', height: 16 }} />
          </div>
        )}
      </Columna>
    </Marco>
  );
}

export function BoletoCelular({ datos }: { datos: DatosBoleto }) {
  const { t } = useIdioma();
  const { linea, sinVender } = datos;
  const { rifa, rifador } = datos.actual;
  const mios = [...datos.mios.filter((m) => m.boleto.id !== datos.actual.boleto.id), datos.actual].sort((a, b) => a.boleto.numero.localeCompare(b.boleto.numero));
  const [elegido, setElegido] = useState(datos.actual.boleto.id);
  const [todos, setTodos] = useState(false);
  const [hoja, setHoja] = useState<'opciones' | 'sello' | 'qr' | null>(null);
  const posicion = Math.max(0, mios.findIndex((m) => m.boleto.id === elegido));
  const { boleto } = mios[posicion] ?? datos.actual;
  const { comprador } = useSesion();
  const { modo } = useRepositorio();
  const { descargar } = useDescargar();
  const { mostrar, aviso } = useAviso();
  const cuenta = useCuenta(rifa.fechaSorteo);
  const sello = useSellos([boleto.id])?.[boleto.id] ?? null;
  // El premio que se trajo es el del boleto con el que se entró; el de otro ganador se pide al elegirlo.
  const ganador = boleto.estado === 'ganador';
  const esElActual = boleto.id === datos.actual.boleto.id;
  const otro = useConsulta((r) => r.reclamo(boleto.id).catch(() => null), [boleto.id], { activa: ganador && !esElActual });
  const reclamo = !ganador ? null : esElActual ? datos.reclamo : otro.estado === 'listo' ? otro.datos : null;

  const num = (n: string) => numeroBoleto(n, rifa.cifras);
  const numero = num(boleto.numero);
  const codigo = boleto.codigoCorto ?? boleto.codigo;
  const verificar = `/verificar?codigo=${encodeURIComponent(codigo)}`;
  const { compartir, dialogo } = useCompartirEnlace({
    titulo: 'Compartir tu boleto',
    nombre: rifa.nombre,
    apoyo: 'Sin tu nombre completo ni tu documento',
    numero,
    ruta: verificar,
    texto: `Mi boleto ${numero} de la rifa ${rifa.nombre}. Verifícalo con el código ${codigo}.`,
  });
  const cerrar = () => setHoja(null);
  const copiar = async () => {
    cerrar();
    if (await copiarTexto(codigo)) mostrar('Código copiado', 'copiar');
    else mostrar('No pudimos copiarlo. Selecciónalo en el boleto.', 'alerta');
  };
  const guardarImagen = async () => {
    cerrar();
    await descargarBoleto(boleto, rifa, rifador);
    mostrar('Guardamos la imagen de tu boleto', 'descargar');
  };
  const guardarPdf = async () => {
    cerrar();
    const error = await descargar(`/boletos/${encodeURIComponent(boleto.id)}/comprobante.pdf`);
    mostrar(error ?? 'Guardamos el PDF de tu boleto', error ? 'alerta' : 'descargar');
  };

  const combo = Boolean(rifa.esCombo ?? reclamo?.combo);
  const enJuego = boleto.estado === 'en_venta';
  const noGano = boleto.estado === 'no_ganador' && !sinVender;
  const avance = avancePremio(reclamo ?? undefined);
  const recibido = !reclamo || premioRecibido(reclamo);
  const numeroGanador = rifa.resultado ? num(rifa.resultado.numeroGanador) : null;
  const [titulo, texto] = ganador
    ? [
        `Ganaste con el ${numero}`,
        reclamo && !recibido
          ? combo && reclamo.combo && reclamo.pasos.identidad === 'hecho'
            ? `Has recibido ${reclamo.combo.entregados} de ${reclamo.combo.total} premios.`
            : avance === 'entregado'
              ? 'Ya te lo entregaron. Falta tu declaración para cerrar.'
              : `Reclama ${combo ? 'tus premios' : 'tu premio'} antes del ${fecha(reclamo.plazo)}.`
          : `Guardamos tu boleto y ${combo ? 'las actas' : 'el acta'} de la entrega.`,
      ]
    : sinVender
      ? ['No hubo ganador en este intento', `El ${sinVender.numero} no se vendió. Tu boleto sigue participando. ${sinVender.nuevaFecha ? `Se sortea de nuevo el ${fecha(sinVender.nuevaFecha)}.` : 'Se fija una nueva fecha y te avisamos.'}`]
      : noGano
        ? [numeroGanador ? `Ganó el ${numeroGanador}` : 'Esta vez no ganaste', 'Guardamos tu boleto y la evidencia del sorteo.']
        : enJuego
          ? [cuenta ? textoCuenta(cuenta) : 'En juego', `El sorteo es el ${fecha(rifa.fechaSorteo)} a las ${hora(rifa.fechaSorteo)}. Te avisamos apenas salga.`]
          : ['Confirmando el resultado', 'Comparamos el premio mayor en dos fuentes antes de publicarlo.'];

  const talon = ({ boleto: b }: BoletoConRifa) => (
    <Boleto
      className="cb-boleto"
      numero={num(b.numero)}
      rifa={rifa.nombre}
      rifador={rifador.nombre}
      nivel={nivelDe(rifa)}
      sorteo={fecha(rifa.fechaSorteo)}
      {...(rifa.cambioFecha ? { sorteoAntes: fecha(rifa.cambioFecha.antes) } : {})}
      loteria={nombreLoteria(rifa.loteria)}
      valor={pesos(b.valor, b.moneda)}
      titular={b.titular}
      codigo={b.codigoCorto ?? b.codigo}
      estado={ESTADO[b.estado]}
      alCopiar={() => void copiar()}
      alAbrirQr={() => setHoja('qr')}
    />
  );
  const resultado = `/boletos/${boleto.id}/resultado`;

  return (
    <Marco
      activa="boletos"
      pie
      sinPestanas
      celular={{ ...CABECERA, acciones: <BotonIcono icono="mas-opciones" etiqueta={t('Guardar o compartir')} variante="relleno" aria-haspopup="dialog" onClick={() => setHoja('opciones')} /> }}
    >
      <Columna>
        <CambioDeFecha rifa={rifa} conBoleto />
        {mios.length > 1 ? (
          <Carrusel boletos={mios} posicion={posicion} alElegir={setElegido} talon={talon} num={num} todos={todos} alVerTodos={() => setTodos(true)} />
        ) : (
          talon(mios[0] ?? datos.actual)
        )}
        <div className="cb-enquevamos">
          <h2>{t(titulo)}</h2>
          <p>{t(texto)}</p>
        </div>
        <DatosCelular
          pares={[
            { rotulo: 'Titular', valor: comprador ? `${comprador.nombre} ${comprador.apellido}` : boleto.titular },
            ...(comprador ? [{ rotulo: 'Documento', valor: `C.C. *${comprador.documentoTerminaEn}` }] : []),
            { rotulo: 'Comprado el', valor: fecha(boleto.compradoEn) },
            { rotulo: 'Pagaste', valor: pesos(boleto.valor, boleto.moneda) },
          ]}
        />
        {!rifa.resultado && <AsiSaleElGanador rifa={rifa} celular />}
        {enJuego && <RecordarEnBoleto rifaId={rifa.id} />}
        <RegalosDeLaRifa rifaId={rifa.id} />
        <Seccion id="como-va" titulo="Cómo va la rifa">
          <div className="ca-tarjeta">
            <PasosCelular pasos={pasosDeLaRifa({ numero, compradoEn: boleto.compradoEn, rifa, rifador: rifador.nombre, estado: boleto.estado, linea, plazo: reclamo?.plazo, numeroGanador })} />
          </div>
        </Seccion>
        <Seccion id="la-rifa" titulo="La rifa">
          <DatosCelular
            pares={[
              { rotulo: 'Rifador', valor: rifador.nombre },
              { rotulo: 'Premio', valor: pesos(rifa.valorPremio, rifa.moneda) },
              { rotulo: 'Boletos', valor: miles(rifa.cantidadBoletos) },
              { rotulo: 'Precio del boleto', valor: pesos(rifa.precioBoleto, rifa.moneda) },
            ]}
          />
          <Link className="cb-sello" href={`/rifas/${rifa.id}/garantias`} aria-label={t('Ver las garantías y sus comprobantes')}>
            <SelloGarantias nivel={nivelDe(rifa)} {...(nivelDe(rifa) === 'cinco' && rifa.garantias.autorizacion ? { resolucion: rifa.garantias.autorizacion } : {})} />
          </Link>
        </Seccion>
        <EnlacesCelular>
          <EnlaceCelular href={`/rifas/${rifa.id}`}>Ver la rifa</EnlaceCelular>
          <EnlaceCelular href={`/mensajes/canal-${rifa.id}`}>Canal de la rifa</EnlaceCelular>
          <EnlaceCelular href={`/perfil/cuenta/reclamo?tipo=boleto&boleto=${encodeURIComponent(boleto.id)}`}>Tengo un problema</EnlaceCelular>
          {!enJuego && <EnlaceSorteo rifaId={rifa.id} className="cb-enlaces" />}
        </EnlacesCelular>
      </Columna>

      <DockCelular>
        {ganador && !recibido ? (
          <Link className="cl-btn" href={`/boletos/${boleto.id}/premio`}>
            {t(avance === 'por_reclamar' ? (combo ? 'Reclamar mis premios' : 'Reclamar mi premio') : combo ? 'Ver mis premios' : 'Ver mi premio')}
          </Link>
        ) : noGano || sinVender || boleto.estado === 'sorteo_pendiente' ? (
          <Link className="cl-btn" href={resultado}>
            {t(noGano || sinVender ? 'Ver el resultado' : 'Ver cómo va')}
          </Link>
        ) : (
          <button type="button" className="cl-btn" onClick={() => void compartir()}>
            {t('Compartir boleto')}
          </button>
        )}
        <Link className="cl-btn cl-btn--secundario" href={verificar}>
          {t('Verificar')}
        </Link>
      </DockCelular>

      <HojaCelular abierta={hoja === 'opciones'} alCerrar={cerrar} titulo={`Boleto ${numero}`}>
        <Grupo>
          <Fila icono="descargar" titulo="Guardar la imagen" detalle="En tus descargas" alTocar={() => void guardarImagen()} />
          {modo === 'api' && <Fila icono="documento" titulo="Guardar en PDF" detalle="El comprobante de tu boleto" alTocar={() => void guardarPdf()} />}
          <Fila
            icono="compartir"
            titulo="Compartir"
            alTocar={() => {
              cerrar();
              void compartir();
            }}
          />
          {ganador && <Fila icono="ganador" titulo="Ver el resultado" href={resultado} />}
          {(sello || boleto.hashBoleto) && (
            <Fila icono="verificado" titulo={sello ? 'Sello público' : 'Huella del boleto'} detalle={sello ? sello.titulo : 'Prueba que el boleto no se alteró'} alTocar={() => setHoja('sello')} />
          )}
          <Fila icono="copiar" titulo="Copiar el código" detalle={codigo} derecha={null} alTocar={() => void copiar()} />
        </Grupo>
      </HojaCelular>
      <HojaCelular abierta={hoja === 'sello'} alCerrar={cerrar} titulo={sello ? 'Sello público' : 'Huella del boleto'}>
        {sello ? <TarjetaSello sello={sello} boletoId={boleto.id} alAviso={(m) => mostrar(m, 'info')} /> : <HuellaBoleto hash={boleto.hashBoleto} />}
      </HojaCelular>
      <HojaCelular abierta={hoja === 'qr'} alCerrar={cerrar} titulo={`Boleto ${numero}`} className="cb-qr">
        <p className="cb-qr__numero" aria-hidden="true" style={{ '--n': numero.length } as React.CSSProperties}>
          {numero}
        </p>
        <div className="cb-qr__marco">
          <QrEnlace enlace={`https://goclover.app/v/${codigo}`} etiqueta={`Código QR del boleto ${numero}`} />
        </div>
        <p className="cb-qr__codigo">{codigo}</p>
        <p className="cb-qr__nota">{t('Cualquiera puede comprobarlo, sin cuenta.')}</p>
      </HojaCelular>
      {dialogo}
      {aviso}
    </Marco>
  );
}

/** Varios boletos de la misma rifa: se pasan con el dedo o tocando su número. */
function Carrusel({
  boletos,
  posicion,
  alElegir,
  talon,
  num,
  todos,
  alVerTodos,
}: {
  boletos: BoletoConRifa[];
  posicion: number;
  alElegir: (id: string) => void;
  talon: (b: BoletoConRifa) => React.ReactNode;
  num: (n: string) => string;
  todos: boolean;
  alVerTodos: () => void;
}) {
  const { t } = useIdioma();
  const pista = useRef<HTMLDivElement>(null);
  const primera = useRef(posicion);
  useEffect(() => {
    const p = pista.current;
    if (p) p.scrollLeft = primera.current * p.clientWidth;
  }, []);
  const visibles = todos || boletos.length <= NUMEROS_A_LA_VISTA ? boletos : boletos.slice(0, NUMEROS_A_LA_VISTA);
  const ir = (i: number) => {
    const p = pista.current;
    const b = boletos[i];
    if (!p || !b) return;
    alElegir(b.boleto.id);
    p.scrollTo({ left: i * p.clientWidth, behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  const espera = useRef<number>(undefined);
  const alMover = () => {
    window.clearTimeout(espera.current);
    espera.current = window.setTimeout(() => {
      const p = pista.current;
      const b = p && boletos[Math.round(p.scrollLeft / Math.max(1, p.clientWidth))];
      if (b) alElegir(b.boleto.id);
    }, 120);
  };
  useEffect(() => () => window.clearTimeout(espera.current), []);
  return (
    <div className="cb-varios">
      <div className="cb-varios__pista" ref={pista} onScroll={alMover} role="group" aria-label={t('Tus boletos de esta rifa')}>
        {boletos.map((b, i) => (
          <div key={b.boleto.id} inert={i !== posicion}>
            {talon(b)}
          </div>
        ))}
      </div>
      <p className="cb-varios__cual" role="status">
        {t(`Boleto ${posicion + 1} de ${boletos.length}`)}
      </p>
      <div className="cb-varios__numeros">
        {visibles.map((b, i) => (
          <FichaChica
            key={b.boleto.id}
            numero={num(b.boleto.numero)}
            tono={b.boleto.estado === 'ganador' ? 'ganador' : i === posicion ? 'normal' : 'claro'}
            elegido={i === posicion}
            alTocar={() => ir(i)}
          />
        ))}
        {visibles.length < boletos.length && <EnlaceCelular alTocar={alVerTodos}>{`Ver los ${boletos.length}`}</EnlaceCelular>}
      </div>
    </div>
  );
}

/** El aviso del sorteo y el paso a la pantalla que lo explica. */
function RecordarEnBoleto({ rifaId }: { rifaId: string }) {
  const { t } = useIdioma();
  const sorteo = useConsulta((r) => r.sorteo(rifaId).catch(() => null), [rifaId]);
  const guardado = sorteo.estado === 'listo' ? sorteo.datos?.recordatorio : undefined;
  const { encendido, ocupado, alternar, avisaEn } = useRecordar(rifaId, guardado?.activo ?? false);
  const [error, setError] = useState<string | null>(null);
  const cuando = avisaEn ?? guardado?.avisaEn;
  const cambiar = async () => {
    const r = await alternar();
    setError(typeof r === 'string' ? r : null);
  };
  return (
    <div className="cb-recordar">
      <div className="ca-tarjeta">
        <label className="cb-interruptor">
          <span>
            <b>{t('Recordarme el sorteo')}</b>
            <small role="status">{t(error ?? (encendido ? (cuando ? `Te avisamos el ${fecha(cuando)}.` : 'Te lo recordamos.') : 'Con un aviso en el teléfono y en Avisos.'))}</small>
          </span>
          <input type="checkbox" role="switch" className="cl-interruptor" checked={encendido} disabled={ocupado || sorteo.estado === 'cargando'} onChange={() => void cambiar()} />
        </label>
      </div>
      <Grupo>
        <Fila icono="sorteo" titulo="Cómo va a ser el sorteo" detalle="Paso a paso, con sus horas" href={`/rifas/${rifaId}/sorteo`} />
      </Grupo>
    </div>
  );
}

/** Compra, cierre de ventas, sorteo, resultado y entrega: qué pasó ya y qué falta. */
export function pasosDeLaRifa(d: {
  numero: string;
  compradoEn: string;
  rifa: BoletoConRifa['rifa'];
  rifador: string;
  estado: BoletoConRifa['boleto']['estado'];
  linea: readonly EventoLinea[];
  plazo?: string | undefined;
  numeroGanador: string | null;
}): PasoCelular[] {
  const { rifa } = d;
  const hecho = (titulo: string) => d.linea.find((e) => e.titulo === titulo)?.hecho ?? false;
  const cerro = rifa.estado !== 'en_venta' || hecho('Cierre de ventas');
  const jugo = rifa.estado === 'sorteada' || hecho('Sorteo');
  const r = rifa.resultado;
  const entregado = hecho('Entrega del premio');
  const vendidos = `${miles(rifa.vendidos)} de ${miles(rifa.cantidadBoletos)} vendidos`;
  const lista: { titulo: string; hecho: boolean; texto: string; extra?: React.ReactNode }[] = [
    { titulo: 'Compra', hecho: true, texto: `Compraste el ${d.numero} el ${fecha(d.compradoEn)}.` },
    {
      titulo: 'Cierre de ventas',
      hecho: cerro,
      texto: !cerro ? `Ventas abiertas hasta el ${fechaHora(rifa.cierreVentas)}.` : rifa.vendidos >= rifa.cantidadBoletos ? `Se vendieron los ${miles(rifa.cantidadBoletos)} boletos.` : `Ventas cerradas · ${vendidos}.`,
      ...(cerro
        ? {}
        : {
            extra: (
              <span className="cb-avance">
                <span aria-hidden="true">
                  <i style={{ width: `${anchoAvance(rifa.vendidos, rifa.cantidadBoletos)}%` }} />
                </span>
                <small>{textoPorcentaje(rifa.vendidos, rifa.cantidadBoletos)} vendido</small>
                <small>{vendidos}</small>
              </span>
            ),
          }),
    },
    { titulo: 'Sorteo', hecho: jugo, texto: `${fechaHora(rifa.fechaSorteo)} · ${nombreLoteria(rifa.loteria)}.` },
    {
      titulo: 'Resultado',
      hecho: Boolean(r),
      texto: r && d.numeroGanador ? `${rifa.loteria ? `Premio mayor ${r.premioMayor}${r.serie ? `, serie ${r.serie}` : ''}. ` : ''}Ganó el ${d.numeroGanador}.` : 'Lo publicamos aquí cuando lo confirmemos en dos fuentes.',
    },
    {
      titulo: 'Entrega del premio',
      hecho: entregado,
      texto:
        d.estado === 'ganador'
          ? entregado
            ? 'Recibiste tu premio.'
            : d.plazo
              ? `Reclama tu premio antes del ${fecha(d.plazo)}.`
              : 'Reclama tu premio.'
          : r
            ? entregado
              ? 'Entregado a la persona ganadora'
              : 'En coordinación'
            : `La coordina ${d.rifador} con la persona ganadora.`,
    },
  ];
  const actual = lista.findIndex((p) => !p.hecho);
  return lista.map(({ hecho: listo, ...p }, i) => ({ ...p, estado: listo ? 'hecho' : i === actual ? 'actual' : 'pendiente' }));
}
