'use client';

/** El acta de entrega en celular, igual que la app (`src/flujos/f6/ActaPasos.tsx`, `acta.tsx` y `firma.tsx`). El borrador y las reglas son los de `acta.tsx`. */
import { useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { Boton, BotonIcono, Campo, Casilla, Entrada, Icono, useIdioma } from '@clover/ui-web';
import type { NombreIcono } from '@clover/tokens/iconos';
import type { PropositoArchivo } from '@clover/datos-rifadores';
import { AvisoFlotante, horaAhora } from '@/locales/kit';
import { MarcoPasos } from '@/locales/marcos';
import { PASOS_ACTA, papelTexto, textoDeclaracion, type ActaServidor, type FaltaActa, type TextosActa } from '../acta';
import { aceptaDe, useSubir, type ArchivoActa, type Borrador, type ClaveFirma, type ClaveFoto, type FirmaActa } from '../acta-piezas';
import { TituloApp } from './entrega';
import { ajustarTrazos, firmaSirve, recuadro } from './firma';
import { DialogoApp, DockApp, EnlaceApp, FilaApp, FilasDatoApp, GrupoApp, HojaApp, SeccionApp, TarjetaApp, type FilaDato } from './piezas';

const esDocumento = (a: ArchivoActa) => /\.pdf$/i.test(a.nombre);

function Falta({ children }: { children: string }) {
  const { t } = useIdioma();
  return <p className="rwa-pief is-alerta" role="alert">{t(children)}</p>;
}

/** La miniatura de 72: la foto, el ícono del documento o la cámara. */
function Mini({ foto }: { foto?: ArchivoActa | undefined }) {
  return (
    <span className="rwa-mini72" aria-hidden="true">
      {foto?.mini ? (
        // eslint-disable-next-line @next/next/no-img-element -- miniatura local en data:
        <img src={foto.mini} alt="" />
      ) : (
        <Icono nombre={foto ? (esDocumento(foto) ? 'documento' : 'imagen') : 'camara'} />
      )}
    </span>
  );
}

export function TrazoApp({ trazos }: { trazos: readonly string[] }) {
  return (
    <svg className="rwa-trazo" viewBox={recuadro(trazos)} preserveAspectRatio="xMinYMid meet" aria-hidden="true">
      {trazos.map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
}

function FirmaApp({ nombre, papel, firma, fecha, error, alFirmar }: { nombre: string; papel: string; firma?: FirmaActa | undefined; fecha: string; error?: string | undefined; alFirmar?: () => void }) {
  const { t } = useIdioma();
  return (
    <section className="rwa-tarjeta" aria-label={t(`Firma de ${nombre}`)}>
      <div className="rwa-firma">
        <div>
          <p className="rwa-h3">{nombre}</p>
          <p className="rwa-pie is-2">{t(papel)}</p>
          {firma ? <p className="rwa-pie is-2">{t(`Firmado ${fecha} · ${firma.hora}`)}</p> : null}
          {error ? <Falta>{error}</Falta> : null}
        </div>
        {!alFirmar ? null : firma ? (
          <EnlaceApp etiqueta={`Repetir: Firma de ${nombre}`} alTocar={alFirmar}>Repetir</EnlaceApp>
        ) : (
          <Boton compacto aria-label={t(`Firmar: Firma de ${nombre}`)} onClick={alFirmar}>{t('Firmar')}</Boton>
        )}
      </div>
      {firma?.trazos.length ? <TrazoApp trazos={firma.trazos} /> : null}
    </section>
  );
}

/** Lo que entra por un selector de archivos: qué se está subiendo y qué falló. */
function useArchivo(alCambiar: (a: ArchivoActa) => void) {
  const subir = useSubir();
  const [subiendo, setSubiendo] = useState(false);
  const [error, setError] = useState('');
  const elegir = async (f: File | undefined, propositos: readonly PropositoArchivo[]) => {
    if (!f) return;
    setError('');
    setSubiendo(true);
    try {
      alCambiar(await subir(f, propositos));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No subió. Revisa tu conexión y repítela.');
    } finally {
      setSubiendo(false);
    }
  };
  return { subiendo, error, elegir };
}

/** Una foto del acta: tomarla, ver si ya subió, repetirla o quitarla. */
function FotoApp({ nombre, detalle, foto, falta, soloPdf, alCambiar, alQuitar }: { nombre: string; detalle: string; foto?: ArchivoActa | undefined; falta?: string | undefined; /** El servidor recibe el papel solo en PDF. */ soloPdf?: boolean; alCambiar: (a: ArchivoActa) => void; alQuitar?: () => void }) {
  const { t } = useIdioma();
  const entrada = useRef<HTMLInputElement>(null);
  const { subiendo, error, elegir } = useArchivo(alCambiar);
  const fallo = error || falta;
  const agregar = () => entrada.current?.click();
  return (
    <div className="rwa-foto">
      <div>
        <Mini foto={foto} />
        <div className="rwa-foto__texto">
          <p className="rwa-fuerte">{t(nombre)}</p>
          <p className="rwa-pie is-2" role="status">{subiendo ? t('Subiendo…') : foto ? (esDocumento(foto) ? foto.nombre : t(`Lista · ${foto.hora}`)) : t(detalle)}</p>
          {foto && alQuitar ? <EnlaceApp etiqueta={`Quitar: ${nombre}`} alTocar={alQuitar}>Quitar</EnlaceApp> : null}
          {fallo ? <Falta>{fallo}</Falta> : null}
        </div>
        {subiendo ? null : foto ? <EnlaceApp etiqueta={`Repetir: ${nombre}`} alTocar={agregar}>Repetir</EnlaceApp> : <BotonIcono icono="mas" etiqueta={t(`Agregar: ${nombre}`)} onClick={agregar} />}
      </div>
      <input
        ref={entrada}
        type="file"
        hidden
        {...(soloPdf ? { accept: aceptaDe(['acta_entrega']) } : { accept: 'image/*', capture: 'environment' as const })}
        aria-label={`${soloPdf ? 'PDF' : t('Cámara')}: ${t(nombre)}`}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          void elegir(f, [soloPdf ? 'acta_entrega' : 'foto_entrega']);
        }}
      />
    </div>
  );
}

/** «Elegir un PDF de la tarjeta de propiedad», en vez de tomarle la foto. */
function PdfApp({ nombre, texto, alCambiar }: { nombre: string; texto: string; alCambiar: (a: ArchivoActa) => void }) {
  const { t } = useIdioma();
  const entrada = useRef<HTMLInputElement>(null);
  const { subiendo, error, elegir } = useArchivo(alCambiar);
  return (
    <>
      <input ref={entrada} type="file" hidden accept={aceptaDe(['acta_entrega'])} aria-label={`PDF: ${t(nombre)}`} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void elegir(f, ['acta_entrega']); }} />
      <EnlaceApp alTocar={() => entrada.current?.click()}>{subiendo ? 'Subiendo…' : texto}</EnlaceApp>
      {error ? <Falta>{error}</Falta> : null}
    </>
  );
}

