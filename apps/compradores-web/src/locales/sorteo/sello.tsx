'use client';

/**
 * TC1 · Boleto con sello público (amplía C10 y C7): el estado del sello en el talón, la tarjeta del sello (sellado,
 * sellando, demorado), «Qué prueba el sello», la prueba completa (hoja en celular, diálogo en escritorio) y la franja
 * compacta de C7.
 *
 * Huella única: C7, C10 y C15 ya mostraban la «Huella del boleto» (norma A-09, `hashBoleto`). Si el boleto tiene sello,
 * la huella del sello manda: la sección A-09 no se pinta y su huella (corta, completa y «Copiar huella») vive aquí.
 * Sin sello (la API todavía no lo publica), se queda la sección A-09 como estaba.
 */
import Link from 'next/link';
import { useState } from 'react';
import {
  ErrorDatos,
  TEXTOS_SELLO,
  esperaSello,
  fecha,
  fechaHora,
  huellaCorta,
  huellaEnGrupos,
  miles,
  quePruebaSello,
  type EstadoSello,
  type PasoTransparencia,
  type RepositorioCompradores,
  type SelloBoleto,
} from '@clover/datos-compradores';
import { useConsulta } from '@/datos/consulta';
import { Dialogo, Icono } from '@/locales';
import { BOLETO_MUESTRA_SELLO, EnlaceDato, IconoS, PasosTransparencia, useEstadoRevision } from './comun';

export const ESTADOS_SELLO: readonly EstadoSello[] = ['sellado', 'sellando', 'demorado'];

/**
 * Lee el sello del boleto. Sin sello (`no_encontrado`, `no_implementado`) devuelve `null`: el boleto sigue válido y se
 * muestra la huella A-09. En revisión (`?estado=sellado|sellando|demorado`) fuerza el estado y, si el boleto real aún no
 * tiene sello, usa el del boleto de las mesas.
 */
export async function leerSello(repo: RepositorioCompradores, boletoId: string, simular?: EstadoSello): Promise<SelloBoleto | null> {
  const opciones = simular ? { simular } : undefined;
  try {
    return await repo.selloBoleto(boletoId, opciones);
  } catch (e) {
    const sinSello = e instanceof ErrorDatos && (e.codigo === 'no_encontrado' || e.codigo === 'no_implementado');
    if (!sinSello) throw e;
    if (simular && boletoId !== BOLETO_MUESTRA_SELLO) return repo.selloBoleto(BOLETO_MUESTRA_SELLO, opciones).catch(() => null);
    return null;
  }
}

/** Sellos de varios boletos (C7 con varios boletos). Un error deja ese boleto sin sello. */
export function useSellos(boletoIds: string[], activa = true) {
  const simular = useEstadoRevision(ESTADOS_SELLO);
  const consulta = useConsulta(
    async (repo) => {
      const lista = await Promise.all(boletoIds.map((id) => leerSello(repo, id, simular).catch(() => null)));
      return Object.fromEntries(boletoIds.map((id, i) => [id, lista[i] ?? null])) as Record<string, SelloBoleto | null>;
    },
    [boletoIds.join(','), simular],
    { activa: activa && boletoIds.length > 0 },
  );
  return consulta.estado === 'listo' ? consulta.datos : null;
}

/** Línea del talón: «Sello público · bloque 978.416» (verde) o «Sello público en camino». */
export function EstadoTalon({ sello }: { sello: SelloBoleto }) {
  const sellado = sello.estado === 'sellado';
  return (
    <span className={`s-estado ${sellado ? 's-estado--ok' : 's-estado--espera'} cw-s-talon`}>
      {sellado ? <IconoS nombre="huella" tam={16} /> : <Icono nombre="reloj" tam={16} className="cl-giro" />}
      {sello.etiquetaTalon}
    </span>
  );
}

/** Enlace al verificador con el código y la huella, como el QR del boleto. */
export function enlaceComprobar(sello: Pick<SelloBoleto, 'codigo' | 'huella'>): string {
  return `/verificar?codigo=${encodeURIComponent(sello.codigo)}&huella=${encodeURIComponent(sello.huella)}`;
}

/** «Huella a3f9…5e2b» como en las mesas. */
function filaHuella(sello: SelloBoleto, dato = 'Huella') {
  return (
    <div>
      <dt>{dato}</dt>
      <dd className="cl-dato" title={sello.huella}>
        <span aria-hidden="true">{huellaCorta(sello.huella)}</span>
        <span className="cl-oculto">{huellaEnGrupos(sello.huella)}</span>
      </dd>
    </div>
  );
}

