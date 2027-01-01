'use client';

/**
 * Un regalo: cuánto falta, quiénes ganaron, qué falta entregar y cómo se eligió. Mientras el sistema elige, vuelve a mirar solo.
 * Previas (`?estado=`, solo con el ejemplo): `adelantar`, `fecha`, `cancelar`, `datos`, `subir`, `leyendo`, `no-coincide`, `ver-prueba`, `prueba`, `canal`.
 */
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { alEsconderse, cadaTanto } from '@clover/tokens/red';
import { formatearCantidad, formatearPesos, type Conversacion, type DetalleRegalo, type GanadorRegalo, type InstanteISO, type RegalosDeRifa, type Rifa } from '@clover/datos-rifadores';
import { Avatar, Boton, Etiqueta, Icono, Logo } from '@clover/ui-web';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { rutaConversacion, useRifaId } from '@/locales/f6/comunes';
import { AvisoFlotante, Cargando, Columnas, Dialogo, EsqueletoRifa, EstadoCentrado, Migas, useCelular } from '@/locales/kit';
import { Marco } from '@/locales/marcos';
import { MarcoEsperaApp } from '@/locales/f6/celular/marco-rifa';
import { useVariante } from '@/locales/variante';
import { ahoraDe, Caja, canalDe, Fallo, LineaPasos, MarcoRegalos, mensajeDe, NotaRegalo, RondasDeLaRifa, rutaRegalos } from './comun';
import { DialogoCanal, DialogoDatos, DialogoEleccion, DialogoFecha, DialogoRevisar, DialogoSubir, DialogoVerPrueba, type PruebaElegida } from './dialogos';
import { DetalleCelular } from './celular/detalle';
import { cuando, diaYHora, enLista, etiquetaDe, falta, filaDe, pasosDe, personas, soloDia, vigentes, vistaDe, type AccionGanador } from './logica';

interface Datos {
  rifa: Rifa;
  r: DetalleRegalo;
  de: RegalosDeRifa;
  conversaciones: Conversacion[];
  ahora: InstanteISO;
}

/** Cada cuánto se vuelve a preguntar mientras el sistema elige. */
const ESPERA = 2500;

export function DetalleDeRegalo() {
  const id = useRifaId();
  const p = useParams<{ codigo: string }>();
  const codigo = decodeURIComponent(p?.codigo ?? '');
  const carga = useDatos<Datos>(
    async (r) => {
      const [rifa, detalle, de, conversaciones, ahora] = await Promise.all([r.obtenerRifa(id), r.obtenerRegalo(codigo), r.obtenerRegalos(id), r.listarConversaciones().catch(() => []), ahoraDe(r)]);
      return { rifa, r: detalle, de, conversaciones, ahora };
    },
    [id, codigo],
  );
  const atras = rutaRegalos(id);
  const celular = useCelular();
  if (carga.estado === 'listo') return <Pantalla key={codigo} inicial={carga.datos} />;
  if (celular) return <MarcoEsperaApp seguida id={id} titulo="" atras={atras} bloque={230} cargando="Cargando el regalo" texto="Lo que ya hiciste sigue en pie." {...(carga.estado === 'error' ? { error: 'No pudimos cargar este regalo', alReintentar: carga.recargar } : {})} />;
  return (
    <Marco activo="rifas" celular={{ titulo: 'Regalo', atras }}>
      {carga.estado === 'cargando' ? (
        <Cargando etiqueta="Cargando el regalo">
          <EsqueletoRifa />
          <div className="rw-g-esq">
            <span className="cl-esqueleto" />
            <span className="cl-esqueleto" />
            <span className="cl-esqueleto" />
            <span className="cl-esqueleto" />
          </div>
        </Cargando>
      ) : (
        <EstadoCentrado tono="error" icono="sin-red" titulo="No pudimos cargar este regalo" texto="Lo que ya hiciste sigue en pie. Intenta de nuevo." acciones={<Boton onClick={carga.recargar}>Reintentar</Boton>} />
      )}
    </Marco>
  );
}

