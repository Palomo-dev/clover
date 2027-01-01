'use client';

/**
 * R7 en un combo: «¿Qué vas a rifar?» y «Arma tu combo». Estados: `tipo`, `agregar`, `editar`, `quitar`, `orden`; los
 * combos ya armados del ejemplo se abren con `?combo=` (`vacio`, `uno`, `cinco`, `corto`, `listo`, `chico`).
 */
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { formatearCantidad, formatearPesos, type BorradorRifa, type PremioCombo } from '@clover/datos-rifadores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Boton, Etiqueta, Icono, Ilustracion } from '@clover/ui-web';
import { useDatos } from '@/datos/proveedor';
import { Dialogo, dibujoCategoria, useCelular } from '@/locales/kit';
import { useVariante } from '@/locales/variante';
import { AsistentePasos, useVuelveAlResumen } from './asistente-pasos';
import { sinCortar } from './comun';
import { conArticulo, detalleDe, enMayuscula, faltaEnPremio, topesCombo } from './combo';
import { COMBO_DE_MUESTRA, DibujoPremio, FilasIcono, MosaicoCombo } from './combo-piezas';
import { useAsistente } from './contexto';
import { pasosDe } from './pasos';
import { CampoForm, describe, ErrorTexto, TarjetaFila, useFija, VistaPrevia } from './piezas';
import { Archivo, MAX_NOMBRE, R7Premio, TarjetaVideo, useDialogoEntrada, useVideoPremio } from './r7-premio';

/** Nada escrito todavía: se pregunta si es un premio o un combo. */
export const borradorSinPremio = (b: BorradorRifa) => !b.combo && !b.premio.nombre?.trim() && !b.premio.categoria && !b.premio.valor && !b.premio.fotos;

/** El paso 1: qué se rifa, el combo o el premio. */
export function PasoPremio() {
  const a = useAsistente();
  const variante = useVariante();
  const [variantePasada, setVariantePasada] = useState(false);
  if (a.estado !== 'listo') return <R7Premio />;
  const preguntar = a.tipoElegido === false || (a.tipoElegido === null && (borradorSinPremio(a.borrador) || (variante === 'tipo' && !variantePasada)));
  if (preguntar) return <ComboTipo alElegir={() => setVariantePasada(true)} />;
  return a.borrador.combo ? <ComboLista /> : <R7Premio />;
}

