'use client';

/** Historial · Documentos en celular, igual que la app (`src/pantallas/historial/documentos.tsx`). */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { formatearFecha, type Documento, type Rifa } from '@clover/datos-rifadores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Boton, Icono, useIdioma } from '@clover/ui-web';
import { descargar } from '@/datos/descargas';
import { useRepositorio } from '@/datos/proveedor';
import { AvisoFlotante } from '@/locales/kit';
import { CERTIFICADO_POR_VENCER } from '../datos-locales';
import { esCertificado, esDeRifas, iconoDocumento, pesoArchivo, porVencer, problemaArchivo, rutaVista, seRevisa, TIPOS_ARCHIVO, visita, type DatosHistorial } from '../historial/datos';
import { TituloApp } from './entrega';
import { FilaRifa, ParesApp, tonoPremio } from './historial';
import { DockApp, EnlaceApp, EstadoApp, FilaApp, GrupoApp, SeccionApp, TarjetaApp } from './piezas';

const nombreDe = (d: Documento) => (esCertificado(d) ? 'Certificado de existencia' : d.nombre);

/** Una línea: lo que dice el servidor, o la fecha si no dice nada. */
export function detalleDocumento(d: Pick<Documento, 'detalle' | 'fecha' | 'vence'>): string {
  const base = d.detalle || (d.fecha ? `Actualizado ${formatearFecha(d.fecha)}` : '');
  return [base, d.vence && !/vence/i.test(base) ? `Vence ${formatearFecha(d.vence)}` : ''].filter(Boolean).join(' · ');
}

export interface Carpeta {
  titulo: string;
  icono: NombreIcono;
  detalle: string;
  /** Cómo se llama uno suelto. */
  suelto: string;
  /** Lo que arma el servidor; lo demás se pide a Soporte. */
  clave?: 'acta_entrega' | 'liquidacion';
  rifas: { id: string; titulo: string; premio: Parameters<typeof FilaRifa>[0]['premio']; detalle: string }[];
}

const cuantos = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** Actas y liquidaciones de lo ya entregado; pólizas y resoluciones, solo de las rifas que las tienen. */
export function carpetasDe(d: Pick<DatosHistorial, 'historial' | 'rifas'>): Carpeta[] {
  const entregadas = d.historial.filter((r) => r.entregado).map((r) => ({ id: r.id, titulo: r.titulo, premio: { categoria: r.titulo, fotosRef: r.fotosRef }, detalle: `Entregado el ${formatearFecha(r.entregado)}` }));
  const de = (dato: (r: Rifa) => string | undefined) =>
    d.rifas.flatMap((r) => {
      const detalle = dato(r);
      return detalle ? [{ id: r.id, titulo: r.titulo, premio: r.premio, detalle }] : [];
    });
  const polizas = de((r) => r.poliza?.numero);
  const resoluciones = de((r) => r.autorizacion);
  const todas: Carpeta[] = [
    { titulo: 'Pólizas', icono: 'poliza', suelto: 'Póliza', detalle: cuantos(polizas.length, 'póliza', 'pólizas'), rifas: polizas },
    { titulo: 'Resoluciones de autorización', icono: 'autorizacion', suelto: 'Resolución', detalle: cuantos(resoluciones.length, 'resolución', 'resoluciones'), rifas: resoluciones },
    { titulo: 'Actas de entrega', icono: 'firma', suelto: 'Acta', clave: 'acta_entrega', detalle: cuantos(entregadas.length, 'acta', 'actas'), rifas: entregadas },
    { titulo: 'Liquidaciones', icono: 'finanzas', suelto: 'Liquidación', clave: 'liquidacion', detalle: cuantos(entregadas.length, 'liquidación', 'liquidaciones'), rifas: entregadas },
  ];
  return todas.filter((c) => c.rifas.length > 0);
}

