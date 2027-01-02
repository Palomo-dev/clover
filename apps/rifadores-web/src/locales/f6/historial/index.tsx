'use client';

/**
 * R18 · Historial y cuenta. Tres pestañas en la dirección (`?seccion=` documentos o soporte; también `?estado=`)
 * y sus páginas de adentro (`?vista=` todas, carpeta, visor, subir, revision, escribir, enviado, caso).
 * Con la API, `boletoGanador` es −1 si no hubo ganador vendido (se muestra `ganadorTexto`, nunca «N.º -1»).
 *
 * Para verla: `?estado=` despues (recién liquidada) · vacio · sin-casos · ayuda (respuesta abierta) · detalle
 * (rifa abierta) · muestra (formularios llenos) · cargando · error.
 */
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { ReactNode } from 'react';
import { Avatar, InsigniaVerificado, Segmentado } from '@clover/ui-web';
import { useMiFoto } from '@/datos/foto-propia';
import { useDatos } from '@/datos/proveedor';
import type { Rifador } from '@clover/datos-rifadores';
import { Cargando, Esqueleto, EstadoErrorCarga, Migas, useCelular, useUltimos } from '@/locales/kit';
import { Marco } from '@/locales/marcos';
import { formatearMesAnio } from '../comunes';
import { MarcoHistorial, QuienApp, RifasHistorial, SelectorHistorial, SiluetaHistorial, TodasCelular } from '../celular/historial';
import { CarpetaCelular, DocumentosHistorial, RevisionCelular, SubirCertificadoCelular, VisorCelular } from '../celular/historial-documentos';
import { EnviadoApp, SoporteHistorial } from '../celular/historial-soporte';
import { ErrorApp, SiluetaApp } from '../celular/piezas';
import { ES_SOPORTE, esCertificado, leerHistorial, VISTAS, type DatosHistorial, type Vista } from './datos';
import { AvisoCertificado, Carpeta, EnRevision, SeccionDocumentos, SubirDocumento, TIPO_CARPETA, Visor } from './documentos';
import { Reputacion, SeccionRifas, TodasLasRifas, VacioRifas } from './rifas';
import { CasoSoporteVista, EscribirSoporte, LadoSoporte, MensajeEnviado, SeccionSoporte } from './soporte';

type Seccion = 'rifas' | 'documentos' | 'soporte';
const SECCIONES = [
  { clave: 'rifas', etiqueta: 'Rifas' },
  { clave: 'documentos', etiqueta: 'Documentos' },
  { clave: 'soporte', etiqueta: 'Soporte' },
] as const;

const RUTA_SECCION: Record<Seccion, string> = { rifas: '/historial', documentos: '/historial?seccion=documentos', soporte: '/historial?seccion=soporte' };

function Identidad({ rifador }: { rifador: Rifador }) {
  const miFoto = useMiFoto(rifador);
  return (
    <div className="rw-his-quien">
      <Avatar nombre={rifador.nombre} {...(miFoto ? { imagen: miFoto } : {})} rifador decorativo />
      <div>
        <p>
          <b>{rifador.nombre}</b>
          {rifador.verificado ? <InsigniaVerificado tamano={16} /> : null}
        </p>
        <small>
          {rifador.nit ? `NIT ${rifador.nit} · ` : ''}En Clover desde {formatearMesAnio(rifador.enCloverDesde)}
        </small>
      </div>
      <Link className="cl-enlace" href="/perfil/publico" aria-label="Ver mi perfil público">
        Ver perfil
      </Link>
    </div>
  );
}

