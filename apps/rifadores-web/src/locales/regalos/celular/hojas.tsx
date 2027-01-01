'use client';

/** Regalos en celular · las hojas del detalle, igual que `src/pantallas/regalos/hojas.tsx` y `prueba.tsx` de la app. */
import { useEffect, useRef, useState } from 'react';
import { formatearPesos, validarArchivo, type DatosEntregaRegalo, type DetalleRegalo, type GanadorRegalo, type InstanteISO, type LecturaPrueba, type PruebaEleccion, type PruebaRegalo } from '@clover/datos-rifadores';
import { AreaTexto, Aviso, Bloque, Boton, Campo, Icono, useIdioma } from '@clover/ui-web';
import { useRepositorio } from '@/datos/proveedor';
import { TituloApp } from '@/locales/f6/celular/entrega';
import { DockApp, FilaApp, FilasDatoApp, GrupoApp, HojaApp, InterruptorApp, ProgresoApp, SiluetaApp, TarjetaApp, ErrorApp } from '@/locales/f6/celular/piezas';
import { copiarTexto } from '@/locales/f6/comunes';
import { horaDeTexto } from '@/locales/f6/proponer-fecha';
import { mensajeDe } from '../comun';
import { enLista, fechaYHora, personas, soloDia, textoCanal, vigentes } from '../logica';
import { AvisoApp, CampoFechaApp, CampoHoraApp, FalloApp, NotaRegaloApp } from './comun';

/** Lo que hay que saber para entregarle. */
export function HojaDatos({ r, g, alCerrar, alSeguir }: { r: DetalleRegalo; g: GanadorRegalo; alCerrar: () => void; alSeguir: () => void }) {
  const { t } = useIdioma();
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
    <HojaApp
      titulo={t(`Entrégale a ${g.alias}`)}
      alCerrar={alCerrar}
      {...(datos
        ? {
            acciones: (
              <>
                <Boton variante="compra" onClick={alSeguir}>{t('Ya le envié, subir la prueba')}</Boton>
                {datos.copiar ? (
                  <Boton variante="secundario" icono={copiado ? 'check' : 'copiar'} onClick={async () => setCopiado(await copiarTexto(datos.copiar ?? ''))}>
                    {t(copiado ? 'Copiado' : producto ? 'Copiar la dirección' : r.tipo === 'bono' ? 'Copiar el correo' : datos.filas.some((f) => f.etiqueta === 'Llave') ? 'Copiar la llave' : 'Copiar el número')}
                  </Boton>
                ) : null}
              </>
            ),
          }
        : fallo
          ? { acciones: <Boton onClick={() => { setFallo(''); setVuelta((v) => v + 1); }}>{t('Reintentar')}</Boton> }
          : {})}
    >
      {fallo ? <FalloApp>{fallo}</FalloApp> : null}
      {datos ? (
        <>
          <div className={producto ? 'rwa-h2' : 'rwa-display'}>{producto ? datos.que : formatearPesos(r.valor)}</div>
          <FilasDatoApp filas={[...(r.tipo === 'bono' && r.descripcion ? [{ concepto: 'Bono', valor: r.descripcion }] : []), ...datos.filas.map((f) => ({ concepto: f.etiqueta, valor: f.valor }))]} />
          <p className="rwa-candado rwa-pie is-2"><Icono nombre="candado" tamano={20} /><span>{t(datos.nota)}</span></p>
        </>
      ) : fallo ? null : (
        <div className="rwa-silueta" role="status" aria-label={t('Abriendo los datos')}>
          <span className="cl-esqueleto" style={{ width: '60%', height: 44 }} />
          <span className="cl-esqueleto" style={{ width: '100%', height: 24 }} />
          <span className="cl-esqueleto" style={{ width: '80%', height: 24 }} />
        </div>
      )}
    </HojaApp>
  );
}