export function DocumentosHistorial({ d }: { d: DatosHistorial }) {
  const { t } = useIdioma();
  const escena = useRepositorio().origen === 'ejemplo';
  const certificado = d.documentos.find(esCertificado);
  const vence = escena ? CERTIFICADO_POR_VENCER : porVencer(certificado);
  const enRevision = certificado ? seRevisa(certificado) : false;
  const devuelto = certificado?.renovacion?.estado === 'devuelto' ? certificado.renovacion : undefined;
  const deEmpresa = d.documentos.filter((x) => !esDeRifas(x));
  const deRifas = d.documentos.filter(esDeRifas);
  const carpetas = carpetasDe(d);
  const fila = (x: Documento) => {
    const estado = seRevisa(x) ? 'En revisión' : x.estado;
    return <FilaApp key={`${x.id}-${x.rifaId ?? ''}`} icono={iconoDocumento(x)} titulo={nombreDe(x)} detalle={detalleDocumento(x)} etiqueta={[nombreDe(x), detalleDocumento(x), estado].filter(Boolean).join('. ')} href={rutaVista('visor', { doc: x.id })} />;
  };
  return (
    <>
      {enRevision || devuelto || vence ? (
        <TarjetaApp className="rwa-tarjeta--18">
          <div className={`rwa-certificado${enRevision ? '' : ' is-roja'}`}>
            <Icono nombre={enRevision ? 'reloj' : 'alerta'} tamano={24} />
            <div>
              <h2 className="rwa-h3">{t(enRevision ? 'Estamos revisando tu certificado' : devuelto ? 'Manda otra vez tu certificado' : `Tu certificado vence el ${formatearFecha(vence ?? '')}`)}</h2>
              <p className="rwa-pie is-2">{t(enRevision ? 'Mientras tanto sigue vigente el anterior.' : devuelto ? (devuelto.motivo ?? 'El que mandaste no sirvió.') : 'Súbelo de nuevo antes de crear tu próxima rifa.')}</p>
            </div>
          </div>
          {enRevision ? null : <Boton icono="subir" bloque href={rutaVista('subir')} comoEnlace={Link}>{t('Subir el certificado')}</Boton>}
        </TarjetaApp>
      ) : null}
      <SeccionApp arriba={0} titulo="De tu empresa">
        {deEmpresa.length ? <GrupoApp>{deEmpresa.map(fila)}</GrupoApp> : <p className="rwa-pie is-2">{t('Aquí quedan los documentos con los que verificamos tu cuenta.')}</p>}
      </SeccionApp>
      <SeccionApp arriba={0} titulo="De tus rifas">
        {deRifas.length || carpetas.length ? (
          <GrupoApp>
            {deRifas.map(fila)}
            {carpetas.map((c) => (
              <FilaApp key={c.titulo} icono={c.icono} titulo={c.titulo} detalle={c.detalle} href={rutaVista('carpeta', { tipo: c.titulo })} />
            ))}
          </GrupoApp>
        ) : (
          <p className="rwa-pie is-2">{t('Aquí quedan las actas y las liquidaciones de lo que entregues.')}</p>
        )}
        <p className="rwa-pie is-2">{t('Clover revisa cada documento nuevo antes de aceptarlo.')}</p>
      </SeccionApp>
    </>
  );
}

/** Un tipo de documento, rifa por rifa. */
export function CarpetaCelular({ d, tipo }: { d: DatosHistorial; tipo: string }) {
  const c = carpetasDe(d).find((x) => x.titulo === tipo);
  if (!c) return <EstadoApp icono="documento" titulo="Todavía no hay documentos" texto="Los guardamos aquí cuando entregues el premio de tu primera rifa." />;
  return (
    <GrupoApp>
      {c.rifas.map((r, i) => (
        <FilaRifa key={r.id} titulo={r.titulo} detalle={r.detalle} dato={`${c.suelto} · PDF`} premio={r.premio} tono={tonoPremio(i)} href={rutaVista('visor', { doc: `${c.suelto} · ${r.titulo}`, rifa: r.id })} />
      ))}
    </GrupoApp>
  );
}

const RENGLONES = [60, 95, 88, 92, 40, 0, 90, 96, 84, 93, 55, 0, 88, 70] as const;

/** El documento en grande, sobre negro. `nombre` es «Acta · Moto…» cuando viene de una carpeta. */
export function VisorCelular({ d, doc, nombre: pedido, rifaId }: { d: DatosHistorial; doc: Documento | undefined; nombre: string; rifaId: string | undefined }) {
  const { t } = useIdioma();
  const repo = useRepositorio();
  const [aviso, setAviso] = useState('');
  const [bajando, setBajando] = useState(false);
  const carpeta = doc ? undefined : carpetasDe(d).find((c) => pedido.startsWith(`${c.suelto} · `));
  const suya = carpeta?.rifas.find((r) => r.id === rifaId || `${carpeta.suelto} · ${r.titulo}` === pedido);
  const nombre = doc ? nombreDe(doc) : pedido;
  const estado = doc && seRevisa(doc) ? 'En revisión' : doc?.estado;
  const pares = doc
    ? [
        ...(doc.detalle ? [{ rotulo: 'Detalle', valor: doc.detalle }] : []),
        ...(doc.fecha ? [{ rotulo: 'Actualizado', valor: formatearFecha(doc.fecha) }] : []),
        ...(doc.vence ? [{ rotulo: 'Vence', valor: formatearFecha(doc.vence) }] : []),
        ...(estado ? [{ rotulo: 'Estado', valor: estado }] : []),
      ]
    : suya
      ? [{ rotulo: 'Rifa', valor: suya.titulo }, { rotulo: carpeta?.suelto ?? 'Documento', valor: suya.detalle }]
      : [];
  const clave = suya ? carpeta?.clave : undefined;
  const bajar = async () => {
    if (!clave || !suya) return;
    setBajando(true);
    const r = await descargar(repo, { clave, rifaId: suya.id }, () => false);
    setBajando(false);
    setAviso(r.ok ? 'Documento descargado.' : r.mensaje);
  };
  return (
    <>
      <div className="rwa-hojadoc" role="img" aria-label={t(`Dibujo del documento ${nombre}`)}>
        <b>{t(nombre)}</b>
        {RENGLONES.map((ancho, i) => (
          <i key={i} style={{ width: `${ancho}%` }} />
        ))}
      </div>
      {pares.length ? <ParesApp pares={pares} /> : null}
      {clave ? (
        <Boton icono="descargar" variante="secundario" bloque cargando={bajando} onClick={() => void bajar()}>{t('Descargar')}</Boton>
      ) : (
        <>
          <p className="rwa-pie is-2 is-centrado">{t('Si necesitas una copia, pídesela a Soporte.')}</p>
          <Boton variante="secundario" bloque href={rutaVista('escribir', { tema: 'Mis documentos' })} comoEnlace={Link}>{t('Escribir a Soporte')}</Boton>
        </>
      )}
      {doc && esCertificado(doc) && !seRevisa(doc) ? <Boton icono="subir" variante="secundario" bloque href={rutaVista('subir')} comoEnlace={Link}>{t('Subir otra')}</Boton> : null}
      {aviso ? <AvisoFlotante icono="info" texto={t(aviso)} alCerrar={() => setAviso('')} /> : null}
    </>
  );
}

