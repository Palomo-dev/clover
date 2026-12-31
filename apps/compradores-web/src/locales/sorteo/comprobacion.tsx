'use client';

/**
 * Lo que responde el verificador público (tableros VerifValido, VerifCamino, VerifGanador, VerifAnulado, VerifNoValido,
 * VerifLimite, VerifPdfBien, VerifPdfNo, VerifPdfMal y VerifSinClover). Estilos en `src/estilos/verificador.css`.
 *
 * La prueba de inclusión se recalcula aquí, en el navegador (`verificarPruebaInclusion`): no depende de lo que diga el
 * servidor.
 */
import Link from 'next/link';
import { useId, useMemo, useState, type ReactNode } from 'react';
import { InsigniaVerificado, SelloGarantias } from '@clover/ui-web';
import type { NombreIcono } from '@clover/tokens/iconos';
import {
  fecha,
  fechaHora,
  hora,
  huellaEnGrupos,
  miles,
  nivelDe,
  nombreLoteria,
  pesos,
  verificarPruebaInclusion,
  type ComprobacionSello,
  type RepositorioCompradores,
  type VerificacionBoleto,
} from '@clover/datos-compradores';
import { Icono } from '@/locales';
import { Dialogo } from '@/locales/kit';
import { TEXTO_ESTADO_NUMERO, estadoDeNorma } from '@/locales/estados-numero';
import { Cuadro, Datos, Ficha, Filas, Franja, Historia, copiarTexto, type PasoHistoria, type TonoFicha } from '@/locales/f2/comunes';
import { HuellaBoleto } from '@/locales/huella';
import { EnlaceDato } from './comun';

export const TEXTO_PRUEBA_NAVEGADOR = 'Lo comprobamos en tu navegador: el boleto coincide con lo que se selló.';
export const TEXTO_PRUEBA_FALLA =
  'Lo comprobamos en tu navegador y la prueba no llega al lote sellado. No uses este boleto como prueba hasta que Clover lo revise.';

export type VerificacionValida = Extract<VerificacionBoleto, { valido: true }>;
type Avisar = (texto: string, icono?: NombreIcono) => void;

