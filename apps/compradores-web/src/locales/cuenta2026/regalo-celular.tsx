'use client';

/**
 * Los regalos en celular, como en la app: la lista, cada paso de un regalo, a dónde lo envían y cómo se eligió.
 * La lógica (pedir el aviso, confirmar, dejar los datos) es la misma de las páginas; aquí solo cambia cómo se ve.
 */
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import {
  PLAZOS_REGALO,
  agruparRegalos,
  arreglarHasta,
  confirmarHasta,
  etapaRegalo,
  fecha,
  fechaHora,
  hora,
  miles,
  nombreMedioRegalo,
  pasaAPersonaEn,
  pesos,
  respondeCloverHasta,
  unirNombres,
  type EtapaRegalo,
  type MedioRegalo,
  type PruebaRegalo,
  type Regalo,
} from '@clover/datos-compradores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { BotonIcono, Etiqueta, Icono, useIdioma } from '@clover/ui-web';
import { Marco } from '@/locales';
import { FotoRifa } from '@/locales/kit/rifa';
import { Columna, DockCelular, EnlaceCelular, EnlacesCelular, Fila, Grupo, NotaCelular, PasosCelular, Seccion, TituloGrande, type PasoCelular } from '@/locales/f2/celular';
import { copiar } from '../f3/comunes';
import { Esqueleto } from '../kit';
import { FotoPrivada, cuando, diaSemana, enFrase, nombreCorto, pegarPesos, rutaEscribir, rutaRegalo, tituloMio, type TonoRegalo, type useRifaDelRegalo } from './regalo-piezas';

const diaHora = (iso: string) => `${fecha(iso)} · ${hora(iso)}`;

/** La etiqueta de los que ya pasaron. */
const FIN: Partial<Record<EtapaRegalo, string>> = { recibido: 'Recibido', no_saliste: 'No saliste', vencio: 'Se venció', cancelado: 'Cancelado' };

/* ------------------------------------------------------------------------- */
/* Piezas                                                                    */
/* ------------------------------------------------------------------------- */

/** La pantalla de un regalo: volver arriba, sin pestañas y, si toca, los botones abajo. */
export function PantallaRegalo({ atras = '/perfil/regalos', titulo, acciones, legal, conDock, clase, centrada, fuera, children }: { atras?: string; titulo?: string; /** A la derecha de la cabecera. */ acciones?: ReactNode; /** La línea «Juega con responsabilidad», donde la app la tiene. */ legal?: boolean; conDock?: boolean; clase?: string; /** Una sola cosa, al centro. */ centrada?: boolean; /** Hojas y avisos. */ fuera?: ReactNode; children: ReactNode }) {
  return (
    <Marco activa="boletos" pie sinPestanas celular={{ atras, ...(titulo ? { titulo } : {}), ...(acciones ? { acciones } : {}) }}>
      <Columna corta className={['cb-regalo', !legal && 'cb-sinpie', !conDock && 'cb-sindock', centrada && 'cb-alcentro', clase].filter(Boolean).join(' ')}>
        {children}
      </Columna>
      {fuera}
    </Marco>
  );
}

/** Caja grande, título y qué hacer. */
export function CentradoCelular({ icono, tono = 'menta', nivel = 1, titulo, texto, children }: { icono: NombreIcono; /** 2 si la cabecera ya trae el título de la página. */ nivel?: 1 | 2; tono?: 'menta' | 'gris' | 'blanca' | 'ambar' | 'negro'; titulo: string; texto?: string; children?: ReactNode }) {
  const { t } = useIdioma();
  const Titulo = nivel === 1 ? 'h1' : 'h2';
  return (
    <div className="cb-centro">
      <span className={`cb-caja96 cb-caja96--${tono}`} aria-hidden="true">
        <Icono nombre={icono} tamano={48} />
      </span>
      <div>
        <Titulo>{pegarPesos(t(titulo))}</Titulo>
        {texto && <p>{pegarPesos(t(texto))}</p>}
      </div>
      {children && <div className="cb-botones">{children}</div>}
    </div>
  );
}

/** No cargó: qué pasó y volver a intentar. */
export const NoCargoCelular = ({ titulo, texto = 'Revisa tu conexión e intenta otra vez.', nivel = 1, alReintentar }: { titulo: string; nivel?: 1 | 2; texto?: string; alReintentar: () => void }) => (
  <CentradoCelular icono="alerta" tono="ambar" nivel={nivel} titulo={titulo} texto={texto}>
    <button type="button" className="cl-btn" onClick={alReintentar}>
      Intentar de nuevo
    </button>
  </CentradoCelular>
);

/** Bloques grises mientras carga, con su nombre para el lector de pantalla. */
export const EsperandoCelular = ({ etiqueta, altos }: { etiqueta: string; altos: readonly number[] }) => (
  <div className="cb-esperando" role="status" aria-label={etiqueta}>
    {altos.map((alto, i) => (
      <Esqueleto key={i} alto={alto} />
    ))}
  </div>
);