export function HojaFecha({ r, ahora, antesDe, alCerrar, alGuardar }: { r: DetalleRegalo; ahora: InstanteISO; antesDe?: InstanteISO | undefined; alCerrar: () => void; alGuardar: (elegirEn: InstanteISO) => Promise<void> }) {
  const { t } = useIdioma();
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
    <HojaApp titulo={t('Cambiar la fecha')} alCerrar={alCerrar} acciones={<Boton cargando={guardando} onClick={() => void guardar()}>{t('Guardar la fecha')}</Boton>}>
      <div className="rwa-form rwa-form--16">
        <CampoFechaApp valor={fecha} alCambiar={(f) => { setFecha(f); setFallo(''); }} minimo={ahora.slice(0, 10)} {...(antesDe ? { maximo: antesDe.slice(0, 10), ayuda: `Antes del ${soloDia(antesDe)}, cuando cierran las ventas` } : {})} />
        <CampoHoraApp valor={hora} alCambiar={(h) => { setHora(h); setFallo(''); }} />
      </div>
      {fallo ? <FalloApp>{fallo}</FalloApp> : <NotaRegaloApp>{`Les avisamos a las ${personas(r.participan ?? 0)} que participan.`}</NotaRegaloApp>}
    </HojaApp>
  );
}

/** Contarlo en el canal: el texto se puede cambiar antes de publicar. */
export function HojaCanal({ r, alCerrar, alPublicar }: { r: DetalleRegalo; alCerrar: () => void; alPublicar: (texto: string) => Promise<void> }) {
  const { t } = useIdioma();
  const [texto, setTexto] = useState(() => textoCanal(r));
  const [editando, setEditando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState('');
  const publicar = async () => {
    setEnviando(true);
    setFallo('');
    try {
      await alPublicar(texto.trim());
    } catch (e) {
      setEnviando(false);
      setFallo(mensajeDe(e, 'No pudimos publicarlo. Intenta de nuevo.'));
    }
  };
  return (
    <HojaApp
      titulo={t('Cuéntales a todos')}
      alCerrar={alCerrar}
      acciones={
        <>
          <Boton variante="compra" cargando={enviando} deshabilitado={!texto.trim()} onClick={() => void publicar()}>{t('Publicar en el canal')}</Boton>
          {editando ? null : <Boton variante="secundario" onClick={() => setEditando(true)}>{t('Editar')}</Boton>}
        </>
      }
    >
      {editando ? (
        <div className="rwa-form">
          <Campo etiqueta={t('Lo que verán')}>
            <AreaTexto valor={texto} alCambiar={setTexto} filas={4} maxLength={600} autoFocus />
          </Campo>
        </div>
      ) : (
        <p className="rwa-mensaje rwa-cuerpo">{texto}</p>
      )}
      <NotaRegaloApp>{`${r.participan ? `Les llega a ${personas(r.participan)}` : 'Les llega a quienes compraron'}, sin comprobantes ni nombres completos.`}</NotaRegaloApp>
      {fallo ? <FalloApp>{fallo}</FalloApp> : null}
    </HojaApp>
  );
}

export function HojaResponder({ g, alCerrar, alEnviar }: { g: GanadorRegalo; alCerrar: () => void; alEnviar: (texto: string) => Promise<void> }) {
  const { t } = useIdioma();
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState('');
  const enviar = async () => {
    if (texto.trim().length < 10) return setFallo('Cuenta qué pasó con al menos 10 letras.');
    setEnviando(true);
    setFallo('');
    try {
      await alEnviar(texto.trim());
    } catch (e) {
      setEnviando(false);
      setFallo(mensajeDe(e, 'No pudimos enviarlo. Intenta de nuevo.'));
    }
  };
  return (
    <HojaApp titulo={t('Cuéntale a Clover qué pasó')} alCerrar={alCerrar} acciones={<Boton cargando={enviando} onClick={() => void enviar()}>{t('Enviar')}</Boton>}>
      {g.reclamo ? <NotaRegaloApp>{`${g.alias} dijo: ${g.reclamo.motivo}${g.reclamo.detalle ? `. ${g.reclamo.detalle}` : ''}`}</NotaRegaloApp> : null}
      <div className="rwa-form">
        <Campo etiqueta={t('Tu respuesta')} {...(fallo ? { error: t(fallo) } : { ayuda: t(`${texto.length} de 500`) })}>
          <AreaTexto valor={texto} alCambiar={(x) => { setTexto(x); setFallo(''); }} filas={4} maxLength={500} />
        </Campo>
      </div>
    </HojaApp>
  );
}

// ---------------------------------------------------------------- La prueba de entrega

const FUENTES = [
  { icono: 'imagen', titulo: 'Elegir una captura', detalle: 'Lo más fácil si pagaste desde el celular', accept: 'image/jpeg,image/png' },
  { icono: 'camara', titulo: 'Tomar una foto', accept: 'image/*', camara: true },
  { icono: 'video', titulo: 'Grabar un video', detalle: 'Entregándolo en persona', accept: 'video/*', camara: true },
  { icono: 'documento', titulo: 'Buscar un archivo', detalle: 'PDF o imagen', accept: 'image/jpeg,image/png,application/pdf,video/mp4,video/quicktime' },
] as const;

/** De dónde sale la prueba. */
export function HojaSubir({ alCerrar, alElegir }: { alCerrar: () => void; alElegir: (f: File) => void }) {
  const { t } = useIdioma();
  const entradas = useRef<(HTMLInputElement | null)[]>([]);
  const [fallo, setFallo] = useState('');
  const recibir = (f: File | undefined) => {
    if (!f) return;
    const mal = validarArchivo('prueba_regalo', { nombre: f.name, tipo: f.type, tamano: f.size });
    setFallo(mal?.mensaje ?? '');
    if (!mal) alElegir(f);
  };
  return (
    <HojaApp titulo={t('Sube la prueba')} alCerrar={alCerrar}>
      <GrupoApp suelta>
        {FUENTES.map((f, i) => (
          <FilaApp key={f.titulo} icono={f.icono} titulo={f.titulo} {...('detalle' in f ? { detalle: f.detalle } : {})} alTocar={() => entradas.current[i]?.click()} />
        ))}
      </GrupoApp>
      {FUENTES.map((f, i) => (
        <input key={f.titulo} ref={(n) => { entradas.current[i] = n; }} type="file" hidden accept={f.accept} {...('camara' in f ? { capture: 'environment' as const } : {})} aria-label={t(f.titulo)} onChange={(e) => { const a = e.target.files?.[0]; e.target.value = ''; recibir(a); }} />
      ))}
      {fallo ? <FalloApp>{fallo}</FalloApp> : null}
      <NotaRegaloApp>La ven completa quien ganó y el equipo de Clover.</NotaRegaloApp>
    </HojaApp>
  );
}

function Vista({ nombre, tipo = '', uri }: { nombre: string; tipo?: string | undefined; uri?: string | undefined }) {
  const { t } = useIdioma();
  return (
    <div className="rwa-vista">
      {uri && tipo.startsWith('image/') ? (
        // eslint-disable-next-line @next/next/no-img-element -- vista local o del servidor, sin optimizar
        <img src={uri} alt={t(`Prueba: ${nombre}`)} />
      ) : (
        <>
          <Icono nombre={tipo.startsWith('video/') ? 'video' : 'documento'} tamano={32} />
          <p className="rwa-pief">{t(nombre)}</p>
        </>
      )}
    </div>
  );
}

function Chequeos({ de }: { de: PruebaRegalo['chequeos'] }) {
  const { t } = useIdioma();
  return (
    <ul className="rwa-tarjeta rwa-chequeos">
      {de.map((c) => (
        <li key={c.codigo} className={`rwa-pie${c.cumplido ? '' : ' is-mal'}`}>
          <Icono nombre={c.cumplido ? 'check' : 'alerta'} tamano={20} />
          <span>{t(c.texto)}<span className="cl-solo-lector">, {t(c.cumplido ? 'bien' : 'no coincide')}</span></span>
        </li>
      ))}
    </ul>
  );
}

/** «Tu prueba»: sube y lee el archivo, y según lo leído ofrece guardarla o cambiarla. */
export function TuPrueba({ r, g, archivo, previa, alSubirOtra, alGuardada }: { r: DetalleRegalo; g: GanadorRegalo; archivo: { nombre: string; file?: File }; previa?: LecturaPrueba | undefined; alSubirOtra: () => void; alGuardada: (d: DetalleRegalo, coincide: boolean) => void }) {
  const { t } = useIdioma();
  const repo = useRepositorio();
  const [prueba, setPrueba] = useState<{ archivoRef: string; lectura: LecturaPrueba } | null>(previa ? { archivoRef: previa.coincide ? 'ARC-EJEMPLO' : 'ARC-NO-COINCIDE', lectura: previa } : null);
  const [fallo, setFallo] = useState('');
  const [vuelta, setVuelta] = useState(0);
  const [enCanal, setEnCanal] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [uri, setUri] = useState<string>();
  const { file } = archivo;

  useEffect(() => {
    if (!file?.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- la dirección local nace con el archivo y se suelta al salir
    setUri(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    if (!file) return;
    let vivo = true;
    void (async () => {
      try {
        const s = await repo.subirArchivo('prueba_regalo', file, file.name);
        const lectura = await repo.leerPruebaRegalo(r.codigo, g.id, s.referencia);
        if (vivo) setPrueba({ archivoRef: s.referencia, lectura });
      } catch (e) {
        if (vivo) setFallo(mensajeDe(e, 'No pudimos subir la prueba. Revisa tu conexión e intenta de nuevo.'));
      }
    })();
    return () => {
      vivo = false;
    };
  }, [repo, r.codigo, g.id, file, vuelta]);

  const guardar = async (mostrarEnCanal: boolean) => {
    if (!prueba) return;
    setGuardando(true);
    setFallo('');
    try {
      alGuardada(await repo.guardarPruebaRegalo(r.codigo, g.id, { archivoRef: prueba.archivoRef, mostrarEnCanal }), prueba.lectura.coincide);
    } catch (e) {
      setGuardando(false);
      setFallo(mensajeDe(e, 'No pudimos guardar la prueba. Intenta de nuevo.'));
    }
  };
  const l = prueba?.lectura;
  const otroValor = l && l.valor !== undefined && l.valor !== r.valor;
  const filas = l ? [...(l.valor !== undefined ? [{ concepto: 'Valor', valor: formatearPesos(l.valor) }] : []), ...(l.fecha ? [{ concepto: 'Fecha', valor: fechaYHora(l.fecha) }] : []), ...(l.destino ? [{ concepto: 'Llegó a', valor: l.destino }] : [])] : [];
  return (
    <>
      <Vista nombre={archivo.nombre} tipo={file?.type} uri={uri} />
      {!l && !fallo ? (
        <TarjetaApp className="rwa-tarjeta--8">
          <p className="rwa-h3" role="status">{t('Leyendo el comprobante…')}</p>
          <ProgresoApp valor={60} etiqueta="Leyendo el comprobante" />
          <p className="rwa-pie is-2">{t('Tarda unos segundos.')}</p>
        </TarjetaApp>
      ) : null}
      {l?.coincide ? (
        <div className="rwa-junto">
          <p className="rwa-listo rwa-fuerte" role="status"><Icono nombre="check" tamano={20} />{t(`Coincide con el regalo de ${g.alias}`)}</p>
          {filas.length ? <TarjetaApp className="rwa-tarjeta--datos"><FilasDatoApp filas={filas} /></TarjetaApp> : <Chequeos de={l.chequeos} />}
          <TarjetaApp className="rwa-perfil">
            <InterruptorApp titulo="Mostrarla en el canal" detalle="Clover lo cuenta cuando lo reciba, sin cuentas ni nombres completos" activo={enCanal} alCambiar={setEnCanal} />
          </TarjetaApp>
        </div>
      ) : null}
      {l && !l.coincide ? (
        <div className="rwa-junto rwa-junto--12">
          <AvisoApp rol="status">
            <p className="rwa-h3">{t(otroValor ? 'El valor no coincide' : 'Esta prueba no coincide')}</p>
            {otroValor ? <p className="rwa-pie">{t(`Leímos ${formatearPesos(l.valor ?? 0)} y el regalo es de ${formatearPesos(r.valor)}.`)}</p> : null}
          </AvisoApp>
          {otroValor ? null : <Chequeos de={l.chequeos} />}
          <NotaRegaloApp>{`Si lo leímos mal, guárdala igual: ${g.alias} confirma si le llegó completo.`}</NotaRegaloApp>
        </div>
      ) : null}
      {fallo ? <FalloApp>{fallo}</FalloApp> : null}
      {l ? (
        <DockApp>
          {l.coincide ? (
            <>
              <Boton variante="compra" cargando={guardando} onClick={() => void guardar(enCanal)}>{t('Guardar la prueba')}</Boton>
              <Boton variante="secundario" deshabilitado={guardando} onClick={alSubirOtra}>{t('Cambiar el archivo')}</Boton>
            </>
          ) : (
            <>
              <Boton deshabilitado={guardando} onClick={alSubirOtra}>{t('Subir otra')}</Boton>
              <Boton variante="secundario" cargando={guardando} onClick={() => void guardar(false)}>{t('Guardarla igual')}</Boton>
            </>
          )}
        </DockApp>
      ) : fallo ? (
        <DockApp>
          <Boton onClick={() => { setFallo(''); setVuelta((v) => v + 1); }}>{t('Intentar de nuevo')}</Boton>
          <Boton variante="secundario" onClick={alSubirOtra}>{t('Elegir otro archivo')}</Boton>
        </DockApp>
      ) : null}
    </>
  );
}

/** La prueba que ya se guardó y lo que leyó el sistema. */
export function HojaVerPrueba({ r, g, alCerrar, alSubir }: { r: DetalleRegalo; g: GanadorRegalo; alCerrar: () => void; alSubir: () => void }) {
  const { t } = useIdioma();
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
  const ext = !listo ? '' : /pdf/.test(listo.tipo) ? 'pdf' : /mp4|quicktime/.test(listo.tipo) ? 'mp4' : /png/.test(listo.tipo) ? 'png' : 'jpg';
  return (
    <HojaApp
      titulo={t(`Prueba de ${g.alias}`)}
      alCerrar={alCerrar}
      acciones={
        <>
          {listo ? <a className="cl-btn" href={listo.url} download={`prueba-${r.codigo}.${ext}`}><Icono nombre="descargar" tamano={20} />{t('Guardar el archivo')}</a> : <Boton onClick={alCerrar}>{t('Entendido')}</Boton>}
          {g.puede.subirPrueba ? <Boton variante="secundario" onClick={alSubir}>{t('Subir otra')}</Boton> : null}
        </>
      }
    >
      {archivo === 'cargando' ? <span className="cl-esqueleto" style={{ height: 200, borderRadius: 'var(--cl-esquina-tarjeta)' }} /> : <Vista nombre={archivo === 'error' ? 'No se pudo abrir' : listo ? 'Archivo guardado' : 'Archivo de ejemplo'} tipo={listo?.tipo} uri={listo?.url} />}
      <FilasDatoApp filas={[{ concepto: 'La subiste', valor: fechaYHora(p.subida) }, ...(g.cerrado ? [{ concepto: 'Confirmó', valor: fechaYHora(g.cerrado) }] : [])]} />
      <Chequeos de={p.chequeos} />
      {g.decision ? <NotaRegaloApp>{g.decision}</NotaRegaloApp> : null}
    </HojaApp>
  );
}

const conSegundos = (i: InstanteISO) => `${soloDia(i)} · ${i.slice(11, 19)}`;

/** Cómo se eligió, en su propia página. */
export function Eleccion({ r, alAvisar }: { r: DetalleRegalo; alAvisar: (texto: string) => void }) {
  const { t } = useIdioma();
  const repo = useRepositorio();
  const [p, setP] = useState<PruebaEleccion | null>(null);
  const [error, setError] = useState(false);
  const [fallo, setFallo] = useState('');
  const [bajando, setBajando] = useState(false);
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    let vivo = true;
    repo.pruebaEleccionRegalo(r.codigo).then(
      (x) => vivo && setP(x),
      () => vivo && setError(true),
    );
    return () => {
      vivo = false;
    };
  }, [repo, r.codigo, vuelta]);
  if (!p) return error ? <ErrorApp nivel={1} titulo="No pudimos abrir la prueba" alReintentar={() => { setError(false); setVuelta((v) => v + 1); }} /> : <SiluetaApp etiqueta="Abriendo la prueba" bloque={110} />;
  const puestos = p.puestos.length === 1 ? `Salió el puesto ${p.puestos[0]}` : `Salieron los puestos ${enLista(p.puestos.map(String))}`;
  const compartir = async () => {
    const texto = [`Regalo ${p.codigo}`, `Participaron ${personas(p.participaron)}`, ...(p.puestos.length ? [puestos] : []), ...(p.huella ? [`Huella de la lista: ${p.huella}`] : [])].join('\n');
    if (typeof navigator !== 'undefined' && 'share' in navigator && window.matchMedia('(pointer: coarse)').matches) {
      await navigator.share({ title: 'Cómo se eligió', text: texto }).catch(() => undefined);
      return;
    }
    if (await copiarTexto(texto)) alAvisar('Copiamos la prueba. Pégala donde quieras.');
    else setFallo('No pudimos copiarla. Intenta de nuevo.');
  };
  const bajar = async () => {
    setBajando(true);
    setFallo('');
    try {
      const url = URL.createObjectURL(await repo.listaSelladaRegalo(r.codigo));
      const a = document.createElement('a');
      a.href = url;
      a.download = `lista-sellada-${r.codigo}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setFallo(mensajeDe(e, 'No pudimos descargar la lista. Intenta de nuevo.'));
    } finally {
      setBajando(false);
    }
  };
  const hecho = { derecha: <Icono nombre="check" tamano={20} /> };
  return (
    <>
      <TituloApp>Nadie pudo escoger</TituloApp>
      <Bloque tono="pino" className="rwa-bloque rwa-bloque--4">
        <p className="rwa-pief is-menta">{t('Código de la prueba')}</p>
        <p className="rwa-codigo">{p.codigo}</p>
      </Bloque>
      <GrupoApp>
        <FilaApp icono="candado" titulo="La lista se cerró" detalle={`${p.listaSellada ? `${conSegundos(p.listaSellada)} · ` : ''}${personas(p.participaron)}`} {...(p.listaSellada ? hecho : {})} />
        <FilaApp icono="azar" titulo="Llegó el número al azar" detalle={p.numeroAlAzar ? conSegundos(p.numeroAlAzar) : 'Está por salir'} {...(p.numeroAlAzar ? hecho : {})} />
        {p.puestos.length ? <FilaApp icono="check" titulo={puestos} detalle={enLista(vigentes(r).map((g) => g.alias))} {...hecho} /> : null}
      </GrupoApp>
      {p.daLoMismo === false ? <Aviso tono="alerta">{t('Al repetir la cuenta no dio lo mismo. Una persona de Clover lo está revisando.')}</Aviso> : null}
      <NotaRegaloApp>La lista se guarda antes de pedir el número y después ya no cambia. Con los dos datos, cualquiera repite la cuenta y le da lo mismo.</NotaRegaloApp>
      {fallo ? <FalloApp>{fallo}</FalloApp> : null}
      <DockApp>
        <Boton icono="compartir" onClick={() => void compartir()}>{t('Compartir la prueba')}</Boton>
        <Boton variante="secundario" icono="descargar" cargando={bajando} onClick={() => void bajar()}>{t('Descargar la lista sellada')}</Boton>
      </DockApp>
    </>
  );
}
