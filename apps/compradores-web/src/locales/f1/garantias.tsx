'use client';

/**
 * C3 · Garantías: lo que de verdad se cumple en esa rifa y el visor del comprobante (tableros Garantias,
 * GarantiasCinco, Comprobante y GarantiasT). Una rifa «Verificada por Clover» solo afirma lo que Clover revisó;
 * autorización, entrega respaldada y derechos salen con reloj hasta que existan.
 */
import { forwardRef, useState, type ReactNode } from 'react';
import { nivelDe, pesos, porcentaje, type Comprobante, type ParametrosCompra, type PremioRifa, type Rifa, type Rifador } from '@clover/datos-compradores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { BotonIcono, Icono, useIdioma } from '@clover/ui-web';
import { useRepositorio } from '@/datos/proveedor';
import { cuantosPremios, esCombo, palabraPremio } from '../compra2026/combo';

export type TipoGarantia = Comprobante['tipo'];
export const ORDEN_GARANTIAS: TipoGarantia[] = ['rifador', 'premio', 'autorizacion', 'poliza', 'derechos'];

export interface FichaGarantia {
  tipo: TipoGarantia;
  icono: NombreIcono;
  titulo: string;
  /** Lo que se dice en la ficha, en pocas palabras. */
  corto: string;
  descripcion: string;
  /** Número del comprobante; vacío si todavía no existe. */
  dato: string;
  cumplida: boolean;
  /** Título del documento en el visor: «Factura del premio». */
  documento: string;
  /** Primera línea del documento: «Factura N.º 000000». */
  encabezado: string;
  filas: { rotulo: string; valor: string }[];
  /** «Verifícalo por tu cuenta». */
  verificar: string;
}

