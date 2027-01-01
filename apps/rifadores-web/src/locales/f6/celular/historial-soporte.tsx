'use client';

/** Historial · Soporte en celular, igual que la app (`src/pantallas/historial/soporte.tsx`). Solo dibuja: lo que se envía y se lee está en `historial/soporte.tsx`. */
import Link from 'next/link';
import { Fragment, useEffect, useRef, useState } from 'react';
import { formatearCantidad, formatearFecha, formatearHora, MAX_ADJUNTOS_CASO, type CasoSoporte, type DetalleCaso } from '@clover/datos-rifadores';
import { AreaTexto, Boton, BotonIcono, Burbuja, Campo, Chat, Chip, DiaChat, Icono, Logo, Selector, useIdioma } from '@clover/ui-web';
import { diaCorto } from '@/locales/f7m/comun';
import { DialogoDatosPersonales, DialogoTerminos } from '@/locales/marco/legales';
import type { Capturas } from '../historial/capturas';
import { HORARIO, hoyIso, MAX_MENSAJE, pesoArchivo, RESPUESTAS, rutaVista, TEMAS, type DatosHistorial, type Respuesta } from '../historial/datos';
import { TituloApp } from './entrega';
import { MarcoHistorial } from './historial';
import { FilaArchivoApp } from './historial-documentos';
import { DialogoApp, DockApp, EstadoApp, FilaApp, GrupoApp, HojaApp, SeccionApp } from './piezas';

const VISIBLES = 3;
const SOPORTE = '/historial?seccion=soporte';

export function SoporteHistorial({ d, abrirPrimera }: { d: DatosHistorial; abrirPrimera?: boolean }) {
  const { t } = useIdioma();
  const [todos, setTodos] = useState(false);
  const [respuesta, setRespuesta] = useState<Respuesta | null>(abrirPrimera ? (RESPUESTAS[0] ?? null) : null);
  const [legal, setLegal] = useState<'terminos' | 'datos' | null>(null);
  const casos = todos ? d.casos : d.casos.slice(0, VISIBLES);
  return (
    <>
      <p className="rwa-cuerpo">{t(`Te respondemos ${HORARIO}, hora de Bogotá.`)}</p>
      <Link className="rwa-tarjeta rwa-asistente" href="/asistente">
        <span className="rwa-asistente__logo" aria-hidden="true"><Logo variante="simbolo_negativo_sinfondo" alto={35} alt="" /></span>
        <span>
          <b className="rwa-h3">{t('Asistente de Clover')}</b>
          <span className="rwa-pie is-2">{t('Inteligencia artificial · responde al instante')}</span>
        </span>
        <Icono nombre="adelante" tamano={20} />
      </Link>
      <SeccionApp arriba={0} titulo="Tus casos">
        {casos.length ? <GrupoApp>{casos.map((c) => <FilaCaso key={c.id} caso={c} />)}</GrupoApp> : <p className="rwa-pie is-2">{t('Aquí quedan las conversaciones con Soporte.')}</p>}
        {d.casos.length > casos.length ? <Boton variante="secundario" bloque onClick={() => setTodos(true)}>{t('Ver todos los casos')}</Boton> : null}
      </SeccionApp>
      <SeccionApp arriba={0} titulo="Respuestas rápidas">
        <GrupoApp>
          {RESPUESTAS.map((r) => <FilaApp key={r.pregunta} icono={r.icono} titulo={r.pregunta} alTocar={() => setRespuesta(r)} />)}
          <FilaApp icono="info" titulo="Preguntas frecuentes" href="/preguntas-frecuentes" />
        </GrupoApp>
      </SeccionApp>
      <SeccionApp arriba={0} titulo="Textos legales">
        <GrupoApp>
          <FilaApp icono="documento" titulo="Términos para rifadores" alTocar={() => setLegal('terminos')} />
          <FilaApp icono="candado" titulo="Tratamiento de datos personales" alTocar={() => setLegal('datos')} />
        </GrupoApp>
      </SeccionApp>
      <DockApp>
        <Boton href={rutaVista('escribir')} comoEnlace={Link}>{t('Escribir a Soporte')}</Boton>
      </DockApp>
      {respuesta ? (
        <HojaApp
          titulo={t(respuesta.titulo)}
          alCerrar={() => setRespuesta(null)}
          acciones={
            <>
              <Boton onClick={() => setRespuesta(null)}>{t('Entendido')}</Boton>
              <Boton variante="secundario" href={rutaVista('escribir')} comoEnlace={Link}>{t('Escribir a Soporte')}</Boton>
            </>
          }
        >
          <p className="rwa-cuerpo">{t(respuesta.texto)}</p>
          <p className="rwa-pie is-2">{t(respuesta.nota)}</p>
        </HojaApp>
      ) : null}
      <DialogoTerminos abierto={legal === 'terminos'} alCerrar={() => setLegal(null)} />
      <DialogoDatosPersonales abierto={legal === 'datos'} alCerrar={() => setLegal(null)} />
    </>
  );
}

