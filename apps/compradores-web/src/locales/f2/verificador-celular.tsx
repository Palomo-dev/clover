'use client';

/**
 * C15 · El verificador en celular, como en la app: el código y los dos botones de abajo («Escanear» y «Verificar»), y la
 * respuesta en su propia pantalla. Lo que la web tiene de más (comprobar con el PDF, el sello público y los datos
 * sellados) queda en enlaces. Del titular se muestra lo mismo que en la app: nunca su documento.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  RESPALDO_NO_ES_SEGURO,
  fecha,
  fechaHora,
  huellaEnGrupos,
  miles,
  nivelDe,
  nombreLoteria,
  numeroBoleto,
  pesos,
  respuestaRespaldo,
  verificarPruebaInclusion,
  type ComprobacionSello,
  type RespaldoPublico,
  type Rifa,
} from '@clover/datos-compradores';
import { Bloque, Campo, Entrada, Esqueleto, Icono, SelloGarantias, useIdioma } from '@clover/ui-web';
import type { NombreIcono } from '@clover/tokens/iconos';
import { useConsulta } from '@/datos/consulta';
import { EnlaceDocumento } from '@/datos/documentos';
import { useSesion } from '@/datos/proveedor';
import { CentradoCelular } from '@/locales/cuenta2026/regalo-celular';
import { pegarPesos } from '@/locales/cuenta2026/regalo-piezas';
import { Certificado, rutaDocumentoRespaldo } from '@/locales/compra2026/respaldo';
import { HuellaBoleto } from '@/locales/huella';
import { FotoRifa } from '@/locales/kit/rifa';
import { Marco } from '@/locales/marco';
import { EnlaceDato } from '@/locales/sorteo/comun';
import { NoCoincide, TEXTO_PRUEBA_FALLA, TEXTO_PRUEBA_NAVEGADOR, type VerificacionValida } from '@/locales/sorteo/comprobacion';
import { VisorCamara } from './camara';
import { AvisoCelular, Columna, DatosCelular, DockCelular, EnlaceCelular, EnlacesCelular, EstadoCelular, HojaCelular, ListaDatos, NotaCelular, PasosCelular, Seccion, TituloGrande, type PasoCelular } from './celular';
import { copiarTexto } from './comunes';
import type { ControlVerificador } from './verificador';

const unir = (...partes: (string | false | null | undefined)[]) => partes.filter(Boolean).join(' · ');

/** Lo que ya pasó con la rifa y lo que falta, con las palabras de la app. */
export function pasosDelVerificador({ historial, rifa }: Pick<VerificacionValida, 'historial' | 'rifa'>): PasoCelular[] {
  const autorizacion = nivelDe(rifa) === 'cinco' ? rifa.garantias.autorizacion : undefined;
  const texto = (titulo: string, en: string, hecho: boolean): string => {
    const r = rifa.resultado;
    switch (titulo) {
      case 'Rifa autorizada':
        return unir(fecha(en), autorizacion);
      case 'Revisada y aprobada por Clover':
        return unir(fecha(en), 'Rifador y premio verificados');
      case 'En venta':
        return unir(en && `Desde el ${fecha(en)}`, `${miles(rifa.vendidos)} de ${miles(rifa.cantidadBoletos)} vendidos`);
      case 'Sorteo':
        return unir(fechaHora(en), nombreLoteria(rifa.loteria));
      case 'Resultado':
        if (!hecho || !r) return 'Se publica aquí después del sorteo';
        return rifa.loteria ? `Premio mayor ${r.premioMayor}${r.serie ? `, serie ${r.serie}` : ''} · ganó el ${r.numeroGanador}` : `Ganó el ${r.numeroGanador}`;
      case 'Entrega del premio':
        return hecho ? 'Entregado a la persona ganadora' : r ? 'En coordinación' : 'Pendiente';
      default:
        return fechaHora(en);
    }
  };
  // En venta queda en curso mientras no cierren las ventas.
  const actual = historial.findIndex((h, i) => !h.hecho || (h.titulo === 'En venta' && historial[i + 1] && !historial[i + 1]?.hecho));
  return historial.map((h, i) => ({
    titulo: h.titulo === 'Rifa autorizada' && !autorizacion ? 'Rifa aprobada por Clover' : h.titulo,
    texto: texto(h.titulo, h.fecha, h.hecho),
    estado: i === actual ? 'actual' : h.hecho ? 'hecho' : 'pendiente',
  }));
}

