'use client';

/**
 * R10 · Pruebas del premio: factura, serial y prueba de propiedad. Cada PDF (elegido o arrastrado) se revisa con
 * `validarArchivo` (los mensajes de la API) y se sube con `subirArchivo('evidencia')`; el borrador guarda la referencia.
 * El serial pasa al borrador completo: la API no recibe la evidencia sin él. Con la API la factura se lee sola al
 * subirla (`leerFactura`) y se dice qué coincide; en el ejemplo es opcional y con marcadores (`LECTURA_FACTURA`). Nada se
 * usa sin confirmarlo.
 * La foto del serial también sirve en JPG o PNG (`evidencia_foto`). Estados: `agregar`, `vacio`, `leyendo`, `no-pudo`, `ilegible`, `otro-nombre`, `valor-distinto`, `error-formato`, `error-tamano`,
 * y `correccion` (con `rifa=`), que abre `correccion.tsx`.
 */
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { agruparMiles, datosDeFactura, facturaNoSirve, formatearFecha, formatearPesos, notaDeSerial, resumenDeFactura, serialPorEscribir, sinCompararSerial, textoArchivosPermitidos, type DatoFactura, type Evidencia } from '@clover/datos-rifadores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Boton, Icono, Logo } from '@clover/ui-web';
import { useRepositorio } from '@/datos/proveedor';
import { Dialogo, horaAhora, useCelular } from '@/locales/kit';
import { useVariante } from '@/locales/variante';
import { AsistentePasos } from './asistente-pasos';
import { leerPesos, megas, mensajeSubida, revisarArchivo, sinCortar } from './comun';
import { useAsistente } from './contexto';
import { PapelesDelCombo } from './combo-papeles';
import { ModoCorreccion } from './correccion';
import { CargaPdf, TarjetaDocumento, type ArchivoConError } from './documento';
import { Trazo } from './iconos-tanda2';
import { archivoListo, EVIDENCIAS_BASE, LECTURA_FACTURA, nuevaClave, type EstadoLectura } from './ejemplo';
import { CampoForm, describe, Enlace, useFija, VistaPrevia } from './piezas';

type IdEv = Evidencia['id'];
type Errores = Partial<Record<IdEv | 'numero' | 'motor', string>>;

export const LARGO_CHASIS = 17;
export const NOMBRE_EVIDENCIA: Record<IdEv, string> = { factura: 'factura de compra', serial: 'documento del serial', propiedad: 'prueba de propiedad' };
export const ICONO_EVIDENCIA: Record<IdEv, NombreIcono> = { factura: 'factura', serial: 'etiqueta', propiedad: 'documento' };
/** «Solo PDF, hasta 10 MB.» (A-13). */
export const PERMITIDOS = textoArchivosPermitidos('evidencia');
/** Quien compró según la factura del estado `otro-nombre`. */
const OTRO_COMPRADOR = 'Comercializadora (marcador)';
const conPunto = (t: string) => (t.endsWith('.') ? t : `${t}.`);

/** Revisión previa de una evidencia en el navegador, con el mensaje de la API (o null si se puede subir). */
export function revisarEvidencia(archivo: { name: string; type: string; size: number }): string | null {
  return revisarArchivo('evidencia', archivo);
}

export function lista(a: ArchivoConError | undefined): boolean {
  return archivoListo(a);
}

export function R10Evidencias() {
  const variante = useVariante();
  const { borrador } = useAsistente();
  if (variante === 'correccion' || variante === 'correccion-serial') return <ModoCorreccion />;
  return borrador.combo ? <PapelesDelCombo /> : <R10Asistente variante={variante} />;
}

function SelloAsistente() {
  return (
    <span className="rw-c-lee__sello" aria-hidden="true">
      <Logo variante="simbolo_negativo_sinfondo" alto={16} alt="" />
    </span>
  );
}