function ComboTipo({ alElegir }: { alElegir: () => void }) {
  const a = useAsistente();
  const { dialogo } = useDialogoEntrada();
  const variante = useVariante();
  const [combo, setCombo] = useState(!!a.borrador.combo || variante === 'tipo');
  const [error, setError] = useState<string | null>(null);
  const topes = topesCombo(a.reglas, a.borrador.combo);
  const celular = useCelular();
  const sinPago = a.reglas?.porcentajes.sinPagoPrevio ?? false;
  const seguir = async () => {
    setError(null);
    if (combo !== !!a.borrador.combo) {
      const e = await a.enCombo((r, id) => r.cambiarModoPremio(id, combo));
      if (e) return setError(e);
      // Al volver a un solo premio, las fotos que se ven son las que ya estaban subidas.
      if (!combo) a.cambiarLocales((x) => ({ ...x, fotos: a.borrador.combo?.premios[0] ? a.borrador.combo.premios[0].fotosRef.map((r, i) => ({ nombre: `Foto ${i + 1}`, bytes: 0, referencia: r })) : x.fotos }));
    }
    alElegir();
    a.elegirTipo(true);
  };
  const opciones: { valor: boolean; icono: NombreIcono; titulo: string; detalle: string }[] = [
    { valor: false, icono: celular ? 'regalo' : 'premio', titulo: 'Un solo premio', detalle: 'Una moto, un viaje, un celular' },
    { valor: true, icono: celular ? 'ganador' : 'regalo', titulo: 'Un combo', detalle: `De ${topes.minimo} a ${topes.maximo} premios para una sola persona` },
  ];
  return (
    <AsistentePasos
      paso={1}
      titulo="¿Qué vas a rifar?"
      apoyo="Elige cómo es tu rifa."
      accion={{ texto: 'Continuar', variante: 'compra', alPresionar: () => void seguir(), cargando: a.guardando }}
      lateral={<VistaPrevia hasta="premio" borrador={a.borrador} />}
      capas={dialogo}
      celular={{ nombre: 'Premio', total: pasosDe(!sinPago || combo).length }}
    >
      <div className="rw-co-tipos" role="radiogroup" aria-label="Cómo es tu rifa">
        {opciones.map((o) => (
          <label key={o.titulo} className={`rw-c-tarjeta rw-co-tipo${combo === o.valor ? ' is-elegida' : ''}`}>
            <span className="cl-icono-caja">
              <Icono nombre={o.icono} tamano={32} />
            </span>
            <span className="rw-c-fila__texto">
              <b>{o.titulo}</b>
              <small>{o.detalle}</small>
            </span>
            <input type="radio" className="rw-radio" name="tipo-rifa" checked={combo === o.valor} onChange={() => setCombo(o.valor)} />
          </label>
        ))}
      </div>
      {combo ? (
        <div className="rw-co-asi">
          <MosaicoCombo premios={COMBO_DE_MUESTRA} className="rw-co-muestra" />
          <p className="rw-co-ejemplo">Por ejemplo, un apartamento, un carro y una moto. Cada premio lleva sus fotos y sus papeles.</p>
        </div>
      ) : null}
      <ErrorTexto>{error}</ErrorTexto>
    </AsistentePasos>
  );
}

/** Lo que se puede sumar al combo. «Tecnología» y «Otra cosa» abren la lista de categorías que no tienen fila propia. */
const GRUPOS: { titulo: string; detalle: string; de: RegExp }[] = [
  { titulo: 'Vivienda', detalle: 'Apartamento, casa o lote', de: /vivienda/i },
  { titulo: 'Carros', detalle: 'Nuevos, sin matricular a otro', de: /carro/i },
  { titulo: 'Motos', detalle: 'Nuevas, con factura', de: /moto/i },
  { titulo: 'Tecnología', detalle: 'Celular, computador, televisor', de: /celular|computador|tecnolog/i },
  { titulo: 'Electrodomésticos', detalle: 'Nevera, lavadora, estufa', de: /electrodom/i },
  { titulo: 'Viajes', detalle: 'Con las fechas y lo que incluye', de: /viaje/i },
];