export function VerificadorCelular({ control: c }: { control: ControlVerificador }) {
  const { entrada } = c;
  const { t } = useIdioma();
  const router = useRouter();
  const { comprador } = useSesion();
  const { resultado: r, rc, s, v } = c;
  const valida = v?.valido ? v : undefined;
  const anulado = valida?.boleto.estado === 'anulado';
  const distinto = s?.encontrado && s.resultado === 'no_coincide' ? s : undefined;
  const sello = s?.encontrado ? s : valida?.sello;
  const existe = Boolean(rc?.r || distinto || valida || s?.encontrado);

  // La respuesta es otra pantalla: se ve desde arriba.
  useEffect(() => {
    if (existe || rc) window.scrollTo?.({ top: 0 });
  }, [existe, rc]);

  if (rc && !rc.r)
    return (
      <Marco activa="verificar" pie sinPestanas celular={{ titulo: 'Verificador', atras: c.otro }}>
        <Columna className="cb-sinpie cb-sindock cb-alcentro">
          <RespaldoNoExiste codigo={rc.codigo} alOtro={c.otro} />
        </Columna>
      </Marco>
    );

  if (existe && r.tipo === 'listo')
    return (
      <Marco activa="verificar" pie sinPestanas celular={{ titulo: 'Verificador', atras: c.otro }}>
        <Columna className={rc || distinto ? 'cb-sinpie' : 'cb-verifica'}>
          {rc?.r ? (
            <RespaldoCelular r={rc.r} rifa={rc.rifa} consultado={r.consultado} />
          ) : distinto ? (
            <NoCoincide c={distinto} repo={c.repo} alVerReal={() => c.verReal(distinto.codigo)} />
          ) : valida && anulado ? (
            <AnuladoCelular v={valida} />
          ) : (
            <BoletoCelular codigo={sello?.codigo ?? valida?.boleto.codigo ?? c.codigo} v={valida} sello={sello} consultado={r.consultado} alAviso={c.mostrar} />
          )}
        </Columna>
        <DockCelular etiqueta="Verificar otro boleto">
          <button type="button" className="cl-btn" onClick={c.otro}>
            {t('Verificar otro')}
          </button>
        </DockCelular>
        {c.aviso}
      </Marco>
    );

  const volver = () => (window.history.length > 1 ? router.back() : router.push(comprador ? '/boletos' : '/'));
  return (
    <Marco activa="verificar" pie sinPestanas celular={{ atras: volver }}>
      <Columna className="cb-sinpie">
        <TituloGrande detalle={c.deRespaldo ? 'Mira qué rifa cubre, hasta cuánto y si sigue activo. No necesitas cuenta.' : 'Compruébalo sin cuenta: escribe el código o escanea el QR.'}>
          {c.deRespaldo ? '¿Es real este respaldo?' : '¿Es real este boleto?'}
        </TituloGrande>
        <form
          id="verificar"
          className="cb-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            c.enviar();
          }}
        >
          <Campo
            etiqueta="Código de verificación"
            ayuda={c.deRespaldo ? 'Está en el documento, al lado del QR.' : 'Está en el talón, debajo del número. También sirve el de un respaldo: RC-00000.'}
            {...(c.errorFormato ? { error: `Escribe el código completo: ${c.deRespaldo ? 'RC-00000' : 'CLV-0000-XXXX'}.` } : {})}
          >
            <Entrada
              ref={entrada}
              placeholder="CLV-0000-XXXX"
              autoComplete="off"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="search"
              className="cb-codigoverificar"
              valor={c.codigo}
              alCambiar={c.cambiarCodigo}
              onBlur={() => c.setErrorFormato(c.codigo.length > 0 && c.incompleto)}
            />
          </Campo>
        </form>
        <div className="cb-sinboleto" aria-live="polite">
          <SinBoleto c={c} />
        </div>
        <p className="cb-pie14">{t('Los boletos de Clover solo se venden en Clover y siempre tienen código.')}</p>
        <EnlacesCelular>
          <EnlaceDocumento className="ca-enlace" ejemplo="/ejemplo/terminos.pdf" api="/legales/terminos.pdf">
            {t('Términos')}
          </EnlaceDocumento>
          <EnlaceDocumento className="ca-enlace" ejemplo="/ejemplo/tratamiento-de-datos.pdf" api="/legales/politica-datos.pdf">
            {t('Datos')}
          </EnlaceDocumento>
          <EnlaceCelular href="/mensajes/asistente">Ayuda</EnlaceCelular>
          <ElegirPdf alElegir={(a) => void c.porPdf(a)} ocupado={c.cargando} />
        </EnlacesCelular>
      </Columna>
      <DockCelular etiqueta="Verificar">
        <button type="button" className="cl-btn cl-btn--secundario" onClick={() => c.cambiarForma('qr')}>
          <Icono nombre="qr" />
          {t('Escanear')}
        </button>
        <button type="submit" form="verificar" className="cl-btn" disabled={c.incompleto || c.cargando} aria-busy={c.cargando || undefined}>
          {t('Verificar')}
        </button>
      </DockCelular>
      <VisorCamara abierto={c.forma === 'qr'} modo="qr" alCerrar={() => c.cambiarForma('codigo')} textoSalida="Escribir el código" alSalida={c.escribir} alLeerQr={(texto) => (c.leerQr(texto) ? null : 'Este QR no es de Clover.')} />
      {c.aviso}
    </Marco>
  );
}

