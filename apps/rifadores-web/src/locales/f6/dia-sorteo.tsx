'use client';

/**
 * TR2 · El día del sorteo con número al azar en vivo. Clover lo conduce y lo transmite; aquí no hay botón para pedir el número.
 * Tableros: DiaAntes, DiaVivo, DiaVivoSinRed, DiaGanador, DiaPrueba, DiaSinVender, DiaSinVenderError y DiaSolicitud.
 * El tiempo que falta se cuenta desde la escena (`ESCENA_DIA_SORTEO`) con los datos de ejemplo y desde el reloj real con la API.
 */
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { cadaTanto } from '@clover/tokens/red';
import { formatearCantidad, formatearFecha, formatearHora, tamanoDe, type DiaSorteo, type ReglasRifa, type Rifa, type TamanoRifa } from '@clover/datos-rifadores';
import { Bloque, Boton, BotonIcono, Icono } from '@clover/ui-web';
import { useRepositorio } from '@/datos/proveedor';
import { AvisoFlotante, Dialogo, EstadoCentrado, useCelular } from '@/locales/kit';
import { ConGanadorApp, EnVivoApp, HojaPrueba, PreparacionApp } from './celular/dia-sorteo';
import { MarcoRifaApp } from './celular/marco-rifa';
import { EstadoApp } from './celular/piezas';
import { copiarTexto } from './comunes';
import { ESCENA_DIA_SORTEO } from './datos-locales';
import { Acciones, compartirOCopiar, Datos, diaDe, DialogoComo, fechaYHora, Fila, Filas, Ganador, LineaPasos, MarcoRifa, textoFalta, useAhora, type PasoLinea } from './piezas-sorteo';
import { ProponerFecha, SolicitudEnviada } from './proponer-fecha';

/** «20:03:12» de un instante. */
function horaSegundos(instante: string): string {
  const s = /T\d{2}:\d{2}:(\d{2})/.exec(instante)?.[1];
  return `${formatearHora(instante)}${s ? `:${s}` : ''}`;
}

const fechaSegundos = (i: string) => `${formatearFecha(i)} · ${horaSegundos(i)}`;

