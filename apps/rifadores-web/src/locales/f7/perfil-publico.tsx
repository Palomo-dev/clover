'use client';

/**
 * R19 · Tu perfil público: lo que se edita y, al lado, cómo lo ven los compradores. La insignia y las cifras las pone Clover.
 * Tableros: PerfilPublico, PerfilEditando, PerfilFoto, PerfilSubiendo, PerfilGuardado, PerfilSalir, PerfilLargo, PerfilTelefono,
 * PerfilEnlace, PerfilPromesa, PerfilAutorizada, PerfilVacio, PerfilRevision, PerfilInsignia, PerfilSinInsignia y PerfilVista.
 *
 * `?estado=`: editando, errores (o largo), telefono, enlace, promesa, autorizada, vacio, revision, sin-insignia, subiendo,
 * guardado, asi, cargando, error.
 *
 * El nombre sale de la verificación de identidad: la API no deja cambiarlo, así que con ella va de solo lectura. Con los datos de
 * ejemplo se puede cambiar y queda en revisión, como en el tablero.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  formatearCantidad,
  formatearFecha,
  formatearPesos,
  numeroBoleto,
  tamanoDe,
  validarArchivo,
  type ReglasRifa,
  type Rifa,
  type Rifador,
  type RifaPasada,
  type Video,
} from '@clover/datos-rifadores';
import { AreaTexto, Avatar, Boton, BotonIcono, Campo, Entrada, Icono, InsigniaVerificado, LineaResponsable, Segmentado, Selector, SelloGarantias } from '@clover/ui-web';
import { cambioMiFoto, useMiFoto } from '@/datos/foto-propia';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { useIdiomaApp } from '@/idiomas';
import { Camara } from '@/locales/f6/acta-piezas';
import { Acciones, Fila, Filas } from '@/locales/f6/piezas-sorteo';
import { AvisoFlotante, BarraAccion, Dialogo, Encabezado, Migas, MiniaturaPremio, useCelular, type TonoMiniatura } from '@/locales/kit';
import { Marco } from '@/locales/marcos';
import { useVariante } from '@/locales/variante';
import { Barrita } from './barrita';
import { useSalirSinGuardar } from './comun';
import { MAX_DESCRIPCION, MAX_NOMBRE } from './logica';
import { CargandoPerfil, ErrorPerfil, Identidad } from './perfil';
import { CIUDADES, errorDescripcion, mesAnio } from './reglas-perfil';
import { puntoActual } from './ubicacion';

interface DatosPerfil {
  rifador: Rifador;
  reglas: ReglasRifa;
  rifas: Rifa[];
  pasadas: RifaPasada[];
  videos: Video[];
}

/** Lo que se agrega a la descripción para ver cada caso. */
const SUFIJOS: Record<string, string> = {
  editando: ' Abrimos de lunes a sábado.',
  salir: ' Abrimos de lunes a sábado.',
  guardado: ' Abrimos de lunes a sábado.',
  telefono: ' Escríbenos al 315 000 0000.',
  enlace: ' Míranos en motosdelvalle.co/rifas',
  promesa: ' ¡Con nosotros seguro ganas!',
  autorizada: ' Rifas autorizadas y oficiales.',
  largo:
    ' Somos una empresa familiar. Cada rifa la publicamos con fotos reales, la factura a la vista y la fecha del sorteo desde el primer día. El premio se entrega en la sede o te lo llevamos a tu ciudad. Te esperamos de lunes a sábado en Cali.',
};

const OTRA = 'otra';

export function PantallaPerfilPublico({ enVista = false }: { enVista?: boolean }) {
  const variante = useVariante();
  const carga = useDatos<DatosPerfil>(async (r) => {
    const [rifador, reglas, rifas, pasadas, videos] = await Promise.all([
      r.obtenerRifador(),
      r.obtenerReglas(),
      r.listarRifas().catch(() => []),
      r.listarHistorial().catch(() => []),
      r.listarVideos().catch(() => []),
    ]);
    return { rifador, reglas, rifas, pasadas, videos };
  }, []);
  if (variante === 'error' || carga.estado === 'error') return <ErrorPerfil atras="/perfil" alReintentar={carga.recargar} />;
  if (variante === 'cargando' || carga.estado === 'cargando') return <CargandoPerfil atras="/perfil" />;
  return <Editor key={variante} d={carga.datos} variante={variante === 'errores' ? 'largo' : variante} enVista={enVista} />;
}

