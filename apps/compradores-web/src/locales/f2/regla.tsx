/**
 * Textos de «Cómo se elige al ganador» (C10) y «Cómo se eligió» (C11), armados con la regla de la rifa
 * (`Rifa.reglaSorteo`, `Rifa.cifras`, `cantidadBoletos`) en lugar de textos fijos de 100, 1.000 o 10.000.
 */
import { fecha, miles, nombreLoteria, numeroBoleto, numeroGanador, type ResultadoSorteo, type Rifa } from '@clover/datos-compradores';
import { ultimasCifras } from './formato';

type RifaRegla = Pick<Rifa, 'cantidadBoletos' | 'cifras' | 'reglaSorteo' | 'loteria'>;

const Mono = ({ children }: { children: string }) => <span className="cl-mono">{children}</span>;

/** «Esta rifa tiene 1.000 boletos (0000 a 0999)» */
function tamanoRifa(r: RifaRegla) {
  return (
    <>
      Esta rifa tiene <Mono>{miles(r.cantidadBoletos)}</Mono> boletos (<Mono>{numeroBoleto(0, r.cifras)}</Mono> a{' '}
      <Mono>{numeroBoleto(r.cantidadBoletos - 1, r.cifras)}</Mono>)
    </>
  );
}

/** C10: cómo se elige al ganador, con el número del boleto. */
export function ComoSeElige({ rifa, numero }: { rifa: RifaRegla & Pick<Rifa, 'fechaSorteo'>; numero: string }) {
  const { cifrasQueCuentan: n, usaSerie } = rifa.reglaSorteo;
  const final = numero.slice(-n);
  return (
    <div className="cw-f2-texto">
      <p>
        El ganador sale de las últimas cifras {usaSerie ? 'de la serie y el premio mayor' : 'del premio mayor'} de la {nombreLoteria(rifa.loteria)} del{' '}
        <Mono>{fecha(rifa.fechaSorteo)}</Mono>.
      </p>
      {usaSerie ? (
        <p>
          {tamanoRifa(rifa)}. {rifa.reglaSorteo.descripcion} Si terminan en <Mono>{final}</Mono>, ganas.
        </p>
      ) : (
        <p>
          {tamanoRifa(rifa)}, así que cuentan {ultimasCifras(n)}. Si el premio mayor termina en <Mono>{final}</Mono>, ganas.
        </p>
      )}
    </div>
  );
}

/** Premio mayor y serie con las cifras que cuentan resaltadas (píldora), incluidas las de la serie cuando aplica. */
export function PremioMayorResaltado({ resultado, rifa, gano }: { resultado: ResultadoSorteo; rifa: RifaRegla; gano: boolean }) {
  const n = rifa.reglaSorteo.cifrasQueCuentan;
  const premio = resultado.premioMayor.replace(/\D/g, '');
  const serie = (resultado.serie ?? '').replace(/\D/g, '');
  const dePremio = Math.min(n, premio.length);
  const deSerie = Math.max(0, n - premio.length);
  const clase = gano ? 'cw-f2-pildora' : 'cw-f2-pildora cw-f2-pildora--gris';
  const partir = (t: string, k: number) =>
    k > 0 ? (
      <>
        {t.slice(0, t.length - k)}
        <span className={clase}>{t.slice(-k)}</span>
      </>
    ) : (
      t
    );
  return (
    <p className="cw-f2-premio-mayor">
      Premio mayor {partir(premio, dePremio)}
      {serie && <> · Serie {partir(serie, deSerie)}</>}
    </p>
  );
}

/** C11: cómo se eligió, desde el resultado oficial. */
export function ComoSeEligio({ resultado, rifa }: { resultado: ResultadoSorteo; rifa: RifaRegla }) {
  const { cifrasQueCuentan: n, usaSerie } = rifa.reglaSorteo;
  const ganador = numeroGanador(resultado.premioMayor, resultado.serie, n, rifa.cifras);
  const premio = resultado.premioMayor;
  const serie = resultado.serie ?? '';
  return (
    <div className="cw-f2-texto">
      <p>
        El ganador sale de las últimas cifras {usaSerie ? 'de la serie y el premio mayor' : 'del premio mayor'} de la {nombreLoteria(resultado.loteria)}.
      </p>
      {usaSerie ? (
        <p>
          {tamanoRifa(rifa)}. {rifa.reglaSorteo.descripcion} La serie fue <Mono>{serie}</Mono> y el premio mayor <Mono>{premio}</Mono>: juntos terminan en{' '}
          <Mono>{(serie + premio).slice(-n)}</Mono>, gana el boleto <Mono>{ganador}</Mono>.
        </p>
      ) : (
        <p>
          {tamanoRifa(rifa)}, así que cuentan {ultimasCifras(n)}. El premio mayor fue <Mono>{premio}</Mono>: termina en <Mono>{premio.slice(-n)}</Mono>, gana
          el boleto <Mono>{ganador}</Mono>.{serie ? ' La serie no cuenta.' : ''}
        </p>
      )}
      <p>
        Boletos vendidos al cierre: <Mono>{miles(resultado.vendidosAlCierre)}</Mono> de <Mono>{miles(rifa.cantidadBoletos)}</Mono>.
      </p>
    </div>
  );
}