const Aparte = ({ children }: { children: ReactNode }) => <p className="cb-aparte">{children}</p>;

const Pastilla = ({ texto, icono, clara }: { texto: string; icono?: NombreIcono; clara?: boolean }) => (
  <span className={`cb-pastilla${clara ? ' is-clara' : ''}`}>
    {icono && <Icono nombre={icono} tamano={16} />}
    {texto}
  </span>
);

const CajaRegalo = ({ oscuro, chica }: { oscuro?: boolean; chica?: boolean }) => (
  <span className={`cb-cajaregalo${oscuro ? ' is-trebol' : ''}${chica ? ' is-chica' : ''}`} aria-hidden="true">
    <Icono nombre="regalo" tamano={chica ? 24 : 32} />
  </span>
);

/** El bloque grande de cada paso: dibujo, etiqueta, de qué regalo es, título y qué pasa. */
function BloqueCelular({ tono, etiqueta, sobre, titulo, texto, nivel = 1, children }: { tono: TonoRegalo; etiqueta: { texto: string; icono?: NombreIcono }; sobre: string; titulo: string; texto?: string; nivel?: 1 | 2; children?: ReactNode }) {
  const oscuro = tono === 'pino' || tono === 'negro';
  const Titulo = nivel === 1 ? 'h1' : 'h2';
  return (
    <section className={`cb-bloqueregalo cl-bloque ${tono === 'ambar' ? 'cw-rgl--ambar' : `cl-bloque--${tono}`}${oscuro ? ' is-oscuro' : ''}`}>
      <div className="cb-bloqueregalo__cabeza">
        <CajaRegalo oscuro={oscuro} />
        <Pastilla {...etiqueta} clara={oscuro} />
      </div>
      <div className="cb-bloqueregalo__texto">
        <small>{sobre}</small>
        <Titulo>{pegarPesos(titulo)}</Titulo>
        {texto && <p>{pegarPesos(texto)}</p>}
      </div>
      {children}
    </section>
  );
}

/** Mientras se elige: una luz distinta cada segundo, sin decir nada de quién va ganando. */
function Rejilla() {
  const [luz, setLuz] = useState([17, 38]);
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const i = window.setInterval(() => setLuz(([a = 0, b = 0]) => [(a * 5 + 17) % 56, (b * 3 + 41) % 56]), 900);
    return () => window.clearInterval(i);
  }, []);
  return (
    <span className="cb-rejilla" aria-hidden="true">
      {Array.from({ length: 56 }, (_, i) => (
        <i key={i} className={luz.includes(i) ? 'is-luz' : undefined} />
      ))}
    </span>
  );
}

type RifaDe = ReturnType<typeof useRifaDelRegalo>;

/** La rifa de la que sale el regalo. */
const TarjetaRifa = ({ regalo, de }: { regalo: Regalo; de: RifaDe }) => (
  <Link className="ca-tarjeta cb-filarifa" href={de.boleto ? `/boletos/${de.boleto.id}` : `/rifas/${regalo.rifa.id}`}>
    <span className="cb-filarifa__foto" aria-hidden="true">
      <FotoRifa rifa={de.rifa ?? { categoria: 'Tecnología', nombre: regalo.rifa.nombre, portada: undefined }} />
    </span>
    <span className="cb-filarifa__texto">
      <b>{regalo.rifa.nombre}</b>
      <small>{regalo.rifador}</small>
    </span>
    <Icono nombre="adelante" tamano={20} />
  </Link>
);

/* ------------------------------------------------------------------------- */
/* La lista                                                                  */
/* ------------------------------------------------------------------------- */

interface FilaLista {
  titulo: string;
  detalle: string;
  etiqueta?: string;
  tono?: 'exito' | 'neutra';
}

function ListaRegalos({ id, titulo, regalos, fila }: { id: string; titulo: string; regalos: readonly Regalo[]; fila: (r: Regalo) => FilaLista }) {
  if (regalos.length === 0) return null;
  return (
    <Seccion id={id} titulo={titulo}>
      <Grupo>
        {regalos.map((r) => {
          const f = fila(r);
          return <Fila key={r.id} icono="regalo" titulo={pegarPesos(f.titulo)} detalle={f.detalle} href={rutaRegalo(r.id)} {...(f.etiqueta ? { derecha: <Etiqueta tono={f.tono ?? 'neutra'}>{f.etiqueta}</Etiqueta> } : {})} />;
        })}
      </Grupo>
    </Seccion>
  );
}