/** Franja gris dentro de la tarjeta de la factura: ofrece leerla, dice cómo va y qué encontró. */
function FranjaLectura({ estado, datos, leido, valorPremio, alLeer, alRevisar }: { estado: EstadoLectura; datos: DatoFactura[]; leido: number; valorPremio: number; alLeer: () => void; alRevisar: () => void }) {
  const [titulo, detalle, accion] = ((): [string, string, [string, () => void] | null] => {
    if (estado === 'ninguna') return ['Leer la factura con el asistente', 'Opcional. Es inteligencia artificial', ['Leer', alLeer]];
    if (estado === 'leyendo') return ['Leyendo tu factura…', 'Puedes seguir con lo demás', null];
    if (estado === 'no-pudo') return ['No pudimos leer esta factura', 'No es un error: el equipo la revisa igual. Escribe tú el serial.', ['Reintentar', alLeer]];
    const r = resumenDeFactura(datos, leido, valorPremio);
    return [r.titulo, r.detalle, [estado === 'confirmada' ? 'Ver' : 'Revisar', alRevisar]];
  })();
  return (
    <div className="rw-c-lee" role="status">
      <SelloAsistente />
      <p>
        <b>{sinCortar(titulo)}</b>
        <span>{sinCortar(detalle)}</span>
      </p>
      {accion ? (
        <Enlace onClick={accion[1]} etiqueta={`${accion[0]}: ${titulo}`}>
          {accion[0]}
        </Enlace>
      ) : null}
    </div>
  );
}

export function CampoSerial({ id, etiqueta, valor, largo, marcador, error, ayuda, alCambiar }: { id: string; etiqueta: string; valor: string; largo?: number; marcador: string; error?: string | undefined; ayuda?: string | undefined; alCambiar: (v: string) => void }) {
  return (
    <CampoForm id={id} etiqueta={etiqueta} error={error} {...(ayuda ? { ayuda } : {})}>
      <span className="cl-entrada">
        <input id={id} value={valor} maxLength={largo ?? 40} placeholder={marcador} autoCapitalize="characters" autoComplete="off" spellCheck={false} {...describe(id, error, !!ayuda)} onChange={(e) => alCambiar(e.target.value.toUpperCase())} />
        {largo ? (
          <span className="rw-c-contador" aria-label={`${valor.length} de ${largo} caracteres`}>
            {valor.length}/{largo}
          </span>
        ) : null}
      </span>
    </CampoForm>
  );
}

interface DatosCorregidos {
  producto: string;
  valor: number;
  numero: string;
  motor: string;
}

/** «Corrige lo que haga falta»: ajusta lo que leyó el asistente y deja el serial escrito. */
function DialogoCorregir({ inicial, esMoto, etiqueta, alCerrar, alGuardar }: { inicial: DatosCorregidos; esMoto: boolean; etiqueta: string; alCerrar: () => void; alGuardar: (d: DatosCorregidos) => void }) {
  const [d, setD] = useState(inicial);
  return (
    <Dialogo
      abierto
      alCerrar={alCerrar}
      ancho={600}
      titulo="Corrige lo que haga falta"
      pie={
        <Boton variante="compra" onClick={() => alGuardar({ ...d, producto: d.producto.trim() || inicial.producto })}>
          Guardar los datos
        </Boton>
      }
    >
      <div className="rw-c-form">
        <CampoForm id="r10-c-producto" etiqueta="Artículo">
          <span className="cl-entrada">
            <input id="r10-c-producto" value={d.producto} onChange={(e) => setD({ ...d, producto: e.target.value })} />
          </span>
        </CampoForm>
        <CampoForm id="r10-c-valor" etiqueta="Valor">
          <span className="cl-entrada">
            <span aria-hidden="true">$</span>
            <input id="r10-c-valor" inputMode="numeric" placeholder="0" value={d.valor ? agruparMiles(d.valor) : ''} onChange={(e) => setD({ ...d, valor: leerPesos(e.target.value) ?? 0 })} />
          </span>
        </CampoForm>
        <CampoSerial id="r10-c-numero" etiqueta={etiqueta} valor={d.numero} {...(esMoto ? { largo: LARGO_CHASIS } : {})} marcador="Como sale en la factura" alCambiar={(numero) => setD({ ...d, numero: numero.replace(/[^0-9A-Z]/g, '') })} />
        {esMoto ? <CampoSerial id="r10-c-motor" etiqueta="Número de motor" valor={d.motor} marcador="Como sale en la factura" alCambiar={(motor) => setD({ ...d, motor })} /> : null}
      </div>
    </Dialogo>
  );
}

