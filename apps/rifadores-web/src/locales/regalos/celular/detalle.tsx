'use client';

/** Un regalo en celular, igual que la app (`app/rifa/[id]/regalos/[codigo].tsx`). `../detalle` lo carga y lo vuelve a mirar. */
import { useState } from 'react';
import { formatearCantidad, type Conversacion, type DetalleRegalo, type GanadorRegalo, type InstanteISO, type LecturaPrueba, type RegalosDeRifa, type Rifa } from '@clover/datos-rifadores';
import { Avatar, Bloque, Boton, Etiqueta, Logo, useIdioma } from '@clover/ui-web';
import { useRepositorio } from '@/datos/proveedor';
import { LineaApp, DialogoApp, DockApp, FilaApp, GrupoApp, SeccionApp, TarjetaApp, sinCorte } from '@/locales/f6/celular/piezas';
import { MarcoRifaApp } from '@/locales/f6/celular/marco-rifa';
import { AvisoFlotante } from '@/locales/kit';
import { mensajeDe, rutaRegalos } from '../comun';
import { diaYHora, personas, vistaDe } from '../logica';
import { AvisoApp, Caja52, DosCifrasApp, FalloApp, NotaRegaloApp } from './comun';
import { Eleccion, HojaCanal, HojaDatos, HojaFecha, HojaResponder, HojaSubir, HojaVerPrueba, TuPrueba } from './hojas';
import { bloqueDe, falta, filaDe, pasosDe, type AccionGanador } from './logica';

type Capa =
  | { tipo: 'adelantar' | 'fecha' | 'cancelar' | 'eleccion' | 'canal' }
  | { tipo: 'datos' | 'subir' | 'ver' | 'responder'; g: GanadorRegalo }
  | { tipo: 'revisar'; g: GanadorRegalo; archivo: { nombre: string; file?: File }; previa?: LecturaPrueba }
  | null;

/** Las previas que son una capa sobre el detalle, con los datos de ejemplo. */
function capaDePrevia(estado: string, r: DetalleRegalo): Capa {
  if (estado === 'adelantar' || estado === 'fecha' || estado === 'cancelar' || estado === 'canal') return { tipo: estado };
  if (estado === 'prueba') return { tipo: 'eleccion' };
  const g = r.ganadores[0];
  if (!g) return null;
  if (estado === 'datos' || estado === 'subir') return { tipo: estado, g };
  if (estado === 'ver-prueba') return { tipo: 'ver', g };
  if (estado === 'leyendo' || estado === 'no-coincide') {
    const coincide = estado === 'leyendo';
    return { tipo: 'revisar', g, archivo: { nombre: 'comprobante.png' }, previa: { coincide, valor: coincide ? r.valor : r.valor / 10, fecha: '2026-11-30T09:22:00-05:00', destino: 'laura.ejemplo@correo.co', chequeos: [] } };
  }
  return null;
}

const ACCION: Record<AccionGanador, string> = { entregar: 'Entregar', 'ver-prueba': 'Ver la prueba', 'subir-otra': 'Subir otra prueba', escribir: 'Escribirle' };