/** El PDF del boleto se lee y no se guarda. */
function ElegirPdf({ alElegir, ocupado }: { alElegir: (a: File) => void; ocupado: boolean }) {
  const { t } = useIdioma();
  const entrada = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className="ca-enlace" disabled={ocupado} onClick={() => entrada.current?.click()}>
        {t('Tengo el PDF')}
      </button>
      <input
        ref={entrada}
        type="file"
        hidden
        accept="application/pdf,.pdf"
        aria-label={t('Elegir el PDF del boleto')}
        onChange={(e) => {
          const a = e.target.files?.[0];
          e.target.value = '';
          if (a) alElegir(a);
        }}
      />
    </>
  );
}

/** Debajo del código: buscando, muchas consultas, sin conexión o no existe. */
function SinBoleto({ c }: { c: ControlVerificador }) {
  const { t } = useIdioma();
  const { resultado: r, s } = c;
  if (r.tipo === 'nada') return null;
  if (r.tipo === 'cargando')
    return (
      <div className="cb-sinboleto__espera" role="status" aria-label={t('Verificando…')}>
        <Esqueleto alto={48} ancho={200} />
        <Esqueleto alto={16} />
        <Esqueleto alto={16} ancho="80%" />
      </div>
    );
  if (r.tipo === 'muchas') return <AvisoCelular>Hiciste muchas consultas seguidas. Espera 1 minuto y vuelve a intentarlo.</AvisoCelular>;
  if (r.tipo === 'error')
    return (
      <EstadoCelular
        error
        icono="alerta"
        titulo="No pudimos verificarlo ahora"
        texto="Revisa tu conexión e intenta de nuevo."
        acciones={
          <button type="button" className="cl-btn" onClick={c.reintentar}>
            {t('Intentar de nuevo')}
          </button>
        }
      />
    );
  if (s && !s.encontrado && s.motivo === 'anulado')
    return <NoEs icono="cerrar" titulo="Está anulado" texto={s.mensaje} />;
  if (s && !s.encontrado && (s.motivo === 'no_es_boleto' || s.motivo === 'muy_grande'))
    return (
      <NoEs icono="documento" titulo={s.motivo === 'muy_grande' ? 'Ese archivo pesa demasiado' : 'No pudimos leer este archivo'} texto="Usa el PDF original que te enviamos al correo, sin fotos ni recortes. También puedes escribir el código del talón." />
    );
  return (
    <NoEs icono="alerta" titulo="No encontramos ese código" texto="Son CLV, cuatro cifras y cuatro letras o números. Compáralo con el talón.">
      <b>{t('Si alguien te vendió un boleto por fuera de Clover, no es válido.')}</b>
      <EnlaceCelular href="/perfil/cuenta/reclamo?tipo=venta">Reportar una venta sospechosa</EnlaceCelular>
    </NoEs>
  );
}

