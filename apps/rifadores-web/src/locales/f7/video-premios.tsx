'use client';

/**
 * R20 en un combo: qué premios se ven en el video, para mostrárselo a quien le gusta cada uno. Tableros ComboVideo*.
 * `PremiosDelVideo` los muestra ya reconocidos (datos de ejemplo). Con el servidor se pregunta: `QueSaleEnElVideo`.
 */
import { useState } from 'react';
import type { PremioCombo } from '@clover/datos-rifadores';
import { Boton, Casilla, Etiqueta, Icono } from '@clover/ui-web';
import { conArticulo, enMayuscula, enumerar, nombreCorto } from '@/locales/f5/combo';
import { DibujoPremio } from '@/locales/f5/combo-piezas';
import { Dialogo } from '@/locales/kit';
import { MarcoEnfocado, Reproductor } from './video-piezas';

/** `null`: no sale. `mano`: lo marcó la persona y no el reconocimiento. */
export type TramoPremio = { desde: number; hasta: number } | 'mano' | null;

/** «0:14». */
export const reloj = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Reparte el video entre los premios: el primero sale un poco más. */
export function repartir(ids: readonly string[], segundos: number, faltan: readonly string[] = []): Record<string, TramoPremio> {
  const salen = ids.filter((id) => !faltan.includes(id));
  const pesos = salen.map((_, i) => Math.max(3, 7 - i * 2 + (i === 2 ? 1 : 0)));
  const total = pesos.reduce((a, b) => a + b, 0) || 1;
  let suma = 0;
  const tramos: Record<string, TramoPremio> = Object.fromEntries(ids.map((id) => [id, null]));
  salen.forEach((id, i) => {
    const desde = Math.round((suma * segundos) / total);
    suma += pesos[i] ?? 0;
    tramos[id] = { desde, hasta: Math.round((suma * segundos) / total) };
  });
  return tramos;
}

/** «la moto», «el carro ni la moto». */
const niLos = (nombres: string[]) => (nombres.length < 2 ? (nombres[0] ?? '') : `${nombres.slice(0, -1).join(', ')} ni ${nombres[nombres.length - 1] ?? ''}`);

