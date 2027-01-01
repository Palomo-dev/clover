'use client';

/**
 * «Tus datos» en celular, como en la app: se escanea la cédula por los dos lados (o se sube una foto, o se escriben los
 * datos) y todo se revisa en una sola pantalla. También «¿Tus datos siguen igual?», la cédula con otra cuenta y el menor
 * de edad. Estilos en estilos/celular-compra.css («ca-»).
 */
import Link from 'next/link';
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ErrorDatos,
  GENEROS,
  REVISA_TU_EDAD,
  TIPOS_IDENTIFICACION,
  camposPorRevisar,
  datosDesdeLectura,
  documentoQueVence,
  esMayorDeEdad,
  falloDeFoto,
  limpiarCelular,
  lugarDe,
  textoMunicipio,
  validarDatosJugador,
  type BorradorJugador,
  type DatosJugador,
  type EstadoRegistro,
  type FalloFoto,
  type Lugar,
  type Municipio,
  type TipoIdentificacion,
} from '@clover/datos-compradores';
import { BarraPasos, Buscador, Campo, Casilla, Entrada, Icono, Selector } from '@clover/ui-web';
import { EnlaceDocumento } from '@/datos/documentos';
import { useParametros } from '@/datos/parametros';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { guardarBorrador, leerBorrador } from '@/locales/borrador';
import { Aparte, AvisoLinea, Boton, Botones, Caja, Centrado, Enlace, Fallo, FilaRadio, Hoja, Seccion, TituloGrande, useTx } from '@/locales/cuenta-celular/piezas';
import { MarcoCompraCelular, SimboloGirando, TiempoReserva } from '@/locales/f1/compra-celular';
import { VisorCamara } from '@/locales/f2/camara';
import type { PropsRegistro } from './registro';
import {
  BORRADOR_MAXIMO_MS,
  DATOS_REVISION,
  baseDesdeCuenta,
  camposDeError,
  conBarras,
  datosDe,
  deContacto,
  formularioDe,
  imagenDeRevision,
  lecturaVacia,
  porRevisarDe,
  textoRecordatorio,
  visibleDe,
  type CampoFecha,
  type Formulario,
  type VistaRegistro,
} from './registro-datos';
import { pedirUbicacion, permisoUbicacion } from './ubicacion';

/** Lo que pone la página alrededor: a dónde se vuelve y, si es una compra, el tiempo de la reserva. */
export interface MarcoRegistro {
  atras: string | (() => void);
  numeros?: readonly string[] | undefined;
  seg?: number | null | undefined;
}

type Vista = 'elegir' | 'respaldo' | 'revisando' | 'leyendo' | 'ilegible' | 'revisar' | 'siguen' | 'menor' | 'en-uso';
type Errores = Record<string, string>;
type Busca = 'municipio' | 'lugarExpedicion' | 'lugarNacimiento';

const ORDEN = [
  'tipoIdentificacion', 'numeroIdentificacion', 'vencimientoDocumento', 'fechaExpedicion', 'lugarExpedicion', 'nombres', 'apellidos',
  'fechaNacimiento', 'lugarNacimiento', 'genero', 'municipio', 'direccion', 'correo', 'celular', 'terminos', 'autorizaDatos',
];
/** `?vista=` del computador, en las pantallas de aquí. Las que leen la cédula la leen al entrar. */
const DE_REVISION: Partial<Record<VistaRegistro, Vista>> = {
  elegir: 'elegir', camara: 'elegir', negada: 'elegir', subir: 'elegir', reverso: 'respaldo', leyendo: 'leyendo', ilegible: 'leyendo', confirmacion: 'leyendo',
  parcial: 'leyendo', manual: 'revisar', menor: 'menor', 'en-uso': 'en-uso', recordatorio: 'siguen', resumen: 'revisar',
};
const NO_SE_LEE: FalloFoto = { motivo: 'otro', titulo: 'No se alcanza a leer', texto: 'Puede ser la luz, un reflejo o que la foto quedó movida.' };
const PESO_MAXIMO = 10 * 1024 * 1024;

interface BorradorCelular {
  datos: BorradorJugador;
  escrito: Formulario;
  revisar: string[];
  leido: boolean;
}

/** El permiso de la cámara, sin pedirlo. */
async function permisoCamara(): Promise<'concedido' | 'negado' | 'preguntar'> {
  if (!navigator.mediaDevices?.getUserMedia) return 'negado';
  try {
    const p = await navigator.permissions?.query({ name: 'camera' as PermissionName });
    return p?.state === 'granted' ? 'concedido' : p?.state === 'denied' ? 'negado' : 'preguntar';
  } catch {
    return 'preguntar';
  }
}