/**
 * Tarjeta del sello (TC1a sellado, TC1b sellando, TC1d demorado). `alAviso` muestra los avisos breves (copiar,
 * enlaces de ensayo).
 */
export function TarjetaSello({ sello, alAviso, boletoId }: { sello: SelloBoleto; alAviso: (texto: string) => void; boletoId: string }) {
  const [prueba, setPrueba] = useState(false);
  const [queEs, setQueEs] = useState(false);
  const estado = sello.estado;

  return (
    <>
      <section className="s-sello cw-s-sello" aria-labelledby={`sello-${boletoId}`} aria-live={estado === 'sellado' ? undefined : 'polite'}>
        <div className="s-sello__cabeza">
          <span className={`cl-icono-caja${estado === 'demorado' ? ' cl-icono-caja--tinta' : ''}`}>
            {estado === 'demorado' ? <Icono nombre="alerta" /> : <IconoS nombre="huella" />}
          </span>
          <div className="s-pila-2">
            <h2 className="s-sello__titulo" id={`sello-${boletoId}`}>
              {sello.titulo}
            </h2>
            <p className="cl-cuerpo">{estado === 'demorado' ? (sello.demora?.motivo ?? sello.explicacion) : sello.explicacion}</p>
          </div>
        </div>

        {estado === 'sellado' && (
          <>
            <span className="s-estado s-estado--ok">
              <Icono nombre="check-circulo" tam={16} />
              {sello.selladoEn ? `Sellado el ${fechaHora(sello.selladoEn)}` : sello.estadoTexto}
            </span>
            <dl className="c2-datos">
              <div>
                <dt>Dónde quedó</dt>
                <dd>{sello.registro.nombre}</dd>
              </div>
              {sello.registro.bloque !== undefined && (
                <div>
                  <dt>Bloque</dt>
                  <dd className="cl-dato">{miles(sello.registro.bloque)}</dd>
                </div>
              )}
              {filaHuella(sello)}
            </dl>
            <div className="cl-grupo-botones cl-grupo-botones--apilado">
              <Link className="cl-btn cl-btn--secundario cl-btn--bloque" href={enlaceComprobar(sello)}>
                <Icono nombre="verificado" />
                Comprobar el sello
              </Link>
              <button type="button" className="cl-btn cl-btn--texto cl-btn--bloque" onClick={() => setPrueba(true)}>
                Ver la prueba completa
              </button>
            </div>
          </>
        )}

        {estado === 'sellando' && (
          <>
            <PasosTransparencia pasos={sello.pasos} etiqueta="Pasos del sello" />
            <dl className="c2-datos">
              {filaHuella(sello)}
              <div>
                <dt>Bloque</dt>
                <dd className="cl-texto-2">Pendiente</dd>
              </div>
            </dl>
            <button type="button" className="cl-btn cl-btn--texto cl-btn--bloque" onClick={() => setQueEs(true)}>
              Qué es el sello público
            </button>
          </>
        )}

        {estado === 'demorado' && (
          <>
            <div className="cl-aviso cl-aviso--exito">
              <Icono nombre="check-circulo" />
              <div>
                <p className="cl-cuerpo-fuerte">{sello.garantia.titulo}</p>
                <p className="cl-pie">{sello.garantia.texto}</p>
              </div>
            </div>
            <dl className="c2-datos">
              {filaHuella(sello, 'Huella guardada')}
              {sello.demora && (
                <div>
                  <dt>Intentos</dt>
                  <dd className="cl-dato">
                    {sello.demora.intentos}
                    {sello.demora.proximoIntento ? ` · el próximo a las ${fechaHora(sello.demora.proximoIntento).split(' · ')[1]}` : ''}
                  </dd>
                </div>
              )}
            </dl>
            <p className="cl-pie cl-texto-2">{sello.demora?.aviso}</p>
          </>
        )}
      </section>
      {estado === 'demorado' && (
        <Link className="cl-btn cl-btn--texto cl-btn--bloque cw-s-soporte" href={`/perfil/cuenta/reclamo?tipo=boleto&boleto=${encodeURIComponent(boletoId)}`}>
          Escribir a soporte
        </Link>
      )}

      <DialogoPruebaSello abierto={prueba} alCerrar={() => setPrueba(false)} sello={sello} alAviso={alAviso} />
      <Dialogo abierto={queEs} alCerrar={() => setQueEs(false)} titulo="Qué es el sello público">
        <div className="s-pila-2 cw-s-dialogo">
          <p className="cl-cuerpo">{TEXTOS_SELLO.sellado.explicacion}</p>
          <ul className="s-lista-puntos">
            {sello.quePrueba.map((t, i) => (
              <li key={t}>
                <Icono nombre={i === sello.quePrueba.length - 1 ? 'info' : 'check'} />
                <span className="cl-cuerpo">{t}</span>
              </li>
            ))}
          </ul>
          <p className="cl-pie cl-texto-2">{esperaSello(sello, new Date())}</p>
        </div>
      </Dialogo>
    </>
  );
}

