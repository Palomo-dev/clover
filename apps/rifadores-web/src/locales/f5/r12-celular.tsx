'use client';

/**
 * R12 en celular: el resumen tal cual la app. Un aviso si algo impide enviarla, lo que se paga (o «No pagas nada por
 * adelantado»), la rifa con «Editar» por bloque, el medio de pago y las casillas. El botón va en la barra de abajo.
 */
import type { ReactNode } from 'react';
import { buscarTamano, capitalizar, formatearBoleto, formatearCantidad, formatearFecha, formatearFechaConDia, formatearPesos, formatearPorcentaje, loteria as datosLoteria, textoLugar, type BorradorRifa, type ReglasRifa } from '@clover/datos-rifadores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Casilla, Icono } from '@clover/ui-web';
import { MiniaturaPremio } from '@/locales/kit';
import { conArticulo, nombreCorto, plazosDe } from './combo';
import { MosaicoCombo } from './combo-piezas';
import { reglaCierre, sinCortar, textoCierre } from './comun';
import { useAsistente } from './contexto';
import { SIN_PAGO_PREVIO, type FilaCuenta } from './cuentas';
import { vigenciaMinima } from './ejemplo';
import { porCompra } from './minima';
import { Enlace, ErrorTexto, Nota, SIN_AUTORIZACION } from './piezas';
import { comoSeGana, type Falta } from './r12-datos';
import { FilaDesglose } from './simulador';

export interface AvisoCelular {
  icono: NombreIcono;
  titulo: string;
  texto: string;
  mal?: boolean;
}

interface Props {
  reglas: ReglasRifa;
  cumple: boolean;
  /** Sin cupo o con la fecha vencida se deja solo lo que ayuda a resolverlo. */
  corto: boolean;
  sinCupo: boolean;
  avisos: AvisoCelular[];
  faltan: Falta[];
  pago: { total: string; filas: FilaCuenta[]; notaAjuste: string; totalEmitido: number };
  detalle: boolean;
  alDetalle: () => void;
  medio: { titulo: string; icono: NombreIcono };
  alMedio: () => void;
  alAbrir: (capa: 'reglamento' | 'terminos') => void;
  marcadas: readonly [boolean, boolean];
  alMarcar: (i: 0 | 1, v: boolean) => void;
  faltaMarcar: boolean;
  usa: string | null;
  alIr: (ruta: string) => void;
}

/** La ruta de un paso que se abre desde aquí: al terminar se vuelve al resumen. */
export const desdeResumen = (ruta: string) => `${ruta}${ruta.includes('?') ? '&' : '?'}desde=resumen`;

/** «Los 3 premios están a nombre de Motos del Valle S.A.S. y no cambiarán después de publicar.» */
export function textoVeraz(b: Pick<BorradorRifa, 'combo'>, nombre: string): string {
  const aNombre = nombre.replace(/\.$/, '');
  if (!b.combo) return `Confirmo que la información y los documentos son verdaderos, y que el premio es nuevo y está a nombre de ${aNombre}.`;
  const nuevos = b.combo.premios.some((p) => p.tipo === 'vivienda') ? '' : 'son nuevos, ';
  return `Los ${b.combo.premios.length} premios ${nuevos}están a nombre de ${aNombre} y no cambiarán después de publicar.`;
}

function Dato({ rotulo, valor, ruta, children }: { rotulo: string; valor: string; ruta: string; children?: ReactNode }) {
  return (
    <li>
      <div>
        <small>{rotulo}</small>
        <b>{sinCortar(valor)}</b>
        {children}
      </div>
      <Enlace href={desdeResumen(ruta)} etiqueta={`Editar ${rotulo.toLowerCase()}`}>
        Editar
      </Enlace>
    </li>
  );
}

