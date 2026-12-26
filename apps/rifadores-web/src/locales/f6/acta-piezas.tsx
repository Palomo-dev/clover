'use client';

/**
 * Piezas del acta de entrega: las fotos (cámara, archivo o celular), la firma con el mouse o el dedo, la otra forma de
 * firmar y el borrador, que se guarda en este navegador mientras se llena.
 */
import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { LIMITES_ARCHIVO, validarArchivo, type PropositoArchivo } from '@clover/datos-rifadores';
import { Boton, BotonIcono, Campo, CodigoVerificacion, Icono, QrMarcador } from '@clover/ui-web';
import type { NombreIcono } from '@clover/tokens/iconos';
import { useRepositorio } from '@/datos/proveedor';
import { Dialogo, horaAhora } from '@/locales/kit';
import { Fila, Filas } from './piezas-sorteo';

// ---------------------------------------------------------------- borrador

export interface ArchivoActa {
  nombre: string;
  hora: string;
  peso?: string;
  /** Referencia que dio la subida. */
  referencia?: string;
  /** Miniatura chica en `data:`; los PDF no traen. */
  mini?: string;
}

export interface FirmaActa {
  hora: string;
  /** Trazos en una caja de 576×220. Sin trazos: confirmó con el código de su celular. */
  trazos: string[];
}

export type ClaveFoto = 'premio' | 'ganador' | 'tarjeta';
export type ClaveFirma = 'entrega' | 'recibe';

export interface Borrador {
  permisoFotos: boolean;
  permisoPerfil: boolean;
  fotos: Partial<Record<ClaveFoto, ArchivoActa | undefined>>;
  firmas: Partial<Record<ClaveFirma, FirmaActa>>;
  declaro: boolean;
  declaracionGanador?: ArchivoActa | undefined;
  /** Con la API: el código que le llegó a quien ganó y si se vio su cédula original. */
  codigo?: string;
  cedulaVista?: boolean;
  guardado?: string;
}

export const BORRADOR_VACIO: Borrador = { permisoFotos: false, permisoPerfil: false, fotos: {}, firmas: {}, declaro: false };

const clave = (rifaId: string) => `clover-rifadores-acta-${rifaId}`;

function leerBorrador(rifaId: string): Borrador | null {
  try {
    const t = sessionStorage.getItem(clave(rifaId));
    return t ? { ...BORRADOR_VACIO, ...(JSON.parse(t) as Borrador) } : null;
  } catch {
    return null;
  }
}

/** El acta a medio llenar: cada cambio queda guardado en este navegador hasta que se registra la entrega. */
export function useBorrador(rifaId: string, inicial?: Borrador) {
  const [b, setB] = useState<Borrador>(() => inicial ?? leerBorrador(rifaId) ?? BORRADOR_VACIO);
  const cambiar = useCallback(
    (cambio: Partial<Borrador> | ((x: Borrador) => Partial<Borrador>)) =>
      setB((x) => {
        const nuevo = { ...x, ...(typeof cambio === 'function' ? cambio(x) : cambio), guardado: horaAhora() };
        try {
          sessionStorage.setItem(clave(rifaId), JSON.stringify(nuevo));
        } catch {
          /* sin espacio o en modo privado: el acta sigue en la pantalla */
        }
        return nuevo;
      }),
    [rifaId],
  );
  const borrar = useCallback(() => {
    try {
      sessionStorage.removeItem(clave(rifaId));
    } catch {
      /* nada que borrar */
    }
  }, [rifaId]);
  return { b, cambiar, borrar };
}

// ---------------------------------------------------------------- archivos

const ACEPTA: Record<string, string> = { PDF: 'application/pdf,.pdf', JPG: 'image/jpeg', PNG: 'image/png', WEBP: 'image/webp' };

export function aceptaDe(propositos: readonly PropositoArchivo[]): string {
  return [...new Set(propositos.flatMap((p) => LIMITES_ARCHIVO[p].tipos.map((t) => ACEPTA[t] ?? '')))].filter(Boolean).join(',');
}

