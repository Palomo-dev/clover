'use client';

/** Historial · Documentos: los de la empresa y los de las rifas; ver uno, subir una versión nueva y su revisión. */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, type DragEvent } from 'react';
import { formatearCantidad, formatearFecha, type Documento } from '@clover/datos-rifadores';
import { Boton, Etiqueta, Icono } from '@clover/ui-web';
import type { NombreIcono } from '@clover/tokens/iconos';
import { descargar } from '@/datos/descargas';
import { useRepositorio } from '@/datos/proveedor';
import { AvisoFlotante, EstadoCentrado, MiniaturaPremio, type TonoMiniatura } from '@/locales/kit';
import { CERTIFICADO_POR_VENCER } from '../datos-locales';
import { archivoDe, esCertificado, esDeRifas, fechasDocumento, iconoDocumento, pesoArchivo, porVencer, problemaArchivo, PROPOSITO, rutaVista, seRevisa, TIPOS_ARCHIVO, visita, type DatosHistorial } from './datos';

/** El certificado y cuándo vence: el de la API si lo trae; en la escena, el marcador. */
function useCertificado(d: DatosHistorial): { doc: Documento | undefined; vence: string | null } {
  const escena = useRepositorio().origen === 'ejemplo';
  const doc = d.documentos.find(esCertificado);
  return { doc, vence: escena ? CERTIFICADO_POR_VENCER : porVencer(doc) };
}

export function AvisoCertificado({ d }: { d: DatosHistorial }) {
  const { doc, vence } = useCertificado(d);
  const enRevision = doc && seRevisa(doc);
  const devuelto = doc?.renovacion?.estado === 'devuelto' ? doc.renovacion : undefined;
  if (!enRevision && !devuelto && !vence) return null;
  return (
    <section className={`rw-tarjeta rw-his-cert${enRevision ? ' rw-his-cert--espera' : ''}`} aria-label="Tu certificado">
      <Icono nombre={enRevision ? 'reloj' : 'alerta'} />
      <div>
        <h2>{enRevision ? 'Estamos revisando tu certificado' : devuelto ? 'Manda otra vez tu certificado' : `Tu certificado vence el ${formatearFecha(vence ?? '')}`}</h2>
        <p>{enRevision ? 'Mientras tanto sigue vigente el anterior.' : devuelto ? (devuelto.motivo ?? 'El que mandaste no sirvió.') : 'Súbelo de nuevo antes de crear tu próxima rifa.'}</p>
      </div>
      {!enRevision && doc && (
        <Boton icono="subir" bloque href={rutaVista('subir', { doc: doc.id })} comoEnlace={Link}>
          Subir el certificado
        </Boton>
      )}
    </section>
  );
}

function FilaDocumento({ doc }: { doc: Documento }) {
  const estado = seRevisa(doc) ? 'En revisión' : doc.estado;
  return (
    <li>
      <Link className="rw-his-fila rw-his-fila--doc" href={rutaVista('visor', { doc: doc.id })}>
        <span className="cl-icono-caja">
          <Icono nombre={iconoDocumento(doc)} />
        </span>
        <span>
          <b>{doc.nombre}</b>
          {doc.detalle ? <small>{doc.detalle}</small> : null}
          <small>{fechasDocumento(doc)}</small>
        </span>
        {estado ? <Etiqueta tono={estado === 'En revisión' ? 'pendiente' : 'exito'}>{estado}</Etiqueta> : null}
        <Icono nombre="adelante" tamano={20} />
      </Link>
    </li>
  );
}

function FilaCarpeta({ icono, titulo, detalle }: { icono: NombreIcono; titulo: string; detalle: string }) {
  return (
    <li>
      <Link className="rw-his-fila rw-his-fila--doc" href={rutaVista('carpeta', { tipo: titulo })}>
        <span className="cl-icono-caja">
          <Icono nombre={icono} />
        </span>
        <span>
          <b>{titulo}</b>
          <small>{detalle}</small>
        </span>
        <Icono nombre="adelante" tamano={20} />
      </Link>
    </li>
  );
}

