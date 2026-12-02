'use client';

/**
 * C10 · Detalle de boleto (`/boletos/[boleto]`). Ficha 7 + 5: boleto horizontal y datos a la izquierda;
 * estado, «Verificar» y línea de tiempo a la derecha (fija).
 */
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import {
  fecha,
  fechaHora,
  miles,
  nombreLoteria,
  pesos,
  porcentaje,
  type BoletoConRifa,
  type EventoLinea,
  type Reclamo,
  type SelloBoleto,
} from '@clover/datos-compradores';
import { useConsulta } from '@/datos/consulta';
import { ensayo, useSesion } from '@/datos/proveedor';
import { codigoVisible } from '@/locales/f1/boleto';
import { HuellaBoleto } from '@/locales/huella';
import { EnlaceSorteo } from '@/locales/sorteo/enlace';
import { EstadoTalon, QuePruebaSello, TarjetaSello, pasosSelloParaLinea, useSellos } from '@/locales/sorteo/sello';
import { Cargando, Esqueleto, Icono, Marco, Migas, Pagina } from '@/locales';
import {
  BoletoGrande,
  ComoSeElige,
  ErrorZona,
  EtiquetaBoleto,
  LineaTiempo,
  Modal,
  Qr,
  SelloCompacto,
  SiluetaBoleto,
  Verificado,
  descargarBoleto,
  useAvisoBreve,
  useCuenta,
  useRequiereSesion,
  type PasoTiempo,
} from '@/locales/f2';

interface Datos {
  actual: BoletoConRifa;
  mios: BoletoConRifa[];
  linea: EventoLinea[];
  reclamo: Reclamo | null;
}

export default function PaginaBoleto() {
  const conSesion = useRequiereSesion();
  const { boleto: id } = useParams<{ boleto: string }>();
  const consulta = useConsulta<Datos>(
    async (repo) => {
      const actual = await repo.boleto(id);
      // La línea de tiempo ya viene en el boleto cuando la API la trae con fechas: no se pide otra vez la ficha.
      const [linea, todos, reclamo] = await Promise.all([
        actual.linea ?? repo.lineaTiempo(actual.rifa.id),
        repo.boletos(),
        actual.boleto.estado === 'ganador' ? repo.reclamo(actual.boleto.id).catch(() => null) : Promise.resolve(null),
      ]);
      return { actual, mios: todos.filter((b) => b.rifa.id === actual.rifa.id), linea, reclamo };
    },
    [id],
    // Se pide una sola vez, cuando ya hay sesión (antes salía una consulta sin sesión y otra con sesión).
    { activa: conSesion },
  );

  return (
    <Marco activa="boletos" celular={{ titulo: 'Tu boleto', atras: '/boletos' }}>
      <Pagina className="cw-f2-pagina--migas cw-f2-c10">
        {consulta.estado === 'listo' ? (
          <Detalle datos={consulta.datos} />
        ) : (
          <>
            <Migas pasos={[{ texto: 'Boletos', href: '/boletos' }, { texto: 'Tu boleto' }]} />
            {consulta.estado === 'error' ? (
              <div className="cw-f2-zona-error">
                <ErrorZona titulo="No pudimos abrir tu boleto" texto="Revisa tu conexión e intenta de nuevo." alReintentar={consulta.recargar} />
              </div>
            ) : (
              <EsqueletoDetalle />
            )}
          </>
        )}
      </Pagina>
    </Marco>
  );
}