type Capa = { tipo: 'adelantar' | 'fecha' | 'cancelar' | 'eleccion' | 'canal' } | { tipo: 'datos' | 'subir' | 'ver'; g: GanadorRegalo } | { tipo: 'revisar'; g: GanadorRegalo; p: PruebaElegida } | null;

function capaDePrevia(estado: string, r: DetalleRegalo): Capa {
  const g = r.ganadores[0];
  if (estado === 'adelantar' || estado === 'fecha' || estado === 'cancelar' || estado === 'canal') return { tipo: estado };
  if (estado === 'prueba') return { tipo: 'eleccion' };
  if (!g) return null;
  if (estado === 'datos' || estado === 'subir') return { tipo: estado, g };
  if (estado === 'ver-prueba') return { tipo: 'ver', g };
  if (estado === 'leyendo' || estado === 'no-coincide') {
    const coincide = estado === 'leyendo';
    return {
      tipo: 'revisar',
      g,
      p: { archivoRef: coincide ? 'ARC-EJEMPLO' : 'ARC-NO-COINCIDE', nombre: 'comprobante.png', lectura: { coincide, valor: coincide ? r.valor : r.valor / 10, fecha: '2026-11-30T09:22:00-05:00', destino: 'laura.ejemplo@correo.co', chequeos: [] } },
    };
  }
  return null;
}

