'use client';

/** Reportar en celular, igual que en la app: pantalla completa con el botón pegado abajo. Solo pinta; lo que hace está en `reportar.tsx`. */
import { useRef } from 'react';
import { AreaTexto, Aviso, Campo, Casilla, GrupoOpciones, Opcion } from '@clover/ui-web';
import { Dialogo, Esqueleto, Icono } from '@/locales';
import { Avatar, AvatarGrupo, Nota } from './celular';
import { textoPlano } from './chat';
import { useEstable } from './comunes';

export interface LoReportado {
  titulo: string;
  fecha?: string;
  cita?: string;
  icono?: 'video' | 'perfil';
  quien?: { nombre: string; foto?: string | null; rifador?: boolean };
  grupo?: { nombre: string; foto?: string };
}

export interface PropsReporteCelular {
  lo: LoReportado | null;
  motivos: string[];
  motivo: string;
  setMotivo: (m: string) => void;
  peligro: boolean;
  detalle: string;
  setDetalle: (t: string) => void;
  capturas: { nombre: string; url: string }[];
  alAgregar: (archivos: FileList | null) => void;
  alQuitar: (i: number) => void;
  errorCarga: boolean;
  incluyeMensajes: boolean;
  casilla: string | null;
  marcado: boolean;
  setMarcado: (v: boolean) => void;
  enviando: boolean;
  error: boolean;
  alEnviar: () => void;
  alCerrar: () => void;
}

export function ReporteCelular(p: PropsReporteCelular) {
  const archivo = useRef<HTMLInputElement>(null);
  const cerrar = useEstable(p.alCerrar);
  const { lo } = p;
  return (
    <Dialogo
      abierto
      alCerrar={cerrar}
      titulo="Reportar"
      className="cs-reporte"
      pie={
        <button type="button" className="cl-btn" disabled={!p.motivo || p.enviando} onClick={p.alEnviar}>
          {p.enviando ? 'Enviando…' : 'Enviar reporte'}
        </button>
      }
    >
      <div className="cs-reporte__titulo">
        <h3>¿Qué está mal?</h3>
        <p>No le decimos a nadie que fuiste tú.</p>
      </div>
      <div className="cs-tarjeta cs-reporte__que">
        {lo ? (
          <>
            {lo.quien && <Avatar nombre={lo.quien.nombre} tam={40} foto={lo.quien.foto ?? null} {...(lo.quien.rifador ? { rifador: true } : {})} />}
            {lo.icono === 'video' && (
              <span className="cl-icono-caja">
                <Icono nombre="video" tam={20} />
              </span>
            )}
            {lo.grupo && <AvatarGrupo nombre={lo.grupo.nombre} tam={40} />}
            <div>
              {lo.cita && <blockquote>«{textoPlano(lo.cita)}»</blockquote>}
              <p className={lo.cita ? 'cs-nota' : 'cs-fuerte'}>
                {lo.titulo}
                {lo.fecha && ` · ${lo.fecha}`}
              </p>
            </div>
          </>
        ) : (
          <Esqueleto alto={40} />
        )}
      </div>
      <div className="cs-pila cs-pila--12">
        <GrupoOpciones etiqueta="Elige un motivo" className="cs-motivos">
          {p.motivos.map((m) => (
            <Opcion key={m} seleccionada={p.motivo === m} alElegir={() => p.setMotivo(m)}>
              {m}
            </Opcion>
          ))}
        </GrupoOpciones>
        {p.peligro && <Aviso>Si alguien corre peligro, llama a la línea 123.</Aviso>}
      </div>
      <Campo etiqueta="Cuéntanos más (opcional)" ayuda={p.detalle.length > 0 ? `${p.detalle.length} de 500` : 'Máximo 500 caracteres'}>
        <AreaTexto valor={p.detalle} alCambiar={p.setDetalle} filas={4} maxLength={500} placeholder="Qué pasó, cuándo, cuánto" />
      </Campo>
      <div className="cs-pila cs-pila--8">
        <p className="cs-reporte__capturas-titulo">Agrega hasta 3 capturas</p>
        <div className="cs-reporte__capturas">
          {[0, 1, 2].map((i) => {
            const c = p.capturas[i];
            return c ? (
              <button key={i} type="button" aria-label={`Quitar ${c.nombre}`} style={{ backgroundImage: `url(${c.url})` }} onClick={() => p.alQuitar(i)}>
                <span>
                  <Icono nombre="cerrar" tam={16} />
                </span>
              </button>
            ) : (
              <button key={i} type="button" className={p.errorCarga && i === p.capturas.length ? 'is-error' : undefined} aria-label={`Agregar captura ${i + 1}`} onClick={() => archivo.current?.click()}>
                <Icono nombre="mas" />
              </button>
            );
          })}
        </div>
        <input
          ref={archivo}
          type="file"
          accept="image/jpeg,image/png"
          hidden
          onChange={(e) => {
            p.alAgregar(e.target.files);
            e.target.value = '';
          }}
        />
        {p.errorCarga ? (
          <p className="cs-fallo" role="alert">
            No pudimos subir la imagen. Usa JPG o PNG de hasta 10 MB.
          </p>
        ) : (
          <Nota>{`JPG o PNG.${p.incluyeMensajes ? ' Incluimos este mensaje y los 10 anteriores.' : ''}`}</Nota>
        )}
      </div>
      {p.casilla && (
        <Casilla marcada={p.marcado} alCambiar={p.setMarcado}>
          {p.casilla}
        </Casilla>
      )}
      {p.error && <Aviso tono="alerta">No pudimos enviar el reporte. Lo que escribiste sigue aquí; intenta de nuevo.</Aviso>}
    </Dialogo>
  );
}

export function GraciasCelular({ codigo, ademas, alCerrar }: { codigo: string; ademas: string | null; alCerrar: () => void }) {
  const cerrar = useEstable(alCerrar);
  return (
    <Dialogo
      abierto
      alCerrar={cerrar}
      titulo="Reportar"
      className="cs-reporte cs-reporte--listo"
      pie={
        <button type="button" className="cl-btn" onClick={alCerrar}>
          Listo
        </button>
      }
    >
      <div className="cs-gracias" role="status">
        <span className="cl-icono-caja cl-icono-caja--l" aria-hidden="true">
          <Icono nombre="check-circulo" tam={32} />
        </span>
        <h3>Gracias por avisar</h3>
        <p>Lo revisa una persona del equipo de Clover. Tu reporte es el {codigo}.</p>
        {ademas && <p className="cs-gracias__ademas">{ademas}</p>}
      </div>
    </Dialogo>
  );
}