/** La declaración de quien ganó, en PDF: con el acta o después. */
export function DeclaracionApp({ corto, plazo, archivo, alCambiar }: { corto: string; plazo: string; archivo?: ArchivoActa | undefined; alCambiar: (a: ArchivoActa) => void }) {
  const { t } = useIdioma();
  const entrada = useRef<HTMLInputElement>(null);
  const { subiendo, error, elegir } = useArchivo(alCambiar);
  return (
    <SeccionApp titulo={`Declaración de ${corto}`} arriba={8}>
      <div className="rwa-declaracion">
        <p className="rwa-pie is-2">{t(`${corto} dice que recibió el premio.${plazo ? ` Puedes subirla después, ${plazo}.` : ' Puedes subirla después.'}`)}</p>
        {subiendo || archivo ? <p className="rwa-pief" role="status">{subiendo ? t('Subiendo…') : archivo?.nombre}</p> : null}
        <input ref={entrada} type="file" hidden accept={aceptaDe(['declaracion_jurada'])} aria-label={t(`Declaración de ${corto} en PDF`)} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void elegir(f, ['declaracion_jurada']); }} />
        <Boton variante="secundario" compacto icono="subir" deshabilitado={subiendo} aria-label={t(`${archivo ? 'Cambiar' : 'Subir'} la declaración de ${corto}, en PDF`)} onClick={() => entrada.current?.click()}>{t(archivo ? 'Cambiar el PDF' : 'Subir el PDF')}</Boton>
        <p className="rwa-pie is-2">{t('Solo PDF, hasta 10 MB.')}</p>
        {error ? <Falta>{error}</Falta> : null}
      </div>
    </SeccionApp>
  );
}