function TuRifa({ reglas, cumple }: { reglas: ReglasRifa; cumple: boolean }) {
  const { borrador: b, locales: l } = useAsistente();
  const combo = b.combo;
  const t = b.boletos ? buscarTamano(b.boletos, reglas.tamanos) : undefined;
  const aleatorio = b.tipoSorteo === 'aleatorio';
  const lot = !aleatorio && b.loteria ? datosLoteria(b.loteria) : null;
  const f = b.fechaSorteo;
  const hora = aleatorio ? b.horaSorteo : lot?.hora;
  const cierre = f ? textoCierre(b.cierreVentas) : null;
  const minimo = formatearPorcentaje(reglas.porcentajes.premioMinimo.valor);
  const gana = comoSeGana(b, t);
  const conMinimo = b.compraMinima?.cantidad ?? 1;
  const largos = combo?.premios.filter((p) => p.tipo === 'vivienda') ?? [];
  const propia = b.poliza?.modo === 'propia';
  const vigente = propia && l.polizaPropia.vigencia ? l.polizaPropia.vigencia : f ? vigenciaMinima(f) : null;
  const hasta = vigente?.includes('-') ? formatearFecha(vigente) : vigente;
  return (
    <ul className="rw-c-tarjeta rw-c-tarjeta--lista rw-c-datos" aria-label="Tu rifa">
      <Dato rotulo="Números y precio" valor={b.boletos && b.precio ? `${formatearCantidad(b.boletos)} boletos a ${formatearPesos(b.precio)}` : 'Sin completar'} ruta="/crear/numeros">
        {b.boletos && b.precio ? <p>{sinCortar(`Total emitido ${formatearPesos(b.boletos * b.precio)}`)}</p> : null}
        {t ? <p>{`Del ${formatearBoleto(0, t.cifras)} al ${formatearBoleto(t.boletos - 1, t.cifras)}`}</p> : null}
        {conMinimo > 1 && b.precio ? <p>{sinCortar(`Desde ${formatearCantidad(conMinimo)} boletos · ${porCompra(conMinimo, b.precio)}`)}</p> : null}
        {!b.precio ? null : cumple ? <p>{sinCortar(`${combo ? 'Los premios cumplen' : 'El premio cumple'} el mínimo del ${minimo}`)}</p> : <ErrorTexto>{`${combo ? 'Los premios no cumplen' : 'El premio no cumple'} el mínimo del ${minimo}.`}</ErrorTexto>}
      </Dato>
      <Dato rotulo="Dónde se vende" valor={b.lugar ? textoLugar(b.lugar) : 'Sin elegir'} ruta="/crear/donde" />
      <Dato rotulo="Sorteo" valor={f ? `${capitalizar(formatearFechaConDia(f))}${hora ? ` · ${hora}` : ''}` : 'Sin fecha'} ruta="/crear/sorteo">
        <p>{aleatorio ? 'Número al azar en vivo' : (lot?.nombre ?? 'Sin lotería')}</p>
        {gana ? <p>{gana}</p> : null}
        {f ? <p>{cierre ? `Ventas hasta el ${cierre}` : reglaCierre(reglas).texto}</p> : null}
      </Dato>
      {combo ? (
        <>
          <Dato rotulo="Gastos e impuesto" valor={combo.gastos?.quienPaga ? (combo.gastos.quienPaga === 'rifador' ? 'Los pagas tú' : 'Los paga quien gane') : 'Sin elegir'} ruta="/crear/gastos" />
          <Dato rotulo="Papeles" valor={`${combo.premios.filter((p) => p.pruebas.every((x) => x.lista)).length} de ${combo.premios.length} premios con todo listo`} ruta="/crear/evidencias" />
          {combo.premios.length ? (
            <Dato rotulo="Entrega" valor={plazosDe(combo.premios)} ruta="/crear/poliza">
              {largos[0] ? <p>{`${largos.length > 1 ? 'Las viviendas tardan' : `${capitalizar(conArticulo(largos[0]))} tarda`} más por la escritura`}</p> : null}
            </Dato>
          ) : null}
        </>
      ) : (
        <Dato rotulo="Evidencias" valor={`${b.evidencias.filter((e) => e.estado !== 'Pendiente').length} de 3 pruebas listas`} ruta="/crear/evidencias" />
      )}
      {reglas.porcentajes.sinPagoPrevio ? null : (
        <Dato rotulo="Póliza" valor={!b.poliza ? 'Sin elegir' : propia ? `Póliza propia · ${l.polizaPropia.aseguradora || 'Aseguradora'}` : 'Aseguradora aliada'} ruta="/crear/poliza">
          {b.poliza ? <p>{sinCortar(`Cubre ${formatearPesos((propia ? b.poliza.valorAsegurado : combo?.suma) ?? b.poliza.valorAsegurado ?? b.premio.valor ?? 0)}${hasta ? ` hasta el ${hasta}` : ''}`)}</p> : null}
        </Dato>
      )}
    </ul>
  );
}