export function DetalleCelular({ rifa, r, ahora, de, canal, previa, avisoInicial, alCambiar, alEscribir }: { rifa: Rifa; r: DetalleRegalo; ahora: InstanteISO; de: RegalosDeRifa; canal?: Conversacion | undefined; /** `?estado=`, solo con el ejemplo. */ previa: string; avisoInicial: string; alCambiar: (r: DetalleRegalo) => void; alEscribir: (g: GanadorRegalo) => void }) {
  const { t } = useIdioma();
  const repo = useRepositorio();
  const [capa, setCapa] = useState<Capa>(() => capaDePrevia(previa, r));
  const [aviso, setAviso] = useState(avisoInicial);
  const [haciendo, setHaciendo] = useState(false);
  const [fallo, setFallo] = useState('');
  const vista = vistaDe(r);
  const cerrar = () => {
    setCapa(null);
    setFallo('');
  };
  const avisoApp = aviso ? <AvisoFlotante key={aviso} texto={t(aviso)} alCerrar={() => setAviso('')} /> : null;
  const marco = { rifa, tono: null, titulo: '', propio: true, aire: 24 } as const;

  /** Elegir ya o cancelar: si el servidor dice que no, se muestra tal cual. */
  const hacer = async (accion: () => Promise<DetalleRegalo>, listo: string, siFalla: string) => {
    setHaciendo(true);
    setFallo('');
    try {
      alCambiar(await accion());
      setCapa(null);
      if (listo) setAviso(listo);
    } catch (e) {
      setFallo(mensajeDe(e, siFalla));
    } finally {
      setHaciendo(false);
    }
  };

  if (capa?.tipo === 'eleccion')
    return (
      <MarcoRifaApp {...marco} atras={cerrar} capas={avisoApp}>
        <Eleccion r={r} alAvisar={setAviso} />
      </MarcoRifaApp>
    );
  if (capa?.tipo === 'revisar') {
    const { g } = capa;
    return (
      <MarcoRifaApp rifa={rifa} tono={null} titulo="Tu prueba" aire={24} atras={cerrar}>
        <TuPrueba
          r={r}
          g={g}
          archivo={capa.archivo}
          previa={capa.previa}
          alSubirOtra={() => setCapa({ tipo: 'subir', g })}
          alGuardada={(d, coincide) => {
            alCambiar(d);
            cerrar();
            setAviso(coincide ? `Guardamos la prueba. ${g.alias} ya puede confirmar.` : 'Guardamos la prueba. La revisa una persona de Clover.');
          }}
        />
      </MarcoRifaApp>
    );
  }

  const actuar = (g: GanadorRegalo, a: AccionGanador) => (a === 'escribir' ? alEscribir(g) : setCapa({ tipo: a === 'entregar' ? 'datos' : a === 'ver-prueba' ? 'ver' : 'subir', g }));
  const capas = (
    <>
      {capa?.tipo === 'adelantar' ? (
        <DialogoApp
          titulo="¿Elegir ahora?"
          texto={`El sistema elige ${personas(r.cantidad)} entre las ${formatearCantidad(r.participan ?? 0)} que ya compraron. No se puede repetir ni cambiar.`}
          alCerrar={cerrar}
          acciones={
            <>
              <Boton cargando={haciendo} onClick={() => void hacer(() => repo.elegirRegaloAhora(r.codigo), '', 'No pudimos elegir. Intenta de nuevo.')}>{t('Elegir ahora')}</Boton>
              <Boton variante="secundario" deshabilitado={haciendo} onClick={cerrar}>{t('Esperar')}</Boton>
            </>
          }
        >
          {fallo ? <FalloApp>{fallo}</FalloApp> : null}
        </DialogoApp>
      ) : null}
      {capa?.tipo === 'cancelar' ? (
        <DialogoApp
          titulo="¿Cancelar el regalo?"
          texto={`Les avisamos a las ${personas(r.participan ?? 0)} que ya no se hará. Solo puedes hacerlo antes de que se elija.`}
          alCerrar={cerrar}
          acciones={
            <>
              <Boton variante="destructivo" cargando={haciendo} onClick={() => void hacer(() => repo.cancelarRegalo(r.codigo), 'Cancelaste el regalo. Ya les avisamos.', 'No pudimos cancelarlo. Intenta de nuevo.')}>{t('Cancelar el regalo')}</Boton>
              <Boton variante="secundario" deshabilitado={haciendo} onClick={cerrar}>{t('Mantenerlo')}</Boton>
            </>
          }
        >
          {fallo ? <FalloApp>{fallo}</FalloApp> : null}
        </DialogoApp>
      ) : null}
      {capa?.tipo === 'fecha' ? (
        <HojaFecha
          r={r}
          ahora={ahora}
          antesDe={de.antesDe}
          alCerrar={cerrar}
          alGuardar={async (f) => {
            const d = await repo.cambiarFechaRegalo(r.codigo, f);
            alCambiar(d);
            cerrar();
            setAviso(`Listo. Se elige el ${diaYHora(d.elegirEn).toLowerCase()}.`);
          }}
        />
      ) : null}
      {capa?.tipo === 'datos' ? <HojaDatos r={r} g={capa.g} alCerrar={cerrar} alSeguir={() => setCapa({ tipo: 'subir', g: capa.g })} /> : null}
      {capa?.tipo === 'subir' ? <HojaSubir alCerrar={cerrar} alElegir={(file) => setCapa({ tipo: 'revisar', g: capa.g, archivo: { nombre: file.name, file } })} /> : null}
      {capa?.tipo === 'ver' ? <HojaVerPrueba r={r} g={capa.g} alCerrar={cerrar} alSubir={() => setCapa({ tipo: 'subir', g: capa.g })} /> : null}
      {capa?.tipo === 'responder' ? (
        <HojaResponder
          g={capa.g}
          alCerrar={cerrar}
          alEnviar={async (x) => {
            alCambiar(await repo.responderReclamoRegalo(r.codigo, capa.g.id, x));
            cerrar();
            setAviso('Listo. Lo lee una persona de Clover.');
          }}
        />
      ) : null}
      {capa?.tipo === 'canal' && canal ? (
        <HojaCanal
          r={r}
          alCerrar={cerrar}
          alPublicar={async (x) => {
            await repo.enviarMensaje(canal.id, x);
            cerrar();
            setAviso('Lo publicaste en el canal.');
          }}
        />
      ) : null}
      {avisoApp}
    </>
  );
  const atras = rutaRegalos(rifa.id);

  if (vista === 'eligiendo')
    return (
      <MarcoRifaApp {...marco} noche atras={atras} capas={capas}>
        <div className="rwa-eligiendo">
          <Logo variante="simbolo_negativo_sinfondo" alto={48} alt="" />
          <div role="status">
            <h1 className="rwa-h1">{t(r.participan ? `Eligiendo entre ${personas(r.participan)}` : 'Eligiendo')}</h1>
            <p className="rwa-fuerte is-menta">{t(r.listaCerrada ? `La lista quedó cerrada a las ${r.listaCerrada.slice(11, 16)}. Nadie la puede cambiar.` : 'La lista se está cerrando.')}</p>
          </div>
          <span className="rwa-celdas" aria-hidden="true">
            {Array.from({ length: 84 }, (_, i) => (
              <i key={i} className={i === 23 || i === 61 ? 'is-elegida' : undefined} />
            ))}
          </span>
          <p className="rwa-pie">{t('Puede tardar un par de minutos. Puedes salir y volver.')}</p>
        </div>
      </MarcoRifaApp>
    );

  const programado = vista === 'programado';
  const bloque = programado || vista === 'cancelado' ? null : bloqueDe(r);
  const urgente = r.ganadores.find((g) => g.estado === 'atrasado') ?? r.ganadores.find((g) => g.estado === 'en_revision');
  const cuerpo = bloque ? (
    <>
      <Etiqueta tono="activa" {...(bloque.icono ? { icono: bloque.icono } : {})}>{t(bloque.etiqueta)}</Etiqueta>
      <h1 className="rwa-h1">{t(bloque.titulo)}</h1>
      <p className="rwa-fuerte">{t(sinCorte(bloque.texto))}</p>
      {vista === 'vencido' && urgente ? <Boton bloque onClick={() => setCapa({ tipo: 'datos', g: urgente })}>{t('Entregar ahora')}</Boton> : null}
      {vista === 'reclamo' && urgente ? (
        <div className="rwa-junto">
          {urgente.reclamo ? <Boton bloque icono="mensajes" onClick={() => alEscribir(urgente)}>{t(`Escribirle a ${urgente.alias}`)}</Boton> : null}
          <Boton bloque variante={urgente.reclamo ? 'secundario' : 'principal'} onClick={() => setCapa({ tipo: 'subir', g: urgente })}>{t('Subir otra prueba')}</Boton>
        </div>
      ) : null}
    </>
  ) : null;
  const orden = [...r.ganadores].sort((a, b) => Number(filaDe(b, ahora).accion !== undefined) - Number(filaDe(a, ahora).accion !== undefined));

  return (
    <MarcoRifaApp {...marco} atras={atras} capas={capas}>
      {programado || vista === 'cancelado' ? (
        <div className="rwa-junto">
          <Bloque tono="pino" className="rwa-bloque rwa-bloque--4">
            <span className="rwa-entre rwa-regalo__alto">
              <Caja52 />
              <Etiqueta tono={programado ? 'exito' : 'pendiente'} {...(programado ? { icono: 'check' as const } : {})}>{t(programado ? 'Programado' : 'Cancelado')}</Etiqueta>
            </span>
            {programado ? (
              <h1>
                <span className="rwa-pief is-menta">{t('Falta')} </span>
                <span className="rwa-falta40">{t(falta(r.elegirEn, ahora))}</span>
              </h1>
            ) : (
              <h1 className="rwa-h1">{t('Este regalo no se hizo')}</h1>
            )}
            <p className="rwa-fuerte">{sinCorte(r.que)}</p>
            <p className="rwa-fuerte">{t(programado ? diaYHora(r.elegirEn) : 'Lo cancelaste antes de que se eligiera. Ya les avisamos a quienes participaban.')}</p>
          </Bloque>
          {programado ? <DosCifrasApp pares={[{ rotulo: 'Participan', valor: formatearCantidad(r.participan ?? de.participan) }, { rotulo: 'Ganadores', valor: String(r.cantidad) }]} /> : null}
        </div>
      ) : (
        <div className="rwa-junto">
          {bloque?.tono === 'aviso' ? <AvisoApp>{cuerpo}</AvisoApp> : <Bloque tono={bloque?.tono ?? 'menta'} className="rwa-bloque rwa-bloque--4 rwa-caso">{cuerpo}</Bloque>}
          {orden
            .filter((g) => !(vista === 'vencido' && g === urgente))
            .map((g) => {
              const f = filaDe(g, ahora);
              const accion = f.accion === 'subir-otra' ? undefined : f.accion;
              return (
                <TarjetaApp key={g.id}>
                  <div className="rwa-ganador">
                    <Avatar nombre={g.alias} {...(g.foto ? { imagen: g.foto } : {})} tamano={40} decorativo />
                    <div>
                      <h2 className="rwa-h3">{g.alias}</h2>
                      <p className="rwa-pie is-2">{t(f.apoyo)}</p>
                      {g.suplente ? <p className="rwa-pie is-2">{t('Entró en lugar de otra persona')}</p> : null}
                    </div>
                    <Etiqueta tono={f.tono}>{t(f.estado)}</Etiqueta>
                  </div>
                  {accion ? <Boton bloque compacto variante={accion === 'entregar' || vista === 'sin-datos' ? 'principal' : 'secundario'} aria-label={`${t(ACCION[accion])}: ${g.alias}`} onClick={() => actuar(g, accion)}>{t(ACCION[accion])}</Boton> : null}
                </TarjetaApp>
              );
            })}
          {r.conPrueba && vista !== 'vencido' && vista !== 'reclamo' && vista !== 'sin-datos' ? (
            <GrupoApp>
              <FilaApp icono="azar" titulo="Cómo se eligió" detalle={`Prueba ${r.codigo}`} alTocar={() => setCapa({ tipo: 'eleccion' })} />
            </GrupoApp>
          ) : null}
          {vista === 'completo' ? (
            <GrupoApp>
              <FilaApp icono="video" titulo="Hacer un video" detalle="Cuéntalo en Descubrir" href="/videos/nuevo" />
            </GrupoApp>
          ) : null}
          {vista === 'vencido' ? <NotaRegaloApp>Si sigue así, lo revisa una persona de Clover.</NotaRegaloApp> : null}
          {vista === 'sin-datos' ? <NotaRegaloApp>No cuenta como atraso tuyo.</NotaRegaloApp> : null}
          {vista === 'reclamo' && urgente?.reclamo ? (
            <TarjetaApp className="rwa-tarjeta--8">
              <p className="rwa-fuerte">«{urgente.reclamo.motivo}»</p>
              {urgente.reclamo.detalle ? <p className="rwa-pie">{urgente.reclamo.detalle}</p> : null}
              {urgente.reclamo.respuesta ? <p className="rwa-pie is-2">{t('Respondiste:')} {urgente.reclamo.respuesta}</p> : null}
              {urgente.puede.responder && !urgente.reclamo.respuesta ? <Boton compacto bloque variante="secundario" onClick={() => setCapa({ tipo: 'responder', g: urgente })}>{t('Contarle a Clover qué pasó')}</Boton> : null}
            </TarjetaApp>
          ) : null}
        </div>
      )}
      {programado || vista === 'ganadores' || vista === 'espera' ? (
        <SeccionApp arriba={0} titulo="Cómo va">
          <TarjetaApp>
            <LineaApp pasos={pasosDe(r)} />
          </TarjetaApp>
          {programado && (r.puede.cambiarFecha || r.puede.cancelar) ? (
            <GrupoApp>
              {r.puede.cambiarFecha ? <FilaApp icono="fecha" titulo="Cambiar la fecha" alTocar={() => setCapa({ tipo: 'fecha' })} /> : null}
              {r.puede.cancelar ? <FilaApp icono="cerrar" titulo="Cancelar el regalo" alTocar={() => setCapa({ tipo: 'cancelar' })} /> : null}
            </GrupoApp>
          ) : null}
        </SeccionApp>
      ) : null}
      {vista === 'ganadores' || programado ? <NotaRegaloApp /> : null}
      {programado && r.puede.elegirAhora ? (
        <DockApp>
          <Boton onClick={() => setCapa({ tipo: 'adelantar' })}>{t('Elegir ahora')}</Boton>
        </DockApp>
      ) : vista === 'completo' && canal ? (
        <DockApp>
          <Boton icono="canal" onClick={() => setCapa({ tipo: 'canal' })}>{t('Contarlo en el canal')}</Boton>
        </DockApp>
      ) : null}
    </MarcoRifaApp>
  );
}
