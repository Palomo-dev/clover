'use client';

/** El Asistente en celular, igual que en la app: bienvenida, respuestas, resumen de compra y boleto. Solo pinta; lo que hace está en `asistente.tsx`. */
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import {
  fecha,
  fechaHora,
  nivelDe,
  nombreLoteria,
  pesos,
  reservaPorVencer,
  temporizador,
  type AccionAsistente,
  type Boleto,
  type BoletoConRifa,
  type Comprador,
  type Reserva,
  type RespuestaAsistente,
  type Rifa,
  type Rifador,
} from '@clover/datos-compradores';
import { Aviso, Boleto as BoletoPieza, Campo, AreaTexto, Chip, Etiqueta, GrupoOpciones, Opcion } from '@clover/ui-web';
import type { NombreIcono } from '@clover/tokens/iconos';
import { useConsulta } from '@/datos/consulta';
import { AyudaDelAsistente } from '@/locales/control/asistente';
import { Esqueleto, Icono, Responsable } from '@/locales';
import { BotonesPorLugar, PropuestaVarios } from '@/locales/compra2026/asistente-extra';
import { garantiasCelular } from '@/locales/f1/garantias-celular';
import { FotoRifa } from '@/locales/kit';
import { compartir, copiar, FotoMini, Modal, Sello } from './comunes';
import { Fila, Grupo, HojaOpciones, Nota, useLargo } from './celular';
import { textoPlano } from './chat';
import { useReportar } from './reportar';

const PRESENTACION =
  'Soy el Asistente de Clover, una inteligencia artificial. Busco rifas, te explico sus garantías y reviso tus boletos. Puedo equivocarme: antes de comprar, mira los datos en la ficha de la rifa.';

const conPesos = (t: string) => t.replaceAll('$ ', '$\u00a0');

export function useFicha(rifaId: string | undefined) {
  return useConsulta<{ rifa: Rifa; rifador: Rifador } | null>(async (r) => (rifaId ? r.rifa(rifaId) : null), [rifaId]);
}

export function destino(a: AccionAsistente): string {
  switch (a.destino) {
    case 'rifa':
      return `/rifas/${a.id ?? ''}`;
    case 'comprobantes':
      return `/rifas/${a.id ?? ''}/garantias`;
    case 'boletos':
      return '/boletos';
    case 'boleto':
      return `/boletos/${a.id ?? ''}`;
    case 'premio':
      return `/boletos/${a.id ?? ''}/premio`;
    case 'control':
      return '/perfil/control';
    case 'completar_cuenta':
      return `/ingresar?volver=${encodeURIComponent('/mensajes/asistente')}`;
  }
}

/* --- Bienvenida, sugerencias y cómo funciona ----------------------------------- */

export function BienvenidaCelular({ nombre, sugerencias, alPreguntar }: { nombre: string | undefined; sugerencias: string[]; alPreguntar: (t: string) => void }) {
  return (
    <div className="cw-m-hilo cs-bienvenida">
      <div>
        <h2>{nombre ? `Hola, ${nombre.split(' ')[0]}. ¿Qué buscas hoy?` : 'Hola. ¿Qué buscas hoy?'}</h2>
        <p>{PRESENTACION}</p>
      </div>
      <Grupo>
        {sugerencias.map((s) => (
          <Fila key={s} titulo={conPesos(s)} alTocar={() => alPreguntar(s)} />
        ))}
      </Grupo>
    </div>
  );
}

/** Arriba del todo de la conversación, como en la app. */
export function PresentacionCelular() {
  const reportar = useReportar();
  return (
    <div className="cs-respuesta">
      <p>{PRESENTACION}</p>
      <div className="cs-respuesta__acciones">
        <button type="button" className="cl-btn-icono" aria-label="Copiar la presentación" onClick={() => void copiar(PRESENTACION, 'Copiamos la respuesta.')}>
          <Icono nombre="copiar" />
        </button>
        <button type="button" className="cl-btn-icono" aria-label="Reportar la presentación" onClick={() => reportar('respuesta', 'presentacion')}>
          <Icono nombre="reportar" />
        </button>
      </div>
    </div>
  );
}

/** Una fila que se desliza, encima de la barra. */
export function SugerenciasCelular({ sugerencias, alPreguntar }: { sugerencias: string[]; alPreguntar: (t: string) => void }) {
  return (
    <div className="cw-m-sugerencias cs-chips" role="group" aria-label="Sugerencias">
      {sugerencias.map((s) => (
        <Chip key={s} alPresionar={() => alPreguntar(s)}>
          {conPesos(s)}
        </Chip>
      ))}
    </div>
  );
}