export function ResumenCelular({ reglas, cumple, corto, sinCupo, avisos, faltan, pago, detalle, alDetalle, medio, alMedio, alAbrir, marcadas, alMarcar, faltaMarcar, usa, alIr }: Props) {
  const { borrador: b, locales: l, titular } = useAsistente();
  const combo = b.combo;
  const sinPago = !!reglas.porcentajes.sinPagoPrevio;
  const propia = b.poliza?.modo === 'propia';
  const foto = l.fotos[0];
  return (
    <div className="rw-c-revisa">
      {avisos.map((x) => (
        <div key={x.titulo} className="rw-c-tarjeta rw-c-revisa__aviso" role="alert">
          <Icono nombre={x.icono} {...(x.mal ? { className: 'is-mal' } : {})} />
          <div>
            <h2>{sinCortar(x.titulo)}</h2>
            <p>{sinCortar(x.texto)}</p>
          </div>
        </div>
      ))}
      {faltan.length ? (
        <section className="rw-c-tarjeta rw-c-revisa__faltan">
          <h2>{faltan.length === 1 ? 'Te falta una cosa para enviarla' : `Te faltan ${faltan.length} cosas para enviarla`}</h2>
          <div className="rw-r-lista">
            {faltan.map((x) => (
              <button key={x.titulo} type="button" onClick={() => alIr(desdeResumen(x.ruta))}>
                <span className="cl-icono-caja">
                  <Icono nombre={x.icono} />
                </span>
                <span className="rw-c-fila__texto">
                  <b>{x.titulo}</b>
                  <small>
                    Paso {sinPago && !combo && x.paso > 6 ? x.paso - 1 : x.paso} · {x.nombre}
                  </small>
                </span>
                <Icono nombre="adelante" tamano={20} />
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {sinCupo ? null : sinPago ? (
        <section className="rw-c-menta rw-c-revisa__gratis">
          <h2>No pagas nada por adelantado</h2>
          <p>{SIN_PAGO_PREVIO.replace('No pagas nada por adelantado. ', '')}</p>
        </section>
      ) : (
        <section className="rw-c-menta rw-c-pagas rw-c-cubrir" aria-label="Pagas ahora">
          <p>Pagas ahora</p>
          <strong>{sinCortar(pago.total)}</strong>
          <p>{propia ? 'Derechos y comisión de Clover' : 'Derechos, comisión de Clover y póliza'}</p>
          <button type="button" className="rw-c-enlace" aria-expanded={detalle} onClick={alDetalle}>
            {detalle ? 'Ocultar el detalle' : 'Ver el detalle'}
          </button>
          {detalle ? (
            <div className="rw-c-tarjeta rw-c-pagas__detalle">
              <dl>
                <FilaDesglose f={{ concepto: 'Total emitido', base: `${formatearCantidad(b.boletos ?? 0)} boletos × ${formatearPesos(b.precio ?? 0)}`, valor: formatearPesos(pago.totalEmitido) }} />
                {pago.filas.map((f) => (
                  <FilaDesglose key={f.concepto} f={f} conOrigen />
                ))}
                <FilaDesglose f={{ concepto: 'Total a pagar', valor: pago.total, total: true }} />
              </dl>
              <p className="rw-c-revisa__rotulo">Son valores estimados. Los valores finales los confirma Clover.</p>
            </div>
          ) : null}
        </section>
      )}

      <div className="rw-c-revisa__rifa">
        <section className="rw-c-revisa__premio" aria-label="Premio">
          {combo ? (
            <MosaicoCombo premios={combo.premios} className="rw-c-revisa__foto" />
          ) : foto?.url ? (
            // eslint-disable-next-line @next/next/no-img-element -- es la vista previa local (blob:)
            <img src={foto.url} alt="" className="rw-c-revisa__foto" />
          ) : (
            <MiniaturaPremio premio={{ categoria: b.premio.categoria, ...(foto?.referencia ? { fotosRef: [foto.referencia] } : {}) }} className="rw-c-revisa__foto" />
          )}
          <div>
            <b>{b.premio.nombre || (combo ? `Combo: ${combo.premios.map((p) => nombreCorto(p)).join(', ')}` : 'Sin nombre')}</b>
            <small>{sinCortar(combo ? `${combo.premios.length} ${combo.premios.length === 1 ? 'premio' : 'premios'} por ${formatearPesos(combo.suma)}` : `Premio de ${formatearPesos(b.premio.valor ?? 0)}`)}</small>
            {combo ? null : (
              <small>
                {b.premio.fotos ?? 0} {b.premio.fotos === 1 ? 'foto' : 'fotos'}
                {b.premio.tieneVideo ? ' y 1 video' : ''}
              </small>
            )}
          </div>
          <Enlace href={desdeResumen('/crear/premio?sigue=1')} etiqueta="Editar premio">
            Editar
          </Enlace>
        </section>
        <TuRifa reglas={reglas} cumple={cumple} />
      </div>

      {sinPago ? null : (
        <section className="rw-c-revisa__rifa">
          <h2 className="rw-c-revisa__titulo">Medio de pago</h2>
          <div className="rw-c-tarjeta rw-r-lista">
            <button type="button" aria-label={`Medio de pago: ${medio.titulo}. Cambiar`} onClick={alMedio}>
              <span className="cl-icono-caja">
                <Icono nombre={medio.icono} />
              </span>
              <span className="rw-c-fila__texto">
                <b>{medio.titulo}</b>
                <small>A nombre de {titular.nombre}</small>
              </span>
              <Icono nombre="adelante" tamano={20} />
            </button>
          </div>
          {corto ? null : (
            <>
              <p className="rw-c-pequeno">{pago.notaAjuste} Si Clover no aprueba la rifa, te devolvemos los derechos y la comisión.</p>
              {b.tipoSorteo === 'aleatorio' ? <p className="rw-c-pequeno">Si el número cae en un boleto sin vender, eliges una nueva fecha y Clover la aprueba.</p> : null}
            </>
          )}
        </section>
      )}

      {corto ? null : (
        <>
          <Nota>{`${SIN_AUTORIZACION} Clover revisa tu identidad y los papeles del premio. ${reglas.nivelGarantias === 'cinco_garantias' ? 'Después pide la autorización, y los compradores verán las 5 garantías' : 'Los compradores verán «Verificada por Clover»'}.`}</Nota>
          <div className="rw-c-tarjeta rw-r-lista">
            {(
              [
                ['reglamento', 'Reglamento de tu rifa'],
                ['terminos', 'Términos para rifadores'],
              ] as const
            ).map(([clave, titulo]) => (
              <button key={clave} type="button" onClick={() => alAbrir(clave)}>
                <span className="cl-icono-caja">
                  <Icono nombre="documento" />
                </span>
                <span className="rw-c-fila__texto">
                  <b>{titulo}</b>
                </span>
                <Icono nombre="adelante" tamano={20} />
              </button>
            ))}
          </div>
          <div className="rw-c-revisa__casillas">
            <Casilla marcada={marcadas[0]} alCambiar={(v) => alMarcar(0, v)}>
              {textoVeraz(b, titular.nombre)}
            </Casilla>
            <Casilla marcada={marcadas[1]} alCambiar={(v) => alMarcar(1, v)}>
              Leí y acepto el reglamento y los términos.
            </Casilla>
            <ErrorTexto id="r12-casillas">{faltaMarcar ? 'Marca las dos casillas para seguir.' : null}</ErrorTexto>
            {usa ? <p className="rw-c-pequeno">{usa}</p> : null}
          </div>
        </>
      )}
    </div>
  );
}