function DialogoAgregar({ alCerrar, alElegir }: { alCerrar: () => void; alElegir: (categoria: string) => void }) {
  const categorias = useDatos((r) => r.obtenerCategorias(), []);
  const celular = useCelular();
  const [grupo, setGrupo] = useState<{ titulo: string; categorias: string[] } | null>(null);
  const disponibles = categorias.estado === 'listo' ? categorias.datos.filter((c) => c.disponibleParaCrear).map((c) => c.nombre) : [];
  const con = GRUPOS.map((g) => ({ ...g, categorias: disponibles.filter((c) => g.de.test(c)) })).filter((g) => g.categorias.length);
  const otras = disponibles.filter((c) => !GRUPOS.some((g) => g.de.test(c)));
  const filas = grupo
    ? grupo.categorias.map((c) => ({ titulo: c, detalle: '', categorias: [c] }))
    : [...con, ...(otras.length ? [{ titulo: 'Otra cosa', detalle: 'Muebles, bicicletas, herramientas y más', categorias: otras }] : [])];
  return (
    <Dialogo abierto alCerrar={alCerrar} ancho={600} titulo={grupo ? grupo.titulo : '¿Qué premio agregas?'} {...(grupo ? { pie: <Boton variante="secundario" onClick={() => setGrupo(null)}>{celular ? 'Ver todas' : 'Volver'}</Boton> } : {})}>
      {categorias.estado === 'cargando' ? <p role="status">Cargando las categorías…</p> : null}
      {categorias.estado === 'error' ? (
        <div className="rw-co-falla" role="alert">
          <p>No pudimos cargar las categorías.</p>
          <Boton variante="secundario" compacto onClick={categorias.recargar}>
            Reintentar
          </Boton>
        </div>
      ) : null}
      <div className="rw-c-agregar rw-co-agregar">
        {filas.map((f) => {
          const dibujo = dibujoCategoria(f.categorias[0]);
          return (
            <button key={f.titulo} type="button" onClick={() => (f.categorias.length > 1 ? setGrupo({ titulo: f.titulo, categorias: f.categorias }) : alElegir(f.categorias[0] ?? ''))}>
              <span className="rw-co-agregar__dibujo">{/vivienda/i.test(f.categorias[0] ?? '') ? <DibujoPremio premio={{ nombre: '', categoria: 'Vivienda', tipo: 'vivienda' }} className="rw-co-mini" /> : dibujo ? <Ilustracion categoria={dibujo} tamano={34} /> : <Icono nombre="premio" tamano={32} />}</span>
              <span className="rw-c-fila__texto">
                <b>{f.titulo}</b>
                {f.detalle ? <small>{f.detalle}</small> : null}
              </span>
              <Icono nombre="adelante" tamano={20} />
            </button>
          );
        })}
      </div>
      {grupo ? null : <p className="rw-c-pequeno">La categoría nos dice a quién mostrarle tu rifa. Un combo sale en todas las que tenga.</p>}
    </Dialogo>
  );
}

const ORDINALES = ['primer', 'segundo'];

/** Cuántos lugares se movió una fila llevada con el dedo. */
export const pasosDeArrastre = (dy: number, alto: number): number => Math.round(dy / alto) || 0;

function BotonAgregar({ texto, id, alPresionar }: { texto: string; id?: string; alPresionar: () => void }) {
  return (
    <button type="button" className="rw-co-mas" onClick={alPresionar} {...(id ? { id } : {})}>
      <Icono nombre="mas" />
      {texto}
    </button>
  );
}

/** Cuánto se espera sin escribir para guardar el nombre. */
const PAUSA_NOMBRE_MS = 700;

/** Los guardados salen uno detrás de otro; sin decirle cuál, solo espera a que termine el último. */
function crearCola() {
  let ultimo: Promise<unknown> = Promise.resolve();
  return (guardar?: () => Promise<unknown>) => (guardar ? (ultimo = ultimo.then(guardar)) : ultimo);
}

type Capa = { tipo: 'agregar' } | { tipo: 'editar' | 'quitar'; premio: PremioCombo } | null;

