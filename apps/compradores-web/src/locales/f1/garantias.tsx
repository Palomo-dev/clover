'use client';

/**
 * C3 · Garantías: textos de cada Fila de garantía (comp/f1.md C3) armados con los datos de la rifa,
 * y el Visor de comprobante (panel a 1440, página propia en celular).
 */
import { forwardRef, useState } from 'react';
import { miles, pesos, porcentaje, type Comprobante, type ParametrosCompra, type Rifa, type Rifador } from '@clover/datos-compradores';
import { Icono } from '@/locales';

export type TipoGarantia = Comprobante['tipo'];
export const ORDEN_GARANTIAS: TipoGarantia[] = ['rifador', 'premio', 'autorizacion', 'poliza', 'derechos'];

export interface FichaGarantia {
  tipo: TipoGarantia;
  titulo: string;
  descripcion: string;
  dato: string;
  filas: { rotulo: string; valor: string }[];
  etiqueta?: string;
  verificar?: string;
}

/** «Póliza N.º 000000» → «N.º 000000». */
function soloNumero(texto: string): string {
  const i = texto.indexOf('N.º');
  return i >= 0 ? texto.slice(i) : texto;
}

/**
 * `parametros`: los porcentajes de la norma (derechos de explotación y premio mínimo) salen de `GET /parametros`
 * (A-01 a A-03: nada escrito a mano). Sin ellos, los textos se dicen sin la cifra.
 */
export function fichaGarantia(tipo: TipoGarantia, rifa: Rifa, rifador: Rifador, parametros?: ParametrosCompra | null): FichaGarantia {
  const emitido = rifa.precioBoleto * rifa.cantidadBoletos;
  const pb = parametros?.derechosExplotacionPb;
  const derechos = pb !== undefined ? Math.round((emitido * pb) / 10000) : null;
  const textoDerechos = parametros?.textos.derechosExplotacion;
  const premioMinimo = parametros?.textos.premioMinimo;
  switch (tipo) {
    case 'rifador':
      return {
        tipo,
        titulo: 'Rifador verificado',
        descripcion: 'Revisamos la identidad del representante y los documentos de la empresa.',
        dato: `NIT 000.000.000-0 · Verificado en ${rifador.enCloverDesde}`,
        filas: [
          { rotulo: 'NIT', valor: '000.000.000-0' },
          { rotulo: 'Razón social', valor: rifador.nombre },
          { rotulo: 'Ciudad', valor: rifador.ciudad },
          { rotulo: 'Verificado', valor: rifador.enCloverDesde },
        ],
      };
    case 'premio':
      return {
        tipo,
        titulo: 'Premio verificado',
        descripcion: `Revisamos la factura y el serial. El premio es nuevo y está a nombre del rifador. Vale el ${porcentaje(rifa.valorPremio, emitido)} % del total de boletos${premioMinimo ? `; el mínimo exigido es el ${premioMinimo}` : ', por encima del mínimo exigido'}.`,
        dato: `Factura N.º 000000 · ${pesos(rifa.valorPremio)}`,
        filas: [
          { rotulo: 'Factura', valor: 'N.º 000000' },
          { rotulo: 'A nombre de', valor: rifador.nombre },
          { rotulo: 'Valor', valor: pesos(rifa.valorPremio) },
          { rotulo: 'Serial', valor: 'Marcador' },
        ],
      };
    case 'autorizacion':
      return {
        tipo,
        titulo: `Autorizada · ${rifa.garantias.autorizacion}`,
        descripcion: 'Autorización para operar esta rifa, expedida por la autoridad de juegos de suerte y azar.',
        dato: rifa.garantias.autorizacion,
        filas: [
          { rotulo: 'Resolución', valor: rifa.garantias.autorizacion },
          { rotulo: 'Expedida el', valor: 'DD/MM/AAAA' },
          { rotulo: 'Rifa', valor: rifa.nombre },
        ],
      };
    case 'poliza':
      return {
        tipo,
        titulo: 'Póliza vigente',
        descripcion: 'Respalda la entrega del premio por su valor total.',
        dato: `${rifa.garantias.poliza} · Aseguradora aliada · ${pesos(rifa.valorPremio)}`,
        filas: [
          { rotulo: 'Número', valor: rifa.garantias.poliza },
          { rotulo: 'Aseguradora', valor: 'Aseguradora aliada' },
          { rotulo: 'Valor asegurado', valor: pesos(rifa.valorPremio) },
          { rotulo: 'Vigencia', valor: 'DD/MM/AAAA a DD/MM/AAAA' },
          { rotulo: 'Revisado por Clover', valor: 'DD/MM/AAAA' },
        ],
        etiqueta: rifa.garantias.polizaVigente ? 'Vigente' : undefined,
        verificar: `Puedes confirmar esta póliza directamente con la aseguradora usando el número ${soloNumero(rifa.garantias.poliza)}.`,
      };
    case 'derechos':
      return {
        tipo,
        titulo: 'Derechos pagados',
        descripcion: `El rifador pagó por adelantado los derechos${textoDerechos ? `: el ${textoDerechos} del total de boletos emitidos` : ' de explotación'}.`,
        dato: derechos !== null ? `${rifa.garantias.derechos} · ${pesos(derechos)}` : rifa.garantias.derechos,
        filas: [
          { rotulo: 'Comprobante', valor: soloNumero(rifa.garantias.derechos) },
          ...(derechos !== null ? [{ rotulo: 'Valor', valor: pesos(derechos) }] : []),
          ...(textoDerechos ? [{ rotulo: 'Base', valor: `${textoDerechos} de $ ${miles(emitido)}` }] : []),
          { rotulo: 'Pagado el', valor: 'DD/MM/AAAA' },
        ],
      };
  }
}

