'use client';

/** Reportar y bloquear a una persona, y comparar un texto antes y después. */
import { useState } from 'react';
import { AreaTexto, Boton, Campo, Icono } from '@clover/ui-web';
import { sinCortar } from '@/locales/f5/comun';
import { Dialogo } from '@/locales/kit';
import { Confirmar, Radios, useEstable } from './comun';

export const MOTIVOS_REPORTE = ['Me pide pagar o cobrar por fuera', 'Me ofende o me amenaza', 'Se hace pasar por otra persona', 'Es menor de edad', 'Otra cosa'] as const;

/** Al enviarlo llama a `alListo`: la conversación muestra que lo recibimos. */
export function DialogoReportar({ alias, grupo, pregunta, alEnviar, alCerrar, alListo }: { alias: string; grupo?: boolean; pregunta?: boolean; alEnviar: (motivo: string) => Promise<void>; alCerrar: () => void; alListo: () => void }) {
  const [motivo, setMotivo] = useState<string>(MOTIVOS_REPORTE[0]);
  const [detalles, setDetalles] = useState('');
  const [paso, setPaso] = useState<'form' | 'enviando' | 'error'>('form');
  const cerrar = useEstable(alCerrar);
  const enviar = async () => {
    setPaso('enviando');
    try {
      await alEnviar(detalles.trim() ? `${motivo}: ${detalles.trim()}` : motivo);
      alListo();
    } catch {
      setPaso('error');
    }
  };
  return (
    <Dialogo
      abierto
      alCerrar={cerrar}
      titulo={`¿Qué pasó ${grupo ? 'en' : 'con'} ${alias}?`}
      pie={
        <Boton cargando={paso === 'enviando'} onClick={enviar}>
          Enviar el reporte
        </Boton>
      }
    >
      <Radios etiqueta="Motivo del reporte" valor={motivo} alCambiar={setMotivo} opciones={MOTIVOS_REPORTE.map((m) => ({ valor: m, texto: m }))} />
      <Campo etiqueta="Detalles" opcional className="rw-m-detalles">
        <AreaTexto valor={detalles} alCambiar={setDetalles} filas={2} maxLength={500} placeholder="Escribe lo que pasó" />
      </Campo>
      <p className="rw-m-apoyo">
        {pregunta ? 'Clover recibe esta pregunta.' : 'Clover recibe los últimos 20 mensajes, con lo que ocultamos.'} {grupo ? 'El grupo' : alias} no se entera.
      </p>
      {paso === 'error' ? (
        <p className="rw-m-fallo" role="alert">
          <Icono nombre="alerta" tamano={20} />
          No pudimos enviar tu reporte. Inténtalo de nuevo.
        </p>
      ) : null}
    </Dialogo>
  );
}

export function DialogoBloquear({ alias, alBloquear, alCerrar, ocupado }: { alias: string; alBloquear: () => void; alCerrar: () => void; ocupado?: boolean }) {
  return (
    <Confirmar
      titulo={`¿Bloquear a ${alias}?`}
      texto="No podrá escribirte. Sus boletos siguen vigentes y participa en el sorteo igual."
      si="Bloquear"
      peligro
      {...(ocupado ? { ocupado } : {})}
      alSi={alBloquear}
      alNo={alCerrar}
    />
  );
}

/** «Ahora dice» y «Va a decir», en dos bloques. */
export function AntesDespues({ antes, despues, etiquetas = ['Ahora dice', 'Va a decir'] }: { antes: string; despues: string; etiquetas?: [string, string] }) {
  return (
    <div className="rw-m-cambio">
      <div>
        <b>{etiquetas[0]}</b>
        <p>{sinCortar(antes)}</p>
      </div>
      <div className="is-nuevo">
        <b>{etiquetas[1]}</b>
        <p>{sinCortar(despues)}</p>
      </div>
    </div>
  );
}
