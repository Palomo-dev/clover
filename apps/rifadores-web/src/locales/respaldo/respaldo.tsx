'use client';

/**
 * Respaldo de entrega de una rifa publicada: el certificado, de dónde sale la plata, y el caso cuando Clover responde.
 * Previas (`?estado=`, solo con el ejemplo): `uso`, `compra`, `cerrado`, `copiado`, `cargando`, `error`.
 */
import Link from 'next/link';
import { useState } from 'react';
import { ErrorRepositorio, escenaRespaldo, formatearFecha, formatearPesos, pasosDelCaso, type CasoRespaldoRifa, type RespaldoDeRifa, type Rifa } from '@clover/datos-rifadores';
import { Boton, Icono } from '@clover/ui-web';
import type { NombreIcono } from '@clover/tokens/iconos';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { copiarTexto, rutaConversacion, useRifaId } from '@/locales/f6/comunes';
import { AvisoFlotante, CabeceraRifa, Cargando, Columnas, Dialogo, EsqueletoRifa, EstadoCentrado, etapaDeRifa, Migas, rutasDeRifa } from '@/locales/kit';
import { Marco } from '@/locales/marcos';
import { Caja, LineaPasos, Renglones } from '@/locales/regalos/comun';
import { useVariante } from '@/locales/variante';
import { Certificado, enlaceDe } from './certificado';
import { bajarRespaldo } from './bajar';

export const rutaRespaldo = (rifaId: string) => `/rifas/${encodeURIComponent(rifaId)}/respaldo`;

const RUTA_ESCRIBIR = '/historial?estado=soporte';

export function RespaldoRifa() {
  const id = useRifaId();
  const variante = useVariante();
  const carga = useDatos(
    async (r) => {
      // Las rifas publicadas antes de que existiera el respaldo no lo tienen, y el servidor lo dice con un 404: no es una falla.
      let sinRespaldo = '';
      const leer = r.respaldoDeRifa(id).catch((e: unknown) => {
        if (!(e instanceof ErrorRepositorio && e.codigoApi === 'RESPALDO_NO_ENCONTRADO')) throw e;
        sinRespaldo = e.message;
        return null;
      });
      const [rifa, leido, conversaciones, entrega] = await Promise.all([r.obtenerRifa(id), leer, r.listarConversaciones().catch(() => []), r.obtenerEntrega(id).catch(() => null)]);
      const respaldo = leido && r.origen === 'ejemplo' ? escenaRespaldo(variante, leido) : leido;
      return { rifa, respaldo, sinRespaldo, canal: rutaConversacion(conversaciones, (c) => c.tipo === 'canal' && c.rifaId === id), entregado: entrega?.estado === 'Validada' ? entrega.fecha : undefined };
    },
    [id, variante],
  );
  const atras = `/rifas/${encodeURIComponent(id)}`;
  if (variante === 'cargando' || carga.estado === 'cargando') {
    return (
      <Marco activo="rifas" celular={{ titulo: 'Respaldo de entrega', atras }}>
        <Cargando etiqueta="Cargando el respaldo">
          <EsqueletoRifa />
          <div className="rw-g-esq rw-g-esq--cert">
            <span className="cl-esqueleto" />
            <span className="cl-esqueleto" />
          </div>
        </Cargando>
      </Marco>
    );
  }
  if (variante === 'error' || carga.estado === 'error') {
    return (
      <Marco activo="rifas" celular={{ titulo: 'Respaldo de entrega', atras }}>
        <EstadoCentrado tono="error" icono="sin-red" titulo="No pudimos cargar el respaldo" texto="Sigue en pie aunque no lo veas. Intenta de nuevo." acciones={<Boton onClick={carga.recargar}>Reintentar</Boton>} />
      </Marco>
    );
  }
  return <Pantalla {...carga.datos} variante={variante} />;
}