function NoEs({ icono, titulo, texto, children }: { icono: NombreIcono; titulo: string; texto: string; children?: ReactNode }) {
  const { t } = useIdioma();
  return (
    <section className="ca-tarjeta cb-noes">
      <span className="cl-icono-caja cb-caja44gris" aria-hidden="true">
        <Icono nombre={icono} tamano={20} />
      </span>
      <h2 tabIndex={-1}>{t(titulo)}</h2>
      <p>{t(texto)}</p>
      {children}
    </section>
  );
}

/** La rifa con su foto y, debajo, los datos. */
function RifaConDatos({ href, rifa, nombre, detalle, pares }: { href: string | undefined; rifa: Rifa | undefined; nombre: string; detalle: string; pares: { rotulo: string; valor: ReactNode }[] }) {
  const cabeza = (
    <>
      <span className="cb-filarifa__foto">{rifa && <FotoRifa rifa={rifa} />}</span>
      <span className="cb-filarifa__texto">
        <b>{nombre}</b>
        <small>{detalle}</small>
      </span>
      {href && <Icono nombre="adelante" tamano={20} />}
    </>
  );
  return (
    <div className="ca-tarjeta cb-rifadatos">
      {href ? (
        <Link className="cb-filarifa" href={href}>
          {cabeza}
        </Link>
      ) : (
        <div className="cb-filarifa">{cabeza}</div>
      )}
      <DatosCelular pares={pares} />
    </div>
  );
}

const TEXTO_BOLETO = { en_venta: 'En venta', sorteo_pendiente: 'Sorteo pendiente', ganador: 'Sorteada', no_ganador: 'Sorteada', anulado: 'Anulado' } as const;

