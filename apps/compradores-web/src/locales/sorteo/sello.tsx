'use client';

/**
 * TC1 · Boleto con sello público (amplía C10): la tarjeta del sello (sellado, en camino, demorado) con su
 * diálogo.
 *
 * Huella única: C7, C10 y C15 ya mostraban la «Huella del boleto» (norma A-09, `hashBoleto`). Si el boleto tiene sello,
 * la huella del sello manda: la sección A-09 no se pinta y su huella (corta, completa y «Copiar huella») vive aquí.
 * Sin sello (la API todavía no lo publica), se queda la sección A-09 como estaba.
 */
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import {
  ErrorDatos,
  TEXTOS_SELLO,
  esperaSello,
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
import { Cuadro, Filas, Historia, copiarTexto } from '@/locales/f2/comunes';
import { BOLETO_MUESTRA_SELLO, EnlaceDato, useEstadoRevision } from './comun';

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

/** Enlace al verificador con el código y la huella, como el QR del boleto. */
export function enlaceComprobar(sello: Pick<SelloBoleto, 'codigo' | 'huella'>): string {
  return `/verificar?codigo=${encodeURIComponent(sello.codigo)}&huella=${encodeURIComponent(sello.huella)}`;
}

/** «Huella a3f9…5e2b»: corta a la vista y completa para el lector de pantalla. */
function huellaLeida(sello: SelloBoleto): ReactNode {
  return (
    <span title={sello.huella}>
      <span aria-hidden="true">{huellaCorta(sello.huella)}</span>
      <span className="cl-oculto">{huellaEnGrupos(sello.huella)}</span>
    </span>
  );
}

/**
 * Tarjeta del sello de C10 (tableros BoletoDetalle, BoletoSellando y BoletoDemorado). Lo técnico va en el diálogo:
 * la prueba completa si ya está sellado, o qué es el sello y cómo va si no. `alAviso` muestra los avisos breves.
 */
export function TarjetaSello({ sello, alAviso, boletoId }: { sello: SelloBoleto; alAviso: (texto: string) => void; boletoId: string }) {
  const [dialogo, setDialogo] = useState(false);
  const { estado, demora } = sello;
  const sellado = estado === 'sellado';
  const proximo = demora?.proximoIntento ? fechaHora(demora.proximoIntento).split(' · ')[1] : null;

  return (
    <>
      <section className="cw-tarjeta cw-sello" aria-labelledby={`sello-${boletoId}`} aria-live={sellado ? undefined : 'polite'}>
        <Cuadro icono={sellado ? 'enlace' : estado === 'demorado' ? 'alerta' : 'reloj'} tono={estado === 'demorado' ? 'ambar' : 'menta'} />
        <div>
          <h2 id={`sello-${boletoId}`}>{sello.titulo}</h2>
          <p>
            {estado === 'demorado'
              ? `Tu boleto es válido y participa: está registrado en Clover desde el ${fechaHora(sello.huellaGuardadaEn).replace(' · ', ' a las ')}. Lo intentamos de nuevo sin que hagas nada${proximo ? `; el próximo intento es a las ${proximo}` : ''}.`
              : sello.explicacion}
          </p>
          {sellado && <p className="cw-sello__fecha">{sello.selladoEn ? `Sellado el ${fechaHora(sello.selladoEn)}` : sello.estadoTexto}</p>}
          <div className="cw-sello__acciones">
            {sellado && (
              <Link className="cl-btn cl-btn--secundario cl-btn--compacto" href={enlaceComprobar(sello)}>
                Comprobar el sello
              </Link>
            )}
            {estado === 'demorado' && (
              <Link className="cl-btn cl-btn--secundario cl-btn--compacto" href={`/perfil/cuenta/reclamo?tipo=boleto&boleto=${encodeURIComponent(boletoId)}`}>
                Escribir a soporte
              </Link>
            )}
            <button type="button" className="cw-enlace" onClick={() => setDialogo(true)}>
              {sellado ? 'Ver la prueba completa' : 'Qué es el sello público'}
            </button>
          </div>
        </div>
      </section>

      {sellado ? (
        <DialogoPruebaSello abierto={dialogo} alCerrar={() => setDialogo(false)} sello={sello} alAviso={alAviso} />
      ) : (
        <DialogoQueEs abierto={dialogo} alCerrar={() => setDialogo(false)} sello={sello} />
      )}
    </>
  );
}

/** Qué prueba el sello; la última línea dice qué no muestra. */
function QuePrueba({ sello }: { sello: SelloBoleto }) {
  const puntos = sello.quePrueba.length ? sello.quePrueba : quePruebaSello(sello.selladoEn ?? sello.huellaGuardadaEn);
  return (
    <>
      <h3>Qué prueba el sello</h3>
      <ul className="cw-puntos">
        {puntos.map((t, i) => (
          <li key={t}>
            <Icono nombre={i === puntos.length - 1 ? 'info' : 'check'} tam={20} />
            {t}
          </li>
        ))}
      </ul>
    </>
  );
}

/** Qué es el sello y cómo va, mientras el registro público lo confirma. */
function DialogoQueEs({ abierto, alCerrar, sello }: { abierto: boolean; alCerrar: () => void; sello: SelloBoleto }) {
  const { demora } = sello;
  return (
    <Dialogo abierto={abierto} alCerrar={alCerrar} titulo="Qué es el sello público">
      <div className="cw-prueba">
        <p>{TEXTOS_SELLO.sellado.explicacion}</p>
        <Historia
          etiqueta="Pasos del sello"
          pasos={sello.pasos.map((p) => ({
            titulo: p.titulo,
            texto: [p.en && p.estado !== 'pendiente' ? fechaHora(p.en) : '', p.detalle ?? ''].filter(Boolean).join(' · '),
            estado: p.estado === 'hecho' ? 'hecho' : p.estado === 'en_curso' ? 'actual' : 'pendiente',
          }))}
        />
        <Filas
          datos={[
            ['Huella guardada', huellaLeida(sello)],
            ['Bloque', 'Pendiente'],
            demora && ['Intentos', `${demora.intentos}${demora.proximoIntento ? ` · el próximo a las ${fechaHora(demora.proximoIntento).split(' · ')[1]}` : ''}`],
          ]}
        />
        <QuePrueba sello={sello} />
        <p>{demora?.aviso ?? esperaSello(sello, new Date())}</p>
      </div>
    </Dialogo>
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
  const copiar = async () => alAviso((await copiarTexto(sello.huella)) ? 'Huella copiada' : 'No pudimos copiarla. Selecciónala en el recuadro.');
  return (
    <Dialogo
      abierto={abierto}
      alCerrar={alCerrar}
      titulo="La prueba de tu sello"
      className="cw-dialogo--600 cw-pie-apilado"
      pie={
        <>
          <EnlaceDato url={sello.enlacePdf} className="cl-btn cl-btn--secundario" descarga alNoDisponible={alAviso}>
            <Icono nombre="descargar" />
            Descargar el PDF
          </EnlaceDato>
          {r.confirmado && (
            <EnlaceDato url={r.enlacePrueba} className="cl-btn" descarga alNoDisponible={alAviso}>
              <Icono nombre="descargar" />
              Descargar la prueba .ots
            </EnlaceDato>
          )}
        </>
      }
    >
      <div className="cw-prueba">
        <p>Esto es lo que necesita cualquier persona para comprobar tu boleto sin pedirle permiso a Clover.</p>
        <div className="cw-prueba__titulo">
          <h3>Huella del boleto (SHA-256)</h3>
          <button type="button" className="cw-enlace" onClick={() => void copiar()}>
            Copiar huella
          </button>
        </div>
        <p className="cw-prueba__huella">{huellaEnGrupos(sello.huella)}</p>
        <p className="cw-prueba__nota">Si cambia un solo dato del boleto, esta huella cambia por completo.</p>
        <Filas
          datos={[
            !r.confirmado && ['Estado', sello.estadoTexto],
            ['Registro', r.detalle],
            r.bloque !== undefined && ['Bloque', miles(r.bloque)],
            r.transaccion && ['Transacción', <span key="t" title={r.transaccion}>{huellaCorta(r.transaccion)}</span>],
            r.fechaBloque && ['Fecha y hora', fechaHora(r.fechaBloque)],
            sello.selladoJuntoCon !== undefined && ['Sellado junto con', `${miles(sello.selladoJuntoCon)} boletos más`],
          ]}
        />
        {r.confirmado && (
          <EnlaceDato url={r.enlaceBloque} className="cw-enlace" alNoDisponible={alAviso}>
            Ver el bloque en un explorador público
          </EnlaceDato>
        )}
        <h3>Qué datos forman la huella</h3>
        <p>{sello.datosDeLaHuella}</p>
        {sello.selladoJuntoCon !== undefined && <p>{sello.explicacionLote}</p>}
        <QuePrueba sello={sello} />
      </div>
    </Dialogo>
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