async function pedirCamara(): Promise<boolean> {
  try {
    const flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    flujo.getTracks().forEach((t) => t.stop());
    return true;
  } catch {
    return false;
  }
}

export function RegistroCelular({ contexto, comprador, estado, cuentaNueva, contacto, vista: pedida, antesDeGuardar, alTerminar, alMenor, marco }: PropsRegistro & { marco: MarcoRegistro }) {
  const t = useTx();
  const repo = useRepositorio();
  const parametros = useParametros();
  const uid = useId();
  const { comprador: conSesion, porTerminar, salir } = useSesion();
  const base = useMemo<BorradorJugador>(() => ({ tipoIdentificacion: 'CC', ...deContacto(contacto), ...baseDesdeCuenta(comprador) }), [comprador, contacto]);
  const guardados = (estado?.completo ? estado.datos : undefined) ?? (pedida === 'recordatorio' || pedida === 'resumen' ? DATOS_REVISION : undefined);

  const clave = `registro-celular:${contexto}:${comprador?.id ?? 'nuevo'}`;
  const [previo] = useState(() => (pedida || guardados ? null : leerBorrador<BorradorCelular>(clave, BORRADOR_MAXIMO_MS)));
  const [vista, setVista] = useState<Vista>((pedida && DE_REVISION[pedida]) || (guardados ? (estado?.requiereConfirmacion || contexto === 'compra' ? 'siguen' : 'revisar') : previo ? 'revisar' : 'elegir'));
  const [datos, setDatos] = useState<BorradorJugador>(() => guardados ?? previo?.datos ?? base);
  const [escrito, setEscrito] = useState<Formulario>(() => previo?.escrito ?? formularioDe(guardados ?? base));
  const [revisar, setRevisar] = useState<string[]>(previo?.revisar ?? []);
  const [leido, setLeido] = useState(previo?.leido ?? false);
  const [errores, setErrores] = useState<Errores>({});
  const [fallo, setFallo] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [autoriza, setAutoriza] = useState(false);
  const [terminos, setTerminos] = useState(false);
  /** La foto del frente, ya revisada en el servidor. */
  const [frente, setFrente] = useState<string | null>(null);
  /** Las dos fotos sirven y solo falta leerlas: si se cae la conexión no hay que tomarlas otra vez. */
  const [porLeer, setPorLeer] = useState<[string, string] | null>(null);
  const [falloFoto, setFalloFoto] = useState<FalloFoto | null>(null);
  const [visor, setVisor] = useState(false);
  const [previaCamara, setPreviaCamara] = useState(false);
  const [sinCamara, setSinCamara] = useState(pedida === 'negada');
  const [errorFoto, setErrorFoto] = useState<string | null>(null);
  const [buscando, setBuscando] = useState<Busca | null>(null);
  const [propuesto, setPropuesto] = useState<string | null>(null);
  const fechaAvisada = useRef<string | null>(null);
  const archivo = useRef<HTMLInputElement>(null);
  const lado = frente ? 'respaldo' : 'frente';

  const llenando = vista === 'revisar' && !guardados && !pedida;
  useEffect(() => {
    if (llenando) guardarBorrador(clave, { datos, escrito, revisar, leido } satisfies BorradorCelular);
  }, [llenando, clave, datos, escrito, revisar, leido]);

  // Al cambiar de pantalla se empieza arriba, con el foco en el título.
  const inicio = useRef<HTMLDivElement>(null);
  const primera = useRef(true);
  useEffect(() => {
    if (primera.current) {
      primera.current = false;
      return;
    }
    window.scrollTo(0, 0);
    inicio.current?.focus({ preventScroll: true });
  }, [vista]);

  // El municipio se propone solo si ya dio el permiso de ubicación; la persona lo puede cambiar.
  const sinMunicipio = !datos.municipio;
  useEffect(() => {
    if (!sinMunicipio) return;
    let vigente = true;
    void (async () => {
      if ((await permisoUbicacion()) !== 'concedido') return;
      const { ubicacion } = await pedirUbicacion();
      const m = ubicacion ? await repo.municipioPorUbicacion(ubicacion).catch(() => null) : null;
      if (!vigente || !m) return;
      setPropuesto(m.codigoDane);
      setDatos((d) => (d.municipio ? d : { ...d, municipio: m }));
    })();
    return () => {
      vigente = false;
    };
  }, [sinMunicipio, repo]);

  const irAMenor = () => {
    guardarBorrador(clave, null);
    alMenor?.();
    setVista('menor');
  };

  const atras = () => {
    setFallo(null);
    if (vista === 'respaldo' || vista === 'ilegible' || (vista === 'revisar' && !guardados)) return setVista('elegir');
    if (vista === 'revisar' && (estado?.requiereConfirmacion || pedida === 'recordatorio')) return setVista('siguen');
    if (typeof marco.atras === 'function') marco.atras();
  };
  const volver = typeof marco.atras === 'string' && (vista === 'elegir' || vista === 'siguen' || (vista === 'revisar' && guardados && !estado?.requiereConfirmacion)) ? marco.atras : atras;

  /* --- Leer la cédula --- */
  const alFallar = (e: unknown) => {
    setFalloFoto(falloDeFoto(e));
    setVista('ilegible');
  };
  const leer = async (a: string | Blob, b?: string) => {
    setVista('leyendo');
    try {
      const simular = pedida === 'parcial' ? 'parcial' : pedida === 'ilegible' ? 'ilegible' : 'completa';
      const lectura = await repo.leerDocumento({ frente: a, ...(b ? { reverso: b } : {}) }, pedida ? { simular } : undefined);
      if (lecturaVacia(lectura)) {
        setFrente(null);
        setPorLeer(null);
        setFalloFoto(NO_SE_LEE);
        return setVista('ilegible');
      }
      const { correo, celular, municipio, direccion } = datos;
      const leidos = datosDesdeLectura(lectura, { correo, celular, municipio, direccion });
      setDatos(leidos);
      setEscrito(formularioDe(leidos));
      setRevisar(porRevisarDe(camposPorRevisar(lectura)));
      setLeido(true);
      setErrores({});
      setVista('revisar');
    } catch (e) {
      if (e instanceof ErrorDatos && e.codigo === 'menor_de_edad') return irAMenor();
      // Cuando no se puede leer, el servidor borra las dos fotos: se empieza por el frente.
      const sinConexion = falloDeFoto(e).motivo === 'conexion';
      setPorLeer(sinConexion && typeof a === 'string' && b ? [a, b] : null);
      if (!sinConexion) setFrente(null);
      alFallar(e);
    }
  };
  const leerRef = useRef(leer);
  useEffect(() => {
    leerRef.current = leer;
  });
  useEffect(() => {
    if (pedida === 'confirmacion' || pedida === 'parcial' || pedida === 'ilegible') void imagenDeRevision().then((i) => leerRef.current(i));
  }, [pedida]);

  /** Una foto que ya pasó la revisión: del frente se sigue con el respaldo. */
  const alServir = (referencia: string) => {
    if (frente) {
      setVisor(false);
      return void leer(frente, referencia);
    }
    setFrente(referencia);
    setVista('respaldo');
  };
  /** «Subir una foto», sin pasar por la cámara. */
  const elegirFoto = () => {
    setErrorFoto(null);
    setSinCamara(false);
    archivo.current?.click();
  };
  const alElegirFoto = async (f: File) => {
    if (!/^image\/(jpeg|png)$/.test(f.type) && !/\.(jpe?g|png)$/i.test(f.name)) return setErrorFoto('Sube una foto en JPG o PNG.');
    if (f.size > PESO_MAXIMO) return setErrorFoto('Sube una foto de 10 MB o menos.');
    setVista('revisando');
    try {
      alServir(await repo.revisarCedula(lado, f, 'registro'));
    } catch (e) {
      alFallar(e);
    }
  };
  const abrirEscaner = () => {
    setErrorFoto(null);
    setSinCamara(false);
    setFallo(null);
    // Con el frente listo se sigue por el respaldo; desde el principio, por el frente.
    if (vista === 'elegir') setFrente(null);
    setPorLeer(null);
    setVisor(true);
  };
  const escanear = async () => {
    const permiso = await permisoCamara();
    if (permiso === 'concedido') abrirEscaner();
    else if (permiso === 'negado') setSinCamara(true);
    else setPreviaCamara(true);
  };
  const permitirCamara = async () => {
    const dada = await pedirCamara();
    setPreviaCamara(false);
    if (dada) abrirEscaner();
    else setSinCamara(true);
  };

  /* --- Guardar --- */
  const limpiar = (campo: string) => {
    setRevisar((r) => r.filter((x) => x !== campo));
    setErrores((e) => (campo in e ? Object.fromEntries(Object.entries(e).filter(([k]) => k !== campo)) : e));
  };
  const poner = <K extends keyof DatosJugador>(campo: K, valor: DatosJugador[K] | undefined) => {
    setDatos((d) => ({ ...d, [campo]: valor }));
    limpiar(campo);
  };
  const ponerFecha = (campo: CampoFecha, texto: string) => {
    setEscrito((f) => ({ ...f, fechas: { ...f.fechas, [campo]: conBarras(texto) } }));
    limpiar(campo);
  };
  const mostrarErrores = (e: Errores) => {
    setErrores(e);
    const primero = ORDEN.find((c) => c in e);
    if (primero) window.setTimeout(() => document.getElementById(`${uid}-${primero}`)?.focus(), 0);
  };
  /** Un año mal escrito no cuesta la reserva: primero se marca la fecha; si la confirma igual, ahí se detiene. */
  const alSerMenor = (fecha: string) => {
    if (fechaAvisada.current === fecha) return irAMenor();
    fechaAvisada.current = fecha;
    mostrarErrores({ fechaNacimiento: REVISA_TU_EDAD });
  };
  const terminar = (e: EstadoRegistro) => {
    guardarBorrador(clave, null);
    alTerminar(e);
  };
  const mensajeDe = (e: unknown, sinRed: string) => (e instanceof ErrorDatos && e.codigo !== 'sin_conexion' && e.message ? e.message : sinRed);
  const confirmar = async () => {
    const listos = datosDe(datos, escrito, cuentaNueva ? autoriza : true);
    if (/^\d{4}-\d{2}-\d{2}$/.test(listos.fechaNacimiento) && !esMayorDeEdad(listos.fechaNacimiento)) return alSerMenor(listos.fechaNacimiento);
    const locales = validarDatosJugador(listos);
    // El documento guardado vuelve con sus últimas cifras: si no lo tocó, no se revisa.
    if (guardados && listos.numeroIdentificacion === guardados.numeroIdentificacion) delete locales.numeroIdentificacion;
    const visibles: Errores = {};
    for (const [campo, texto] of Object.entries(locales)) if (texto) visibles[visibleDe(campo)] ??= texto;
    if (cuentaNueva && !terminos) visibles.terminos = 'Acepta los términos para continuar.';
    if (Object.keys(visibles).length > 0) return mostrarErrores(visibles);
    setOcupado(true);
    setFallo(null);
    const paraGuardar = { ...listos, celular: limpiarCelular(listos.celular) };
    try {
      await antesDeGuardar?.(paraGuardar);
      terminar(await repo.guardarDatosJugador(paraGuardar));
    } catch (e) {
      const campos = e instanceof ErrorDatos ? camposDeError(e) : {};
      if (e instanceof ErrorDatos && e.codigo === 'menor_de_edad') alSerMenor(listos.fechaNacimiento);
      else if (e instanceof ErrorDatos && e.codigo === 'documento_vencido') mostrarErrores({ vencimientoDocumento: e.message || 'Tu documento está vencido.' });
      else if (e instanceof ErrorDatos && e.codigo === 'documento_en_uso') setVista('en-uso');
      else if (Object.keys(campos).length > 0) mostrarErrores(Object.fromEntries(Object.entries(campos).map(([c, x]) => [visibleDe(c), x])));
      else if (e instanceof ErrorDatos && /documento/i.test(e.message)) mostrarErrores({ numeroIdentificacion: e.message });
      else setFallo(mensajeDe(e, 'No pudimos guardar tus datos. Revisa tu conexión e intenta otra vez.'));
    } finally {
      setOcupado(false);
    }
  };
  const siguenIguales = async () => {
    setOcupado(true);
    setFallo(null);
    try {
      terminar(await repo.confirmarDatosVigentes());
    } catch (e) {
      setFallo(mensajeDe(e, 'No pudimos guardarlo. Revisa tu conexión e intenta otra vez.'));
    } finally {
      setOcupado(false);
    }
  };

  /* --- Pantallas --- */
  const tiempo = marco.numeros && typeof marco.seg === 'number' ? <TiempoReserva numeros={marco.numeros} seg={marco.seg} /> : null;
  const seg = { seg: marco.seg ?? null };
  const tituloDe = (texto: string, detalle: ReactNode) => (
    <div ref={inicio} tabIndex={-1} className="ca-foco">
      <TituloGrande nivel={2} detalle={detalle}>
        {texto}
      </TituloGrande>
    </div>
  );

  if (vista === 'menor')
    return (
      <MarcoCompraCelular centrada cerrar atras="/descubrir">
        <Centrado icono="info" titulo="Aún no puedes comprar" texto="Para comprar en Clover debes ser mayor de edad. Cuando cumplas 18, aquí te esperamos." acciones={[{ texto: 'Ir a Descubrir', href: '/descubrir' }]} />
      </MarcoCompraCelular>
    );

  if (vista === 'en-uso')
    return (
      <MarcoCompraCelular titulo="Tus datos" centrada atras={() => setVista('revisar')}>
        <Centrado
          nivel={2}
          icono="cedula"
          titulo={`${datos.tipoIdentificacion === 'CC' ? 'Esta cédula' : 'Este documento'} ya tiene cuenta`}
          texto="Entra con ella para ver tus boletos y premios. Si no recuerdas el correo, te ayudamos."
        >
          <Botones>
            <Link
              className="cl-btn cc-boton cc-boton--bloque"
              href="/ingresar"
              onClick={() => {
                // La reserva queda libre: es de esta cuenta y con ella no se puede pagar.
                guardarBorrador(clave, null);
                alMenor?.();
                if (conSesion || porTerminar) void salir().catch(() => undefined);
              }}
            >
              {t('Entrar a mi cuenta')}
            </Link>
            <Boton variante="secundario" href={`/perfil/cuenta/reclamo?tipo=cuenta&texto=${encodeURIComponent('No recuerdo el correo de mi otra cuenta.')}`}>
              No recuerdo el correo
            </Boton>
          </Botones>
        </Centrado>
        <Aparte>Por reserva no decimos nada más aquí. El detalle llega al correo de esa cuenta.</Aparte>
      </MarcoCompraCelular>
    );

  if (vista === 'leyendo' || vista === 'revisando')
    return (
      <MarcoCompraCelular centrada className="ca-espera" pie={false} {...seg}>
        <SimboloGirando tamano={72} />
        <div role="status">
          <TituloGrande detalle={vista === 'revisando' ? 'Miramos que sea tu cédula y que se lea todo.' : 'Toma unos segundos.'}>{vista === 'revisando' ? 'Revisando la foto' : 'Leyendo tus datos'}</TituloGrande>
        </div>
      </MarcoCompraCelular>
    );

  if (vista === 'siguen' && guardados) {
    const pares: [string, string][] = [
      [TIPOS_IDENTIFICACION[guardados.tipoIdentificacion], guardados.numeroIdentificacion.length <= 4 ? `Terminado en ${guardados.numeroIdentificacion}` : guardados.numeroIdentificacion],
      ['Nombre', `${escrito.nombres} ${escrito.apellidos}`],
      ['Dónde vives', [guardados.direccion, textoMunicipio(guardados.municipio)].filter(Boolean).join(', ')],
      ['Celular', guardados.celular],
      ['Correo', guardados.correo],
    ];
    return (
      <MarcoCompraCelular
        titulo="Tus datos"
        atras={volver}
        className="ca-registro cc-pagina--dock-doble"
        {...seg}
        dock={
          <>
            <Boton cargando={ocupado} alTocar={() => void siguenIguales()}>
              Sí, siguen iguales
            </Boton>
            <Boton variante="secundario" deshabilitado={ocupado} alTocar={() => setVista('revisar')}>
              Cambiar algo
            </Boton>
          </>
        }
      >
        {tiempo}
        {tituloDe('¿Tus datos siguen igual?', textoRecordatorio(parametros))}
        <dl className="ca-tarjeta ca-datos ca-datos--una">
          {pares.map(([rotulo, valor]) => (
            <div key={rotulo}>
              <dt>{t(rotulo)}</dt>
              <dd>{valor}</dd>
            </div>
          ))}
        </dl>
        <Fallo>{fallo}</Fallo>
      </MarcoCompraCelular>
    );
  }

  const pasos = (actual: 1 | 2) =>
    (tiempo || !guardados) && (
      <div className="ca-pasos">
        {tiempo}
        {!guardados && <BarraPasos total={2} actual={actual} />}
      </div>
    );

  if (vista !== 'revisar') {
    const respaldo = vista === 'respaldo';
    const mal = vista === 'ilegible';
    return (
      <MarcoCompraCelular titulo="Tus datos" atras={volver} className="ca-registro" pie={false} {...seg}>
        {pasos(1)}
        {tituloDe(
          respaldo ? 'Ahora, el respaldo' : mal ? (falloFoto?.titulo ?? 'No pudimos leer tu cédula') : 'Escanea tu cédula',
          respaldo
            ? 'Atrás están la fecha y el lugar de nacimiento y de expedición.'
            : mal
              ? [falloFoto?.texto, frente ? 'El frente ya quedó.' : ''].filter(Boolean).join(' ')
              : 'La leemos y tú solo confirmas. Se hace una vez.',
        )}
        <div className="ca-cedula cl-bloque cl-bloque--pino" aria-hidden="true">
          <Icono nombre={respaldo ? 'documento' : mal ? 'alerta' : 'tarjeta'} tamano={48} />
        </div>
        <Fallo>{errorFoto}</Fallo>
        {sinCamara && <AvisoLinea>Para tomar la foto, permite el acceso a la cámara en tu navegador. También puedes subir una foto.</AvisoLinea>}
        <Botones>
          {mal && porLeer && <Boton alTocar={() => void leer(...porLeer)}>Intentar otra vez</Boton>}
          <Boton icono="camara" {...(mal && porLeer ? { variante: 'secundario' as const } : {})} alTocar={() => void escanear()}>
            {respaldo || (mal && frente) ? 'Escanear el respaldo' : mal ? 'Escanear de nuevo' : 'Escanear cédula'}
          </Boton>
          <Boton variante="secundario" icono="imagen" alTocar={elegirFoto}>
            Subir una foto
          </Boton>
        </Botones>
        <Enlace
          centrado
          alTocar={() => {
            setFallo(null);
            setVista('revisar');
          }}
        >
          Prefiero escribirlos
        </Enlace>
        <p className="ca-referencia cc-centro">{t('Usamos las fotos solo para leer tus datos y verificar que eres tú.')}</p>
        <input
          ref={archivo}
          type="file"
          hidden
          accept="image/jpeg,image/png,.jpg,.jpeg,.png"
          aria-label={t('Foto de tu cédula')}
          onChange={(e) => {
            const f = e.currentTarget.files?.[0];
            e.currentTarget.value = '';
            if (f) void alElegirFoto(f);
          }}
        />
        {previaCamara && (
          <Hoja
            titulo="Escanear tu cédula"
            alCerrar={() => setPreviaCamara(false)}
            acciones={
              <>
                <Boton alTocar={() => void permitirCamara()}>Continuar</Boton>
                <Boton variante="texto" alTocar={() => setPreviaCamara(false)}>
                  Ahora no
                </Boton>
              </>
            }
          >
            <div className="ca-permiso">
              <span aria-hidden="true">
                <Icono nombre="camara" tamano={32} />
              </span>
              <h3 className="cc-h2">{t('Necesitamos tu cámara')}</h3>
              <p className="cc-suave">{t('Solo la usamos para tomar la foto de tu cédula, por los dos lados.')}</p>
            </div>
          </Hoja>
        )}
        <VisorCamara
          key={lado}
          abierto={visor}
          modo={lado}
          para="registro"
          alCerrar={() => setVisor(false)}
          alCapturar={(_url, ref) => alServir(ref)}
          textoSalida="Subir una foto"
          alSalida={() => {
            setVisor(false);
            elegirFoto();
          }}
        />
      </MarcoCompraCelular>
    );
  }

  const error = (campo: string) => {
    const e = errores[campo] ?? (revisar.includes(campo) ? 'Revisa este dato' : undefined);
    return e ? { error: t(e) } : {};
  };
  const id = (campo: string) => `${uid}-${campo}`;
  const comun = (campo: string, etiqueta: string) => ({ etiqueta: t(etiqueta), idControl: id(campo), deshabilitado: ocupado, ...error(campo) });
  const campoFecha = (campo: CampoFecha, etiqueta: string) => (
    <Campo {...comun(campo, etiqueta)}>
      <Entrada tipo="numero" valor={escrito.fechas[campo]} alCambiar={(v) => ponerFecha(campo, v)} placeholder={t('DD/MM/AAAA')} maxLength={10} autoComplete="off" />
    </Campo>
  );
  /** Se ve como los demás campos y abre el buscador de municipios. */
  const campoLugar = (campo: 'lugarExpedicion' | 'lugarNacimiento', etiqueta: string) => {
    const valor = datos[campo]?.texto;
    return (
      <Campo como="grupo" {...comun(campo, etiqueta)}>
        <button type="button" id={id(campo)} className="cl-entrada ca-lugar" disabled={ocupado} aria-haspopup="dialog" aria-label={t(`${etiqueta}: ${valor || 'sin elegir'}`)} onClick={() => setBuscando(campo)}>
          <span className={valor ? undefined : 'cc-suave'}>{valor || t('Busca el municipio')}</span>
          <Icono nombre="buscar" tamano={20} />
        </button>
      </Campo>
    );
  };
  const tipo = datos.tipoIdentificacion ?? 'CC';
  const dudas = revisar.length;
  const correoFijo = Boolean(comprador?.correo && datos.correo === comprador.correo) || Boolean(contacto?.includes('@'));
  const numeroSinTocar = guardados && datos.numeroIdentificacion === guardados.numeroIdentificacion && guardados.numeroIdentificacion.length <= 4;

  return (
    <MarcoCompraCelular
      titulo="Tus datos"
      atras={volver}
      className="ca-registro"
      pie={false}
      {...seg}
      dock={
        <Boton formulario={id('formulario')} cargando={ocupado}>
          Confirmar
        </Boton>
      }
    >
      {pasos(2)}
      <form
        id={id('formulario')}
        className="ca-formulario"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!ocupado) void confirmar();
        }}
      >
        {tituloDe(
          leido || guardados ? 'Revisa y confirma' : 'Escribe tus datos',
          dudas === 1
            ? 'Un dato no se leyó bien.'
            : dudas > 1
              ? `${dudas} datos no se leyeron bien.`
              : leido
                ? 'Compáralos con tu cédula.'
                : guardados
                  ? 'Cambia lo que ya no sea igual.'
                  : 'Escríbelos como aparecen en tu documento.',
        )}
        <Seccion titulo="Documento" accion={<Enlace alTocar={() => setVista('elegir')}>{leido ? 'Escanear de nuevo' : 'Escanear'}</Enlace>} />
        <Campo {...comun('tipoIdentificacion', 'Tipo de documento')}>
          <Selector
            valor={tipo}
            alCambiar={(v) => poner('tipoIdentificacion', v as TipoIdentificacion)}
            opciones={Object.entries(TIPOS_IDENTIFICACION).map(([valor, etiqueta]) => ({ valor, etiqueta: t(etiqueta) }))}
          />
        </Campo>
        <Campo {...comun('numeroIdentificacion', tipo === 'CC' ? 'Número de cédula' : 'Número de documento')} {...(numeroSinTocar ? { ayuda: t('Solo mostramos las últimas cifras.') } : {})}>
          <Entrada
            tipo={tipo === 'CC' || tipo === 'CE' ? 'numero' : 'texto'}
            valor={datos.numeroIdentificacion ?? ''}
            alCambiar={(v) => poner('numeroIdentificacion', v.replace(/[\s.]/g, ''))}
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
          />
        </Campo>
        {documentoQueVence(tipo) && campoFecha('vencimientoDocumento', 'Fecha de vencimiento')}
        {campoFecha('fechaExpedicion', 'Fecha de expedición')}
        {campoLugar('lugarExpedicion', 'Lugar de expedición')}

        <Seccion titulo="Nombre" />
        <Campo {...comun('nombres', 'Nombres')}>
          <Entrada
            valor={escrito.nombres}
            alCambiar={(nombres) => {
              setEscrito((f) => ({ ...f, nombres }));
              limpiar('nombres');
            }}
            autoComplete="given-name"
          />
        </Campo>
        <Campo {...comun('apellidos', 'Apellidos')}>
          <Entrada
            valor={escrito.apellidos}
            alCambiar={(apellidos) => {
              setEscrito((f) => ({ ...f, apellidos }));
              limpiar('apellidos');
            }}
            autoComplete="family-name"
          />
        </Campo>
        {campoFecha('fechaNacimiento', 'Fecha de nacimiento')}
        {campoLugar('lugarNacimiento', 'Lugar de nacimiento')}
        <Campo {...comun('genero', 'Género')}>
          <Selector
            valor={datos.genero ?? ''}
            marcador={t('Elige una opción')}
            alCambiar={(v) => poner('genero', v as DatosJugador['genero'])}
            opciones={Object.entries(GENEROS).map(([valor, etiqueta]) => ({ valor, etiqueta: t(etiqueta) }))}
          />
        </Campo>

        <Seccion titulo="Dónde vives" />
        <div className="ca-vives">
          <button
            type="button"
            id={id('municipio')}
            className="ca-tarjeta"
            disabled={ocupado}
            aria-haspopup="dialog"
            aria-label={t(datos.municipio ? `Vives en ${textoMunicipio(datos.municipio)}. Cambiar` : 'Elige tu municipio')}
            onClick={() => setBuscando('municipio')}
          >
            <Caja icono="ubicacion" />
            <span>
              <b>{datos.municipio ? textoMunicipio(datos.municipio) : t('Elige tu municipio')}</b>
              {datos.municipio?.codigoDane === propuesto && propuesto && <small>{t('Según tu ubicación')}</small>}
            </span>
            {datos.municipio ? <u>{t('Cambiar')}</u> : <Icono nombre="adelante" tamano={20} />}
          </button>
          <Fallo>{errores.municipio && (datos.municipio ? errores.municipio : 'Elige el municipio donde vives.')}</Fallo>
        </div>
        <Campo {...comun('direccion', 'Dirección')}>
          <Entrada valor={datos.direccion ?? ''} alCambiar={(v) => poner('direccion', v)} placeholder={t('Calle 00 # 00-00, apto. 000')} autoComplete="street-address" />
        </Campo>
        <Campo {...comun('correo', 'Correo')} deshabilitado={ocupado || correoFijo}>
          <Entrada
            tipo="correo"
            valor={datos.correo ?? ''}
            alCambiar={(v) => poner('correo', v)}
            autoCapitalize="none"
            autoComplete="email"
            {...(correoFijo ? { final: <Icono nombre="candado" tamano={20} etiqueta={t('Es el correo de tu cuenta')} /> } : {})}
          />
        </Campo>
        <Campo {...comun('celular', 'Celular')}>
          <Entrada tipo="telefono" prefijo="+57" mono valor={datos.celular ?? ''} alCambiar={(v) => poner('celular', v.replace(/[^\d ]/g, ''))} placeholder="300 000 0000" autoComplete="tel-national" maxLength={13} />
        </Campo>
        {cuentaNueva && (
          <div className="ca-aceptas">
            <Casilla
              id={id('terminos')}
              marcada={terminos}
              deshabilitado={ocupado}
              alCambiar={(v) => {
                setTerminos(v);
                limpiar('terminos');
              }}
              {...error('terminos')}
            >
              {t('Acepto los')}{' '}
              <EnlaceDocumento className="cl-enlace" ejemplo="/ejemplo/terminos.pdf" api="/legales/terminos.pdf">
                {t('Términos y condiciones')}
              </EnlaceDocumento>
              .
            </Casilla>
            <Casilla
              id={id('autorizaDatos')}
              marcada={autoriza}
              deshabilitado={ocupado}
              alCambiar={(v) => {
                setAutoriza(v);
                limpiar('autorizaDatos');
              }}
              {...error('autorizaDatos')}
            >
              {t('Autorizo el tratamiento de mis datos personales según la')}{' '}
              <EnlaceDocumento className="cl-enlace" ejemplo="/ejemplo/tratamiento-de-datos.pdf" api="/legales/politica-datos.pdf">
                {t('Política de tratamiento de datos')}
              </EnlaceDocumento>
              .
            </Casilla>
          </div>
        )}
        <p className="ca-referencia">{t('Estos datos los exige la norma de rifas de Colombia. El rifador no ve tu documento.')}</p>
        <Fallo>{fallo}</Fallo>
      </form>
      {buscando && (
        <HojaMunicipio
          titulo={buscando === 'municipio' ? '¿Dónde vives?' : buscando === 'lugarNacimiento' ? '¿Dónde naciste?' : '¿Dónde lo expidieron?'}
          libre={buscando !== 'municipio'}
          elegido={buscando === 'municipio' ? datos.municipio?.codigoDane : datos[buscando]?.municipio?.codigoDane}
          alCerrar={() => setBuscando(null)}
          alElegir={(l) => {
            if (buscando === 'municipio') poner('municipio', l.municipio);
            else poner(buscando, l);
            setBuscando(null);
          }}
        />
      )}
    </MarcoCompraCelular>
  );
}

