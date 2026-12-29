'use client';

/** Piezas de los regalos: textos, el bloque de color, las filas de la derecha y los diálogos que explican. */
import Link from 'next/link';
import { useEffect, type ReactNode } from 'react';
import { fecha, hora, ErrorDatos, type Regalo } from '@clover/datos-compradores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Icono } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { FotoMini, Modal } from '../f3/comunes';
import { Esqueleto } from '../kit';

/** «Motos del Valle S.A.S.» → «Motos del Valle», para las frases. */
export const nombreCorto = (rifador: string) => rifador.replace(/\s+S\.?\s?A\.?(\s?S\.?)?$/i, '');
/** «1 bono de $ 100.000» → «Bono de $ 100.000». */
export const tituloMio = (que: string) => {
  const t = que.replace(/^1 /, '');
  return t.charAt(0).toUpperCase() + t.slice(1);
};
/** En medio de una frase: «tu bono de $ 100.000». */
export const enFrase = (que: string) => que.replace(/^1 /, '');
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
/** «viernes», en hora de Colombia. */
export const diaSemana = (iso: string) => DIAS[new Date(Date.parse(iso) - 5 * 3_600_000).getUTCDay()] ?? '';
/** «hoy a las 18:24» o «el 25/12/2026 a las 18:24». */
export const cuando = (iso: string, ahora: Date) => (fecha(iso) === fecha(ahora.toISOString()) ? `hoy a las ${hora(iso)}` : `el ${fecha(iso)} a las ${hora(iso)}`);
export const mensajeError = (e: unknown, siNo: string) => (e instanceof ErrorDatos && e.codigo !== 'sin_conexion' && e.message ? e.message : siNo);

export const rutaRegalo = (id: string, resto = '') => `/perfil/regalos/${encodeURIComponent(id)}${resto}`;
export const rutaEscribir = (rifadorId: string | undefined) => (rifadorId ? `/mensajes/nueva?rifador=${encodeURIComponent(rifadorId)}` : '/mensajes');

/** Una foto que solo se entrega con sesión: se baja con ella. `siFalla`: qué se ve si no carga (por defecto, reintentar). */
export function FotoPrivada({ ruta, etiqueta, siFalla }: { ruta: string; etiqueta: string; siFalla?: ReactNode }) {
  const deLaApi = ruta.startsWith('/');
  const c = useConsulta(async (r) => (deLaApi ? URL.createObjectURL((await r.descargar(ruta)).contenido) : ruta), [ruta]);
  const url = c.estado === 'listo' ? c.datos : null;
  useEffect(() => (url && deLaApi ? () => URL.revokeObjectURL(url) : undefined), [url, deLaApi]);
  if (c.estado === 'error')
    return siFalla !== undefined ? (
      siFalla
    ) : (
      <button type="button" className="cl-enlace" onClick={c.recargar}>
        No cargó la foto. Intentar de nuevo
      </button>
    );
  if (!url) return <Esqueleto alto={200} className="cw-esq-bloque" />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img className="cw-foto26" src={url} alt={etiqueta} />;
}

export type TonoRegalo = 'pino' | 'negro' | 'menta' | 'trebol' | 'ambar';

/** El bloque grande de cada estado: ícono, etiqueta, nombre del regalo, título y qué pasa. */
/** El signo y la cifra nunca quedan en líneas distintas. */
export const pegarPesos = (t: string) => t.replace(/(\$|\b[A-Z]{3}) (?=\d)/g, '$1\u00a0');

export function BloqueRegalo({
  tono,
  etiqueta,
  sobre,
  titulo,
  texto,
  children,
}: {
  tono: TonoRegalo;
  etiqueta: { texto: string; icono: NombreIcono };
  sobre: string;
  titulo: string;
  texto: string;
  children?: ReactNode;
}) {
  const oscuro = tono === 'pino' || tono === 'negro';
  return (
    <section className={`cw-rgl cl-bloque ${tono === 'ambar' ? 'cw-rgl--ambar' : `cl-bloque--${tono}`}`}>
      <div className="cw-rgl__cabeza">
        <span className={`cw-rgl__icono${oscuro ? ' is-trebol' : ''}`} aria-hidden="true">
          <Icono nombre="regalo" tamano={32} />
        </span>
        <span className={`cw-rgl__etiqueta${oscuro ? ' is-menta' : ''}`}>
          <Icono nombre={etiqueta.icono} tamano={16} />
          {etiqueta.texto}
        </span>
      </div>
      <p className="cw-rgl__sobre">{sobre}</p>
      <h1>{pegarPesos(titulo)}</h1>
      <p className="cw-rgl__texto">{texto}</p>
      {children}
    </section>
  );
}