const cuenta = (n: number, uno: string, varios: string) => `${formatearCantidad(n)} ${n === 1 ? uno : varios}`;

export function SeccionDocumentos({ d }: { d: DatosHistorial }) {
  const { documentos, rifador, rifas } = d;
  const deEmpresa = documentos.filter((x) => !esDeRifas(x));
  const deRifas = documentos.filter(esDeRifas);
  // Solo las que las tienen: con «Verificada por Clover» no hay ni póliza ni resolución.
  const conPoliza = rifas.filter((r) => r.poliza?.numero);
  const conResolucion = rifas.filter((r) => r.autorizacion);
  const poliza = conPoliza[0]?.poliza?.numero;
  const resolucion = conResolucion[0]?.autorizacion;
  return (
    <>
      <section aria-labelledby="his-empresa">
        <h2 className="rw-his-titulo" id="his-empresa">
          De tu empresa
        </h2>
        {deEmpresa.length > 0 ? (
          <ul className="rw-tarjeta rw-his-lista" aria-label="Documentos de tu empresa">
            {deEmpresa.map((x) => (
              <FilaDocumento key={x.id} doc={x} />
            ))}
          </ul>
        ) : (
          <p className="rw-his-nota">Aquí quedan los documentos con los que verificamos tu cuenta.</p>
        )}
      </section>
      <section aria-labelledby="his-de-rifas">
        <h2 className="rw-his-titulo" id="his-de-rifas">
          De tus rifas
        </h2>
        <ul className="rw-tarjeta rw-his-lista" aria-label="Documentos de tus rifas">
          {deRifas.map((x) => (
            <FilaDocumento key={x.id} doc={x} />
          ))}
          {conPoliza.length > 0 && <FilaCarpeta icono="poliza" titulo="Pólizas" detalle={`${cuenta(conPoliza.length, 'póliza', 'pólizas')} · Vigente: ${poliza ?? ''}`} />}
          {conResolucion.length > 0 && <FilaCarpeta icono="autorizacion" titulo="Resoluciones de autorización" detalle={`${cuenta(conResolucion.length, 'resolución', 'resoluciones')} · Última: ${resolucion ?? ''}`} />}
          <FilaCarpeta icono="firma" titulo="Actas de entrega" detalle={cuenta(rifador.premiosEntregados, 'documento', 'documentos')} />
          <FilaCarpeta icono="finanzas" titulo="Liquidaciones" detalle={cuenta(rifador.premiosEntregados, 'documento', 'documentos')} />
        </ul>
        {conResolucion.length === 0 && rifas.length > 0 && <p className="rw-his-nota">Estas rifas no tienen todavía autorización de operador.</p>}
        <p className="rw-his-nota">Clover revisa cada documento nuevo antes de aceptarlo.</p>
      </section>
    </>
  );
}

// ---------------------------------------------------------------- Un tipo de documento, rifa por rifa

const SUELTO: Record<string, string> = { Pólizas: 'Póliza', 'Resoluciones de autorización': 'Resolución', 'Actas de entrega': 'Acta', Liquidaciones: 'Liquidación' };
const TONOS: readonly TonoMiniatura[] = ['trebol', 'tinta', 'pino', 'menta'];

export const TIPO_CARPETA = (tipo: string | null) => (tipo && SUELTO[tipo] ? tipo : 'Actas de entrega');

