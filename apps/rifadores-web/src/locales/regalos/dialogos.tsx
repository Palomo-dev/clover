'use client';

/** Regalos · los diálogos del detalle: fecha, datos para entregar, prueba (subir, revisar, no coincide), cómo se eligió y canal. */
import { useEffect, useRef, useState } from 'react';
import { formatearPesos, validarArchivo, type DatosEntregaRegalo, type DetalleRegalo, type GanadorRegalo, type InstanteISO, type LecturaPrueba, type PruebaEleccion } from '@clover/datos-rifadores';
import { AreaTexto, Boton, Campo, Entrada, Icono, Interruptor } from '@clover/ui-web';
import { useRepositorio } from '@/datos/proveedor';
import { CampoFecha } from '@/locales/campo-fecha';
import { copiarTexto } from '@/locales/f6/comunes';
import { horaDeTexto, normalizarHora } from '@/locales/f6/proponer-fecha';
import { Cargando, Dialogo, Esqueleto } from '@/locales/kit';
import { Caja, Fallo, mensajeDe, Renglones } from './comun';
import { fechaYHora, personas, soloDia, textoCanal } from './logica';

export function DialogoFecha({ r, ahora, antesDe, alCerrar, alGuardar }: { r: DetalleRegalo; ahora: InstanteISO; antesDe?: InstanteISO | undefined; alCerrar: () => void; alGuardar: (elegirEn: InstanteISO) => Promise<void> }) {
  const [fecha, setFecha] = useState(r.elegirEn.slice(0, 10));
  const [hora, setHora] = useState(r.elegirEn.slice(11, 16));
  const [fallo, setFallo] = useState('');
  const [guardando, setGuardando] = useState(false);
  const guardar = async () => {
    const h = horaDeTexto(hora);
    if (!fecha || !h) return setFallo('Escribe la fecha y la hora.');
    const elegirEn = `${fecha}T${h}:00-05:00`;
    if (antesDe && Date.parse(elegirEn) > Date.parse(antesDe)) return setFallo(`Elige una fecha antes del ${soloDia(antesDe)}.`);
    if (Date.parse(elegirEn) < Date.parse(ahora) + 5 * 60_000) return setFallo('Elige una hora por lo menos 5 minutos después de ahora.');
    setGuardando(true);
    try {
      await alGuardar(elegirEn);
    } catch (e) {
      setGuardando(false);
      setFallo(mensajeDe(e, 'No pudimos cambiar la fecha. Intenta de nuevo.'));
    }
  };
  return (
    <Dialogo
      abierto
      alCerrar={alCerrar}
      titulo="Cambiar la fecha"
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar}>
            Volver
          </Boton>
          <Boton cargando={guardando} onClick={() => void guardar()}>
            Guardar la fecha
          </Boton>
        </>
      }
    >
      <div className="rw-g-fecha">
        <CampoFecha etiqueta="Fecha" valor={fecha} alCambiar={setFecha} minimo={ahora.slice(0, 10)} {...(antesDe ? { maximo: antesDe.slice(0, 10), ayuda: `Antes del ${soloDia(antesDe)}, cuando cierran las ventas` } : {})} />
        <Campo etiqueta="Hora">
          <Entrada valor={hora} inputMode="numeric" placeholder="hh:mm" autoComplete="off" iconoFinal="reloj" alCambiar={(t) => setHora(normalizarHora(t))} />
        </Campo>
      </div>
      {fallo ? <Fallo>{fallo}</Fallo> : <p className="rw-g-nota">Les avisamos a las {personas(r.participan ?? 0)} que participan.</p>}
    </Dialogo>
  );
}

