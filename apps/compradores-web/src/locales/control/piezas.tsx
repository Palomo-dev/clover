'use client';

/** Piezas de «Tu control»: el marco, la barra del límite, la cifra que se escribe, las tarjetas y la línea de ayuda. */
import Link from 'next/link';
import { useCallback, useEffect, useId, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { ErrorDatos, leerMonto, lineaDeAyuda, pesos, vaCerca, type LimiteGasto, type TuControl } from '@clover/datos-compradores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { localizar, useIdioma } from '@clover/ui-web';
import { useControl } from '@/datos/control';
import { Cargando, Esqueleto, Icono, Marco, Pagina } from '@/locales';
import { MarcoAjustes } from '../cuenta2026/marco-ajustes';
import { pegarPesos } from '../cuenta2026/regalo-piezas';
import { Esperando, MarcoApp, NoCargo, useCelular } from '../cuenta-celular/piezas';
import { Avisos } from '../f3/comunes';
import { useExigirSesion } from '../f3/sesion';
import { EstadoCentrado } from '../kit';

export const RUTA = '/perfil/control';

/** Traduce y no deja que la cifra se separe de su signo. */
export function useTexto() {
  const { t } = useIdioma();
  return useCallback((x: string) => pegarPesos(t(x)), [t]);
}

/* ---------- Marcos ---------- */

/** Con su submenú de Perfil; con la autoexclusión activa, «Tu control» es una sección del menú y va sin submenú. */
export function MarcoControl({ titulo, atras, children }: { titulo: string; atras?: string; children: ReactNode }) {
  const { t } = useIdioma();
  const { control } = useControl();
  if (control?.estado !== 'autoexclusion')
    return (
      <MarcoAjustes activa="control" titulo={titulo} {...(atras ? { atras } : {})} className="cw-ctl">
        {children}
      </MarcoAjustes>
    );
  return (
    <Marco activa="control" pie celular={{ titulo: t(titulo), ...(atras ? { atras } : {}) }}>
      <Pagina className="cw-ctl">{children}</Pagina>
      <Avisos />
    </Marco>
  );
}

/** Pasos y preguntas: una sola columna, sin submenú. */
export function MarcoPaso({ titulo, atras, className, children }: { titulo?: string; atras?: string | (() => void); className?: string; children: ReactNode }) {
  const { t } = useIdioma();
  const { control } = useControl();
  return (
    <Marco activa={control?.estado === 'autoexclusion' ? 'control' : 'perfil'} pie celular={{ ...(titulo ? { titulo: t(titulo) } : {}), atras: atras ?? RUTA }}>
      <Pagina className={`cw-ctl${className ? ` ${className}` : ''}`}>{children}</Pagina>
      <Avisos />
    </Marco>
  );
}

/** Pide sesión y «Tu control»; vuelve a pedirlo al entrar a la página. */
export function conControl(Contenido: ComponentType<{ control: TuControl }>, /** El de la cabecera mientras carga, en celular. */ titulo = 'Tu control') {
  return function RutaControl() {
    const { comprador } = useExigirSesion();
    const { control, error, recargar } = useControl();
    const [intentando, setIntentando] = useState(false);
    const t = useTexto();
    const id = comprador?.id;
    useEffect(() => {
      if (id) void recargar();
    }, [id, recargar]);
    const celular = useCelular();
    if (control) return <Contenido control={control} />;
    const reintentar = () => {
      setIntentando(true);
      void recargar().finally(() => setIntentando(false));
    };
    if (celular)
      return (
        <MarcoApp titulo={titulo} atras={titulo === 'Tu control' ? '/perfil' : RUTA}>
          {error && !intentando ? (
            <NoCargo titulo="No pudimos cargar tu control" texto="Revisa tu conexión. Si tienes un límite, sigue rigiendo." alReintentar={reintentar} />
          ) : (
            <Esperando etiqueta="Cargando tu control" altos={[150, 150, 56, 200]} />
          )}
        </MarcoApp>
      );
    return (
      <MarcoControl titulo="Tu control">
        <h1 className="cw-ctl__titulo cw-solo-escritorio">{t('Tu control')}</h1>
        {error && !intentando ? (
          <EstadoCentrado
            tono="error"
            nivel={2}
            titulo={t('No pudimos cargar tu control')}
            texto={t('Revisa tu conexión. Si tienes un límite, sigue rigiendo.')}
            acciones={
              <button
                type="button"
                className="cl-btn"
                onClick={reintentar}
              >
                {t('Reintentar')}
              </button>
            }
          />
        ) : (
          <Cargando etiqueta={t('Cargando tu control')}>
            <div className="cw-ctl__dos">
              {[166, 166, 260, 260].map((alto, i) => (
                <Esqueleto key={i} alto={alto} className="cw-ctl__espera" />
              ))}
            </div>
            <div className="cw-ctl__tres cw-ctl__sigue">
              {[0, 1, 2].map((i) => (
                <Esqueleto key={i} alto={180} className="cw-ctl__espera" />
              ))}
            </div>
          </Cargando>
        )}
      </MarcoControl>
    );
  };
}

/** Lo que cambia algo: guarda la respuesta para toda la web y, si falla, dice por qué. */
export function useAccion() {
  const { poner } = useControl();
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  /** El servidor explicó por qué no; si no, fue la conexión o un daño nuestro. */
  const [rechazo, setRechazo] = useState(false);
  const enCurso = useRef(false);
  const hacer = useCallback(
    async <T extends TuControl>(pedir: () => Promise<T>): Promise<T | null> => {
      if (enCurso.current) return null;
      enCurso.current = true;
      setOcupado(true);
      setFallo(null);
      try {
        const r = await pedir();
        poner(r);
        return r;
      } catch (e) {
        const explicado = tieneMotivo(e) && Boolean((e as ErrorDatos).message);
        setRechazo(explicado);
        setFallo(explicado ? (e as ErrorDatos).message : 'No quedó guardado. Revisa tu conexión e intenta de nuevo.');
        return null;
      } finally {
        enCurso.current = false;
        setOcupado(false);
      }
    },
    [poner],
  );
  const olvidarFallo = useCallback(() => setFallo(null), []);
  return { ocupado, fallo, rechazo, hacer, olvidarFallo };
}

/** El servidor dijo por qué: el código no es, venció o ya no aplica. */
export const tieneMotivo = (e: unknown): boolean => e instanceof ErrorDatos && e.codigo !== 'sin_conexion' && e.codigo !== 'desconocido';

/** El fallo de una acción, si hubo. */
export function SiFalla({ children }: { children: string | null }) {
  const t = useTexto();
  if (!children) return null;
  return (
    <p className="cw-fallo26" role="alert">
      <Icono nombre="alerta" tam={20} />
      {t(children)}
    </p>
  );
}

/** La hora, que avanza sola. Estas pantallas solo se dibujan con «Tu control» cargado, ya en el navegador. */
export function useReloj(cadaMs: number): Date {
  const [ahora, setAhora] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setAhora(new Date()), cadaMs);
    return () => window.clearInterval(id);
  }, [cadaMs]);
  return ahora;
}