function Detalle({ datos }: { datos: Datos }) {
  const { actual, mios, linea, reclamo } = datos;
  const { boleto, rifa, rifador } = actual;
  const { comprador } = useSesion();
  const cuenta = useCuenta(rifa.fechaSorteo);
  const { mostrar, aviso } = useAvisoBreve();
  const [qr, setQr] = useState(false);
  // TC1 · Sello público. Si hay sello, su huella reemplaza a la «Huella del boleto» de A-09 (una sola huella).
  const sellos = useSellos([boleto.id]);
  const sello = sellos?.[boleto.id] ?? null;

  // Se verifica y se comparte con el código corto (sin «ENSAYO-»): el verificador acepta los dos.
  const codigo = boleto.codigoCorto ?? boleto.codigo;
  const verificarHref = `/verificar?codigo=${encodeURIComponent(codigo)}`;
  const compartir = async () => {
    const texto = `Mi boleto ${boleto.numero} de la rifa ${rifa.nombre}. Verifícalo con el código ${codigo}.`;
    if (navigator.share) {
      try {
        await navigator.share({ title: `Boleto ${boleto.numero}`, text: texto });
      } catch {
        /* la persona cerró el menú */
      }
    } else {
      await navigator.clipboard?.writeText(texto);
      mostrar('Código copiado');
    }
  };
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(codigo);
    } catch {
      /* sin permiso del portapapeles: el código sigue seleccionable */
    }
    mostrar('Código copiado');
  };

  const ganador = boleto.estado === 'ganador';
  const noGanador = boleto.estado === 'no_ganador';
  const resultado = rifa.resultado;

  const tarjeta = (
    <div className="cw-f2-tarjeta">
      <div>
        <EtiquetaBoleto estado={boleto.estado} />
      </div>
      {ganador ? (
        <p className="cw-f2-cuenta">
          Ganaste con el <b>{boleto.numero}</b>.
        </p>
      ) : noGanador && resultado ? (
        <p className="cw-f2-cuenta">
          Ganó el <b>{resultado.numeroGanador}</b>.
        </p>
      ) : (
        cuenta && (
          <p className="cw-f2-cuenta" aria-hidden={cuenta.tipo === 'horas' || undefined}>
            {'texto' in cuenta ? (
              cuenta.texto
            ) : (
              <>
                {cuenta.antes}
                <b>{cuenta.cifra}</b>
                {cuenta.despues}
              </>
            )}
          </p>
        )
      )}
      <p className="cl-dato cl-texto-2">
        Sorteo {fechaHora(rifa.fechaSorteo)} · {nombreLoteria(rifa.loteria)}
      </p>
      {ganador ? (
        <>
          <Link className="cl-btn cl-btn--bloque" href={`/boletos/${boleto.id}/premio`}>
            Reclamar mi premio
          </Link>
          <Link className="cl-btn cl-btn--secundario cl-btn--bloque" href={verificarHref}>
            Verificar
          </Link>
        </>
      ) : (
        <Link className="cl-btn cl-btn--bloque" href={verificarHref}>
          Verificar
        </Link>
      )}
      {noGanador && (
        <Link className="cl-btn cl-btn--texto cw-f2-texto-izq" href={`/boletos/${boleto.id}/resultado`}>
          Ver resultado
        </Link>
      )}
      <p className="cw-f2-ayuda">Cualquiera puede comprobar este boleto con el QR o el código, sin cuenta.</p>
      <EnlaceSorteo rifaId={rifa.id} />
    </div>
  );

  const pasos = pasosLinea(actual, linea, reclamo, sello);
  const tituloTiempo = sello ? 'Línea de tiempo de tu boleto' : 'Línea de tiempo de la rifa';
  const tiempo = (
    <section className="cw-f2-lista-sec" style={{ gap: 16 }} aria-label={tituloTiempo}>
      <h2 className="cl-h3">{tituloTiempo}</h2>
      <LineaTiempo pasos={pasos} />
    </section>
  );

  return (
    <>
      <Migas pasos={[{ texto: 'Boletos', href: '/boletos' }, { texto: rifa.nombre, href: `/rifas/${rifa.id}` }, { texto: 'Tu boleto' }]} />
      <div className="cw-reticula">
        <div className="cw-c7">
          <h1 className="cl-h1 cw-f2-titulo-escritorio">Tu boleto</h1>
          <div className="cw-f2-boleto-zona">
            <div className="cw-f2-boleto-h-zona">
              <BoletoGrande boleto={boleto} rifa={rifa} horizontal alAmpliarQr={() => setQr(true)} talon={sello && <EstadoTalon sello={sello} />} />
            </div>
            <div className="cw-f2-boleto-v-zona">
              <BoletoGrande boleto={boleto} rifa={rifa} alAmpliarQr={() => setQr(true)} talon={sello && <EstadoTalon sello={sello} />} />
            </div>
          </div>
          <div className="cl-grupo-botones cw-f2-acciones-boleto">
            <button className="cl-btn cl-btn--secundario" type="button" onClick={() => void descargarBoleto(boleto, rifa)}>
              <Icono nombre="descargar" />
              Guardar imagen
            </button>
            <button className="cl-btn cl-btn--secundario" type="button" onClick={() => void compartir()}>
              <Icono nombre="compartir" />
              Compartir
            </button>
            <button className="cl-btn cl-btn--texto" type="button" onClick={() => void copiar()}>
              <Icono nombre="copiar" />
              Copiar código
            </button>
          </div>
          {sello ? (
            <div className="cw-s-c10-sello">
              <TarjetaSello sello={sello} boletoId={boleto.id} alAviso={mostrar} />
              <div className="cw-f2-solo-1280">
                <QuePruebaSello sello={sello} />
              </div>
            </div>
          ) : (
            <HuellaBoleto hash={boleto.hashBoleto} className="cw-f2-huella-c10" />
          )}

          <div className="cw-f2-hasta-1279">
            <div style={{ marginTop: 32 }}>{tarjeta}</div>
            <div style={{ marginTop: 48 }}>{tiempo}</div>
            {sello && (
              <div style={{ marginTop: 48 }}>
                <QuePruebaSello sello={sello} />
              </div>
            )}
          </div>

          <section className="cw-f2-seccion" aria-label="Tus números en esta rifa">
            <h2 className="cl-h3">Tus números en esta rifa</h2>
            <div className="cw-f2-fila">
              {mios.map((m) => (
                <Link
                  key={m.boleto.id}
                  href={`/boletos/${m.boleto.id}`}
                  className="cl-numero is-mio cw-f2-celda"
                  aria-current={m.boleto.id === boleto.id ? 'page' : undefined}
                  aria-label={`Boleto ${m.boleto.numero}, tuyo`}
                >
                  <Icono nombre="check" tam={16} />
                  {m.boleto.numero}
                </Link>
              ))}
              <span className="cw-f2-ayuda">Tuyo</span>
            </div>
            <dl className="cl-datos" style={{ maxWidth: 690 }}>
              {comprador && (
                <div style={{ gridColumn: '1 / -1' }}>
                  <dt>Titular</dt>
                  <dd>
                    {comprador.nombre} {comprador.apellido} · C.C. terminada en <span className="cl-mono">{comprador.documentoTerminaEn}</span>
                  </dd>
                </div>
              )}
              <div>
                <dt>Comprado el</dt>
                <dd className="cl-dato">{fecha(boleto.compradoEn)}</dd>
              </div>
              <div>
                <dt>Pagaste</dt>
                <dd className="cl-dato">{pesos(boleto.valor)}</dd>
              </div>
            </dl>
          </section>

          <section className="cw-f2-seccion" aria-label="Cómo se elige al ganador">
            <h2 className="cl-h3">Cómo se elige al ganador</h2>
            <ComoSeElige rifa={rifa} numero={boleto.numero} />
          </section>

          <section className="cw-f2-seccion" aria-label="Datos de la rifa">
            <h2 className="cl-h3">Datos de la rifa</h2>
            <dl className="cl-datos cw-f2-datos-2">
              <div>
                <dt>Rifador</dt>
                <dd className="cw-f2-dd-fila">
                  {rifador.nombre} {rifador.verificado && <Verificado />}
                </dd>
              </div>
              <div>
                <dt>Premio</dt>
                <dd className="cl-dato">{pesos(rifa.valorPremio)}</dd>
              </div>
              <div>
                <dt>Boletos</dt>
                <dd className="cl-dato">{miles(rifa.cantidadBoletos)}</dd>
              </div>
              <div>
                <dt>Precio del boleto</dt>
                <dd className="cl-dato">{pesos(rifa.precioBoleto)}</dd>
              </div>
              <div>
                <dt>Autorización</dt>
                <dd className="cl-dato">{rifa.garantias.autorizacion}</dd>
              </div>
            </dl>
            <div className="cw-f2-fila">
              <SelloCompacto garantias={rifa.garantias} href={`/rifas/${rifa.id}/garantias`} />
            </div>
            <div className="cl-grupo-botones" style={{ marginLeft: -12 }}>
              <Link className="cl-btn cl-btn--texto" href={`/rifas/${rifa.id}`}>
                Ver la rifa
              </Link>
              <Link className="cl-btn cl-btn--texto" href={`/mensajes/canal-${rifa.id}`}>
                Canal de la rifa
              </Link>
            </div>
          </section>
        </div>

        <aside className="cw-f2-derecha cw-fija cw-f2-solo-1280" aria-label="Estado del boleto">
          {tarjeta}
          {tiempo}
        </aside>
      </div>

      <Modal abierto={qr} alCerrar={() => setQr(false)} etiqueta={`Código QR del boleto ${boleto.numero}`} className="cw-f2-dialogo-qr">
        <div className="cw-dialogo__cabeza">
          <h2 className="cl-h3">Boleto {boleto.numero}</h2>
          <button type="button" className="cl-btn-icono" aria-label="Cerrar" onClick={() => setQr(false)}>
            <Icono nombre="cerrar" />
          </button>
        </div>
        <div className="cw-f2-qr-grande">
          <Qr etiqueta={`Código QR del boleto ${boleto.numero}`} tam={320} className="cw-f2-qr-320" />
          <p className="cl-boleto__codigo">{codigoVisible(codigo, ensayo)}</p>
        </div>
      </Modal>
      {aviso}
    </>
  );
}