function Pantalla({ inicial }: { inicial: Datos }) {
  const { rifa, conversaciones, de } = inicial;
  const celular = useCelular();
  const repo = useRepositorio();
  const router = useRouter();
  const variante = useVariante();
  const nuevo = useSearchParams().get('nuevo') === '1';
  const [r, setR] = useState(inicial.r);
  const [ahora, setAhora] = useState(inicial.ahora);
  const [capa, setCapa] = useState<Capa>(() => (repo.origen === 'ejemplo' ? capaDePrevia(variante, inicial.r) : null));
  const [aviso, setAviso] = useState(() => (nuevo && inicial.r.estado === 'programado' ? `Regalo programado. Ya les avisamos a ${personas(inicial.r.participan ?? 0)}.` : ''));
  const vista = vistaDe(r);
  const etiqueta = etiquetaDe(r);
  const { hechos, pasos } = pasosDe(r);
  const todos = vigentes(r);
  const rutas = { regalos: rutaRegalos(rifa.id) };

  useEffect(() => {
    if (vista !== 'eligiendo') return;
    let vivo = true;
    const mirar = async () => {
      try {
        const [d, t] = await Promise.all([repo.obtenerRegalo(r.codigo), ahoraDe(repo)]);
        if (!vivo) return;
        setR(d);
        setAhora(t);
      } catch {
        /* se vuelve a mirar en el próximo turno */
      }
    };
    const parar = cadaTanto(() => void mirar(), ESPERA);
    return () => {
      vivo = false;
      parar();
    };
  }, [vista, repo, r.codigo]);

  // Quien ganó deja sus datos y confirma desde su app: al volver a esta pestaña, y cada medio minuto, se mira de nuevo.
  const esperando = repo.origen === 'api' && r.estado !== 'programado' && r.estado !== 'cancelado' && r.estado !== 'cumplido' && vista !== 'eligiendo';
  useEffect(() => {
    if (!esperando) return;
    let vivo = true;
    const mirar = () => {
      Promise.all([repo.obtenerRegalo(r.codigo), ahoraDe(repo)]).then(
        ([d, t]) => {
          if (!vivo) return;
          setR(d);
          setAhora(t);
        },
        () => undefined,
      );
    };
    const parar = cadaTanto(mirar, 30_000);
    const dejar = alEsconderse((oculta) => !oculta && mirar());
    return () => {
      vivo = false;
      parar();
      dejar();
    };
  }, [esperando, repo, r.codigo]);

  // La cuenta regresiva: al llegar a cero, se pregunta de nuevo.
  useEffect(() => {
    if (vista !== 'programado' || repo.origen === 'ejemplo') return;
    return cadaTanto(() => {
      void ahoraDe(repo).then(async (t) => {
        setAhora(t);
        if (Date.parse(t) >= Date.parse(r.elegirEn)) setR(await repo.obtenerRegalo(r.codigo));
      }).catch(() => undefined);
    }, 30_000);
  }, [vista, repo, r.codigo, r.elegirEn]);

  const cerrar = () => setCapa(null);
  const escribirle = (g: GanadorRegalo) => router.push(rutaConversacion(conversaciones, (c) => c.tipo === 'comprador' && c.titulo === g.alias));
  const actuar = (g: GanadorRegalo, a: AccionGanador) => {
    if (a === 'entregar') setCapa({ tipo: 'datos', g });
    else if (a === 'ver-prueba') setCapa({ tipo: 'ver', g });
    else if (a === 'subir-otra') setCapa({ tipo: 'subir', g });
    else escribirle(g);
  };
  const canal = canalDe(conversaciones, rifa.id);
  const una = r.cantidad === 1;
  const loQue = r.tipo === 'producto' ? `«${r.descripcion ?? r.nombre}»` : formatearPesos(r.valor);
  const plazo = pasos[3]?.apoyo.replace(/^Hasta el /, '');

  if (celular)
    return (
      <DetalleCelular
        rifa={rifa}
        r={r}
        ahora={ahora}
        de={de}
        canal={canal}
        previa={repo.origen === 'ejemplo' ? variante : ''}
        avisoInicial={nuevo && inicial.r.estado === 'programado' ? `Listo. Ya les avisamos a ${personas(inicial.r.participan ?? de.participan)}.` : ''}
        alCambiar={setR}
        alEscribir={escribirle}
      />
    );

  const principal = (
    <>
      {vista === 'programado' ? (
        <>
          <section className="rw-g-cuenta">
            <p>Falta</p>
            <strong>{falta(r.elegirEn, ahora)}</strong>
            <p>{diaYHora(r.elegirEn)}</p>
          </section>
          <dl className="rw-g-cifras">
            <div>
              <dt>Regalo</dt>
              <dd>{r.tipo === 'producto' ? (r.descripcion ?? '') : formatearPesos(r.valor)}</dd>
              <dd>a cada persona</dd>
            </div>
            <div>
              <dt>Ganadores</dt>
              <dd>{r.cantidad}</dd>
            </div>
            <div>
              <dt>Participan</dt>
              <dd>{formatearCantidad(r.participan ?? 0)}</dd>
              <dd>y quienes compren antes</dd>
            </div>
          </dl>
          <div className="rw-g-acciones">
            {r.puede.elegirAhora ? <Boton onClick={() => setCapa({ tipo: 'adelantar' })}>Elegir ahora</Boton> : null}
            {r.puede.cambiarFecha ? (
              <Boton variante="secundario" onClick={() => setCapa({ tipo: 'fecha' })}>
                Cambiar la fecha
              </Boton>
            ) : null}
            {r.puede.cancelar ? (
              <Boton variante="texto" className="rw-g-acciones__fin" onClick={() => setCapa({ tipo: 'cancelar' })}>
                Cancelar el regalo
              </Boton>
            ) : null}
          </div>
        </>
      ) : null}
      {vista === 'cancelado' ? (
        <section className="rw-g-caso">
          <h3>Este regalo no se hizo</h3>
          <p>Lo cancelaste antes de que se eligiera. Ya les avisamos a quienes participaban.</p>
        </section>
      ) : null}
      {vista === 'eligiendo' ? (
        <section className="rw-g-eligiendo" role="status">
          <Logo variante="simbolo_negativo_sinfondo" alto={96} alt="" />
          <h3>{r.participan ? `Eligiendo entre ${personas(r.participan)}` : 'Eligiendo'}</h3>
          <p>{r.listaCerrada ? `La lista quedó sellada a las ${r.listaCerrada.slice(11, 16)}. Nadie la puede cambiar.` : 'La lista se está cerrando.'}</p>
        </section>
      ) : null}
      {vista === 'ganadores' ? (
        <section className="rw-g-celebra">
          <h3>
            {todos.length === 1 ? 'Ganó' : 'Ganaron'} {enLista(todos.map((g) => g.alias))}
          </h3>
          <p>
            {una ? `Ya le avisamos. Entrégale ${loQue}` : `Ya les avisamos. Entrégales ${loQue} a cada persona`}
            {plazo && !plazo.startsWith('Tienes') ? ` antes del ${plazo}.` : '.'}
          </p>
        </section>
      ) : null}
      {vista === 'completo' ? (
        <section className="rw-g-celebra">
          <h3>{una ? 'Listo, ya lo recibió' : todos.length === 2 ? 'Listo, los dos lo recibieron' : `Listo, ${todos.length} lo recibieron`}</h3>
          <p>Tus compradores ven este regalo cumplido en tu perfil.</p>
        </section>
      ) : null}
      {vista === 'vencido' ? <CasoVencido r={r} alEntregar={(g) => setCapa({ tipo: 'datos', g })} /> : null}
      {vista === 'reclamo' ? <CasoReclamo r={r} ahora={ahora} alCambiar={setR} alEscribir={escribirle} alSubir={(g) => setCapa({ tipo: 'subir', g })} /> : null}
      {vista === 'sin-datos' ? <CasoSinDatos r={r} /> : null}

      {r.ganadores.length ? (
        <ul className="rw-g-ganadores">
          {r.ganadores.map((g) => {
            const f = filaDe(g, ahora);
            return (
              <li key={g.id}>
                <Avatar nombre={g.alias} {...(g.foto ? { imagen: g.foto } : {})} tamano={40} decorativo />
                <span className="rw-g-ganadores__quien">
                  <b>{g.alias}</b>
                  <small>
                    {f.apoyo}
                    {g.suplente ? ' · Entró en lugar de otra persona' : ''}
                  </small>
                </span>
                <Etiqueta tono={f.tono}>{f.estado}</Etiqueta>
                {f.accion ? (
                  <Boton compacto variante={f.accion === 'entregar' ? 'principal' : 'secundario'} aria-label={`${ACCION[f.accion]}: ${g.alias}`} onClick={() => actuar(g, f.accion as AccionGanador)}>
                    {ACCION[f.accion]}
                  </Boton>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      {r.conPrueba && r.ganadores.length && vista !== 'vencido' && vista !== 'reclamo' && vista !== 'sin-datos' ? (
        <button type="button" className="rw-g-eleccion" onClick={() => setCapa({ tipo: 'eleccion' })}>
          <Caja nombre="azar" />
          <span>
            <b>Cómo se eligió</b>
            <small>Prueba {r.codigo} · cualquiera la revisa</small>
          </span>
          <Icono nombre="adelante" tamano={20} />
        </button>
      ) : null}
      {vista === 'completo' ? (
        <div className="rw-g-acciones">
          {canal ? (
            <Boton variante="compra" onClick={() => setCapa({ tipo: 'canal' })}>
              Contarlo en el canal
            </Boton>
          ) : null}
          <Boton variante="secundario" href="/videos/nuevo" comoEnlace={Link}>
            Hacer un video
          </Boton>
        </div>
      ) : null}
    </>
  );

  const lateral = (
    <div className="rw-g-lado">
      <section>
        <h2 className="rw-g-t2">Cómo va</h2>
        <LineaPasos pasos={pasos} hechos={hechos} {...(vista === 'cancelado' ? { sinActual: true } : {})} />
      </section>
      {vista === 'completo' ? <RondasDeLaRifa de={de} /> : vista === 'vencido' || vista === 'reclamo' || vista === 'sin-datos' ? null : <NotaRegalo />}
    </div>
  );

  const capas = (
    <>
      {capa?.tipo === 'adelantar' ? <Adelantar r={r} alCerrar={cerrar} alElegir={async () => { setR(await repo.elegirRegaloAhora(r.codigo)); cerrar(); }} /> : null}
      {capa?.tipo === 'cancelar' ? <Cancelar r={r} alCerrar={cerrar} alCancelar={async () => { setR(await repo.cancelarRegalo(r.codigo)); cerrar(); setAviso('Cancelaste el regalo. Ya les avisamos.'); }} /> : null}
      {capa?.tipo === 'fecha' ? (
        <DialogoFecha
          r={r}
          ahora={ahora}
          antesDe={de.antesDe}
          alCerrar={cerrar}
          alGuardar={async (f) => {
            const d = await repo.cambiarFechaRegalo(r.codigo, f);
            setR(d);
            cerrar();
            setAviso(`Listo. Se elige el ${diaYHora(d.elegirEn).toLowerCase()}.`);
          }}
        />
      ) : null}
      {capa?.tipo === 'datos' ? <DialogoDatos r={r} g={capa.g} alCerrar={cerrar} alSeguir={() => setCapa({ tipo: 'subir', g: capa.g })} /> : null}
      {capa?.tipo === 'subir' ? <DialogoSubir r={r} g={capa.g} alCerrar={cerrar} alLeer={(p) => setCapa({ tipo: 'revisar', g: capa.g, p })} /> : null}
      {capa?.tipo === 'revisar' ? (
        <DialogoRevisar
          r={r}
          g={capa.g}
          p={capa.p}
          alCerrar={cerrar}
          alCambiar={() => setCapa({ tipo: 'subir', g: capa.g })}
          alGuardar={async (mostrarEnCanal) => {
            const { g, p } = capa;
            setR(await repo.guardarPruebaRegalo(r.codigo, g.id, { archivoRef: p.archivoRef, mostrarEnCanal }));
            cerrar();
            setAviso(p.lectura.coincide ? `Guardamos la prueba. ${g.alias} ya puede confirmar.` : 'Guardamos la prueba. La revisa una persona de Clover.');
          }}
        />
      ) : null}
      {capa?.tipo === 'ver' ? <DialogoVerPrueba r={r} g={capa.g} ahora={ahora} alCerrar={cerrar} alSubir={() => setCapa({ tipo: 'subir', g: capa.g })} /> : null}
      {capa?.tipo === 'eleccion' ? <DialogoEleccion codigo={r.codigo} alCerrar={cerrar} alAvisar={setAviso} /> : null}
      {capa?.tipo === 'canal' && canal ? (
        <DialogoCanal
          r={r}
          alCerrar={cerrar}
          alPublicar={async (texto) => {
            await repo.enviarMensaje(canal.id, texto);
            cerrar();
            setAviso('Lo publicaste en el canal.');
          }}
        />
      ) : null}
      {aviso ? <AvisoFlotante key={aviso} texto={aviso} alCerrar={() => setAviso('')} /> : null}
    </>
  );

  return (
    <MarcoRegalos rifa={rifa} conversaciones={conversaciones} atras={rutas.regalos} titulo={r.nombre} compartir={vista !== 'completo'} capas={capas}>
      <Migas className="rw-solo-escritorio" pasos={[{ texto: 'Regalos', href: rutas.regalos }, { texto: r.nombre }]} />
      <header className="rw-g-nombre">
        <h2>{r.nombre}</h2>
        <Etiqueta tono={etiqueta.tono}>{etiqueta.texto}</Etiqueta>
      </header>
      <Columnas ancho={380} lateral={lateral} etiquetaLateral="Cómo va">
        {principal}
      </Columnas>
    </MarcoRegalos>
  );
}

const ACCION: Record<AccionGanador, string> = { entregar: 'Entregar', 'ver-prueba': 'Ver prueba', 'subir-otra': 'Subir otra', escribir: 'Escribirle', recordar: 'Recordarle' };

function CasoVencido({ r, alEntregar }: { r: DetalleRegalo; alEntregar: (g: GanadorRegalo) => void }) {
  const tarde = r.ganadores.filter((g) => g.estado === 'atrasado');
  const g = tarde[0];
  if (!g) return null;
  return (
    <section className="rw-g-caso rw-g-caso--vencido">
      <h3>
        <Icono nombre="alerta" tamano={24} />
        Te falta entregarle a {enLista(tarde.map((x) => x.alias))}
      </h3>
      <p>
        {g.entregarHasta ? `El plazo era hasta el ${soloDia(g.entregarHasta)}. ` : 'Se pasó el plazo. '}
        Mientras no lo entregues, no puedes crear más regalos ni enviar rifas nuevas. Si sigue así, lo revisa una persona de Clover.
      </p>
      <Boton onClick={() => alEntregar(g)}>Entregar ahora</Boton>
    </section>
  );
}

function CasoReclamo({ r, ahora, alCambiar, alEscribir, alSubir }: { r: DetalleRegalo; ahora: InstanteISO; alCambiar: (r: DetalleRegalo) => void; alEscribir: (g: GanadorRegalo) => void; alSubir: (g: GanadorRegalo) => void }) {
  const repo = useRepositorio();
  const [texto, setTexto] = useState('');
  const [abierto, setAbierto] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState('');
  const g = r.ganadores.find((x) => x.estado === 'en_revision');
  if (!g) return null;
  const subida = g.pruebas[0]?.subida ?? g.enviado;
  if (!g.reclamo) {
    return (
      <section className="rw-g-caso">
        <h3>Una persona de Clover revisa la prueba de {g.alias}</h3>
        <p>No coincide con el regalo. Si te equivocaste de archivo, sube otro. Si está bien, {g.alias} confirma si le llegó completo.</p>
        <Boton onClick={() => alSubir(g)}>Subir otra prueba</Boton>
      </section>
    );
  }
  return (
    <section className="rw-g-caso rw-g-caso--reclamo">
      <h3>
        <Icono nombre="alerta" tamano={24} />
        {g.alias} dice que no le ha llegado
      </h3>
      <p>
        {subida ? `Subiste la prueba ${cuando(subida, ahora).startsWith('hoy') ? cuando(subida, ahora) : `el ${cuando(subida, ahora)}`}. ` : ''}
        Escríbele y revisen juntos los datos.
        {g.arreglarHasta ? ` Si no se ponen de acuerdo antes del ${soloDia(g.arreglarHasta)}, entra una persona de Clover.` : ' Si no se ponen de acuerdo, entra una persona de Clover.'}
      </p>
      <blockquote>
        <b>{g.reclamo.motivo}</b>
        {g.reclamo.detalle ? <span>{g.reclamo.detalle}</span> : null}
      </blockquote>
      {g.reclamo.respuesta ? (
        <p>
          <b>Lo que respondiste:</b> {g.reclamo.respuesta}
        </p>
      ) : null}
      {abierto ? (
        <form
          noValidate
          onSubmit={async (e) => {
            e.preventDefault();
            if (texto.trim().length < 10) return setFallo('Cuenta qué pasó con al menos 10 caracteres.');
            setEnviando(true);
            setFallo('');
            try {
              alCambiar(await repo.responderReclamoRegalo(r.codigo, g.id, texto.trim()));
              setAbierto(false);
            } catch (err) {
              setFallo(mensajeDe(err, 'No pudimos enviarlo. Intenta de nuevo.'));
            } finally {
              setEnviando(false);
            }
          }}
        >
          <label className="rw-g-etiqueta" htmlFor="rg-respuesta">
            Cuéntale a Clover qué pasó
          </label>
          <textarea id="rg-respuesta" className="cl-area" rows={3} maxLength={500} value={texto} onChange={(e) => setTexto(e.target.value)} autoFocus />
          {fallo ? <Fallo>{fallo}</Fallo> : null}
          <div className="rw-g-acciones">
            <Boton type="submit" cargando={enviando}>
              Enviar
            </Boton>
            <Boton variante="secundario" onClick={() => setAbierto(false)}>
              Cancelar
            </Boton>
          </div>
        </form>
      ) : (
        <div className="rw-g-acciones">
          <Boton onClick={() => alEscribir(g)}>Escribirle a {g.alias}</Boton>
          <Boton variante="secundario" onClick={() => alSubir(g)}>
            Subir otra prueba
          </Boton>
          {g.puede.responder && !g.reclamo.respuesta ? (
            <Boton variante="texto" onClick={() => setAbierto(true)}>
              Contarle a Clover
            </Boton>
          ) : null}
        </div>
      )}
    </section>
  );
}

function CasoSinDatos({ r }: { r: DetalleRegalo }) {
  const g = r.ganadores.find((x) => x.estado === 'por_datos' && x.avisos >= 3);
  if (!g) return null;
  return (
    <section className="rw-g-caso">
      <h3>{g.alias} no ha dejado sus datos</h3>
      <p>
        Le avisamos {g.avisos} veces. {g.datosHasta ? `Si no responde antes del ${soloDia(g.datosHasta)}, el sistema elige a otra persona de la misma lista.` : 'Si no responde, el sistema elige a otra persona de la misma lista.'}
      </p>
    </section>
  );
}

function Adelantar({ r, alCerrar, alElegir }: { r: DetalleRegalo; alCerrar: () => void; alElegir: () => Promise<void> }) {
  return (
    <Confirmar titulo="¿Elegir ahora?" no="Esperar" si="Elegir ahora" variante="compra" alCerrar={alCerrar} alHacer={alElegir} fallo="No pudimos elegir. Intenta de nuevo.">
      El sistema elige {personas(r.cantidad)} entre las {formatearCantidad(r.participan ?? 0)} que compraron hasta este momento. No se puede repetir ni cambiar.
    </Confirmar>
  );
}

function Cancelar({ r, alCerrar, alCancelar }: { r: DetalleRegalo; alCerrar: () => void; alCancelar: () => Promise<void> }) {
  return (
    <Confirmar titulo="¿Cancelar el regalo?" no="Mantenerlo" si="Cancelar el regalo" variante="destructivo" alCerrar={alCerrar} alHacer={alCancelar} fallo="No pudimos cancelarlo. Intenta de nuevo.">
      Les avisamos a las {personas(r.participan ?? 0)} que ya no se hará. Solo puedes cancelar antes de que se elija.
    </Confirmar>
  );
}

function Confirmar({ titulo, children, no, si, variante, alCerrar, alHacer, fallo }: { titulo: string; children: React.ReactNode; no: string; si: string; variante: 'compra' | 'destructivo'; alCerrar: () => void; alHacer: () => Promise<void>; fallo: string }) {
  const [haciendo, setHaciendo] = useState(false);
  const [error, setError] = useState('');
  return (
    <Dialogo
      abierto
      alCerrar={alCerrar}
      titulo={titulo}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar} deshabilitado={haciendo}>
            {no}
          </Boton>
          <Boton
            variante={variante}
            cargando={haciendo}
            onClick={async () => {
              setHaciendo(true);
              setError('');
              try {
                await alHacer();
              } catch (e) {
                setHaciendo(false);
                setError(mensajeDe(e, fallo));
              }
            }}
          >
            {si}
          </Boton>
        </>
      }
    >
      <p>{children}</p>
      {error ? <Fallo>{error}</Fallo> : null}
    </Dialogo>
  );
}