export function pesoLegible(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

async function miniatura(archivo: File): Promise<string | undefined> {
  if (!archivo.type.startsWith('image/') || typeof createImageBitmap !== 'function') return undefined;
  try {
    const imagen = await createImageBitmap(archivo);
    const lado = Math.min(imagen.width, imagen.height);
    const lienzo = document.createElement('canvas');
    lienzo.width = 192;
    lienzo.height = 192;
    lienzo.getContext('2d')?.drawImage(imagen, (imagen.width - lado) / 2, (imagen.height - lado) / 2, lado, lado, 0, 0, 192, 192);
    return lienzo.toDataURL('image/jpeg', 0.8);
  } catch {
    return undefined;
  }
}

/** Revisa el archivo con las reglas de la API, lo sube y devuelve lo que se guarda en el acta. Lanza el mensaje del problema. */
export function useSubir() {
  const repo = useRepositorio();
  return useCallback(
    async (archivo: File, propositos: readonly PropositoArchivo[]): Promise<ArchivoActa> => {
      const datos = { nombre: archivo.name, tipo: archivo.type, tamano: archivo.size };
      const revisados = propositos.map((p) => ({ p, problema: validarArchivo(p, datos) }));
      const sirve = revisados.find((r) => !r.problema);
      if (!sirve) {
        const ultimo = revisados.find((r) => r.problema?.codigo !== 'TIPO_NO_PERMITIDO') ?? revisados[0];
        throw new Error(propositos.length > 1 && ultimo?.problema?.codigo === 'TIPO_NO_PERMITIDO' ? 'Este archivo no es una foto ni un PDF. Sube un JPG, PNG o PDF.' : (ultimo?.problema?.mensaje ?? 'No pudimos leer este archivo.'));
      }
      const mini = await miniatura(archivo);
      const subido = await repo.subirArchivo(sirve.p, archivo, archivo.name);
      return { nombre: archivo.name, peso: pesoLegible(archivo.size), hora: horaAhora(), referencia: subido.referencia, ...(mini ? { mini } : {}) };
    },
    [repo],
  );
}

/** Un botón que abre el selector de archivos y sube el PDF. */
export function SubirPdf({ etiqueta, proposito, archivo, alCambiar }: { etiqueta: string; proposito: PropositoArchivo; archivo?: ArchivoActa | undefined; alCambiar: (a: ArchivoActa | undefined) => void }) {
  const subir = useSubir();
  const entrada = useRef<HTMLInputElement>(null);
  const [error, setError] = useState('');
  const [subiendo, setSubiendo] = useState(false);
  const elegir = async (f: File | undefined) => {
    if (!f) return;
    setError('');
    setSubiendo(true);
    try {
      alCambiar(await subir(f, [proposito]));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos subir el archivo.');
    } finally {
      setSubiendo(false);
      if (entrada.current) entrada.current.value = '';
    }
  };
  return (
    <div
      className="rw-subir-pdf"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void elegir(e.dataTransfer.files[0]);
      }}
    >
      <input ref={entrada} type="file" hidden accept={aceptaDe([proposito])} aria-label={etiqueta} onChange={(e) => void elegir(e.target.files?.[0])} />
      {archivo ? (
        <p className="rw-listo">
          <Icono nombre="check" tamano={20} />
          <span>
            {archivo.nombre}
            {archivo.peso ? <small>{archivo.peso}</small> : null}
          </span>
        </p>
      ) : null}
      <div className="rw-subir-pdf__botones">
        <Boton variante="secundario" compacto icono="subir" cargando={subiendo} onClick={() => entrada.current?.click()}>
          {archivo ? 'Cambiar el PDF' : 'Subir el PDF'}
        </Boton>
        {archivo ? (
          <Boton variante="texto" compacto onClick={() => alCambiar(undefined)}>
            Quitar
          </Boton>
        ) : null}
      </div>
      {error ? (
        <p className="rw-error" role="alert">
          <Icono nombre="alerta" tamano={16} />
          {error}
        </p>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------- fotos

/** Una foto del acta: vacía invita a agregarla; lista, muestra la miniatura y «Repetir». */
export function FilaFoto({ titulo, apoyo, foto, icono, error, alAbrir }: { titulo: string; apoyo: string; foto?: ArchivoActa | undefined; icono: NombreIcono; error?: string | undefined; alAbrir: () => void }) {
  return (
    <div className="rw-foto-fila">
      <span className={`rw-foto-fila__mini${foto ? ' is-lista' : ''}`} aria-hidden="true">
        {foto?.mini ? (
          // eslint-disable-next-line @next/next/no-img-element -- miniatura local en data:
          <img src={foto.mini} alt="" />
        ) : (
          <Icono nombre={foto ? icono : 'camara'} />
        )}
      </span>
      <div>
        <b>{titulo}</b>
        <small>{foto ? `${foto.nombre} · ${foto.hora}` : apoyo}</small>
        {error ? (
          <p className="rw-error">
            <Icono nombre="alerta" tamano={16} />
            {error}
          </p>
        ) : null}
      </div>
      {foto ? (
        <button type="button" className="cl-enlace" aria-label={`Repetir: ${titulo}`} onClick={alAbrir}>
          Repetir
        </button>
      ) : (
        <BotonIcono icono="mas" etiqueta={`Agregar: ${titulo}`} onClick={alAbrir} />
      )}
    </div>
  );
}

export function DialogoFoto({
  abierto,
  alCerrar,
  titulo,
  ayuda,
  propositos,
  foto,
  alCambiar,
}: {
  abierto: boolean;
  alCerrar: () => void;
  titulo: string;
  ayuda: string;
  propositos: readonly PropositoArchivo[];
  foto?: ArchivoActa | undefined;
  alCambiar: (a: ArchivoActa | undefined) => void;
}) {
  const subir = useSubir();
  const archivos = useRef<HTMLInputElement>(null);
  const camara = useRef<HTMLInputElement>(null);
  const [vista, setVista] = useState<'opciones' | 'camara' | 'qr'>('opciones');
  const [error, setError] = useState('');
  const [subiendo, setSubiendo] = useState(false);
  const conPdf = propositos.includes('acta_entrega');
  // El documento del acta va en PDF: ahí no sirve la cámara. El código para seguir en el celular es de la escena.
  const soloPdf = conPdf && propositos.length === 1;
  const escena = useRepositorio().origen === 'ejemplo';
  const cerrar = useCallback(() => {
    setVista('opciones');
    setError('');
    alCerrar();
  }, [alCerrar]);
  const elegir = async (f: File | undefined) => {
    if (!f) return;
    setError('');
    setSubiendo(true);
    try {
      alCambiar(await subir(f, propositos));
      cerrar();
    } catch (e) {
      setVista('opciones');
      setError(e instanceof Error ? e.message : 'No pudimos subir la foto. Inténtalo de nuevo.');
    } finally {
      setSubiendo(false);
    }
  };
  const abrirCamara = () => {
    // En el celular se abre la cámara del sistema; en el computador, la del navegador.
    if (window.matchMedia?.('(pointer: coarse)').matches) camara.current?.click();
    else setVista('camara');
  };
  return (
    <Dialogo abierto={abierto} alCerrar={cerrar} titulo={titulo} ancho={vista === 'camara' ? 680 : 520}>
      <input ref={archivos} type="file" hidden accept={aceptaDe(propositos)} aria-label={`Archivo: ${titulo}`} onChange={(e) => void elegir(e.target.files?.[0])} />
      <input ref={camara} type="file" hidden accept="image/*" capture="environment" aria-label={`Cámara: ${titulo}`} onChange={(e) => void elegir(e.target.files?.[0])} />
      {vista === 'camara' ? (
        <Camara subiendo={subiendo} nombre={`${titulo.toLowerCase().replace(/[^a-z]+/g, '-')}.jpg`} alTomar={(f) => void elegir(f)} alVolver={() => setVista('opciones')} />
      ) : vista === 'qr' ? (
        <>
          <p className="rw-nota">Escanea el código con tu celular y toma la foto allá. Aparece aquí cuando termine de subir.</p>
          <div className="rw-codigo-qr">
            <QrMarcador etiqueta="Código para tomar la foto con tu celular" />
          </div>
          <Boton variante="secundario" bloque onClick={() => setVista('opciones')}>
            Elegir otra forma
          </Boton>
        </>
      ) : (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            void elegir(e.dataTransfer.files[0]);
          }}
        >
          <p className="rw-nota">{ayuda}</p>
          <Filas className="rw-filas--gris rw-aire-12">
            {soloPdf ? null : <Fila
              icono="camara"
              titulo={
                <>
                  <span className="rw-solo-escritorio">Usar la cámara de este computador</span>
                  <span className="rw-solo-celular">Tomar la foto</span>
                </>
              }
              alPresionar={abrirCamara}
            />}
            <Fila icono="subir" titulo={subiendo ? 'Subiendo…' : 'Subir un archivo'} detalle={soloPdf ? 'PDF, hasta 10 MB' : conPdf ? 'JPG, PNG o PDF, hasta 10 MB' : 'JPG o PNG, hasta 10 MB'} alPresionar={() => archivos.current?.click()} />
            {escena ? (
              <div className="rw-solo-escritorio">
                <Fila icono="qr" titulo="Tomarla con el celular" detalle="Escanea un código y sube directo" alPresionar={() => setVista('qr')} />
              </div>
            ) : null}
            {foto ? (
              <Fila
                icono="eliminar"
                titulo={soloPdf ? 'Quitar el archivo' : 'Quitar la foto'}
                alPresionar={() => {
                  alCambiar(undefined);
                  cerrar();
                }}
              />
            ) : null}
          </Filas>
          {error ? (
            <p className="rw-error" role="alert">
              <Icono nombre="alerta" tamano={16} />
              {error}
            </p>
          ) : null}
        </div>
      )}
    </Dialogo>
  );
}

export function Camara({ nombre, subiendo, alTomar, alVolver }: { nombre: string; subiendo: boolean; alTomar: (f: File) => void; alVolver: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [estado, setEstado] = useState<'abriendo' | 'lista' | 'negada'>('abriendo');
  useEffect(() => {
    let flujo: MediaStream | null = null;
    let vivo = true;
    const pedir = navigator.mediaDevices?.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 } } }) ?? Promise.reject(new Error('sin cámara'));
    pedir.then(
      (f) => {
        flujo = f;
        if (!vivo) {
          f.getTracks().forEach((t) => t.stop());
          return;
        }
        if (video.current) video.current.srcObject = f;
        setEstado('lista');
      },
      () => vivo && setEstado('negada'),
    );
    return () => {
      vivo = false;
      flujo?.getTracks().forEach((t) => t.stop());
    };
  }, []);
  const tomar = () => {
    const v = video.current;
    if (!v?.videoWidth) return;
    const lienzo = document.createElement('canvas');
    lienzo.width = v.videoWidth;
    lienzo.height = v.videoHeight;
    lienzo.getContext('2d')?.drawImage(v, 0, 0);
    lienzo.toBlob((b) => b && alTomar(new File([b], nombre, { type: 'image/jpeg' })), 'image/jpeg', 0.9);
  };
  if (estado === 'negada') {
    return (
      <>
        <p role="alert">Clover no puede usar tu cámara. Actívala en los permisos del navegador o elige otra forma.</p>
        <div className="rw-fila-botones">
          <Boton variante="secundario" onClick={alVolver}>
            Elegir otra forma
          </Boton>
        </div>
      </>
    );
  }
  return (
    <>
      <video ref={video} className="rw-camara" autoPlay playsInline muted aria-label="Lo que ve tu cámara" />
      <div className="rw-fila-botones">
        <Boton variante="secundario" onClick={alVolver}>
          Volver
        </Boton>
        <Boton icono="camara" cargando={subiendo} deshabilitado={estado !== 'lista'} onClick={tomar}>
          Tomar la foto
        </Boton>
      </div>
    </>
  );
}

