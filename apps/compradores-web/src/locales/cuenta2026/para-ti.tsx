'use client';

/** «Para ti» (tablero ParaTi): una rifa grande, las que cierran pronto de lo que le gusta y lo nuevo con algo distinto. */
import Link from 'next/link';
import { useState } from 'react';
import { armarParaTi, fecha, pesos, type Rifa } from '@clover/datos-compradores';
import { Icono } from '@clover/ui-web';
import { useConsulta, useDemo } from '@/datos/consulta';
import { useRepositorio } from '@/datos/proveedor';
import { Marco, Migas, Pagina } from '@/locales';
import { useLugar } from '../compra2026/ciudad';
import { BotonCabecera, Centrado, Enlace, Esperando, Fila, Grupo, Hoja, Boton, MarcoApp, NoCargo, Seccion, TituloGrande, useCelular } from '../cuenta-celular/piezas';
import { Avisos, FotoMini, Modal, avisar } from '../f3/comunes';
import { useExigirSesion } from '../f3/sesion';
import { Cargando, Encabezado, Esqueleto, EsqueletoTarjetas, EstadoCentrado, EstadoErrorCarga, TarjetaDeRifa } from '../kit';

/** En celular, un renglón por rifa. */
function Filas({ titulo, rifas }: { titulo: string; rifas: { rifa: Rifa; etiqueta?: string }[] }) {
  if (rifas.length === 0) return null;
  return (
    <Seccion titulo={titulo}>
      <Grupo>
        {rifas.map(({ rifa, etiqueta }) => (
          <Fila
            key={rifa.id}
            href={`/rifas/${rifa.id}`}
            izquierda={<FotoMini rifa={rifa} tam={56} />}
            titulo={<span translate="no">{rifa.nombre}</span>}
            detalle={`${pesos(rifa.precioBoleto, rifa.moneda)} · Sortea el ${fecha(rifa.fechaSorteo)}`}
            {...(etiqueta ? { derecha: <span className="cl-etiqueta cl-etiqueta--exito">{etiqueta}</span> } : {})}
          />
        ))}
      </Grupo>
    </Seccion>
  );
}