const NIT = '000.000.000-0';
const NUMERO = 'N.º 000000';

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
  const g = rifa.garantias;
  const cinco = nivelDe(rifa) === 'cinco';
  const emitido = rifa.precioBoleto * rifa.cantidadBoletos;
  const pb = parametros?.derechosExplotacionPb;
  const derechos = pb !== undefined ? Math.round((emitido * pb) / 10000) : null;
  const textoDerechos = parametros?.textos.derechosExplotacion;
  const premioMinimo = parametros?.textos.premioMinimo;
  const combo = esCombo(rifa) ? cuantosPremios(rifa) : 0;
  switch (tipo) {
    case 'rifador':
      return {
        tipo,
        icono: 'verificado',
        titulo: 'Rifador verificado',
        corto: 'Identidad y empresa revisadas',
        cumplida: g.rifadorVerificado,
        descripcion: 'Revisamos la identidad del representante y los documentos de la empresa.',
        dato: `NIT ${NIT} · ${rifador.enCloverDesde}`,
        documento: 'Documentos de la empresa',
        encabezado: rifador.nombre,
        filas: [
          { rotulo: 'NIT', valor: NIT },
          { rotulo: 'Razón social', valor: rifador.nombre },
          { rotulo: 'Ciudad', valor: rifador.ciudad },
          { rotulo: 'Verificado', valor: rifador.enCloverDesde },
        ],
        verificar: `Puedes confirmar el registro de la empresa en la cámara de comercio con el NIT ${NIT}.`,
      };
    case 'premio':
      return {
        tipo,
        icono: 'premio',
        titulo: combo ? `Los ${combo} premios verificados` : 'Premio verificado',
        corto: !combo ? 'Factura revisada' : rifa.premios?.every((p) => p.tipo === 'articulo') ? 'Una factura por cada uno' : 'Uno por uno, con sus papeles',
        cumplida: g.premioVerificado,
        // El mínimo es de ley solo para la rifa autorizada: en las demás no se menciona.
        descripcion: combo
          ? papelesDelCombo(rifa.premios ?? [])
          : `Revisamos la factura y el serial. Es nuevo y está a nombre del rifador.${
              cinco ? ` Vale el ${porcentaje(rifa.valorPremio, emitido)} % del total de boletos${premioMinimo ? `; el mínimo exigido es el ${premioMinimo}` : ', por encima del mínimo exigido'}.` : ''
            }`,
        dato: combo ? `${rifa.premios?.filter((p) => p.revisado !== false).length ?? combo} de ${combo} revisados` : `Factura ${NUMERO}`,
        documento: 'Factura del premio',
        encabezado: `Factura ${NUMERO}`,
        filas: [
          { rotulo: 'Factura', valor: NUMERO },
          { rotulo: 'A nombre de', valor: rifador.nombre },
          { rotulo: 'Valor', valor: pesos(rifa.valorPremio, rifa.moneda) },
          { rotulo: 'Serial', valor: 'Marcador' },
        ],
        verificar: `Puedes confirmar la factura con quien la expidió usando el número ${NUMERO}.`,
      };
    case 'autorizacion':
      return {
        tipo,
        icono: 'autorizacion',
        titulo: cinco ? 'Autorizada' : 'Autorización',
        corto: g.autorizacion,
        cumplida: cinco,
        descripcion: cinco ? 'Permiso para operar esta rifa, expedido por la autoridad.' : 'Todavía no. Aquí saldrá el número cuando exista.',
        dato: cinco ? g.autorizacion : '',
        documento: 'Autorización de la rifa',
        encabezado: g.autorizacion,
        filas: [
          { rotulo: 'Resolución', valor: g.autorizacion },
          { rotulo: 'Expedida el', valor: 'DD/MM/AAAA' },
          { rotulo: 'Rifa', valor: rifa.nombre },
        ],
        verificar: `Puedes confirmar esta autorización con la autoridad que la expidió usando la ${g.autorizacion}.`,
      };
    case 'poliza':
      // El respaldo de Clover no es una póliza ni un seguro: aquí no se menciona a una aseguradora.
      if (g.respaldo)
        return {
          tipo,
          icono: 'poliza',
          titulo: 'Entrega respaldada',
          corto: 'Clover S.A.S. responde si no te entregan',
          cumplida: true,
          descripcion: combo
            ? 'Si falta uno, Clover S.A.S. responde por ese premio. No es un seguro ni una póliza.'
            : 'Clover S.A.S. responde ante quien gane si el rifador no entrega el premio. No es un seguro ni una póliza.',
          dato: `Respaldo ${g.respaldo} · ${pesos(rifa.valorPremio, rifa.moneda)}`,
          documento: 'Respaldo de la entrega',
          encabezado: `Respaldo ${g.respaldo}`,
          filas: [
            { rotulo: 'Número', valor: g.respaldo },
            { rotulo: 'Valor del premio', valor: pesos(rifa.valorPremio, rifa.moneda) },
          ],
          verificar: `Puedes consultar este respaldo en Clover con el número ${g.respaldo}.`,
        };
      return {
        tipo,
        icono: 'poliza',
        titulo: 'Entrega respaldada',
        corto: combo ? `Póliza por ${pesos(rifa.valorPremio, rifa.moneda)}` : 'Una aseguradora responde por el valor total',
        cumplida: cinco,
        descripcion: cinco ? (combo ? 'Si falta uno, una aseguradora responde por ese premio.' : 'Si el rifador no entrega, una aseguradora responde por el valor total del premio.') : 'Todavía no. Aquí saldrá quién responde por la entrega.',
        dato: cinco ? `${g.poliza} · ${pesos(rifa.valorPremio, rifa.moneda)}` : '',
        documento: 'Póliza de la entrega',
        encabezado: g.poliza,
        filas: [
          { rotulo: 'Número', valor: soloNumero(g.poliza) },
          { rotulo: 'Aseguradora', valor: 'Aseguradora aliada' },
          { rotulo: 'Valor asegurado', valor: pesos(rifa.valorPremio, rifa.moneda) },
          { rotulo: 'Vigencia', valor: 'DD/MM/AAAA a DD/MM/AAAA' },
        ],
        verificar: `Puedes confirmar esta póliza directamente con la aseguradora usando el número ${soloNumero(g.poliza)}.`,
      };
    case 'derechos':
      return {
        tipo,
        icono: 'derechos-pagados',
        titulo: 'Derechos pagados',
        corto: textoDerechos ? `${textoDerechos} del total de boletos` : 'El rifador pagó por adelantado',
        cumplida: cinco,
        descripcion: cinco ? `El rifador pagó por adelantado ${textoDerechos ? `el ${textoDerechos} del total de boletos` : 'los derechos de explotación'}.` : 'Todavía no. Se pagan al autorizar la rifa.',
        dato: cinco ? (derechos !== null ? `${g.derechos} · ${pesos(derechos, rifa.moneda)}` : g.derechos) : '',
        documento: 'Pago de los derechos',
        encabezado: g.derechos,
        filas: [
          { rotulo: 'Comprobante', valor: soloNumero(g.derechos) },
          ...(derechos !== null ? [{ rotulo: 'Valor', valor: pesos(derechos, rifa.moneda) }] : []),
          ...(textoDerechos ? [{ rotulo: 'Base', valor: `${textoDerechos} de ${pesos(emitido, rifa.moneda)}` }] : []),
          { rotulo: 'Pagado el', valor: 'DD/MM/AAAA' },
        ],
        verificar: `Puedes confirmar este pago con la autoridad que recibió los derechos usando el comprobante ${soloNumero(g.derechos)}.`,
      };
  }
}