/** Pantalla completa para firmar con el dedo: el papel grande, la línea y «Usar esta firma». */
function PantallaFirma({ rifaId, nombre, papel, alCerrar, alGuardar }: { rifaId: string; nombre: string; papel: string; alCerrar: () => void; alGuardar: (f: FirmaActa) => void }) {
  const { t } = useIdioma();
  const [trazos, setTrazos] = useState<string[]>([]);
  const hoja = useRef<SVGSVGElement>(null);
  const dibujando = useRef(false);
  const punto = (e: PointerEvent) => {
    const r = hoja.current?.getBoundingClientRect();
    return `${(e.clientX - (r?.left ?? 0)).toFixed(1)} ${(e.clientY - (r?.top ?? 0)).toFixed(1)}`;
  };
  return (
    <MarcoPasos
      pasos={[{ nombre: 'Firma' }]}
      actual={1}
      inicio={{ href: `/rifas/${encodeURIComponent(rifaId)}`, etiqueta: 'Clover, ir a la rifa' }}
      atras={{ etiqueta: t('Cerrar'), alPresionar: alCerrar }}
      celular={{ titulo: t(`Firma de ${nombre}`), cerrar: true, ...(trazos.length ? { acciones: <EnlaceApp alTocar={() => setTrazos([])}>Borrar</EnlaceApp> } : {}) }}
      className="rw-acta"
      sinPie
    >
      <div className="rwa rwa-raiz">
        <h1 className="cl-solo-lector">{t(`Firma de ${nombre}`)}</h1>
        <div className="rwa-tarjeta rwa-papel">
          <svg
            ref={hoja}
            role="img"
            aria-label={t(trazos.length ? 'Área de firma. Hay una firma.' : 'Área de firma. Firma aquí con el dedo.')}
            onPointerDown={(e) => {
              dibujando.current = true;
              e.currentTarget.setPointerCapture?.(e.pointerId);
              const p = punto(e);
              setTrazos((x) => [...x, `M${p}`]);
            }}
            onPointerMove={(e) => {
              if (!dibujando.current) return;
              const p = punto(e);
              setTrazos((x) => [...x.slice(0, -1), `${x[x.length - 1] ?? `M${p}`} L${p}`]);
            }}
            onPointerUp={() => (dibujando.current = false)}
            onPointerCancel={() => (dibujando.current = false)}
          >
            {trazos.map((d, i) => (
              <path key={i} d={d} />
            ))}
          </svg>
          <div>
            <p className="rwa-pie is-2">{t('Firma con el dedo sobre la línea.')}</p>
            <p className="rwa-pief">{t(papel)}</p>
          </div>
        </div>
        <DockApp>
          <Boton variante="compra" deshabilitado={!firmaSirve(trazos)} onClick={() => alGuardar({ hora: horaAhora(), trazos: ajustarTrazos(trazos) })}>{t('Usar esta firma')}</Boton>
        </DockApp>
      </div>
    </MarcoPasos>
  );
}