export function PaginaParaTi() {
  const repo = useRepositorio();
  const demo = useDemo();
  const { comprador } = useExigirSesion();
  const { ciudad } = useLugar();
  const celular = useCelular();
  const [porque, setPorque] = useState(false);
  const [guardadas, setGuardadas] = useState<Record<string, boolean>>({});
  const municipio = ciudad?.municipio;
  const c = useConsulta(
    async (r) => {
      const lugar = municipio ? { municipio } : {};
      const [descubrir, cercanas, recientes, gustos] = await Promise.all([
        r.descubrir(lugar),
        r.rifas({ orden: 'sorteo_cercano', ...lugar }),
        r.rifas({ orden: 'recientes', ...lugar }),
        r.gustos().catch(() => null),
      ]);
      // Un video puede ser de una rifa que no se vende donde está: aquí solo van las que sí.
      const seVenden = new Set(cercanas.map((x) => x.id));
      return { ...armarParaTi({ descubrir: descubrir.filter((x) => seVenden.has(x.rifa.id)), cercanas, recientes, gustos }), aprende: gustos?.aprender ?? true, guardadas: descubrir.filter((x) => x.guardada).map((x) => x.rifa.id) };
    },
    [comprador?.id, municipio],
    { activa: Boolean(comprador) },
  );

  const guardada = (id: string) => guardadas[id] ?? (c.estado === 'listo' && c.datos.guardadas.includes(id));
  const alGuardar = async (id: string) => {
    const nuevo = !guardada(id);
    setGuardadas((g) => ({ ...g, [id]: nuevo }));
    try {
      await repo.guardarRifa(id, nuevo);
    } catch {
      setGuardadas((g) => ({ ...g, [id]: !nuevo }));
      avisar('No pudimos guardarla. Intenta otra vez.', 'error');
    }
  };
  const tarjeta = (r: Rifa, etiqueta?: string, destacada = false) => (
    <TarjetaDeRifa
      key={r.id}
      rifa={r}
      destacada={destacada}
      guardada={guardada(r.id)}
      alGuardar={() => void alGuardar(r.id)}
      nivelTitulo={destacada ? 2 : 3}
      {...(etiqueta ? { etiqueta: <span className="cl-etiqueta cl-etiqueta--exito">{etiqueta}</span> } : {})}
    />
  );
  const mis = (
    <Link className="cl-btn cl-btn--secundario" href="/perfil/intereses">
      <Icono nombre="ajustes" tamano={20} />
      Mis gustos
    </Link>
  );
  const datos = c.estado === 'listo' ? c.datos : null;
  const nada = demo === 'vacio' || (datos && !datos.destacada && !datos.cierran.length && !datos.nuevas.length);
  const explica = `${
    datos && !datos.aprende
      ? 'Salen por lo que elegiste, por tu ciudad y por fecha de sorteo.'
      : 'Miramos lo que ves, guardas y compartes, tu ciudad y la fecha del sorteo. También te mostramos rifas nuevas y 1 de cada 10 distinta.'
  } Ningún rifador paga para salir aquí.`;
  const apoyo = datos && !datos.aprende ? 'Según lo que elegiste.' : 'Según lo que ves y guardas.';

  // En celular, la pantalla de la app: sin pestañas, título grande y filas.
  if (celular && c.estado === 'error')
    return (
      <MarcoApp activa={null} atras="/rifas" centrada>
        <NoCargo titulo="No pudimos cargar tus rifas" alReintentar={c.recargar} nivel={1} />
      </MarcoApp>
    );
  if (celular && nada)
    return (
      <MarcoApp activa={null} atras="/rifas" centrada>
        <Centrado
          icono="rifas"
          titulo="Todavía no hay rifas para ti"
          texto="Elige lo que te gusta o mira todas las rifas que se venden donde estás."
          acciones={[
            { texto: 'Ver rifas', href: '/rifas' },
            { texto: 'Mis gustos', href: '/perfil/intereses' },
          ]}
        />
      </MarcoApp>
    );
  if (celular)
    return (
      <MarcoApp activa={null} atras="/rifas" acciones={<BotonCabecera icono="ajustes" etiqueta="Mis gustos" href="/perfil/intereses" />} className="ce-parati" pie>
        <TituloGrande detalle={apoyo}>Para ti</TituloGrande>
        {datos ? (
          <>
            {datos.destacada && tarjeta(datos.destacada, undefined, true)}
            <Filas titulo="Cierran pronto" rifas={datos.cierran.map((rifa) => ({ rifa }))} />
            <Filas titulo="Recién publicadas" rifas={datos.nuevas.filter((n) => n.etiqueta === 'Nueva')} />
            <Filas titulo="Algo distinto" rifas={datos.nuevas.filter((n) => n.etiqueta !== 'Nueva').map(({ rifa }) => ({ rifa }))} />
            <Enlace alTocar={() => setPorque(true)}>Por qué veo esto</Enlace>
          </>
        ) : (
          <Esperando etiqueta="Cargando tus rifas" altos={[376, 180, 100]} />
        )}
        {porque && (
          <Hoja
            titulo="Por qué veo esto"
            alCerrar={() => setPorque(false)}
            className="ce-hoja-dos"
            acciones={
              <>
                <Boton variante="secundario" alTocar={() => setPorque(false)}>
                  Entendido
                </Boton>
                <Boton href="/perfil/intereses">Mis gustos</Boton>
              </>
            }
          >
            <p>{explica}</p>
          </Hoja>
        )}
      </MarcoApp>
    );

  return (
    <Marco activa="rifas" pie>
      <Pagina {...(c.estado === 'error' || nada ? { className: 'cw-llena' } : {})}>
        {c.estado === 'error' ? (
          <EstadoErrorCarga titulo="No pudimos cargar tus rifas" alReintentar={c.recargar} />
        ) : nada ? (
          <EstadoCentrado
            icono="rifas"
            titulo="Todavía no hay rifas para ti"
            texto="Elige lo que te gusta o mira todas las rifas que se venden donde estás."
            acciones={
              <>
                <Link className="cl-btn" href="/rifas">
                  Ver rifas
                </Link>
                {mis}
              </>
            }
          />
        ) : (
          <>
            <Migas pasos={[{ texto: 'Rifas', href: '/rifas' }, { texto: 'Para ti' }]} />
            <Encabezado titulo="Para ti" apoyo={apoyo} acciones={mis} />
            {!datos ? (
              <Cargando etiqueta="Cargando tus rifas">
                <Esqueleto alto={376} className="cw-esq-bloque" />
                <div className="cw-parati__rejilla cw-parati__esq">
                  <EsqueletoTarjetas cuantas={3} />
                </div>
              </Cargando>
            ) : (
              <div className="cw-parati">
                {datos.destacada && tarjeta(datos.destacada, undefined, true)}
                {datos.cierran.length > 0 && (
                  <section aria-labelledby="parati-cierran">
                    <div className="cw-parati__titulo">
                      <h2 id="parati-cierran">Cierran pronto</h2>
                      <span>De lo que te gusta</span>
                    </div>
                    <div className="cw-parati__rejilla">{datos.cierran.map((r) => tarjeta(r))}</div>
                  </section>
                )}
                {datos.nuevas.length > 0 && (
                  <section aria-labelledby="parati-nuevas">
                    <div className="cw-parati__titulo">
                      <h2 id="parati-nuevas">{datos.nuevas.some((n) => n.etiqueta === 'Algo distinto') ? 'Recién publicadas y algo distinto' : 'Recién publicadas'}</h2>
                      <span>Para que descubras</span>
                    </div>
                    <div className="cw-parati__rejilla">{datos.nuevas.map((n) => tarjeta(n.rifa, n.etiqueta))}</div>
                  </section>
                )}
                <button type="button" className="cl-enlace cw-parati__porque" onClick={() => setPorque(true)}>
                  Por qué veo esto
                </button>
              </div>
            )}
          </>
        )}
      </Pagina>
      <Modal
        abierto={porque}
        alCerrar={() => setPorque(false)}
        titulo="Por qué veo esto"
        pie={
          <div className="cw-dos-botones26">
            <button type="button" className="cl-btn cl-btn--secundario" onClick={() => setPorque(false)}>
              Entendido
            </button>
            <Link className="cl-btn" href="/perfil/intereses">
              Mis gustos
            </Link>
          </div>
        }
      >
        <p>{explica}</p>
      </Modal>
      <Avisos />
    </Marco>
  );
}
