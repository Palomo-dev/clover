'use client';

/**
 * TC2 · Verificador público (amplía C15): el resultado con el sello (válido y sellado, válido con el sello en camino,
 * no coincide), la zona para soltar o elegir el PDF del boleto y el reporte del archivo alterado.
 *
 * La prueba de inclusión se recalcula aquí, en el navegador (`verificarPruebaInclusion`, SHA-256 en JavaScript): no
 * depende de lo que diga el servidor. La mesa web (TC2d) y la de celular (TC2b, TC2c) muestran lo mismo con otra
 * disposición: los textos que cambian llevan `cw-s-ancho` (≥ 1024) o `cw-s-angosto` (< 1024).
 */
import { InsigniaVerificado } from '@clover/ui-web';
import { useId, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react';
import {
  fecha,
  fechaHora,
  hora,
  huellaCorta,
  huellaEnGrupos,
  miles,
  nombreLoteria,
  pesos,
  verificarPruebaInclusion,
  type ComprobacionSello,
  type RepositorioCompradores,
} from '@clover/datos-compradores';
import { Dialogo, Icono } from '@/locales';
import { EnlaceDato } from './comun';

/** «Lo comprobamos en tu navegador…» [pendiente de comp/] */
export const TEXTO_PRUEBA_NAVEGADOR = 'Lo comprobamos en tu navegador: la huella de este boleto está en el lote que quedó sellado.';
export const TEXTO_PRUEBA_FALLA =
  'Lo comprobamos en tu navegador y la prueba no llega al lote sellado. No uses este boleto como prueba hasta que Clover lo revise.';

/** «212 KB». */
export function tamanoArchivo(bytes?: number): string {
  if (bytes === undefined) return '';
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

/** Texto con el código del boleto en Geist Mono (como «El código <span class="cl-dato">CLV-…</span> existe…»). */
function conCodigo(texto: string, codigo: string): ReactNode {
  const i = texto.indexOf(codigo);
  if (i < 0) return texto;
  return (
    <>
      {texto.slice(0, i)}
      <span className="cl-dato">{codigo}</span>
      {texto.slice(i + codigo.length)}
    </>
  );
}

/**
 * Resultado con el sello (TC2b, TC2c, TC2d). `historial` es la línea de tiempo de C15 cuando se comprobó con el código.
 */
export function ResultadoSello({
  c,
  repo,
  alOtro,
  alAviso,
  historial,
}: {
  c: ComprobacionSello;
  repo: RepositorioCompradores;
  alOtro: () => void;
  alAviso: (texto: string) => void;
  historial?: ReactNode;
}) {
  const [pasos, setPasos] = useState(false);
  const idTitulo = useId();
  const comprobado = new Date(c.comprobadoEn);
  // La prueba de Merkle se recalcula aquí: hoja = SHA-256(0x00 ‖ huella) hasta la raíz sellada.
  const pruebaOk = useMemo(() => (c.sello.prueba ? verificarPruebaInclusion(c.sello.prueba) : undefined), [c.sello.prueba]);
  const noCoincide = c.resultado === 'no_coincide';
  const meta = (
    <>
      {c.comprobadoCon === 'pdf' && c.archivo ? (
        <>
          Archivo <b>{c.archivo.nombre}</b>
        </>
      ) : (
        <>
          Comprobado con {c.comprobadoCon === 'qr' ? 'el QR' : 'el código'} <b>{c.codigo}</b>
        </>
      )}{' '}
      · {fecha(comprobado)} · {hora(comprobado)}
    </>
  );

  if (noCoincide) return <NoCoincide c={c} repo={repo} meta={meta} alOtro={alOtro} />;

  const d = c.datos;
  const r = c.sello.registro;
  const sellado = c.resultado === 'valido_sellado';

  return (
    <>
      <section className="cw-s-resultado" aria-live="polite" aria-labelledby={idTitulo}>
        <div className="cw-s-resultado__cabeza">
          <span className="cl-icono-caja cl-icono-caja--verde cw-s-caja-resultado">
            <Icono nombre="verificado" />
          </span>
          <div>
            <h2 className="cl-h3 cw-s-resultado__titulo" id={idTitulo} tabIndex={-1}>
              {c.titulo}
            </h2>
            <p className="c2-meta cw-s-angosto">{meta}</p>
            <p className="c2-meta cw-s-ancho">
              {c.huellas.coinciden ? 'Las dos huellas coinciden' : c.sello.estadoTexto} · {fecha(comprobado)} · {hora(comprobado)}
            </p>
          </div>
        </div>

        <div className="cw-s-resultado__cuerpo">
          <div className="cw-s-resultado__col">
            <div className="s-gris s-pila-2 cw-s-angosto">
              <p className="cl-cuerpo-fuerte">{c.huellas.coinciden ? 'Las dos huellas coinciden' : 'Las huellas no coinciden'}</p>
              <dl className="c2-datos">
                <div>
                  <dt>Huella calculada ahora</dt>
                  <dd className="cl-dato">{huellaCorta(c.huellas.calculada)}</dd>
                </div>
                <div>
                  <dt>{sellado ? 'Huella en el registro público' : 'Huella guardada'}</dt>
                  <dd className="cl-dato">{huellaCorta(c.huellas.sellada)}</dd>
                </div>
              </dl>
              <p className="cl-pie cl-texto-2">{c.huellas.explicacion}</p>
            </div>

            <div className="s-caja cw-s-caja">
              <h3 className="cl-h3">Datos del boleto</h3>
              <dl className="c2-datos cw-s-datos-boleto">
                <div>
                  <dt>Rifa</dt>
                  <dd>{d.rifa}</dd>
                </div>
                <div>
                  <dt>Número</dt>
                  <dd className="cl-dato">{d.numero}</dd>
                </div>
                <div>
                  <dt>Titular</dt>
                  <dd>
                    {d.titular}
                    {d.documentoTerminaEn && (
                      <>
                        {' · '}
                        <span className="cw-s-angosto-en-linea">{d.tipoDocumento ?? 'C.C.'} terminada en </span>
                        <span className="cw-s-ancho-en-linea">{d.tipoDocumento ?? 'C.C.'} …</span>
                        <span className="cl-dato">{d.documentoTerminaEn}</span>
                      </>
                    )}
                  </dd>
                </div>
                <div>
                  <dt>Vendido</dt>
                  <dd>
                    <span className="cl-dato">{fechaHora(d.vendidoEn)}</span>
                    <span className="cw-s-angosto">
                      por {d.canal}
                      {d.municipio ? ` · ${d.municipio}` : ''}
                    </span>
                  </dd>
                </div>
                <div className="cw-s-ancho">
                  <dt>Canal</dt>
                  <dd>
                    {d.canal}
                    {d.municipio ? ` · ${d.municipio.replace(/\s*\(.*\)$/, '')}` : ''}
                  </dd>
                </div>
                <div>
                  <dt>Valor</dt>
                  <dd className="cl-dato">{pesos(d.valor)}</dd>
                </div>
                <div>
                  <dt>Tipo de sorteo</dt>
                  <dd>{d.tipoSorteo}</dd>
                </div>
                <div>
                  <dt>Sorteo</dt>
                  <dd>
                    <span className="cl-dato">{fechaHora(d.fechaSorteo)}</span>
                    {d.loteria && (
                      <>
                        <span className="cw-s-angosto">{nombreLoteria(d.loteria)}</span>
                        <span className="cw-s-ancho-en-linea"> · {d.loteria}</span>
                      </>
                    )}
                  </dd>
                </div>
                <div>
                  <dt>Premio</dt>
                  <dd>
                    <span className="cw-s-angosto-en-linea">{d.premio} · </span>
                    <span className="cl-dato">{pesos(d.valorPremio)}</span>
                  </dd>
                </div>
                <div className="cw-s-angosto">
                  <dt>Caduca el premio</dt>
                  <dd>{d.caducaPremio}</dd>
                </div>
                <div>
                  <dt>Rifador</dt>
                  <dd>
                    {d.rifador}{' '}
                    {d.rifadorVerificado && (
                      <>
                        <InsigniaVerificado tamano={16} decorativo />
                        <span className="cl-oculto">, rifador verificado</span>
                      </>
                    )}
                  </dd>
                </div>
                <div>
                  <dt>Autorización</dt>
                  <dd className="cl-dato">{d.autorizacion}</dd>
                </div>
                <div className="cw-s-angosto">
                  <dt>Estado</dt>
                  <dd>{d.estado}</dd>
                </div>
              </dl>
            </div>
          </div>

          <div className="cw-s-resultado__col">
            <div className="s-caja cw-s-caja">
              <h3 className="cl-h3">
                <span className="cw-s-angosto-en-linea">Dónde quedó sellado</span>
                <span className="cw-s-ancho-en-linea">Sello público</span>
              </h3>
              <dl className="c2-datos">
                <div>
                  <dt>
                    <span className="cw-s-angosto-en-linea">Registro público</span>
                    <span className="cw-s-ancho-en-linea">Registro</span>
                  </dt>
                  <dd>
                    <span className="cw-s-angosto-en-linea">{r.detalle}</span>
                    <span className="cw-s-ancho-en-linea">{r.corto ?? r.detalle}</span>
                  </dd>
                </div>
                <div>
                  <dt>Bloque</dt>
                  {r.bloque !== undefined ? <dd className="cl-dato">{miles(r.bloque)}</dd> : <dd className="cl-texto-2">Pendiente</dd>}
                </div>
                {r.fechaBloque && (
                  <div>
                    <dt>Fecha y hora</dt>
                    <dd className="cl-dato">{fechaHora(r.fechaBloque)}</dd>
                  </div>
                )}
                <div>
                  <dt>Confirmación</dt>
                  <dd>
                    {r.confirmado ? (
                      <span className="s-estado s-estado--ok">
                        <Icono nombre="check-circulo" tam={16} />
                        Confirmado
                      </span>
                    ) : (
                      <span className="s-estado s-estado--espera">
                        <Icono nombre="reloj" tam={16} />
                        En camino
                      </span>
                    )}
                  </dd>
                </div>
              </dl>
              <div className="s-pila-2">
                <span className="cl-rotulo cw-s-angosto">Huella completa (SHA-256)</span>
                <p className="s-huella">{huellaEnGrupos(c.huellas.sellada)}</p>
              </div>
              {pruebaOk === true && (
                <p className="s-estado s-estado--ok cw-s-navegador" role="status">
                  <Icono nombre="check-circulo" tam={16} />
                  {TEXTO_PRUEBA_NAVEGADOR}
                </p>
              )}
              {pruebaOk === false && (
                <div className="cl-aviso cl-aviso--tinta" role="alert">
                  <Icono nombre="alerta" />
                  <p className="cl-pie">{TEXTO_PRUEBA_FALLA}</p>
                </div>
              )}
              <div className="cl-grupo-botones cw-s-ancho-flex cw-s-botones-fila">
                <EnlaceDato url={r.enlaceBloque} className="cl-btn cl-btn--secundario" alEnsayo={alAviso}>
                  <Icono nombre="enlace" />
                  Ver el bloque
                </EnlaceDato>
                <EnlaceDato url={r.enlacePrueba} className="cl-btn cl-btn--texto" descarga alEnsayo={alAviso}>
                  <Icono nombre="descargar" />
                  Prueba .ots
                </EnlaceDato>
              </div>
              <div className="cl-grupo-botones cl-grupo-botones--apilado cw-s-angosto-flex">
                <EnlaceDato url={r.enlaceBloque} className="cl-btn cl-btn--secundario cl-btn--bloque" alEnsayo={alAviso}>
                  <Icono nombre="enlace" />
                  Ver el bloque en un explorador
                </EnlaceDato>
                <button type="button" className="cl-btn cl-btn--texto cl-btn--bloque" onClick={() => setPasos(true)}>
                  Comprobarlo sin Clover, paso a paso
                </button>
              </div>
            </div>

            <div className="s-caja s-caja--gris cw-s-ancho-flex">
              <h3 className="cl-h3">Compruébalo sin Clover</h3>
              <PasosSinClover c={c} />
            </div>
          </div>
        </div>
        <p className="cl-pie cl-texto-2 cw-s-angosto">{c.privacidad}</p>
      </section>
      {historial}
      <Dialogo abierto={pasos} alCerrar={() => setPasos(false)} titulo="Compruébalo sin Clover">
        <PasosSinClover c={c} />
      </Dialogo>
    </>
  );
}

function PasosSinClover({ c }: { c: ComprobacionSello }) {
  return (
    <ol className="cl-pasos">
      {c.comprobarloSinClover.map((p, i) => (
        <li key={p.titulo} className="cl-paso is-pendiente">
          <span className="cl-paso__marca" aria-hidden="true">
            {i + 1}
          </span>
          <div>
            <p className="cl-paso__titulo">{p.titulo}</p>
            <p className="cl-paso__texto">{p.detalle}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

/** TC2c · El PDF (o el QR) no coincide con lo sellado: tabla de diferencias, aviso y «Reportar este archivo». */
function NoCoincide({ c, repo, meta, alOtro }: { c: ComprobacionSello; repo: RepositorioCompradores; meta: ReactNode; alOtro: () => void }) {
  const idTitulo = useId();
  const [reporte, setReporte] = useState<{ estado: 'nada' | 'enviando' | 'listo' | 'error'; mensaje?: string }>({ estado: 'nada' });
  const reportar = async () => {
    setReporte({ estado: 'enviando' });
    try {
      const r = await repo.reportarArchivo({
        codigo: c.codigo,
        ...(c.archivo?.hash ? { hashArchivo: c.archivo.hash } : {}),
        diferencias: c.diferencias,
      });
      setReporte({ estado: 'listo', mensaje: r.mensaje });
    } catch {
      setReporte({ estado: 'error' });
    }
  };
  return (
    <section className="cw-s-resultado cw-s-resultado--angosto" aria-live="polite" aria-labelledby={idTitulo}>
      <div className="cw-s-resultado__cabeza">
        <span className="cl-icono-caja cl-icono-caja--tinta">
          <Icono nombre="error-circulo" />
        </span>
        <div>
          <h2 className="cl-h3 cw-s-resultado__titulo" id={idTitulo} tabIndex={-1}>
            {c.titulo}
          </h2>
          <p className="c2-meta">{meta}</p>
        </div>
      </div>
      <p className="cl-cuerpo">{conCodigo(c.huellas.explicacion, c.codigo)}</p>
      <table className="s-dif">
        <caption className="cl-oculto">Datos que no coinciden</caption>
        <thead>
          <tr>
            <th scope="col">Dato</th>
            <th scope="col">{c.comprobadoCon === 'pdf' ? 'En el archivo' : 'En el QR'}</th>
            <th scope="col">Sellado</th>
          </tr>
        </thead>
        <tbody>
          {c.diferencias.map((dif) => (
            <tr key={dif.dato}>
              <th scope="row" className="cw-s-dif-dato">
                {dif.dato}
              </th>
              <td className="s-mal">
                <span className="cl-oculto">Dice </span>
                {dif.enArchivo}
              </td>
              <td className="s-bien">{dif.sellado}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {c.aviso && (
        <div className="cl-aviso cl-aviso--tinta">
          <Icono nombre="alerta" />
          <div>
            <p className="cl-cuerpo-fuerte">{c.aviso.titulo}</p>
            {/* «…a nombre de Laura R.»: sin el punto doble cuando el titular termina en inicial. */}
            <p className="cl-pie">{c.aviso.texto.replace(/\.\.$/, '.')}</p>
          </div>
        </div>
      )}
      <div className="cl-grupo-botones cl-grupo-botones--apilado">
        <button
          type="button"
          className="cl-btn cl-btn--bloque"
          onClick={() => void reportar()}
          disabled={reporte.estado === 'enviando' || reporte.estado === 'listo'}
          aria-busy={reporte.estado === 'enviando' || undefined}
        >
          <Icono nombre={reporte.estado === 'listo' ? 'check' : 'reportar'} />
          {reporte.estado === 'listo' ? 'Archivo reportado' : reporte.estado === 'enviando' ? 'Reportando…' : 'Reportar este archivo'}
        </button>
        <button type="button" className="cl-btn cl-btn--texto cl-btn--bloque" onClick={alOtro}>
          Comprobar otro boleto
        </button>
      </div>
      <p className="cl-pie cl-texto-2" role="status">
        {reporte.estado === 'listo'
          ? reporte.mensaje
          : reporte.estado === 'error'
            ? 'No pudimos enviar el reporte. Intenta de nuevo.'
            : 'El reporte va al equipo de Clover y queda en la bitácora que revisa la autoridad.'}
      </p>
    </section>
  );
}

/**
 * Zona para soltar o elegir el PDF del boleto (TC2a, TC2d). Es un solo botón: con teclado (Intro o Espacio) o con un
 * clic abre el selector de archivos, y también recibe el archivo arrastrado.
 */
export function ZonaPdf({ alElegir, deshabilitada }: { alElegir: (archivo: File) => void; deshabilitada?: boolean }) {
  const entrada = useRef<HTMLInputElement>(null);
  const idAyuda = useId();
  const [encima, setEncima] = useState(false);
  const soltar = (e: DragEvent) => {
    e.preventDefault();
    setEncima(false);
    const archivo = e.dataTransfer.files?.[0];
    if (archivo && !deshabilitada) alElegir(archivo);
  };
  return (
    <>
      <button
        type="button"
        className={`s-arrastrar cw-s-arrastrar${encima ? ' is-encima' : ''}`}
        aria-label="Elegir archivo: el PDF de tu boleto"
        aria-describedby={`${idAyuda}-a`}
        disabled={deshabilitada}
        onClick={() => entrada.current?.click()}
        onDragEnter={(e) => {
          e.preventDefault();
          setEncima(true);
        }}
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
        }}
        onDragLeave={() => setEncima(false)}
        onDrop={soltar}
      >
        <span className="cw-s-angosto-flex cw-s-arrastrar__icono">
          <Icono nombre="subir" tam={32} />
        </span>
        <span className="cw-s-ancho-flex cw-s-arrastrar__icono">
          <Icono nombre="documento" tam={48} />
        </span>
        <span className="cl-cuerpo-fuerte cw-s-angosto">Elige el PDF de tu boleto</span>
        <span className="cl-cuerpo-fuerte cw-s-ancho">Arrastra aquí el PDF del boleto</span>
        <span className="cl-pie cl-texto-2 cw-s-angosto" id={`${idAyuda}-a`}>
          El que te llegó al correo. Lo revisamos aquí y no lo guardamos.
        </span>
        <span className="cl-pie cl-texto-2 cw-s-ancho" aria-hidden="true">
          o
        </span>
        <span className="cl-btn cl-btn--secundario cw-s-arrastrar__boton" aria-hidden="true">
          Elegir archivo
        </span>
        <span className="cl-pie cl-texto-2 cw-s-ancho">
          Lo leemos en tu navegador y no lo guardamos.
        </span>
      </button>
      <input
        ref={entrada}
        type="file"
        accept="application/pdf,.pdf"
        hidden
        tabIndex={-1}
        onChange={(e) => {
          const archivo = e.target.files?.[0];
          if (archivo) alElegir(archivo);
          e.target.value = '';
        }}
      />
    </>
  );
}

/** Fila del archivo comprobado (TC2d): «boleto-0427.pdf · 212 KB · comprobado». */
export function FilaArchivo({ nombre, tamano, estado }: { nombre: string; tamano?: number; estado: string }) {
  return (
    <div className="cw-s-archivo">
      <Icono nombre="documento" />
      <div style={{ minWidth: 0 }}>
        <p className="cl-cuerpo-fuerte cw-s-archivo__nombre">{nombre}</p>
        <p className="cl-pie cl-texto-2">{[tamanoArchivo(tamano), estado].filter(Boolean).join(' · ')}</p>
      </div>
    </div>
  );
}