function ComboLista() {
  const vuelve = useVuelveAlResumen();
  const a = useAsistente();
  const router = useRouter();
  const variante = useVariante();
  const { dialogo } = useDialogoEntrada();
  const { errorVideo, elegirVideo, limpiarVideo } = useVideoPremio();
  const video = useRef<HTMLInputElement>(null);
  const plan = a.borrador.combo;
  const premios = plan?.premios ?? [];
  const n = premios.length;
  const topes = topesCombo(a.reglas, plan);
  const segundo = premios[1];
  const [capa, setCapa] = useState<Capa>(variante === 'agregar' ? { tipo: 'agregar' } : (variante === 'editar' || variante === 'quitar') && segundo ? { tipo: variante, premio: segundo } : null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ texto: string; antes: string[] } | null>(null);
  const [arrastra, setArrastra] = useState<string | null>(null);
  const celular = useCelular();
  /** Con el dedo: la fila que se lleva del asa, desde dónde y cuánto va. */
  const [dedo, setDedo] = useState<{ id: string; desde: number; alto: number; dy: number } | null>(null);
  const soltar = (i: number) => {
    const pasos = dedo ? pasosDeArrastre(dedo.dy, dedo.alto) : 0;
    setDedo(null);
    if (dedo && pasos) alLugar(dedo.id, Math.max(0, Math.min(n - 1, i + pasos)));
  };
  const [nombre, setNombre] = useState(a.borrador.premio.nombre ?? '');
  const [errores, setErrores] = useState<{ premios?: string; nombre?: string; video?: string }>({});
  const cerrar = useFija(() => setCapa(null));

  // El nombre automático cambia con la lista: el campo lo sigue mientras no se esté escribiendo.
  const delPlan = plan?.nombre ?? '';
  const [visto, setVisto] = useState(delPlan);
  /** El último nombre que se mandó a guardar: cuando vuelve del servidor no pisa lo que se siguió escribiendo. */
  const [enviado, setEnviado] = useState<string | null>(null);
  if (visto !== delPlan) {
    setVisto(delPlan);
    if (delPlan !== enviado) setNombre(delPlan);
  }
  const [enCola] = useState(crearCola);
  /** Lo escrito queda en el servidor, no solo en la pantalla: así no se pierde al recargar. */
  const guardarNombre = () => {
    const nuevo = nombre.trim() || delPlan;
    if (nuevo === (a.borrador.premio.nombre ?? '')) return;
    a.cambiar((x) => ({ ...x, premio: { ...x.premio, nombre: nuevo } }));
    setEnviado(nuevo);
    void enCola(() => a.guardar());
  };
  const alPausar = useFija(guardarNombre);
  useEffect(() => {
    if (!nombre.trim() || nombre.trim() === delPlan) return;
    const espera = setTimeout(alPausar, PAUSA_NOMBRE_MS);
    return () => clearTimeout(espera);
  }, [nombre, delPlan, alPausar]);

  const cambiar = async (fn: Parameters<typeof a.enCombo>[0]): Promise<boolean> => {
    setError(null);
    await enCola();
    const e = await a.enCombo(fn);
    setError(e);
    return !e;
  };
  const ordenar = async (ids: string[], texto: string) => {
    const antes = premios.map((p) => p.id);
    if (ids.join() === antes.join()) return;
    if (await cambiar((r, id) => r.ordenarPremios(id, ids))) setAviso({ texto, antes });
  };
  const alLugar = (id: string, lugar: number) => {
    const p = premios.find((x) => x.id === id);
    if (!p || lugar < 0 || lugar >= n) return;
    const ids = premios.map((x) => x.id).filter((x) => x !== id);
    ids.splice(lugar, 0, id);
    void ordenar(ids, lugar === 0 ? `${enMayuscula(conArticulo(p))} quedó de portada.` : `${enMayuscula(conArticulo(p))} quedó en el lugar ${lugar + 1}.`).then(() => document.getElementById(`mover-${id}`)?.focus());
  };
  const teclas = (e: KeyboardEvent, p: PremioCombo, i: number) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    alLugar(p.id, i + (e.key === 'ArrowUp' ? -1 : 1));
  };

  // Estado «orden» del tablero: el segundo premio pasa a la portada.
  const sembrado = useRef(false);
  useEffect(() => {
    if (sembrado.current || variante !== 'orden' || !segundo) return;
    sembrado.current = true;
    alLugar(segundo.id, 0);
  });

  const validar = () => {
    const incompleto = premios.find((p) => faltaEnPremio(p));
    const e = {
      ...(n < topes.minimo ? { premios: `Agrega al menos ${topes.minimo} premios.${n ? ` Llevas ${n}.` : ''}` } : incompleto ? { premios: `${incompleto.nombre || 'Un premio'}: ${(faltaEnPremio(incompleto) ?? '').toLowerCase()}.` } : {}),
      ...(nombre.trim() ? {} : { nombre: 'Escribe el nombre de la rifa.' }),
      ...(a.locales.video?.subiendo ? { video: 'Espera a que termine de subir el video.' } : {}),
    };
    setErrores(e);
    if (e.premios) document.getElementById('combo-premios')?.focus();
    else if (e.nombre) document.getElementById('combo-nombre')?.focus();
    return !Object.keys(e).length;
  };
  const abrir = (p: PremioCombo) => router.push(`/crear/premio/${encodeURIComponent(p.id)}`);
  const v = a.locales.video;
  const errorDelVideo = errorVideo ?? errores.video;
  const suma = plan?.suma ?? 0;
  const bloqueSuma = (
    <section className="rw-co-suma" aria-label={n > 1 ? `Los ${n} premios suman` : 'El primer premio vale'}>
      <div>
        <p>{n > 1 ? `Los ${n} premios suman` : 'El primer premio vale'}</p>
        <strong>{sinCortar(formatearPesos(suma))}</strong>
      </div>
      <Icono nombre="ganador" tamano={celular ? 24 : 48} />
    </section>
  );
  const completo = celular ? n >= topes.minimo : n > 0;
  const previa: ReactNode = <VistaPrevia hasta="premio" borrador={{ ...a.borrador, premio: { ...a.borrador.premio, nombre: nombre.trim() || delPlan } }} />;

  return (
    <AsistentePasos
      paso={1}
      titulo="Arma tu combo"
      {...(n > 1 ? { apoyo: `Una sola persona gana los ${n}.` } : {})}
      alAtras={() => a.elegirTipo(false)}
      validar={validar}
      siguienteDeshabilitado={n < topes.minimo}
      {...(n < topes.minimo ? { ayuda: `Necesitas al menos ${topes.minimo} premios.` } : {})}
      alSeguir={() => {
        guardarNombre();
        void enCola().then(() => a.guardar(1)).then((g) => (g ? router.push(vuelve ? '/crear/resumen' : '/crear/gastos') : undefined));
      }}
      lateral={
        n && !celular ? (
          <>
            {bloqueSuma}
            {previa}
          </>
        ) : (
          previa
        )
      }
      celular={{ nombre: 'Combo' }}
      capas={
        <>
          {dialogo}
          {capa?.tipo === 'agregar' ? <DialogoAgregar alCerrar={cerrar} alElegir={(c) => router.push(`/crear/premio/nuevo?categoria=${encodeURIComponent(c)}`)} /> : null}
          {capa?.tipo === 'editar' ? (
            <Dialogo abierto alCerrar={cerrar} titulo={capa.premio.nombre || 'Premio sin nombre'} ancho={520}>
              <div className="rw-c-agregar">
                {(
                  [
                    ['editar', 'Editar', '', () => abrir(capa.premio)],
                    ...(premios[0]?.id === capa.premio.id
                      ? []
                      : [
                          [
                            'imagen',
                            'Ponerlo de portada',
                            'Es la foto grande de la rifa',
                            () => {
                              setCapa(null);
                              alLugar(capa.premio.id, 0);
                            },
                          ] as const,
                        ]),
                    ['eliminar', 'Quitar del combo', '', () => setCapa({ tipo: 'quitar', premio: capa.premio })],
                  ] as const
                ).map(([icono, titulo, detalle, fn]) => (
                  <button key={titulo} type="button" onClick={fn}>
                    <span className="cl-icono-caja">
                      <Icono nombre={icono} />
                    </span>
                    <span className="rw-c-fila__texto">
                      <b>{titulo}</b>
                      {detalle ? <small>{detalle}</small> : null}
                    </span>
                    <Icono nombre="adelante" tamano={20} />
                  </button>
                ))}
              </div>
            </Dialogo>
          ) : null}
          {capa?.tipo === 'quitar' ? (
            <Dialogo
              abierto
              alCerrar={cerrar}
              titulo={`¿Quitar ${conArticulo(capa.premio)}?`}
              ancho={520}
              className="rw-c-centro rw-c-conx"
              pie={
                <>
                  <Boton variante="secundario" onClick={cerrar}>
                    Dejarlo
                  </Boton>
                  <Boton
                    variante="destructivo"
                    cargando={a.guardando}
                    onClick={() =>
                      void cambiar((r, id) => r.quitarPremio(id, capa.premio.id)).then(() => {
                        setAviso(null);
                        setCapa(null);
                      })
                    }
                  >
                    {`Quitar ${conArticulo(capa.premio)}`}
                  </Boton>
                </>
              }
            >
              <p>{sinCortar(n > 1 ? `El combo queda en ${formatearPesos(suma - capa.premio.valor)}. Tus cuentas cambian y tendrás que revisar el precio.` : 'El combo queda sin premios.')}</p>
            </Dialogo>
          ) : null}
        </>
      }
    >
      <section id="combo-premios" tabIndex={-1} aria-label="Premios del combo" className="rw-co-premios" {...(errores.premios ? { 'aria-describedby': 'combo-error' } : {})}>
        {n ? (
          <ol className="rw-c-tarjeta rw-co-filas">
            {premios.map((p, i) => (
              <li
                key={p.id}
                draggable
                className={arrastra === p.id ? 'is-moviendo' : dedo?.id === p.id ? 'is-llevado' : undefined}
                style={dedo?.id === p.id ? { transform: `translateY(${dedo.dy}px)` } : undefined}
                onDragStart={() => setArrastra(p.id)}
                onDragEnd={() => setArrastra(null)}
                onDragOver={(e) => (arrastra ? e.preventDefault() : undefined)}
                onDrop={(e) => {
                  e.preventDefault();
                  if (arrastra) alLugar(arrastra, i);
                  setArrastra(null);
                }}
              >
                <button type="button" id={`mover-${p.id}`} className="rw-co-asa" aria-label={`Mover ${p.nombre || 'el premio'}: usa las flechas arriba y abajo`} onKeyDown={(e) => teclas(e, p, i)}
                  onPointerDown={(e) => {
                    if (e.pointerType === 'mouse') return;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setDedo({ id: p.id, desde: e.clientY, alto: e.currentTarget.parentElement?.offsetHeight ?? 96, dy: 0 });
                  }}
                  onPointerMove={(e) => setDedo((d) => (d?.id === p.id ? { ...d, dy: e.clientY - d.desde } : d))}
                  onPointerUp={() => soltar(i)}
                  onPointerCancel={() => setDedo(null)}
                >
                  <span aria-hidden="true" />
                </button>
                <DibujoPremio premio={p} className="rw-co-foto" />
                <div className="rw-co-fila__texto">
                  {i === 0 && (celular || n > 1) ? <Etiqueta tono="exito">Portada</Etiqueta> : null}
                  <h2>{p.nombre || (celular ? 'Premio sin nombre' : 'Sin nombre')}</h2>
                  <p>{faltaEnPremio(p) ? <span className="rw-co-falta">{faltaEnPremio(p)}</span> : sinCortar(detalleDe(p))}</p>
                  <b>{sinCortar(formatearPesos(p.valor))}</b>
                </div>
                <button type="button" className="cl-btn-icono rw-co-menu" aria-label={`Opciones de ${p.nombre || 'el premio'}`} aria-haspopup="dialog" onClick={() => setCapa({ tipo: 'editar', premio: p })}>
                  <Icono nombre="mas-opciones" />
                </button>
              </li>
            ))}
          </ol>
        ) : null}
        {n < topes.minimo ? (
          <>
            {Array.from({ length: topes.minimo - n }, (_, i) => (
              <BotonAgregar key={i} texto={`Agregar el ${ORDINALES[n + i] ?? 'siguiente'} premio`} alPresionar={() => setCapa({ tipo: 'agregar' })} />
            ))}
            <p className="rw-c-pequeno">
              Necesitas al menos {topes.minimo}. Puedes poner hasta {topes.maximo}.
            </p>
          </>
        ) : n < topes.maximo ? (
          <BotonAgregar texto="Agregar otro premio" alPresionar={() => setCapa({ tipo: 'agregar' })} />
        ) : (
          <p className="rw-c-nota rw-co-lleno">
            {celular ? null : <Icono nombre="info" tamano={20} />}
            Llegaste a los {formatearCantidad(topes.maximo)} premios, el máximo.
          </p>
        )}
        <ErrorTexto id="combo-error">{error ?? errores.premios}</ErrorTexto>
        {aviso ? (
          <div className="rw-co-aviso" role="status">
            <Icono nombre="check" tamano={20} />
            <span>{aviso.texto}</span>
            <button
              type="button"
              onClick={() => {
                const antes = aviso.antes;
                void cambiar((r, id) => r.ordenarPremios(id, antes)).then(() => setAviso(null));
              }}
            >
              Deshacer
            </button>
            {celular ? (
              <button type="button" className="cl-btn-icono" aria-label="Cerrar el aviso" onClick={() => setAviso(null)}>
                <Icono nombre="cerrar" tamano={20} />
              </button>
            ) : null}
          </div>
        ) : null}
      </section>
      {completo ? (
        <>
          {celular ? bloqueSuma : null}
          <CampoForm id="combo-nombre" etiqueta="Nombre de la rifa" error={errores.nombre} ayuda="Lo armamos solo. Puedes cambiarlo.">
            <span className="cl-entrada">
              <input id="combo-nombre" autoComplete="off" maxLength={MAX_NOMBRE} value={nombre} onChange={(e) => setNombre(e.target.value)} onBlur={guardarNombre} {...describe('combo-nombre', errores.nombre, true)} />
            </span>
          </CampoForm>
          {celular ? (
            <TarjetaVideo
              video={v}
              detalle={`Muestra los ${n} premios`}
              alElegir={() => video.current?.click()}
              alQuitar={() => {
                a.cambiarLocales((x) => ({ ...x, video: null }));
                a.cambiar((x) => ({ ...x, premio: { ...x.premio, tieneVideo: false, videoRef: undefined } }));
                limpiarVideo();
              }}
            />
          ) : (
          <div className="rw-c-tarjeta rw-r-lista">
            <button type="button" onClick={() => video.current?.click()} {...(errorDelVideo ? { 'aria-describedby': 'combo-error-video' } : {})}>
              <span className="cl-icono-caja">
                <Icono nombre={v && !v.subiendo ? 'check' : 'video'} />
              </span>
              <span className="rw-c-fila__texto">
                <b>{v ? 'Cambiar el video' : 'Agregar un video'}</b>
                <small>{v ? (v.subiendo ? 'Subiendo…' : [v.nombre, v.duracion].filter(Boolean).join(' · ')) : n > 1 ? `Muestra los ${n} premios` : 'Muestra tus premios'}</small>
              </span>
              <Icono nombre="adelante" tamano={20} />
            </button>
          </div>
          )}
          <Archivo referencia={video} etiqueta="Elegir el video del combo" accept="video/mp4,video/quicktime" alElegir={(f) => (f[0] ? elegirVideo(f[0]) : undefined)} />
          <ErrorTexto id="combo-error-video">{errorDelVideo}</ErrorTexto>
        </>
      ) : (
        <section>
          <h2 className="rw-co-titulo">Así funciona</h2>
          <FilasIcono
            filas={[
              { icono: 'ganador', titulo: 'Gana una sola persona', detalle: 'Se lleva todos los premios' },
              { icono: 'autorizacion', titulo: 'Revisamos cada premio', detalle: 'Con su factura o su certificado' },
              { icono: celular ? 'regalo' : 'entregas', titulo: 'Entregas cada uno por aparte', detalle: 'Cada premio tiene su acta' },
            ]}
          />
          {celular && !n ? <TarjetaFila icono="premio" titulo="Mejor un solo premio" derecha={<Icono nombre="adelante" tamano={20} />} onClick={() => a.elegirTipo(false)} className="rw-c-fila--suelta" /> : null}
        </section>
      )}
    </AsistentePasos>
  );
}