/** «La factura del carro y de la moto, y el certificado y el avalúo del apartamento.» */
function papelesDelCombo(premios: PremioRifa[]): string {
  const juntos = (n: string[]) => (n.length < 2 ? (n[0] ?? '') : `${n.slice(0, -1).join(', ')} y ${n[n.length - 1]}`);
  const vivienda = premios.find((p) => p.tipo === 'vivienda');
  const vehiculos = premios.filter((p) => p.tipo === 'vehiculo').map((p) => (palabraPremio(p) === 'Moto' ? 'de la moto' : 'del carro'));
  const articulos = premios.some((p) => !p.tipo || p.tipo === 'articulo');
  if (!vivienda && vehiculos.length === 0) return 'Revisamos la factura y el serial de cada uno. Son nuevos y están a nombre del rifador.';
  const partes = [
    ...(vehiculos.length ? [`la factura ${juntos(vehiculos)}`] : []),
    ...(articulos ? ['la de los demás'] : []),
    ...(vivienda ? [`el certificado y el avalúo de ${/^casa/i.test(vivienda.nombre) ? 'la casa' : 'el apartamento'}`.replace('de el ', 'del ')] : []),
  ];
  const texto = partes.length === 2 ? partes.join(', y ') : juntos(partes);
  return `${texto.charAt(0).toUpperCase()}${texto.slice(1)}.`;
}

/**
 * El comprobante de un premio del combo: su papel principal y lo que se revisó. Con la API no hay números de
 * factura ni archivo por premio: se dice lo que el servidor da.
 */
export function comprobanteDePremio(ficha: FichaGarantia, premio: PremioRifa): FichaGarantia {
  const datos = premio.datos ?? [];
  const matricula = premio.tipo === 'vivienda' ? datos.find((d) => /matr[ií]cula/i.test(d.rotulo))?.valor : undefined;
  return {
    ...ficha,
    documento: premio.papeles?.[0] ?? 'Papeles del premio',
    encabezado: matricula ? `Matrícula inmobiliaria ${matricula}` : premio.nombre,
    filas: [
      { rotulo: 'Premio', valor: premio.nombre },
      { rotulo: 'Valor', valor: pesos(premio.valor, premio.moneda) },
      ...datos,
      ...((premio.papeles?.length ?? 0) > 1 ? [{ rotulo: 'También revisamos', valor: (premio.papeles ?? []).slice(1).join(' · ') }] : []),
    ],
    verificar: '',
  };
}

/** Con la API, los datos del comprobante son los del servidor: nada de marcadores. Con los de ejemplo, la ficha queda igual. */
export function conComprobante(ficha: FichaGarantia, comprobantes: Comprobante[]): FichaGarantia {
  const c = comprobantes.find((x) => x.tipo === ficha.tipo);
  if (!c || c.cumplida === undefined) return ficha;
  const nit = c.datos.find((d) => d.rotulo === 'NIT')?.valor;
  return {
    ...ficha,
    titulo: c.titulo,
    cumplida: c.cumplida,
    descripcion: c.descripcion ?? ficha.descripcion,
    dato: c.dato ?? '',
    encabezado: c.dato ?? c.titulo,
    filas: c.datos,
    verificar: ficha.tipo === 'premio' ? '' : nit ? ficha.verificar.replace(NIT, nit) : ficha.verificar,
  };
}

/** Las de esa rifa: primero las que cumple, después las que todavía no. */
export function garantiasDe(rifa: Rifa, rifador: Rifador, parametros?: ParametrosCompra | null, comprobantes: Comprobante[] = []): FichaGarantia[] {
  const todas = ORDEN_GARANTIAS.map((t) => conComprobante(fichaGarantia(t, rifa, rifador, parametros), comprobantes));
  return [...todas.filter((f) => f.cumplida), ...todas.filter((f) => !f.cumplida)];
}

const PAGINAS = 2;
const RENGLONES = [70, 90, 85, 40, 92, 88, 60, 82, 35];

/** El documento trae datos de personas: se dice que existe, no se dibuja uno. */
export const SIN_DOCUMENTO = 'No publicamos el documento porque trae datos personales.';

/**
 * El comprobante: título, datos y «Verifícalo por tu cuenta». Con el servidor no hay documento público, así que solo
 * van los datos que revisó Clover; la hoja con páginas y acercar es del ejemplo.
 * `acciones` va junto a Descargar («Ver en grande»); `grande` es la versión del diálogo.
 */
