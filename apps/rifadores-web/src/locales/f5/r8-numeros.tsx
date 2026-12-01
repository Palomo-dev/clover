'use client';

/**
 * R8 · Números y precio. Mesas: R8-1440, R8-1440-incumple, R8-1440-calculo-todo, R8-1440-calculo-60.
 * La cantidad de boletos sale del catálogo `obtenerReglas().tamanos` (los «por validar» solo en ensayo).
 */
import Link from 'next/link';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  agruparMiles,
  cifrasEnPalabras,
  formatearBoleto,
  formatearCantidad,
  formatearPesos,
  NOTA_POR_VALIDAR,
  tamanosDisponibles,
  validarPremioMinimo,
  type ReglasRifa,
  type TamanoRifa,
} from '@clover/datos-rifadores';
import { Icono } from '@/locales/icono';
import { useVariante } from '@/locales/variante';
import { AsistentePasos } from './asistente-pasos';
import { conMono, leerPesos, M } from './comun';
import { useAsistente } from './contexto';
import { SimuladorConCalculo, type Pestana } from './simulador';

/** Ayuda del selector: numeración y cómo gana (rifa/f5.md R8), armada con la regla del tamaño. */
export function ayudaCantidad(t: TamanoRifa): string {
  const desde = formatearBoleto(0, t.cifras);
  const hasta = formatearBoleto(t.boletos - 1, t.cifras);
  const r = t.regla;
  const gana =
    r.tipo === 'ultimas-cifras'
      ? r.cifras >= t.cifras
        ? `las ${cifrasEnPalabras(r.cifras)} cifras del premio mayor`
        : `las ${cifrasEnPalabras(r.cifras)} últimas cifras del premio mayor`
      : `${r.cifrasSerie === 1 ? 'la última cifra de la serie' : `las últimas ${cifrasEnPalabras(r.cifrasSerie)} cifras de la serie`} y las ${cifrasEnPalabras(r.cifrasNumero)} cifras del número del premio mayor`;
  return `Boletos del ${desde} al ${hasta}. Gana el que coincida con ${gana}.`;
}

/** Precio máximo para que el premio cumpla el mínimo legal, en múltiplos de $ 100. */
export function precioMaximo(valorPremio: number, boletos: number, reglas: ReglasRifa): number {
  const bruto = Math.floor((valorPremio * 100) / (boletos * reglas.porcentajes.premioMinimo.valor));
  return Math.floor(bruto / 100) * 100;
}

function SelectorCantidad({ opciones, elegida, ensayo, alElegir }: { opciones: TamanoRifa[]; elegida?: number | undefined; ensayo: boolean; alElegir: (n: number) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const porValidar = opciones.some((t) => t.estado === 'por validar');
  const indice = Math.max(
    0,
    opciones.findIndex((t) => t.boletos === elegida),
  );
  const tecla = (e: KeyboardEvent, i: number) => {
    const paso = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!paso) return;
    e.preventDefault();
    const j = (i + paso + opciones.length) % opciones.length;
    const t = opciones[j];
    if (t) {
      alElegir(t.boletos);
      refs.current[j]?.focus();
    }
  };
  return (
    <>
      <div className="w5-seg" role="radiogroup" aria-labelledby="r8-cantidad-et" style={{ gridTemplateColumns: `repeat(${opciones.length}, 1fr)` }}>
        {opciones.map((t, i) => (
          <button
            key={t.boletos}
            ref={(n) => {
              refs.current[i] = n;
            }}
            type="button"
            role="radio"
            aria-checked={t.boletos === elegida}
            tabIndex={i === indice ? 0 : -1}
            {...(t.estado === 'por validar' ? { 'aria-describedby': 'r8-nota-validar' } : {})}
            onClick={() => alElegir(t.boletos)}
            onKeyDown={(e) => tecla(e, i)}
          >
            {formatearCantidad(t.boletos)}
          </button>
        ))}
      </div>
      {porValidar && ensayo ? (
        <span className="cl-campo__ayuda" id="r8-nota-validar">
          {formatearCantidad(opciones.find((t) => t.estado === 'por validar')?.boletos ?? 0)}: {NOTA_POR_VALIDAR}
        </span>
      ) : null}
    </>
  );
}