export function DialogoDatos({ r, g, alCerrar, alSeguir }: { r: DetalleRegalo; g: GanadorRegalo; alCerrar: () => void; alSeguir: () => void }) {
  const repo = useRepositorio();
  const [datos, setDatos] = useState<DatosEntregaRegalo | null>(null);
  const [fallo, setFallo] = useState('');
  const [copiado, setCopiado] = useState(false);
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    let vivo = true;
    repo.datosGanadorRegalo(r.codigo, g.id).then(
      (d) => vivo && setDatos(d),
      (e: unknown) => vivo && setFallo(mensajeDe(e, 'No pudimos abrir los datos. Intenta de nuevo.')),
    );
    return () => {
      vivo = false;
    };
  }, [repo, r.codigo, g.id, vuelta]);
  const producto = r.tipo === 'producto';
  return (
    <Dialogo
      abierto
      alCerrar={alCerrar}
      titulo={`Entrégale a ${g.alias}`}
      ancho={600}
      className="rw-c-apilado"
      pie={
        datos ? (
          <>
            {datos.copiar ? (
              <Boton
                variante="secundario"
                icono={copiado ? 'check' : 'copiar'}
                onClick={async () => setCopiado(await copiarTexto(datos.copiar ?? ''))}
              >
                {copiado ? 'Copiado' : producto ? 'Copiar la dirección' : r.tipo === 'bono' ? 'Copiar el correo' : datos.filas.some((f) => f.etiqueta === 'Llave') ? 'Copiar la llave' : 'Copiar el número'}
              </Boton>
            ) : null}
            <Boton variante="compra" onClick={alSeguir}>
              Ya le envié, subir la prueba
            </Boton>
          </>
        ) : fallo ? (
          <Boton
            onClick={() => {
              setFallo('');
              setVuelta((v) => v + 1);
            }}
          >
            Reintentar
          </Boton>
        ) : undefined
      }
    >
      {fallo ? <Fallo>{fallo}</Fallo> : null}
      {datos ? (
        <>
          <Renglones filas={[{ etiqueta: producto ? 'Regalo' : 'Valor', valor: producto ? datos.que : formatearPesos(r.valor), grande: !producto }, ...(r.tipo === 'bono' && r.descripcion ? [{ etiqueta: 'Bono', valor: r.descripcion }] : []), ...datos.filas]} />
          <p className="rw-g-candado">
            <Icono nombre="candado" tamano={20} />
            {datos.nota}
          </p>
        </>
      ) : fallo ? null : (
        <Cargando etiqueta="Abriendo los datos">
          <Esqueleto ancho="100%" alto={28} />
          <Esqueleto ancho="80%" alto={28} />
        </Cargando>
      )}
    </Dialogo>
  );
}

export interface PruebaElegida {
  archivoRef: string;
  nombre: string;
  /** Vista previa local de una imagen. */
  vista?: string;
  lectura: LecturaPrueba;
}

const ACEPTA = 'image/jpeg,image/png,application/pdf,video/mp4,video/quicktime';

export function DialogoSubir({ r, g, alCerrar, alLeer }: { r: DetalleRegalo; g: GanadorRegalo; alCerrar: () => void; alLeer: (p: PruebaElegida) => void }) {
  const repo = useRepositorio();
  const entrada = useRef<HTMLInputElement>(null);
  const [encima, setEncima] = useState(false);
  const [leyendo, setLeyendo] = useState('');
  const [fallo, setFallo] = useState('');
  const elegir = async (a: File | undefined) => {
    if (!a || leyendo) return;
    const mal = validarArchivo('prueba_regalo', { nombre: a.name, tipo: a.type, tamano: a.size });
    setFallo(mal?.mensaje ?? '');
    if (mal) return;
    setLeyendo(a.name);
    try {
      const s = await repo.subirArchivo('prueba_regalo', a, a.name);
      const lectura = await repo.leerPruebaRegalo(r.codigo, g.id, s.referencia);
      alLeer({ archivoRef: s.referencia, nombre: a.name, ...(a.type.startsWith('image/') ? { vista: URL.createObjectURL(a) } : {}), lectura });
    } catch (e) {
      setLeyendo('');
      setFallo(mensajeDe(e, 'No pudimos subir la prueba. Intenta de nuevo.'));
    } finally {
      if (entrada.current) entrada.current.value = '';
    }
  };
  return (
    <Dialogo abierto alCerrar={alCerrar} titulo="Sube la prueba" ancho={600}>
      <div
        className={`rw-g-zona${encima ? ' is-encima' : ''}`}
        aria-busy={leyendo ? true : undefined}
        onDragOver={(e) => {
          e.preventDefault();
          setEncima(true);
        }}
        onDragLeave={() => setEncima(false)}
        onDrop={(e) => {
          e.preventDefault();
          setEncima(false);
          void elegir(e.dataTransfer.files[0]);
        }}
      >
        <Caja nombre="subir" />
        <b>{leyendo ? 'Leyendo la prueba…' : <><span className="rw-desde-1024">Arrastra aquí la foto, el video o el PDF</span><span className="rw-hasta-1023">Elige la foto, el video o el PDF</span></>}</b>
        <p>{leyendo || 'Hasta 100 MB. La ven completa quien ganó y el equipo de Clover.'}</p>
        <input ref={entrada} type="file" hidden accept={ACEPTA} aria-label="Prueba de entrega" onChange={(e) => void elegir(e.target.files?.[0])} />
        <Boton cargando={Boolean(leyendo)} onClick={() => entrada.current?.click()}>
          <span className="rw-desde-1024">Buscar en este computador</span>
          <span className="rw-hasta-1023">Buscar el archivo</span>
        </Boton>
      </div>
      {fallo ? <Fallo>{fallo}</Fallo> : null}
      <p className="rw-g-nota rw-solo-escritorio">También puedes tomarla con el celular: abre este regalo en la app de Clover.</p>
    </Dialogo>
  );
}