/** «Qué prueba el sello» (TC1a): solo con el sello confirmado. */
export function QuePruebaSello({ sello }: { sello: SelloBoleto }) {
  if (sello.estado !== 'sellado') return null;
  const puntos = sello.quePrueba.length ? sello.quePrueba : quePruebaSello(sello.selladoEn ?? sello.huellaGuardadaEn);
  return (
    <section className="c2-seccion cw-s-seccion" aria-labelledby="que-prueba">
      <h2 className="cl-h3" id="que-prueba">
        Qué prueba el sello
      </h2>
      <ul className="s-lista-puntos">
        {puntos.map((t, i) => (
          <li key={t}>
            <Icono nombre={i === puntos.length - 1 ? 'info' : 'check'} />
            <span className="cl-cuerpo">{t}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** TC1c · La prueba completa del sello: lo que cualquiera necesita para comprobar el boleto sin Clover. */
export function DialogoPruebaSello({
  abierto,
  alCerrar,
  sello,
  alAviso,
}: {
  abierto: boolean;
  alCerrar: () => void;
  sello: SelloBoleto;
  alAviso: (texto: string) => void;
}) {
  const r = sello.registro;
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(sello.huella);
      alAviso('Huella copiada.');
    } catch {
      alAviso('No pudimos copiarla. Selecciónala en el recuadro.');
    }
  };
  return (
    <Dialogo abierto={abierto} alCerrar={alCerrar} titulo="La prueba de tu sello" className="cw-s-hoja">
      <div className="cw-s-prueba">
        <p className="cl-cuerpo cl-texto-2">Esto es lo que necesita cualquier persona para comprobar tu boleto sin pedirle permiso a Clover.</p>

        <div className="s-pila-2">
          <span className="cl-rotulo">Huella del boleto (SHA-256)</span>
          <p className="s-huella">{huellaEnGrupos(sello.huella)}</p>
          <div className="cw-s-fila-pie">
            <p className="cl-pie cl-texto-2">Si cambia un solo dato del boleto, esta huella cambia por completo.</p>
            <button type="button" className="cl-btn cl-btn--texto cw-s-copiar" onClick={() => void copiar()}>
              <Icono nombre="copiar" />
              Copiar huella
            </button>
          </div>
        </div>

        <dl className="c2-datos">
          <div>
            <dt>Estado</dt>
            <dd>
              {r.confirmado ? (
                <span className="s-estado s-estado--ok">
                  <Icono nombre="check-circulo" tam={16} />
                  Confirmado
                </span>
              ) : (
                <span className="s-estado s-estado--espera">{sello.estadoTexto}</span>
              )}
            </dd>
          </div>
          <div>
            <dt>Registro público</dt>
            <dd>{r.detalle}</dd>
          </div>
          {r.bloque !== undefined && (
            <div>
              <dt>Bloque</dt>
              <dd className="cl-dato">{miles(r.bloque)}</dd>
            </div>
          )}
          {r.fechaBloque && (
            <div>
              <dt>Fecha del bloque</dt>
              <dd className="cl-dato">{fechaHora(r.fechaBloque)}</dd>
            </div>
          )}
          {r.transaccion && (
            <div>
              <dt>Transacción</dt>
              <dd className="cl-dato" title={r.transaccion}>
                {huellaCorta(r.transaccion)}
              </dd>
            </div>
          )}
          {sello.selladoJuntoCon !== undefined && (
            <div>
              <dt>Sellado junto con</dt>
              <dd>
                <span className="cl-dato">{miles(sello.selladoJuntoCon)}</span> boletos más
              </dd>
            </div>
          )}
        </dl>

        <div className="cl-grupo-botones cl-grupo-botones--apilado">
          {r.confirmado && (
            <EnlaceDato url={r.enlaceBloque} className="cl-btn cl-btn--secundario cl-btn--bloque" alEnsayo={alAviso}>
              <Icono nombre="enlace" />
              Ver el bloque en un explorador público
            </EnlaceDato>
          )}
          {r.confirmado && (
            <EnlaceDato url={r.enlacePrueba} className="cl-btn cl-btn--secundario cl-btn--bloque" descarga alEnsayo={alAviso}>
              <Icono nombre="descargar" />
              Descargar la prueba (.ots)
            </EnlaceDato>
          )}
          <EnlaceDato url={sello.enlacePdf} className="cl-btn cl-btn--secundario cl-btn--bloque" descarga alEnsayo={alAviso}>
            <Icono nombre="documento" />
            Descargar el boleto en PDF
          </EnlaceDato>
        </div>

        <details className="c2-seccion" open>
          <summary className="cl-cuerpo-fuerte">Qué datos forman la huella</summary>
          <p className="cl-pie cl-texto-2">{sello.datosDeLaHuella}</p>
        </details>
        {sello.selladoJuntoCon !== undefined && <p className="cl-pie cl-texto-2">{sello.explicacionLote}</p>}
      </div>
    </Dialogo>
  );
}

/**
 * Franja del sello para C7 (después de comprar el boleto suele estar «sellando»): el estado, la huella y el enlace
 * al detalle del boleto, donde está la tarjeta completa.
 */
export function FranjaSello({ sello, boletoId }: { sello: SelloBoleto; boletoId: string }) {
  const sellado = sello.estado === 'sellado';
  return (
    <section className="s-sello cw-s-franja" aria-label="Sello público" aria-live={sellado ? undefined : 'polite'}>
      <div className="s-sello__cabeza">
        <span className={`cl-icono-caja${sello.estado === 'demorado' ? ' cl-icono-caja--tinta' : ''}`}>
          {sello.estado === 'demorado' ? <Icono nombre="alerta" /> : <IconoS nombre="huella" />}
        </span>
        <div className="s-pila-2">
          <h2 className="s-sello__titulo">{sello.titulo}</h2>
          <p className="cl-pie cl-texto-2">{sello.estado === 'demorado' ? sello.garantia.texto : sello.explicacion}</p>
        </div>
      </div>
      <dl className="c2-datos">
        {filaHuella(sello)}
        <div>
          <dt>Bloque</dt>
          {sellado && sello.registro.bloque !== undefined ? (
            <dd className="cl-dato">{miles(sello.registro.bloque)}</dd>
          ) : (
            <dd className="cl-texto-2">Pendiente</dd>
          )}
        </div>
      </dl>
      <Link className="cl-btn cl-btn--texto cw-s-franja__enlace" href={`/boletos/${encodeURIComponent(boletoId)}`}>
        Ver el sello de tu boleto
      </Link>
    </section>
  );
}

/**
 * Pasos del sello que se suman a la línea de tiempo de C10 después de «Compra» (TC1a: «Huella guardada» y «Sello
 * público»). Con el sello en camino, «Sello público» queda pendiente con su texto tranquilo.
 */
export function pasosSelloParaLinea(sello: SelloBoleto): PasoTransparencia[] {
  const huella: PasoTransparencia = { titulo: 'Huella guardada', estado: 'hecho', en: sello.huellaGuardadaEn };
  if (sello.estado === 'sellado') {
    return [
      huella,
      {
        titulo: 'Sello público',
        estado: 'hecho',
        ...(sello.selladoEn ? { en: sello.selladoEn } : {}),
        ...(sello.registro.bloque !== undefined ? { detalle: `bloque ${miles(sello.registro.bloque)}` } : {}),
      },
    ];
  }
  return [huella, { titulo: 'Sello público', estado: 'pendiente', detalle: sello.estado === 'sellando' ? 'En camino: te avisamos cuando esté.' : sello.estadoTexto }];
}

/** «el 30/11/2026»: la fecha del sello para textos cortos. */
export function fechaSello(sello: SelloBoleto): string {
  return fecha(sello.selladoEn ?? sello.huellaGuardadaEn);
}