export function R8Numeros() {
  const a = useAsistente();
  const variante = useVariante();
  const { borrador: b, reglas } = a;
  const [precioTexto, setPrecioTexto] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const calculoInicial: Pestana | null = variante === 'calculo-todo' ? 'todo' : variante === 'calculo-60' ? 'parcial' : null;
  const aplicada = useRef(false);

  // Mesa «Incumple el 40 %»: el precio de la mesa ($ 90.000) escrito en el campo.
  useEffect(() => {
    if (variante !== 'incumple' || aplicada.current || a.estado !== 'listo') return;
    aplicada.current = true;
    a.cambiar((x) => ({ ...x, precio: 90_000 }));
  }, [variante, a]);

  const opciones = reglas ? tamanosDisponibles(reglas.tamanos, a.ensayo) : [];
  const tamano = reglas?.tamanos.find((t) => t.boletos === b.boletos);
  const valor = b.premio.valor ?? 0;
  const aviso = reglas && b.boletos && b.precio && valor ? validarPremioMinimo(b.boletos, b.precio, valor, reglas) : null;
  const maximo = reglas && b.boletos && valor ? precioMaximo(valor, b.boletos, reglas) : null;
  const textoCampo = precioTexto ?? (b.precio ? agruparMiles(b.precio) : '');
  const mensaje = aviso ?? error;

  const validar = () => {
    if (!b.precio) {
      setError(textoCampo.trim() ? 'El precio debe ser mayor que $ 0.' : 'Escribe el precio del boleto.');
      document.getElementById('r8-precio')?.focus();
      return false;
    }
    return !aviso;
  };

  return (
    <AsistentePasos
      paso={2}
      validar={validar}
      siguienteDeshabilitado={!!aviso}
      {...(aviso ? { ayuda: 'Ajusta el precio o la cantidad para seguir.' } : {})}
      simulador={reglas ? <SimuladorConCalculo borrador={b} reglas={reglas} inicial={calculoInicial} /> : null}
    >
      <div className="w5-form">
        <div className="w5-encabezado">
          <h2>Números y precio</h2>
          <p>Elige cuántos boletos y a qué precio. Las cuentas cambian al instante.</p>
        </div>
        <div className="cl-campo">
          <span className="cl-campo__etiqueta" id="r8-cantidad-et">
            Cantidad de boletos
          </span>
          <SelectorCantidad opciones={opciones} elegida={b.boletos} ensayo={a.ensayo} alElegir={(n) => a.cambiar((x) => ({ ...x, boletos: n }))} />
          {tamano ? <span className="cl-campo__ayuda">{conMonoBoletos(ayudaCantidad(tamano))}</span> : null}
        </div>
        <div className="w5-fila-campos w5-fila-campos--308" style={{ alignItems: 'start' }}>
          <div className={`cl-campo${mensaje ? ' is-error' : ''}`}>
            <label className="cl-campo__etiqueta" htmlFor="r8-precio">
              Precio del boleto
            </label>
            <span className={`cl-entrada cl-entrada--mono${mensaje ? ' w5-entrada-error' : ''}`}>
              <span className="cl-entrada__prefijo">$</span>
              <input
                id="r8-precio"
                inputMode="numeric"
                value={textoCampo}
                aria-invalid={!!mensaje}
                aria-describedby={mensaje ? 'r8-precio-error r8-precio-ayuda' : 'r8-precio-ayuda'}
                onChange={(e) => {
                  const v = leerPesos(e.target.value);
                  setError(null);
                  setPrecioTexto(v === undefined ? e.target.value.replace(/\D/g, '') : agruparMiles(v));
                  a.cambiar((x) => ({ ...x, precio: v && v > 0 ? v : undefined }));
                }}
                onBlur={() => setPrecioTexto(null)}
              />
            </span>
            {mensaje ? (
              <span className="cl-campo__error" id="r8-precio-error" role="alert">
                <Icono nombre="alerta" tamano={16} />
                <span>{conMono(mensaje)}</span>
              </span>
            ) : null}
            <span className="cl-campo__ayuda" id="r8-precio-ayuda">
              En pesos, sin centavos.
              {maximo !== null && b.boletos ? (
                <>
                  {' '}
                  Con <M>{formatearCantidad(b.boletos)}</M> boletos, el precio máximo para tu premio es <span className="w5-mono">{formatearPesos(maximo)}.</span>
                </>
              ) : null}
            </span>
          </div>
          <div className="w5-fila" style={{ height: 48, marginTop: 23, gap: 12 }}>
            <span>
              Tu premio: <M>{valor ? formatearPesos(valor) : '—'}</M>
            </span>
            <Link className="w5-enlace" href="/crear/premio">
              Cambiar
            </Link>
          </div>
        </div>
      </div>
    </AsistentePasos>
  );
}

/** «Boletos del N.º 0000 al N.º 0999…» con los números en Mono. */
function conMonoBoletos(texto: string) {
  return texto.split(/(\d{4,})/g).map((p, i) => (i % 2 === 1 ? <M key={i}>{p}</M> : p));
}