/** «YouTube y Facebook», «YouTube, Facebook y TikTok». */
function listaEnTexto(xs: readonly string[]): string {
  return xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`;
}

const mayuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export function DiaDelSorteo({
  rifa,
  dia: recibido,
  reglas,
  canal,
  sinRed,
  recargar,
  fijo,
}: {
  rifa: Rifa;
  dia: DiaSorteo | null;
  reglas: ReglasRifa | null;
  canal: string;
  /** Hora de los últimos datos, si se cayó la red. */
  sinRed: string | null;
  recargar: () => void;
  /** Estado fijado por la URL, para revisar. */
  fijo: boolean;
}) {
  const repo = useRepositorio();
  const escena = repo.origen === 'ejemplo';
  const ahora = useAhora(escena ? ESCENA_DIA_SORTEO : undefined);
  const [enviado, setEnviado] = useState<DiaSorteo | null>(null);
  const [aviso, setAviso] = useState('');
  const celular = useCelular();
  const [hoja, setHoja] = useState<'como' | 'prueba' | null>(null);
  const cerrar = useCallback(() => setHoja(null), []);
  const dia = enviado ?? recibido;
  const tamano: TamanoRifa | null = reglas ? tamanoDe(rifa.boletos, reglas.tamanos) : null;

  // En vivo, los datos se piden solos cada 5 segundos.
  const enVivo = dia?.estado === 'en_vivo' && !fijo;
  useEffect(() => {
    if (!enVivo) return;
    return cadaTanto(recargar, 5000);
  }, [enVivo, recargar]);

  const compartir = async (texto: string, url = `https://${dia?.enlace ?? ''}`) => {
    const que = await compartirOCopiar({ title: `Sorteo de ${rifa.titulo}`, text: texto, url });
    if (que === 'copiado') setAviso('Enlace copiado.');
  };
  const comun: Comun = { rifa, dia: dia as DiaSorteo, compartir, avisar: setAviso };
  const registrado = dia?.resultado ? fechaSegundos(dia.resultado.registrado) : '';
  const solicitud =
    dia?.estado === 'sin_vender' && dia.reprogramacion?.enviada ? (
      <SolicitudEnviada
        propuesta={{ fecha: dia.reprogramacion.fechaPropuesta, hora: dia.reprogramacion.horaPropuesta }}
        motivo={dia.reprogramacion.motivo}
        soporte={dia.reprogramacion.soporte}
        siguen={dia.reprogramacion.boletosQueSiguen}
        enviada={escena ? `${dia.fecha}T20:14:00-05:00` : dia.reprogramacion.enviada}
        canal={canal}
        autorizada={Boolean(rifa.autorizacion)}
        alVerComo={() => setHoja('como')}
      />
    ) : dia?.estado === 'sin_vender' && dia.resultado ? (
      <ProponerFecha
        numero={dia.resultado.numero}
        desde={dia.fecha}
        {...(dia.reprogramacion ? { inicial: { fecha: dia.reprogramacion.fechaPropuesta, hora: dia.reprogramacion.horaPropuesta }, motivo: dia.reprogramacion.motivo } : { inicial: { hora: dia.hora } })}
        reglas={reglas}
        siguen={dia.reprogramacion?.boletosQueSiguen ?? rifa.vendidos}
        autorizada={Boolean(rifa.autorizacion)}
        alEnviar={async (p) => setEnviado(await repo.pedirReprogramacion(dia.rifaId, p))}
      />
    ) : null;

  if (celular)
    return (
      <MarcoRifaApp
        rifa={rifa}
        tono={dia?.estado === 'en_vivo' || dia?.estado === 'con_ganador' ? 'trebol' : 'menta'}
        aire={dia?.estado === 'sin_vender' && !dia.reprogramacion?.enviada ? 24 : 14}
        capas={
          <>
            {dia && hoja === 'prueba' ? <HojaPrueba dia={dia} registrado={registrado} alCerrar={cerrar} alCompartir={() => void compartir(textoPrueba(comun))} /> : null}
            {aviso ? <AvisoFlotante texto={aviso} alCerrar={() => setAviso('')} /> : null}
          </>
        }
      >
        {!dia ? (
          <EstadoApp icono="reloj" titulo="Todavía no hay nada que ver" texto="Aquí sigues el sorteo de esta rifa cuando se acerque la fecha." />
        ) : dia.estado === 'preparacion' ? (
          <PreparacionApp {...comun} ahora={ahora} pasos={pasosPreparacion(dia, diaDe(ahora), true)} redes={listaEnTexto(dia.redes)} />
        ) : dia.estado === 'en_vivo' ? (
          <EnVivoApp {...comun} pasos={pasosEnVivo(dia)} sinRed={sinRed} recargar={recargar} />
        ) : dia.estado === 'con_ganador' ? (
          <ConGanadorApp {...comun} registrado={registrado} alVerPrueba={() => setHoja('prueba')} />
        ) : (
          solicitud
        )}
      </MarcoRifaApp>
    );

  return (
    <MarcoRifa
      rifa={rifa}
      activa="sorteo"
      canal={canal}
      {...(dia ? { etapa: rifa.estado === 'Liquidada' ? 'terminada' : 'cerrada' } : {})}
      capas={
        <>
          {tamano ? <DialogoComo abierto={hoja === 'como'} alCerrar={cerrar} rifa={rifa} tamano={tamano} /> : null}
          {dia?.resultado ? <DialogoPrueba abierto={hoja === 'prueba'} alCerrar={cerrar} {...comun} /> : null}
          {aviso ? <AvisoFlotante texto={aviso} alCerrar={() => setAviso('')} /> : null}
        </>
      }
    >
      {!dia ? (
        <EstadoCentrado
          icono="reloj"
          nivel={2}
          titulo="Todavía no hay datos del día del sorteo"
          texto={`El sorteo es el ${formatearFecha(rifa.fechaSorteo)} a las ${rifa.horaSorteo}, con un número al azar en vivo. Lo conduce y lo transmite Clover. Cuando empecemos a prepararlo, aquí verás cada paso.`}
          acciones={
            <Boton href={`/rifas/${encodeURIComponent(rifa.id)}`} comoEnlace={Link}>
              Ver la rifa
            </Boton>
          }
        />
      ) : dia.estado === 'preparacion' ? (
        <Preparacion {...comun} ahora={ahora} />
      ) : dia.estado === 'en_vivo' ? (
        <EnVivo {...comun} sinRed={sinRed} recargar={recargar} />
      ) : dia.estado === 'con_ganador' ? (
        <ConGanador {...comun} alVerPrueba={() => setHoja('prueba')} />
      ) : (
        solicitud
      )}
    </MarcoRifa>
  );
}

interface Comun {
  rifa: Rifa;
  dia: DiaSorteo;
  compartir: (texto: string, url?: string) => Promise<void>;
  avisar: (texto: string) => void;
}

// ---------------------------------------------------------------- antes

/** Lo que se hace antes del sorteo. En celular, lo que falta lleva la frase sin la fecha delante. */
function pasosPreparacion(dia: DiaSorteo, hoy: string, celular = false): PasoLinea[] {
  return dia.preparacion.map((p) => {
    const cuando = p.fecha ? (p.fecha.slice(0, 10) === hoy ? `Hoy${celular ? '' : ','} ${formatearHora(p.fecha)}` : fechaYHora(p.fecha)) : '';
    const detalle = [cuando, p.detalle ?? ''].filter(Boolean).join(' · ');
    return { titulo: p.titulo, detalle: (celular ? detalle : mayuscula(detalle)) || undefined, estado: p.estado };
  });
}