export function ActaCelular({
  t: d,
  b,
  cambiar,
  servidor,
  paso,
  ir,
  faltan,
  lugar,
  nombreFalta,
  principal,
  atras,
  alSalir,
  firmando,
  setFirmando,
  confirmar,
  cerrarConfirmar,
  enviando,
  registrar,
  fallo,
  quitarFallo,
}: {
  t: TextosActa;
  b: Borrador;
  cambiar: (c: Partial<Borrador> | ((x: Borrador) => Partial<Borrador>)) => void;
  servidor?: ActaServidor | undefined;
  paso: number;
  ir: (n: number) => void;
  faltan: readonly FaltaActa[];
  lugar: Record<FaltaActa, { paso: number; icono: NombreIcono }>;
  nombreFalta: Record<FaltaActa, string>;
  /** El botón de este paso. */
  principal: ReactNode;
  atras: () => void;
  alSalir: () => void;
  firmando: ClaveFirma | null;
  setFirmando: (k: ClaveFirma | null) => void;
  confirmar: boolean;
  cerrarConfirmar: () => void;
  enviando: boolean;
  registrar: () => void;
  fallo: string;
  quitarFallo: () => void;
}) {
  const { t } = useIdioma();
  const papelEntrega = d.entrega === d.empresa ? 'Entrega el premio' : `En nombre de ${d.empresa}`;
  if (firmando) {
    const k = firmando;
    return (
      <PantallaFirma
        key={k}
        rifaId={d.rifaId}
        nombre={k === 'entrega' ? d.entrega : d.ganador}
        papel={k === 'entrega' ? papelEntrega : 'Recibe el premio'}
        alCerrar={() => setFirmando(null)}
        alGuardar={(f) => {
          cambiar((x) => ({ firmas: { ...x.firmas, [k]: f } }));
          setFirmando(null);
        }}
      />
    );
  }
  const poner = (k: ClaveFoto) => (a: ArchivoActa | undefined) => cambiar((x) => ({ fotos: { ...x.fotos, [k]: a } }));
  const claves: ClaveFoto[] = b.permisoFotos ? ['premio', 'ganador', 'tarjeta'] : ['premio', 'tarjeta'];
  const filas: FilaDato[] = [
    { concepto: 'Premio', valor: d.premio },
    ...(d.serial ? [{ concepto: d.vehiculo ? 'Chasis' : 'Serial', valor: d.serial }] : []),
    { concepto: 'Rifa', valor: d.rifaId, detalle: d.nivel },
    { concepto: 'Entrega', valor: [d.fecha, d.ciudad].filter(Boolean).join(' · ') },
  ];
  return (
    <MarcoPasos
      pasos={PASOS_ACTA.map((nombre) => ({ nombre, href: '#contenido' }))}
      actual={paso + 1}
      alIr={(n) => ir(n - 1)}
      inicio={{ href: `/rifas/${encodeURIComponent(d.rifaId)}`, etiqueta: 'Clover, ir a la rifa' }}
      atras={{ etiqueta: t('Atrás'), alPresionar: atras }}
      celular={{ titulo: t('Haz el acta'), paso: { actual: paso + 1, total: 4, nombre: t(PASOS_ACTA[paso] ?? '') }, acciones: <EnlaceApp etiqueta="Guardar y salir" alTocar={alSalir}>Guardar</EnlaceApp> }}
      nota={b.guardado ? t(`Guardado ${b.guardado}`) : null}
      className="rw-acta"
      sinPie
      capas={
        <>
          {confirmar ? (
            <DialogoApp
              titulo="¿Registrar la entrega?"
              texto="Después no podrás cambiar el acta. Clover la revisa."
              alCerrar={cerrarConfirmar}
              acciones={
                <>
                  <Boton cargando={enviando} onClick={registrar}>{t('Registrar la entrega')}</Boton>
                  <Boton variante="secundario" onClick={cerrarConfirmar}>{t('Revisar otra vez')}</Boton>
                </>
              }
            />
          ) : null}
          {fallo ? <AvisoFlotante icono="alerta" texto={t(fallo)} alCerrar={quitarFallo} /> : null}
        </>
      }
    >
      <div className="rwa rwa-raiz">
        {paso === 0 ? (
          <>
            <TituloApp detalle="Pídele permiso antes de tomar las fotos. Puede decir que no.">{`Permisos de ${d.corto}`}</TituloApp>
            <div className="rwa-casillas">
              <Casilla
                marcada={b.permisoFotos}
                // Sin permiso no queda ninguna foto de la persona, ni se publica nada.
                alCambiar={(v) => cambiar((x) => ({ permisoFotos: v, ...(v ? {} : { permisoPerfil: false, fotos: { ...x.fotos, ganador: undefined } }) }))}
              >
                {t(`${d.corto} dio permiso para tomar fotos de la entrega.`)}
              </Casilla>
              {b.permisoFotos ? (
                <Casilla marcada={b.permisoPerfil} alCambiar={(v) => cambiar({ permisoPerfil: v })}>
                  {t(`${d.corto} dio permiso para que salgan en mi perfil de Clover.`)}
                </Casilla>
              ) : null}
            </div>
            <TarjetaApp className="rwa-tarjeta--datos">
              <FilasDatoApp filas={filas} />
            </TarjetaApp>
          </>
        ) : null}

        {paso === 1 ? (
          <>
            <TituloApp>Fotos de la entrega</TituloApp>
            <div className="rwa-fotos">
              <TarjetaApp>
              {claves.map((k) => (
                <FotoApp
                  key={k}
                  nombre={k === 'premio' ? 'El premio' : k === 'ganador' ? `${d.corto} con el premio` : papelTexto(d)}
                  detalle={k === 'premio' ? (d.vehiculo ? 'Completo, con la placa visible' : 'Completo y con buena luz') : k === 'ganador' ? 'Dio permiso' : servidor ? (servidor.exigePapel ? 'En PDF' : 'En PDF, si lo tienes') : 'Foto o PDF'}
                  foto={b.fotos[k]}
                  falta={k === 'premio' && faltan.includes('premio') ? 'Agrega la foto del premio.' : k === 'tarjeta' && faltan.includes('tarjeta') ? (d.vehiculo ? 'Agrega la tarjeta de propiedad o el trámite de matrícula.' : 'Agrega el documento del premio.') : undefined}
                  soloPdf={k === 'tarjeta' && Boolean(servidor)}
                  alCambiar={poner(k)}
                  {...(k === 'ganador' ? { alQuitar: () => poner('ganador')(undefined) } : {})}
                />
              ))}
              </TarjetaApp>
              <p className="rwa-pie is-2" role="status">
                {t(`${claves.filter((k) => b.fotos[k]).length} de ${claves.length} fotos listas${b.permisoFotos ? '' : `. ${d.corto} no ha dado permiso para salir en las fotos`}`)}
              </p>
              {servidor || b.fotos.tarjeta ? null : <PdfApp nombre={papelTexto(d)} texto={`Elegir un PDF ${d.vehiculo ? 'de la tarjeta de propiedad' : 'del documento'}`} alCambiar={poner('tarjeta')} />}
            </div>
          </>
        ) : null}

        {paso === 2 ? (
          <>
            <TituloApp detalle="Cada quien firma en tu celular.">Firmas</TituloApp>
            <div className="rwa-firmas">
              <FirmaApp nombre={d.entrega} papel={papelEntrega} firma={b.firmas.entrega} fecha={d.fecha} error={faltan.includes('entrega') ? 'Falta esta firma.' : undefined} alFirmar={() => setFirmando('entrega')} />
              <FirmaApp nombre={d.ganador} papel="Recibe el premio" firma={b.firmas.recibe} fecha={d.fecha} error={faltan.includes('recibe') ? 'Falta esta firma.' : undefined} alFirmar={() => setFirmando('recibe')} />
            </div>
          </>
        ) : null}

        {paso === 3 ? (
          <>
            {faltan.length ? (
              <section className="rwa-tarjeta rwa-faltan" role="alert" aria-label={t('Lo que falta')}>
                <h2 className="rwa-h3">{t(faltan.length === 1 ? 'Te falta 1 cosa' : `Te faltan ${faltan.length} cosas`)}</h2>
                <GrupoApp suelta>
                  {faltan.map((f) => (
                    <FilaApp key={f} icono={lugar[f].icono} titulo={nombreFalta[f]} {...(lugar[f].paso === 3 ? {} : { alTocar: () => ir(lugar[f].paso) })} />
                  ))}
                </GrupoApp>
              </section>
            ) : null}
            <TituloApp>Declaraciones</TituloApp>
            <p className="rwa-cuerpo">{t(textoDeclaracion(d))}</p>
            <Casilla marcada={b.declaro} alCambiar={(v) => cambiar({ declaro: v })} {...(faltan.includes('declaro') ? { error: t('Marca la casilla para registrar la entrega.') } : {})}>
              {t(`Leí la declaración y la firmo${d.entrega === d.empresa ? '' : ` en nombre de ${d.empresa}`}`)}
            </Casilla>
            {servidor ? (
              <div className="rwa-form rwa-form--12">
                {servidor.pideCodigo ? (
                  <Campo etiqueta={t(`Código de ${d.corto}`)} ayuda={t(`${d.corto} lo pide en su boleto ganador. Que te lo dicte cuando reciba el premio.`)} {...(faltan.includes('codigo') ? { error: t('Escribe el código que te dicte.') } : {})}>
                    <Entrada valor={b.codigo ?? ''} alCambiar={(codigo) => cambiar({ codigo: codigo.toUpperCase().replace(/\s/g, '') })} autoCapitalize="characters" autoComplete="off" />
                  </Campo>
                ) : null}
                <Casilla marcada={Boolean(b.cedulaVista)} alCambiar={(v) => cambiar({ cedulaVista: v })}>{t(`Vi la cédula original de ${d.corto}`)}</Casilla>
              </div>
            ) : null}
            {servidor?.declaracionLista ? (
              <SeccionApp titulo={`Declaración de ${d.corto}`} arriba={8}>
                <p className="rwa-listo rwa-fuerte"><Icono nombre="check" tamano={20} />{t(`${d.corto} ya la firmó y la subió.`)}</p>
              </SeccionApp>
            ) : (
              <DeclaracionApp corto={d.corto} plazo={d.plazo} archivo={b.declaracionGanador} alCambiar={(a) => cambiar({ declaracionGanador: a })} />
            )}
          </>
        ) : null}
        <DockApp>{principal}</DockApp>
      </div>
    </MarcoPasos>
  );
}

