'use client';

/** Diálogos del chat: reportar, bloquear, confirmar y antes/después (hojas de la app → diálogo centrado). */
import { useState, type ReactNode } from 'react';
import { Dialogo } from '@/locales/dialogo';
import { Icono } from '@/locales/icono';

export const MOTIVOS_REPORTE = [
  'Pide o envía pagos por fuera de Clover',
  'Comparte datos de contacto',
  'Lenguaje ofensivo o acoso',
  'Se hace pasar por otra persona',
  'Otro motivo',
] as const;

export function DialogoReportar({ alias, alEnviar, alCerrar, alBloquear }: { alias: string; alEnviar: (motivo: string) => Promise<void>; alCerrar: () => void; alBloquear: () => void }) {
  const [motivo, setMotivo] = useState<string>(MOTIVOS_REPORTE[0]);
  const [detalles, setDetalles] = useState('');
  const [paso, setPaso] = useState<'form' | 'enviando' | 'listo' | 'error'>('form');

  if (paso === 'listo') {
    return (
      <Dialogo etiqueta="Recibimos tu reporte" alCerrar={alCerrar}>
        <span className="cl-icono-caja">
          <Icono nombre="check-circulo" />
        </span>
        <h2 className="cl-h3">Recibimos tu reporte</h2>
        <p className="w7-gris">Te avisamos en Mensajes cuando lo revisemos. Si quieres, también puedes bloquear a {alias}.</p>
        <div className="w-dialogo__botones">
          <button className="cl-btn cl-btn--secundario" type="button" onClick={alBloquear}>
            Bloquear a {alias}
          </button>
          <button className="cl-btn" type="button" onClick={alCerrar} data-foco-inicial>
            Listo
          </button>
        </div>
      </Dialogo>
    );
  }

  return (
    <Dialogo etiqueta={`Reportar a ${alias}`} alCerrar={alCerrar}>
      <h2 className="cl-h3">Reportar a {alias}</h2>
      <p className="w7-gris">Cuéntanos qué pasó. El equipo de Clover revisa la conversación; {alias} no sabrá quién la reportó.</p>
      <div className="w7-radios" role="radiogroup" aria-label="Motivo del reporte">
        {MOTIVOS_REPORTE.map((m) => (
          <label key={m} className="cl-casilla w7-radio">
            <input type="radio" name="motivo" checked={motivo === m} onChange={() => setMotivo(m)} />
            <span className="cl-casilla__texto">{m}</span>
          </label>
        ))}
      </div>
      <label className="cl-campo">
        <span className="cl-campo__etiqueta">Detalles (opcional)</span>
        <span className="cl-entrada w7-area">
          <textarea style={{ height: 72 }} placeholder="Escribe lo que pasó" value={detalles} onChange={(e) => setDetalles(e.target.value)} />
        </span>
      </label>
      <p className="w7-fila w7-pie" style={{ alignItems: 'flex-start' }}>
        <Icono nombre="documento" tamano={16} />
        <span>Adjuntamos los últimos 20 mensajes, incluido lo que ocultamos, para que el equipo pueda revisarlo.</span>
      </p>
      {paso === 'error' ? (
        <p className="w7-fila w7-pie" role="alert">
          <Icono nombre="alerta" tamano={16} />
          No se envió. Haz clic para reintentar.
        </p>
      ) : null}
      <div className="w-dialogo__botones">
        <button className="cl-btn cl-btn--secundario" type="button" onClick={alCerrar}>
          Cancelar
        </button>
        <button
          className="cl-btn"
          type="button"
          disabled={!motivo || paso === 'enviando'}
          onClick={async () => {
            setPaso('enviando');
            try {
              await alEnviar(detalles.trim() ? `${motivo}: ${detalles.trim()}` : motivo);
              setPaso('listo');
            } catch {
              setPaso('error');
            }
          }}
        >
          Enviar el reporte
        </button>
      </div>
    </Dialogo>
  );
}

export function DialogoBloquear({ alias, alBloquear, alCerrar }: { alias: string; alBloquear: () => void; alCerrar: () => void }) {
  return (
    <Dialogo etiqueta={`¿Bloquear a ${alias}?`} alCerrar={alCerrar}>
      <h2 className="cl-h3">¿Bloquear a {alias}?</h2>
      <p>No podrá escribirte ni ver tus respuestas en este chat. Sus boletos siguen vigentes y participa en el sorteo igual.</p>
      <div className="w-dialogo__botones">
        <button className="cl-btn cl-btn--secundario" type="button" onClick={alCerrar}>
          Cancelar
        </button>
        <button className="cl-btn" type="button" onClick={alBloquear}>
          Bloquear
        </button>
      </div>
    </Dialogo>
  );
}

/** Confirmación con título, texto, contenido y dos botones (secundario a la izquierda). */
export function DialogoConfirmar({
  titulo,
  texto,
  children,
  confirmar,
  cancelar,
  alConfirmar,
  alCerrar,
  ancho,
}: {
  titulo: string;
  texto?: ReactNode;
  children?: ReactNode;
  confirmar: string;
  cancelar: string;
  alConfirmar: () => void;
  alCerrar: () => void;
  ancho?: number;
}) {
  return (
    <Dialogo etiqueta={titulo} alCerrar={alCerrar} {...(ancho ? { ancho } : {})}>
      <h2 className="cl-h3">{titulo}</h2>
      {texto ? <p>{texto}</p> : null}
      {children}
      <div className="w-dialogo__botones">
        <button className="cl-btn cl-btn--secundario" type="button" onClick={alCerrar}>
          {cancelar}
        </button>
        <button className="cl-btn" type="button" onClick={alConfirmar}>
          {confirmar}
        </button>
      </div>
    </Dialogo>
  );
}

/** Diálogo antes/después (Hoja de confirmación con antes y después de f7). */
export function DialogoAntesDespues({ titulo, antes, despues, alConfirmar, alCerrar }: { titulo: string; antes: string; despues: string; alConfirmar: () => void; alCerrar: () => void }) {
  return (
    <DialogoConfirmar titulo={titulo} confirmar="Sí, cambiar" cancelar="Cancelar" alConfirmar={alConfirmar} alCerrar={alCerrar}>
      <div className="w7-antes-despues">
        <div className="w7-antes">
          <span className="cl-campo__etiqueta" style={{ display: 'block', marginBottom: 4 }}>
            Antes
          </span>
          {antes}
        </div>
        <div className="w7-despues">
          <span className="cl-campo__etiqueta" style={{ display: 'block', marginBottom: 4 }}>
            Después
          </span>
          {despues}
        </div>
      </div>
    </DialogoConfirmar>
  );
}
