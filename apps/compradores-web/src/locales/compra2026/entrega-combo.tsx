'use client';

/**
 * La entrega de un combo: cada premio con su fecha, su acta y su estado. Tableros EntregaCombo, EntregaComboDos,
 * ComboConfirmar, ComboFalta, ComboResponde, ComboListo y ComboEscritura.
 * Revisión: `?dialogo=recibi|falta|actas|codigo` y `?cual=` con el id del premio.
 */
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import type { NombreIcono } from '@clover/tokens/iconos';
import { ErrorDatos, fecha, identidadEnPersona, pesos, type ComboReclamo, type PremioComboReclamo, type Reclamo, type RespaldoPremio } from '@clover/datos-compradores';
import { AreaTexto, Campo, Casilla, Entrada, Etiqueta } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { EnlaceDocumento } from '@/datos/documentos';
import { useRepositorio } from '@/datos/proveedor';
import { Icono, Migas, Pagina } from '@/locales';
import { Columnas, Dialogo, Encabezado, Tarjeta } from '@/locales/kit';
import { AvisoCelular, Columna, DockCelular, EnlaceCelular, Fila, Grupo, NotaCelular, PasosCelular, Seccion, TituloGrande, useCelular } from '@/locales/f2/celular';
import { Cuadro, Filas, Franja, Historia, useAviso } from '@/locales/f2/comunes';
import { useAhora } from '@/locales/f2/piezas';
import { enlaceReclamoPremio, type DatosPremio } from '@/locales/f2/proceso';
import { BarraCelular } from './barra-celular';
import { pasosDelCaso } from './caso';
import { CodigoEntrega } from './codigo-entrega';
import { PaginaCumplida } from './cumplida';
import { FotoDePremio } from './dibujos';
import { casillasDe, citaIcs, corto, enumerar, filaDePremio, loQueSigue, porFecha, premioDeLaRifa, type AccionPremio } from './entrega';

const ACTA = '/ejemplo/acta-entrega.pdf';
const MINUTA = '/ejemplo/minuta.pdf';
const acta = (boletoId: string, premioId: string) => `/premios/${encodeURIComponent(boletoId)}/acta.pdf?premio=${encodeURIComponent(premioId)}`;
const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const mensajeDe = (e: unknown, porDefecto: string) => (e instanceof ErrorDatos && e.message ? e.message : porDefecto);

type Abierto = { cual: 'recibi' | 'falta' | 'actas' | 'codigo'; premioId?: string };

const Foto = ({ datos, p }: { datos: DatosPremio; p: PremioComboReclamo }) => <FotoDePremio premio={premioDeLaRifa(datos.actual.rifa, p) ?? { nombre: p.nombre, categoria: p.categoriaCodigo ?? '' }} />;