/** Un archivo ya elegido, o el que falta por elegir. */
export function FilaArchivoApp({ listo, nombre, detalle, accion }: { listo?: boolean; nombre: string; detalle: string; accion: { texto: string; alTocar: () => void; etiqueta?: string } }) {
  const { t } = useIdioma();
  return (
    <div className="rwa-tarjeta rwa-archivo">
      <span className={listo ? 'is-listo' : undefined} aria-hidden="true"><Icono nombre={listo ? 'check' : 'documento'} tamano={20} /></span>
      <p aria-live="polite">
        <b className="rwa-fuerte">{t(nombre)}</b>
        <span className="rwa-pie is-2">{t(detalle)}</span>
      </p>
      <EnlaceApp alTocar={accion.alTocar} {...(accion.etiqueta ? { etiqueta: accion.etiqueta } : {})}>{accion.texto}</EnlaceApp>
    </div>
  );
}

export function SubirCertificadoCelular({ doc, muestra }: { doc: Documento | undefined; muestra: boolean }) {
  const { t } = useIdioma();
  const repo = useRepositorio();
  const router = useRouter();
  const entrada = useRef<HTMLInputElement>(null);
  const [elegido, setElegido] = useState<{ nombre: string; bytes: number; archivo?: File } | null>(muestra ? { nombre: 'certificado-diciembre.pdf', bytes: 410 * 1024 } : null);
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const tomar = (f: File | undefined) => {
    if (!f) return;
    const problema = problemaArchivo(f);
    setError(problema ?? '');
    if (!problema) setElegido({ nombre: f.name, bytes: f.size, archivo: f });
  };
  const enviar = async () => {
    if (!elegido || enviando) return;
    setError('');
    setEnviando(true);
    try {
      if (elegido.archivo && repo.origen === 'api') await repo.renovarCertificado(elegido.archivo, elegido.nombre);
      if (doc && repo.origen === 'ejemplo') visita.enRevision.push(doc.id);
      router.replace(rutaVista('revision'));
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'No pudimos enviarlo. Revisa tu conexión y vuelve a intentar.');
      setEnviando(false);
    }
  };
  return (
    <>
      <TituloApp detalle="Debe tener menos de 30 días y verse completo.">Certificado de existencia</TituloApp>
      <input ref={entrada} type="file" hidden accept={TIPOS_ARCHIVO.join(',')} aria-label={t('Elegir el documento')} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; tomar(f); }} />
      <FilaArchivoApp listo={elegido !== null} nombre={elegido?.nombre ?? 'Elige el certificado'} detalle={elegido ? pesoArchivo(elegido.bytes) : 'PDF, JPG o PNG hasta 10 MB'} accion={{ texto: elegido ? 'Cambiar' : 'Elegir', alTocar: () => entrada.current?.click() }} />
      {error ? <p className="rwa-pie is-alerta" role="alert">{t(error)}</p> : null}
      <p className="rwa-pie is-2">{t('Mientras lo revisamos sigue vigente el anterior.')}</p>
      <DockApp>
        <Boton variante="compra" deshabilitado={!elegido} cargando={enviando} onClick={() => void enviar()}>{t('Enviar a revisión')}</Boton>
      </DockApp>
    </>
  );
}

export function RevisionCelular() {
  const { t } = useIdioma();
  return <EstadoApp nivel={1} icono="reloj" titulo="Estamos revisando tu certificado" texto="Te avisamos en menos de 1 día hábil. Tus rifas en venta siguen igual." acciones={<Boton href="/historial?seccion=documentos" comoEnlace={Link}>{t('Volver a documentos')}</Boton>} />;
}