export function RegalosCelular({ lista, llamado }: { lista: readonly Regalo[]; llamado: (r: Regalo, etapa: EtapaRegalo) => { etiqueta: string; titulo: string } }) {
  const ahora = new Date();
  const { pendientes, pronto, anteriores } = agruparRegalos([...lista], ahora);
  const [primero, ...otros] = pendientes;
  const pide = primero && llamado(primero, etapaRegalo(primero, ahora));
  return (
    <>
      <TituloGrande detalle="Los que te salieron y los que vienen.">Tus regalos</TituloGrande>
      {primero && pide && (
        <Link className="cb-pide cl-bloque cl-bloque--trebol" href={rutaRegalo(primero.id)}>
          <span className="cb-pide__cabeza">
            <Pastilla texto={pide.etiqueta} icono="notificaciones" />
            <Icono nombre="adelante" tamano={24} />
          </span>
          <h2>{pegarPesos(pide.titulo)}</h2>
          <small>{primero.rifador}</small>
        </Link>
      )}
      <ListaRegalos id="regalos-otros" titulo="También están pendientes" regalos={otros} fila={(r) => ({ titulo: tituloMio(r.mio?.que ?? r.que), detalle: `${llamado(r, etapaRegalo(r, ahora)).etiqueta} · ${nombreCorto(r.rifador)}` })} />
      <ListaRegalos id="regalos-pronto" titulo="Vienen pronto" regalos={pronto} fila={(r) => ({ titulo: r.que, detalle: `${fecha(r.eligeEn)} · ${r.rifa.nombre}`, etiqueta: etapaRegalo(r, ahora) === 'eligiendo' ? 'Eligiendo' : 'Participas', tono: 'exito' })} />
      <ListaRegalos id="regalos-antes" titulo="Anteriores" regalos={anteriores} fila={(r) => ({ titulo: r.mio ? tituloMio(r.mio.que) : r.que, detalle: `${nombreCorto(r.rifador)} · ${fecha(r.eligeEn)}`, etiqueta: FIN[etapaRegalo(r, ahora)] ?? 'Terminó', tono: 'neutra' })} />
      <Aparte>Solo tú ves esta lista.</Aparte>
    </>
  );
}

/* ------------------------------------------------------------------------- */
/* Un regalo                                                                 */
/* ------------------------------------------------------------------------- */

/** Los pasos de un aviso de «No me ha llegado». Clover puede entrar antes del plazo: ahí no se dice que se venció. */
export function pasosDelAviso(regalo: Regalo, ahora: Date): PasoCelular[] {
  const m = regalo.mio;
  const reclamo = m?.reclamo;
  if (!m) return [];
  const hasta = arreglarHasta(m);
  const responde = respondeCloverHasta(m);
  if (!reclamo)
    return [
      { titulo: 'Te salió el regalo', texto: diaHora(m.elegidoEn), estado: 'hecho' },
      { titulo: 'Dejaste tus datos', estado: 'hecho' },
      { titulo: 'Clover lo revisa', texto: 'Miramos la prueba del envío', estado: 'actual' },
    ];
  const aviso: PasoCelular = { titulo: 'Avisaste que no te llegó', texto: diaHora(reclamo.cuando), estado: 'hecho' };
  if (etapaRegalo(regalo, ahora) !== 'persona')
    return [aviso, { titulo: `${nombreCorto(regalo.rifador)} lo revisa`, ...(hasta ? { texto: `Hasta el ${diaHora(hasta)}` } : {}), estado: 'actual' }, { titulo: 'Una persona de Clover decide', texto: 'Solo si no se arregla', estado: 'pendiente' }];
  const seVencio = !hasta || new Date(hasta) <= ahora;
  return [
    aviso,
    ...(seVencio ? [{ titulo: `No se resolvió en ${PLAZOS_REGALO.arreglo} días`, ...(hasta ? { texto: diaHora(hasta) } : {}), estado: 'hecho' as const }] : []),
    { titulo: 'Clover lo revisa', ...(responde ? { texto: `Respuesta antes del ${fecha(responde)}` } : {}), estado: 'actual' },
  ];
}

export type HojaRegalo = 'azar' | 'reglas' | 'prueba' | 'confirmar' | 'no-llego' | 'informacion';

export interface PropsRegaloCelular {
  regalo: Regalo;
  de: RifaDe;
  abrir: (hoja: HojaRegalo) => void;
  avisando: boolean;
  pedirAviso: (si: boolean) => void;
  /** Dónde tiene que mirar antes de responder. */
  mirar: string;
  /** La constancia del envío. */
  papel: ReactNode;
  hojas: ReactNode;
}