function FilaCaso({ caso: c }: { caso: CasoSoporte }) {
  const { t } = useIdioma();
  const detalle = `${t(c.estado)} · ${formatearFecha(c.fecha)}`;
  return <FilaApp icono="mensajes" titulo={c.asunto} detalle={detalle} etiqueta={`${t(`Caso ${c.id}`)}: ${c.asunto}. ${detalle}`} href={rutaVista('caso', { caso: c.id })} />;
}

/** Las capturas que ya se eligieron y la entrada que las recibe. */
function CapturasApp({ de }: { de: Capturas }) {
  const { t } = useIdioma();
  const { ponerEntrada, recibir, archivos, error, quitar } = de;
  return (
    <>
      <input ref={ponerEntrada} type="file" hidden accept="image/jpeg,image/png,application/pdf" aria-label={t('Elegir una captura')} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; recibir(f); }} />
      {archivos.map((a, i) => <FilaArchivoApp key={`${a.name}-${i}`} listo nombre={a.name} detalle={pesoArchivo(a.size)} accion={{ texto: 'Quitar', etiqueta: `${t('Quitar')} ${a.name}`, alTocar: () => quitar(i) }} />)}
      {error ? <p className="rwa-pie is-alerta" role="alert">{t(error)}</p> : null}
    </>
  );
}

export interface PropsEscribirApp {
  tema: string;
  alTema: (t: string) => void;
  rifas: { valor: string; etiqueta: string }[];
  rifa: string;
  alRifa: (r: string) => void;
  texto: string;
  alTexto: (t: string) => void;
  /** Lo que falta o sobra en el texto. */
  problema: string | undefined;
  capturas: Capturas;
  error: string | null;
  enviando: boolean;
  puede: boolean;
  alEnviar: () => void;
}

export function EscribirApp(p: PropsEscribirApp) {
  const { t } = useIdioma();
  return (
    <MarcoHistorial soporte atras={SOPORTE}>
      <form className="rwa-form" onSubmit={(e) => { e.preventDefault(); p.alEnviar(); }}>
        <TituloApp>Escríbele a Soporte</TituloApp>
        <div className="rwa-pila8">
          <p className="rwa-pief" id="his-tema">{t('Sobre qué')}</p>
          <div className="rwa-chips" role="group" aria-labelledby="his-tema">
            {TEMAS.map((x) => <Chip key={x} seleccionado={p.tema === x} alPresionar={() => p.alTema(x)}>{t(x)}</Chip>)}
          </div>
        </div>
        <Campo etiqueta={t('Rifa')}><Selector opciones={p.rifas.map((o) => ({ ...o, etiqueta: t(o.etiqueta) }))} valor={p.rifa} alCambiar={p.alRifa} /></Campo>
        <div className="rwa-pila8">
          <Campo etiqueta={t('Cuéntanos qué pasó')} {...(p.problema ? { error: t(p.problema) } : {})}><AreaTexto filas={4} valor={p.texto} alCambiar={p.alTexto} /></Campo>
          {p.problema ? null : <p className="rwa-datopie is-2">{t(`${formatearCantidad(p.texto.length)} de ${formatearCantidad(MAX_MENSAJE)}`)}</p>}
        </div>
        <CapturasApp de={p.capturas} />
        {p.capturas.quedan > 0 ? (
          <Boton variante="secundario" compacto icono="imagen" type="button" className="rwa-suelto" onClick={p.capturas.elegir}>{t(p.capturas.archivos.length ? 'Agregar otra captura' : 'Agregar una captura')}</Boton>
        ) : (
          <p className="rwa-pie is-2">{t(`Puedes enviar hasta ${MAX_ADJUNTOS_CASO} capturas.`)}</p>
        )}
        {p.error ? <p className="rwa-pie is-alerta" role="alert">{t(p.error)}</p> : null}
        <DockApp><Boton type="submit" cargando={p.enviando} deshabilitado={!p.puede}>{t('Enviar')}</Boton></DockApp>
      </form>
    </MarcoHistorial>
  );
}