/** Línea de tiempo de C10: Compra · Cierre de ventas · Sorteo · Resultado · Entrega del premio. */
function pasosLinea({ boleto, rifa, rifador }: BoletoConRifa, linea: EventoLinea[], reclamo: Reclamo | null, sello: SelloBoleto | null): PasoTiempo[] {
  const ev = (t: string) => linea.find((e) => e.titulo === t);
  const cierre = ev('Cierre de ventas');
  const sorteo = ev('Sorteo');
  const resultado = ev('Resultado');
  const entrega = ev('Entrega del premio');
  const r = rifa.resultado;
  const lleno = rifa.vendidos >= rifa.cantidadBoletos;

  const vendidos: ReactNode = (
    <div className="cl-progreso">
      <div
        className="cl-progreso__barra"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={porcentaje(rifa.vendidos, rifa.cantidadBoletos)}
        aria-label={`${miles(rifa.vendidos)} de ${miles(rifa.cantidadBoletos)} boletos vendidos`}
      >
        <span style={{ ['--valor' as string]: `${porcentaje(rifa.vendidos, rifa.cantidadBoletos)}%` }} />
      </div>
      <div className="cl-progreso__texto">
        <span>
          <b>{miles(rifa.vendidos)}</b> de {miles(rifa.cantidadBoletos)} vendidos
        </span>
        <span>{porcentaje(rifa.vendidos, rifa.cantidadBoletos)} %</span>
      </div>
    </div>
  );

  const pasos: (PasoTiempo & { hecho: boolean })[] = [
    {
      titulo: 'Compra',
      hecho: true,
      estado: 'hecho',
      texto: (
        <>
          Compraste el <span className="cl-mono">{boleto.numero}</span> el <span className="cl-mono">{fecha(boleto.compradoEn)}</span>.
        </>
      ),
    },
    // TC1a: la huella y el sello público, después de la compra.
    ...(sello
      ? pasosSelloParaLinea(sello).map((p) => ({
          titulo: p.titulo,
          hecho: p.estado === 'hecho',
          estado: 'pendiente' as const,
          texto: p.en ? (
            <span className="cl-mono">{[fechaHora(p.en), p.detalle].filter(Boolean).join(' · ')}</span>
          ) : (
            (p.detalle ?? '')
          ),
        }))
      : []),
    {
      titulo: 'Cierre de ventas',
      hecho: cierre?.hecho ?? false,
      estado: 'pendiente',
      texto: cierre?.hecho ? (
        lleno ? (
          <>
            Se vendieron los <span className="cl-mono">{miles(rifa.cantidadBoletos)}</span> boletos.
          </>
        ) : (
          <>
            Ventas cerradas · <span className="cl-mono">{miles(rifa.vendidos)}</span> de <span className="cl-mono">{miles(rifa.cantidadBoletos)}</span> vendidos.
          </>
        )
      ) : (
        <>
          Ventas abiertas hasta el <span className="cl-mono">{fechaHora(rifa.cierreVentas)}</span>.{vendidos}
        </>
      ),
    },
    {
      titulo: 'Sorteo',
      hecho: sorteo?.hecho ?? false,
      estado: 'pendiente',
      texto: (
        <>
          <span className="cl-mono">{fechaHora(rifa.fechaSorteo)}</span> · {nombreLoteria(rifa.loteria)}.
        </>
      ),
    },
    {
      titulo: 'Resultado',
      hecho: resultado?.hecho ?? false,
      estado: 'pendiente',
      texto:
        resultado?.hecho && r ? (
          <>
            Premio mayor <span className="cl-mono">{r.premioMayor}</span>
            {r.serie && (
              <>
                , serie <span className="cl-mono">{r.serie}</span>
              </>
            )}
            . Ganó el <span className="cl-mono">{r.numeroGanador}</span>.
          </>
        ) : (
          'Lo publicamos aquí cuando lo confirmemos en dos fuentes oficiales.'
        ),
    },
    {
      titulo: 'Entrega del premio',
      hecho: entrega?.hecho ?? false,
      estado: 'pendiente',
      texto: entrega?.hecho ? (
        boleto.estado === 'ganador' && reclamo?.entrega ? (
          <>
            Premio entregado el <span className="cl-mono">{fecha(reclamo.entrega.fecha)}</span>.
          </>
        ) : (
          'Entregado a la persona ganadora'
        )
      ) : boleto.estado === 'ganador' && reclamo ? (
        <>
          Reclama tu premio antes del <span className="cl-mono">{fecha(reclamo.plazo)}</span>.
        </>
      ) : boleto.estado === 'no_ganador' ? (
        'En coordinación'
      ) : (
        `La coordina ${rifador.nombre} con la persona ganadora.`
      ),
    },
  ];
  const actual = pasos.findIndex((p) => !p.hecho);
  return pasos.map((p, i) => ({ titulo: p.titulo, texto: p.texto, estado: p.hecho ? 'hecho' : i === actual ? 'actual' : 'pendiente' }));
}

function EsqueletoDetalle() {
  return (
    <Cargando etiqueta="Cargando tu boleto">
      <div className="cw-reticula" aria-hidden="true">
        <div className="cw-c7">
          <Esqueleto ancho={220} alto={40} />
          <div style={{ marginTop: 32 }}>
            <SiluetaBoleto horizontal />
          </div>
        </div>
        <div className="cw-f2-derecha">
          <div className="cw-f2-tarjeta">
            <Esqueleto ancho={96} alto={24} />
            <Esqueleto ancho={220} alto={28} />
            <Esqueleto ancho={300} alto={12} />
          </div>
          <div className="cw-f2-lista-sec" style={{ gap: 20 }}>
            {[160, 200, 180].map((a) => (
              <div key={a} style={{ display: 'grid', gridTemplateColumns: '20px 1fr', gap: 16 }}>
                <Esqueleto ancho={20} alto={20} className="cw-f2-esq-punto" />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <Esqueleto ancho={a} alto={16} />
                  <Esqueleto ancho={a + 60} alto={12} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </Cargando>
  );
}
