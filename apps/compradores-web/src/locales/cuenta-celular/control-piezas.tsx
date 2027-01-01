'use client';

/** Piezas de «Tu control» en celular, con las medidas de la app. Lo que hacen es lo mismo de escritorio. */
import { useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { PERIODO, PERIODOS, leerMonto, lineaDeAyuda, pesos, rangoPausas, segundosRestantes, type PeriodoLimite, type TuControl } from '@clover/datos-compradores';
import { anchoEnEm } from '@clover/tokens';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Campo, CodigoVerificacion, Segmentado } from '@clover/ui-web';
import { Esqueleto, Icono } from '@/locales';
import { Frase, RUTA, useReloj } from '../control/piezas';
import type { useCodigo } from '../control/codigo';
import { Bloque, Boton, Enlace, Fallo, Fila, Grupo, Nota, Seccion, Tarjeta, useTx } from './piezas';

/** La cifra más grande que cabe en una línea, hasta 56. */
const quepa = (cifra: string): CSSProperties => ({ '--cc-em': anchoEnEm(cifra, -0.04) }) as CSSProperties;

/** Cifra grande con su rótulo encima. */
export function Cifra({ etiqueta, valor }: { etiqueta: string; valor: string }) {
  const t = useTx();
  return (
    <div className="cc-cifra">
      <p className="cc-cifra__rotulo">{t(etiqueta)}</p>
      <p className="cc-cifra__valor" style={quepa(t(valor))}>
        <span>{t(valor)}</span>
      </p>
    </div>
  );
}

/** Lo que falta, enorme, con su unidad al lado. */
export function Falta({ cifra, resto }: { cifra: string; resto: string }) {
  const t = useTx();
  return (
    <p className="cc-falta">
      <b>{t(cifra)}</b> <span className="cc-h3">{t(resto)}</span>
    </p>
  );
}

/** El bloque oscuro de «no puedes comprar»: ícono, qué pasa, cuánto falta y la fecha. */
export function BloqueParada({ icono, titulo, tono = 'pino', texto, children }: { icono?: NombreIcono; titulo: string; tono?: 'pino' | 'menta'; texto: string; children: ReactNode }) {
  const t = useTx();
  return (
    <Bloque tono={tono}>
      <h2 className="cc-parada__titulo">
        {icono && <Icono nombre={icono} tam={20} />}
        <span>{t(titulo)}</span>
      </h2>
      {children}
      <p className="cc-pie">{t(texto)}</p>
    </Bloque>
  );
}

/** Filas para leer, sin flecha: qué pasa si sigue. */
export const Puntos = ({ puntos }: { puntos: { icono: NombreIcono; titulo: string; detalle?: string }[] }) => (
  <Grupo>
    {puntos.map((p) => (
      <Fila key={p.titulo} {...p} />
    ))}
  </Grupo>
);

/** Nota Menta con una parte en negrita. */
export const NotaFuerte = ({ icono = 'reloj', fuerte, children }: { icono?: NombreIcono; fuerte: string; children: string }) => (
  <Nota icono={icono} menta>
    <Frase fuerte={fuerte}>{children}</Frase>
  </Nota>
);

/** La línea de ayuda con su botón, siempre a la mano. */
export function TarjetaLinea({ numero, detalle }: { numero: string; detalle?: string }) {
  const t = useTx();
  const linea = lineaDeAyuda(numero);
  return (
    <Tarjeta className="cc-linea">
      <p>
        <b className="cc-h3">{t(linea.nombre)}</b>
        <small>{t(detalle ?? linea.corto)}</small>
      </p>
      <Boton compacto href={linea.marcar} externo etiqueta={`Llamar a la ${linea.nombre}`}>
        Llamar
      </Boton>
    </Tarjeta>
  );
}

/** «Línea 106, gratis y a toda hora». */
export const conQuien = (numero: string): string => {
  const l = lineaDeAyuda(numero);
  return `${l.nombre}, ${l.corto.toLowerCase()}`;
};

/** Pausa, autoexclusión y con quién hablar. */
export const SiNecesitasParar = ({ control }: { control: TuControl }) => (
  <Seccion titulo="Si necesitas parar">
    <Grupo>
      <Fila icono="pausa" titulo="Tomar una pausa" detalle={rangoPausas(control.opciones)} href={`${RUTA}?abrir=pausa`} />
      <Fila icono="bloquear" titulo="Autoexclusión" detalle="6 meses o más sin poder comprar" href={`${RUTA}/autoexclusion`} />
      <Fila icono="mensajes" titulo="Hablar con alguien" detalle={conQuien(control.lineaAyuda)} href={`${RUTA}/ayuda`} />
    </Grupo>
  </Seccion>
);

/* ---------- La cifra que se escribe ---------- */