export function EnviadoApp({ caso, casos }: { caso: string; casos: readonly CasoSoporte[] }) {
  const { t } = useIdioma();
  const antes = casos.find((c) => c.id === caso)?.respuestaAntesDe;
  return (
    <EstadoApp
      nivel={1}
      icono="check"
      titulo="Recibimos tu mensaje"
      texto={`${t(`Caso ${caso}.`)} ${t(antes ? `Te respondemos aquí y por correo, máximo el ${formatearFecha(antes)} a las ${formatearHora(antes)}.` : `Te respondemos aquí y por correo, ${HORARIO}.`)}`}
      acciones={
        <>
          <Boton href={rutaVista('caso', { caso })} comoEnlace={Link}>{t('Ver el caso')}</Boton>
          <Boton variante="secundario" href={SOPORTE} comoEnlace={Link}>{t('Volver')}</Boton>
        </>
      }
    />
  );
}

export interface PropsCasoApp {
  caso: DetalleCaso;
  capturas: Capturas;
  borrador: string;
  alBorrador: (t: string) => void;
  ocupado: boolean;
  alEnviar: (t: string) => void;
  alCerrarCaso: () => void;
  /** Solo si hay una respuesta final que bajar. */
  alDescargar: (() => void) | undefined;
  avisos: React.ReactNode;
}