/* ---------- Textos ---------- */

/** Una frase con una parte en negrita. Se traduce entera y después se busca la parte. */
export function Frase({ children, fuerte }: { children: string; fuerte: string }) {
  const { t, idioma } = useIdioma();
  const toda = pegarPesos(t(children));
  const parte = pegarPesos(idioma === 'es' ? fuerte : localizar(fuerte, idioma));
  const i = toda.indexOf(parte);
  if (i < 0) return <>{toda}</>;
  return (
    <>
      {toda.slice(0, i)}
      <b>{parte}</b>
      {toda.slice(i + parte.length)}
    </>
  );
}

export function Nota({ icono = 'info', menta, children }: { icono?: NombreIcono; menta?: boolean; children: ReactNode }) {
  return (
    <p className={`cw-nota26 cw-ctl__nota${menta ? ' cw-nota26--menta' : ''}`}>
      <Icono nombre={icono} tam={20} />
      <span>{children}</span>
    </p>
  );
}

/* ---------- Barra ---------- */

/** Cuánto va del límite. Desde el 80 % avisa en ámbar. */
export function BarraGasto({ porcentaje, etiqueta }: { porcentaje: number; etiqueta: string }) {
  const t = useTexto();
  const v = Math.max(0, Math.min(100, porcentaje));
  return (
    <div className={`cw-ctl__barra${vaCerca({ porcentaje: v }) ? ' is-cerca' : ''}`} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v)} aria-label={t(etiqueta)}>
      <span style={{ width: `${v}%` }} />
    </div>
  );
}
export const llevas = (l: Pick<LimiteGasto, 'lleva' | 'valor' | 'moneda'>): string => `Llevas ${pesos(l.lleva, l.moneda)} de ${pesos(l.valor, l.moneda)}`;