function BoletoCelular({ codigo, v, sello: c, consultado, alAviso }: { codigo: string; v: VerificacionValida | undefined; sello: ComprobacionSello | undefined; consultado: Date; alAviso: ControlVerificador['mostrar'] }) {
  const { t } = useIdioma();
  const [hoja, setHoja] = useState(false);
  // La foto de la rifa: sin ella la respuesta sirve igual.
  const idRifa = v?.rifa.id;
  const extra = useConsulta(async (repo) => (idRifa ? repo.rifa(idRifa).then((x) => x.rifa, () => undefined) : undefined), [idRifa]);
  const rifa = extra.estado === 'listo' ? extra.datos : undefined;
  const d = c?.datos;
  // La prueba se recalcula aquí, en el navegador: no depende de lo que diga el servidor.
  const prueba = c?.sello.prueba;
  const pruebaOk = useMemo(() => (prueba ? verificarPruebaInclusion(prueba) : undefined), [prueba]);
  const dudoso = pruebaOk === false || (!c && v?.hashCoincide === false);
  const porPdf = c?.comprobadoCon === 'pdf';

  const estado = v?.boleto.estado;
  const cancelada = v?.rifa.estado === 'cancelada';
  const dice = cancelada ? 'La rifa se canceló' : estado === 'ganador' ? 'Es el boleto ganador' : estado === 'no_ganador' ? 'No ganó el sorteo' : 'Participa en el sorteo';
  const numero = v ? numeroBoleto(v.boleto.numero, v.rifa.cifras) : (d?.numero ?? '');
  const loteria = v ? v.rifa.loteria : d?.loteria;
  const autorizacion = v && nivelDe(v.rifa) === 'cinco' ? v.rifa.garantias.autorizacion : undefined;

  return (
    <>
      <Bloque tono={dudoso ? 'negro' : 'trebol'} className="cb-esreal">
        {dudoso ? <Icono nombre="alerta" tamano={48} /> : <Icono nombre="verificado" tamano={48} />}
        <h2>{t(dudoso ? 'La prueba no coincide' : porPdf ? 'El PDF es auténtico' : 'Es real')}</h2>
        <b>
          {codigo} · {t(dudoso ? 'Espera a que Clover lo revise' : dice)}
        </b>
        <p className="cb-esreal__numero">{numero}</p>
      </Bloque>
      {dudoso && <AvisoCelular icono="alerta">{TEXTO_PRUEBA_FALLA}</AvisoCelular>}
      <RifaConDatos
        href={idRifa ? `/rifas/${idRifa}` : undefined}
        rifa={rifa}
        nombre={v?.rifa.nombre ?? d?.rifa ?? ''}
        detalle={v?.rifador.nombre ?? d?.rifador ?? ''}
        pares={[
          { rotulo: 'Titular', valor: v?.boleto.titular ?? d?.titular ?? '' },
          { rotulo: 'Rifa', valor: cancelada ? 'Cancelada' : estado ? TEXTO_BOLETO[estado] : (d?.estado ?? '') },
          { rotulo: 'Sorteo', valor: fecha(v?.rifa.fechaSorteo ?? d?.fechaSorteo ?? '') },
          loteria ? { rotulo: 'Lotería', valor: loteria } : { rotulo: 'Se elige con', valor: d?.tipoSorteo ?? 'Número aleatorio' },
        ]}
      />
      {v && <SelloGarantias nivel={nivelDe(v.rifa)} {...(autorizacion ? { resolucion: autorizacion } : {})} />}
      {v && <Historia v={v} />}
      <p className="cb-consultado">{t(`Consultado el ${fechaHora(consultado)}`)}</p>
      {(c || v?.hash) && (
        <EnlacesCelular>
          <EnlaceCelular alTocar={() => setHoja(true)}>{c ? 'Ver el sello público' : 'Ver la huella del boleto'}</EnlaceCelular>
        </EnlacesCelular>
      )}
      <HojaCelular abierta={hoja} alCerrar={() => setHoja(false)} titulo={c ? 'Sello público' : 'Huella del boleto'}>
        {c ? <SelloDelBoleto c={c} v={v} pruebaOk={pruebaOk} alAviso={alAviso} /> : <HuellaBoleto {...(v?.hash ? { hash: v.hash } : {})} {...(v?.hashCoincide === undefined ? {} : { coincide: v.hashCoincide })} />}
      </HojaCelular>
    </>
  );
}