export function ComoFunciona({ abierto, alCerrar }: { abierto: boolean; alCerrar: () => void }) {
  return (
    <Modal
      abierto={abierto}
      alCerrar={alCerrar}
      titulo="Cómo funciona"
      pie={
        <button type="button" className="cl-btn" onClick={alCerrar}>
          Entendido
        </button>
      }
    >
      <div className="cs-pila">
        <Grupo>
          <Fila icono="buscar" titulo="Busca rifas y números libres" />
          <Fila icono="autorizacion" titulo="Explica garantías y resultados" />
          <Fila icono="boleto" titulo="Te acompaña a comprar" detalle="Tú confirmas cada paso" />
        </Grupo>
        <h3 className="cs-h3">Lo que no hace</h3>
        <p>Ver ni guardar los datos de tu tarjeta.</p>
        <p>Recomendar números por suerte ni predecir resultados.</p>
        <p>Reservar o pagar sin tu confirmación.</p>
        <Nota>Es una inteligencia artificial y puede equivocarse: antes de comprar, mira los datos en la ficha de la rifa.</Nota>
      </div>
    </Modal>
  );
}

/* --- Respuesta ------------------------------------------------------------------- */

export interface PropsRespuestaCelular {
  id: string;
  /** El texto ya revisado con los datos de la rifa. */
  texto: string;
  r: RespuestaAsistente;
  garantias: { rifa: Rifa; rifador: Rifador } | null;
  libres: string[];
  compra: boolean;
  boletos: BoletoConRifa[];
  boletosNuevos: Boleto[];
  reserva: Reserva | undefined;
  comprador: Comprador | null;
  respondida: boolean;
  vieja: boolean;
  alPreguntar: (t: string) => void;
  alReservar: (rifaId: string, numeros: string[]) => void;
  alCambiarNumero: (rifaId: string) => void;
  extra: ReactNode;
}

/** Lo que va al lado del símbolo de Clover. Se mantiene presionado para copiar o reportar. */
export function RespuestaCelular({ id, texto, r, garantias, libres, compra, boletos, boletosNuevos, reserva, comprador, respondida, vieja, alPreguntar, alReservar, alCambiarNumero, extra }: PropsRespuestaCelular) {
  const reportar = useReportar();
  const [menu, setMenu] = useState(false);
  const largo = useLargo(() => setMenu(true));
  const copiarla = () => void copiar(textoPlano(texto), 'Copiamos la respuesta.');
  const suyos = (r.boletos ?? []).flatMap((bid) => boletos.find((x) => x.boleto.id === bid) ?? []);
  const nuevos = boletosNuevos.filter((b) => r.boletos?.includes(b.id));
  return (
    <div className="cs-respuesta" {...largo}>
      <p>{texto}</p>
      {r.rifas?.map((rid) => <RifaRespuesta key={rid} rifaId={rid} alElegir={(nombre) => alPreguntar(`Quiero elegir números para ${nombre}`)} />)}
      {r.rifas && r.rifas.length > 0 && <Responsable />}
      {garantias && <GarantiasRespuesta {...garantias} />}
      {compra ? <BoletosPagados nuevos={nuevos} guardados={suyos} reserva={reserva} /> : suyos.map((b) => <BoletoCompacto key={b.boleto.id} b={b} />)}
      {r.confirmacion && (
        <Resumen
          rifaId={r.confirmacion.rifaId}
          numeros={r.confirmacion.numeros}
          pregunta={r.confirmacion.pregunta}
          comprador={comprador}
          respondida={respondida}
          alReservar={() => r.confirmacion && alReservar(r.confirmacion.rifaId, r.confirmacion.numeros)}
          alCambiar={() => r.confirmacion && alCambiarNumero(r.confirmacion.rifaId)}
        />
      )}
      {r.porLugar && <BotonesPorLugar {...(r.porLugar.ciudad ? { ciudad: r.porLugar.ciudad } : {})} />}
      {libres.length > 0 && (
        <div className="cs-respuesta__fila" role="group" aria-label="Números libres">
          {libres.map((n) => (
            <button key={n} type="button" className="cs-ficha" aria-label={`Número ${n}, disponible`} onClick={() => alPreguntar(`¿Está libre el ${n}?`)}>
              {n}
            </button>
          ))}
        </div>
      )}
      {r.ayudaJuego && <AyudaDelAsistente linea={r.ayudaJuego.linea} {...(vieja ? { vieja } : {})} />}
      {r.textoFinal && (compra ? <Nota>{r.textoFinal}</Nota> : <p>{r.textoFinal}</p>)}
      {compra && suyos.length + nuevos.length > 0 && <Responsable />}
      {!compra && r.acciones && r.acciones.length > 0 && (
        <div className="cs-respuesta__fila">
          {r.acciones.map((a) => (
            <Link key={a.texto} className={a.destino === 'completar_cuenta' ? 'cl-btn cs-bloque' : 'cl-btn cl-btn--secundario cl-btn--compacto'} href={destino(a)}>
              {a.texto}
            </Link>
          ))}
        </div>
      )}
      {extra}
      {r.sugerencias && r.sugerencias.length > 0 && (
        <div className="cs-respuesta__fila" role="group" aria-label="Sugerencias">
          {r.sugerencias.map((s) => (
            <Chip key={s} {...(/al azar/i.test(s) ? { icono: 'azar' as const } : {})} alPresionar={() => alPreguntar(s)}>
              {conPesos(s)}
            </Chip>
          ))}
        </div>
      )}
      <div className="cs-respuesta__acciones">
        <button type="button" className="cl-btn-icono" aria-label="Copiar la respuesta" onClick={copiarla}>
          <Icono nombre="copiar" />
        </button>
        <button type="button" className="cl-btn-icono" aria-label="Reportar la respuesta" onClick={() => reportar('respuesta', id)}>
          <Icono nombre="reportar" />
        </button>
      </div>
      <HojaOpciones
        abierto={menu}
        alCerrar={() => setMenu(false)}
        titulo="Respuesta"
        opciones={[
          { texto: 'Copiar', icono: 'copiar', alElegir: copiarla },
          { texto: 'Reportar esta respuesta', icono: 'reportar', alElegir: () => reportar('respuesta', id) },
        ]}
      />
    </div>
  );
}

