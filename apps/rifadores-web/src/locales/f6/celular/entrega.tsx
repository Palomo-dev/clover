'use client';

/** R16 · Entrega del premio en celular, igual que la app (`app/rifa/[id]/entrega.tsx` y `EntregaServidor`). Los datos y las etapas son los de `entrega.tsx`. */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { formatearFecha } from '@clover/datos-rifadores';
import { AreaTexto, Avatar, Bloque, Boton, Campo, Chip, Entrada, Icono, useIdioma } from '@clover/ui-web';
import { horaCorta } from '../entrega-combo';
import { PasosApp } from './marco-rifa';
import { CifraApp, DockApp, FilasDatoApp, SeccionApp, TarjetaApp, type FilaDato } from './piezas';

/** Título grande de la página, con una frase debajo. */
export function TituloApp({ children, detalle }: { children: string; detalle?: string | undefined }) {
  const { t } = useIdioma();
  return (
    <div className="rwa-titulo">
      <h1 className="rwa-h1">{t(children)}</h1>
      {detalle ? <p className="rwa-cuerpo is-2">{t(detalle)}</p> : null}
    </div>
  );
}

/** «Paso 1 de 4 · Coordinar», pegada debajo de la cabecera. */
export function BarraPasosApp({ actual, nombres, etiqueta = 'Avance de la entrega', nota }: { actual: number; nombres: readonly string[]; etiqueta?: string; /** A la derecha: de qué rifa es. */ nota?: string }) {
  const { t } = useIdioma();
  const nombre = t(nombres[actual - 1] ?? '');
  return (
    <div className="rwa-pasos" role="progressbar" aria-label={t(etiqueta)} aria-valuemin={1} aria-valuemax={nombres.length} aria-valuenow={actual} aria-valuetext={`${t(`Paso ${actual} de ${nombres.length}`)}: ${nombre}`}>
      <span aria-hidden="true">
        {nombres.map((n, i) => (
          <i key={n} className={i < actual ? 'is-hecho' : undefined} />
        ))}
      </span>
      <div className="rwa-entre">
        <p className="rwa-rotulo is-verde">{`${t(`Paso ${actual} de ${nombres.length}`)} · ${nombre}`}</p>
        {nota ? <p className="rwa-datopie is-2">{nota}</p> : null}
      </div>
    </div>
  );
}

/** Quién ganó, con su botón para escribirle. */
export function PersonaApp({ nombre, corto, lineas, chat }: { nombre: string; corto: string; lineas: readonly (string | undefined)[]; chat: string }) {
  const { t } = useIdioma();
  return (
    <section className="rwa-persona" aria-label={t('Quién ganó')}>
      <div className="rwa-tarjeta">
        <Avatar nombre={nombre} tamano={40} decorativo />
        <div>
          <h2 className="rwa-h3">{nombre}</h2>
          {lineas.filter((x): x is string => Boolean(x)).map((x) => (
            <p key={x} className="rwa-pie is-2">{t(x)}</p>
          ))}
        </div>
        <Link className="cl-btn-icono cl-btn-icono--tinta" aria-label={t(`Escribirle a ${corto}`)} href={chat}>
          <Icono nombre="mensajes" />
        </Link>
      </div>
      <p className="rwa-pie is-2">{t('Usa estos datos solo para la entrega del premio.')}</p>
    </section>
  );
}

/** La cita en grande: «22 ene · 10:00». */
export function CitaApp({ rotulo, cifra, lugar, quien, comentario }: { rotulo: string; cifra: string; lugar?: string; quien?: string; comentario?: string | undefined }) {
  const { t } = useIdioma();
  return (
    <Bloque tono="menta" className="rwa-bloque rwa-cita" aria-label={t('La cita')}>
      <p className="rwa-pief">{t(rotulo)}</p>
      <CifraApp valor={cifra} />
      {lugar ? <p className="rwa-fuerte">{lugar}</p> : null}
      {quien ? <p className="rwa-fuerte">{t(`Entrega ${quien}`)}</p> : null}
      {comentario ? <p className="rwa-cuerpo">«{comentario}»</p> : null}
    </Bloque>
  );
}

// ---------------------------------------------------------------- La propuesta

type CampoCita = 'fecha' | 'hora' | 'lugar' | 'quien' | 'telefono';