const PAGINAS = 3;

/** Visor de comprobante: filas de dato, vista previa paginada con zoom y «Verifícalo por tu cuenta». */
export const VisorComprobante = forwardRef<HTMLHeadingElement, { ficha: FichaGarantia; documento?: string; movil?: boolean; id?: string }>(
  function VisorComprobante({ ficha, documento, movil, id }, titulo) {
    const [pagina, setPagina] = useState(1);
    const [zoom, setZoom] = useState(1);
    const [fallo, setFallo] = useState(false);
    const idTitulo = `${id ?? 'comprobante'}-titulo`;
    return (
      <section className={`cw-f1-col${movil ? ' cw-f1-visor-movil' : ''}`} id={id} aria-labelledby={idTitulo}>
        <div className="cw-f1-entre cw-f1-visor-cabeza">
          <div className="cw-f1-fila" style={{ gap: 12 }}>
            <h2 className="cl-h3" id={idTitulo} ref={titulo} tabIndex={-1}>
              {ficha.titulo}
            </h2>
            {ficha.etiqueta && <span className="cl-etiqueta cl-etiqueta--exito">{ficha.etiqueta}</span>}
          </div>
          {!movil && documento && (
            <a className="cl-btn cl-btn--secundario" href={documento} download>
              <Icono nombre="descargar" />
              Guardar PDF
            </a>
          )}
        </div>
        <dl className={`cw-f1-filas-dato cw-f1-m16${movil ? ' cw-f1-filas-dato--movil' : ''}`}>
          {ficha.filas.map((f) => (
            <div key={f.rotulo}>
              <dt>{f.rotulo}</dt>
              <dd>{f.valor}</dd>
            </div>
          ))}
        </dl>
        <div
          className="cw-f1-visor cw-f1-m16"
          role="group"
          aria-label={`Vista previa de ${ficha.titulo}, página ${pagina} de ${PAGINAS}`}
          onWheel={(e) => {
            if (!e.ctrlKey && !e.altKey) return;
            setZoom((z) => Math.min(2, Math.max(1, z + (e.deltaY < 0 ? 0.25 : -0.25))));
          }}
        >
          {fallo ? (
            <div className="cw-f1-col" role="alert" style={{ alignItems: 'center', gap: 8 }}>
              <Icono nombre="alerta" />
              <p className="cl-cuerpo">No pudimos abrir el comprobante.</p>
              <button type="button" className="cl-btn cl-btn--texto" onClick={() => setFallo(false)}>
                Reintentar
              </button>
            </div>
          ) : (
            <>
              <div className="cw-f1-visor__zoom">
                <button className="cl-btn-icono" type="button" aria-label="Acercar" disabled={zoom >= 2} onClick={() => setZoom((z) => Math.min(2, z + 0.25))}>
                  <Icono nombre="mas" tam={20} />
                </button>
                <button className="cl-btn-icono" type="button" aria-label="Alejar" disabled={zoom <= 1} onClick={() => setZoom((z) => Math.max(1, z - 0.25))}>
                  <Icono nombre="menos" tam={20} />
                </button>
              </div>
              <div className="cw-f1-pagina-hoja" aria-hidden="true" style={{ transform: `scale(${zoom})` }}>
                <Icono nombre="documento" tam={32} />
                <i style={{ width: '70%' }} />
                <i />
                <i />
                <i style={{ width: '85%' }} />
                <i />
                <i style={{ width: '60%' }} />
                <i />
                <i style={{ width: '40%' }} />
              </div>
              <p className="cl-pie">
                Vista previa · página {pagina} de {PAGINAS}
              </p>
              <div className="cw-f1-visor__pagina">
                <button className="cl-btn-icono" type="button" aria-label="Página anterior" disabled={pagina === 1} onClick={() => setPagina(pagina - 1)}>
                  <Icono nombre="atras" tam={20} />
                </button>
                <span className="cl-dato">
                  {pagina} / {PAGINAS}
                </span>
                <button className="cl-btn-icono" type="button" aria-label="Página siguiente" disabled={pagina === PAGINAS} onClick={() => setPagina(pagina + 1)}>
                  <Icono nombre="adelante" tam={20} />
                </button>
              </div>
            </>
          )}
        </div>
        {movil && documento && (
          <a className="cl-btn cl-btn--secundario cl-btn--bloque cw-f1-m16" href={documento} download>
            <Icono nombre="descargar" />
            Guardar PDF
          </a>
        )}
        {ficha.verificar && (
          <>
            <h3 className="cl-h3 cw-f1-m16">Verifícalo por tu cuenta</h3>
            <p className="cl-cuerpo cw-f1-m8">{ficha.verificar}</p>
          </>
        )}
        <p className="cl-pie cl-texto-2 cw-f1-m8">Ocultamos los datos personales que no hacen falta para verificar.</p>
      </section>
    );
  },
);