export const VisorComprobante = forwardRef<
  HTMLHeadingElement,
  { ficha: FichaGarantia; archivo?: string; id?: string; acciones?: ReactNode; /** Las pestañas de un combo. */ antes?: ReactNode; grande?: boolean; sinTitulo?: boolean }
>(function VisorComprobante({ ficha, archivo, id, acciones, antes, grande, sinTitulo }, titulo) {
  const { modo } = useRepositorio();
  const { t } = useIdioma();
  const conHoja = modo !== 'api';
  const [pagina, setPagina] = useState(1);
  const [zoom, setZoom] = useState(1);
  const idTitulo = `${id ?? 'comprobante'}-titulo`;
  const acercar = (paso: number) => setZoom((z) => Math.min(2, Math.max(1, z + paso)));
  return (
    <section className={`cw-visor${grande ? ' cw-visor--grande' : ''}`} id={id} aria-labelledby={idTitulo}>
      {antes}
      <div className="cw-visor__cabeza">
        <div>
          <h2 id={idTitulo} ref={titulo} tabIndex={-1} className={sinTitulo ? 'cl-oculto' : undefined}>
            {ficha.documento}
          </h2>
          <p>Revisado por Clover</p>
        </div>
        <div className="cw-visor__acciones">
          {conHoja && (
            <>
              <BotonIcono icono="menos" variante="relleno" tamanoIcono={20} etiqueta="Alejar" deshabilitado={zoom <= 1} onClick={() => acercar(-0.25)} />
              <BotonIcono icono="mas" variante="relleno" tamanoIcono={20} etiqueta="Acercar" deshabilitado={zoom >= 2} onClick={() => acercar(0.25)} />
            </>
          )}
          {archivo && (
            <a className="cl-btn-icono cl-btn-icono--relleno" href={archivo} download aria-label="Guardar PDF">
              <Icono nombre="descargar" tamano={20} />
            </a>
          )}
          {conHoja && acciones}
        </div>
      </div>
      {!conHoja && (
        <>
          <dl className="cw-visor__datos">
            {ficha.filas.map((f) => (
              <div key={f.rotulo}>
                <dt>{f.rotulo}</dt>
                <dd>{f.valor}</dd>
              </div>
            ))}
          </dl>
          <div className="cw-visor__pie">
            <p>
              <Icono nombre="candado" tamano={20} />
              {archivo ? 'Ocultamos los datos personales del documento.' : t(SIN_DOCUMENTO)}
            </p>
          </div>
        </>
      )}
      {conHoja && (
      <div
        className="cw-visor__hoja"
        role="group"
        aria-label={`Vista previa de ${ficha.documento}, página ${pagina} de ${PAGINAS}`}
        tabIndex={zoom > 1 ? 0 : undefined}
        onWheel={(e) => {
          if (e.ctrlKey || e.altKey) acercar(e.deltaY < 0 ? 0.25 : -0.25);
        }}
      >
          <div className="cw-visor__papel" style={{ zoom }}>
            <p className="cw-visor__encabezado">{pagina === 1 ? ficha.encabezado : 'Anexos'}</p>
            {pagina === 1 && (
              <dl>
                {ficha.filas.map((f) => (
                  <div key={f.rotulo}>
                    <dt>{f.rotulo}</dt>
                    <dd>{f.valor}</dd>
                  </div>
                ))}
              </dl>
            )}
            {(pagina === 1 ? RENGLONES.slice(4) : RENGLONES).map((ancho, i) => (
              <span key={i} aria-hidden="true" className="cw-visor__renglon" style={{ width: `${ancho}%` }} />
            ))}
            <p className="cw-visor__ejemplo">Documento de ejemplo</p>
          </div>
      </div>
      )}
      {conHoja && (
      <div className="cw-visor__pie">
        <p>
          <Icono nombre="candado" tamano={20} />
          Ocultamos los datos personales del documento.
        </p>
        <div>
          <span aria-live="polite">
            {pagina} de {PAGINAS}
          </span>
          <BotonIcono icono="atras" variante="relleno" tamanoIcono={20} etiqueta="Página anterior" deshabilitado={pagina === 1} onClick={() => setPagina(pagina - 1)} />
          <BotonIcono icono="adelante" variante="relleno" tamanoIcono={20} etiqueta="Página siguiente" deshabilitado={pagina === PAGINAS} onClick={() => setPagina(pagina + 1)} />
        </div>
      </div>
      )}
      {ficha.verificar && (
        <div className="cw-visor__verificar">
          <h3>Verifícalo por tu cuenta</h3>
          <p>{ficha.verificar}</p>
        </div>
      )}
    </section>
  );
});