/* ---------- La cifra que se escribe ---------- */

/** El valor en grande, para escribir encima. La raya se pone roja si no cuadra. */
export function CampoMonto({ valor, moneda, alCambiar, error, etiqueta }: { valor: number; moneda: string; alCambiar: (v: number) => void; error?: string | null; etiqueta: string }) {
  const t = useTexto();
  const id = useId();
  const campo = useRef<HTMLInputElement>(null);
  const texto = pesos(valor, moneda);
  return (
    <div className={`cw-ctl__monto${error ? ' is-error' : ''}`}>
      <div className="cw-ctl__escribir">
        <input
          ref={campo}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          aria-label={t(etiqueta)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? id : undefined}
          data-largo={texto.length > 11 ? 'si' : undefined}
          placeholder={texto}
          value={valor > 0 ? texto : ''}
          onChange={(e) => alCambiar(leerMonto(e.target.value))}
        />
        {valor > 0 && (
          <button
            type="button"
            className="cl-btn-icono"
            aria-label={t('Borrar el valor')}
            onClick={() => {
              alCambiar(0);
              campo.current?.focus();
            }}
          >
            <Icono nombre="cerrar" tam={20} />
          </button>
        )}
      </div>
      {error && (
        <p className="cl-campo__error" id={id} role="alert">
          <Icono nombre="alerta" tam={16} />
          {t(error)}
        </p>
      )}
    </div>
  );
}

/** Los valores rápidos de ese país. Ninguno viene elegido. */
export function Rapidos({ valores, valor, moneda, alElegir }: { valores: number[]; valor: number; moneda: string; alElegir: (v: number) => void }) {
  const t = useTexto();
  if (valores.length === 0) return null;
  return (
    <div className="cw-ctl__rapidos" role="group" aria-label={t('Valores rápidos')}>
      {valores.map((v) => (
        <button key={v} type="button" className="cl-chip" aria-pressed={v === valor} onClick={() => alElegir(v)}>
          {t(pesos(v, moneda))}
        </button>
      ))}
    </div>
  );
}

/* ---------- Tarjetas y filas ---------- */

/** Ícono, qué es, una línea y a dónde lleva. Toda la tarjeta se puede pulsar. */
export function TarjetaPaso({ icono, titulo, texto, enlace, href, externo, alElegir, ocupado }: { icono: NombreIcono; titulo: string; texto: string; enlace: string; href?: string; externo?: boolean; alElegir?: () => void; ocupado?: boolean }) {
  const t = useTexto();
  const dentro = (
    <>
      <span className="cl-icono-caja">
        <Icono nombre={icono} />
      </span>
      <b>{t(titulo)}</b>
      <span className="cw-ctl__apoyo">{t(texto)}</span>
      <span className="cw-ctl__ir">
        {t(enlace)}
        <Icono nombre="adelante" tam={16} />
      </span>
    </>
  );
  if (href && externo)
    return (
      <a className="cw-tarjeta cw-ctl__paso" href={href}>
        {dentro}
      </a>
    );
  return href ? (
    <Link className="cw-tarjeta cw-ctl__paso" href={href}>
      {dentro}
    </Link>
  ) : (
    <button type="button" className="cw-tarjeta cw-ctl__paso" onClick={alElegir} disabled={ocupado}>
      {dentro}
    </button>
  );
}

