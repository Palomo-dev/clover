'use client';

/** Un premio del combo: sus datos y sus fotos. `/crear/premio/nuevo?categoria=` agrega; `/crear/premio/<id>` edita. Estado: `error`. */
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { agruparMiles, type DatosPremio, type NuevoPremioCombo, type PremioCombo } from '@clover/datos-rifadores';
import { Boton, Casilla, Icono, Selector } from '@clover/ui-web';
import { useRepositorio } from '@/datos/proveedor';
import { Dialogo, EstadoCentrado, useCelular } from '@/locales/kit';
import { useVariante } from '@/locales/variante';
import { AsistentePasos } from './asistente-pasos';
import { CamaraDocumento, PERMISO_PREMIO } from './camara-documento';
import { formatearMB, leerPesos, mensajeSubida, revisarArchivo } from './comun';
import { enMayuscula, leerSitio, nombreCorto, textoSitio } from './combo';
import { DibujoPremio } from './combo-piezas';
import { useAsistente } from './contexto';
import { archivoListo, nuevaClave, type ArchivoLocal } from './ejemplo';
import { BotonElegir, CampoForm, describe, ErrorTexto, ListaOpciones, Nota, useFija } from './piezas';
import { Archivo, FilaAgregar, MAX_FOTOS, MAX_MB, MAX_NOMBRE, MIN_FOTOS, SeccionFotos, TIPOS_FOTO, TIPOS_FOTO_NI } from './r7-premio';

type Clase = PremioCombo['tipo'];
export const claseDe = (categoria: string): Clase => (/casa|apart|vivienda|inmueble|lote/i.test(categoria) ? 'vivienda' : /moto|carro|veh/i.test(categoria) ? 'vehiculo' : 'articulo');

interface Ficha {
  nombre: string;
  valor: number;
  color: string;
  estado: '' | 'nuevo' | 'usado';
  descripcion: string;
  incluye: NonNullable<DatosPremio['incluye']>;
  area: string;
  habitaciones: string;
  sitio: string;
  matricula: string;
  sinDeudas: boolean;
  sinAdministracion: boolean;
}

const fichaDe = (p: PremioCombo | null): Ficha => {
  const d = p?.datos;
  return {
    nombre: p?.nombre ?? '',
    valor: p?.valor ?? 0,
    color: d?.color ?? '',
    estado: d?.nuevo === false ? 'usado' : p ? 'nuevo' : '',
    descripcion: p?.descripcion ?? '',
    incluye: d?.incluye ?? [],
    area: d?.area_m2 ? String(d.area_m2) : '',
    habitaciones: d?.habitaciones === undefined ? '' : String(d.habitaciones),
    sitio: textoSitio(d),
    matricula: d?.matricula_inmobiliaria ?? '',
    sinDeudas: !!d?.sin_deudas,
    sinAdministracion: !!d?.sin_administracion,
  };
};

type CampoFicha = 'nombre' | 'color' | 'estado' | 'area' | 'habitaciones' | 'sitio' | 'matricula' | 'descripcion' | 'valor' | 'deudas' | 'fotos';
type Errores = Partial<Record<CampoFicha, string>>;

export function revisarPremio(f: Ficha, clase: Clase, fotos: number, subiendo: boolean): Errores {
  const e: Errores = {};
  if (!f.nombre.trim()) e.nombre = 'Escribe el nombre del premio.';
  if (clase === 'vivienda') {
    const { barrio, ciudad } = leerSitio(f.sitio);
    if (!Number(f.area.replace(',', '.'))) e.area = 'Escribe el área.';
    if (!/lote/i.test(f.nombre) && !/^\d+$/.test(f.habitaciones.trim())) e.habitaciones = 'Escribe cuántas tiene.';
    if (!barrio || !ciudad) e.sitio = 'Escribe el barrio y la ciudad, separados por una coma.';
    if (!f.matricula.trim()) e.matricula = 'Escribe la matrícula inmobiliaria.';
    if (!f.sinDeudas) e.deudas = 'Solo se rifan viviendas sin deudas ni embargos.';
  } else {
    if (clase === 'vehiculo' && !f.color.trim()) e.color = 'Escribe el color.';
    if (!f.estado) e.estado = 'Elige el estado.';
    else if (f.estado === 'usado') e.estado = 'Debe ser nuevo.';
    if (clase === 'articulo' && !f.descripcion.trim()) e.descripcion = 'Cuenta qué incluye el premio.';
  }
  if (!f.valor) e.valor = clase === 'vivienda' ? 'Escribe el valor del avalúo.' : 'Escribe el valor de la factura.';
  if (subiendo) e.fotos = 'Espera a que terminen de subir las fotos.';
  else if (fotos < MIN_FOTOS) e.fotos = `Agrega al menos ${MIN_FOTOS} fotos.${fotos ? ` Llevas ${fotos}.` : ''}`;
  return e;
}