function Pantalla({ rifa, respaldo, sinRespaldo, canal, entregado, variante }: { rifa: Rifa; respaldo: RespaldoDeRifa | null; sinRespaldo: string; canal: string; entregado: string | undefined; variante: string }) {
  const repo = useRepositorio();
  const [aviso, setAviso] = useState(repo.origen === 'ejemplo' && variante === 'copiado' ? 'Enlace copiado' : '');
  const [compromiso, setCompromiso] = useState(false);
  const [bajando, setBajando] = useState(false);
  const rutas = rutasDeRifa(rifa, canal);
  const c = respaldo?.certificado;
  const caso = respaldo?.casos.find((x) => x.estado !== 'cancelado');
  // La rifa puede seguir «En venta» en la escena de ejemplo aunque el caso ya esté abierto.
  const etapa = caso ? 'cerrada' : c?.estado === 'cerrado' ? 'terminada' : etapaDeRifa(rifa.estado);
  const bajar = async () => {
    if (!c) return;
    setBajando(true);
    const mal = await bajarRespaldo(repo, c);
    setBajando(false);
    setAviso(mal ?? 'Respaldo descargado');
  };

  return (
    <Marco
      activo="rifas"
      celular={{ titulo: 'Respaldo de entrega', atras: rutas.resumen }}
      capas={
        <>
          {compromiso && respaldo ? (
            <Dialogo abierto alCerrar={() => setCompromiso(false)} titulo="Tu compromiso con Clover" ancho={600} pie={<Boton onClick={() => setCompromiso(false)}>Entendido</Boton>}>
              <p className="rw-g-mensaje">{respaldo.compromiso.texto}</p>
              <Renglones
                filas={[
                  ...(respaldo.compromiso.firmante ? [{ etiqueta: 'Firma', valor: respaldo.compromiso.firmante }] : []),
                  ...(respaldo.compromiso.firmado ? [{ etiqueta: 'Firmado el', valor: formatearFecha(respaldo.compromiso.firmado.slice(0, 10)) }] : []),
                  { etiqueta: 'Costo para ti', valor: 'Incluido en la comisión' },
                ]}
              />
            </Dialogo>
          ) : null}
          {aviso ? <AvisoFlotante key={aviso} texto={aviso} icono={aviso.startsWith('No pudimos') ? 'alerta' : 'check'} alCerrar={() => setAviso('')} /> : null}
        </>
      }
    >
      <CabeceraRifa
        rifa={rifa}
        activa="resumen"
        etapa={etapa}
        canal={canal}
        acciones={
          etapa === 'venta' ? (
            <Boton variante="compra" icono="compartir" href={rutas.compartir} comoEnlace={Link}>
              Compartir
            </Boton>
          ) : undefined
        }
      />
      <Migas className="rw-solo-escritorio" pasos={[{ texto: 'Resumen', href: rutas.resumen }, { texto: 'Respaldo de entrega' }]} />
      {!respaldo ? (
        <EstadoCentrado nivel={2} icono="poliza" titulo={sinRespaldo ? 'Esta rifa no lleva respaldo' : 'Esta rifa lleva una póliza'} texto={sinRespaldo || 'La entrega la cubre la póliza de una aseguradora, no el respaldo de Clover.'} acciones={<Boton href={rutas.resumen} comoEnlace={Link}>Volver a la rifa</Boton>} />
      ) : !c ? (
        <EstadoCentrado
          nivel={2}
          icono="poliza"
          titulo="Se activa al publicar"
          texto={respaldo.estado === 'firmado' ? 'Ya firmaste el compromiso. Cuando publiques la rifa, aquí ves el respaldo.' : 'Firmas el compromiso al publicar la rifa y aquí ves el respaldo.'}
          acciones={<Boton href={rutas.resumen} comoEnlace={Link}>Volver a la rifa</Boton>}
        />
      ) : (
        <Columnas ancho={400} className="rw-cert-pagina" etiquetaLateral="Cómo funciona" lateral={caso ? <CursoDelCaso r={respaldo} caso={caso} /> : c.estado === 'cerrado' ? <Cumplio entregado={entregado} /> : <DeDondeSale rifa={rifa} respaldo={respaldo} alVer={() => setCompromiso(true)} />}>
          <Certificado c={c} />
          {caso && caso.estado !== 'entregado' ? (
            <section className="rw-g-caso rw-cert-caso">
              <h3>{caso.estado === 'compra_aprobada' ? 'Clover ya compró el premio' : 'No entregaste a tiempo y Clover está respondiendo'}</h3>
              <p>
                {caso.estado === 'compra_aprobada'
                  ? 'Se lo entregamos a quien ganó. Después hacemos la cuenta final contigo.'
                  : 'Estamos comprando el premio con la plata de tus ventas. Todavía puedes entregarlo tú mientras no aprobemos la compra.'}
              </p>
              <div className="rw-g-acciones">
                {caso.estado === 'compra_aprobada' ? null : (
                  <Boton href={rutas.entrega} comoEnlace={Link}>
                    Entregar el premio
                  </Boton>
                )}
                <Boton variante="secundario" href={RUTA_ESCRIBIR} comoEnlace={Link}>
                  Hablar con Clover
                </Boton>
              </div>
            </section>
          ) : (
            <div className="rw-g-acciones">
              <Boton icono="descargar" cargando={bajando} onClick={() => void bajar()}>
                Descargar PDF
              </Boton>
              {c.estado === 'activo' ? (
                <>
                  <Boton variante="secundario" icono="copiar" onClick={async () => setAviso((await copiarTexto(enlaceDe(c))) ? 'Enlace copiado' : 'No pudimos copiar el enlace')}>
                    Copiar enlace
                  </Boton>
                  <Boton variante="secundario" icono="ojo" href={`/rc/${c.codigo.replace(/^RC-/, '')}`} comoEnlace={Link}>
                    Ver como comprador
                  </Boton>
                </>
              ) : null}
              <Boton variante="texto" href={`${rutaRespaldo(rifa.id)}/pdf`} comoEnlace={Link}>
                Ver el PDF
              </Boton>
            </div>
          )}
        </Columnas>
      )}
    </Marco>
  );
}