export function PremiosDelVideo({
  premios,
  segundos,
  url,
  faltan = [],
  corregir = false,
  enviando,
  capas,
  alCerrar,
  alGrabar,
  alEnviar,
  alSinArchivo,
}: {
  premios: readonly PremioCombo[];
  segundos: number;
  url: string | null;
  faltan?: readonly string[];
  corregir?: boolean;
  enviando: boolean;
  capas?: React.ReactNode;
  alCerrar: () => void;
  alGrabar: () => void;
  alEnviar: () => void;
  alSinArchivo: () => void;
}) {
  const [tramos, setTramos] = useState(() => repartir(premios.map((p) => p.id), segundos, faltan));
  const [otra, setOtra] = useState(false);
  const [abierto, setAbierto] = useState(corregir);
  const [marcados, setMarcados] = useState<string[]>(() => premios.filter((p) => tramos[p.id]).map((p) => p.id));
  const [otraMarcada, setOtraMarcada] = useState(false);
  const sin = premios.filter((p) => !tramos[p.id]);
  const con = premios.filter((p) => tramos[p.id]);

  const abrir = () => {
    setMarcados(con.map((p) => p.id));
    setOtraMarcada(otra);
    setAbierto(true);
  };
  const guardar = () => {
    // Lo que se marca a mano y no se había visto queda sin segundos: lo mira una persona.
    setTramos((t) => Object.fromEntries(premios.map((p) => [p.id, marcados.includes(p.id) ? (t[p.id] ?? 'mano') : null])));
    setOtra(otraMarcada);
    setAbierto(false);
  };

  const titulo = !sin.length ? `Reconocimos los ${premios.length} premios` : con.length ? `No vimos ${niLos(sin.map(conArticulo))}` : 'No vimos ningún premio';
  const primero = con[0] ?? premios[0];
  return (
    <MarcoEnfocado
      titulo="Nuevo video"
      alCerrar={alCerrar}
      className="rw-vp"
      capas={
        <>
          {capas}
          <Dialogo abierto={abierto} alCerrar={() => setAbierto(false)} titulo="¿Qué sale en tu video?" ancho={520} pie={<Boton onClick={guardar}>Guardar</Boton>}>
            <div className="rw-c-casillas" role="group" aria-label="Qué sale en tu video">
              {premios.map((p) => (
                <Casilla key={p.id} marcada={marcados.includes(p.id)} alCambiar={(si) => setMarcados((xs) => (si ? [...xs, p.id] : xs.filter((x) => x !== p.id)))}>
                  {enMayuscula(nombreCorto(p))}
                </Casilla>
              ))}
              <Casilla marcada={otraMarcada} alCambiar={setOtraMarcada}>
                Otra cosa de la rifa
              </Casilla>
            </div>
            <p className="rw-nota rw-aire-12">Si marcas algo que no sale, el video vuelve a revisión.</p>
          </Dialogo>
        </>
      }
    >
      <div className="rw-vp__principal">
        <h1 className="rw-titulo-video">{titulo}</h1>
        <p className="rw-vp__apoyo">{!sin.length ? 'Con esto le mostramos tu video a quien le gusta cada uno.' : con.length ? `Tu video muestra ${con.length} de los ${premios.length} premios.` : 'Grábalo otra vez y muestra lo que rifas.'}</p>
        <div className="rw-vp__franja" aria-hidden="true">
          {premios.map((p) => {
            const t = tramos[p.id];
            const largo = t && t !== 'mano' ? t.hasta - t.desde : Math.round(segundos / premios.length);
            return (
              <span key={p.id} className={t ? undefined : 'is-falta'} style={{ flexGrow: Math.max(1, largo) }}>
                <DibujoPremio premio={p} />
              </span>
            );
          })}
        </div>
        <ul className="rw-c-tarjeta rw-co-lista rw-vp__lista">
          {premios.map((p) => {
            const t = tramos[p.id];
            return (
              <li key={p.id}>
                <DibujoPremio premio={p} className="rw-co-mini" />
                <span className="rw-c-fila__texto">
                  <b>{enMayuscula(nombreCorto(p))}</b>
                  <small>{!t ? 'No sale en el video' : t === 'mano' ? 'Lo marcaste tú' : `${reloj(t.desde)} a ${reloj(t.hasta)}`}</small>
                </span>
                {t ? <Icono nombre="check" tamano={20} etiqueta="Sale en el video" /> : <Etiqueta tono="activa">Falta</Etiqueta>}
              </li>
            );
          })}
          {otra ? (
            <li>
              <span className="cl-icono-caja">
                <Icono nombre="etiqueta" tamano={20} />
              </span>
              <span className="rw-c-fila__texto">
                <b>Otra cosa de la rifa</b>
                <small>Lo marcaste tú</small>
              </span>
              <Icono nombre="check" tamano={20} etiqueta="Sale en el video" />
            </li>
          ) : null}
        </ul>
        {sin.length && con.length ? (
          <p className="rw-c-tarjeta rw-vp__aviso">
            <Icono nombre="info" tamano={20} />
            <span>{`Puedes enviarlo así. Saldrá sobre todo a quienes buscan ${enumerar(con.map(nombreCorto)).replace(/ y (?=[^,]*$)/, ' o ')}.`}</span>
          </p>
        ) : null}
        <button type="button" className="rw-c-enlace" aria-haspopup="dialog" onClick={abrir}>
          Corregir
        </button>
        <div className="rw-vp__botones">
          {sin.length ? (
            <>
              <Boton onClick={alGrabar}>Grabar otra vez</Boton>
              {con.length ? (
                <Boton variante="secundario" cargando={enviando} onClick={alEnviar}>
                  Enviar así
                </Boton>
              ) : null}
            </>
          ) : (
            <Boton variante="compra" cargando={enviando} onClick={alEnviar}>
              Enviar a revisión
            </Boton>
          )}
        </div>
      </div>
      <aside className="rw-vp__video" aria-label="Tu video">
        {url || !primero ? (
          <Reproductor titulo="Tu video" premio={primero ?? { categoria: '' }} url={url} duracion={reloj(segundos)} alSinArchivo={alSinArchivo} />
        ) : (
          <button type="button" className="rw-vp__muestra" aria-label="Ver el video" onClick={alSinArchivo}>
            <DibujoPremio premio={primero} />
            <span>
              <Icono nombre="reproducir" />
            </span>
          </button>
        )}
      </aside>
    </MarcoEnfocado>
  );
}

/** Con el servidor no se finge un reconocimiento: lo dice quien rifa y lo confirma quien revisa el video. */
export function QueSaleEnElVideo({
  premios,
  enviando,
  capas,
  alCerrar,
  alEnviar,
}: {
  premios: readonly PremioCombo[];
  enviando: boolean;
  capas?: React.ReactNode;
  alCerrar: () => void;
  alEnviar: (ids: string[]) => void;
}) {
  const [marcados, setMarcados] = useState<string[]>([]);
  const [otra, setOtra] = useState(false);
  return (
    <MarcoEnfocado titulo="Nuevo video" alCerrar={alCerrar} className="rw-vp" capas={capas}>
      <div className="rw-vp__principal">
        <h1 className="rw-titulo-video">¿Qué sale en tu video?</h1>
        <p className="rw-vp__apoyo">Con esto le mostramos tu video a quien le gusta cada premio.</p>
        <div className="rw-c-tarjeta rw-c-casillas" role="group" aria-label="Qué sale en tu video">
          {premios.map((p) => (
            <Casilla key={p.id} marcada={marcados.includes(p.id)} alCambiar={(si) => setMarcados((xs) => (si ? [...xs, p.id] : xs.filter((x) => x !== p.id)))}>
              {enMayuscula(nombreCorto(p))}
            </Casilla>
          ))}
          <Casilla marcada={otra} alCambiar={setOtra}>
            Otra cosa de la rifa
          </Casilla>
        </div>
        <p className="rw-nota rw-aire-12">Lo confirma quien revisa tu video.</p>
        <div className="rw-vp__botones">
          <Boton variante="compra" cargando={enviando} deshabilitado={!marcados.length && !otra} onClick={() => alEnviar(marcados)}>
            Enviar a revisión
          </Boton>
        </div>
      </div>
    </MarcoEnfocado>
  );
}