/** Lo que quedó en el acta: fotos, firmas y declaraciones, solo para leer. */
export function ActaVistaApp({ t: d, b, declaraciones, alCerrar }: { t: TextosActa; b: Borrador; declaraciones: readonly { concepto: string; valor: string }[]; alCerrar: () => void }) {
  const { t } = useIdioma();
  const fotos: [string, ArchivoActa | undefined][] = [['El premio', b.fotos.premio], ...(b.fotos.ganador ? [[`${d.corto || 'Quien ganó'} con el premio`, b.fotos.ganador] as [string, ArchivoActa]] : []), [papelTexto(d), b.fotos.tarjeta]];
  return (
    <HojaApp titulo={t('Fotos y firmas')} alCerrar={alCerrar}>
      <ul className="rwa-actafotos">
        {fotos.map(([nombre, foto]) => (
          <li key={nombre}>
            <Mini foto={foto ?? { nombre: '', hora: '' }} />
            <p className="rwa-pie is-2">{t(nombre)}</p>
          </li>
        ))}
      </ul>
      <FirmaApp nombre={d.entrega} papel={d.entrega === d.empresa ? 'Entrega el premio' : `En nombre de ${d.empresa}`} firma={b.firmas.entrega} fecha={d.fecha} />
      <FirmaApp nombre={d.ganador || t('Quien ganó')} papel="Recibe el premio" firma={b.firmas.recibe} fecha={d.fecha} />
      <FilasDatoApp filas={declaraciones} />
    </HojaApp>
  );
}
