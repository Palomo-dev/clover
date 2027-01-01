'use client';

/**
 * Plantilla de los pasos de crear rifa: `MarcoPasos` con el título, el formulario, el lateral y el pie.
 * Guarda el borrador con el repositorio en «Siguiente», «Atrás» y «Guardar y salir». Si no se pudo guardar, lo dice
 * arriba con «Reintentar» y pregunta antes de salir.
 * En celular el pie queda fijo abajo, con el monto y la acción; «Atrás» está en la cabecera.
 */
import { useRouter, useSearchParams } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Boton, Icono, type BotonProps } from '@clover/ui-web';
import { AvisoFlotante, Cargando, Dialogo, Encabezado, Esqueleto, EstadoErrorCarga, useCelular } from '@/locales/kit';
import { EnlaceSalida, MarcoPasos } from '@/locales/marcos';
import { PanelAsistente } from '@/locales/panel-asistente';
import { sinCortar } from './comun';
import { useAsistente } from './contexto';
import { HORAS_EJEMPLO } from './ejemplo';
import { nombreEnCelular, pasoGuardado, pasosDe, recordarPaso, type NumeroPaso, type Paso } from './pasos';
import { Enlace } from './piezas';

/** Un aviso corto abajo; se va solo. `[nodo, avisar]` */
export function useAvisoBreve(): [ReactNode, (t: string) => void] {
  const [texto, setTexto] = useState<string | null>(null);
  const cerrar = useCallback(() => setTexto(null), []);
  return [texto ? <AvisoFlotante key={texto} texto={texto} alCerrar={cerrar} /> : null, setTexto];
}

const AbrirAsistente = createContext<() => void>(() => undefined);

/** Abre el panel del Asistente de Clover, p. ej. desde «Redactar con el asistente». */
export function useAbrirAsistente(): () => void {
  return useContext(AbrirAsistente);
}

/** «Editar» en el resumen de celular: al terminar el paso se vuelve a él, como en la app. */
export function useVuelveAlResumen(): boolean {
  const desde = useSearchParams().get('desde');
  return useCelular() && desde === 'resumen';
}

export interface PropsAsistente {
  paso: NumeroPaso;
  titulo: string;
  /** Un dibujo junto al título (el premio del que se trata). */
  figura?: ReactNode;
  apoyo?: string;
  children: ReactNode;
  /** Columna derecha: la vista previa, las cuentas o lo que toque en el paso. */
  lateral: ReactNode;
  etiquetaLateral?: string;
  /** Valida el paso; devuelve false para quedarse. */
  validar?: () => boolean;
  /** El monto del pie: «$ 6.400.000 · Pagas ahora». */
  monto?: { valor: string; apoyo: string } | undefined;
  /** Cambia el botón principal del pie; sin esto, «Siguiente». */
  accion?: { texto: string; variante?: BotonProps['variante']; alPresionar: () => void; deshabilitada?: boolean; cargando?: boolean } | undefined;
  siguienteDeshabilitado?: boolean;
  /** Por qué no se puede seguir; describe el botón. */
  ayuda?: string | undefined;
  /** El total y la acción van en el lateral (Revisar): el pie de la izquierda solo lleva «Atrás». */
  pieEnLateral?: boolean;
  capas?: ReactNode;
  /** «Atrás» y lo que sigue, cuando el paso tiene varias pantallas (combos). */
  alAtras?: (() => void) | undefined;
  alSeguir?: (() => void) | undefined;
  /** Antes de salir o de ir a otro paso: guarda lo que esta pantalla tenga sin guardar. */
  antesDeSalir?: (() => Promise<unknown>) | undefined;
  /** En celular, el nombre del paso en la barra («Combo», «Gastos») o una pantalla suelta: solo «atrás», sin pasos. */
  celular?: { nombre?: string; total?: number; suelta?: boolean; sobrePie?: ReactNode; bajoPie?: ReactNode };
}

function EsqueletoPaso() {
  return (
    <Cargando etiqueta="Cargando el borrador">
      <div className="rw-c-form">
        <Esqueleto ancho="60%" alto={40} />
        <Esqueleto ancho="40%" alto={18} />
        <Esqueleto ancho="100%" alto={236} />
        <Esqueleto ancho="100%" alto={56} />
        <Esqueleto ancho="100%" alto={56} />
        <Esqueleto ancho="100%" alto={56} />
      </div>
    </Cargando>
  );
}