export function datosDeFicha(f: Ficha, clase: Clase): DatosPremio {
  if (clase === 'vivienda') {
    const cuartos = f.habitaciones.trim();
    return { area_m2: Number(f.area.replace(',', '.')), ...(cuartos ? { habitaciones: Number(cuartos) } : {}), ...leerSitio(f.sitio), matricula_inmobiliaria: f.matricula.trim(), sin_deudas: f.sinDeudas, sin_administracion: f.sinAdministracion };
  }
  return { nuevo: f.estado === 'nuevo', ...(f.color.trim() ? { color: f.color.trim() } : {}), ...(clase === 'vehiculo' ? { incluye: f.incluye } : {}) };
}

const INCLUYE: [NonNullable<DatosPremio['incluye']>[number], string][] = [
  ['matricula', 'Matrícula a nombre de quien gane.'],
  ['soat', 'SOAT del primer año.'],
  ['impuesto_rodamiento', 'Impuesto de rodamiento del primer año.'],
];

/** «La moto», «El carro», «El apartamento», o la categoría cuando no hay una palabra mejor. */
function tituloDe(p: Pick<PremioCombo, 'nombre' | 'categoria' | 'tipo'>): string {
  const corto = nombreCorto(p);
  if (corto === 'vivienda') return 'La vivienda';
  if (corto === 'premio') return p.categoria || 'El premio';
  return `${['moto', 'casa', 'finca', 'cabaña', 'nevera', 'lavadora', 'estufa'].includes(corto) ? 'La' : 'El'} ${corto}`;
}

export function PremioDelCombo() {
  const a = useAsistente();
  const { premioId } = useParams<{ premioId: string }>();
  const categoria = useSearchParams().get('categoria') ?? '';
  const router = useRouter();
  const celular = useCelular();
  const nuevo = premioId === 'nuevo';
  const premio = a.borrador.combo?.premios.find((p) => p.id === decodeURIComponent(premioId)) ?? null;
  const falta = a.estado === 'listo' && (!a.borrador.combo || (nuevo ? !categoria : !premio));
  if (a.estado !== 'listo' || falta)
    return (
      <AsistentePasos celular={{ suelta: true }} {...(celular ? { alAtras: () => router.push('/crear/premio?sigue=1') } : {})} paso={1} titulo={falta ? 'No encontramos ese premio' : 'Premio'} lateral={null} accion={{ texto: 'Ver el combo', variante: 'principal', alPresionar: () => router.push('/crear/premio?sigue=1') }}>
        {celular && falta ? (
          <EstadoCentrado
            icono="premio"
            titulo="No encontramos ese premio"
            texto="Puede que ya no esté en el combo."
            acciones={
              <Boton bloque onClick={() => router.push('/crear/premio?sigue=1')}>
                Ver el combo
              </Boton>
            }
          />
        ) : (
          <EstadoCentrado titulo="Puede que ya no esté en el combo" texto="Vuelve a la lista para ver los premios que tienes." />
        )}
      </AsistentePasos>
    );
  return <Formulario key={premioId} premio={nuevo ? null : premio} categoria={premio?.categoria ?? categoria} />;
}