/** Renglón de la lista blanca: enlace, botón o solo texto. */
export function FilaRegalo({ icono, titulo, apoyo, href, alElegir, derecha }: { icono: NombreIcono; titulo: string; apoyo?: string; href?: string; alElegir?: () => void; derecha?: ReactNode }) {
  const dentro = (
    <>
      <span className="cl-icono-caja">
        <Icono nombre={icono} tamano={20} />
      </span>
      <span className="cw-fila26__texto">
        <b>{pegarPesos(titulo)}</b>
        {apoyo && <small>{pegarPesos(apoyo)}</small>}
      </span>
      {derecha ?? ((href || alElegir) && <Icono nombre="adelante" tamano={20} />)}
    </>
  );
  return href ? (
    <Link className="cw-fila26" href={href}>
      {dentro}
    </Link>
  ) : alElegir ? (
    <button type="button" className="cw-fila26" onClick={alElegir}>
      {dentro}
    </button>
  ) : (
    <div className="cw-fila26">{dentro}</div>
  );
}

export const Lista = ({ children, etiqueta }: { children: ReactNode; etiqueta?: string }) => (
  <div className="cw-lista26" {...(etiqueta ? { role: 'group', 'aria-label': etiqueta } : {})}>
    {children}
  </div>
);

export function NotaRegalo({ icono = 'verificado', children, tono }: { icono?: NombreIcono; children: ReactNode; tono?: 'menta' }) {
  return (
    <p className={`cw-nota26${tono ? ` cw-nota26--${tono}` : ''}`}>
      <Icono nombre={icono} tamano={20} />
      <span>{children}</span>
    </p>
  );
}

/** La rifa de la que sale el regalo. La foto y el rifador llegan aparte: si fallan, queda el dibujo. */
export function useRifaDelRegalo(regalo: Regalo | null) {
  const c = useConsulta(
    async (r) => {
      const [ficha, boletos] = await Promise.all([r.rifa(regalo?.rifa.id ?? '').catch(() => null), r.boletos().catch(() => [])]);
      return { rifa: ficha?.rifa ?? null, rifadorId: ficha?.rifador.id, boleto: boletos.find((b) => b.rifa.id === regalo?.rifa.id)?.boleto ?? null };
    },
    [regalo?.rifa.id],
    { activa: regalo !== null },
  );
  return c.estado === 'listo' ? c.datos : { rifa: null, rifadorId: undefined, boleto: null };
}

export function TarjetaRifaRegalo({ regalo, de }: { regalo: Regalo; de: ReturnType<typeof useRifaDelRegalo> }) {
  return (
    <Link className="cw-rifa26" href={de.boleto ? `/boletos/${de.boleto.id}` : `/rifas/${regalo.rifa.id}`}>
      <FotoMini rifa={de.rifa ?? undefined} tam={56} />
      <span className="cw-fila26__texto">
        <b>{regalo.rifa.nombre}</b>
        <small>{regalo.rifador}</small>
      </span>
      <Icono nombre="adelante" tamano={20} />
    </Link>
  );
}

const Entendido = ({ alCerrar }: { alCerrar: () => void }) => (
  <button type="button" className="cl-btn cl-btn--bloque" onClick={alCerrar}>
    Entendido
  </button>
);

/** RegaloAzar */
export function DialogoAzar({ abierto, alCerrar }: { abierto: boolean; alCerrar: () => void }) {
  const pasos: [NombreIcono, string, string][] = [
    ['candado', 'Se cierra la lista', 'Quienes compraron hasta un minuto antes'],
    ['azar', 'Llega un número al azar', 'Sale después de cerrar la lista'],
    ['check', 'El número dice quién gana', 'Cualquiera puede repetir la cuenta'],
  ];
  return (
    <Modal abierto={abierto} alCerrar={alCerrar} titulo="Nadie puede escoger" pie={<Entendido alCerrar={alCerrar} />}>
      <div className="cw-lista26 cw-lista26--lisa">
        {pasos.map(([i, t, a]) => (
          <FilaRegalo key={t} icono={i} titulo={t} apoyo={a} />
        ))}
      </div>
      <NotaRegalo icono="bloquear" tono="menta">El rifador, su equipo y quienes comparten su cuenta bancaria o dirección no participan.</NotaRegalo>
    </Modal>
  );
}

/** RegaloReglas */
export function DialogoReglas({ abierto, alCerrar }: { abierto: boolean; alCerrar: () => void }) {
  const reglas: [NombreIcono, string, string][] = [
    ['boleto', 'Son para quien ya compró', 'No hay que pagar nada más'],
    ['tarjeta', 'Lo paga el rifador', 'Clover no recibe ni guarda esa plata'],
    ['reloj', 'Tiene 3 días para entregarlo', 'Y sube la prueba a Clover'],
    ['alerta', 'Si no cumple, no puede seguir rifando', 'Hasta que entregue o lo revise una persona'],
    ['perfil', 'Tienes 7 días para responder', 'Si no lo haces y la prueba está bien, se cierra solo'],
  ];
  return (
    <Modal abierto={abierto} alCerrar={alCerrar} titulo="Reglas de los regalos" pie={<Entendido alCerrar={alCerrar} />}>
      <div className="cw-lista26 cw-lista26--lisa">
        {reglas.map(([i, t, a]) => (
          <FilaRegalo key={t} icono={i} titulo={t} apoyo={a} />
        ))}
      </div>
    </Modal>
  );
}