// ---------------------------------------------------------------- firmas

const FIRMA_ANCHO = 576;
const FIRMA_ALTO = 220;

/** La firma dibujada como imagen PNG, que es lo que recibe el servidor. */
export function firmaComoImagen(trazos: readonly string[]): Promise<Blob> {
  const lienzo = document.createElement('canvas');
  lienzo.width = FIRMA_ANCHO;
  lienzo.height = FIRMA_ALTO;
  const c = lienzo.getContext('2d');
  if (c) {
    c.fillStyle = 'white';
    c.fillRect(0, 0, FIRMA_ANCHO, FIRMA_ALTO);
    c.lineWidth = 3;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (const d of trazos) c.stroke(new Path2D(d));
  }
  return new Promise((listo, falla) => lienzo.toBlob((b) => (b ? listo(b) : falla(new Error('No pudimos guardar la firma. Vuelve a firmar.'))), 'image/png'));
}

export function TrazoFirma({ trazos, className }: { trazos: readonly string[]; className?: string }) {
  return (
    <svg className={`rw-trazo${className ? ` ${className}` : ''}`} viewBox={`0 0 ${FIRMA_ANCHO} ${FIRMA_ALTO}`} preserveAspectRatio="xMinYMid meet" aria-hidden="true">
      {trazos.map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
}

export function TarjetaFirma({ nombre, papel, firma, fecha, error, alFirmar }: { nombre: string; papel: string; firma?: FirmaActa | undefined; fecha: string; error?: string | undefined; alFirmar?: () => void }) {
  return (
    <section className="rw-firma" aria-label={`Firma de ${nombre}`}>
      <div className="rw-firma__cabeza">
        <div>
          <b>{nombre}</b>
          <small>{papel}</small>
        </div>
        {!alFirmar ? null : firma ? (
          <button type="button" className="cl-enlace" aria-label={`Repetir la firma de ${nombre}`} onClick={alFirmar}>
            Repetir
          </button>
        ) : (
          <Boton compacto aria-label={`Firmar: ${nombre}`} onClick={alFirmar}>
            Firmar
          </Boton>
        )}
      </div>
      {firma ? (
        <>
          {firma.trazos.length ? <TrazoFirma trazos={firma.trazos} /> : null}
          <small>
            {firma.trazos.length ? 'Firmado' : 'Confirmó con el código de su celular'} {fecha} · {firma.hora}
          </small>
        </>
      ) : null}
      {error ? (
        <p className="rw-error">
          <Icono nombre="alerta" tamano={16} />
          {error}
        </p>
      ) : null}
    </section>
  );
}

export function DialogoFirma({ abierto, alCerrar, nombre, conCodigo, alGuardar }: { abierto: boolean; alCerrar: () => void; nombre: string; /** Quien recibe puede confirmar con un código. */ conCodigo: boolean; alGuardar: (f: FirmaActa) => void }) {
  const [trazos, setTrazos] = useState<string[]>([]);
  const [vista, setVista] = useState<'firma' | 'otra' | 'codigo'>('firma');
  const [codigo, setCodigo] = useState('');
  const escena = useRepositorio().origen === 'ejemplo';
  const papel = useRef<SVGSVGElement>(null);
  const dibujando = useRef(false);
  const corto = nombre.trim().split(/\s+/)[0] ?? nombre;

  const cerrar = useCallback(() => {
    setTrazos([]);
    setVista('firma');
    setCodigo('');
    alCerrar();
  }, [alCerrar]);
  const guardar = (t: string[]) => {
    alGuardar({ hora: horaAhora(), trazos: t });
    cerrar();
  };
  const punto = (e: PointerEvent<SVGSVGElement>) => {
    const r = papel.current?.getBoundingClientRect();
    if (!r?.width) return '0 0';
    return `${(((e.clientX - r.left) / r.width) * FIRMA_ANCHO).toFixed(1)} ${(((e.clientY - r.top) / r.height) * FIRMA_ALTO).toFixed(1)}`;
  };

  let cuerpo: ReactNode;
  let pie: ReactNode;
  if (vista === 'firma') {
    pie = (
      <>
        <Boton variante="secundario" onClick={cerrar}>
          Cancelar
        </Boton>
        <Boton variante="compra" deshabilitado={!trazos.length} onClick={() => guardar(trazos)}>
          Usar esta firma
        </Boton>
      </>
    );
    cuerpo = (
      <>
        <div className="rw-papel">
          <svg
            ref={papel}
            viewBox={`0 0 ${FIRMA_ANCHO} ${FIRMA_ALTO}`}
            preserveAspectRatio="none"
            role="img"
            aria-label={trazos.length ? 'Espacio para firmar. Ya hay una firma.' : 'Espacio para firmar con el mouse o el dedo.'}
            onPointerDown={(e) => {
              dibujando.current = true;
              e.currentTarget.setPointerCapture?.(e.pointerId);
              const p = punto(e);
              setTrazos((t) => [...t, `M${p} L${p}`]);
            }}
            onPointerMove={(e) => {
              if (!dibujando.current) return;
              const p = punto(e);
              setTrazos((t) => [...t.slice(0, -1), `${t[t.length - 1] ?? `M${p}`} L${p}`]);
            }}
            onPointerUp={() => (dibujando.current = false)}
            onPointerCancel={() => (dibujando.current = false)}
          >
            {trazos.map((d, i) => (
              <path key={i} d={d} />
            ))}
          </svg>
          <p>Firma sobre la línea con el mouse o el dedo</p>
        </div>
        <div className="rw-papel__enlaces">
          <button type="button" className="cl-enlace" disabled={!trazos.length} onClick={() => setTrazos([])}>
            Borrar
          </button>
          {conCodigo ? (
            <button type="button" className="cl-enlace" onClick={() => setVista('otra')}>
              No puede firmar aquí
            </button>
          ) : null}
        </div>
      </>
    );
  } else {
    pie =
      vista === 'otra' ? (
        <>
          <Boton variante="secundario" onClick={() => setVista('firma')}>
            Volver a la firma
          </Boton>
          <Boton deshabilitado={!escena} onClick={() => setVista('codigo')}>
            Enviar el código
          </Boton>
        </>
      ) : (
        <>
          <Boton variante="secundario" onClick={() => setVista('firma')}>
            Volver a la firma
          </Boton>
          <Boton deshabilitado={codigo.length < 6} onClick={() => guardar([])}>
            Confirmar
          </Boton>
        </>
      );
    cuerpo =
      vista === 'otra' ? (
        <>
          <p>Le enviamos a {corto} un código a su celular. Al dictártelo, confirma que recibió el premio.</p>
          {escena ? null : <p className="rw-nota rw-aire-12">Todavía no podemos enviar códigos. Por ahora, firma en esta pantalla o en el celular.</p>}
        </>
      ) : (
        <Campo como="grupo" etiqueta={`Código que recibió ${corto}`} ayuda="Seis números. Pídele que te los dicte.">
          <CodigoVerificacion valor={codigo} alCambiar={setCodigo} />
        </Campo>
      );
  }
  return (
    <Dialogo abierto={abierto} alCerrar={cerrar} titulo={vista === 'firma' ? `Firma de ${nombre}` : 'Otra forma de firmar'} ancho={vista === 'firma' ? 680 : 520} pie={pie}>
      {cuerpo}
    </Dialogo>
  );
}