/** Lo que quedó sellado, para quien quiera comprobarlo por su cuenta. */
function SelloDelBoleto({ c, v, pruebaOk, alAviso }: { c: ComprobacionSello; v: VerificacionValida | undefined; pruebaOk: boolean | undefined; alAviso: ControlVerificador['mostrar'] }) {
  const { t } = useIdioma();
  const { datos: d, sello } = c;
  const avisar = (texto: string) => alAviso(texto, 'info');
  const copiar = async () => {
    const ok = await copiarTexto(c.huellas.sellada);
    alAviso(ok ? 'Copiamos la huella' : 'No pudimos copiarla. Selecciónala a mano', ok ? 'check' : 'alerta');
  };
  const filas: (readonly [string, string] | false)[] = [
    sello.registro.fechaBloque ? ['Sellado el', fechaHora(sello.registro.fechaBloque)] : ['Huella guardada el', fechaHora(sello.huellaGuardadaEn)],
    ['Registro', sello.registro.bloque !== undefined ? `Bitcoin · Bloque ${miles(sello.registro.bloque)}` : 'En camino'],
    ['Vendido', `${fechaHora(d.vendidoEn)} · ${d.canal}${d.municipio ? `, ${d.municipio}` : ''}`],
    d.valor > 0 && ['Valor', pesos(d.valor)],
    Boolean(v?.rifa.loteria && v.rifa.resultado) && ['Premio mayor', v?.rifa.resultado?.premioMayor ?? ''],
    ['Tipo de sorteo', d.tipoSorteo],
    ['Hora del sorteo', fechaHora(v?.rifa.fechaSorteo ?? d.fechaSorteo)],
    ['Premio', d.valorPremio > 0 ? pegarPesos(`${d.premio} · ${pesos(d.valorPremio)}`) : d.premio],
    ['El premio se reclama', `Hasta ${d.caducaPremio.charAt(0).toLowerCase()}${d.caducaPremio.slice(1)}`],
  ];
  return (
    <div className="cb-hojasello">
      {pruebaOk !== false &&
        (c.resultado === 'valido_sellado' ? (
          <NotaCelular icono="check" menta>
            {pruebaOk ? TEXTO_PRUEBA_NAVEGADOR : 'El boleto coincide con lo que se selló.'}
          </NotaCelular>
        ) : (
          <NotaCelular icono="reloj">El sello público está en camino. Puede tardar unas horas; el boleto ya es válido.</NotaCelular>
        ))}
      <div className="cb-huella">
        <b>{t('Huella del boleto')}</b>
        <code>{huellaEnGrupos(c.huellas.sellada)}</code>
        <EnlacesCelular>
          <EnlaceCelular alTocar={() => void copiar()}>Copiar huella</EnlaceCelular>
          <EnlaceDato url={sello.registro.enlaceBloque} className="ca-enlace" alNoDisponible={avisar}>
            {t('Ver el bloque')}
          </EnlaceDato>
        </EnlacesCelular>
      </div>
      <ListaDatos filas={filas.filter((x): x is readonly [string, string] => Boolean(x))} />
      <section className="cb-sinclover">
        <h3>{t('Compruébalo sin Clover')}</h3>
        <ol>
          <li>{t('Descarga la prueba .ots: es el recibo del sello de este boleto.')}</li>
          <li>{t('Ábrela en el sitio de OpenTimestamps, un proyecto público y ajeno a Clover.')}</li>
          <li>{t('Compara la huella: debe ser igual a la de aquí y a la de tu PDF.')}</li>
        </ol>
      </section>
      <EnlaceDato url={sello.registro.enlacePrueba} className="cl-btn" descarga alNoDisponible={avisar}>
        <Icono nombre="descargar" />
        {t('Descargar la prueba .ots')}
      </EnlaceDato>
    </div>
  );
}

function AnuladoCelular({ v }: { v: VerificacionValida }) {
  const { t } = useIdioma();
  return (
    <>
      <Bloque tono="negro" className="cb-esreal">
        <h2>{t('Está anulado')}</h2>
        <p>{t('Ya no participa. Ese número no se vuelve a vender.')}</p>
        <p className="cb-esreal__numero is-anulado">{numeroBoleto(v.boleto.numero, v.rifa.cifras)}</p>
      </Bloque>
      <div className="ca-tarjeta cb-anulado">
        <DatosCelular
          pares={[
            { rotulo: 'Rifa', valor: v.rifa.nombre },
            { rotulo: 'Anulado el', valor: fecha(v.anulacion?.fecha ?? v.boleto.compradoEn) },
          ]}
        />
        <DatosCelular pares={[{ rotulo: 'Motivo', valor: v.anulacion?.motivo ?? 'Boleto anulado' }]} />
      </div>
      <Historia v={v} />
    </>
  );
}