function Ganaste({ regalo, de, hojas }: { regalo: Regalo; de: RifaDe; hojas: ReactNode }) {
  const m = regalo.mio;
  const producto = regalo.tipo === 'producto';
  const quien = nombreCorto(regalo.rifador);
  const que = tituloMio(m?.que ?? regalo.que);
  const compartir = async () => {
    const texto = `Me salió un regalo en Clover: ${que}, de ${quien}.`;
    const nav = window.navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    if (typeof nav.share === 'function') await nav.share({ text: texto }).catch(() => undefined);
    else await copiar(texto, 'Copiamos el mensaje.');
  };
  return (
    <Marco activa="boletos" pie sinPestanas>
      <Columna className="cb-regalo cb-regalo--ganaste cb-sinpie">
        <section className="cb-ganaste cl-bloque cl-bloque--trebol">
          <div className="cb-ganaste__barra">
            <Link className="cl-btn-icono cb-redondo" href="/perfil/regalos" aria-label="Cerrar">
              <Icono nombre="cerrar" />
            </Link>
            <BotonIcono className="cb-redondo" icono="compartir" etiqueta="Compartir" onClick={() => void compartir()} />
          </div>
          <span className="cb-ganaste__icono" aria-hidden="true">
            <Icono nombre="regalo" tamano={32} />
          </span>
          <h1>Te salió un regalo</h1>
          <p className={producto ? 'is-producto' : 'is-plata'}>{producto ? que : pegarPesos(pesos(regalo.valor))}</p>
          <small>{`${regalo.nombre} de ${quien}`}</small>
        </section>
        <Grupo>
          <Fila icono="boleto" titulo="Tu boleto sigue jugando" {...(de.rifa ? { detalle: `${regalo.rifa.nombre} se sortea el ${fecha(de.rifa.fechaSorteo)}` } : {})} href={de.boleto ? `/boletos/${de.boleto.id}` : '/boletos'} />
        </Grupo>
        <Grupo>
          <Fila icono="perfil" titulo={producto ? 'Dinos a dónde te lo llevan' : 'Dinos a dónde te lo envían'} detalle={`Tienes hasta el ${fecha(m?.datosHasta ?? regalo.eligeEn)}`} />
          <Fila icono="banco" titulo={`${quien} te lo envía`} detalle={`Tiene ${PLAZOS_REGALO.entrega} días`} />
          <Fila icono="check" titulo="Confirmas que te llegó" />
        </Grupo>
        <Aparte>Recibirlo no cuesta nada. Nadie de Clover te pide claves ni códigos.</Aparte>
      </Columna>
      <DockCelular>
        <Link className="cl-btn" href={rutaRegalo(regalo.id, '/datos')}>
          Dejar mis datos
          <Icono nombre="adelante" tamano={20} />
        </Link>
      </DockCelular>
      {hojas}
    </Marco>
  );
}