/** El valor en grande, para escribir encima. La raya se pone roja si no cuadra. */
export function CampoMonto({ valor, moneda, alCambiar, error, etiqueta }: { valor: number; moneda: string; alCambiar: (v: number) => void; error?: string | null; etiqueta: string }) {
  const t = useTx();
  const id = useId();
  const campo = useRef<HTMLInputElement>(null);
  const texto = t(pesos(valor, moneda));
  return (
    <div className="cc-monto">
      <div className={`cc-monto__raya${error ? ' is-error' : ''}`}>
        <div className="cc-monto__ancho" style={quepa(texto)}>
          <input
            ref={campo}
            type="text"
            inputMode="numeric"
            autoComplete="off"
            aria-label={t(etiqueta)}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? id : undefined}
            placeholder={texto}
            value={valor > 0 ? texto : ''}
            onChange={(e) => alCambiar(leerMonto(e.target.value))}
          />
        </div>
        {valor > 0 && (
          <button
            type="button"
            className="cc-monto__borrar"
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
        <div id={id}>
          <Fallo>{error}</Fallo>
        </div>
      )}
    </div>
  );
}

/** Los valores rápidos de ese país. Ninguno viene elegido. */
export function Rapidos({ valores, valor, moneda, alElegir }: { valores: number[]; valor: number; moneda: string; alElegir: (v: number) => void }) {
  const t = useTx();
  if (valores.length === 0) return null;
  return (
    <div className="cc-rapidos" role="group" aria-label={t('Valores rápidos')}>
      {valores.map((v) => (
        <button key={v} type="button" className="cl-chip" aria-pressed={v === valor} onClick={() => alElegir(v)}>
          {t(pesos(v, moneda))}
        </button>
      ))}
    </div>
  );
}

/** Cada día, cada semana o cada mes. */
export function CadaCuanto({ activa, alCambiar }: { activa: PeriodoLimite; alCambiar: (p: PeriodoLimite) => void }) {
  const t = useTx();
  return <Segmentado etiqueta={t('Cada cuánto')} opciones={PERIODOS.map((p) => ({ clave: p, etiqueta: t(PERIODO[p].chip) }))} activa={activa} alCambiar={alCambiar} />;
}

/* ---------- El código ---------- */

const reloj = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

/** El código que llega al correo: a dónde se envió, las casillas, cuándo vence y pedir otro. */
export function CampoCodigo({ codigo: { enviado, fallo, pidiendo, enviar }, valor, alCambiar, error, ocupado }: { codigo: ReturnType<typeof useCodigo>; valor: string; alCambiar: (v: string) => void; error: string | null; ocupado: boolean }) {
  const t = useTx();
  const ahora = useReloj(1000);
  if (!enviado)
    return fallo ? (
      <div className="cc-espera">
        <Fallo>{fallo}</Fallo>
        <Boton variante="secundario" cargando={pidiendo} alTocar={() => void enviar()}>
          Intentar de nuevo
        </Boton>
      </div>
    ) : (
      <div className="cc-espera" role="status" aria-label={t('Enviando el código')}>
        <Esqueleto alto={24} />
        <Esqueleto alto={64} />
      </div>
    );
  // El reloj de la página va hasta un segundo atrás de cuando llegó el código.
  const momento = new Date(Math.max(ahora.getTime(), enviado.en));
  const vence = segundosRestantes(enviado.codigo.venceEn, momento);
  const espera = Math.ceil(enviado.codigo.reenviarEnSegundos - (momento.getTime() - enviado.en) / 1000);
  const malo = error ?? fallo;
  return (
    <div className="cc-verificar">
      <p className="cc-suave">{t(`Lo enviamos a ${enviado.codigo.destino} para saber que eres tú.`)}</p>
      <Campo como="grupo" etiqueta={t(`Código de ${enviado.codigo.cifras} cifras`)} {...(malo ? { error: t(malo) } : {})}>
        <CodigoVerificacion longitud={enviado.codigo.cifras} valor={valor} deshabilitado={ocupado} alCambiar={alCambiar} />
      </Campo>
      <div className="cc-verificar__pie">
        <p className="cc-pie cc-suave">{t(vence > 0 ? `Vence en ${reloj(vence)}` : 'El código venció')}</p>
        {espera > 0 && vence > 0 ? (
          <p className="cc-pie cc-suave">{t(`Enviar otro en ${espera} s`)}</p>
        ) : (
          <Enlace
            deshabilitado={pidiendo}
            alTocar={() => {
              alCambiar('');
              void enviar();
            }}
          >
            Enviar otro
          </Enlace>
        )}
      </div>
    </div>
  );
}

/** Cuál de los botones se pulsó: solo ese muestra que está trabajando. */
export function useCual<C extends string>(ocupado: boolean) {
  const [cual, setCual] = useState<C | null>(null);
  return { marcar: setCual, trabaja: (c: C) => ocupado && cual === c };
}