export function CasoApp({ caso, capturas, borrador, alBorrador, ocupado, alEnviar, alCerrarCaso, alDescargar, avisos }: PropsCasoApp) {
  const { t } = useIdioma();
  const [capa, setCapa] = useState<'menu' | 'cerrar' | null>(null);
  const fin = useRef<HTMLParagraphElement>(null);
  const cuantos = caso.mensajes.length;
  // Lo último a la vista, al abrir y con cada mensaje.
  useEffect(() => void fin.current?.scrollIntoView?.({ block: 'end' }), [cuantos]);
  const ultimo = caso.mensajes.at(-1);
  const nota = !caso.abierto
    ? `${t(caso.cerradoEn ? `Este caso está cerrado desde el ${formatearFecha(caso.cerradoEn)}.` : 'Este caso está cerrado.')} ${t('Si necesitas algo más, escríbenos.')}`
    : t(caso.respuestaAntesDe && ultimo?.autor === 'yo' ? `Te respondemos aquí y por correo, máximo el ${formatearFecha(caso.respuestaAntesDe)} a las ${formatearHora(caso.respuestaAntesDe)}.` : `Te respondemos aquí, ${HORARIO}.`);
  return (
    <MarcoHistorial
      soporte
      titulo="Soporte de Clover"
      subtitulo={`${t(`Caso ${caso.id}`)} · ${t(caso.estadoTexto.replace(' por ti', ''))}`}
      atras={SOPORTE}
      inicio={<span className="rwa-caja44" aria-hidden="true"><Icono nombre="info" tamano={24} /></span>}
      acciones={<BotonIcono icono="mas-opciones" etiqueta={t('Opciones del caso')} onClick={() => setCapa('menu')} />}
      capas={
        <>
          {capa === 'menu' ? (
            <HojaApp titulo={t(`Caso ${caso.id}`)} alCerrar={() => setCapa(null)}>
              <GrupoApp>
                {alDescargar ? <FilaApp icono="descargar" titulo="Descargar la respuesta" detalle="En PDF" alTocar={() => { setCapa(null); alDescargar(); }} /> : null}
                {caso.abierto ? <FilaApp icono="check" titulo="Cerrar el caso" detalle="Si ya lo resolviste" alTocar={() => setCapa('cerrar')} /> : null}
                <FilaApp icono="editar" titulo="Escribir otro caso" href={rutaVista('escribir')} />
              </GrupoApp>
            </HojaApp>
          ) : null}
          {capa === 'cerrar' ? (
            <DialogoApp
              titulo="¿Cerrar este caso?"
              texto="Ya no se puede escribir en él. Si vuelve a pasar, abres uno nuevo."
              alCerrar={() => setCapa(null)}
              acciones={
                <>
                  <Boton onClick={() => { setCapa(null); alCerrarCaso(); }}>{t('Cerrar el caso')}</Boton>
                  <Boton variante="secundario" onClick={() => setCapa(null)}>{t('Cancelar')}</Boton>
                </>
              }
            />
          ) : null}
          {avisos}
        </>
      }
    >
      <div className="rwa-hilo">
        <Chat etiqueta={t('Conversación con Soporte de Clover')}>
          {caso.mensajes.map((m, i) => {
            const dia = m.instante.slice(0, 10);
            return (
              <Fragment key={m.id}>
                {i === 0 || caso.mensajes[i - 1]?.instante.slice(0, 10) !== dia ? <DiaChat>{t(diaCorto(dia, hoyIso()))}</DiaChat> : null}
                {m.autor === 'sistema' ? (
                  <p className="rwa-pie is-2 is-centrado">{t(m.texto)}</p>
                ) : (
                  <div className={`rwa-globo${m.autor === 'yo' ? ' is-mio' : ''}`}>
                    <Burbuja tipo={m.autor === 'yo' ? 'propia' : 'ajena'} hora={formatearHora(m.instante)}>{m.texto}</Burbuja>
                    {m.adjuntos ? <span className="rwa-datopie is-2">{t(m.adjuntos === 1 ? 'Con 1 captura' : `Con ${m.adjuntos} capturas`)}</span> : null}
                  </div>
                )}
              </Fragment>
            );
          })}
        </Chat>
        <p className="rwa-pie is-2 is-centrado rwa-hilo__nota" ref={fin}>{nota}</p>
      </div>
      {caso.abierto ? (
        <div className="rwa-escribir">
          <CapturasApp de={capturas} />
          <form className="cl-redactar" onSubmit={(e) => { e.preventDefault(); if (borrador.trim()) alEnviar(borrador.trim()); }}>
            {capturas.quedan > 0 ? <BotonIcono icono="mas" variante="relleno" etiqueta={t('Adjuntar')} deshabilitado={ocupado} onClick={capturas.elegir} /> : null}
            <label className="cl-entrada">
              <span className="cl-solo-lector">{t('Mensaje')}</span>
              <input value={borrador} placeholder={t('Escribe un mensaje')} disabled={ocupado} enterKeyHint="send" onChange={(e) => alBorrador(e.target.value)} />
            </label>
            <BotonIcono icono="enviar" variante="compra" type="submit" etiqueta={t('Enviar')} deshabilitado={ocupado || !borrador.trim()} />
          </form>
        </div>
      ) : (
        <DockApp><Boton href={rutaVista('escribir')} comoEnlace={Link}>{t('Escribir a Soporte')}</Boton></DockApp>
      )}
    </MarcoHistorial>
  );
}