export function RegaloCelular({ regalo, de, abrir, avisando, pedirAviso, mirar, papel, hojas }: PropsRegaloCelular) {
  const ahora = new Date();
  const etapa = etapaRegalo(regalo, ahora);
  const m = regalo.mio;
  const quien = nombreCorto(regalo.rifador);
  const boleto = de.boleto ? `/boletos/${de.boleto.id}` : '/boletos';
  const escribir = rutaEscribir(de.rifadorId);
  const prueba = rutaRegalo(regalo.id, '/prueba');
  const datos = rutaRegalo(regalo.id, '/datos');
  const verBoleto = (clase = '') => (
    <Link className={`cl-btn ${clase}`} href={boleto}>
      Ver mi boleto
    </Link>
  );
  const juega = de.boleto && de.rifa ? `Tu boleto ${de.boleto.numero} sigue jugando por ${regalo.rifa.nombre} el ${fecha(de.rifa.fechaSorteo)}.` : 'Tu boleto sigue jugando.';

  if (etapa === 'ganaste') return <Ganaste regalo={regalo} de={de} hojas={hojas} />;
  if (etapa === 'recibido') {
    const que = enFrase(m?.que ?? regalo.que);
    return (
      <PantallaRegalo centrada clase="cw-regalo-fin--trebol" fuera={hojas}>
        <CentradoCelular
          icono="regalo"
          tono="negro"
          titulo="Que lo disfrutes"
          texto={`${m?.cerradoEn ? `Confirmaste tu ${que} el ${fecha(m.cerradoEn)}.` : `Ya recibiste tu ${que}.`}${m?.datosSeBorranEn ? ` Tus datos se borran el ${fecha(m.datosSeBorranEn)}.` : ''}`}
        >
          <Link className="cl-btn" href="/perfil/regalos">
            Ver mis regalos
          </Link>
          {verBoleto('cl-btn--secundario')}
        </CentradoCelular>
      </PantallaRegalo>
    );
  }
  if (etapa === 'no_saliste' || etapa === 'vencio' || etapa === 'cancelado' || etapa === 'sin_participar')
    return (
      <PantallaRegalo centrada fuera={hojas}>
        {etapa === 'no_saliste' ? (
          <CentradoCelular icono="regalo" titulo="Esta vez no saliste" texto={`${regalo.cantidad === 1 ? 'El regalo fue para otra persona.' : `Los ${regalo.cantidad} ${regalo.tipo === 'bono' ? 'bonos' : 'regalos'} fueron para otras personas.`} ${juega}`}>
            {verBoleto()}
            {regalo.conPrueba && (
              <Link className="cl-btn cl-btn--secundario" href={prueba}>
                Cómo se eligió
              </Link>
            )}
          </CentradoCelular>
        ) : etapa === 'vencio' ? (
          <CentradoCelular icono="reloj" tono="blanca" titulo="Este regalo pasó a otra persona" texto={`Te avisamos 3 veces y no recibimos tus datos ${m?.datosHasta ? `antes del ${fecha(m.datosHasta)}` : 'a tiempo'}. Tu boleto sigue jugando.`}>
            {verBoleto()}
            <Link className="cl-btn cl-btn--secundario" href="/perfil/cuenta#notificaciones">
              Revisar mis avisos
            </Link>
          </CentradoCelular>
        ) : etapa === 'cancelado' ? (
          <CentradoCelular icono="regalo" tono="gris" titulo="Este regalo ya no se hace" texto={`${quien} lo canceló antes de elegir. Tu boleto y tus opciones de ganar ${regalo.rifa.nombre} no cambian.`}>
            {verBoleto()}
            <Link className="cl-btn cl-btn--secundario" href={escribir}>
              Escribirle al rifador
            </Link>
          </CentradoCelular>
        ) : (
          <CentradoCelular icono="regalo" titulo={regalo.que} texto={`Es para quienes ya compraron un boleto de ${regalo.rifa.nombre}.`}>
            <Link className="cl-btn" href={`/rifas/${regalo.rifa.id}`}>
              Ver la rifa
            </Link>
          </CentradoCelular>
        )}
      </PantallaRegalo>
    );

  const tarjetaRifa = <TarjetaRifa regalo={regalo} de={de} />;
  const enlaces = (conEscribir = true, primero: ReactNode = null) =>
    (primero || conEscribir || regalo.conPrueba) && (
      <EnlacesCelular>
        {primero}
        {conEscribir && <EnlaceCelular href={escribir}>Escribirle al rifador</EnlaceCelular>}
        {regalo.conPrueba && <EnlaceCelular href={prueba}>Cómo se eligió</EnlaceCelular>}
      </EnlacesCelular>
    );
  /** La foto que subió el rifador, si la hay. */
  const foto = regalo.foto && <FotoPrivada ruta={regalo.foto} etiqueta={`Foto del regalo: ${regalo.que}`} siFalla={null} />;

  let bloque: ReactNode;
  let resto: ReactNode;
  let dock: ReactNode = null;
  let notaDock: string | undefined;
  let apilado = false;

  switch (etapa) {
    case 'pronto':
      bloque = (
        <BloqueCelular
          tono="pino"
          etiqueta={{ texto: 'Ya participas', icono: 'check' }}
          sobre={regalo.nombre}
          titulo={regalo.que}
          texto={`${regalo.cantidad === 1 ? 'Se elige' : 'Se eligen'} el ${diaSemana(regalo.eligeEn)} ${fecha(regalo.eligeEn)} a las ${hora(regalo.eligeEn)} entre las ${miles(regalo.participan)} personas que ya compraron.`}
        />
      );
      resto = (
        <>
          <div className="ca-tarjeta cb-nada">
            <h2>No tienes que hacer nada</h2>
            <p>Participas por tener un boleto. Es una oportunidad por persona, compres uno o varios.</p>
          </div>
          {tarjetaRifa}
          <Grupo>
            <Fila icono="azar" titulo="Cómo se elige" detalle="Al azar, con una lista que nadie puede cambiar" alTocar={() => abrir('azar')} hoja />
            <Fila icono="perfil" titulo="Quién lo entrega" detalle={`${quien}, directo a ti`} {...(de.rifadorId ? { href: `/rifadores/${de.rifadorId}` } : {})} />
            <Fila icono="info" titulo="Reglas de los regalos" alTocar={() => abrir('reglas')} hoja />
          </Grupo>
          <Aparte>Es un regalo aparte. No es el premio de la rifa ni cambia tus opciones de ganarlo.</Aparte>
        </>
      );
      if (regalo.avisame?.pedido) {
        notaDock = 'Te avisamos cuando elijan.';
        dock = (
          <button type="button" className="cl-btn cl-btn--secundario" disabled={avisando} onClick={() => pedirAviso(false)}>
            Ya no me avises
          </button>
        );
      } else if (regalo.avisame?.disponible)
        dock = (
          <button type="button" className="cl-btn" disabled={avisando} onClick={() => pedirAviso(true)}>
            <Icono nombre="notificaciones" tamano={20} />
            Avísame cuando elijan
          </button>
        );
      break;
    case 'eligiendo':
      bloque = (
        <div aria-live="polite">
          <BloqueCelular
            tono="negro"
            etiqueta={{ texto: 'Ahora', icono: 'reloj' }}
            sobre={regalo.nombre}
            titulo={`Eligiendo entre ${miles(regalo.participan)} personas`}
            texto={`La lista quedó cerrada${regalo.listaCerradaEn ? ` a las ${hora(regalo.listaCerradaEn)}` : ''}. En unos segundos te decimos si saliste.`}
          >
            <Rejilla />
          </BloqueCelular>
        </div>
      );
      resto = tarjetaRifa;
      break;
    case 'falta':
      bloque = (
        <BloqueCelular
          tono="ambar"
          etiqueta={{ texto: 'Último aviso', icono: 'notificaciones' }}
          sobre={regalo.nombre}
          titulo={`Tu ${regalo.tipo === 'bono' ? 'bono' : 'regalo'} te está esperando`}
          texto={`Déjanos tus datos antes del ${fecha(m?.datosHasta ?? regalo.eligeEn)}. Después se elige a otra persona de la misma lista.`}
        />
      );
      resto = (
        <>
          {tarjetaRifa}
          {enlaces()}
          <Aparte>Recibirlo no cuesta nada. Nadie de Clover te pide claves ni códigos.</Aparte>
        </>
      );
      dock = (
        <Link className="cl-btn" href={datos}>
          Dejar mis datos
        </Link>
      );
      break;
    case 'espera':
    case 'tarde': {
      const tarde = etapa === 'tarde';
      const hasta = fecha(m?.entregarHasta ?? regalo.eligeEn);
      const pasa = tarde && m ? pasaAPersonaEn(m) : undefined;
      bloque = (
        <BloqueCelular
          tono={tarde ? 'ambar' : 'menta'}
          etiqueta={{ texto: tarde ? 'Atrasado' : 'En camino', icono: 'reloj' }}
          sobre={regalo.nombre}
          titulo={tarde ? 'Se pasó del plazo' : tituloMio(m?.que ?? regalo.que)}
          texto={
            tarde
              ? `${quien} debía enviarte ${regalo.tipo === 'bono' ? 'el bono' : 'el regalo'} antes del ${hasta}. Ya le avisamos y no puede crear regalos ni rifas nuevas hasta que cumpla.`
              : `${quien} ya tiene tus datos. Tiene hasta el ${hasta} para enviártelo.`
          }
        />
      );
      resto = (
        <>
          <div className="ca-tarjeta">
            <PasosCelular
              etiqueta="Cómo va tu regalo"
              pasos={[
                ...(m
                  ? ([
                      { titulo: 'Te salió el regalo', texto: diaHora(m.elegidoEn), estado: 'hecho' },
                      { titulo: 'Dejaste tus datos', estado: 'hecho' },
                    ] as const)
                  : []),
                { titulo: `${quien} te lo envía`, texto: tarde ? `Venció el ${hasta}` : `Máximo el ${hasta}`, estado: 'actual' },
                { titulo: 'Confirmas que te llegó', texto: 'Te preguntamos aquí', estado: 'pendiente' },
              ]}
            />
          </div>
          {tarde && <Aparte>{`Si no lo entrega, ${pasa ? `el ${fecha(pasa)} ` : ''}lo revisa una persona de Clover. No tienes que hacer nada.`}</Aparte>}
          {enlaces(!tarde)}
        </>
      );
      dock = tarde ? (
        <Link className="cl-btn" href={escribir}>
          <Icono nombre="mensajes" tamano={20} />
          Escribirle al rifador
        </Link>
      ) : m?.puede.dejarDatos ? (
        <Link className="cl-btn cl-btn--secundario" href={datos}>
          Cambiar mis datos
        </Link>
      ) : null;
      break;
    }
    case 'llego': {
      const cierra = m && confirmarHasta(m);
      bloque = <BloqueCelular tono="trebol" etiqueta={{ texto: 'Enviado', icono: 'check' }} sobre={regalo.nombre} titulo="¿Ya te llegó?" texto={`${m?.enviadoEn ? `${quien} subió la prueba ${cuando(m.enviadoEn, ahora)}. ` : ''}${mirar}`} />;
      resto = (
        <>
          {m?.prueba && (
            <button type="button" className="ca-tarjeta cb-verprueba" aria-label="Ver la prueba del envío" aria-haspopup="dialog" onClick={() => abrir('prueba')}>
              <b>La prueba del envío</b>
              {papel}
            </button>
          )}
          {cierra && <NotaCelular icono="reloj">{`Responde antes del ${fecha(cierra)}. Si no lo haces y la prueba está bien, el regalo se cierra solo.`}</NotaCelular>}
          {enlaces()}
        </>
      );
      apilado = true;
      dock = (
        <>
          <button type="button" className="cl-btn" onClick={() => abrir('confirmar')}>
            Sí, lo recibí
          </button>
          {m?.puede.noLlego && (
            <button type="button" className="cl-btn cl-btn--secundario" onClick={() => abrir('no-llego')}>
              No me ha llegado
            </button>
          )}
        </>
      );
      break;
    }
    default: {
      const conClover = etapa === 'persona';
      const reclamo = m?.reclamo;
      const hasta = m && arreglarHasta(m);
      const responde = m && respondeCloverHasta(m);
      const puedeAgregar = m?.puede.agregarInformacion === true;
      const seVencio = !hasta || new Date(hasta) <= ahora;
      bloque = conClover ? (
        <BloqueCelular
          tono="negro"
          etiqueta={{ texto: 'Con Clover', icono: 'perfil' }}
          sobre={regalo.nombre}
          titulo="Lo tomamos nosotros"
          texto={`${reclamo && seVencio ? `${quien} no lo resolvió a tiempo. ` : ''}Una persona de Clover revisa las pruebas y te responde${responde ? ` antes del ${fecha(responde)}` : ` en ${PLAZOS_REGALO.persona} días`}.`}
        />
      ) : (
        <BloqueCelular tono="menta" etiqueta={{ texto: 'En revisión', icono: 'reloj' }} sobre={regalo.nombre} titulo="Ya le avisamos" texto={`${quien} tiene ${PLAZOS_REGALO.arreglo} días para arreglarlo contigo. Si no, entra una persona de Clover.`} />
      );
      resto = (
        <>
          {conClover && <NotaCelular icono="candado">{`Mientras tanto, ${quien} no puede crear regalos ni rifas nuevas.`}</NotaCelular>}
          <div className="ca-tarjeta">
            <PasosCelular etiqueta="Cómo va tu aviso" pasos={pasosDelAviso(regalo, ahora)} />
          </div>
          {reclamo?.respuestaRifador && (
            <div className="ca-tarjeta cb-respuesta">
              <h2>{`Lo que respondió ${quien}`}</h2>
              <p>{reclamo.respuestaRifador}</p>
              {reclamo.respuestaEn && <small>{fechaHora(reclamo.respuestaEn)}</small>}
            </div>
          )}
          {m?.respuestaClover && <NotaCelular>{m.respuestaClover}</NotaCelular>}
          {(reclamo?.informacion?.length ?? 0) > 0 && (
            <div className="ca-tarjeta cb-respuesta">
              <h2>Lo que agregaste</h2>
              {reclamo?.informacion?.map((x) => (
                <div key={x.id}>
                  {x.texto && <p>{x.texto}</p>}
                  {x.foto && <FotoPrivada ruta={x.foto} etiqueta="La foto que agregaste" />}
                  <small>{fechaHora(x.cuando)}</small>
                </div>
              ))}
            </div>
          )}
          {reclamo && m?.informacionQuedan === 0 && <Aparte>Ya agregaste toda la información que se puede. Con eso resolvemos tu caso.</Aparte>}
          {enlaces(true, puedeAgregar && !conClover ? <EnlaceCelular alTocar={() => abrir('informacion')}>Agregar información</EnlaceCelular> : null)}
        </>
      );
      const llego = m?.puede.confirmar && (
        <button type="button" className={`cl-btn${conClover ? ' cl-btn--secundario' : ''}`} onClick={() => abrir('confirmar')}>
          Ya me llegó
        </button>
      );
      apilado = conClover;
      dock = conClover ? (
        (puedeAgregar || llego) && (
          <>
            {puedeAgregar && (
              <button type="button" className="cl-btn" onClick={() => abrir('informacion')}>
                Agregar información
              </button>
            )}
            {llego}
          </>
        )
      ) : (
        <>
          <Link className="cl-btn cl-btn--secundario" href={escribir}>
            Escribirle
          </Link>
          {llego}
        </>
      );
    }
  }

  return (
    <PantallaRegalo
      legal={etapa === 'pronto'}
      conDock={Boolean(dock)}
      fuera={
        <>
          {dock && (
            <DockCelular apilado={apilado} {...(notaDock ? { nota: notaDock } : {})}>
              {dock}
            </DockCelular>
          )}
          {hojas}
        </>
      }
    >
      <div className="cb-junto12">
        {bloque}
        {foto}
        {resto}
      </div>
    </PantallaRegalo>
  );
}