export interface FilaDeControl {
  icono: NombreIcono;
  titulo: string;
  detalle?: string;
  href?: string;
  alElegir?: () => void;
  derecha?: ReactNode;
}
/** Filas con ícono: para leer, o con flecha si llevan a algo. */
export function Filas({ filas, lisa }: { filas: FilaDeControl[]; lisa?: boolean }) {
  const t = useTexto();
  return (
    <div className={`cw-lista26${lisa ? ' cw-lista26--lisa' : ''}`}>
      {filas.map((f) => {
        const dentro = (
          <>
            <span className="cl-icono-caja">
              <Icono nombre={f.icono} />
            </span>
            <span className="cw-fila26__texto">
              <b>{t(f.titulo)}</b>
              {f.detalle && <small>{t(f.detalle)}</small>}
            </span>
            {f.derecha ?? ((f.href || f.alElegir) && <Icono nombre="adelante" tam={20} />)}
          </>
        );
        if (f.href)
          return (
            <Link key={f.titulo} className="cw-fila26" href={f.href}>
              {dentro}
            </Link>
          );
        return f.alElegir ? (
          <button key={f.titulo} type="button" className="cw-fila26" onClick={f.alElegir}>
            {dentro}
          </button>
        ) : (
          <div key={f.titulo} className="cw-fila26">
            {dentro}
          </div>
        );
      })}
    </div>
  );
}

/** La línea de ayuda con su enlace para llamar, siempre a la mano. */
export function TarjetaLinea({ numero, detalle, boton }: { numero: string; detalle?: string; boton?: string }) {
  const t = useTexto();
  const linea = lineaDeAyuda(numero);
  return (
    <div className="cw-tarjeta cw-ctl__linea">
      <span>
        <b>{t(linea.nombre)}</b>
        <small>{t(detalle ?? linea.corto)}</small>
      </span>
      <a className="cl-btn cl-btn--secundario cl-btn--compacto" href={linea.marcar} aria-label={t(`Llamar a la ${linea.nombre}`)}>
        {t(boton ?? 'Llamar')}
      </a>
    </div>
  );
}

/** «Línea 106, gratis y a toda hora.» */
export const lineaEnCorto = (numero: string): string => {
  const l = lineaDeAyuda(numero);
  return `${l.nombre}, ${l.corto.toLowerCase()}`;
};

/** Pregunta centrada con sus botones; la principal primero. */
export function Centrado({ icono, titulo, texto, acciones, nota, fallo, tono = 'vacio' }: { icono: NombreIcono; titulo: string; texto: string; tono?: 'vacio' | 'aviso'; acciones: { texto: string; href?: string; alElegir?: () => void; ocupado?: boolean }[]; nota?: string; fallo?: string | null }) {
  const t = useTexto();
  return (
    <EstadoCentrado
      tono={tono}
      icono={icono}
      titulo={t(titulo)}
      texto={t(texto)}
      acciones={acciones.map((a, i) => {
        const clase = `cl-btn${i === 0 ? '' : ' cl-btn--secundario'}`;
        return a.href ? (
          <Link key={a.texto} className={clase} href={a.href}>
            {t(a.texto)}
          </Link>
        ) : (
          <button key={a.texto} type="button" className={clase} onClick={a.alElegir} disabled={a.ocupado}>
            {t(a.texto)}
          </button>
        );
      })}
    >
      {nota && <p className="cw-estado__texto">{t(nota)}</p>}
      <SiFalla>{fallo ?? null}</SiFalla>
    </EstadoCentrado>
  );
}

/** Franja oscura con lo que falta en grande. */
export function Franja({ icono, titulo, texto, cifra, resto }: { icono: NombreIcono; titulo: string; texto: string; cifra?: string; resto?: string }) {
  const t = useTexto();
  return (
    <section className="cl-bloque cl-bloque--pino cw-ctl__franja">
      <div>
        <Icono nombre={icono} />
        <h1>{t(titulo)}</h1>
        <p>{t(texto)}</p>
      </div>
      {cifra && (
        <p className="cw-ctl__cifra">
          <b>{t(cifra)}</b> {resto && <span>{t(resto)}</span>}
        </p>
      )}
    </section>
  );
}