function VistaArchivo({ nombre, vista }: { nombre: string; vista?: string | undefined }) {
  return (
    <span className="rw-g-archivo">
      {/* eslint-disable-next-line @next/next/no-img-element -- vista local o del servidor, sin optimizar */}
      {vista ? <img src={vista} alt={`Prueba: ${nombre}`} /> : <Icono nombre="documento" tamano={24} />}
      {vista ? null : <small>{nombre}</small>}
    </span>
  );
}

export function DialogoRevisar({ r, g, p, alCerrar, alCambiar, alGuardar }: { r: DetalleRegalo; g: GanadorRegalo; p: PruebaElegida; alCerrar: () => void; alCambiar: () => void; alGuardar: (mostrarEnCanal: boolean) => Promise<void> }) {
  const [enCanal, setEnCanal] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [fallo, setFallo] = useState('');
  const l = p.lectura;
  const guardar = async (mostrar: boolean) => {
    setGuardando(true);
    setFallo('');
    try {
      await alGuardar(mostrar);
    } catch (e) {
      setGuardando(false);
      setFallo(mensajeDe(e, 'No pudimos guardar la prueba. Intenta de nuevo.'));
    }
  };
  if (!l.coincide) {
    const otroValor = l.valor !== undefined && l.valor !== r.valor;
    return (
      <Dialogo
        abierto
        alCerrar={alCerrar}
        titulo="Esta prueba no coincide"
        ancho={600}
        pie={
          <>
            <Boton variante="secundario" cargando={guardando} onClick={() => void guardar(false)}>
              Guardarla igual
            </Boton>
            <Boton onClick={alCambiar}>Subir otra</Boton>
          </>
        }
      >
        <div className="rw-g-lectura">
          <VistaArchivo nombre={p.nombre} vista={p.vista} />
          <div>
            {otroValor ? (
              <Renglones filas={[{ etiqueta: 'Leímos', valor: formatearPesos(l.valor ?? 0) }, { etiqueta: 'El regalo es de', valor: formatearPesos(r.valor) }]} />
            ) : (
              <ListaChequeos chequeos={l.chequeos} />
            )}
            <p className="rw-g-nota">Si es un error de lectura, guárdala igual: {g.alias} confirma si le llegó completo.</p>
          </div>
        </div>
        {fallo ? <Fallo>{fallo}</Fallo> : null}
      </Dialogo>
    );
  }
  return (
    <Dialogo
      abierto
      alCerrar={alCerrar}
      titulo="Revisa la prueba"
      ancho={600}
      pie={
        <>
          <Boton variante="secundario" onClick={alCambiar} deshabilitado={guardando}>
            Cambiar archivo
          </Boton>
          <Boton variante="compra" cargando={guardando} onClick={() => void guardar(enCanal)}>
            Guardar la prueba
          </Boton>
        </>
      }
    >
      <div className="rw-g-lectura">
        <VistaArchivo nombre={p.nombre} vista={p.vista} />
        <div>
          <Renglones
            filas={[
              ...(l.valor !== undefined ? [{ etiqueta: 'Valor leído', valor: formatearPesos(l.valor) }] : []),
              ...(l.fecha ? [{ etiqueta: 'Fecha', valor: fechaYHora(l.fecha) }] : []),
              ...(l.destino ? [{ etiqueta: 'Llegó a', valor: l.destino }] : []),
            ]}
          />
          <p className="rw-g-coincide">
            <Icono nombre="check" tamano={20} />
            Coincide con el regalo de {g.alias}
          </p>
        </div>
      </div>
      <div className="rw-g-canal">
        <Caja nombre="ojo" />
        <Interruptor etiqueta="Mostrarla en el canal de la rifa" activo={enCanal} alCambiar={setEnCanal} />
      </div>
      <p className="rw-g-nota">Clover lo cuenta cuando lo reciba, sin números de cuenta ni nombres completos.</p>
      {fallo ? <Fallo>{fallo}</Fallo> : null}
    </Dialogo>
  );
}