function RifaRespuesta({ rifaId, alElegir }: { rifaId: string; alElegir: (nombre: string) => void }) {
  const f = useFicha(rifaId);
  if (f.estado === 'error') return null;
  if (!f.datos) return <Esqueleto alto={300} />;
  const { rifa } = f.datos;
  return (
    <div className="cs-tarjeta cs-ia-rifa">
      <div className="cs-ia-rifa__foto">
        <FotoRifa rifa={rifa} />
      </div>
      <div>
        <h3 className="cs-h3">{rifa.nombre}</h3>
        <Nota>{`Sortea ${fecha(rifa.fechaSorteo)}`}</Nota>
      </div>
      <p className="cs-ia-precio">
        <b>{pesos(rifa.precioBoleto, rifa.moneda)}</b>
        <Sello rifa={rifa} />
      </p>
      <div className="cs-respuesta__fila">
        <Link className="cl-btn cl-btn--secundario cl-btn--compacto" href={`/rifas/${rifa.id}`}>
          Ver la rifa
        </Link>
        {rifa.estado === 'en_venta' && (
          <button type="button" className="cl-btn cl-btn--compacto" aria-label={`Elegir números: ${rifa.nombre}`} onClick={() => alElegir(rifa.nombre)}>
            Elegir números
          </button>
        )}
      </div>
    </div>
  );
}

/** Las garantías de la rifa, dichas como son: lo que falta se ve pendiente. */
function GarantiasRespuesta({ rifa, rifador }: { rifa: Rifa; rifador: Rifador }) {
  return (
    <div className="cs-tarjeta cs-ia-garantias">
      <div>
        <h3 className="cs-h2">Garantías</h3>
        <Sello rifa={rifa} />
      </div>
      <Grupo suelto>
        {garantiasCelular(rifa, rifador).map((g) => (
          <li key={g.tipo}>
            <div className="cs-fila">
              <span className={`cl-icono-caja${g.cumplida ? '' : ' cl-icono-caja--gris'}`}>
                <Icono nombre={g.cumplida ? g.icono : 'reloj'} tam={20} />
              </span>
              <span className="cs-fila__texto">
                <b>{g.titulo}</b>
                <small>{g.cumplida ? g.corto : 'Todavía no la tiene'}</small>
              </span>
              {g.cumplida && <Icono nombre="check" tam={20} etiqueta="Al día" />}
            </div>
          </li>
        ))}
      </Grupo>
    </div>
  );
}