function Historia({ v }: { v: VerificacionValida }) {
  return (
    <Seccion id="historia-rifa" titulo="Historia de la rifa">
      <div className="ca-tarjeta">
        <PasosCelular pasos={pasosDelVerificador(v)} etiqueta="Historia de la rifa" />
      </div>
    </Seccion>
  );
}

/* ---------- Respaldo de entrega ---------- */

const CAJA: Record<RespaldoPublico['estado'], NombreIcono> = { activo: 'check', en_uso: 'verificado', cerrado: 'check', anulado: 'cerrar' };

/** Un respaldo que existe: la respuesta, el certificado y su rifa. */
function RespaldoCelular({ r, rifa, consultado }: { r: RespaldoPublico; rifa: Rifa | undefined; consultado: Date }) {
  const { t } = useIdioma();
  const { titulo, texto } = respuestaRespaldo(r, consultado);
  return (
    <>
      <div className="cb-rcreal">
        <span className={`cb-rcreal__caja is-${r.estado}`} aria-hidden="true">
          <Icono nombre={CAJA[r.estado]} tamano={24} />
        </span>
        <div>
          <h2>{t(titulo)}</h2>
          <p>{t(texto)}</p>
        </div>
      </div>
      <Certificado r={r} titulo="h3" />
      <RifaConDatos
        href={`/rifas/${r.rifa.id}`}
        rifa={rifa}
        nombre={r.rifa.premio}
        detalle={r.rifador}
        pares={[
          ...(r.estado === 'activo' || !r.fechaSorteo ? [{ rotulo: 'Emitido', valor: fecha(r.emitido) }] : []),
          ...(r.fechaSorteo ? [{ rotulo: 'Sorteo', valor: fecha(r.fechaSorteo) }] : []),
          ...(r.estado === 'en_uso' && r.enUsoDesde ? [{ rotulo: 'En uso desde', valor: fecha(r.enUsoDesde) }] : []),
          ...(r.estado === 'cerrado' && r.entregadoEn ? [{ rotulo: 'Entregado', valor: fecha(r.entregadoEn) }] : []),
          ...(r.estado === 'cerrado' && !r.entregadoEn && r.cerradoEn ? [{ rotulo: 'Cerrado', valor: fecha(r.cerradoEn) }] : []),
        ]}
      />
      <p className="cb-consultado cb-consultado--aviso">{t(RESPALDO_NO_ES_SEGURO)}</p>
      <EnlacesCelular>
        <EnlaceCelular href={rutaDocumentoRespaldo(r.codigo)}>Ver el documento</EnlaceCelular>
      </EnlacesCelular>
    </>
  );
}

/** Un código que no es de Clover: que no le paguen a quien lo mostró. */
export function RespaldoNoExiste({ codigo, alOtro }: { codigo: string; /** Sin esto, lleva al verificador. */ alOtro?: () => void }) {
  const { t } = useIdioma();
  return (
    <CentradoCelular icono="alerta" tono="ambar" nivel={2} titulo="Ese respaldo no existe" texto={`El código ${codigo} no es de Clover. Si alguien te lo mostró para venderte, no le pagues.`}>
      <Link className="cl-btn" href="/perfil/cuenta/reclamo?tipo=venta">
        {t('Reportarlo')}
      </Link>
      {alOtro ? (
        <button type="button" className="cl-btn cl-btn--secundario" onClick={alOtro}>
          {t('Escribirlo de nuevo')}
        </button>
      ) : (
        <Link className="cl-btn cl-btn--secundario" href="/verificar">
          {t('Escribirlo de nuevo')}
        </Link>
      )}
    </CentradoCelular>
  );
}