const pasosEnVivo = (dia: DiaSorteo): PasoLinea[] => (dia.pasos ?? []).map((p) => ({ titulo: p.titulo, detalle: p.fecha ? horaSegundos(p.fecha) : undefined, estado: p.estado }));

const textoPrueba = ({ rifa, dia }: Pick<Comun, 'rifa' | 'dia'>) => (dia.resultado ? `Sorteo de ${rifa.titulo}: ganó el boleto ${dia.resultado.numero}. Número al azar ${dia.resultado.numeroAlAzar}, registrado el ${fechaSegundos(dia.resultado.registrado)}. Prueba: ${dia.resultado.prueba}.` : '');

function Preparacion({ dia, rifa, ahora, compartir, avisar }: Comun & { ahora: number }) {
  const hoy = diaDe(ahora);
  const falta = textoFalta(Math.floor((Date.parse(dia.instante) - ahora) / 1000));
  const pasos = pasosPreparacion(dia, hoy);
  const copiar = async () => avisar((await copiarTexto(`https://${dia.enlace}`)) ? 'Enlace copiado.' : 'No pudimos copiar el enlace. Selecciónalo y cópialo.');
  return (
    <div className="rw-dos rw-dos--400">
      <div className="rw-dos__principal">
        <Bloque tono="menta" aria-label="Cuánto falta para el sorteo">
          <div className="rw-monto" role="timer" aria-live="off">
            <span>{falta ? 'Falta' : 'El sorteo'}</span>
            <b>{falta || 'Empieza ya'}</b>
            <span>
              {dia.fecha === hoy ? 'Hoy, ' : 'El '}
              {formatearFecha(dia.fecha)} a las {dia.hora}
            </span>
          </div>
          {dia.avisados > 0 ? (
            <p className="rw-bloque-listo">
              <Icono nombre="check" tamano={20} />
              Ya avisamos a los {formatearCantidad(dia.avisados)} compradores
            </p>
          ) : null}
        </Bloque>
        <Acciones>
          <Boton icono="reproducir" href={`https://${dia.enlace}`} target="_blank" rel="noreferrer">
            Ver la transmisión
          </Boton>
          <BotonIcono
            icono="compartir"
            etiqueta="Compartir el enlace del sorteo"
            variante="relleno"
            onClick={() => void compartir(`Mira en vivo el sorteo de ${rifa.titulo}, el ${formatearFecha(dia.fecha)} a las ${dia.hora}.`)}
          />
        </Acciones>
      </div>
      <div className="rw-dos__lateral">
        <section aria-label="Cómo será">
          <h2 className="rw-h2">Cómo será</h2>
          <LineaPasos pasos={pasos} etiqueta="Cómo será" />
        </section>
        <section className="rw-aire-28" aria-label="Compártelo">
          <h2 className="rw-h2">Compártelo</h2>
          <div className="rw-enlace">
            <span>{dia.enlace}</span>
            <Boton compacto onClick={() => void copiar()}>
              Copiar
            </Boton>
          </div>
          {dia.redes.length ? <p className="rw-nota rw-aire-8">También sale en {listaEnTexto(dia.redes)} de Clover.</p> : null}
        </section>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- en vivo

function EnVivo({ rifa, dia, compartir, sinRed, recargar }: Comun & { sinRed: string | null; recargar: () => void }) {
  const t = dia.transmision;
  const numero = dia.resultado?.numero;
  const cifras = String(rifa.boletos - 1).length;
  const pasos = pasosEnVivo(dia);
  return (
    <div className="rw-dos rw-dos--400">
      <div className="rw-dos__principal">
        <div className="rw-vivo" role="group" aria-label="Transmisión del sorteo">
          <div className="rw-vivo__arriba">
            <span className="rw-vivo__marca">En vivo</span>
            {sinRed || t ? <span className="rw-vivo__gente">{sinRed ?? `${formatearCantidad(t?.total ?? 0)} conectados`}</span> : null}
          </div>
          <div className="rw-vivo__centro" role="status">
            {sinRed ? (
              <>
                <h2>Se cortó tu conexión</h2>
                <span>El sorteo sigue. Estamos volviendo a entrar.</span>
              </>
            ) : numero ? (
              <>
                <span>Salió el número</span>
                <b className="rw-vivo__numero">{numero}</b>
              </>
            ) : (
              <>
                <span>Esperando el número</span>
                <span className="rw-vivo__puntos" aria-hidden="true">
                  {Array.from({ length: cifras }, (_, i) => (
                    <i key={i} />
                  ))}
                </span>
              </>
            )}
          </div>
          <p className="rw-vivo__pie">{rifa.autorizacion ? `5 garantías · ${rifa.autorizacion}` : 'Verificada por Clover'} · +18 · Juega con responsabilidad</p>
        </div>
        {sinRed ? (
          <div className="rw-sin-red rw-aire-16" role="status">
            <Icono nombre="sin-red" tamano={24} />
            <p>Últimos datos de las {sinRed}.</p>
            <button type="button" className="cl-enlace" onClick={recargar}>
              Reintentar
            </button>
          </div>
        ) : null}
        <Acciones>
          <Boton icono="compartir" onClick={() => void compartir(`Mira en vivo el sorteo de ${rifa.titulo}.`)}>
            Compartir la transmisión
          </Boton>
        </Acciones>
      </div>
      <div className="rw-dos__lateral">
        {pasos.length ? (
          <section aria-label="Paso a paso" aria-live="polite">
            <h2 className="rw-h2">Paso a paso</h2>
            <LineaPasos pasos={pasos} etiqueta="Paso a paso" />
          </section>
        ) : null}
        {t ? (
          <section className="rw-aire-28" aria-label="Quién lo está viendo">
            <h2 className="rw-h2">Quién lo está viendo</h2>
            <Datos
              className="rw-filas"
              filas={[
                ...t.audiencia.map((a) => ({ concepto: a.canal, valor: formatearCantidad(a.personas) })),
                { concepto: 'Total', valor: formatearCantidad(t.total), fuerte: true, apoyo: 'La cuenta de cada red puede tardar un minuto' },
              ]}
            />
          </section>
        ) : null}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- hay ganador

function ConGanador({ rifa, dia, alVerPrueba }: Comun & { alVerPrueba: () => void }) {
  const r = dia.resultado;
  if (!r) return null;
  return (
    <div className="rw-dos">
      <div className="rw-dos__principal">
        <Bloque tono="trebol" aria-label="Boleto ganador">
          <Ganador rotulo="Ganó el boleto" numero={r.numero} nombre={r.ganador ? [r.ganador.nombre, r.ganador.ciudad].filter(Boolean).join(' · ') : 'Boleto vendido'} detalle="Clover ya le avisó. No tienes que registrar nada." />
        </Bloque>
        <Acciones>
          <Boton href={`/rifas/${encodeURIComponent(rifa.id)}/entrega`} comoEnlace={Link}>
            Ir a la entrega del premio
          </Boton>
        </Acciones>
      </div>
      <div className="rw-dos__lateral">
        <section aria-label="Lo que sigue">
          <h2 className="rw-h2">Lo que sigue</h2>
          <LineaPasos
            etiqueta="Lo que sigue"
            pasos={[
              { titulo: 'Clover verifica al ganador', detalle: 'Te avisamos cuando termine', estado: 'actual' },
              { titulo: 'Coordinas la entrega', estado: 'pendiente' },
              { titulo: 'Te desembolsamos', detalle: 'Después de la entrega', estado: 'pendiente' },
            ]}
          />
        </section>
        <Filas className="rw-aire-12">
          <Fila icono="azar" titulo="Un número que nadie puede escoger" detalle={`${fechaYHora(r.registrado)} · Ver la prueba`} alPresionar={alVerPrueba} />
        </Filas>
      </div>
    </div>
  );
}

function DialogoPrueba({ abierto, alCerrar, rifa, dia, compartir }: Comun & { abierto: boolean; alCerrar: () => void }) {
  const r = dia.resultado;
  if (!r) return null;
  const corte = r.numeroAlAzar.endsWith(r.numero) ? r.numeroAlAzar.length - r.numero.length : r.numeroAlAzar.length;
  const pedido = dia.pasos?.find((p) => p.paso === 'numero_pedido')?.fecha;
  return (
    <Dialogo
      abierto={abierto}
      alCerrar={alCerrar}
      titulo="Un número al azar que nadie puede escoger"
      ancho={600}
      pie={
        <Boton
          icono="compartir"
          onClick={() => void compartir(textoPrueba({ rifa, dia }))}
        >
          Compartir la prueba
        </Boton>
      }
    >
      <p>Clover lo pide a un generador público. Cualquiera puede revisar que nadie lo cambió: ni tú, ni Clover.</p>
      <Datos
        className="rw-filas rw-filas--gris rw-aire-16"
        filas={[
          { concepto: 'Boleto ganador', valor: r.numero },
          {
            concepto: 'Número al azar',
            valor: (
              <>
                {r.numeroAlAzar.slice(0, corte)}
                <mark>{r.numeroAlAzar.slice(corte)}</mark>
              </>
            ),
          },
          ...(pedido ? [{ concepto: 'Pedido', valor: fechaSegundos(pedido) }] : []),
          { concepto: 'Llegó', valor: fechaSegundos(r.registrado) },
          { concepto: 'Referencia', valor: r.prueba },
        ]}
      />
    </Dialogo>
  );
}