/** Busca un municipio. `libre`: también se puede escribir un lugar de otro país. */
function HojaMunicipio({ titulo, libre, elegido, alCerrar, alElegir }: { titulo: string; libre: boolean; elegido?: string | undefined; alCerrar: () => void; alElegir: (l: Lugar) => void }) {
  const t = useTx();
  const repo = useRepositorio();
  const [texto, setTexto] = useState('');
  const [hallados, setHallados] = useState<{ q: string; lista: Municipio[] | null } | null>(null);
  const q = texto.trim();
  useEffect(() => {
    if (q.length < 3) return;
    let vigente = true;
    const espera = window.setTimeout(() => {
      repo.buscarMunicipios(q).then(
        (l) => vigente && setHallados({ q, lista: l }),
        () => vigente && setHallados({ q, lista: null }),
      );
    }, 200);
    return () => {
      vigente = false;
      window.clearTimeout(espera);
    };
  }, [q, repo]);
  const lista = q.length >= 3 ? (hallados?.lista ?? []) : [];
  const nota =
    q.length < 3
      ? 'Escribe al menos 3 letras.'
      : !hallados || (hallados.q !== q && lista.length === 0)
        ? 'Buscando…'
        : hallados.lista === null
          ? 'No pudimos buscar. Revisa tu conexión.'
          : lista.length === 0
            ? 'No encontramos ese municipio.'
            : '';
  return (
    <Hoja titulo={titulo} alCerrar={alCerrar} className="ca-municipios">
      <Buscador valor={texto} alCambiar={setTexto} etiqueta={t('Busca el municipio')} />
      {lista.length > 0 && (
        <div role="radiogroup" aria-label={t('Municipios')}>
          {lista.slice(0, 6).map((m) => (
            <FilaRadio key={m.codigoDane} texto={m.nombre} detalle={m.departamento} elegida={m.codigoDane === elegido} alTocar={() => alElegir(lugarDe(m))} />
          ))}
        </div>
      )}
      <p className="cc-pie cc-suave" aria-live="polite">
        {nota && t(nota)}
      </p>
      {libre && q.length >= 3 && hallados?.q === q && lista.length === 0 && (
        <Boton variante="secundario" alTocar={() => alElegir({ texto: q })}>
          {`Es otro país: «${q}»`}
        </Boton>
      )}
    </Hoja>
  );
}
