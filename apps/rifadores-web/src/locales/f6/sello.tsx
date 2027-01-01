'use client';

/**
 * TR3 · Sello de los boletos de la rifa (amplía R14). Ruta `/rifas/[id]/sello`; `?estado=demorados` muestra los datos de
 * ejemplo con sellos demorados, `todos` y `vacio` los otros dos momentos. Un solo registro público. Todo sale de `obtenerSello` y `reporteSellos`; sin datos del
 * sello, un vacío honesto sin cifras ni descarga.
 */
import { useSearchParams } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { formatearCantidad, formatearFecha, formatearHora, type Conversacion, type Rifa, type SelloBoletos } from '@clover/datos-rifadores';
import { SELLO_MOTO_DEMORADOS } from '@clover/datos-rifadores/ejemplo';
import { Boton, Icono } from '@clover/ui-web';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { AvisoFlotante, CabeceraRifa, Cargando, EsqueletoRifa, EstadoCentrado, Migas, rutasDeRifa, useCelular } from '@/locales/kit';
import { Marco } from '@/locales/marcos';
import { useVariante } from '@/locales/variante';
import { copiarTexto, rutaConversacion, useRifaId } from './comunes';
import { descargar as bajarDelServidor } from '@/datos/descargas';
import { MarcoEsperaApp, MarcoRifaApp } from './celular/marco-rifa';
import { SelloCelular, SinSelloCelular } from './celular/sello';
import { bajarArchivo, FilaPanel, ListaPanel } from './panel-piezas';

const TITULO = 'Sello de tus boletos';

/** `30/11/2026 · 23:58`. */
function fechaYHora(instante: string): string {
  return `${formatearFecha(instante)} · ${formatearHora(instante)}`;
}

/** `?estado=` solo adelanta otros momentos del mismo sello. */
function previa(variante: string, sello: SelloBoletos | null): SelloBoletos | null {
  if (variante === 'demorados') return SELLO_MOTO_DEMORADOS;
  if (sello && variante === 'todos') return { ...sello, sellados: sello.vendidos, sellando: 0, demorados: 0, listaDemorados: [] };
  if (sello && variante === 'vacio') return { ...sello, vendidos: 0, sellados: 0, sellando: 0, demorados: 0, listaDemorados: [] };
  return sello;
}

export function SelloRifa() {
  const id = useRifaId();
  const variante = useVariante();
  const datos = useDatos<{ rifa: Rifa; sello: SelloBoletos | null; hoy: string; conversaciones: Conversacion[] }>(async (r) => {
    const [rifa, sello, sesion, conversaciones] = await Promise.all([r.obtenerRifa(id), r.obtenerSello(id), r.obtenerSesion(), r.listarConversaciones().catch(() => [])]);
    return { rifa, sello, hoy: sesion?.hoy ?? '', conversaciones };
  }, [id]);
  const tecnico = useSearchParams().get('vista') === 'tecnico';
  const atras = `/rifas/${encodeURIComponent(id)}`;
  const celular = useCelular();
  const fallo = variante === 'error' || datos.estado === 'error';

  if (celular && (fallo || variante === 'cargando' || datos.estado !== 'listo')) {
    return (
      <MarcoEsperaApp
        id={id}
        titulo=""
        grande={TITULO}
        {...(fallo ? { error: 'No pudimos cargar el sello' } : {})}
        texto="Tus boletos se siguen sellando solos. Revisa tu conexión e intenta de nuevo."
        alReintentar={datos.recargar}
        cargando="Cargando el sello de tus boletos"
        bloque={120}
        filas={2}
      />
    );
  }

  if (fallo) {
    return (
      <Marco activo="rifas" celular={{ atras }}>
        <EstadoCentrado
          tono="error"
          icono="sin-red"
          titulo="No pudimos cargar el sello"
          texto="Tus boletos se siguen sellando solos. Revisa tu conexión e intenta de nuevo."
          acciones={<Boton onClick={datos.recargar}>Reintentar</Boton>}
        />
      </Marco>
    );
  }
  if (variante === 'cargando' || datos.estado === 'cargando') {
    return (
      <Marco activo="rifas" celular={{ atras }}>
        <Cargando etiqueta="Cargando el sello de tus boletos">
          <EsqueletoRifa />
          <div className="rw-p-esq">
            <div>
              <span className="cl-esqueleto rw-p-esq__titulo" />
              <span className="cl-esqueleto rw-p-esq__sello" />
              <span className="cl-esqueleto rw-p-esq__lista" />
            </div>
            <span className="cl-esqueleto rw-p-esq__lateral" />
          </div>
        </Cargando>
      </Marco>
    );
  }
  const { rifa, hoy, conversaciones } = datos.datos;
  const sello = previa(variante, datos.datos.sello);
  const canal = rutaConversacion(conversaciones, (c) => c.tipo === 'canal' && c.rifaId === rifa.id);
  const resumen = rutasDeRifa(rifa).resumen;
  const verTecnico = tecnico && !!sello;
  if (celular) {
    return (
      <MarcoRifaApp rifa={rifa} tono={null} titulo={verTecnico ? 'Detalle técnico' : ''} atras={verTecnico ? `${resumen}/sello` : resumen} aire={24}>
        {!sello || sello.vendidos === 0 ? <SinSelloCelular /> : <Sello rifa={rifa} sello={sello} hoy={hoy} tecnico={tecnico} />}
      </MarcoRifaApp>
    );
  }
  return (
    <Marco activo="rifas" celular={verTecnico ? { titulo: 'Detalle técnico', atras: `${resumen}/sello` } : { atras }}>
      <CabeceraRifa rifa={rifa} activa="resumen" canal={canal} />
      {/* En celular la cabecera de la rifa no sale: el título de la página se lee igual. */}
      <h1 className="cl-solo-lector rw-p-solo-celular">{TITULO} · {rifa.titulo}</h1>
      <div className="rw-solo-escritorio">
        <Migas pasos={[{ texto: 'Resumen', href: resumen }, ...(verTecnico ? [{ texto: TITULO, href: `${resumen}/sello` }, { texto: 'Detalle técnico' }] : [{ texto: TITULO }])]} />
      </div>
      {!sello || sello.vendidos === 0 ? <SinSello sello={sello} /> : <Sello rifa={rifa} sello={sello} hoy={hoy} tecnico={tecnico} />}
    </Marco>
  );
}