function Esqueletos() {
  return (
    <Cargando etiqueta="Cargando tu historial">
      <div className="rw-his">
        <div className="rw-his__col">
          <div className="rw-esq-fila">
            <span className="cl-esqueleto rw-mini" />
            <div className="rw-esq-pila">
              <Esqueleto forma="bloque" ancho="55%" alto={18} />
              <Esqueleto forma="bloque" ancho="70%" alto={13} />
            </div>
          </div>
          <span className="cl-esqueleto rw-his-esq__pestanas" />
          <span className="cl-esqueleto rw-his-esq__bloque" />
        </div>
        <div className="rw-his__col">
          {[0, 1, 2, 3].map((i) => (
            <div className="rw-esq-fila" key={i}>
              <span className="cl-esqueleto rw-mini" />
              <div className="rw-esq-pila">
                <Esqueleto forma="bloque" ancho="70%" alto={16} />
                <Esqueleto forma="bloque" ancho="45%" alto={13} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </Cargando>
  );
}

export function HistorialCuenta() {
  const celular = useCelular();
  const params = useSearchParams();
  const router = useRouter();
  const ruta = usePathname();
  const estado = params.get('estado') ?? '';
  const pedido = params.get('seccion') ?? estado;
  const pedida = params.get('vista');
  const vista = VISTAS.find((v) => v === pedida) ?? null;
  const seccion: Seccion = pedido === 'documentos' ? 'documentos' : ES_SOPORTE.has(pedido) ? 'soporte' : 'rifas';
  // Al pasar de una vista a otra se vuelve a leer (un caso nuevo o cerrado, un documento subido) sin borrar lo que se ve.
  const carga = useDatos((r) => leerHistorial(r, estado), [estado, vista ?? '']);
  const { datos: ultimos } = useUltimos(carga);
  const d = estado !== 'cargando' ? ultimos : null;

  if (vista && d && celular) return <VistaCelular key={params.toString()} vista={vista} d={d} params={params} muestra={estado === 'muestra'} />;
  if (vista && d) return <PaginaVista key={params.toString()} vista={vista} d={d} params={params} muestra={estado === 'muestra'} />;

  const ir = (s: Seccion) => router.replace(s === 'rifas' ? ruta : `${ruta}?seccion=${s}`, { scroll: false });
  const nuevo = d !== null && d.historial.length === 0 && !d.rifas.some((r) => r.estado === 'En venta');
  const panel = (children: ReactNode) => (
    <div className="rw-his__col" id="his-panel" role="tabpanel" aria-label={SECCIONES.find((s) => s.clave === seccion)?.etiqueta}>
      {children}
    </div>
  );

  if (celular)
    return (
      <MarcoHistorial soporte={seccion === 'soporte'} titulo="Historial y documentos" atras="/perfil">
        {carga.estado === 'error' && !d ? (
          <>
            <SelectorHistorial seccion={seccion} alCambiar={ir} />
            <ErrorApp titulo="No pudimos cargar tu historial" texto="Tus datos están a salvo. Revisa tu conexión y vuelve a intentar." alReintentar={carga.recargar} />
          </>
        ) : (
          <>
            {d ? <QuienApp rifador={d.rifador} /> : <SiluetaHistorial />}
            <SelectorHistorial seccion={seccion} alCambiar={ir} />
            {d ? null : <SiluetaApp etiqueta="Cargando tu historial" bloque={212} seguida filas={4} />}
            {d ? (
              <div className="rwa-panel" id="his-panel" role="tabpanel" aria-label={SECCIONES.find((s) => s.clave === seccion)?.etiqueta}>
                {seccion === 'documentos' ? <DocumentosHistorial d={d} /> : seccion === 'soporte' ? <SoporteHistorial d={d} abrirPrimera={estado === 'ayuda'} /> : <RifasHistorial d={d} abrirPrimera={estado === 'detalle'} />}
              </div>
            ) : null}
          </>
        )}
      </MarcoHistorial>
    );

  return (
    <Marco activo={seccion === 'soporte' ? 'ayuda' : 'historial'} celular={{ titulo: 'Historial y documentos', atras: '/perfil' }}>
      <h1 className="cl-solo-lector">Historial y documentos</h1>
      {carga.estado === 'error' && !d ? (
        <EstadoErrorCarga nivel={2} titulo="No pudimos cargar tu historial" alReintentar={carga.recargar} />
      ) : !d ? (
        <Esqueletos />
      ) : (
        <div className={`rw-his rw-his--${seccion}${nuevo && seccion === 'rifas' ? ' rw-his--vacio' : ''}`}>
          <div className="rw-his__col">
            <Identidad rifador={d.rifador} />
            <Segmentado opciones={SECCIONES} activa={seccion} alCambiar={ir} etiqueta="Secciones del historial" idPanel={() => 'his-panel'} />
            {seccion === 'documentos' ? <AvisoCertificado d={d} /> : seccion === 'soporte' ? <SeccionSoporte d={d} /> : nuevo ? null : <Reputacion rifador={d.rifador} extra={estado === 'despues' ? 1 : 0} />}
          </div>
          {panel(
            seccion === 'documentos' ? (
              <SeccionDocumentos d={d} />
            ) : seccion === 'soporte' ? (
              <LadoSoporte d={d} abrirPrimera={estado === 'ayuda'} />
            ) : nuevo ? (
              <VacioRifas />
            ) : (
              <SeccionRifas d={d} abrirPrimera={estado === 'detalle'} />
            ),
          )}
        </div>
      )}
    </Marco>
  );
}

function PaginaVista({ vista, d, params, muestra }: { vista: Vista; d: DatosHistorial; params: { get(k: string): string | null }; muestra: boolean }) {
  const idDoc = params.get('doc') ?? '';
  const doc = d.documentos.find((x) => x.id === idDoc) ?? (vista === 'subir' && !idDoc ? d.documentos.find(esCertificado) : undefined);
  const nombre = doc?.nombre ?? (idDoc || 'Documento');
  const tipo = TIPO_CARPETA(params.get('tipo'));
  const caso = params.get('caso') ?? '';
  const certificado = !doc || esCertificado(doc);
  const DE: Record<Vista, { seccion: Seccion; miga: string; paso: string; titulo?: string; apoyo?: string; cuerpo: ReactNode }> = {
    todas: { seccion: 'rifas', miga: 'Historial', paso: 'Todas', cuerpo: <TodasLasRifas d={d} /> },
    carpeta: { seccion: 'documentos', miga: 'Documentos', paso: tipo, cuerpo: <Carpeta d={d} tipo={tipo} /> },
    visor: { seccion: 'documentos', miga: 'Documentos', paso: nombre, cuerpo: <Visor d={d} doc={doc} nombre={nombre} rifaId={params.get('rifa') ?? undefined} /> },
    subir: {
      seccion: 'documentos',
      miga: 'Documentos',
      paso: certificado ? 'Subir el certificado' : 'Subir una versión nueva',
      titulo: doc?.nombre ?? 'Certificado de existencia',
      apoyo: certificado ? 'Debe tener menos de 30 días y verse completo.' : 'Debe verse completo y legible.',
      cuerpo: <SubirDocumento doc={doc} muestra={muestra} />,
    },
    revision: { seccion: 'documentos', miga: '', paso: 'En revisión', cuerpo: <EnRevision certificado={!idDoc} /> },
    escribir: { seccion: 'soporte', miga: 'Ayuda', paso: 'Escribir a Soporte', titulo: 'Escríbele a Soporte', cuerpo: <EscribirSoporte d={d} muestra={muestra} /> },
    enviado: { seccion: 'soporte', miga: '', paso: 'Mensaje enviado', cuerpo: <MensajeEnviado caso={caso} casos={d.casos} /> },
    caso: { seccion: 'soporte', miga: 'Ayuda', paso: caso ? `Caso ${caso}` : 'Tu caso', cuerpo: <CasoSoporteVista d={d} id={caso} /> },
  };
  const p = DE[vista];
  const atras = RUTA_SECCION[p.seccion];
  return (
    <Marco activo={p.seccion === 'soporte' ? 'ayuda' : 'historial'} celular={{ titulo: p.paso, atras }} {...(vista === 'caso' ? { pie: false, sinBarra: 'celular' as const } : {})}>
      {p.miga ? (
        <div className="rw-solo-escritorio">
          <Migas pasos={[{ texto: p.miga, href: atras }, { texto: p.paso }]} />
        </div>
      ) : null}
      {p.titulo ? (
        <div className="rw-encabezado">
          <div className="rw-encabezado__texto">
            <h1>{p.titulo}</h1>
            {p.apoyo ? <p>{p.apoyo}</p> : null}
          </div>
        </div>
      ) : p.miga ? (
        <h1 className="cl-solo-lector">{p.paso}</h1>
      ) : null}
      {p.cuerpo}
    </Marco>
  );
}

/** Cada página de adentro en celular, con la cabecera que lleva en la app. */
function VistaCelular({ vista, d, params, muestra }: { vista: Vista; d: DatosHistorial; params: { get(k: string): string | null }; muestra: boolean }) {
  const idDoc = params.get('doc') ?? '';
  const doc = d.documentos.find((x) => x.id === idDoc);
  const tipo = TIPO_CARPETA(params.get('tipo'));
  const caso = params.get('caso') ?? '';
  switch (vista) {
    case 'todas':
      return <MarcoHistorial titulo="Rifas anteriores" atras={RUTA_SECCION.rifas}><TodasCelular d={d} /></MarcoHistorial>;
    case 'carpeta':
      return <MarcoHistorial titulo={tipo} atras={RUTA_SECCION.documentos}><CarpetaCelular d={d} tipo={tipo} /></MarcoHistorial>;
    case 'visor':
      return <MarcoHistorial noche titulo={doc ? (esCertificado(doc) ? 'Certificado de existencia' : doc.nombre) : idDoc || 'Documento'} atras={RUTA_SECCION.documentos}><VisorCelular d={d} doc={doc} nombre={idDoc || 'Documento'} rifaId={params.get('rifa') ?? undefined} /></MarcoHistorial>;
    case 'subir':
      return <MarcoHistorial atras={RUTA_SECCION.documentos}><SubirCertificadoCelular doc={doc ?? d.documentos.find(esCertificado)} muestra={muestra} /></MarcoHistorial>;
    case 'revision':
      return <MarcoHistorial atras={RUTA_SECCION.documentos}><RevisionCelular /></MarcoHistorial>;
    case 'escribir':
      return <EscribirSoporte d={d} muestra={muestra} pedido={params.get('tema')} />;
    case 'enviado':
      return <MarcoHistorial soporte atras={RUTA_SECCION.soporte}><EnviadoApp caso={caso} casos={d.casos} /></MarcoHistorial>;
    case 'caso':
      return <CasoSoporteVista d={d} id={caso} />;
  }
}