/** «212 KB». */
export function tamanoArchivo(bytes?: number): string {
  if (bytes === undefined) return '';
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

export type TonoRespuesta = 'trebol' | 'ambar' | 'negro';

/** La respuesta: cabeza de color con el veredicto, y debajo el detalle. En celular la cabeza lleva el número en grande. */
export function Respuesta({
  tono,
  icono,
  titulo,
  texto,
  numero,
  children,
}: {
  tono: TonoRespuesta;
  /** Sin ícono va la insignia de Clover. */
  icono?: NombreIcono;
  titulo: string;
  texto: ReactNode;
  numero?: string;
  children?: ReactNode;
}) {
  const id = useId();
  return (
    <section className={`cw-respuesta cw-respuesta--${tono}`} aria-labelledby={id}>
      <header>
        {icono ? <Cuadro icono={icono} tono={tono === 'negro' ? 'blanco' : 'negro'} /> : <InsigniaVerificado tamano={40} decorativo className="cw-respuesta__insignia" />}
        <div>
          <h2 id={id} tabIndex={-1}>
            {titulo}
          </h2>
          <p>{texto}</p>
        </div>
        {numero && (
          <span className="cw-respuesta__numero" aria-hidden="true">
            {numero}
          </span>
        )}
      </header>
      {children && <div className="cw-respuesta__cuerpo">{children}</div>}
    </section>
  );
}

const TEXTO_RIFA = { en_venta: 'En venta', sorteo_pendiente: 'Ventas cerradas', sorteada: 'Sorteada', cancelada: 'Cancelada' } as const;

/** Número, rifa, rifador y nivel de garantías. */
function CabezaRifa({ numero, tono, rifa, rifador, verificado, v }: { numero: string; tono: TonoFicha; rifa: string; rifador: string; verificado: boolean; v?: VerificacionValida | undefined }) {
  return (
    <div className="cw-respuesta__rifa">
      <Ficha numero={numero} tono={tono} />
      <div>
        <h3>{v ? <Link href={`/rifas/${v.rifa.id}`}>{rifa}</Link> : rifa}</h3>
        <p>
          {rifador}
          {verificado && (
            <>
              {' '}
              <InsigniaVerificado tamano={16} decorativo />
              <span className="cl-oculto">, rifador verificado</span>
            </>
          )}
        </p>
      </div>
      {v && <SelloGarantias nivel={nivelDe(v.rifa)} />}
    </div>
  );
}

/** El boleto existe y no está anulado. `v` sale del código; `c`, del sello (código, QR o PDF). */
export function BoletoReal({
  codigo,
  v,
  c,
  consultado,
  alAviso,
}: {
  codigo: string;
  v?: VerificacionValida | undefined;
  c?: ComprobacionSello | undefined;
  consultado: Date;
  alAviso: Avisar;
}) {
  const [pasos, setPasos] = useState(false);
  const d = c?.datos;
  const sello = c?.sello;
  // La prueba se recalcula aquí: hoja = SHA-256(0x00 ‖ huella) hasta la raíz sellada.
  const prueba = sello?.prueba;
  const pruebaOk = useMemo(() => (prueba ? verificarPruebaInclusion(prueba) : undefined), [prueba]);
  const dudoso = pruebaOk === false || (!c && v?.hashCoincide === false);

  const estado = v?.boleto.estado;
  const gano = estado === 'ganador';
  const numero = v?.boleto.numero ?? d?.numero ?? '';
  const fechaSorteo = v?.rifa.fechaSorteo ?? d?.fechaSorteo ?? '';
  const loteria = v ? v.rifa.loteria : d?.loteria;
  // El número solo se muestra si la rifa tiene las cinco garantías.
  const autorizacion = (v ? nivelDe(v.rifa) === 'cinco' && v.rifa.garantias.autorizacion : d?.autorizacion) || 'Todavía no tiene';
  const estadoNumero = v ? estadoDeNorma(v.boleto.estadoColjuegos) : null;

  const situacion =
    v?.rifa.estado === 'cancelada'
      ? 'La rifa se canceló'
      : gano
        ? `Sorteada el ${fecha(fechaSorteo)}`
        : estado === 'no_ganador'
          ? `No ganó el sorteo del ${fecha(fechaSorteo)}`
          : estado
            ? 'Participa en el sorteo'
            : (d?.estado ?? '');
  const porPdf = c?.comprobadoCon === 'pdf';

  return (
    <Respuesta
      tono={dudoso ? 'ambar' : 'trebol'}
      {...(dudoso ? { icono: 'alerta' as const } : {})}
      titulo={dudoso ? 'La prueba no coincide' : porPdf ? 'El PDF es auténtico' : gano ? 'Es real y ganó' : 'Es real'}
      texto={
        <>
          <span className="cw-nowrap">{codigo}</span> · {dudoso ? 'Espera a que Clover lo revise' : porPdf ? 'Coincide con lo que se selló' : situacion}
        </>
      }
      numero={numero}
    >
      <CabezaRifa
        numero={numero}
        tono={gano ? 'ganador' : estado === 'no_ganador' ? 'no' : 'elegido'}
        rifa={v?.rifa.nombre ?? d?.rifa ?? ''}
        rifador={v?.rifador.nombre ?? d?.rifador ?? ''}
        verificado={v?.rifador.verificado ?? d?.rifadorVerificado ?? false}
        v={v}
      />
      <Datos
        datos={[
          ['Titular', v?.boleto.titular ?? d?.titular],
          d?.documentoTerminaEn && ['Documento', `*${d.documentoTerminaEn}`],
          estadoNumero ? ['Número', TEXTO_ESTADO_NUMERO[estadoNumero]] : d && !v && ['Boleto', d.estado],
          v && ['Rifa', TEXTO_RIFA[v.rifa.estado]],
          v?.rifa.resultado && (v.rifa.loteria ? ['Premio mayor', v.rifa.resultado.premioMayor] : ['Ganó el', v.rifa.resultado.numeroGanador]),
          ['Sorteo', fecha(fechaSorteo)],
          loteria ? ['Lotería', loteria] : ['Se elige con', d?.tipoSorteo ?? 'Número aleatorio'],
          // La comprobación por código no siempre trae el valor: sin él no se muestra la fila (nunca «$ 0»).
          d && d.valor > 0 && ['Valor', pesos(d.valor)],
        ]}
      />
      <details className="cw-respuesta__mas">
        <summary>
          Ver todos los datos
          <Icono nombre="abajo" tam={20} />
        </summary>
        <Filas
          datos={[
            d && ['Vendido', `${fechaHora(d.vendidoEn)} · ${d.canal}${d.municipio ? `, ${d.municipio}` : ''}`],
            !d && v && ['Vendido', fechaHora(v.boleto.compradoEn)],
            d && ['Tipo de sorteo', d.tipoSorteo],
            ['Hora del sorteo', fechaHora(fechaSorteo)],
            d && ['Premio', d.valorPremio > 0 ? `${d.premio} · ${pesos(d.valorPremio)}` : d.premio],
            d && ['El premio se reclama', `Hasta ${d.caducaPremio.charAt(0).toLowerCase()}${d.caducaPremio.slice(1)}`],
            ['Autorización', autorizacion],
          ]}
        />
      </details>

      {pruebaOk === false ? (
        <Franja icono="alerta" tono="ambar">
          {TEXTO_PRUEBA_FALLA}
        </Franja>
      ) : (
        sello &&
        (c.resultado === 'valido_sellado' ? (
          <Franja icono="check" tono="menta">
            {pruebaOk ? TEXTO_PRUEBA_NAVEGADOR : 'El boleto coincide con lo que se selló.'}
          </Franja>
        ) : (
          <Franja icono="reloj">El sello público está en camino. Puede tardar unas horas; el boleto ya es válido.</Franja>
        ))
      )}

      {sello && c && (
        <section className="cw-respuesta__huella" aria-label="Huella del boleto">
          <div>
            <h3>Huella del boleto</h3>
            <button
              type="button"
              className="cl-btn cl-btn--secundario cl-btn--compacto"
              onClick={() => void copiarTexto(c.huellas.sellada).then((ok) => alAviso(ok ? 'Copiamos la huella' : 'No pudimos copiarla. Selecciónala a mano', ok ? 'check' : 'alerta'))}
            >
              <Icono nombre="copiar" tam={20} />
              Copiar huella
            </button>
          </div>
          <p className="cw-huella-2026">
            <span>{huellaEnGrupos(c.huellas.sellada)}</span>
          </p>
          <Filas
            datos={[
              sello.registro.fechaBloque ? ['Sellado el', fechaHora(sello.registro.fechaBloque)] : ['Huella guardada el', fechaHora(sello.huellaGuardadaEn)],
              ['Registro', sello.registro.bloque !== undefined ? `Bitcoin · Bloque ${miles(sello.registro.bloque)}` : 'En camino'],
            ]}
          />
          <div className="cw-respuesta__acciones">
            <EnlaceDato url={sello.registro.enlacePrueba} className="cl-btn" descarga alNoDisponible={(t) => alAviso(t, 'info')}>
              <Icono nombre="descargar" />
              Descargar la prueba .ots
            </EnlaceDato>
            <button type="button" className="cl-btn cl-btn--secundario" onClick={() => setPasos(true)}>
              Comprobarlo sin Clover
            </button>
            <EnlaceDato url={sello.registro.enlaceBloque} className="cw-enlace" alNoDisponible={(t) => alAviso(t, 'info')}>
              Ver el bloque
            </EnlaceDato>
          </div>
        </section>
      )}
      {!sello && v && <HuellaBoleto className="cw-respuesta__a09" {...(v.hash ? { hash: v.hash } : {})} {...(v.hashCoincide === undefined ? {} : { coincide: v.hashCoincide })} />}

      <p className="cw-respuesta__pie">
        Consultado el {fecha(consultado)} a las {hora(consultado)}. {c?.privacidad ?? 'Mostramos el titular con iniciales.'}
      </p>
      {v && <HistoriaRifa v={v} />}

      <Dialogo
        abierto={pasos}
        alCerrar={() => setPasos(false)}
        titulo="Compruébalo sin Clover"
        className="cw-pie-apilado"
        pie={
          <>
            <button type="button" className="cl-btn cl-btn--secundario" onClick={() => setPasos(false)}>
              Cerrar
            </button>
            <EnlaceDato url={sello?.registro.enlacePrueba} className="cl-btn" descarga alNoDisponible={(t) => alAviso(t, 'info')}>
              <Icono nombre="descargar" />
              Descargar la prueba .ots
            </EnlaceDato>
          </>
        }
      >
        <p>Cualquier persona puede hacerlo con herramientas públicas.</p>
        <ol className="cw-sin-clover">
          {SIN_CLOVER.map(([titulo, texto], i) => (
            <li key={titulo}>
              <span aria-hidden="true">{i + 1}</span>
              <div>
                <b>{titulo}</b>
                <p>{texto}</p>
              </div>
            </li>
          ))}
        </ol>
      </Dialogo>
    </Respuesta>
  );
}

const SIN_CLOVER = [
  ['Descarga la prueba .ots', 'Es el recibo del sello de este boleto.'],
  ['Ábrela en el sitio de OpenTimestamps', 'Es un proyecto público, ajeno a Clover.'],
  ['Compara la huella', 'Debe ser igual a la que aparece aquí y en tu PDF.'],
] as const;

export function BoletoAnulado({ v }: { v: VerificacionValida }) {
  return (
    <Respuesta tono="negro" icono="cerrar" titulo="Está anulado" texto="Ya no participa. Ese número no se vuelve a vender." numero={v.boleto.numero}>
      <CabezaRifa numero={v.boleto.numero} tono="no" rifa={v.rifa.nombre} rifador={v.rifador.nombre} verificado={v.rifador.verificado} v={v} />
      {v.anulacion && (
        <Datos
          columnas={2}
          datos={[
            ['Anulado el', fecha(v.anulacion.fecha)],
            ['Motivo', v.anulacion.motivo],
          ]}
        />
      )}
      <HistoriaRifa v={v} />
    </Respuesta>
  );
}

/** Une con « · » lo que haya: un paso puede llegar sin fecha. */
const unir = (...partes: (string | undefined)[]) => partes.filter(Boolean).join(' · ');

/** Lo que ya pasó con la rifa y lo que falta. */
function HistoriaRifa({ v }: { v: VerificacionValida }) {
  const { historial, rifa } = v;
  const primero = historial.findIndex((h) => !h.hecho);
  // «En venta» es un periodo: sigue en curso hasta el cierre de ventas.
  const enCurso = historial.findIndex((h) => h.enCurso);
  const actual = enCurso >= 0 ? enCurso : primero > 0 && historial[primero - 1]?.titulo === 'En venta' ? primero - 1 : primero;
  const aprobada = nivelDe(rifa) === 'verificada';

  const texto = (titulo: string, en: string, hecho: boolean): string => {
    switch (titulo) {
      case 'Rifa autorizada':
        return unir(fecha(en), aprobada ? '' : rifa.garantias.autorizacion);
      case 'Revisada y aprobada por Clover':
        return unir(fecha(en), 'Rifador y premio verificados');
      case 'En venta':
        return unir(en && `Desde el ${fecha(en)}`, `${miles(rifa.vendidos)} de ${miles(rifa.cantidadBoletos)} vendidos`);
      case 'Cierre de ventas':
        return fechaHora(en);
      case 'Sorteo':
        return unir(fechaHora(en), nombreLoteria(rifa.loteria));
      case 'Resultado':
        return hecho && rifa.resultado
          ? `${rifa.loteria ? `Premio mayor ${rifa.resultado.premioMayor}${rifa.resultado.serie ? `, serie ${rifa.resultado.serie}` : ''}. ` : ''}Ganó el ${rifa.resultado.numeroGanador}`
          : 'Se publica aquí';
      default:
        return hecho ? 'Entregado' : rifa.estado === 'sorteada' ? 'Por coordinar' : 'Después del sorteo';
    }
  };
  const pasos: PasoHistoria[] = historial.map((h, i) => ({
    titulo: h.titulo === 'Rifa autorizada' && aprobada ? 'Rifa aprobada por Clover' : h.titulo,
    texto: texto(h.titulo, h.fecha, h.hecho),
    estado: i === actual ? 'actual' : h.hecho ? 'hecho' : 'pendiente',
  }));
  return (
    <section className="cw-respuesta__historia">
      <h3>Historia de la rifa</h3>
      <Historia pasos={pasos} etiqueta="Historia de la rifa" />
    </section>
  );
}

/** El PDF (o el QR) dice algo distinto a lo que se selló: tabla, reporte y el boleto real. */
export function NoCoincide({ c, repo, alVerReal }: { c: ComprobacionSello; repo: RepositorioCompradores; alVerReal: () => void }) {
  const [reporte, setReporte] = useState<{ estado: 'nada' | 'enviando' | 'listo' | 'error'; mensaje?: string }>({ estado: 'nada' });
  const pdf = c.comprobadoCon === 'pdf';
  const reportar = async () => {
    setReporte({ estado: 'enviando' });
    try {
      const r = await repo.reportarArchivo({ codigo: c.codigo, ...(c.archivo?.hash ? { hashArchivo: c.archivo.hash } : {}), diferencias: c.diferencias });
      setReporte({ estado: 'listo', mensaje: r.mensaje });
    } catch {
      setReporte({ estado: 'error' });
    }
  };
  // Del PDF se comparan todos los datos: los que no están en las diferencias son iguales.
  const iguales: [string, string][] = pdf
    ? [
        ['Número', c.datos.numero],
        ['Titular', c.datos.titular],
        ...(c.datos.valor > 0 ? [['Valor', pesos(c.datos.valor)] as [string, string]] : []),
        ['Compra', fecha(c.datos.vendidoEn)],
      ]
    : [];
  const filas = [
    ...iguales.map(([dato, valor]) => c.diferencias.find((x) => x.dato === dato) ?? { dato, enArchivo: valor, sellado: valor }),
    ...c.diferencias.filter((x) => !iguales.some(([dato]) => dato === x.dato)),
  ];
  return (
    <Respuesta tono="ambar" icono="alerta" titulo={pdf ? 'Este PDF fue cambiado' : 'Este QR fue cambiado'} texto={`No uses este ${pdf ? 'archivo' : 'QR'} como prueba`}>
      <table className="cw-diferencias">
        <caption className="cl-oculto">Lo que dice {pdf ? 'el archivo' : 'el QR'} y lo que se selló</caption>
        <thead>
          <tr>
            <th scope="col">Dato</th>
            <th scope="col">{pdf ? 'En el archivo' : 'En el QR'}</th>
            <th scope="col">Lo que se selló</th>
          </tr>
        </thead>
        <tbody>
          {filas.map((x) => (
            <tr key={x.dato}>
              <th scope="row">{x.dato}</th>
              <td>
                <span>{x.enArchivo}</span>
                {x.enArchivo !== x.sellado && (
                  <span className="cw-diferencias__no">
                    <Icono nombre="alerta" tam={16} />
                    No coincide
                  </span>
                )}
              </td>
              <td>{x.sellado}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="cw-respuesta__acciones">
        <button type="button" className="cl-btn" onClick={() => void reportar()} disabled={reporte.estado === 'enviando' || reporte.estado === 'listo'} aria-busy={reporte.estado === 'enviando' || undefined}>
          {reporte.estado === 'listo' ? 'Archivo reportado' : reporte.estado === 'enviando' ? 'Reportando…' : pdf ? 'Reportar este archivo' : 'Reportar este QR'}
        </button>
        <button type="button" className="cl-btn cl-btn--secundario" onClick={alVerReal}>
          Ver el boleto real
        </button>
      </div>
      <p className="cw-respuesta__pie" role="status">
        {reporte.estado === 'listo' ? reporte.mensaje : reporte.estado === 'error' ? 'No pudimos enviar el reporte. Intenta de nuevo.' : 'El reporte le llega al equipo de Clover.'}
      </p>
    </Respuesta>
  );
}