/** Lo que salió de leer la factura: verde si coincide, reloj si todavía no se sabe. */
function LoRevisado({ filas }: { filas: { titulo: string; detalle: string; estado: 'bien' | 'revisar' | 'espera' }[] }) {
  return (
    <section className="rw-c-revisado">
      <h2>Lo que ya revisamos solos</h2>
      <ul className="rw-c-tarjeta">
        {filas.map((f) => (
          <li key={f.titulo} className={`is-${f.estado}`}>
            <span className="cl-icono-caja">
              <Icono nombre={f.estado === 'bien' ? 'check' : f.estado === 'revisar' ? 'alerta' : 'reloj'} />
            </span>
            <span className="rw-c-fila__texto">
              <b>{f.titulo}</b>
              <small>{sinCortar(f.detalle)}</small>
              <span className="cl-solo-lector">{f.estado === 'bien' ? 'Bien' : f.estado === 'revisar' ? 'Revisa este dato' : 'Sin revisar'}</span>
            </span>
          </li>
        ))}
      </ul>
      <p>Sale de leer tu factura. Al final, una persona de Clover revisa cada documento.</p>
    </section>
  );
}

function R10Asistente({ variante }: { variante: string }) {
  const a = useAsistente();
  const repo = useRepositorio();
  const router = useRouter();
  const celular = useCelular();
  const { borrador: b, locales: l } = a;
  // En el ejemplo son marcadores; con la API, lo que de verdad dice la factura.
  const deEjemplo = repo.origen === 'ejemplo';
  const [errores, setErrores] = useState<Errores>({});
  const [capa, setCapa] = useState<'leimos' | 'corregir' | null>(null);
  const cerrarCapa = useFija(() => setCapa(null));
  const [producto, setProducto] = useState<string>(LECTURA_FACTURA.producto);
  const [valorLeido, setValorLeido] = useState<number | null>(variante === 'valor-distinto' ? 30_500_000 : null);
  const [otroNombre, setOtroNombre] = useState(variante === 'otro-nombre');
  const leida = l.facturaLeida === undefined ? b.evidencias.find((e) => e.id === 'factura')?.leida : l.facturaLeida;
  const lectura: EstadoLectura = l.lectura ?? (leida ? 'confirmada' : 'ninguna');
  const conLectura = deEjemplo || lectura !== 'ninguna';
  const relojLectura = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(relojLectura.current), []);

  const archivos = l.evidencias as Partial<Record<IdEv, ArchivoConError>>;
  const serial = l.serial ?? { numero: '', motor: '' };
  const { categoria } = b.premio;
  const esMoto = !categoria || categoria === 'Motos';
  const etiquetaSerial = esMoto ? 'Número de chasis' : categoria === 'Celulares' ? 'IMEI' : 'Número de serie';
  const serialCompleto = (s: { numero: string; motor: string }) => (esMoto ? s.numero.length === LARGO_CHASIS && !!s.motor.trim() : !!s.numero.trim());

  // Los estados del tablero, sobre el borrador que haya.
  const sembrada = useRef(false);
  useEffect(() => {
    if (sembrada.current || a.estado !== 'listo' || !variante) return;
    sembrada.current = true;
    const factura = (x: ArchivoConError | undefined, extra: { lectura?: EstadoLectura } = {}) =>
      a.cambiarLocales((d) => ({ ...d, ...extra, evidencias: { ...d.evidencias, factura: x ?? d.evidencias.factura } }) as typeof d);
    const rechazada = (name: string, type: string, size: number) => {
      const error = revisarEvidencia({ name, type, size });
      return factura({ nombre: name, bytes: size, ...(error ? { error } : {}) });
    };
    if (variante === 'vacio') a.cambiarLocales((d) => ({ ...d, evidencias: {}, serial: { numero: '', motor: '' }, lectura: 'ninguna' }));
    if (variante === 'leyendo' || variante === 'no-pudo') factura(undefined, { lectura: variante });
    if (variante === 'ilegible') factura({ nombre: 'factura-moto.pdf', bytes: megas(3.1), error: 'No se alcanza a leer. Sube el PDF original, no una foto.' });
    if (variante === 'error-formato') rechazada('factura-moto.jpg', 'image/jpeg', megas(2));
    if (variante === 'error-tamano') rechazada('factura-moto.pdf', 'application/pdf', megas(14.2));
  }, [variante, a]);

  const listas = EVIDENCIAS_BASE.filter((e) => lista(archivos[e.id]) && (e.id !== 'factura' || !otroNombre) && (e.id !== 'serial' || serialCompleto(serial))).length;

  /** Deja la evidencia del borrador como está el archivo: con su referencia, o pendiente. */
  const ponerEnBorrador = (id: IdEv, referencia: string | undefined, s = serial) =>
    a.cambiar((x) => ({
      ...x,
      evidencias: x.evidencias.map((previa) => {
        if (previa.id !== id) return previa;
        const { leida: _anterior, ...e } = previa;
        if (!referencia || (id === 'serial' && !serialCompleto(s))) return { ...e, archivo: undefined, estado: 'Pendiente' as const };
        return { ...e, archivo: referencia, estado: 'Cargada' as const, ...(id === 'serial' ? { datos: esMoto ? { vin: s.numero, numero_motor: s.motor.trim() } : { [categoria === 'Celulares' ? 'imei' : 'serial']: s.numero.trim() } } : {}) };
      }),
    }));

  const ponerSerial = (cambio: Partial<typeof serial>) => {
    const s = { ...serial, ...cambio };
    const { evidencias } = a.cambiarLocales((x) => ({ ...x, serial: s, ...(cambio.numero !== undefined && x.facturaLeida ? { facturaLeida: sinCompararSerial(x.facturaLeida) } : {}) }));
    setErrores((e) => ({ ...e, numero: undefined, motor: undefined }) as Errores);
    const archivo = evidencias.serial;
    if (archivo && lista(archivo)) ponerEnBorrador('serial', archivo.referencia ?? archivo.nombre, s);
  };

  /** Revisa y sube el archivo; si la API lo rechaza, se muestra su mensaje y no se guarda la referencia. */
  const poner = (id: IdEv, f: File) => {
    const guardar = (x: ArchivoConError, extra = {}) => a.cambiarLocales((d) => ({ ...d, ...extra, evidencias: { ...d.evidencias, [id]: x } }));
    const deFactura = id === 'factura' ? { lectura: 'ninguna' as const, facturaLeida: null } : id === 'serial' ? { serialLeido: null } : {};
    if (id === 'factura') {
      setOtroNombre(false);
      setValorLeido(null);
      setProducto(LECTURA_FACTURA.producto);
      clearTimeout(relojLectura.current);
    }
    setErrores((e) => ({ ...e, [id]: undefined }));
    const error = id === 'serial' ? revisarArchivo('evidencia_foto', f) : revisarEvidencia(f);
    if (error) {
      guardar({ nombre: f.name, bytes: f.size, error }, deFactura);
      ponerEnBorrador(id, undefined);
      return;
    }
    const clave = nuevaClave();
    guardar({ nombre: f.name, bytes: f.size, url: URL.createObjectURL(f), subiendo: true, clave }, deFactura);
    // Si mientras tanto eligió otro archivo o canceló, la respuesta ya no cuenta.
    const siVigente = (fn: (x: ArchivoConError) => ArchivoConError) => {
      let vigente = false;
      const d = a.cambiarLocales((x) => {
        const actual = x.evidencias[id];
        if (actual?.clave !== clave) return x;
        vigente = true;
        return { ...x, evidencias: { ...x.evidencias, [id]: fn(actual) } };
      });
      return vigente ? d : null;
    };
    repo.subirArchivo(id === 'serial' ? 'evidencia_foto' : 'evidencia', f, f.name).then(
      (s) => {
        const d = siVigente((x) => ({ ...x, subiendo: false, referencia: s.referencia, subida: horaAhora(), ...(s.simulado ? { simulado: true } : {}) }));
        if (d) ponerEnBorrador(id, s.referencia, d.serial);
        if (d && id === 'factura' && !deEjemplo) void leerDeVerdad(s.referencia, clave);
        if (d && id === 'serial' && !deEjemplo) void leerDeFoto(s.referencia, clave);
      },
      (err: unknown) => {
        if (siVigente(() => ({ nombre: f.name, bytes: f.size, error: mensajeSubida(err) }))) ponerEnBorrador(id, undefined);
      },
    );
  };

  /** Lee el número en su foto y lo escribe si el campo está vacío. Es una ayuda: si no sale, no pasa nada. */
  const leerDeFoto = async (referencia: string, clave: string) => {
    const siSigue = (fn: (x: typeof l) => typeof l) => a.cambiarLocales((x) => (x.evidencias.serial?.clave === clave ? fn(x) : x));
    const { evidencias } = siSigue((x) => ({ ...x, serialLeido: 'leyendo' }));
    const factura = lista(evidencias.factura) ? evidencias.factura?.referencia : undefined;
    const leido = await repo.leerSerial(b.id, referencia, factura ? { factura } : {}).catch(() => null);
    let escrito: { serial?: string; motor?: string } = {};
    const d = siSigue((x) => {
      const s = x.serial ?? { numero: '', motor: '' };
      escrito = serialPorEscribir(leido, { serial: s.numero, motor: s.motor });
      return { ...x, serialLeido: leido, serial: { numero: escrito.serial ?? s.numero, motor: escrito.motor ?? s.motor } };
    });
    if (!escrito.serial && !escrito.motor) return;
    setErrores((e) => ({ ...e, ...(escrito.serial ? { numero: undefined } : {}), ...(escrito.motor ? { motor: undefined } : {}) }) as Errores);
    ponerEnBorrador('serial', referencia, d.serial);
  };

  /** Lee la factura subida. Si no sirve o es de otra persona, se dice en su tarjeta y no se guarda. */
  const leerDeVerdad = async (referencia: string, clave?: string) => {
    const siSigue = (fn: (x: typeof l) => typeof l) => {
      let sigue = false;
      a.cambiarLocales((x) => {
        const actual = x.evidencias.factura;
        sigue = !!actual && (clave ? actual.clave === clave : actual.referencia === referencia);
        return sigue ? fn(x) : x;
      });
      return sigue;
    };
    siSigue((x) => ({ ...x, lectura: 'leyendo', facturaLeida: null }));
    try {
      const facturaLeida = await repo.leerFactura(b.id, referencia, serial.numero ? { serial: serial.numero } : {});
      siSigue((x) => ({ ...x, lectura: facturaLeida ? 'leida' : 'no-pudo', facturaLeida }));
    } catch (e) {
      const motivo = facturaNoSirve(e);
      if (!motivo) return void siSigue((x) => ({ ...x, lectura: 'no-pudo' }));
      const mala = (x: ArchivoConError): ArchivoConError => ({ nombre: x.nombre, bytes: x.bytes, error: motivo });
      if (siSigue((x) => ({ ...x, lectura: 'ninguna', evidencias: { ...x.evidencias, factura: mala(x.evidencias.factura as ArchivoConError) } }))) ponerEnBorrador('factura', undefined);
    }
  };

  const cancelar = (id: IdEv) => {
    a.cambiarLocales((x) => ({ ...x, ...(id === 'factura' ? { lectura: 'ninguna' as const, facturaLeida: null } : id === 'serial' ? { serialLeido: null } : {}), evidencias: Object.fromEntries(Object.entries(x.evidencias).filter(([k]) => k !== id)) }));
    ponerEnBorrador(id, undefined);
  };

  // ---- Lectura con el asistente
  const leer = () => {
    if (!deEjemplo) {
      const { referencia } = archivos.factura ?? {};
      if (referencia) void leerDeVerdad(referencia);
      return;
    }
    a.cambiarLocales((x) => ({ ...x, lectura: 'leyendo' }));
    clearTimeout(relojLectura.current);
    relojLectura.current = setTimeout(() => a.cambiarLocales((x) => (x.lectura === 'leyendo' ? { ...x, lectura: 'leida' } : x)), 1200);
  };
  const usar = (d: { numero: string; motor: string }) => {
    a.cambiarLocales((x) => ({ ...x, lectura: 'confirmada' }));
    ponerSerial(d);
    setCapa(null);
  };
  const valorPremio = b.premio.valor ?? 0;
  const leido = valorLeido ?? leida?.total ?? valorPremio;
  const facturaSirve = lista(archivos.factura) && !otroNombre;
  const yaLeida = facturaSirve && (lectura === 'leida' || lectura === 'confirmada') && (deEjemplo || !!leida);
  const palabras = (b.premio.nombre ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  const mismoArticulo = palabras.length > 0 && palabras.every((p) => producto.toLowerCase().includes(p));
  const comparar = (escrito: string, enFactura: string) => (escrito ? { coincide: escrito === enFactura, nota: escrito === enFactura ? 'Coincide' : `Escribiste ${escrito}` } : { nota: 'Lo escribimos por ti' });
  const deLaFactura = deEjemplo ? { numero: LECTURA_FACTURA.vin, motor: LECTURA_FACTURA.motor } : { numero: leida?.serial ?? '', motor: leida?.motor ?? '' };
  /** Lo que la factura trae y todavía no está escrito igual. */
  const porEscribir = { ...(deLaFactura.numero && deLaFactura.numero !== serial.numero ? { numero: deLaFactura.numero } : {}), ...(esMoto && deLaFactura.motor && deLaFactura.motor !== serial.motor.trim() ? { motor: deLaFactura.motor } : {}) };
  const revisado = (clave: 'comprador' | 'valor' | 'producto' | 'serial') => leida?.revisiones.find((r) => r.clave === clave)?.estado === 'coincide';
  const datosLeidos: DatoFactura[] = !deEjemplo
    ? leida
      ? datosDeFactura(leida, { titular: a.titular.nombre, premio: b.premio.nombre ?? '', valorPremio, esMoto, serial: serial.numero, motor: serial.motor })
      : []
    : [
    { etiqueta: 'Comprador', valor: a.titular.nombre, coincide: true, nota: 'Coincide con tu cuenta' },
    ...(a.titular.nit ? [{ etiqueta: 'NIT', valor: a.titular.nit, coincide: true, nota: 'Coincide' }] : []),
    { etiqueta: 'Artículo', valor: producto, coincide: mismoArticulo, nota: mismoArticulo ? 'Coincide con el premio' : 'Revisa que sea el mismo' },
    { etiqueta: 'Valor', valor: formatearPesos(leido), coincide: leido === valorPremio, nota: leido === valorPremio ? 'Coincide con el premio' : `En el premio escribiste ${formatearPesos(valorPremio)}` },
    { etiqueta: esMoto ? 'Chasis' : 'Serial', valor: LECTURA_FACTURA.vin, ...comparar(serial.numero, LECTURA_FACTURA.vin) },
    ...(esMoto ? [{ etiqueta: 'Motor', valor: LECTURA_FACTURA.motor, ...comparar(serial.motor.trim(), LECTURA_FACTURA.motor) }] : []),
    { etiqueta: 'Fecha', valor: formatearFecha(LECTURA_FACTURA.fecha) },
    { etiqueta: 'Factura', valor: LECTURA_FACTURA.numero },
    { etiqueta: 'Vendedor', valor: LECTURA_FACTURA.vendedor },
  ];
  const errorNombre = otroNombre ? `Está a nombre de ${conPunto(OTRO_COMPRADOR)} Debe estar a nombre de ${conPunto(a.titular.nombre)}` : undefined;

  const validar = () => {
    const e: Errores = {};
    const archivo = (id: IdEv, falta: string) => {
      const x = archivos[id];
      if (!x) e[id] = falta;
      else if (x.subiendo) e[id] = 'Espera a que termine de subir el archivo.';
      else if (x.error) e[id] = x.error;
    };
    archivo('factura', 'Sube la factura en PDF.');
    if (errorNombre) e.factura = errorNombre;
    const { numero, motor } = serial;
    if (!numero.trim()) e.numero = esMoto ? 'Escribe el número de chasis.' : `Escribe el ${categoria === 'Celulares' ? 'IMEI' : 'número de serie'}.`;
    else if (esMoto && numero.length !== LARGO_CHASIS) e.numero = `El chasis tiene ${LARGO_CHASIS} caracteres. Van ${numero.length}.`;
    if (esMoto && !motor.trim()) e.motor = 'Escribe el número de motor.';
    archivo('serial', esMoto ? 'Agrega la foto del chasis.' : 'Agrega la foto del serial.');
    archivo('propiedad', 'Sube la prueba de propiedad.');
    setErrores(e);
    const primero = (['factura', 'numero', 'motor', 'serial', 'propiedad'] as const).find((k) => e[k]);
    if (!primero) return true;
    const el = document.getElementById({ factura: 'r10-factura', numero: 'r10-numero', motor: 'r10-motor', serial: 'r10-serial', propiedad: 'r10-propiedad' }[primero]);
    el?.scrollIntoView?.({ block: 'center' });
    el?.focus({ preventScroll: true });
    return false;
  };

  const carga = (id: IdEv, textoAgregar: string, extra: { titulo?: string; leyendo?: string | null; foto?: string; fotoAbierta?: boolean } = {}) => (
    <CargaPdf
      id={`r10-${id}-archivo`}
      nombre={NOMBRE_EVIDENCIA[id]}
      archivo={archivos[id]}
      textoAgregar={textoAgregar}
      error={id === 'factura' && errorNombre ? errorNombre : archivos[id]?.subiendo ? undefined : errores[id]}
      alElegir={(f) => poner(id, f)}
      alCancelar={() => cancelar(id)}
      {...extra}
    />
  );
  const espera = 'espera' as const;
  const revisar = (bien: boolean) => (bien ? ('bien' as const) : ('revisar' as const));

  return (
    <AsistentePasos
      paso={5}
      titulo="Pruebas del premio"
      apoyo="Con esto el equipo de Clover verifica, uno por uno, que el premio es nuevo y es tuyo."
      validar={validar}
      celular={{ nombre: 'Evidencias' }}
      etiquetaLateral={conLectura ? 'Lo que ya revisamos solos' : 'Así va tu rifa'}
      lateral={
        celular ? null : !conLectura ? <VistaPrevia hasta="sorteo" borrador={b} /> : <LoRevisado
          filas={[
            { titulo: 'Factura a tu nombre', detalle: a.titular.nombre, estado: otroNombre ? 'revisar' : yaLeida && (deEjemplo || revisado('comprador')) ? 'bien' : espera },
            { titulo: 'El valor coincide', detalle: valorPremio ? formatearPesos(valorPremio) : 'Con el valor del premio', estado: yaLeida && (deEjemplo || leida?.total !== undefined) ? revisar(leido === valorPremio) : espera },
            { titulo: 'Serial en la factura', detalle: serial.numero || etiquetaSerial, estado: yaLeida && serial.numero && (deLaFactura.numero || revisado('serial')) ? revisar(!deLaFactura.numero || serial.numero === deLaFactura.numero) : espera },
          ]}
        />
      }
      capas={
        <>
          <Dialogo
            abierto={capa === 'leimos'}
            alCerrar={cerrarCapa}
            ancho={600}
            titulo="Lo que leímos"
            pie={
              <>
                {deEjemplo ? (
                  <Boton variante="secundario" onClick={() => setCapa('corregir')}>
                    Corregir un dato
                  </Boton>
                ) : null}
                {(deEjemplo ? lectura === 'confirmada' : !Object.keys(porEscribir).length) ? (
                  <Boton onClick={cerrarCapa}>Entendido</Boton>
                ) : (
                  <Boton variante="compra" onClick={() => usar(deEjemplo ? deLaFactura : { ...serial, ...porEscribir })}>
                    Sí, usar estos datos
                  </Boton>
                )}
              </>
            }
          >
            <p className="rw-c-leimos__aviso">
              <SelloAsistente />
              {deEjemplo ? 'Lo leyó el asistente con inteligencia artificial. Puede equivocarse: revisa cada dato.' : 'Lo leímos en tu factura. Revisa cada dato: al final los confirma una persona de Clover.'}
            </p>
            <dl className="rw-r-filas rw-c-leimos">
              {datosLeidos.map((d) => (
                <div key={d.etiqueta}>
                  <dt>
                    {d.etiqueta}
                    {d.nota ? <small className={d.coincide === false ? 'is-mal' : undefined}>{sinCortar(d.nota)}</small> : null}
                  </dt>
                  <dd>{sinCortar(d.valor)}</dd>
                </div>
              ))}
            </dl>
          </Dialogo>
          {capa === 'corregir' ? (
            <DialogoCorregir
              esMoto={esMoto}
              etiqueta={etiquetaSerial}
              inicial={{ producto, valor: leido, numero: serial.numero || LECTURA_FACTURA.vin, motor: serial.motor || LECTURA_FACTURA.motor }}
              alCerrar={cerrarCapa}
              alGuardar={(d) => {
                setProducto(d.producto);
                setValorLeido(d.valor);
                usar({ numero: d.numero, motor: d.motor });
              }}
            />
          ) : null}
        </>
      }
    >
      <p className="rw-c-listas" aria-live="polite">
        <b>
          {listas} de {EVIDENCIAS_BASE.length}
        </b>{' '}
        pruebas listas
      </p>
      <div className="rw-c-docs">
        <TarjetaDocumento id="r10-factura" icono="factura" titulo="Factura de compra" detalle={`PDF a nombre de ${a.titular.nombre}`} alSoltar={(f) => poner('factura', f)}>
          {carga('factura', 'Subir PDF', { leyendo: lectura === 'leyendo' ? 'Subida. Leyendo los datos…' : null })}
          {conLectura && facturaSirve ? <FranjaLectura estado={lectura} datos={datosLeidos} leido={leido} valorPremio={valorPremio} alLeer={leer} alRevisar={() => setCapa('leimos')} /> : null}
        </TarjetaDocumento>
        {otroNombre ? <p className="rw-c-pequeno">Pídele al vendedor una factura a nombre de tu empresa. Sin eso no podemos revisar la rifa.</p> : null}
        {yaLeida && leido !== valorPremio ? (
          <div className="rw-c-docs__acciones">
            <Boton compacto onClick={() => router.push('/crear/premio?sigue=1&foco=valor')}>
              Cambiar el premio
            </Boton>
            <Boton compacto variante="secundario" onClick={() => document.getElementById('r10-factura-archivo')?.click()}>
              Subir otra factura
            </Boton>
          </div>
        ) : null}

        <TarjetaDocumento id="r10-serial" icono="etiqueta" {...(celular ? { dibujo: <Trazo nombre="en-vivo" /> } : {})} titulo="Serial del premio" detalle={esMoto ? 'Como están grabados en la moto' : 'Como está grabado en el premio'} alSoltar={(f) => poner('serial', f)}>
          <CampoSerial
            id="r10-numero"
            etiqueta={etiquetaSerial}
            valor={serial.numero}
            {...(esMoto ? { largo: LARGO_CHASIS } : {})}
            marcador={esMoto ? `${LARGO_CHASIS} caracteres` : 'Como sale en la factura'}
            error={errores.numero}
            ayuda={notaDeSerial(l.serialLeido, serial.numero)}
            alCambiar={(v) => ponerSerial({ numero: v.replace(/[^0-9A-Z]/g, '') })}
          />
          {esMoto ? <CampoSerial id="r10-motor" etiqueta="Número de motor" valor={serial.motor} marcador="Como sale en la factura" error={errores.motor} alCambiar={(motor) => ponerSerial({ motor })} /> : null}
          {carga('serial', esMoto ? 'Agregar foto del chasis' : 'Agregar foto del serial', { titulo: esMoto ? 'Foto del chasis' : 'Foto del serial', foto: esMoto ? 'Foto del chasis' : 'Foto del serial', fotoAbierta: variante === 'agregar' })}
        </TarjetaDocumento>

        <TarjetaDocumento id="r10-propiedad" icono="documento" titulo="Prueba de propiedad" detalle={esMoto ? 'Tarjeta de propiedad o certificado, en PDF' : 'Certificado del distribuidor o de tu contador, en PDF'} alSoltar={(f) => poner('propiedad', f)}>
          {carga('propiedad', 'Subir PDF')}
        </TarjetaDocumento>
      </div>
      {celular ? null : <p className="rw-c-pequeno">{sinCortar(PERMITIDOS)}<span className="rw-solo-escritorio"> También puedes arrastrar cada archivo a su tarjeta.</span></p>}
    </AsistentePasos>
  );
}