function Fila({ icono, titulo, apoyo }: { icono: NombreIcono; titulo: string; apoyo: string }) {
  return (
    <li>
      <Caja nombre={icono} />
      <span>
        <b>{titulo}</b>
        <small>{apoyo}</small>
      </span>
    </li>
  );
}

function DeDondeSale({ rifa, respaldo, alVer }: { rifa: Rifa; respaldo: RespaldoDeRifa; alVer: () => void }) {
  return (
    <div className="rw-g-lado">
      <section>
        <h2 className="rw-g-t2">De dónde sale</h2>
        <ul className="rw-g-filas">
          <Fila icono="candado" titulo="Primero, la plata de las ventas" apoyo={`${formatearPesos(rifa.vendidos * rifa.precio)} guardados hoy`} />
          <Fila icono="banco" titulo="Si no alcanza, el fondo de Clover" apoyo="La diferencia la pone Clover" />
          <li>
            <button type="button" className="rw-g-filas__boton" onClick={alVer}>
              <Caja nombre="documento" />
              <span>
                <b>Tu compromiso firmado</b>
                <small>Tú le respondes a Clover por lo que pague</small>
              </span>
              <Icono nombre="adelante" tamano={20} />
            </button>
          </li>
        </ul>
        <h2 className="rw-g-t2 rw-g-t2--aire">Cuándo se usa</h2>
        <ul className="rw-g-filas">
          <Fila icono="reloj" titulo={`Si pasan ${respaldo.certificado?.diasEntrega ?? 30} días sin entrega`} apoyo="Contados desde que Clover verifica a quien ganó" />
          <Fila icono="regalo" titulo="Quien ganó recibe el mismo premio" apoyo="O uno equivalente, de igual valor" />
        </ul>
      </section>
    </div>
  );
}

const dia = (i: string) => formatearFecha(i.slice(0, 10));

function CursoDelCaso({ r, caso }: { r: RespaldoDeRifa; caso: CasoRespaldoRifa }) {
  const hechos = pasosDelCaso(caso);
  const cuenta = caso.cuenta;
  return (
    <div className="rw-g-lado">
      <section>
        <h2 className="rw-g-t2">Cómo va</h2>
        <LineaPasos
          hechos={hechos}
          pasos={[
            { titulo: 'Se venció el plazo', apoyo: dia(r.entregarHasta ?? caso.pedido) },
            { titulo: hechos > 1 ? 'Clover te llamó' : 'Clover te llama', ...(hechos > 1 ? {} : { apoyo: 'Ten a la mano tus datos de la entrega' }) },
            { titulo: hechos > 2 ? 'Clover compró el premio' : 'Clover compra el premio', apoyo: caso.estado === 'espera_ganador' ? 'Quien ganó decide si acepta uno equivalente' : hechos === 2 ? 'En curso' : '' },
            { titulo: 'Entrega a quien ganó', apoyo: 'Con acta y fotos' },
            { titulo: 'Se hace la cuenta final', apoyo: cuenta && cuenta.debes > 0 ? `Debes ${formatearPesos(cuenta.debes)}` : 'Te devolvemos lo que sobre' },
          ]}
        />
      </section>
      {cuenta ? (
        <section>
          <h2 className="rw-g-t2">La cuenta</h2>
          <div className="rw-g-filas">
            <Renglones
              filas={[
                { etiqueta: 'La compra', valor: formatearPesos(cuenta.compra) },
                { etiqueta: 'Salió de tus ventas', valor: formatearPesos(cuenta.deTusVentas) },
                { etiqueta: 'La puso Clover', valor: formatearPesos(cuenta.teCobramos) },
                ...(cuenta.pagaste ? [{ etiqueta: 'Ya pagaste', valor: formatearPesos(cuenta.pagaste) }] : []),
                { etiqueta: 'Debes', valor: formatearPesos(cuenta.debes), grande: true },
              ]}
            />
          </div>
        </section>
      ) : null}
    </div>
  );
}

function Cumplio({ entregado }: { entregado: string | undefined }) {
  return (
    <section className="rw-cert-cumplio">
      <h2>Cumpliste. No se usó.</h2>
      <p>{entregado ? `El premio se entregó el ${formatearFecha(entregado)} y el respaldo quedó cerrado.` : 'Entregaste el premio y el respaldo quedó cerrado.'}</p>
    </section>
  );
}