/** Los pasos de esta rifa: una «Verificada por Clover» no lleva póliza (la API la rechaza). */
export function usePasos(): Paso[] {
  const { reglas, borrador } = useAsistente();
  // En un combo siempre se ve quién responde por la entrega, aunque no haya póliza que pagar.
  return pasosDe(!reglas?.porcentajes.sinPagoPrevio || !!borrador.combo);
}

export function AsistentePasos({ paso, titulo, figura, apoyo, children, lateral, etiquetaLateral = 'Así va tu rifa', validar, monto, accion, siguienteDeshabilitado, ayuda, pieEnLateral, capas, alAtras, alSeguir, antesDeSalir, celular }: PropsAsistente) {
  const a = useAsistente();
  const router = useRouter();
  const [ia, setIa] = useState(false);
  const [saliendo, setSaliendo] = useState(false);
  const [aviso, avisar] = useAvisoBreve();
  const pasos = usePasos();
  const enCelular = useCelular();
  const vuelve = useVuelveAlResumen() && paso < 7;
  const lugar = (n: number) => Math.max(1, pasos.filter((p) => p.n <= n).length);
  const actual = lugar(paso);
  const alcanzado = lugar(Math.max(pasoGuardado(a.borrador, pasos.some((p) => p.n === 6)).n, paso));

  const cargado = a.estado === 'listo';
  useEffect(() => {
    if (cargado) recordarPaso(a.borrador.id, paso);
  }, [cargado, a.borrador.id, paso]);

  const ir = async (destino: number) => {
    const p = pasos[destino - 1];
    if (!p) return;
    await antesDeSalir?.();
    await a.guardar(p.n > paso ? p.guarda : undefined);
    router.push(p.ruta);
  };

  const siguiente = () => {
    if (validar && !validar()) return;
    if (alSeguir) alSeguir();
    else void ir(vuelve ? pasos.length : actual + 1);
  };
  const atrasar = () => (alAtras ? alAtras() : void ir(vuelve ? pasos.length : actual - 1));

  const guardarYSalir = async () => {
    await antesDeSalir?.();
    const b = await a.guardar();
    if (!b) return setSaliendo(true);
    setSaliendo(false);
    avisar('Guardamos tu borrador. Lo encuentras en Mis rifas.');
    setTimeout(() => router.push('/inicio'), 1500);
  };

  const hora = a.guardadoA ?? (a.ejemplo ? HORAS_EJEMPLO[paso] : null);
  const listo = a.estado === 'listo';
  const principal = accion ? (
    <Boton variante={accion.variante ?? 'compra'} className="rw-c-pie__accion" deshabilitado={accion.deshabilitada ?? false} cargando={accion.cargando ?? false} onClick={accion.alPresionar} {...(ayuda ? { 'aria-describedby': 'rw-c-ayuda' } : {})}>
      {accion.texto}
    </Boton>
  ) : (
    <Boton variante="compra" className="rw-c-pie__accion" deshabilitado={siguienteDeshabilitado ?? false} onClick={siguiente} {...(ayuda ? { 'aria-describedby': 'rw-c-ayuda' } : {})}>
      {vuelve ? 'Volver al resumen' : 'Siguiente'}
    </Boton>
  );
  const total = monto ? (
    <p className="rw-c-pie__monto">
      <b>{sinCortar(monto.valor)}</b>
      <span>{monto.apoyo}</span>
    </p>
  ) : null;
  const atras =
    paso > 1 || alAtras ? (
      <Boton variante="secundario" className="rw-c-pie__atras" onClick={atrasar}>
        Atrás
      </Boton>
    ) : null;

  const nota = !listo ? null : a.guardando ? (
    'Guardando…'
  ) : a.sinConexion ? (
    'Sin guardar'
  ) : hora ? (
    <>
      <Icono nombre="check" tamano={16} />
      Guardado {hora}
    </>
  ) : (
    'Borrador nuevo'
  );

  // En celular, como en la app: el primer paso se cierra (y guarda); las pantallas sueltas solo vuelven.
  const suelta = celular?.suelta ?? false;
  const cierra = enCelular && paso === 1 && !suelta;

  return (
    <MarcoPasos
      className={`rw-c${suelta ? ' rw-c--suelta' : ''}`}
      pasos={pasos.map((p) => ({ nombre: p.nombre, href: p.ruta }))}
      actual={actual}
      alcanzado={alcanzado}
      alIr={(n) => void ir(n)}
      {...(cierra
        ? { atras: { etiqueta: 'Cerrar y guardar borrador', alPresionar: () => void guardarYSalir() } }
        : paso > 1 || alAtras
          ? { atras: { etiqueta: alAtras ? 'Volver' : 'Paso anterior', alPresionar: atrasar } }
          : {})}
      celular={{
        titulo: suelta ? '' : 'Crear rifa',
        ...(suelta ? {} : { paso: { actual, total: celular?.total ?? pasos.length, nombre: celular?.nombre ?? nombreEnCelular(paso, a.reglas?.porcentajes.sinPagoPrevio ?? false) } }),
        ...(paso > 1 && !suelta ? { acciones: <Enlace onClick={() => void guardarYSalir()}>Guardar y salir</Enlace> } : {}),
        cerrar: cierra,
      }}
      nota={nota}
      salida={
        <>
          <button className="cl-btn-icono rw-c-ia" type="button" aria-label="Asistente de Clover" aria-expanded={ia} onClick={() => setIa((v) => !v)}>
            <Icono nombre="asistente" tamano={20} />
          </button>
          <EnlaceSalida alPresionar={() => void guardarYSalir()}>
            <span className="rw-c-salida">
              <span className="rw-c-salir">Guardar y </span>
              <span>salir</span>
            </span>
          </EnlaceSalida>
        </>
      }
      {...(listo
        ? {
            lateral: (
              <>
                {lateral}
                {pieEnLateral ? (
                  <div className="rw-c-pie rw-c-pie--lateral">
                    {total}
                    {principal}
                  </div>
                ) : null}
              </>
            ),
            etiquetaLateral,
          }
        : {})}
      capas={
        <>
          {capas}
          {ia && listo ? <PanelAsistente alCerrar={() => setIa(false)} /> : null}
          {saliendo ? (
            <Dialogo
              abierto
              alCerrar={() => setSaliendo(false)}
              titulo="¿Salir sin guardar?"
              className="rw-c-centro"
              pie={
                <>
                  <Boton variante="destructivo" onClick={() => router.push('/inicio')}>
                    Salir sin guardar
                  </Boton>
                  <Boton cargando={a.guardando} onClick={() => void guardarYSalir()}>
                    Reintentar y salir
                  </Boton>
                </>
              }
            >
              <p>{a.sinGuardar ? `El último cambio no se guardó: ${a.sinGuardar}. Lo demás sí está guardado.` : (a.motivoSinGuardar ?? 'No pudimos guardar el borrador. Revisa tu conexión e intenta de nuevo.')}</p>
            </Dialogo>
          ) : null}
          {aviso}
        </>
      }
    >
      {a.estado === 'cargando' ? (
        <EsqueletoPaso />
      ) : a.estado === 'error' ? (
        <EstadoErrorCarga alReintentar={a.reintentar} nivel={1} />
      ) : (
        <>
          {nota ? (
            <p className="rw-c-guardado" aria-hidden="true">
              {nota}
            </p>
          ) : null}
          {figura ? (
            <div className="rw-co-titular">
              {figura}
              <Encabezado titulo={titulo} />
            </div>
          ) : (
            <Encabezado titulo={titulo} {...(apoyo ? { apoyo } : {})} />
          )}
          {a.sinConexion && !a.guardando ? (
            <div className="rw-c-tarjeta rw-c-sin-guardar" role="status">
              <Icono nombre="sin-red" tamano={20} />
              <p>{a.motivoSinGuardar ?? 'No pudimos guardar los últimos cambios.'}</p>
              <Enlace onClick={() => void a.guardar()}>Reintentar</Enlace>
            </div>
          ) : null}
          <div className="rw-c-form">
            <AbrirAsistente.Provider value={() => setIa(true)}>{children}</AbrirAsistente.Provider>
          </div>
          {pieEnLateral ? (
            <div className="rw-c-pie rw-c-pie--solo-atras">{atras}</div>
          ) : (
            <div className="rw-c-pie">
              {enCelular ? celular?.sobrePie : null}
              {atras}
              {total}
              {principal}
              {enCelular ? celular?.bajoPie : null}
            </div>
          )}
          {ayuda ? (
            <p className="cl-solo-lector" id="rw-c-ayuda">
              {ayuda}
            </p>
          ) : null}
        </>
      )}
    </MarcoPasos>
  );
}