function SinSello({ sello }: { sello: SelloBoletos | null }) {
  return (
    <section aria-label={TITULO} role="status">
      <EstadoCentrado
        nivel={1}
        icono="candado"
        titulo={sello ? 'Aún no hay boletos' : 'Todavía no hay datos del sello'}
        texto={
          sello
            ? 'Cuando vendas el primer boleto, su sello empieza solo.'
            : 'Cada boleto que vendes queda con un sello público que prueba que no se alteró. Cuando Clover tenga el sello de los boletos de esta rifa, aquí verás cuántos están sellados.'
        }
      />
    </section>
  );
}

function Dos({ principal, lateral }: { principal: ReactNode; lateral: ReactNode }) {
  return (
    <div className="rw-p-sello">
      <div className="rw-p-sello__principal">{principal}</div>
      <div className="rw-p-sello__lateral">{lateral}</div>
    </div>
  );
}

function Sello({ rifa, sello, hoy, tecnico }: { rifa: Rifa; sello: SelloBoletos; hoy: string; tecnico: boolean }) {
  const repo = useRepositorio();
  const celular = useCelular();
  const [aviso, setAviso] = useState<string | null>(null);
  const [descargando, setDescargando] = useState(false);
  const todos = sello.sellados >= sello.vendidos;
  const demorados = sello.demorados > 0;
  // Hacia abajo: nunca parece completo si falta uno.
  const pct = Math.floor((sello.sellados * 100) / sello.vendidos);
  const cuenta = `${formatearCantidad(sello.sellados)} de ${formatearCantidad(sello.vendidos)}`;
  const intentos = sello.listaDemorados[0]?.intentos;
  const enCamino = `${formatearCantidad(sello.sellando)} en camino`;

  const compartirVerificador = async () => {
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'Verificador público de Clover', text: `Comprueba tu boleto de ${rifa.titulo} con el código, el QR o el PDF: https://${sello.verificador}` });
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return;
      }
    }
    setAviso((await copiarTexto(sello.verificador)) ? 'Enlace copiado' : 'No pudimos copiar el enlace');
  };
  const descargar = async () => {
    setDescargando(true);
    try {
      if (repo.origen === 'api') {
        const r = await bajarDelServidor(repo, { clave: 'sellos', rifaId: rifa.id, formato: 'csv' }, () => false);
        setAviso(r.ok ? 'Reporte descargado' : r.mensaje);
        return;
      }
      const csv = await repo.reporteSellos(rifa.id);
      setAviso(bajarArchivo(`sellos-${rifa.id}.csv`, new Blob([csv], { type: 'text/csv;charset=utf-8' })) ? 'Reporte descargado' : 'No pudimos descargar el reporte');
    } catch {
      setAviso('No pudimos descargar el reporte');
    } finally {
      setDescargando(false);
    }
  };
  const cuandoVuelve = (instante: string) => `Vuelve a intentar ${instante.slice(0, 10) === hoy ? 'hoy' : `el ${formatearFecha(instante)}`} a las ${formatearHora(instante)}`;
  const flotante = aviso ? <AvisoFlotante texto={aviso} icono={aviso.startsWith('No pudimos') ? 'alerta' : 'check'} alCerrar={() => setAviso(null)} /> : null;

  const filas: [string, string][] = [
    ...(sello.ultimoSello ? [['Último sello', fechaYHora(sello.ultimoSello)] as [string, string]] : []),
    ['Sellados', formatearCantidad(sello.sellados)],
    ['En camino', formatearCantidad(sello.sellando)],
    ['Con sello demorado', formatearCantidad(sello.demorados)],
    ...(intentos ? [['Intentos por boleto', `Hasta ${intentos}`] as [string, string]] : []),
    ['Red', 'Registro público'],
  ];

  if (celular) {
    return (
      <>
        <SelloCelular rifa={rifa} sello={sello} filas={filas.map(([c, v]) => [c === 'Con sello demorado' ? 'Demorados' : c, v])} tecnico={tecnico} pct={pct} descargando={descargando} alDescargar={() => void descargar()} alCompartir={() => void compartirVerificador()} />
        {flotante}
      </>
    );
  }
  if (tecnico) {
    return (
      <>
        <Dos
          principal={
            <>
              <h2 className="cl-solo-lector">Detalle técnico</h2>
              <dl className="rw-p-datos rw-p-datos--tarjeta">
                {filas.map(([c, v]) => (
                  <div key={c}>
                    <dt>{c}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            </>
          }
          lateral={
            <section className="rw-p-sello__que">
              <h2>Reporte</h2>
              <p>Trae número, huella, estado, registro y fecha de cada boleto.</p>
              <Boton bloque icono="descargar" cargando={descargando} onClick={() => void descargar()}>
                Descargar el reporte (CSV)
              </Boton>
            </section>
          }
        />
        {flotante}
      </>
    );
  }

  return (
    <>
      <Dos
        principal={
          <>
            <h2 className="rw-p-sello__titulo">{TITULO}</h2>
            {todos ? (
              <div className="rw-p-sello__todos">
                <span className="cl-icono-caja cl-icono-caja--l">
                  <Icono nombre="check" tamano={32} />
                </span>
                <div>
                  <h3>Todos tus boletos están sellados</h3>
                  <p>
                    {cuenta}
                    {sello.ultimoSello ? ` · terminó el ${fechaYHora(sello.ultimoSello)}` : ''}
                  </p>
                </div>
              </div>
            ) : (
              <>
                <p className="rw-p-sello__cifra">
                  {cuenta} <span>boletos sellados</span>
                </p>
                <div className="rw-p-sello__barra" role="progressbar" aria-label="Boletos sellados" aria-valuemin={0} aria-valuemax={sello.vendidos} aria-valuenow={sello.sellados} aria-valuetext={`${cuenta} boletos sellados`}>
                  <i style={{ width: `${pct}%` }} />
                </div>
                <p className="rw-p-sello__camino">
                  {demorados ? `${enCamino} y ${formatearCantidad(sello.demorados)} ${sello.demorados === 1 ? 'demorado' : 'demorados'}.` : `${enCamino}. Es normal: tarda unas horas.`}
                  {sello.ultimoSello ? ` Último sello: ${fechaYHora(sello.ultimoSello)}.` : ''}
                </p>
              </>
            )}
            {demorados ? (
              <section className="rw-p-demorados" aria-label="Boletos demorados">
                <div className="rw-p-demorados__cabeza">
                  <Icono nombre="reloj" />
                  <div>
                    <h3>{sello.demorados === 1 ? '1 boleto se demora en sellarse' : `${formatearCantidad(sello.demorados)} boletos se demoran en sellarse`}</h3>
                    <p>El registro público no respondió. Clover los reintenta solo. El sorteo no se mueve por esto.</p>
                  </div>
                </div>
                <dl className="rw-p-datos">
                  {sello.listaDemorados.map((b) => (
                    <div key={b.numero}>
                      <dt>
                        <span className="cl-solo-lector">Boleto </span>
                        {b.numero}
                      </dt>
                      <dd>
                        Intento {b.intento} de {b.intentos}
                      </dd>
                      <dd className="rw-p-datos__nota">{cuandoVuelve(b.proximo)}</dd>
                    </div>
                  ))}
                </dl>
                <p className="rw-p-nota">Si en {formatearCantidad(sello.horasRevision)} horas siguen sin sello, los revisa el equipo de Clover y te avisamos.</p>
              </section>
            ) : null}
          </>
        }
        lateral={
          <>
            <section className="rw-p-sello__que">
              <h2>Qué es el sello</h2>
              <p>Cada boleto tiene una huella: un código que sale de sus datos. Si alguien cambia el boleto, la huella deja de coincidir. Guardamos esa huella en un registro público.</p>
              <p className="rw-p-nota">No tienes que hacer nada: Clover lo hace solo.</p>
            </section>
            <Boton variante="secundario" icono="compartir" bloque onClick={() => void compartirVerificador()}>
              Compartir el verificador
            </Boton>
            <p className="rw-p-nota rw-p-sello__verificador">
              Con ese enlace, tus compradores revisan su boleto. <span>{sello.verificador}</span>
            </p>
            <ListaPanel>
              <FilaPanel icono="ajustes" titulo="Detalle técnico" apoyo="Último sello, intentos y reporte" href={`/rifas/${encodeURIComponent(rifa.id)}/sello?vista=tecnico`} />
            </ListaPanel>
          </>
        }
      />
      {flotante}
    </>
  );
}