function ListaChequeos({ chequeos }: { chequeos: readonly { codigo: string; texto: string; cumplido: boolean }[] }) {
  return (
    <ul className="rw-g-chequeos">
      {chequeos.map((c) => (
        <li key={c.codigo} className={c.cumplido ? undefined : 'is-mal'}>
          <Icono nombre={c.cumplido ? 'check' : 'alerta'} tamano={20} />
          {c.texto}
        </li>
      ))}
    </ul>
  );
}

/** La prueba que ya se guardó, y lo que leyó el sistema. */
export function DialogoVerPrueba({ r, g, ahora: _ahora, alCerrar, alSubir }: { r: DetalleRegalo; g: GanadorRegalo; ahora: InstanteISO; alCerrar: () => void; alSubir: () => void }) {
  const repo = useRepositorio();
  const p = g.pruebas[0];
  const [archivo, setArchivo] = useState<{ url: string; tipo: string } | null | 'cargando' | 'error'>('cargando');
  useEffect(() => {
    let vivo = true;
    let url = '';
    repo.archivoRegalo(r.codigo, g.id, 'prueba').then(
      (b) => {
        if (!vivo) return;
        if (b) url = URL.createObjectURL(b);
        setArchivo(b ? { url, tipo: b.type } : null);
      },
      () => vivo && setArchivo('error'),
    );
    return () => {
      vivo = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [repo, r.codigo, g.id]);
  if (!p) return null;
  const listo = archivo && typeof archivo === 'object' ? archivo : null;
  return (
    <Dialogo
      abierto
      alCerrar={alCerrar}
      titulo={`Prueba de ${g.alias}`}
      ancho={600}
      pie={
        <>
          {g.puede.subirPrueba ? (
            <Boton variante="secundario" onClick={alSubir}>
              Subir otra
            </Boton>
          ) : null}
          {listo ? (
            <a className="cl-btn" href={listo.url} target="_blank" rel="noreferrer">
              Abrir el archivo
            </a>
          ) : (
            <Boton onClick={alCerrar}>Entendido</Boton>
          )}
        </>
      }
    >
      <div className="rw-g-lectura">
        <VistaArchivo nombre={archivo === 'cargando' ? 'Abriendo…' : archivo === 'error' ? 'No se pudo abrir' : listo ? 'Archivo guardado' : 'Archivo de ejemplo'} vista={listo?.tipo.startsWith('image/') ? listo.url : undefined} />
        <div>
          <Renglones filas={[{ etiqueta: 'La subiste', valor: fechaYHora(p.subida) }, ...(g.cerrado ? [{ etiqueta: 'La confirmó', valor: fechaYHora(g.cerrado) }] : [])]} />
          <ListaChequeos chequeos={p.chequeos} />
        </div>
      </div>
      {g.decision ? <p className="rw-g-nota">{g.decision}</p> : null}
    </Dialogo>
  );
}

export function DialogoEleccion({ codigo, alCerrar, alAvisar }: { codigo: string; alCerrar: () => void; alAvisar: (t: string) => void }) {
  const repo = useRepositorio();
  const [p, setP] = useState<PruebaEleccion | null>(null);
  const [fallo, setFallo] = useState('');
  const [bajando, setBajando] = useState(false);
  useEffect(() => {
    let vivo = true;
    repo.pruebaEleccionRegalo(codigo).then(
      (x) => vivo && setP(x),
      (e: unknown) => vivo && setFallo(mensajeDe(e, 'No pudimos abrir la prueba.')),
    );
    return () => {
      vivo = false;
    };
  }, [repo, codigo]);
  const bajar = async () => {
    setBajando(true);
    setFallo('');
    try {
      const url = URL.createObjectURL(await repo.listaSelladaRegalo(codigo));
      const a = document.createElement('a');
      a.href = url;
      a.download = `lista-sellada-${codigo}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setFallo(mensajeDe(e, 'No pudimos descargar la lista. Intenta de nuevo.'));
    } finally {
      setBajando(false);
    }
  };
  const puestos = p ? (p.puestos.length === 1 ? `Puesto ${p.puestos[0]} de la lista` : `Puestos ${p.puestos.slice(0, -1).join(', ')} y ${p.puestos[p.puestos.length - 1]} de la lista`) : '';
  const compartir = async () => {
    if (!p) return;
    const texto = [`Regalo ${p.codigo}`, `Participaron ${personas(p.participaron)}`, ...(p.puestos.length ? [puestos] : []), ...(p.huella ? [`Huella de la lista: ${p.huella}`] : [])].join('\n');
    if (typeof navigator !== 'undefined' && 'share' in navigator && window.matchMedia('(pointer: coarse)').matches) {
      await navigator.share({ title: 'Cómo se eligió', text: texto }).catch(() => undefined);
      return;
    }
    if (await copiarTexto(texto)) alAvisar('Copiamos la prueba. Pégala donde quieras.');
    else setFallo('No pudimos copiarla. Intenta de nuevo.');
  };
  return (
    <Dialogo
      abierto
      alCerrar={alCerrar}
      titulo="Nadie pudo escoger"
      ancho={600}
      className="rw-c-apilado"
      pie={
        p ? (
          <>
            <Boton variante="secundario" cargando={bajando} onClick={() => void bajar()}>
              Descargar la lista sellada
            </Boton>
            <Boton onClick={() => void compartir()}>Compartir la prueba</Boton>
          </>
        ) : undefined
      }
    >
      {p ? (
        <>
          <Renglones
            filas={[
              { etiqueta: 'Participaron', valor: personas(p.participaron) },
              ...(p.listaSellada ? [{ etiqueta: 'Lista sellada', valor: conSegundos(p.listaSellada) }] : []),
              ...(p.numeroAlAzar ? [{ etiqueta: 'Número al azar', valor: conSegundos(p.numeroAlAzar) }] : []),
              ...(p.puestos.length ? [{ etiqueta: p.puestos.length === 1 ? 'Salió' : 'Salieron', valor: puestos }] : []),
              { etiqueta: 'Código', valor: p.codigo },
            ]}
          />
          {p.daLoMismo === false ? <Fallo>Al repetir la cuenta no dio lo mismo. Una persona de Clover lo está revisando.</Fallo> : null}
          <p className="rw-g-nota">La lista se guarda antes de pedir el número y después ya no cambia. Con los dos datos, cualquiera repite la cuenta y le da lo mismo.</p>
        </>
      ) : fallo ? null : (
        <Cargando etiqueta="Abriendo la prueba">
          <Esqueleto ancho="100%" alto={28} />
          <Esqueleto ancho="80%" alto={28} />
        </Cargando>
      )}
      {fallo ? <Fallo>{fallo}</Fallo> : null}
    </Dialogo>
  );
}

const conSegundos = (i: InstanteISO) => `${soloDia(i)} · ${i.slice(11, 19)}`;

/** Contarlo en el canal: el texto se puede cambiar antes de publicar. */
export function DialogoCanal({ r, alCerrar, alPublicar }: { r: DetalleRegalo; alCerrar: () => void; alPublicar: (texto: string) => Promise<void> }) {
  const [texto, setTexto] = useState(() => textoCanal(r));
  const [editando, setEditando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState('');
  return (
    <Dialogo
      abierto
      alCerrar={alCerrar}
      titulo="Cuéntales a tus compradores"
      pie={
        <>
          {editando ? null : (
            <Boton variante="secundario" onClick={() => setEditando(true)}>
              Editar
            </Boton>
          )}
          <Boton
            variante="compra"
            cargando={enviando}
            deshabilitado={!texto.trim()}
            onClick={async () => {
              setEnviando(true);
              setFallo('');
              try {
                await alPublicar(texto.trim());
              } catch (e) {
                setEnviando(false);
                setFallo(mensajeDe(e, 'No pudimos publicarlo. Intenta de nuevo.'));
              }
            }}
          >
            Publicar en el canal
          </Boton>
        </>
      }
    >
      {editando ? (
        <Campo etiqueta="Lo que verán">
          <AreaTexto valor={texto} alCambiar={setTexto} filas={4} maxLength={600} autoFocus />
        </Campo>
      ) : (
        <p className="rw-g-mensaje">{texto}</p>
      )}
      <p className="rw-g-nota">Les llega a {personas(r.participan ?? 0)}. Va sin comprobantes ni nombres completos.</p>
      {fallo ? <Fallo>{fallo}</Fallo> : null}
    </Dialogo>
  );
}
