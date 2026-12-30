import Link from 'next/link';
import { avancePremio, fecha, pesos, type Reclamo, type ResultadoSorteo, type Rifa } from '@clover/datos-compradores';
import { Etiqueta } from '@clover/ui-web';
import { Icono } from '@/locales';
import { FotoRifa } from '@/locales/kit';
import { Franja } from '@/locales/f2/comunes';
import { BarraCelular } from './barra-celular';
import { cuantosPremios } from './combo';
import { FotoDePremio } from './dibujos';

/** «¡Ganaste los 3!» (tablero GanadorCombo): el número, los premios con su fecha máxima y quién responde si falta uno. */
export function GanasteElCombo({ rifa, boletoId, numero, reclamo, resultado }: { rifa: Rifa; boletoId: string; numero: string; reclamo: Reclamo | null; resultado: ResultadoSorteo }) {
  const n = cuantosPremios(rifa);
  const avance = avancePremio(reclamo);
  const maximo = (id: string, nombre: string) => {
    const p = reclamo?.combo?.premios.find((x) => x.id === id || x.nombre === nombre);
    return p?.venceEntrega ? fecha(p.venceEntrega) : undefined;
  };
  const reclamar = (
    <Link className="cl-btn" href={`/boletos/${boletoId}/premio`}>
      {avance === 'por_reclamar' ? 'Reclamar mis premios' : 'Ver tus premios'}
      <Icono nombre="adelante" />
    </Link>
  );
  return (
    <div className="cw-gano-combo">
      <section className="cw-gano cl-bloque--trebol" aria-live="polite" aria-label="Resultado">
        <div className="cw-gano__texto">
          <h1>¡Ganaste los {n}!</h1>
          <p className="cw-gano__numero">{numero}</p>
          <p className="cw-gano__coincide">Tu boleto es igual al premio mayor</p>
        </div>
        <div className="cw-gano__premio cw-solo-escritorio">
          <div className="cw-foto">
            <FotoRifa rifa={rifa} />
          </div>
          {reclamar}
          <small>{avance === 'entregado' ? 'Ya te los entregaron todos' : avance === 'en_camino' ? `Vas en ${reclamo?.combo?.entregados ?? 0} de ${n}` : 'Reclamar no tiene costo'}</small>
        </div>
      </section>
      <h2 className="cw-solo-celular">Tus premios</h2>
      <ul className="cw-premios" data-n={n}>
        {(rifa.premios ?? []).map((p) => {
          const hasta = maximo(p.id, p.nombre);
          const dias = !hasta && p.entregaDias ? `En ${p.entregaDias} días` : undefined;
          return (
            <li key={p.id}>
              <div>
                <span className="cw-premios__foto">
                  <FotoDePremio premio={p} />
                </span>
                <span className="cw-premios__texto">
                  <b>{p.nombre}</b>
                  {hasta && <small className="cw-solo-escritorio">Lo recibes máximo el {hasta}</small>}
                  {dias && <small className="cw-solo-escritorio">{`${dias} desde que verificas tu identidad`}</small>}
                  <span className="cw-premios__valor">{pesos(p.valor, p.moneda)}</span>
                  {(hasta ?? dias) && (
                    <Etiqueta tono="pendiente" icono="reloj" className="cw-solo-celular">
                      {hasta ? `Máximo ${hasta}` : dias}
                    </Etiqueta>
                  )}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
      <Franja icono="poliza" tono="menta">
        Si falta alguno, {rifa.garantias.respaldo ? 'Clover' : 'la aseguradora'} responde por él.
      </Franja>
      {resultado.resultadosUrl && (
        <a className="cw-enlace cw-solo-celular" href={resultado.resultadosUrl} target="_blank" rel="noopener noreferrer">
          Ver el resultado oficial
        </a>
      )}
      <BarraCelular nota="Reclamar no tiene costo">{reclamar}</BarraCelular>
    </div>
  );
}