export function PropuestaCelular({
  corto,
  elPremio,
  persona,
  f,
  errores,
  cambiar,
  normalizar,
  abrirCalendario,
  enviar,
  enviando,
  aceptar,
  limite,
  dias,
  escena,
  vencio,
  franjas,
  bloqueo,
}: {
  corto: string;
  elPremio: string;
  persona: ReactNode;
  f: Record<CampoCita, string>;
  errores: Partial<Record<CampoCita, string>>;
  cambiar: (k: CampoCita, normalizar?: (v: string) => string) => (v: string) => void;
  normalizar: { fecha: (v: string) => string; hora: (v: string) => string };
  abrirCalendario: () => void;
  enviar: () => void;
  enviando: boolean;
  aceptar?: string | undefined;
  limite?: string | undefined;
  dias?: number | undefined;
  escena: boolean;
  vencio?: string | undefined;
  /** Las horas que recibe el servidor; sin ellas se escribe la hora. */
  franjas: readonly string[];
  /** Por qué todavía no se puede proponer. */
  bloqueo?: string | undefined;
}) {
  const { t } = useIdioma();
  const conError = (k: CampoCita) => (errores[k] ? { error: t(errores[k]) } : {});
  const maximo = !escena && limite ? { ayuda: t(`Máximo el ${formatearFecha(limite)}.`) } : {};
  const fecha = (
    <Campo etiqueta={t('Fecha')} {...maximo} {...conError('fecha')}>
      <Entrada
        valor={f.fecha}
        alCambiar={cambiar('fecha', normalizar.fecha)}
        inputMode="numeric"
        placeholder="DD/MM/AAAA"
        autoComplete="off"
        final={
          <button type="button" className="rw-entrada-boton" aria-label={t('Abrir el calendario')} onClick={abrirCalendario}>
            <Icono nombre="fecha" tamano={20} />
          </button>
        }
      />
    </Campo>
  );
  const hora = franjas.length ? (
    <div className="rwa-franjas" role="group" aria-label={t('Hora')}>
      <p className="rwa-pief">{t('Hora')}</p>
      <div className="rwa-chips">
        {franjas.map((x) => (
          <Chip key={x} seleccionado={f.hora === x} alPresionar={() => cambiar('hora')(x)}>{t(horaCorta(x))}</Chip>
        ))}
      </div>
      {errores.hora ? <p className="rwa-falta rwa-pie" role="alert">{t(errores.hora)}</p> : null}
    </div>
  ) : (
    <Campo etiqueta={t('Hora')} {...conError('hora')}>
      <Entrada valor={f.hora} alCambiar={cambiar('hora', normalizar.hora)} inputMode="numeric" placeholder="HH:MM" autoComplete="off" iconoFinal="reloj" />
    </Campo>
  );
  return (
    <>
      <TituloApp detalle={aceptar ? `${corto} necesita saber dónde y con quién se ve.` : `Propón cuándo y dónde le entregas ${elPremio}.`}>{aceptar ? 'Dile dónde se ven' : `Coordina con ${corto}`}</TituloApp>
      {vencio ? <div className="rwa-tarjeta rwa-tarjeta--gris"><p className="rwa-cuerpo">{t(vencio)}</p></div> : null}
      {bloqueo ? <p className="rwa-cuerpo is-2">{t(bloqueo)}</p> : null}
      {persona}
      <form
        className="rwa-form"
        aria-label={t('Datos de la entrega')}
        noValidate
        onSubmit={(ev) => {
          ev.preventDefault();
          enviar();
        }}
      >
        {aceptar ? (
          <CitaApp rotulo="Te propuso" cifra={aceptar} />
        ) : escena ? (
          <div className="rwa-form__cuando">
            <div>
              {fecha}
              {hora}
            </div>
            {limite && dias && !errores.fecha ? <p className="rwa-rotulo is-2">{t(`Debe ser antes del ${formatearFecha(limite)}, ${dias} días desde que Clover verificó a quien ganó.`)}</p> : null}
          </div>
        ) : (
          <>
            {fecha}
            {hora}
          </>
        )}
        <Campo etiqueta={t('Lugar')} {...(escena && !errores.lugar ? { ayuda: t('Escribe la dirección completa, con ciudad.') } : {})} {...conError('lugar')}>
          <AreaTexto valor={f.lugar} alCambiar={cambiar('lugar')} placeholder={t('Dirección y ciudad')} autoComplete="off" />
        </Campo>
        <Campo etiqueta={t('Quién entrega')} {...conError('quien')}>
          <Entrada valor={f.quien} alCambiar={cambiar('quien')} placeholder={t('Nombre completo')} autoComplete="off" />
        </Campo>
        <Campo etiqueta={t('Teléfono de quien entrega')} ayuda={t(`Solo lo ve ${corto}.`)} {...conError('telefono')}>
          <Entrada tipo="telefono" mono valor={f.telefono} alCambiar={cambiar('telefono')} autoComplete="off" />
        </Campo>
        <DockApp>
          <Boton type="submit" variante="compra" cargando={enviando} deshabilitado={Boolean(bloqueo)}>{t(aceptar ? 'Aceptar la cita' : 'Enviar la propuesta')}</Boton>
        </DockApp>
      </form>
    </>
  );
}

// ---------------------------------------------------------------- Esperando a quien ganó, o con la cita lista