const ESTADO: Record<Boleto['estado'], { texto: string; tono: 'activa' | 'pendiente' | 'ganador' | 'neutra'; icono?: NombreIcono }> = {
  en_venta: { texto: 'En venta', tono: 'activa' },
  sorteo_pendiente: { texto: 'Por confirmar', tono: 'pendiente', icono: 'reloj' },
  ganador: { texto: 'Ganador', tono: 'ganador', icono: 'ganador' },
  no_ganador: { texto: 'No ganó', tono: 'neutra' },
};

/** Un boleto en una línea: su número, la rifa y cuándo se sortea. */
function BoletoCompacto({ b: { boleto, rifa } }: { b: BoletoConRifa }) {
  const e = ESTADO[boleto.estado];
  return (
    <Link className="cs-tarjeta cs-boleto" href={`/boletos/${boleto.id}`}>
      <span className={`cs-ficha${boleto.estado === 'ganador' ? ' cs-ficha--ganador' : boleto.estado === 'no_ganador' ? ' cs-ficha--apagada' : ''}`}>{boleto.numero}</span>
      <span className="cs-fila__texto">
        <b>{rifa.nombre}</b>
        <small>
          {boleto.estado === 'en_venta' ? 'Sortea' : 'Se sorteó'} el {fecha(rifa.fechaSorteo)}
        </small>
        {boleto.estado !== 'en_venta' && (
          <Etiqueta tono={e.tono} {...(e.icono ? { icono: e.icono } : {})}>
            {e.texto}
          </Etiqueta>
        )}
      </span>
    </Link>
  );
}

/* --- Compra ------------------------------------------------------------------------ */

/** Resumen de la compra con confirmación: nada se reserva sin tocar «Sí, reservar». */
function Resumen({ rifaId, numeros, pregunta, comprador, respondida, alReservar, alCambiar }: { rifaId: string; numeros: string[]; pregunta: string; comprador: Comprador | null; respondida: boolean; alReservar: () => void; alCambiar: () => void }) {
  const f = useFicha(rifaId);
  const [ocupado, setOcupado] = useState(false);
  if (!f.datos) return <Esqueleto alto={280} />;
  const { rifa, rifador } = f.datos;
  const reservar = () => {
    setOcupado(true);
    alReservar();
  };
  if (numeros.length > 1)
    return (
      <>
        <PropuestaVarios rifa={rifa} numeros={numeros} respondida={respondida} ocupado={ocupado} alReservar={reservar} alCambiar={alCambiar} />
        <Responsable />
      </>
    );
  return (
    <div className="cs-tarjeta cs-resumen">
      <div className="cs-resumen__rifa">
        <FotoMini rifa={rifa} tam={56} />
        <div>
          <h3 className="cs-h3">{rifa.nombre}</h3>
          <Nota>{rifador.nombre}</Nota>
        </div>
        <span className="cs-ficha">{numeros[0]}</span>
      </div>
      <p className="cs-resumen__total">
        Total <b>{pesos(rifa.precioBoleto, rifa.moneda)}</b>
      </p>
      <div className="cs-resumen__datos">
        <p>
          {fechaHora(rifa.fechaSorteo)} · {nombreLoteria(rifa.loteria)}
        </p>
        {comprador && (
          <Nota>{`A nombre de ${comprador.nombre} ${comprador.apellido}${comprador.documentoTerminaEn ? `, C.C. *${comprador.documentoTerminaEn}` : ''}`}</Nota>
        )}
      </div>
      <Sello rifa={rifa} />
      {!respondida && (
        <div className="cs-pila cs-pila--8">
          <p>{pregunta}</p>
          <button type="button" className="cl-btn" disabled={ocupado} onClick={reservar}>
            {ocupado ? 'Reservando…' : 'Sí, reservar'}
          </button>
          <button type="button" className="cl-btn cl-btn--secundario" disabled={ocupado} onClick={alCambiar}>
            Cambiar número
          </button>
        </div>
      )}
      <Responsable />
    </div>
  );
}