export function Carpeta({ d, tipo }: { d: DatosHistorial; tipo: string }) {
  const suelto = SUELTO[tipo] ?? 'Documento';
  const filas =
    tipo === 'Pólizas' || tipo === 'Resoluciones de autorización'
      ? d.rifas
          .filter((r) => (tipo === 'Pólizas' ? r.poliza?.numero : r.autorizacion))
          .map((r) => ({ id: r.id, titulo: r.titulo, premio: r.premio, detalle: tipo === 'Pólizas' ? (r.poliza?.numero ?? '') : (r.autorizacion ?? '') }))
      : d.historial.filter((r) => r.entregado).map((r) => ({ id: r.id, titulo: r.titulo, premio: { categoria: r.titulo, fotosRef: r.fotosRef }, detalle: `Entregado el ${formatearFecha(r.entregado)}` }));
  if (filas.length === 0) return <EstadoCentrado nivel={2} icono="documento" titulo="Todavía no hay documentos" texto="Los guardamos aquí cuando entregues el premio de tu primera rifa." />;
  return (
    <div className="rw-his-ancho rw-his-ancho--860">
      <ul className="rw-tarjeta rw-his-lista">
        {filas.map((r, i) => (
          <li key={r.id}>
            <Link className="rw-his-fila" href={rutaVista('visor', { doc: `${suelto} · ${r.titulo}`, rifa: r.id })}>
              <MiniaturaPremio premio={r.premio} tono={TONOS[i % TONOS.length] ?? 'menta'} />
              <span>
                <b>{r.titulo}</b>
                <small>{r.detalle}</small>
                <strong>{suelto} · PDF</strong>
              </span>
              <Icono nombre="adelante" tamano={20} />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------- Ver un documento

/** Un documento: sus datos y cómo bajarlo. No se dibuja uno que no se ha abierto. */
export function Visor({ d, doc, nombre, rifaId }: { d: DatosHistorial; doc: Documento | undefined; nombre: string; rifaId?: string | undefined }) {
  const repo = useRepositorio();
  const [aviso, setAviso] = useState('');
  const [bajando, setBajando] = useState(false);
  // El acta y la liquidación las arma el servidor; lo que subió el rifador se baja de su archivo; lo demás se pide.
  const clave = doc || !rifaId ? undefined : nombre.startsWith('Acta · ') ? ('acta_entrega' as const) : nombre.startsWith('Liquidación · ') ? ('liquidacion' as const) : undefined;
  const archivo = archivoDe(d, doc, nombre, rifaId);
  const bajar = async () => {
    const que = clave && rifaId ? { clave, rifaId } : archivo ? { clave: 'archivo' as const, archivo } : null;
    if (!que) return;
    setBajando(true);
    const r = await descargar(repo, que, () => false);
    setBajando(false);
    setAviso(r.ok ? 'Documento descargado.' : r.mensaje);
  };
  const estado = doc && seRevisa(doc) ? 'En revisión' : doc?.estado;
  const datos: [string, string][] = [];
  if (doc?.fecha) datos.push(['Actualizado', formatearFecha(doc.fecha)]);
  if (doc?.vence) datos.push(['Vence', formatearFecha(doc.vence)]);
  if (estado) datos.push(['Estado', estado]);
  if (doc?.detalle) datos.push(['Detalle', doc.detalle]);
  return (
    <div className="rw-his-visor rw-his-ancho rw-his-ancho--700">
      <section aria-label="Datos del documento">
        <h2 className="rw-his-titulo">{nombre}</h2>
        {datos.length > 0 && (
          <dl className="rw-his-datos">
            {datos.map(([t, v]) => (
              <div key={t}>
                <dt>{t}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        )}
        {clave || archivo ? (
          <Boton icono="descargar" bloque cargando={bajando} onClick={() => void bajar()} aria-label={`Descargar ${nombre}`}>
            Descargar
          </Boton>
        ) : (
          <>
            <p className="rw-his-nota">Si necesitas una copia, pídesela a Soporte.</p>
            <Boton variante="secundario" bloque href={rutaVista('escribir', { tema: 'Mis documentos' })} comoEnlace={Link}>
              Escribir a Soporte
            </Boton>
          </>
        )}
        {doc && !esDeRifas(doc) && !seRevisa(doc) && (repo.origen === 'ejemplo' || esCertificado(doc)) && (
          <Boton variante="secundario" bloque href={rutaVista('subir', { doc: doc.id })} comoEnlace={Link}>
            Subir una versión nueva
          </Boton>
        )}
      </section>
      {aviso && <AvisoFlotante icono="info" texto={aviso} alCerrar={() => setAviso('')} />}
    </div>
  );
}

// ---------------------------------------------------------------- Subir una versión nueva

interface Elegido {
  nombre: string;
  bytes: number;
  archivo?: File;
}

export function SubirDocumento({ doc, muestra }: { doc: Documento | undefined; muestra?: boolean }) {
  const repo = useRepositorio();
  const router = useRouter();
  const entrada = useRef<HTMLInputElement>(null);
  const [encima, setEncima] = useState(false);
  const [elegido, setElegido] = useState<Elegido | null>(muestra ? { nombre: 'certificado-diciembre.pdf', bytes: 410 * 1024 } : null);
  const [error, setError] = useState<string | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  const certificado = !doc || esCertificado(doc);

  const tomar = (f: File | undefined) => {
    if (!f) return;
    const problema = problemaArchivo(f);
    setError(problema);
    if (!problema) setElegido({ nombre: f.name, bytes: f.size, archivo: f });
  };
  const enviar = async () => {
    if (!elegido) return;
    setSubiendo(true);
    setError(null);
    try {
      if (repo.origen === 'api') {
        if (!elegido.archivo) return;
        await repo.renovarCertificado(elegido.archivo, elegido.nombre);
      } else if (elegido.archivo) await repo.subirArchivo(PROPOSITO[doc?.tipo ?? 'certificado_camara'], elegido.archivo, elegido.nombre);
      if (doc && repo.origen === 'ejemplo') visita.enRevision.push(doc.id);
      router.replace(rutaVista('revision', certificado ? {} : { doc: doc?.id ?? '' }));
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'No pudimos subir el archivo. Vuelve a intentar.');
      setSubiendo(false);
    }
  };
  const soltar = {
    onDragOver: (e: DragEvent) => {
      e.preventDefault();
      setEncima(true);
    },
    onDragLeave: () => setEncima(false),
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      setEncima(false);
      tomar(e.dataTransfer.files[0]);
    },
  };
  const abrir = () => entrada.current?.click();
  return (
    <div className="rw-his-ancho rw-his-ancho--700 rw-his-subir" {...soltar}>
      <input
        ref={entrada}
        type="file"
        accept={TIPOS_ARCHIVO.join(',')}
        hidden
        aria-label="Elegir el documento"
        onChange={(e) => {
          tomar(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      {elegido ? (
        <div className="rw-tarjeta rw-his-archivo">
          <span className="cl-icono-caja">
            <Icono nombre="check" />
          </span>
          <p aria-live="polite">
            <b>{elegido.nombre}</b>
            <small>{pesoArchivo(elegido.bytes)}</small>
          </p>
          <button type="button" className="cl-enlace" onClick={abrir} disabled={subiendo}>
            Cambiar
          </button>
        </div>
      ) : (
        <div className={`rw-his-zona${encima ? ' is-encima' : ''}`} role="group" aria-label="Subir el documento">
          <span className="cl-icono-caja">
            <Icono nombre="subir" />
          </span>
          <b className="rw-solo-escritorio">Arrastra el archivo aquí</b>
          <small>PDF, JPG o PNG hasta 10 MB</small>
          <Boton variante="secundario" onClick={abrir}>
            Elegir archivo
          </Boton>
        </div>
      )}
      {error && (
        <p className="cl-campo__error" role="alert">
          <Icono nombre="alerta" tamano={16} />
          {error}
        </p>
      )}
      <p className="rw-his-nota">Mientras lo revisamos sigue vigente el anterior.</p>
      <Boton variante="compra" deshabilitado={!elegido} cargando={subiendo} onClick={() => void enviar()}>
        Enviar a revisión
      </Boton>
    </div>
  );
}

export function EnRevision({ certificado }: { certificado: boolean }) {
  return (
    <EstadoCentrado
      icono="reloj"
      titulo={certificado ? 'Estamos revisando tu certificado' : 'Estamos revisando tu documento'}
      texto="Te avisamos en menos de 1 día hábil. Tus rifas en venta siguen igual."
      acciones={
        <Boton href="/historial?seccion=documentos" comoEnlace={Link}>
          Volver a documentos
        </Boton>
      }
    />
  );
}