export function CoordinadaCelular({
  momento,
  corto,
  elPremio,
  persona,
  cifra,
  lugar,
  quien,
  comentario,
  limite,
  ayuda,
  acta,
  alAceptar,
  alCambiar,
  enviando,
}: {
  momento: 'enviada' | 'contrapropuesta' | 'confirmada';
  corto: string;
  elPremio: string;
  persona: ReactNode;
  cifra: string;
  lugar: string;
  quien: string;
  comentario?: string | undefined;
  /** «Entrega el premio a más tardar el…»: solo con el servidor. */
  limite?: string | undefined;
  ayuda?: string | undefined;
  acta: { texto: string; abierta: boolean; alEmpezar: () => void };
  alAceptar: () => void;
  /** Sin esto, la cita ya no se puede cambiar. */
  alCambiar?: (() => void) | undefined;
  enviando: boolean;
}) {
  const { t } = useIdioma();
  const confirmada = momento === 'confirmada';
  const suya = momento === 'contrapropuesta';
  return (
    <>
      <TituloApp detalle={confirmada ? `Lleva ${elPremio}, los papeles y tu celular con batería.` : suya ? 'Acéptala o cambia la propuesta.' : 'Te avisamos cuando confirme o te proponga otra hora.'}>
        {confirmada ? `${corto} confirmó` : suya ? `${corto} te propone otra cita` : `Esperamos a ${corto}`}
      </TituloApp>
      <CitaApp rotulo={confirmada ? 'Se ven el' : suya ? 'Te propuso' : 'Le propusiste'} cifra={cifra} lugar={lugar} quien={quien} {...(suya ? { comentario } : {})} />
      {persona}
      {confirmada ? (
        <SeccionApp titulo="Ese día" arriba={0}>
          <PasosApp
            pasos={[
              { titulo: 'Pide permiso y toma las fotos', estado: 'actual' },
              { titulo: 'Firman los dos en tu celular', estado: 'pendiente' },
              { titulo: 'Registras la entrega', detalle: 'Antes de irte', estado: 'pendiente' },
            ]}
          />
          {ayuda ? <p className="rwa-cuerpo is-2">{t(ayuda)}</p> : null}
        </SeccionApp>
      ) : null}
      {limite ? <p className="rwa-pie is-2">{t(`Entrega ${elPremio} a más tardar el ${formatearFecha(limite)}.`)}</p> : null}
      {alCambiar ? <Boton variante="secundario" bloque onClick={alCambiar}>{t(confirmada ? 'Cambiar la cita' : 'Cambiar la propuesta')}</Boton> : null}
      {confirmada ? (
        <DockApp>
          <Boton variante="compra" deshabilitado={!acta.abierta} onClick={acta.alEmpezar}>{t(acta.texto)}</Boton>
        </DockApp>
      ) : suya ? (
        <DockApp>
          <Boton variante="compra" cargando={enviando} aria-label={t(`Aceptar la propuesta de ${corto}`)} onClick={alAceptar}>{t('Aceptar')}</Boton>
        </DockApp>
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------- Registrada, con observaciones o validada

export function CerradaCelular({
  etapa,
  enGrande,
  texto,
  destino,
  observacion,
  perfil,
  filas,
  fotosYFirmas,
  bajar,
  declaracion,
  persona,
  alCorregir,
}: {
  etapa: 'registrada' | 'validada' | 'observaciones';
  /** «Premio entregado» a 42. */
  enGrande: boolean;
  texto: string;
  destino: { texto: string; href: string };
  observacion?: { titulo: string; texto: string; pie?: string | undefined };
  perfil?: ReactNode;
  filas: readonly FilaDato[];
  fotosYFirmas?: ReactNode;
  bajar: ReactNode;
  declaracion?: ReactNode;
  persona: ReactNode;
  alCorregir: () => void;
}) {
  const { t } = useIdioma();
  return (
    <>
      {etapa === 'observaciones' && observacion ? (
        <section className="rwa-tarjeta rwa-corrige" role="alert">
          <h1 className="rwa-h2"><Icono nombre="alerta" />{t(observacion.titulo)}</h1>
          <p className="rwa-cuerpo">{t(observacion.texto)}</p>
          {observacion.pie ? <p className="rwa-pie is-2">{t(observacion.pie)}</p> : null}
        </section>
      ) : etapa === 'validada' ? (
        <Bloque tono="trebol" className="rwa-bloque rwa-bloque--8 rwa-entregado">
          <h1 className={`rwa-h1${enGrande ? ' is-grande' : ''}`}>{t('Premio entregado')}</h1>
          <p className="rwa-fuerte">{t(texto)}</p>
          <Link className="cl-btn" href={destino.href}>{t(destino.texto)}</Link>
        </Bloque>
      ) : (
        <Bloque tono="menta" role="status" className="rwa-bloque rwa-bloque--8">
          <h1 className="rwa-h1">{t('Clover está revisando tu acta')}</h1>
          <p className="rwa-fuerte">{t(texto)}</p>
        </Bloque>
      )}
      {perfil ? <div className="rwa-tarjeta rwa-perfil">{perfil}</div> : null}
      <TarjetaApp className="rwa-tarjeta--datos">
        <FilasDatoApp filas={filas} />
      </TarjetaApp>
      {fotosYFirmas}
      {bajar}
      {declaracion}
      {persona}
      {etapa === 'observaciones' ? (
        <DockApp>
          <Boton variante="compra" onClick={alCorregir}>{t('Corregir el acta')}</Boton>
        </DockApp>
      ) : null}
    </>
  );
}
