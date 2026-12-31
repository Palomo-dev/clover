/**
 * «Así sale el ganador» (C10) y «Cómo se eligió» (C11), armados con la regla de la rifa
 * (`Rifa.reglaSorteo`, `Rifa.cifras`, `cantidadBoletos`) en lugar de textos fijos de 100, 1.000 o 10.000.
 */
import { miles, nombreLoteria, numeroBoleto, numeroGanador, type ResultadoSorteo, type Rifa } from '@clover/datos-compradores';
import { Casillas } from './comunes';
import { ultimasCifras } from './formato';

type RifaRegla = Pick<Rifa, 'cantidadBoletos' | 'cifras' | 'reglaSorteo' | 'loteria'>;

/** «Esta rifa tiene 1.000 boletos, del 0000 al 0999» */
function tamanoRifa(r: RifaRegla): string {
  return `Esta rifa tiene ${miles(r.cantidadBoletos)} boletos, del ${numeroBoleto(0, r.cifras)} al ${numeroBoleto(r.cantidadBoletos - 1, r.cifras)}`;
}

/**
 * C10 · «Así sale el ganador», con el número del boleto de ejemplo. Las primeras cifras del premio mayor no cuentan:
 * van apagadas.
 */
export function ComoSeElige({ rifa, numero }: { rifa: RifaRegla; numero: string }) {
  const { cifrasQueCuentan: n, usaSerie } = rifa.reglaSorteo;
  const final = numero.slice(-n);
  const ejemplo = `${n < 4 ? '924'.slice(n - 4) : ''}${final}`;
  return (
    <section className="cw-asi cl-bloque--pino" aria-labelledby="asi-sale">
      <div>
        <h2 id="asi-sale">Así sale el ganador</h2>
        <p>
          Cuentan {ultimasCifras(n)} {!rifa.loteria ? 'del número al azar' : `${usaSerie ? 'de la serie y el premio mayor' : 'del premio mayor'} de la ${nombreLoteria(rifa.loteria)}`}. {tamanoRifa(rifa)}.
        </p>
        <p className="cw-asi__si">
          Si {usaSerie ? 'terminan' : 'termina'} en {final}, gana el {numero}.
        </p>
      </div>
      <Casillas valor={ejemplo} cuentan={n} grande />
    </section>
  );
}

/** C11: el premio mayor en casillas, con las cifras que cuentan en Trébol (también las de la serie, si aplica). */
export function CasillasResultado({ resultado, rifa }: { resultado: ResultadoSorteo; rifa: RifaRegla }) {
  const { cifrasQueCuentan: n, usaSerie } = rifa.reglaSorteo;
  const premio = resultado.premioMayor.replace(/\D/g, '');
  const serie = usaSerie ? (resultado.serie ?? '').replace(/\D/g, '') : '';
  return <Casillas valor={serie + premio} cuentan={n} />;
}

/** «Premio mayor 4058 · Serie 117. Cuentan las 2 últimas cifras.» */
export function LineaResultado({ resultado, rifa }: { resultado: ResultadoSorteo; rifa: RifaRegla }) {
  return (
    <>
      {resultado.loteria ? `Premio mayor ${resultado.premioMayor}` : `Número al azar terminado en ${resultado.premioMayor.slice(-rifa.reglaSorteo.cifrasQueCuentan)}`}
      {resultado.serie ? ` · Serie ${resultado.serie}` : ''}. Cuentan {ultimasCifras(rifa.reglaSorteo.cifrasQueCuentan)}.
    </>
  );
}

/** C11 · «Cómo se eligió», desde el resultado publicado. */
export function ComoSeEligio({ resultado, rifa }: { resultado: ResultadoSorteo; rifa: RifaRegla }) {
  const { cifrasQueCuentan: n, usaSerie } = rifa.reglaSorteo;
  const ganador = numeroGanador(resultado.premioMayor, resultado.serie, n, rifa.cifras);
  const premio = resultado.premioMayor;
  const serie = resultado.serie ?? '';
  return (
    <>
      {usaSerie
        ? `La serie fue ${serie} y el premio mayor ${premio}: juntos terminan en ${(serie + premio).slice(-n)}, ${resultado.sinVender ? `el boleto ${ganador}, que nadie compró` : `gana el boleto ${ganador}`}.`
        : `${resultado.loteria ? `El premio mayor fue ${premio}: termina` : 'El número al azar terminó'} en ${premio.slice(-n)}${resultado.loteria ? ',' : ':'} ${resultado.sinVender ? `el boleto ${ganador}, que nadie compró` : `gana el boleto ${ganador}`}.${serie ? ' La serie no cuenta.' : ''}`}{' '}
      {tamanoRifa(rifa)}. Se vendieron {miles(resultado.vendidosAlCierre)} de {miles(rifa.cantidadBoletos)}.
    </>
  );
}