function Formulario({ premio, categoria }: { premio: PremioCombo | null; categoria: string }) {
  const a = useAsistente();
  const repo = useRepositorio();
  const router = useRouter();
  const variante = useVariante();
  const conError = variante === 'error';
  const celular = useCelular();
  const [eligeEstado, setEligeEstado] = useState(false);
  const cerrarEstado = useFija(() => setEligeEstado(false));
  const clase = premio?.tipo ?? claseDe(categoria);
  const [f, setF] = useState<Ficha>(() => (conError ? { ...fichaDe(premio), nombre: '', estado: 'usado', valor: 0 } : fichaDe(premio)));
  const [fotos, setFotos] = useState<ArchivoLocal[]>(() => (premio?.fotosRef ?? []).slice(0, conError ? 1 : MAX_FOTOS).map((r, i) => ({ nombre: `Foto ${i + 1}`, bytes: 0, referencia: r })));
  const refFotos = useRef(fotos);
  const [errores, setErrores] = useState<Errores>(() => (conError ? revisarPremio(f, clase, 1, false) : {}));
  const [errorFoto, setErrorFoto] = useState<string | null>(null);
  const [errorServidor, setErrorServidor] = useState<string | null>(null);
  const [agregando, setAgregando] = useState(variante === 'fotos');
  const [tomando, setTomando] = useState(false);
  const camara = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);
  const cerrar = useFija(() => setAgregando(false));
  const visto = { nombre: f.nombre, categoria, tipo: clase };
  const vivienda = clase === 'vivienda';
  const femenino = /moto/i.test(categoria);
  const bloqueado = premio ? !premio.puedeEditar : false;

  const poner = (cambios: Partial<Ficha>, campo?: CampoFicha) => {
    setF((x) => ({ ...x, ...cambios }));
    if (campo) setErrores((e) => (e[campo] ? { ...e, [campo]: undefined } : e));
  };
  const ponerFotos = (fn: (x: ArchivoLocal[]) => ArchivoLocal[]) => {
    refFotos.current = fn(refFotos.current);
    setFotos(refFotos.current);
    if (refFotos.current.filter(archivoListo).length >= MIN_FOTOS) setErrores((e) => (e.fotos ? { ...e, fotos: undefined } : e));
  };
  const agregarFotos = (lista: FileList | File[]) => {
    let error: string | null = null;
    for (const x of Array.from(lista).slice(0, MAX_FOTOS - refFotos.current.length)) {
      if (revisarArchivo('foto_premio', x)) {
        error ??= x.size > MAX_MB * 1024 * 1024 ? `${x.name}: pesa ${formatearMB(x.size)}. Súbela de hasta ${MAX_MB} MB.` : `${x.name}: no es ${TIPOS_FOTO_NI}. Elige otra.`;
        continue;
      }
      const clave = nuevaClave();
      ponerFotos((y) => [...y, { nombre: x.name, bytes: x.size, clave, url: URL.createObjectURL(x), subiendo: true }]);
      repo.subirArchivo('foto_premio', x, x.name).then(
        (s) => ponerFotos((y) => y.map((z) => (z.clave === clave ? { ...z, subiendo: false, referencia: s.referencia } : z))),
        (err: unknown) => {
          ponerFotos((y) => y.filter((z) => z.clave !== clave));
          setErrorFoto(mensajeSubida(err));
        },
      );
    }
    setErrorFoto(error);
  };
  const elegirCon = (r: RefObject<HTMLInputElement | null>) => {
    setAgregando(false);
    r.current?.click();
  };

  const guardar = async () => {
    const listas = fotos.filter(archivoListo);
    const e = revisarPremio(f, clase, listas.length, fotos.some((x) => x.subiendo));
    setErrores(e);
    const primero = (['nombre', 'area', 'habitaciones', 'sitio', 'matricula', 'color', 'estado', 'descripcion', 'valor', 'deudas', 'fotos'] as const).find((k) => e[k]);
    if (celular && e.fotos) return document.getElementById('premio-fotos')?.focus();
    if (primero) return document.getElementById(`premio-${primero}`)?.focus();
    const datos: NuevoPremioCombo = {
      nombre: f.nombre.trim(),
      valor: f.valor,
      fotosRef: listas.flatMap((x) => (x.referencia ? [x.referencia] : [])),
      datos: datosDeFicha(f, clase),
      ...(f.descripcion.trim() ? { descripcion: f.descripcion.trim() } : {}),
      ...(premio ? {} : { categoria }),
    };
    setErrorServidor(null);
    const error = await a.enCombo((r, id) => (premio ? r.guardarPremio(id, premio.id, datos) : r.agregarPremio(id, datos)));
    if (error) return setErrorServidor(error);
    router.push('/crear/premio?sigue=1');
  };
  const volver = () => router.push('/crear/premio?sigue=1');

  // Con la variante de error, el foco no se mueve: se ve todo el formulario.
  useEffect(() => {
    if (!conError && !celular) document.getElementById('premio-nombre')?.focus({ preventScroll: true });
  }, [conError, celular]);

  const texto = (campo: 'nombre' | 'color' | 'area' | 'habitaciones' | 'sitio' | 'matricula', etiqueta: string, extra: { ayuda?: string; marcador?: string; numerico?: boolean; maximo?: number; sufijo?: string } = {}) => (
    <CampoForm id={`premio-${campo}`} etiqueta={etiqueta} error={errores[campo]} {...(extra.ayuda ? { ayuda: extra.ayuda } : {})}>
      <span className="cl-entrada">
        <input
          id={`premio-${campo}`}
          autoComplete="off"
          maxLength={extra.maximo ?? 80}
          disabled={bloqueado}
          {...(extra.marcador ? { placeholder: extra.marcador } : {})}
          {...(extra.numerico ? { inputMode: 'decimal' as const } : {})}
          value={f[campo]}
          onChange={(e) => poner({ [campo]: extra.numerico ? e.target.value.replace(/[^\d,.]/g, '') : e.target.value }, campo)}
          {...describe(`premio-${campo}`, errores[campo], !!extra.ayuda)}
        />
        {extra.sufijo ? <span className="cl-entrada__apoyo">{extra.sufijo}</span> : null}
      </span>
    </CampoForm>
  );

  const estados = [
    { valor: 'nuevo', etiqueta: femenino ? 'Nueva' : 'Nuevo' },
    { valor: 'usado', etiqueta: femenino ? 'Usada' : 'Usado' },
  ];
  const ponerEstado = (v: string) => {
    poner({ estado: v as Ficha['estado'] });
    setErrores((e) => ({ ...e, estado: v === 'usado' ? 'Debe ser nuevo.' : undefined }));
  };
  const archivos = (
    <>
      {celular && tomando ? <CamaraDocumento titulo="Foto del premio" permiso={PERMISO_PREMIO} alCerrar={() => setTomando(false)} alArchivo={() => (setTomando(false), galeria.current?.click())} alUsar={(x) => (setTomando(false), agregarFotos([x]))} /> : null}
      <Archivo referencia={camara} etiqueta="Tomar una foto del premio" accept="image/*" camara alElegir={agregarFotos} />
      <Archivo referencia={galeria} etiqueta="Elegir fotos del premio" accept="image/jpeg,image/png,image/webp" varios alElegir={agregarFotos} />
    </>
  );
  const portada = fotos[0];
  const lateral = (
    <section id="premio-fotos" tabIndex={-1} className={`rw-co-fotos${errores.fotos ? ' is-error' : ''}`} aria-label="Sus fotos">
      <h2>Sus fotos</h2>
      <div className="rw-co-fotos__portada">
        <DibujoPremio premio={{ ...visto, fotosRef: portada?.referencia ? [portada.referencia] : undefined }} foto={portada?.url} />
        <span className="rw-co-fotos__cuenta">{fotos.length === 1 ? '1 foto' : `${fotos.length} fotos`}</span>
        {portada && !bloqueado ? (
          <button type="button" className="rw-c-foto__quitar" aria-label="Quitar la foto 1" onClick={() => ponerFotos((y) => y.slice(1))}>
            <span>
              <Icono nombre="cerrar" tamano={16} />
            </span>
          </button>
        ) : null}
      </div>
      <div className="rw-co-fotos__rejilla">
        {fotos.slice(1).map((x, i) => (
          <div key={x.clave ?? x.referencia ?? i} className="rw-c-foto">
            <button type="button" className="rw-co-fotos__poner" disabled={bloqueado} aria-label={`Poner la foto ${i + 2} de portada`} onClick={() => ponerFotos((y) => [x, ...y.filter((z) => z !== x)])}>
              <DibujoPremio premio={{ ...visto, fotosRef: x.referencia ? [x.referencia] : undefined }} foto={x.url} />
            </button>
            {x.subiendo ? <span className="rw-c-foto__velo">Subiendo…</span> : null}
            {bloqueado ? null : (
              <button type="button" className="rw-c-foto__quitar" aria-label={`Quitar la foto ${i + 2}`} onClick={() => ponerFotos((y) => y.filter((z) => z !== x))}>
                <span>
                  <Icono nombre="cerrar" tamano={16} />
                </span>
              </button>
            )}
          </div>
        ))}
        {fotos.length < MAX_FOTOS && !bloqueado ? (
          <button type="button" className="rw-c-foto rw-c-foto--mas" aria-label="Agregar foto" onClick={() => setAgregando(true)}>
            <Icono nombre="mas" />
          </button>
        ) : null}
      </div>
      {errores.fotos || errorFoto ? (
        <ErrorTexto id="premio-fotos-error">{errorFoto ?? errores.fotos}</ErrorTexto>
      ) : (
        <p className="rw-c-pequeno">
          De {MIN_FOTOS} a {MAX_FOTOS}. Toca una para ponerla de portada.
        </p>
      )}
      {archivos}
    </section>
  );

  return (
    <AsistentePasos
      paso={1}
      titulo={tituloDe({ nombre: premio?.nombre ?? '', categoria, tipo: clase })}
      alAtras={volver}
      accion={{ texto: 'Guardar el premio', alPresionar: () => void guardar(), cargando: a.guardando, deshabilitada: bloqueado }}
      lateral={celular ? null : lateral}
      etiquetaLateral="Sus fotos"
      celular={{ suelta: true, sobrePie: <ErrorTexto>{errorServidor}</ErrorTexto> }}
      capas={
        eligeEstado ? (
          <Dialogo abierto alCerrar={cerrarEstado} titulo="Estado">
            <ListaOpciones
              etiqueta="Estado"
              opciones={estados.map((o) => ({ clave: o.valor, titulo: o.etiqueta }))}
              elegida={f.estado || null}
              alElegir={(v) => {
                ponerEstado(v);
                setEligeEstado(false);
              }}
            />
          </Dialogo>
        ) : agregando ? (
          <Dialogo abierto alCerrar={cerrar} titulo="Agregar fotos">
            <div className="rw-c-agregar">
              <FilaAgregar icono="camara" titulo="Tomar una foto" alElegir={() => (celular ? (setAgregando(false), setTomando(true)) : elegirCon(camara))} />
              <FilaAgregar icono="imagen" titulo="Elegir de mis fotos" detalle={`${TIPOS_FOTO} ${celular ? '' : 'de '}hasta ${MAX_MB} MB`} alElegir={() => elegirCon(galeria)} />
            </div>
          </Dialogo>
        ) : null
      }
    >
      {bloqueado ? <Nota>Este premio ya quedó aprobado: no se cambia.</Nota> : null}
      {celular ? (
        <>
          {archivos}
          <SeccionFotos
            id="premio"
            fotos={fotos}
            categoria={categoria}
            error={errorFoto ?? errores.fotos}
            cuenta
            bloqueadas={bloqueado}
            dibujar={(x) => <DibujoPremio premio={{ ...visto, fotosRef: x.referencia ? [x.referencia] : undefined }} foto={x.url} />}
            alPedir={() => setAgregando(true)}
            alAgregar={agregarFotos}
            alQuitar={(i) => ponerFotos((y) => y.filter((_, j) => j !== i))}
            alMover={(de, al) =>
              ponerFotos((y) => {
                const z = [...y];
                const [m] = z.splice(de, 1);
                if (m) z.splice(al, 0, m);
                return z;
              })
            }
          />
        </>
      ) : null}
      {texto('nombre', 'Nombre', { marcador: vivienda ? 'Apartamento en Bello' : 'Marca, modelo y año', maximo: MAX_NOMBRE })}
      {vivienda ? (
        <>
          <div className="rw-co-dos">
            {texto('area', 'Área', { numerico: true, sufijo: 'm²', maximo: 7 })}
            {texto('habitaciones', 'Habitaciones', { numerico: true, maximo: 2 })}
          </div>
          {texto('sitio', 'Dónde queda', { marcador: 'Barrio, ciudad', ayuda: 'Los compradores ven el barrio, no la dirección.' })}
          {texto('matricula', 'Matrícula inmobiliaria', { ayuda: 'Sale en el certificado de tradición' })}
        </>
      ) : (
        <>
          <div className="rw-co-dos">
            {texto('color', clase === 'vehiculo' ? 'Color' : celular ? 'Color, si aplica' : 'Color (opcional)', { maximo: 30 })}
            <CampoForm id="premio-estado" etiqueta="Estado" error={errores.estado}>
              {celular ? (
                <BotonElegir id="premio-estado" valor={estados.find((o) => o.valor === f.estado)?.etiqueta} marcador="Elige" error={errores.estado} deshabilitado={bloqueado} alAbrir={() => setEligeEstado(true)} />
              ) : (
              <Selector
                id="premio-estado"
                aria-labelledby="premio-estado-et"
                marcador="Elige"
                valor={f.estado}
                deshabilitado={bloqueado}
                opciones={estados}
                alCambiar={ponerEstado}
                {...describe('premio-estado', errores.estado)}
              />
              )}
            </CampoForm>
          </div>
          {clase === 'articulo' ? (
            <CampoForm id="premio-descripcion" etiqueta="Qué incluye" error={errores.descripcion} ayuda={/viaje/i.test(categoria) ? 'Las fechas, los tiquetes, el hotel y lo que no incluye.' : celular ? 'Lo que recibe quien gane.' : 'Lo que recibe quien gane, con sus accesorios.'}>
              <span className="cl-entrada cl-entrada--area">
                <textarea id="premio-descripcion" rows={3} maxLength={600} disabled={bloqueado} value={f.descripcion} onChange={(e) => poner({ descripcion: e.target.value }, 'descripcion')} {...describe('premio-descripcion', errores.descripcion, true)} />
              </span>
            </CampoForm>
          ) : null}
        </>
      )}
      <CampoForm id="premio-valor" etiqueta="Valor" error={errores.valor} ayuda={vivienda ? 'El del avalúo comercial' : 'El de la factura, con IVA'}>
        <span className="cl-entrada">
          <span className="cl-entrada__apoyo">$</span>
          <input id="premio-valor" inputMode="numeric" autoComplete="off" disabled={bloqueado} value={f.valor ? agruparMiles(f.valor) : conError ? '0' : ''} onChange={(e) => poner({ valor: leerPesos(e.target.value) ?? 0 }, 'valor')} {...describe('premio-valor', errores.valor, true)} />
        </span>
      </CampoForm>
      {clase === 'vehiculo' ? (
        <fieldset className="rw-co-incluye">
          <legend className="rw-co-titulo">Qué incluye</legend>
          {INCLUYE.filter(([k]) => celular || k !== 'impuesto_rodamiento' || !femenino).map(([k, t]) => (
            <Casilla key={k} marcada={f.incluye.includes(k)} deshabilitado={bloqueado} alCambiar={(v) => poner({ incluye: v ? [...f.incluye, k] : f.incluye.filter((x) => x !== k) })}>
              {t}
            </Casilla>
          ))}
        </fieldset>
      ) : null}
      {vivienda ? (
        <>
          <Nota icono={celular ? 'reloj' : 'info'}>Tienes 90 días para entregarlo, porque hay que hacer escritura y registro.</Nota>
          <Casilla id="premio-deudas" marcada={f.sinDeudas} deshabilitado={bloqueado} alCambiar={(v) => poner({ sinDeudas: v }, 'deudas')} {...(errores.deudas ? { error: errores.deudas } : {})}>
            No tiene hipoteca, embargos ni deudas de administración.
          </Casilla>
          <Casilla marcada={f.sinAdministracion} deshabilitado={bloqueado} alCambiar={(v) => poner({ sinAdministracion: v })}>
            {celular ? 'No paga administración.' : 'No paga administración. Así solo te pedimos el paz y salvo del predial.'}
          </Casilla>
        </>
      ) : null}
      {errorServidor && !celular ? (
        <p className="rw-c-tarjeta rw-c-fallo" role="alert">
          <Icono nombre="alerta" tamano={24} />
          <span>{enMayuscula(errorServidor)}</span>
        </p>
      ) : null}
      {bloqueado && !celular ? (
        <Boton variante="secundario" onClick={volver}>
          Ver el combo
        </Boton>
      ) : null}
    </AsistentePasos>
  );
}