function Editor({ d, variante, enVista }: { d: DatosPerfil; variante: string; enVista: boolean }) {
  const esCelular = useCelular();
  const router = useRouter();
  const repo = useRepositorio();
  const escena = repo.origen === 'ejemplo';
  const { rifador } = d;
  const [base, setBase] = useState(() => ({
    nombre: rifador.nombre,
    descripcion: rifador.descripcion + (variante === 'guardado' ? SUFIJOS.guardado : ''),
    ciudad: rifador.ciudad,
  }));
  const [nombre, setNombre] = useState(variante === 'vacio' ? '' : variante === 'revision' ? 'Motos del Valle Cali' : base.nombre);
  const [descripcion, setDescripcion] = useState(variante === 'guardado' ? base.descripcion : base.descripcion + (SUFIJOS[variante] ?? ''));
  const [ciudad, setCiudad] = useState(variante === 'vacio' ? '' : base.ciudad);
  const [otraCiudad, setOtraCiudad] = useState(false);
  /** La que propuso Clover y de dónde salió. La persona la deja o la cambia. */
  const [propuesta, setPropuesta] = useState<{ ciudad: string; de: 'ubicacion' | 'cedula' } | null>(null);
  const [buscandoCiudad, setBuscandoCiudad] = useState(false);
  const [falloCiudad, setFalloCiudad] = useState('');
  /** Ya eligió una ciudad: la propuesta que llegue tarde no la pisa. */
  const tocadaCiudad = useRef(false);
  const [enRevision, setEnRevision] = useState(variante === 'revision');
  const [errorApi, setErrorApi] = useState<{ campo: 'descripcion' | 'ciudad'; texto: string } | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [aviso, setAviso] = useState(variante === 'guardado' ? 'Tu perfil quedó actualizado.' : '');
  const [capa, setCapa] = useState<'foto' | 'camara' | 'insignia' | null>(variante === 'foto' || variante === 'insignia' ? variante : null);
  /** En el celular la ciudad que falta se señala después de tocarla; abajo siempre se dice. */
  const [tocoCiudad, setTocoCiudad] = useState(false);
  /** La recién elegida; mientras tanto, la guardada. */
  const [nueva, setNueva] = useState<string | undefined>();
  const guardada = useMiFoto(rifador);
  const foto = nueva ?? guardada;
  const [subida, setSubida] = useState<number | null>(variante === 'subiendo' ? 62 : null);
  const [errorFoto, setErrorFoto] = useState('');
  const [vista, setVista] = useState(enVista);
  const [segmento, setSegmento] = useState<'editar' | 'asi'>(variante === 'asi' ? 'asi' : 'editar');
  const archivo = useRef<HTMLInputElement>(null);
  const camara = useRef<HTMLInputElement>(null);
  const turno = useRef(0);
  const cerrarCapa = useCallback(() => setCapa(null), []);
  const conInsignia = variante === 'sin-insignia' ? false : rifador.verificado;

  // Sin ciudad guardada se propone una: la de donde está, si ya dio permiso, o la de su cédula. No se guarda sola.
  const sinCiudad = !escena && !variante && !base.ciudad;
  useEffect(() => {
    if (!sinCiudad) return;
    let vivo = true;
    void (async () => {
      const punto = await puntoActual(false);
      const deAqui = punto ? await repo.sugerirCiudad(punto).catch(() => null) : null;
      const suya = deAqui ?? (await repo.sugerirCiudad().catch(() => null));
      if (!vivo || !suya || tocadaCiudad.current) return;
      setPropuesta({ ciudad: suya, de: deAqui ? 'ubicacion' : 'cedula' });
      setCiudad(suya);
    })();
    return () => {
      vivo = false;
    };
  }, [sinCiudad, repo]);

  const usarUbicacion = async () => {
    setBuscandoCiudad(true);
    setFalloCiudad('');
    const punto = await puntoActual(true);
    const suya = punto ? await repo.sugerirCiudad(punto).catch(() => null) : null;
    setBuscandoCiudad(false);
    if (!suya) return setFalloCiudad('No pudimos saber en qué ciudad estás. Elígela en la lista.');
    tocadaCiudad.current = true;
    setPropuesta({ ciudad: suya, de: 'ubicacion' });
    setOtraCiudad(false);
    setCiudad(suya);
    setErrorApi(null);
  };

  const errorNombre = nombre.trim() ? '' : 'Escribe tu nombre público.';
  const errorCiudad = ciudad.trim() ? (errorApi?.campo === 'ciudad' ? errorApi.texto : '') : otraCiudad ? 'Escribe tu ciudad.' : 'Elige tu ciudad.';
  const errorTexto = errorDescripcion(descripcion) || (errorApi?.campo === 'descripcion' ? errorApi.texto : '');
  const errores = [errorNombre, errorTexto, errorCiudad].filter(Boolean);
  const cambioNombre = nombre !== base.nombre && !enRevision;
  const cambios = [cambioNombre ? 'del nombre' : '', descripcion !== base.descripcion ? 'de la descripción' : '', ciudad !== base.ciudad ? 'de la ciudad' : ''].filter(Boolean);
  const conCambios = cambios.length > 0;
  /** La ciudad que puso Clover y nadie tocó no es un cambio que se pierda. */
  const soloPropuesta = !cambioNombre && descripcion === base.descripcion && !base.ciudad && ciudad === propuesta?.ciudad;
  const salir = useSalirSinGuardar(conCambios && !soloPropuesta);
  const celu = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)').matches);

  const guardar = async () => {
    if (!conCambios || errores.length || guardando) return;
    setGuardando(true);
    setErrorApi(null);
    try {
      await repo.actualizarPerfil({ descripcion, ciudad });
      setBase({ nombre, descripcion, ciudad });
      if (cambioNombre) setEnRevision(true);
      setAviso('Tu perfil quedó actualizado.');
    } catch (e) {
      const texto = e instanceof Error && e.message ? e.message : 'No pudimos guardar tu perfil. Inténtalo de nuevo.';
      setErrorApi({ campo: /ciudad/i.test(texto) ? 'ciudad' : 'descripcion', texto });
    } finally {
      setGuardando(false);
    }
  };

  const subirFoto = async (f: File | undefined) => {
    if (!f) return;
    setCapa(null);
    const problema = validarArchivo('foto_perfil', { nombre: f.name, tipo: f.type, tamano: f.size });
    if (problema) return setErrorFoto(problema.mensaje);
    setErrorFoto('');
    const mio = ++turno.current;
    setSubida(4);
    try {
      const { referencia } = await repo.subirArchivo('foto_perfil', f, f.name);
      if (mio !== turno.current) return;
      setSubida(80);
      await repo.actualizarPerfil({ fotoRef: referencia });
      if (mio !== turno.current) return;
      setNueva(URL.createObjectURL(f));
      cambioMiFoto(rifador.id, referencia);
      setAviso('Cambiamos tu foto.');
    } catch (e) {
      if (mio === turno.current) setErrorFoto(e instanceof Error && e.message ? e.message : 'No pudimos subir la foto. Inténtalo de nuevo.');
    } finally {
      if (mio === turno.current) setSubida(null);
    }
  };
  const quitarFoto = async () => {
    try {
      await repo.actualizarPerfil({ fotoRef: '' });
      setNueva(undefined);
      cambioMiFoto(rifador.id, '');
      setAviso('Quitamos tu foto. Se ven tus iniciales.');
    } catch (e) {
      setErrorFoto(e instanceof Error && e.message ? e.message : 'No pudimos quitar la foto. Inténtalo de nuevo.');
    }
  };
  // `subirArchivo` no dice cuánto lleva: la barra avanza sola hasta el 90 % y se completa cuando la API responde.
  useEffect(() => {
    if (subida === null || subida >= 90 || variante === 'subiendo') return;
    const t = setTimeout(() => setSubida((s) => (s === null ? null : Math.min(90, s + 9))), 220);
    return () => clearTimeout(t);
  }, [subida, variante]);

  const visible = { ...rifador, verificado: conInsignia };
  const nombreVisible = enRevision ? rifador.nombre : nombre.trim() || base.nombre;
  const completo = <PerfilCompleto d={d} rifador={visible} nombre={nombreVisible} descripcion={descripcion} ciudad={ciudad || base.ciudad} foto={foto} />;
  const avisoFlotante = aviso ? <AvisoFlotante texto={aviso} icono="check-circulo" alCerrar={() => setAviso('')} /> : null;

  if (vista) {
    const volver = () => {
      setVista(false);
      window.scrollTo?.(0, 0);
    };
    if (esCelular)
      return (
        <Marco activo="perfil" claseContenido="rw-cta rw-cta--completa" sinBarra="celular">
          <div className="rw-banda-vista">
            <h1>Así te ven los compradores</h1>
            <BotonIcono className="cl-vidrio cl-vidrio--oscuro" icono="cerrar" etiqueta="Cerrar la vista previa" onClick={enVista ? () => router.push('/perfil') : volver} />
          </div>
          {completo}
        </Marco>
      );
    return (
      <Marco activo="perfil" celular={{ titulo: 'Así te ven', atras: enVista ? '/perfil' : volver }}>
        <h1 className="cl-solo-lector">Así te ven los compradores</h1>
        <div className="rw-franja-vista">
          <Icono nombre="ojo" tamano={20} />
          <p>Así te ven los compradores</p>
          <Boton variante="secundario" compacto onClick={volver}>
            Volver a editar
          </Boton>
        </div>
        {completo}
      </Marco>
    );
  }

  const opciones = [...CIUDADES, ...(ciudad && !otraCiudad && !(CIUDADES as readonly string[]).includes(ciudad) ? [ciudad] : [])].map((c) => ({ valor: c, etiqueta: c }));

  return (
    <Marco
      activo="perfil"
      claseContenido="rw-cta rw-cta--publico"
      sinBarra="celular"
      celular={{
        atras: () => salir.pedir('/perfil'),
        acciones:
          segmento === 'asi' ? (
            <BotonIcono
              icono="ojo"
              etiqueta="Ver en pantalla completa"
              variante="relleno"
              onClick={() => {
                setVista(true);
                window.scrollTo?.(0, 0);
              }}
            />
          ) : undefined,
      }}
      capas={
        <>
          <Dialogo abierto={capa === 'foto'} alCerrar={cerrarCapa} titulo="Tu foto" ancho={440}>
            <Filas className={esCelular ? 'rw-filas--sueltas' : 'rw-filas--gris'}>
              <Fila icono="camara" titulo="Tomar una foto" alPresionar={() => (celu ? camara.current?.click() : setCapa('camara'))} />
              <Fila icono="imagen" titulo={esCelular ? 'Elegir de la galería' : celu ? 'Elegir de tus fotos' : 'Buscar en este computador'} alPresionar={() => archivo.current?.click()} />
              {foto || escena ? (
                <Fila
                  icono="eliminar"
                  titulo="Quitar la foto"
                  alPresionar={() => {
                    setCapa(null);
                    void quitarFoto();
                  }}
                />
              ) : null}
            </Filas>
            <p className="rw-nota rw-aire-12">Usa tu logo o una foto tuya. Sin dinero, sin menores y sin datos de contacto.</p>
          </Dialogo>
          <Dialogo abierto={capa === 'camara'} alCerrar={cerrarCapa} titulo="Tomar una foto" ancho={680}>
            {capa === 'camara' ? <Camara nombre="foto-perfil.jpg" subiendo={false} alTomar={(f) => void subirFoto(f)} alVolver={() => setCapa('foto')} /> : null}
          </Dialogo>
          <Dialogo
            abierto={capa === 'insignia'}
            alCerrar={cerrarCapa}
            titulo="Cómo se gana la insignia"
            ancho={520}
            pie={<Boton onClick={cerrarCapa}>Entendido</Boton>}
          >
            <p className="rw-insignia">
              <InsigniaVerificado tamano={40} decorativo />
            </p>
            <p>Aparece cuando Clover aprueba tu identidad, tu cuenta bancaria y, si eres empresa, tu certificado de existencia. Si algo vence, se apaga hasta que lo actualices.</p>
            <p className="rw-nota rw-aire-8">La insignia habla de ti. Las garantías de cada rifa se ven en su ficha.</p>
          </Dialogo>
          <Dialogo
            abierto={salir.destino !== null}
            alCerrar={salir.quedarse}
            titulo="¿Salir sin guardar?"
            className="rw-cta-centro"
            ancho={440}
            pie={
              <>
                <Boton variante="secundario" onClick={salir.salir}>
                  Salir sin guardar
                </Boton>
                <Boton onClick={salir.quedarse}>Seguir editando</Boton>
              </>
            }
          >
            <p>Vas a perder los cambios {cambios.length === 1 ? cambios[0] : 'de tu perfil'}.</p>
          </Dialogo>
          {avisoFlotante}
        </>
      }
    >
      <div className={`rw-dos rw-dos--440 rw-dos--ancho rw-editor is-${segmento}`}>
        <div className="rw-dos__principal">
          <div className="rw-solo-escritorio">
        <Migas pasos={[{ texto: 'Perfil', href: '/perfil' }, { texto: 'Perfil público' }]} />
      </div>
          <Encabezado titulo="Tu perfil público" {...(esCelular && segmento === 'asi' ? {} : { apoyo: 'Es lo que ven los compradores antes de confiar en ti.' })} />
          <Segmentado
            className="rw-solo-celular"
            etiqueta="Editar o ver tu perfil"
            opciones={[
              { clave: 'editar', etiqueta: 'Editar' },
              { clave: 'asi', etiqueta: 'Así te ven' },
            ]}
            activa={segmento}
            alCambiar={setSegmento}
          />
          <form
            className="rw-form rw-editor__form"
            aria-label="Tu perfil público"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void guardar();
            }}
          >
            <div
              className="rw-foto-perfil"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void subirFoto(e.dataTransfer.files[0]);
              }}
            >
              <input ref={archivo} type="file" hidden accept="image/jpeg,image/png,image/webp" aria-label="Foto del perfil" onChange={(e) => void subirFoto(e.target.files?.[0])} />
              <input ref={camara} type="file" hidden accept="image/*" capture="user" aria-label="Cámara para la foto del perfil" onChange={(e) => void subirFoto(e.target.files?.[0])} />
              <Avatar nombre={nombreVisible} tamano={72} rifador decorativo className={subida !== null ? 'is-subiendo' : ''} {...(foto ? { imagen: foto } : {})} />
              {subida !== null ? (
                <div className="rw-foto-perfil__avance">
                  <p role="status">Subiendo foto… {subida} %</p>
                  <Barrita valor={subida} etiqueta="Avance de la foto" />
                  <button
                    type="button"
                    className="cl-enlace"
                    onClick={() => {
                      turno.current += 1;
                      setSubida(null);
                    }}
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <div>
                  <Boton variante="secundario" compacto onClick={() => setCapa('foto')}>
                    Cambiar foto
                  </Boton>
                  {errorFoto ? (
                    <p className="rw-error" role="alert">
                      <Icono nombre="alerta" tamano={16} />
                      {errorFoto}
                    </p>
                  ) : (
                    <p className="rw-nota">Tu logo o una foto tuya.</p>
                  )}
                </div>
              )}
            </div>
            <div>
              <Campo
                etiqueta="Nombre público"
                ayuda={errorNombre ? undefined : !escena ? 'Tu nombre sale de tu verificación de identidad.' : cambioNombre ? 'Lo revisamos antes de mostrarlo a los compradores.' : enRevision && !esCelular ? undefined : `${nombre.length} de ${MAX_NOMBRE}`}
                {...(errorNombre ? { error: errorNombre } : {})}
              >
                <Entrada valor={nombre} alCambiar={setNombre} maxLength={MAX_NOMBRE} readOnly={!escena} placeholder="Como te encuentran" autoComplete="off" {...(escena ? {} : { iconoFinal: 'candado' as const })} />
              </Campo>
              {enRevision ? (
                <p className="rw-en-revision" role="status">
                  <Icono nombre="reloj" tamano={20} />
                  Tu nuevo nombre está en revisión. Mientras tanto, los compradores ven «{rifador.nombre}».
                </p>
              ) : null}
            </div>
            <Campo etiqueta="Descripción" ayuda={errorTexto ? undefined : `${descripcion.length} de ${MAX_DESCRIPCION}`} {...(errorTexto ? { error: errorTexto } : {})}>
              <AreaTexto
                valor={descripcion}
                filas={5}
                placeholder="Quién eres y cómo entregas tus premios"
                alCambiar={(v) => {
                  setDescripcion(v);
                  if (errorApi?.campo === 'descripcion') setErrorApi(null);
                }}
              />
            </Campo>
            <Campo etiqueta="Ciudad" {...(errorCiudad && !otraCiudad && (!esCelular || tocoCiudad || errorApi) ? { error: errorCiudad } : {})}>
              <Selector
                opciones={[...opciones, { valor: OTRA, etiqueta: 'Otra ciudad' }]}
                valor={otraCiudad ? OTRA : ciudad}
                marcador="Elige tu ciudad"
                alCambiar={(v) => {
                  tocadaCiudad.current = true;
                  setTocoCiudad(true);
                  setFalloCiudad('');
                  setOtraCiudad(v === OTRA);
                  setCiudad(v === OTRA ? '' : v);
                  if (errorApi?.campo === 'ciudad') setErrorApi(null);
                }}
              />
            </Campo>
            {otraCiudad ? (
              <Campo etiqueta="¿Cuál ciudad?" {...(errorCiudad ? { error: errorCiudad } : {})}>
                <Entrada valor={ciudad} alCambiar={setCiudad} placeholder="Escribe el municipio" />
              </Campo>
            ) : null}
            {propuesta && ciudad === propuesta.ciudad && ciudad !== base.ciudad ? (
              <p className="rw-c-pequeno" role="status">
                {propuesta.de === 'ubicacion' ? 'Es donde estás ahora. Cámbiala si no es la tuya.' : 'Es la de tu cédula. Cámbiala si vives en otra.'}
              </p>
            ) : null}
            {escena ? null : (
              <div>
                <Boton type="button" compacto variante="secundario" {...(esCelular ? { icono: 'ubicacion' as const } : {})} cargando={buscandoCiudad} onClick={() => void usarUbicacion()}>
                  Usar mi ubicación
                </Boton>
              </div>
            )}
            {falloCiudad ? (
              <p className="rw-c-pequeno" role="alert">
                {falloCiudad}
              </p>
            ) : null}
            {(conCambios || errores.length) && !esCelular ? (
              <Acciones>
                <Boton type="submit" cargando={guardando} deshabilitado={!conCambios || errores.length > 0}>
                  Guardar cambios
                </Boton>
              </Acciones>
            ) : null}
          </form>
        </div>
        <div className="rw-dos__lateral">
          <section aria-label="Así te ven" className="rw-solo-escritorio">
            <h2 className="rw-h2">Así te ven</h2>
            <div className="rw-asi-te-ven">
              <Identidad rifador={visible} nombre={nombreVisible} ciudad={ciudad || base.ciudad} foto={foto} conEstado={false} nivel={3} />
              <dl className="rw-cuentas">
                {cifrasDe(rifador).map((c) => (
                  <div key={c.nombre}>
                    <dt>{c.nombre}</dt>
                    <dd>{c.valor}</dd>
                  </div>
                ))}
              </dl>
              <p>{errorTexto ? base.descripcion : descripcion}</p>
              <button
                type="button"
                className="cl-enlace"
                onClick={() => {
                  setVista(true);
                  window.scrollTo?.(0, 0);
                }}
              >
                Ver el perfil completo
              </button>
            </div>
          </section>
          <div className="rw-solo-celular rw-editor__asi">
            <p className="rw-nota">Los botones no funcionan aquí.</p>
            {segmento === 'asi' ? completo : null}
          </div>
          {errores.length ? null : (
            <section aria-label="Lo pone Clover" className="rw-aire-28 rw-editor__clover">
              <h2 className="rw-h2">Lo pone Clover</h2>
              {conInsignia ? null : (
                <div className="rw-apagada">
                  <h3>Tu insignia está apagada</h3>
                  <p>{escena ? 'El certificado de existencia venció el 04/01/2027. Al actualizarlo vuelve sola.' : 'Tu verificación necesita una actualización. Cuando la aprobemos, vuelve sola.'}</p>
                  <Boton bloque href="/identidad/estado" comoEnlace={Link}>
                    {escena ? 'Actualizar el certificado' : 'Actualizar la verificación'}
                  </Boton>
                </div>
              )}
              <Filas className={conInsignia ? '' : 'rw-aire-12'}>
                {conInsignia ? <Fila icono="autorizacion" titulo="Rifador verificado" detalle="Identidad, cuenta y certificado al día" alPresionar={() => setCapa('insignia')} /> : null}
                <Fila icono={esCelular ? 'rifas' : 'mis-rifas'} titulo={`${formatearCantidad(rifador.rifasRealizadas)} ${rifador.rifasRealizadas === 1 ? 'rifa realizada' : 'rifas realizadas'}`} />
                <Fila icono={esCelular ? 'regalo' : 'premio'} titulo={`${formatearCantidad(rifador.premiosEntregados)} ${rifador.premiosEntregados === 1 ? 'premio entregado' : 'premios entregados'}`} />
                <Fila icono="fecha" titulo={`En Clover desde ${mesAnio(rifador.enCloverDesde)}`} />
              </Filas>
              {conInsignia ? null : (
                <button type="button" className="cl-enlace rw-aire-12" onClick={() => setCapa('insignia')}>
                  Cómo se gana la insignia
                </button>
              )}
            </section>
          )}
        </div>
        {esCelular && (conCambios || errores.length) ? (
          <BarraAccion
            etiqueta="Guardar tu perfil"
            accion={
              <Boton bloque cargando={guardando} deshabilitado={!conCambios || errores.length > 0} onClick={() => void guardar()}>
                Guardar cambios
              </Boton>
            }
          >
            {errores.length ? (
              <p className="rw-m-accion-nota is-error" role="status">
                <Icono nombre="alerta" tamano={16} />
                {errores.length > 1 ? `Faltan ${errores.length} datos` : errorTexto ? 'Corrige la descripción' : (errores[0] ?? '').replace(/\.$/, '')}
              </p>
            ) : null}
          </BarraAccion>
        ) : null}
      </div>
    </Marco>
  );
}