/** «Guardamos el 0427 · 9:41». En el último minuto cambia de color y de palabras. */
export function RelojCelular({ numeros, segundos }: { numeros: string[]; segundos: number }) {
  const urgente = reservaPorVencer(segundos);
  const cuales = numeros.length === 1 ? `el ${numeros[0]}` : `los ${numeros.slice(0, -1).join(', ')} y ${numeros[numeros.length - 1]}`;
  return (
    <div className={`cs-reloj${urgente ? ' is-urgente' : ''}`} role="timer" aria-live={urgente ? 'assertive' : 'off'}>
      <Icono nombre={urgente ? 'alerta' : 'reloj'} tam={20} />
      <span>{urgente ? 'Último minuto para pagar' : `Guardamos ${cuales}`}</span>
      <b data-duracion>{temporizador(segundos)}</b>
    </div>
  );
}

const ESTADO_PIEZA = { en_venta: 'vigente', sorteo_pendiente: 'por-confirmar', ganador: 'ganador', no_ganador: 'no-ganador' } as const;

/** Lo recién pagado: el boleto de siempre o, si son varios, sus números. */
function BoletosPagados({ nuevos, guardados, reserva }: { nuevos: Boleto[]; guardados: BoletoConRifa[]; reserva: Reserva | undefined }) {
  const lista = nuevos.length > 0 ? nuevos : guardados.map((b) => b.boleto);
  const boleto = lista[0];
  const f = useFicha(boleto?.rifaId ?? guardados[0]?.rifa.id);
  if (!boleto) return null;
  if (!f.datos) return <Esqueleto alto={400} />;
  const { rifa, rifador } = f.datos;
  const ver = nuevos.length > 0 && reserva ? `/compra/${reserva.id}/boleto` : lista.length > 1 ? '/boletos' : `/boletos/${boleto.id}`;
  if (lista.length > 1)
    return (
      <>
        <div className="cs-respuesta__fila">
          {lista.map((b) => (
            <Link key={b.id} className="cs-ficha" href={`/boletos/${b.id}`} aria-label={`Boleto ${b.numero}`}>
              {b.numero}
            </Link>
          ))}
        </div>
        <Link className="cl-btn cs-bloque" href={ver}>
          Ver mis boletos
        </Link>
      </>
    );
  const codigo = boleto.codigoCorto ?? boleto.codigo;
  return (
    <>
      <BoletoPieza
        numero={boleto.numero}
        rifa={rifa.nombre}
        rifador={rifador.nombre}
        sorteo={fecha(rifa.fechaSorteo)}
        valor={pesos(boleto.valor, boleto.moneda)}
        titular={boleto.titular}
        loteria={nombreLoteria(rifa.loteria)}
        nivel={nivelDe(rifa)}
        estado={ESTADO_PIEZA[boleto.estado]}
        codigo={codigo}
        alCopiar={() => void copiar(codigo, 'Copiamos el código.')}
      />
      <Link className="cl-btn cs-bloque" href={ver}>
        Ver mi boleto
      </Link>
      <button type="button" className="cl-btn cl-btn--secundario cs-bloque" onClick={() => void compartir(`/boletos/${boleto.id}`, `Boleto ${boleto.numero}`)}>
        <Icono nombre="compartir" tam={20} />
        Compartir
      </button>
    </>
  );
}

/* --- Reportar una respuesta ----------------------------------------------------------- */

export function ReporteRespuesta({
  motivos,
  motivo,
  setMotivo,
  detalle,
  setDetalle,
  enviando,
  error,
  alEnviar,
  alCerrar,
}: {
  motivos: string[];
  motivo: string;
  setMotivo: (m: string) => void;
  detalle: string;
  setDetalle: (t: string) => void;
  enviando: boolean;
  error: boolean;
  alEnviar: () => void;
  alCerrar: () => void;
}) {
  return (
    <Modal abierto alCerrar={alCerrar} titulo="¿Qué está mal en esta respuesta?">
      <div className="cs-pila">
        <GrupoOpciones etiqueta="Elige un motivo" className="cs-motivos">
          {motivos.map((m) => (
            <Opcion key={m} seleccionada={motivo === m} alElegir={() => setMotivo(m)}>
              {m}
            </Opcion>
          ))}
        </GrupoOpciones>
        <Campo etiqueta="Cuéntanos más (opcional)">
          <AreaTexto valor={detalle} alCambiar={setDetalle} filas={4} maxLength={500} />
        </Campo>
        {error && <Aviso tono="alerta">No pudimos enviar el reporte. Intenta de nuevo.</Aviso>}
        <button type="button" className="cl-btn cs-bloque" disabled={!motivo || enviando} onClick={alEnviar}>
          {enviando ? 'Enviando…' : 'Enviar reporte'}
        </button>
      </div>
    </Modal>
  );
}