/* ------------------------------------------------------------------------- */
/* A dónde lo envían                                                         */
/* ------------------------------------------------------------------------- */

const MEDIOS: readonly (readonly [MedioRegalo, NombreIcono])[] = [
  ['nequi', 'celular'],
  ['daviplata', 'celular'],
  ['llave', 'escanear'],
  ['cuenta', 'banco'],
];

/** Por dónde recibe la plata: cuatro cuadros, el elegido en negro. */
export const MediosCelular = ({ valor, alCambiar }: { valor: MedioRegalo; alCambiar: (m: MedioRegalo) => void }) => (
  <div className="cb-medios" role="radiogroup" aria-label="Dónde lo recibes">
    {MEDIOS.map(([id, icono]) => (
      <label key={id} className={valor === id ? 'is-elegido' : undefined}>
        <input type="radio" name="medio" value={id} checked={valor === id} onChange={() => alCambiar(id)} />
        <Icono nombre={icono} tamano={24} />
        <span>{nombreMedioRegalo(id)}</span>
      </label>
    ))}
  </div>
);

/** Qué le van a enviar: el bono en su bloque y el producto en una tarjeta. La plata no lo repite. */
export function QueRecibe({ regalo }: { regalo: Regalo }) {
  const que = pegarPesos(tituloMio(regalo.mio?.que ?? regalo.que));
  if (regalo.tipo === 'bono') {
    const detalle = [regalo.descripcion, regalo.bonoVence ? `Vence el ${fecha(regalo.bonoVence)}.` : ''].filter(Boolean).join(' ');
    return (
      <section className="cb-bono cl-bloque cl-bloque--menta">
        <div className="cb-bloqueregalo__cabeza">
          <CajaRegalo />
          <Pastilla texto="Bono" />
        </div>
        <small>{regalo.nombre}</small>
        <b>{que}</b>
        {detalle && <p>{detalle}</p>}
      </section>
    );
  }
  if (regalo.tipo !== 'producto') return null;
  return (
    <div className="ca-tarjeta cb-filarifa">
      <CajaRegalo chica />
      <span className="cb-filarifa__texto">
        <b>{que}</b>
        <small>{`El envío lo paga ${nombreCorto(regalo.rifador)}`}</small>
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------------- */
/* Así se eligió                                                             */
/* ------------------------------------------------------------------------- */

const ICONOS: readonly NombreIcono[] = ['candado', 'azar', 'check'];

export function PruebaCelular({ prueba, ocupado, descargar, compartir }: { prueba: PruebaRegalo; ocupado: boolean; descargar: (que: 'lista' | 'documento') => void; compartir: () => void }) {
  const [datos, setDatos] = useState(false);
  const suplentes = prueba.ganadores.filter((g) => g.suplente).map((g) => g.alias);
  return (
    <>
      <TituloGrande detalle={`${prueba.nombre} · ${prueba.rifa}`}>Así se eligió</TituloGrande>
      <div className="cb-codigoprueba cl-bloque cl-bloque--pino">
        <span>Código de la prueba</span>
        <b>{prueba.id}</b>
      </div>
      <Grupo>
        {prueba.pasos.map((p, i) => (
          <Fila
            key={p.titulo}
            icono={ICONOS[i] ?? 'check'}
            titulo={p.titulo}
            detalle={[p.cuando ? fechaHora(p.cuando) : '', p.texto ?? '', i === 0 && !p.texto ? `${miles(prueba.participantes)} personas` : ''].filter(Boolean).join(' · ')}
            derecha={p.hecho ? <Icono nombre="check" tamano={20} etiqueta="Hecho" className="cb-hecho" /> : null}
          />
        ))}
      </Grupo>
      {prueba.daLoMismo === false && (
        <p className="cw-fallo26" role="alert">
          <Icono nombre="alerta" tamano={20} />
          La cuenta no dio lo mismo. Ya lo está mirando una persona de Clover.
        </p>
      )}
      {suplentes.length > 0 && <Aparte>{`${unirNombres(suplentes)} ${suplentes.length === 1 ? 'quedó' : 'quedaron'} de suplente, por si alguien no deja sus datos.`}</Aparte>}
      <p className="cb-pie">La lista se guarda antes de pedir el número y después ya no cambia. Con los dos datos, cualquiera repite la cuenta y le da lo mismo.</p>
      {datos && (
        <dl className="ca-tarjeta cb-dosdatos">
          {prueba.numeroAleatorio && (
            <div>
              <dt>Número al azar</dt>
              <dd>{prueba.numeroAleatorio}</dd>
            </div>
          )}
          {prueba.huellaLista && (
            <div>
              <dt>Huella de la lista</dt>
              <dd>{prueba.huellaLista}</dd>
            </div>
          )}
          {prueba.comoRepetir && <p>{prueba.comoRepetir}</p>}
        </dl>
      )}
      <EnlacesCelular>
        {!datos && (prueba.numeroAleatorio || prueba.huellaLista || prueba.comoRepetir) && <EnlaceCelular alTocar={() => setDatos(true)}>Ver los dos datos</EnlaceCelular>}
        <EnlaceCelular alTocar={() => descargar('documento')}>Descargar la prueba en PDF</EnlaceCelular>
      </EnlacesCelular>
      <DockCelular etiqueta="La prueba">
        <button type="button" className="cl-btn cl-btn--secundario" aria-label="Descargar la lista sellada" disabled={ocupado} onClick={() => descargar('lista')}>
          <Icono nombre="descargar" tamano={20} />
          Descargar
        </button>
        <button type="button" className="cl-btn" onClick={compartir}>
          <Icono nombre="compartir" tamano={20} />
          Compartir
        </button>
      </DockCelular>
    </>
  );
}