export function EntregaCombo({ datos }: { datos: DatosPremio }) {
  const params = useSearchParams();
  const repo = useRepositorio();
  const celular = useCelular();
  const { boleto, rifa, rifador } = datos.actual;
  const [crudo, setCombo] = useState<ComboReclamo>(() => datos.reclamo.combo as ComboReclamo);
  const combo = { ...crudo, premios: porFecha(crudo.premios) };
  const pedido = params.get('dialogo');
  const [abierto, setAbierto] = useState<Abierto | null>(() => {
    if (pedido !== 'recibi' && pedido !== 'falta' && pedido !== 'actas' && pedido !== 'codigo') return null;
    const cual = params.get('cual');
    return { cual: pedido, ...(cual ? { premioId: cual } : {}) };
  });
  const { mostrar, aviso } = useAviso();

  const atrasados = combo.premios.filter((p) => !p.entregado && p.vencida).map((p) => p.id);
  // Solo se pregunta por el respaldo de los premios que no llegaron a tiempo.
  const casos = useConsulta(
    async (r) => Object.fromEntries(await Promise.all(atrasados.map(async (premioId) => [premioId, await r.respaldoPremio(boleto.id, { premioId }).catch(() => null)] as const))) as Record<string, RespaldoPremio | null>,
    [boleto.id, atrasados.join()],
  );
  const respaldos = casos.estado === 'listo' ? casos.datos : {};

  const base = `/boletos/${boleto.id}/premio`;
  const responde = rifa.garantias.respaldo ? 'Clover' : 'la aseguradora';
  const hoy = useAhora() ?? undefined;
  const n = combo.total;
  const pendientes = combo.premios.filter((p) => !p.entregado);
  const recibidos = combo.premios.filter((p) => p.entregado);
  const reclamado = pendientes.find((p) => respaldos[p.id]?.caso);
  const caso = reclamado ? respaldos[reclamado.id]?.caso : undefined;
  const cerrar = () => setAbierto(null);
  const chat = `/mensajes/c-${rifador.id}`;
  const enPersona = identidadEnPersona(datos.reclamo);
  const conCodigo = datos.reclamo.pasos.identidad === 'hecho' && pendientes.length > 0;

  const actas = (
    <Dialogo abierto={abierto?.cual === 'actas'} alCerrar={cerrar} titulo="Tus actas" className="cw-dialogo--480">
      <ul className="cw-actas">
        {combo.premios.map((p) => (
          <li key={p.id}>
            {celular && <Cuadro icono="documento" />}
            <div>
              <b>{p.nombre}</b>
              <small>{p.entregado ? filaDePremio(p, { responde }).apoyo : 'La ves cuando lo recibas'}</small>
            </div>
            {p.entregado && (
              <EnlaceDocumento className={celular ? 'ca-enlace' : 'cl-btn cl-btn--secundario cl-btn--compacto'} ejemplo={ACTA} api={acta(boleto.id, p.id)} aria-label={`Ver el acta: ${p.nombre} (PDF)`}>
                Ver
              </EnlaceDocumento>
            )}
          </li>
        ))}
      </ul>
    </Dialogo>
  );

  if (pendientes.length === 0)
    return (
      <>
        <PaginaCumplida
          icono="corona"
          titulo={`Ya son tuyos los ${n}`}
          texto={`Recibiste ${enumerar(combo.premios.map(corto))}. Guardamos las ${n} actas en tu boleto.`}
          acciones={
            <>
              <button type="button" className="cl-btn" onClick={() => setAbierto({ cual: 'actas' })}>
                Ver las actas
              </button>
              <Link className="cl-btn cl-btn--secundario" href="/comunidad">
                Contar cómo me fue
              </Link>
            </>
          }
        />
        {actas}
      </>
    );

  const ultimo = pendientes.length === 1 && recibidos.length > 0 ? pendientes[0] : undefined;
  const titulo = caso && reclamado ? `${mayuscula(responde)} responde por ${corto(reclamado)}` : recibidos.length === 0 ? `Vas a recibir ${n} premios` : (combo.texto ?? `Ya vas en ${recibidos.length} de ${n}`);
  const texto = caso
    ? 'Lo que ya recibiste es tuyo. Lo demás sigue igual.'
    : ultimo
      ? `Te falta ${corto(ultimo)}. ${ultimo.vencida && ultimo.venceEntrega ? `Debía llegar el ${fecha(ultimo.venceEntrega)}.` : ultimo.citaNotaria ? `Firmas en la notaría el ${fecha(ultimo.citaNotaria.fecha)}.` : ultimo.cita ? `Lo recibes el ${fecha(ultimo.cita.fecha)}.` : ultimo.venceEntrega ? `Lo recibes máximo el ${fecha(ultimo.venceEntrega)}.` : ''}`.trim()
      : 'Cada premio tiene su fecha y su acta. Los recibes a medida que estén listos.';

  const primeroPorRecibir = pendientes.find((p) => filaDePremio(p, { responde, hoy }).accion === 'recibi');
  const proxima = primeroPorRecibir ?? pendientes.find((p) => p.estadoCodigo === 'cita_acordada' && !p.vencida && !p.pausada);
  const conPasos = pendientes.find((p) => p.estadoCodigo === 'en_escritura' || p.estadoCodigo === 'en_registro');
  const detalle = (p: PremioComboReclamo) => `${base}/entrega?premio=${encodeURIComponent(p.id)}`;

  /** Un solo botón Trébol: el del primer premio que ya se puede recibir. */
  const accionDe = (p: PremioComboReclamo, accion: AccionPremio): { texto: string; clase?: string; href?: string; alTocar?: () => void; acta?: true } | null => {
    switch (accion) {
      case 'acta':
        return { texto: 'Ver el acta', acta: true };
      case 'recibi':
        return { texto: `Ya ${corto(p).startsWith('la ') ? 'la' : 'lo'} recibí`, alTocar: () => setAbierto({ cual: 'recibi', premioId: p.id }), ...(p === primeroPorRecibir && !caso ? { clase: 'cl-btn--compra' } : {}) };
      case 'pasos':
        return { texto: 'Ver pasos', href: detalle(p) };
      case 'coordinar':
        return { texto: 'Coordinar', href: detalle(p) };
      case 'propuesta':
        return { texto: 'Ver la fecha', href: detalle(p) };
      case 'cita':
        return { texto: 'Ver la cita', href: detalle(p) };
      case 'verificar':
        return { texto: 'Verificarme', href: `${base}/identidad` };
      case 'pedir':
        return { texto: 'Pedir que respondan', alTocar: () => setAbierto({ cual: 'falta', premioId: p.id }) };
      case 'respaldo':
        return { texto: 'Ver cómo va', href: `${base}/respaldo?premio=${encodeURIComponent(p.id)}` };
      default:
        return null;
    }
  };

  const pasosCaso = caso && (
    <Tarjeta className="cw-caso__pasos cw-combo-lat__caso">
      <Historia etiqueta="Cómo va el premio que no llegó" pasos={pasosDelCaso(caso)} />
    </Tarjeta>
  );
  const escribirAClover = (
    <Link className="cl-btn cl-btn--bloque" href={enlaceReclamoPremio(boleto.id)}>
      <Icono nombre="mensajes" />
      Escribirle a Clover
    </Link>
  );
  const opcion = (icono: NombreIcono, rotulo: string, apoyo: string | undefined, destino: string | (() => void)) => {
    const dentro = (
      <>
        <Cuadro icono={icono} />
        <span>
          <b>{rotulo}</b>
          {apoyo && <small>{apoyo}</small>}
        </span>
        <Icono nombre="adelante" tam={20} />
      </>
    );
    return (
      <li key={rotulo}>
        {typeof destino === 'string' ? (
          <Link href={destino}>{dentro}</Link>
        ) : (
          <button type="button" aria-haspopup="dialog" onClick={destino}>
            {dentro}
          </button>
        )}
      </li>
    );
  };

  const abiertoPremio = combo.premios.find((p) => p.id === abierto?.premioId);

  const bloque = (
    <section className={`cw-caso__bloque cw-avance ${caso ? 'cw-caso__bloque--menta cl-bloque--menta' : 'cw-caso__bloque--pino cl-bloque--pino'}`} aria-live="polite">
      {!celular && (
        <Etiqueta tono={caso ? 'activa' : 'exito'} icono="regalo" className="cw-solo-escritorio">
          {`Combo de ${n} premios`}
        </Etiqueta>
      )}
      {celular ? <h2>{titulo}</h2> : <h1>{titulo}</h1>}
      <p>{texto}</p>
      <ol className="cw-avance__tramos" aria-label={`Has recibido ${recibidos.length} de ${n}`}>
        {[...recibidos, ...pendientes.filter((p) => p === reclamado), ...pendientes.filter((p) => p !== reclamado)].map((p) => (
          <li key={p.id} className={p.entregado ? 'is-hecho' : p === reclamado ? 'is-caso' : undefined} />
        ))}
      </ol>
    </section>
  );
  const dialogos = (
    <>
      {actas}
      <Dialogo abierto={abierto?.cual === 'codigo'} alCerrar={cerrar} titulo="Tu código de entrega" className="cw-dialogo--480">
        <CodigoEntrega boletoId={boleto.id} codigo={datos.reclamo.codigoEntrega} suelto />
      </Dialogo>
      {abierto?.cual === 'recibi' && abiertoPremio && !abiertoPremio.entregado && (
        <ConfirmarPremio
          datos={datos}
          p={abiertoPremio}
          sigue={loQueSigue(pendientes.filter((x) => x !== abiertoPremio))}
          verEntrega={detalle(abiertoPremio)}
          alCerrar={cerrar}
          alProblema={() => setAbierto({ cual: 'falta', premioId: abiertoPremio.id })}
          alConfirmar={async () => {
            const r = await repo.confirmarRecibido(boleto.id, { premioId: abiertoPremio.id });
            if (r.combo) setCombo(r.combo);
            cerrar();
          }}
        />
      )}
      {abierto?.cual === 'falta' && (
        <PremioConProblema
          premios={combo.premios}
          inicial={abierto.premioId ?? reclamado?.id ?? atrasados[0] ?? pendientes[0]?.id ?? ''}
          respaldoDe={(id) => respaldos[id] ?? undefined}
          alCerrar={cerrar}
          alEnviar={async (p, que, direccion) => {
            const r = respaldos[p.id];
            if (r?.puedePedir) {
              await repo.pedirRespaldo(boleto.id, { motivo: 'no_entregado', direccion: direccion || 'La dirección de mi cuenta', ...(que ? { detalle: que } : {}) }, { premioId: p.id });
              casos.recargar();
              cerrar();
              return;
            }
            const nuevo = await repo.abrirReclamo('Entrega del premio', `${p.nombre}, boleto ${boleto.numero}. ${que || 'Tengo un problema con este premio.'}`, rifa.id);
            cerrar();
            mostrar(`Recibimos tu reclamo ${nuevo.id}`);
          }}
        />
      )}
      {aviso}
    </>
  );

  if (celular)
    return (
      <>
        <Columna corta className={`cb-sinpie${caso || proxima || conPasos ? '' : ' cb-sindock'}`}>
          {bloque}
          {datos.reclamo.pasos.identidad !== 'hecho' && (
            <Grupo>
              <Fila icono="perfil" titulo="Primero verifica tu identidad" detalle="Desde ahí corre el plazo del rifador" href={`${base}/identidad`} />
            </Grupo>
          )}
          {enPersona && (
            <Grupo>
              <Fila icono="cedula" titulo={enPersona.texto} detalle={enPersona.enlace} href={enPersona.enlace ? `${base}/identidad?cambiar=1` : undefined} />
            </Grupo>
          )}
          <ul className="ca-tarjeta cb-premios cb-premios--entrega">
            {combo.premios.map((p) => {
              const fila = filaDePremio(p, { responde, pedidoEl: respaldos[p.id]?.caso?.pedidoEn, conRespaldo: Boolean(respaldos[p.id]?.respaldo), hoy });
              const a = accionDe(p, fila.accion);
              const dentro = (
                <>
                  <span className="cb-premios__foto">
                    <Foto datos={datos} p={p} />
                  </span>
                  <span className="cb-premios__texto">
                    <b>{p.nombre}</b>
                    <small>{fila.apoyo}</small>
                    <Etiqueta tono={fila.chapa.tono} icono={fila.chapa.icono}>
                      {fila.chapa.texto}
                    </Etiqueta>
                  </span>
                  {a && !a.acta && <Icono nombre="adelante" tam={20} />}
                </>
              );
              const etiqueta = a && `${p.nombre}. ${fila.apoyo}. ${fila.chapa.texto}. ${a.texto}`;
              return (
                <li key={p.id}>
                  {!a ? (
                    <div>{dentro}</div>
                  ) : a.acta ? (
                    <EnlaceDocumento ejemplo={ACTA} api={acta(boleto.id, p.id)} aria-label={`${etiqueta} (PDF)`}>
                      {dentro}
                    </EnlaceDocumento>
                  ) : a.href ? (
                    <Link href={a.href} aria-label={etiqueta ?? undefined}>
                      {dentro}
                    </Link>
                  ) : (
                    <button type="button" aria-haspopup="dialog" aria-label={etiqueta ?? undefined} onClick={a.alTocar}>
                      {dentro}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          {caso && (
            <div className="ca-tarjeta">
              <PasosCelular etiqueta="Cómo va el premio que no llegó" pasos={pasosDelCaso(caso)} />
            </div>
          )}
          {casos.estado === 'error' && (
            <AvisoCelular tono="alerta" icono="alerta">
              No pudimos revisar si ya pediste ayuda por un premio atrasado.
            </AvisoCelular>
          )}
          {conCodigo && (
            <Grupo>
              <Fila icono="candado" titulo="Tu código de entrega" detalle="Uno para todos los premios" alTocar={() => setAbierto({ cual: 'codigo' })} hoja />
            </Grupo>
          )}
          <div>
            <EnlaceCelular alTocar={() => setAbierto({ cual: 'falta' })}>Tengo un problema con un premio</EnlaceCelular>
          </div>
        </Columna>
        {caso ? (
          <DockCelular>{escribirAClover}</DockCelular>
        ) : proxima ? (
          <DockCelular>
            <Link className="cl-btn" href={detalle(proxima)}>
              <Icono nombre="fecha" />
              Ver mi próxima cita
            </Link>
          </DockCelular>
        ) : (
          conPasos && (
            <DockCelular>
              <Link className="cl-btn" href={detalle(conPasos)}>
                Ver qué falta
              </Link>
            </DockCelular>
          )
        )}
        {dialogos}
      </>
    );

  return (
    <>
      <Pagina className="cw-caso cw-entrega-combo">
        <Migas pasos={[{ texto: 'Boletos', href: '/boletos' }, { texto: boleto.numero, href: `/boletos/${boleto.id}` }, { texto: 'Tus premios' }]} />
        <Columnas
          className="cw-premio"
          etiquetaLateral="Ayuda con tus premios"
          lateral={
            <>
              {caso && (
                <>
                  {pasosCaso}
                  <div className="cw-solo-escritorio">{escribirAClover}</div>
                </>
              )}
              <ul className={`cw-combo-lat${caso ? ' cw-combo-lat--despues' : ''}`}>
                {opcion('mensajes', 'Escribirle al rifador', rifador.nombre, chat)}
                {opcion('documento', 'Tus actas', `${recibidos.length} de ${n}`, () => setAbierto({ cual: 'actas' }))}
                {conCodigo && opcion('candado', 'Tu código de entrega', 'Uno para todos los premios', () => setAbierto({ cual: 'codigo' }))}
                {opcion('alerta', 'Tengo un problema con un premio', undefined, () => setAbierto({ cual: 'falta' }))}
              </ul>
              {!caso && (
                <p className="cw-premio__costo">
                  <Icono nombre="verificado" tam={20} />
                  <span>Recibir tus premios no cuesta nada. Si alguien te pide plata, avísanos.</span>
                </p>
              )}
            </>
          }
        >
          {bloque}
          {datos.reclamo.pasos.identidad !== 'hecho' && (
            <Franja
              icono="perfil"
              tono="ambar"
              className="cw-caso__fallo"
              accion={
                <Link className="cw-enlace" href={`${base}/identidad`}>
                  Verificarme
                </Link>
              }
            >
              Primero verifica tu identidad. Desde ahí corre el plazo del rifador.
            </Franja>
          )}
          {enPersona && (
            <Franja
              icono="cedula"
              className="cw-caso__fallo"
              accion={
                enPersona.enlace && (
                  <Link className="cw-enlace" href={`${base}/identidad?cambiar=1`}>
                    {enPersona.enlace}
                  </Link>
                )
              }
            >
              {enPersona.texto}.
            </Franja>
          )}
          <ul className="cw-entregas">
            {combo.premios.map((p) => {
              const conRespaldo = Boolean(respaldos[p.id]?.respaldo);
              const fila = filaDePremio(p, { responde, pedidoEl: respaldos[p.id]?.caso?.pedidoEn, conRespaldo, hoy });
              const a = accionDe(p, fila.accion);
              const clase = `cl-btn ${a?.clase ?? 'cl-btn--secundario'} cl-btn--compacto`;
              return (
                <li key={p.id}>
                  <span className="cw-entregas__foto">
                    <Foto datos={datos} p={p} />
                  </span>
                  <div>
                    <h2>{p.nombre}</h2>
                    <p>{fila.apoyo}</p>
                    <Etiqueta tono={fila.chapa.tono} icono={fila.chapa.icono}>
                      {fila.chapa.texto}
                    </Etiqueta>
                    {fila.accion === 'recibi' && (
                      <Link className="cw-enlace cw-entregas__cita cw-solo-escritorio" href={detalle(p)} aria-label={`Ver la cita: ${p.nombre}`}>
                        Ver la cita
                      </Link>
                    )}
                  </div>
                  {a && (
                    <span className="cw-entregas__accion">
                      {a.acta ? (
                        <EnlaceDocumento className={clase} ejemplo={ACTA} api={acta(boleto.id, p.id)} aria-label={`Ver el acta: ${p.nombre} (PDF)`}>
                          {a.texto}
                        </EnlaceDocumento>
                      ) : a.href ? (
                        <Link className={clase} href={a.href} aria-label={`${a.texto}: ${p.nombre}`}>
                          {a.texto}
                        </Link>
                      ) : (
                        <button type="button" className={clase} aria-haspopup="dialog" aria-label={`${a.texto}: ${p.nombre}`} onClick={a.alTocar}>
                          {a.texto}
                        </button>
                      )}
                      <Icono nombre="adelante" tam={20} />
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </Columnas>
        {caso ? (
          <BarraCelular>{escribirAClover}</BarraCelular>
        ) : proxima ? (
          <BarraCelular>
            <Link className="cl-btn" href={detalle(proxima)}>
              <Icono nombre="fecha" />
              Ver mi próxima cita
            </Link>
          </BarraCelular>
        ) : (
          conPasos && (
            <BarraCelular>
              <Link className="cl-btn" href={detalle(conPasos)}>
                Ver qué falta
              </Link>
            </BarraCelular>
          )
        )}
      </Pagina>

      {dialogos}
    </>
  );
}

/** «¿Recibiste el carro?»: cierra solo ese premio. */
function ConfirmarPremio({
  datos,
  p,
  sigue,
  verEntrega,
  alCerrar,
  alProblema,
  alConfirmar,
}: {
  datos: DatosPremio;
  p: PremioComboReclamo;
  sigue: string;
  verEntrega: string;
  alCerrar: () => void;
  alProblema: () => void;
  alConfirmar: () => Promise<void>;
}) {
  const deRifa = premioDeLaRifa(datos.actual.rifa, p);
  const casillas = casillasDe(p, deRifa?.tipo);
  const [marcadas, setMarcadas] = useState<boolean[]>(() => casillas.map(() => false));
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const serie = deRifa?.datos?.find((d) => /chasis|serial|motor|matr[ií]cula/i.test(d.rotulo));
  return (
    <Dialogo
      abierto
      alCerrar={alCerrar}
      titulo={`¿Recibiste ${corto(p)}?`}
      className="cw-dialogo--540 cw-pie-apilado"
      pie={
        <>
          <button
            type="button"
            className="cl-btn cl-btn--compra"
            disabled={ocupado || !marcadas.every(Boolean)}
            onClick={() => {
              setOcupado(true);
              setFallo(null);
              void alConfirmar().catch((e: unknown) => {
                setFallo(mensajeDe(e, 'No pudimos guardar tu confirmación. Intenta de nuevo.'));
                setOcupado(false);
              });
            }}
          >
            {ocupado ? 'Guardando…' : `Sí, recibí ${corto(p)}`}
          </button>
          <button type="button" className="cl-btn cl-btn--secundario" onClick={alProblema}>
            Hubo un problema
          </button>
        </>
      }
    >
      <div className="cw-recibi">
        <span className="cw-entregas__foto">
          <Foto datos={datos} p={p} />
        </span>
        <div>
          <b>{p.nombre}</b>
          <small>{serie ? `${serie.rotulo} ${serie.valor}` : pesos(p.valor, datos.actual.rifa.moneda)}</small>
        </div>
      </div>
      {casillas.map((c, i) => (
        <Casilla key={c} marcada={marcadas[i] ?? false} alCambiar={(v) => setMarcadas((m) => m.map((x, j) => (j === i ? v : x)))}>
          {c}
        </Casilla>
      ))}
      <p className="cw-apoyo">{sigue}</p>
      {fallo && (
        <Franja
          icono="alerta"
          tono="ambar"
          accion={
            <Link className="cw-enlace" href={verEntrega}>
              Ver la entrega
            </Link>
          }
        >
          {fallo}
        </Franja>
      )}
    </Dialogo>
  );
}

/** «¿Con cuál tienes el problema?»: pide que respondan por el que no llegó o abre un reclamo por los demás. */
function PremioConProblema({
  premios,
  inicial,
  respaldoDe,
  alCerrar,
  alEnviar,
}: {
  premios: PremioComboReclamo[];
  inicial: string;
  respaldoDe: (id: string) => RespaldoPremio | undefined;
  alCerrar: () => void;
  alEnviar: (p: PremioComboReclamo, que: string, direccion: string) => Promise<void>;
}) {
  const [cual, setCual] = useState(inicial);
  const [que, setQue] = useState('');
  const [direccion, setDireccion] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const p = premios.find((x) => x.id === cual);
  const r = respaldoDe(cual);
  // Con el respaldo de Clover hay que decir dónde se entrega el reemplazo.
  const pideDireccion = Boolean(r?.puedePedir && r.respaldo);
  const incompleta = pideDireccion && direccion.trim().length < 8;
  return (
    <Dialogo
      abierto
      alCerrar={alCerrar}
      titulo="¿Con cuál tienes el problema?"
      className="cw-dialogo--540"
      pie={
        <button
          type="button"
          className="cl-btn cl-btn--bloque"
          disabled={!p || ocupado || incompleta || Boolean(r?.caso)}
          onClick={() => {
            if (!p) return;
            setOcupado(true);
            setFallo(null);
            void alEnviar(p, que.trim(), direccion.trim()).catch((e: unknown) => {
              setFallo(mensajeDe(e, 'No pudimos enviarlo. Intenta de nuevo.'));
              setOcupado(false);
            });
          }}
        >
          {ocupado ? 'Enviando…' : r?.caso ? 'Ya lo pediste' : p && !p.entregado && p.vencida ? 'Pedir que respondan' : 'Enviar el reclamo'}
        </button>
      }
    >
      <fieldset className="cw-opciones-radio">
        <legend className="cl-oculto">Premio</legend>
        {premios.map((x) => (
          <label key={x.id}>
            <span>
              <b>{x.nombre}</b>
              <small>{x.entregado ? filaDePremio(x, { responde: '' }).apoyo : x.venceEntrega ? `${x.vencida ? 'Debía llegar' : 'Tiene plazo hasta'} el ${fecha(x.venceEntrega)}` : x.estado}</small>
            </span>
            <input type="radio" name="premio-problema" className="cw-radio" checked={cual === x.id} onChange={() => setCual(x.id)} />
          </label>
        ))}
      </fieldset>
      <Campo etiqueta="Qué pasó">
        <AreaTexto valor={que} alCambiar={setQue} filas={2} maxLength={500} placeholder="No llegaron a la cita y no contestan." />
      </Campo>
      {pideDireccion && (
        <Campo etiqueta="Dirección de entrega" ayuda="Escríbela completa, con la ciudad.">
          <Entrada valor={direccion} autoComplete="street-address" maxLength={200} alCambiar={setDireccion} />
        </Campo>
      )}
      {fallo && (
        <Franja icono="alerta" tono="ambar">
          {fallo}
        </Franja>
      )}
    </Dialogo>
  );
}

/** «Falta la escritura»: los pasos para que la vivienda quede a nombre de quien ganó. */
export function EscrituraVivienda({ datos }: { datos: DatosPremio }) {
  const { boleto, rifa, rifador } = datos.actual;
  const { vivienda, combo, premioId } = datos.reclamo as Reclamo & { vivienda: NonNullable<Reclamo['vivienda']> };
  const { modo } = useRepositorio();
  const celular = useCelular();
  const p = combo?.premios.find((x) => x.id === premioId);
  const deRifa = p ? premioDeLaRifa(rifa, p) : undefined;
  const nombre = p?.nombre ?? rifa.nombre;
  const palabra = nombre.split(' ')[0] ?? nombre;
  const cita = vivienda.cita;
  const listo = vivienda.pasos.every((x) => x.estado === 'hecho');
  const registrado = vivienda.pasos.find((x) => x.codigo === 'registro')?.estado === 'hecho';
  const firmado = vivienda.pasos.find((x) => x.codigo === 'escritura')?.estado === 'hecho';
  const titulo = listo ? 'Ya es tuyo' : registrado ? 'Faltan las llaves' : firmado ? 'Falta el registro' : 'Falta la escritura';
  const base = `/boletos/${boleto.id}/premio`;
  const alCalendario = () => {
    if (!cita) return;
    const url = URL.createObjectURL(new Blob([citaIcs(cita, `Firma de la escritura: ${nombre}`, `${boleto.id}-${premioId ?? 'premio'}`)], { type: 'text/calendar' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'firma-en-la-notaria.ics';
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const calendario = cita && !firmado && (
    <button type="button" className="cl-btn" onClick={alCalendario}>
      <Icono nombre="fecha" />
      Agregar al calendario
    </button>
  );
  if (celular)
    return (
      <>
        <Columna corta className="cb-sinpie">
          <TituloGrande nivel={2} detalle={listo ? 'Quedó registrado a tu nombre.' : `Queda a tu nombre cuando se registre. ${vivienda.gastos?.quienPaga === 'ganador' ? (vivienda.gastos.texto ?? '') : 'No pagas nada.'}`.trim()}>
            {titulo}
          </TituloGrande>
          <div className="ca-tarjeta">
            <PasosCelular etiqueta="Pasos de la escritura" pasos={vivienda.pasos.map((x) => ({ titulo: x.texto, estado: x.estado, texto: [x.fecha && fecha(x.fecha), x.detalle].filter(Boolean).join(' · ') }))} />
          </div>
          {!firmado && (
            <Seccion id="c-notaria" titulo="Qué llevar a la notaría">
              <Grupo>
                <Fila icono="perfil" titulo="Tu cédula original" />
                {/* El servidor todavía no entrega la minuta: se le pide al rifador por el chat. */}
                <Fila
                  icono="documento"
                  titulo="La minuta"
                  detalle="Léela antes de firmar"
                  derecha={
                    modo === 'api' ? (
                      <EnlaceCelular href={`/mensajes/c-${rifador.id}`}>Pedirla</EnlaceCelular>
                    ) : (
                      <a className="ca-enlace" href={MINUTA} target="_blank" rel="noopener noreferrer">
                        Leer
                      </a>
                    )
                  }
                />
              </Grupo>
            </Seccion>
          )}
          {calendario && (
            <div>
              <EnlaceCelular href={`/mensajes/c-${rifador.id}`}>Escribirle al rifador</EnlaceCelular>
            </div>
          )}
          <NotaCelular menta>Nadie te puede pedir plata para la escritura. Si pasa, avísanos.</NotaCelular>
        </Columna>
        <DockCelular>
          {calendario || (
            <Link className="cl-btn" href={`/mensajes/c-${rifador.id}`}>
              <Icono nombre="mensajes" />
              Escribirle al rifador
            </Link>
          )}
        </DockCelular>
      </>
    );
  const datosFicha = (deRifa?.datos ?? []).filter((d) => /[áa]rea|matr[ií]cula/i.test(d.rotulo));
  return (
    <Pagina className="cw-caso cw-escritura">
      <Migas pasos={[{ texto: 'Boletos', href: '/boletos' }, { texto: boleto.numero, href: `/boletos/${boleto.id}` }, ...(combo ? [{ texto: 'Tus premios', href: `${base}/entrega` }] : []), { texto: palabra }]} />
      <Columnas
        className="cw-premio"
        etiquetaLateral={nombre}
        lateral={
          <>
            <Tarjeta className="cw-premio__tarjeta cw-solo-escritorio">
              <div className="cw-foto">
                <FotoDePremio premio={deRifa ?? { nombre, categoria: rifa.categoria }} />
              </div>
              <h2>{nombre}</h2>
              <Filas datos={[['Valor', pesos(p?.valor ?? rifa.valorPremio, rifa.moneda)], ...datosFicha.map((d) => [d.rotulo, d.valor] as const)]} />
            </Tarjeta>
            {!firmado && (
              <section className="cw-notaria">
                <h2>Qué llevar a la notaría</h2>
                <ul className="cw-notaria__lista">
                  <li>
                    <Cuadro icono="perfil" />
                    <div>
                      <b>Tu cédula original</b>
                    </div>
                  </li>
                  <li>
                    <Cuadro icono="documento" />
                    <div>
                      <b>La minuta</b>
                      <small>Léela antes de firmar</small>
                    </div>
                    {/* El servidor todavía no entrega la minuta: se le pide al rifador por el chat. */}
                    {modo === 'api' ? (
                      <Link className="cw-enlace" href={`/mensajes/c-${rifador.id}`}>
                        Pedirla
                      </Link>
                    ) : (
                      <a className="cw-enlace" href={MINUTA} target="_blank" rel="noopener noreferrer">
                        Leer
                      </a>
                    )}
                  </li>
                </ul>
              </section>
            )}
            <Franja icono="verificado" tono="menta" className="cw-solo-celular">
              Nadie te puede pedir plata para la escritura. Si pasa, avísanos.
            </Franja>
          </>
        }
      >
        <Encabezado titulo={titulo} apoyo={listo ? 'Quedó registrado a tu nombre.' : `Queda a tu nombre cuando se registre. ${vivienda.gastos?.quienPaga === 'ganador' ? (vivienda.gastos.texto ?? '') : 'No pagas nada.'}`.trim()} />
        <Tarjeta className="cw-caso__pasos">
          <Historia
            etiqueta="Pasos de la escritura"
            pasos={vivienda.pasos.map((x) => ({ titulo: x.texto, estado: x.estado, texto: [x.fecha && fecha(x.fecha), x.detalle].filter(Boolean).join(' · ') }))}
          />
        </Tarjeta>
        <div className="cw-caso__acciones cw-solo-escritorio">
          {calendario}
          <Link className={`cl-btn${calendario ? ' cl-btn--secundario' : ''}`} href={`/mensajes/c-${rifador.id}`}>
            <Icono nombre="mensajes" />
            Escribirle al rifador
          </Link>
        </div>
      </Columnas>
      <BarraCelular>
        {calendario || (
          <Link className="cl-btn" href={`/mensajes/c-${rifador.id}`}>
            <Icono nombre="mensajes" />
            Escribirle al rifador
          </Link>
        )}
      </BarraCelular>
    </Pagina>
  );
}
