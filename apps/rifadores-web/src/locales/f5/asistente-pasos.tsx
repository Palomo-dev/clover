'use client';

/**
 * Plantilla «Asistente por pasos» (diseno/rweb/base.md §5.3 y f5.md §2): menú en riel de 72 (modo
 * enfoque), pasos de 248, formulario, simulador de 376 siempre visible y barra de acciones de 80.
 * Guarda el borrador con el repositorio en «Siguiente», «Paso anterior» y «Guardar y salir».
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { MarcoEscritorio } from '@/locales/marcos';
import { PanelAsistente } from '@/locales/panel-asistente';
import { Icono } from '@/locales/icono';
import { Cargando, ErrorCarga } from '@/locales/estados';
import { useAsistente } from './contexto';
import { HORAS_EJEMPLO } from './ejemplo';
import { M } from './comun';

export const PASOS = [
  { n: 1, nombre: 'Premio', ruta: '/crear/premio' },
  { n: 2, nombre: 'Números y precio', ruta: '/crear/numeros' },
  { n: 3, nombre: 'Sorteo', ruta: '/crear/sorteo' },
  { n: 4, nombre: 'Evidencias', ruta: '/crear/evidencias' },
  { n: 5, nombre: 'Póliza', ruta: '/crear/poliza' },
  { n: 6, nombre: 'Resumen', ruta: '/crear/resumen' },
] as const;

/** Aviso breve (cl-toast) abajo de la pantalla. */
export function Aviso({ texto }: { texto: string | null }) {
  return (
    <div className="r5-toast-zona" aria-live="polite" role="status">
      {texto ? (
        <div className="cl-toast">
          <Icono nombre="check-circulo" tamano={20} />
          <span>{texto}</span>
        </div>
      ) : null}
    </div>
  );
}

export function useAvisoBreve(): [string | null, (t: string) => void] {
  const [texto, setTexto] = useState<string | null>(null);
  useEffect(() => {
    if (!texto) return;
    const t = setTimeout(() => setTexto(null), 4000);
    return () => clearTimeout(t);
  }, [texto]);
  return [texto, setTexto];
}

const AbrirAsistente = createContext<() => void>(() => undefined);

/** Abre el panel del Asistente de Clover (reemplaza al simulador), p. ej. desde «Redactar con el asistente». */
export function useAbrirAsistente(): () => void {
  return useContext(AbrirAsistente);
}

export interface PropsAsistente {
  paso: 1 | 2 | 3 | 4 | 5 | 6;
  children: ReactNode;
  /** Columna derecha: el simulador o el panel «Cómo se calcula». */
  simulador: ReactNode;
  /** Clase extra del formulario (`w5-form-r7`, `w5-form-ancho`). */
  claseForm?: string;
  /** Valida el paso; devuelve false para quedarse. */
  validar?: () => boolean;
  siguienteDeshabilitado?: boolean;
  textoSiguiente?: string;
  /** Texto de ayuda 12/17 a la izquierda del botón. */
  ayuda?: ReactNode;
  /** Bloque «Total a pagar» de R12. */
  total?: ReactNode;
  /** Acción propia del botón principal (R12: abrir la pasarela). */
  alPrincipal?: () => void;
  capas?: ReactNode;
}