/** `null`: la API todavía no trae los seguidores. Se muestra «—», nunca 0. */
function cifrasDe(r: Rifador, soloConDato = false): { nombre: string; valor: ReactNode }[] {
  return [
    { nombre: 'Seguidores', valor: r.seguidores === null ? <span role="img" aria-label="Seguidores: sin dato">—</span> : formatearCantidad(r.seguidores) },
    { nombre: 'Rifas', valor: formatearCantidad(r.rifasRealizadas) },
    { nombre: 'Entregados', valor: formatearCantidad(r.premiosEntregados) },
  ].filter((c) => !soloConDato || c.nombre !== 'Seguidores' || r.seguidores !== null);
}

/** Seguir a alguien. En el diccionario, «Seguir» es pasar al paso que sigue. */
const SEGUIR = { es: 'Seguir', en: 'Follow', pt: 'Acompanhar' } as const;

const TONOS: readonly TonoMiniatura[] = ['trebol', 'tinta', 'pino', 'menta'];

/** La ficha entera, como sale en la app de compradores. */
function PerfilCompleto({ d, rifador, nombre, descripcion, ciudad, foto }: { d: DatosPerfil; rifador: Rifador; nombre: string; descripcion: string; ciudad: string; foto?: string | undefined }) {
  const esCelular = useCelular();
  const idioma = useIdiomaApp();
  const activas = d.rifas.filter((r) => r.estado === 'En venta');
  const videos = d.videos.filter((v) => v.estado === 'Publicado');
  return (
    <div className="rw-ficha-perfil">
      <div>
        <Identidad rifador={rifador} nombre={nombre} ciudad={ciudad} foto={foto} />
        <dl className="rw-cuentas is-arriba">
          {cifrasDe(rifador, esCelular).map((c) => (
            <div key={c.nombre}>
              <dt>{c.nombre}</dt>
              <dd>{c.valor}</dd>
            </div>
          ))}
        </dl>
        {descripcion ? <p>{descripcion}</p> : null}
        <div className="rw-ficha-perfil__botones" inert>
          <Boton>{SEGUIR[idioma]}</Boton>
          <Boton variante="secundario">Escribir</Boton>
        </div>
      </div>
      <div>
        {videos.length ? (
          <section aria-label="Videos">
            <h2 className="rw-h2">Videos</h2>
            <ul className="rw-tira-videos">
              {videos.map((v) => (
                <li key={v.id} aria-label={`${v.titulo}, dura ${v.duracion}`}>
                  <MiniaturaPremio premio={d.rifas.find((r) => r.id === v.rifaId)?.premio ?? { categoria: v.titulo }} tono="pino" />
                  <span>{v.duracion}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {activas.length ? (
          <section aria-label="Rifas activas">
            <h2 className="rw-h2">Rifas activas</h2>
            <ul className="rw-filas rw-rifas-perfil">
              {activas.map((r) => {
                const vendido = Math.round((r.vendidos / r.boletos) * 100);
                return (
                  <li key={r.id}>
                    <MiniaturaPremio premio={r.premio} {...(esCelular ? { tono: 'pino' as const } : {})} />
                    <div>
                      <h3>{r.titulo}</h3>
                      <p>
                        {formatearPesos(r.precio)} · Sorteo {formatearFecha(r.fechaSorteo)}
                      </p>
                      <Barrita valor={vendido} etiqueta={`${vendido} % vendido`} />
                      <Sello autorizacion={r.autorizacion} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}
        {d.pasadas.length ? (
          <section aria-label="Rifas pasadas">
            <h2 className="rw-h2">Rifas pasadas</h2>
            <ul className="rw-filas rw-rifas-perfil">
              {d.pasadas.map((p, i) => (
                <li key={p.id}>
                  <MiniaturaPremio premio={{ categoria: p.titulo, fotosRef: p.fotosRef }} tono={TONOS[i % TONOS.length] ?? 'menta'} />
                  <div>
                    <h3>{p.titulo}</h3>
                    <p>
                      {p.boletoGanador >= 0 ? `${esCelular ? 'Ganó el N.º' : 'Ganó el boleto'} ${numeroBoleto(p.boletoGanador, p.cifras ?? tamanoDe(p.boletos, d.reglas.tamanos).cifras)}` : `Sorteo ${formatearFecha(p.fechaSorteo)}`}
                      {p.entregado ? ' · Entregado' : ''}
                    </p>
                    <Sello />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {esCelular ? <LineaResponsable /> : null}
      </div>
    </div>
  );
}

/** Los dos niveles: con autorización, «5 garantías» y su número; sin ella, «Verificada por Clover». */
function Sello({ autorizacion }: { autorizacion?: string | undefined }) {
  return autorizacion ? <SelloGarantias nivel="cinco" resolucion={autorizacion} /> : <SelloGarantias nivel="verificada" />;
}