export function AsistentePasos({ paso, children, simulador, claseForm, validar, siguienteDeshabilitado, textoSiguiente = 'Siguiente', ayuda, total, alPrincipal, capas }: PropsAsistente) {
  const a = useAsistente();
  const router = useRouter();
  const [ia, setIa] = useState(false);
  const [aviso, setAviso] = useAvisoBreve();
  const actual = PASOS[paso - 1] ?? PASOS[0];
  const alcanzado = Math.max(a.borrador.paso, paso);

  const ir = async (destino: number) => {
    const p = PASOS[destino - 1];
    if (!p) return;
    await a.guardar(destino > paso ? destino : undefined);
    router.push(p.ruta);
  };

  const siguiente = () => {
    if (alPrincipal) return alPrincipal();
    if (validar && !validar()) return;
    void ir(paso + 1);
  };

  const guardarYSalir = async () => {
    await a.guardar();
    setAviso('Guardamos tu borrador. Lo encuentras en Mis rifas.');
    setTimeout(() => router.push('/inicio'), 1500);
  };

  const hora = a.guardadoA ?? (a.ejemplo ? HORAS_EJEMPLO[paso] : null);
  const nombre = a.borrador.premio.nombre?.trim();

  return (
    <div className="r5-asistente">
      <MarcoEscritorio
        activo="crear"
        enfoque
        sinContenido
        migas="Mis rifas"
        titulo="Crear rifa"
        acciones={
          <>
            <button className="cl-btn cl-btn--texto" type="button" onClick={() => void guardarYSalir()}>
              Guardar y salir
            </button>
            <button className="w5-btn-ia" type="button" aria-expanded={ia} onClick={() => setIa((v) => !v)}>
              <Icono nombre="asistente" tamano={20} />
              Asistente de Clover<small>Inteligencia artificial</small>
            </button>
          </>
        }
        capas={
          <>
            {capas}
            <Aviso texto={aviso} />
          </>
        }
      >
        {a.estado === 'cargando' ? (
          <main className="w5-centro">
            <Cargando />
          </main>
        ) : a.estado === 'error' ? (
          <main className="w5-centro">
            <ErrorCarga reintentar={a.reintentar} />
          </main>
        ) : (
          <div className="w-crear">
            <aside className="w-crear__pasos" aria-label="Pasos de la rifa">
              <div className="w5-borrador">
                <span className="w5-mini">
                  <Icono nombre="premio" />
                </span>
                <div className="w5-pila-1">
                  <p className="w5-borrador__nombre">
                    {(nombre || 'Rifa sin nombre').split(' ').map((p, i) => (
                      <span key={i}>
                        {i > 0 ? ' ' : null}
                        {p.includes('-') ? <span className="w5-sin">{p}</span> : p}
                      </span>
                    ))}
                  </p>
                  <span>
                    <span className="cl-etiqueta cl-etiqueta--neutra">Borrador</span>
                  </span>
                </div>
              </div>
              <ol className="w5-pasos">
                {PASOS.map((p) => {
                  const esActual = p.n === paso;
                  const hecho = !esActual && p.n < alcanzado;
                  const marca = hecho ? <Icono nombre="check" /> : p.n;
                  return (
                    <li key={p.n}>
                      {esActual || hecho ? (
                        <Link
                          className={`w5-paso${esActual ? ' is-actual' : ' is-hecho'}`}
                          href={p.ruta}
                          {...(esActual ? { 'aria-current': 'step' as const } : {})}
                          onClick={(e) => {
                            if (esActual) return;
                            e.preventDefault();
                            void ir(p.n);
                          }}
                        >
                          <span className="w5-paso__m">{marca}</span>
                          {p.nombre}
                          {hecho ? <span className="cl-oculto"> (hecho)</span> : null}
                        </Link>
                      ) : (
                        <span className="w5-paso">
                          <span className="w5-paso__m">{marca}</span>
                          {p.nombre}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ol>
              <div className="w5-pasos__pie" aria-live="polite">
                <p>
                  Paso <M>{paso}</M> de <M>{PASOS.length}</M> · {actual.nombre}
                </p>
                <p>
                  {a.guardando ? 'Guardando…' : a.sinConexion ? 'Sin conexión. Guardamos al volver.' : hora ? (
                    <>
                      Guardado <M>{hora}</M>
                    </>
                  ) : null}
                </p>
              </div>
            </aside>
            <main className={`w-crear__form${claseForm ? ` ${claseForm}` : ''}`}>
              <AbrirAsistente.Provider value={() => setIa(true)}>{children}</AbrirAsistente.Provider>
            </main>
            {ia ? <PanelAsistente alCerrar={() => setIa(false)} /> : simulador}
            <div className="w-crear__barra w5-barra">
              {paso > 1 ? (
                <button className="cl-btn cl-btn--secundario" type="button" onClick={() => void ir(paso - 1)}>
                  Paso anterior
                </button>
              ) : null}
              <div className="w-empuje w5-fila" style={{ gap: 24 }}>
                {ayuda ? (
                  <p className="w5-barra-ayuda" id="r5-ayuda-barra">
                    {ayuda}
                  </p>
                ) : null}
                {total}
                <button
                  className="cl-btn"
                  type="button"
                  disabled={siguienteDeshabilitado}
                  {...(siguienteDeshabilitado ? { 'aria-disabled': true } : {})}
                  {...(ayuda ? { 'aria-describedby': 'r5-ayuda-barra' } : {})}
                  onClick={siguiente}
                >
                  {textoSiguiente}
                </button>
              </div>
            </div>
          </div>
        )}
      </MarcoEscritorio>
    </div>
  );
}
