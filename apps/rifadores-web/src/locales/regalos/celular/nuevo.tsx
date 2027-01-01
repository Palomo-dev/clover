'use client';

/** Crear un regalo en celular: tres pasos y la revisión, igual que la app (`app/rifa/[id]/regalos/nuevo.tsx`). */
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { agruparMiles, formatearPesos, validarArchivo, validarRegalo, type ErroresRegalo, type InstanteISO, type RegalosDeRifa, type Rifa, type Rifador, type TipoRegalo } from '@clover/datos-rifadores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Bloque, Boton, BotonIcono, Campo, Casilla, Chip, Entrada, Etiqueta, Icono, Segmentado, useIdioma } from '@clover/ui-web';
import { useRepositorio } from '@/datos/proveedor';
import { BarraPasosApp, TituloApp } from '@/locales/f6/celular/entrega';
import { MarcoRifaApp } from '@/locales/f6/celular/marco-rifa';
import { DialogoApp, DockApp, EnlaceApp, FilaApp, FilasDatoApp, GrupoApp, HojaApp, SeccionApp, TarjetaApp, sinCorte } from '@/locales/f6/celular/piezas';
import { horaDeTexto } from '@/locales/f6/proponer-fecha';
import { mensajeDe, rutaRegalo, rutaRegalos } from '../comun';
import { diaYHora, fechaYHora, personas, soloDia } from '../logica';
import { Caja52, CampoFechaApp, CampoHoraApp, FalloApp, NotaRegaloApp } from './comun';
import { tituloRegalo } from './logica';

const VALORES = [50_000, 100_000, 200_000, 500_000];
const CANTIDADES = [1, 2, 3, 5];
const PASOS = ['Qué', 'Cuánto', 'Cuándo'] as const;
const TIPOS: readonly { tipo: TipoRegalo; icono: NombreIcono; titulo: string; detalle: string }[] = [
  { tipo: 'dinero', icono: 'tarjeta', titulo: 'Dinero', detalle: 'A su Nequi o cuenta' },
  { tipo: 'bono', icono: 'boleto', titulo: 'Bono de compra', detalle: 'Para usar en una tienda' },
  { tipo: 'producto', icono: 'regalo', titulo: 'Producto', detalle: 'Casco, accesorios, lo que quieras' },
];

interface Formulario {
  tipo: TipoRegalo;
  descripcion: string;
  valor: number;
  cantidad: number;
  cuando: 'ahora' | 'fecha';
  /** `AAAA-MM-DD`. */
  fecha: string;
  hora: string;
}
type Paso = 1 | 2 | 3 | 4;
type Capa = 'otro' | 'quienes' | 'foto' | 'error' | null;

const VACIO: Formulario = { tipo: 'bono', descripcion: '', valor: 0, cantidad: 1, cuando: 'fecha', fecha: '', hora: '18:00' };
const BONO: Formulario = { ...VACIO, descripcion: 'Motos del Valle', valor: 100_000, cantidad: 2, fecha: '2026-12-04' };
/** `?estado=`, solo con el ejemplo. Los nombres de la app, y los de la web que ya existían. */
const PREVIAS: Record<string, { paso: Paso; f?: Partial<Formulario>; capa?: Capa; revisado?: boolean }> = {
  bono: { paso: 1 },
  producto: { paso: 1, f: { tipo: 'producto' } },
  dinero: { paso: 1, f: { tipo: 'dinero', descripcion: '' } },
  'valor-dinero': { paso: 2, f: { tipo: 'dinero', descripcion: '' } },
  'confirmar-dinero': { paso: 4, f: { tipo: 'dinero', descripcion: '' } },
  valor: { paso: 2 },
  'valor-producto': { paso: 2, f: { tipo: 'producto', descripcion: 'Casco integral', valor: 250_000, cantidad: 1 } },
  'valor-error': { paso: 2, f: { valor: 5_000 }, revisado: true },
  errores: { paso: 2, f: { valor: 5_000 }, revisado: true },
  otro: { paso: 2, capa: 'otro' },
  'otro-elegido': { paso: 2, f: { valor: 50_000, cantidad: 10 } },
  fecha: { paso: 3 },
  ahora: { paso: 3, f: { cuando: 'ahora' } },
  'fecha-error': { paso: 3, f: { fecha: '2027-01-15' }, revisado: true },
  quienes: { paso: 3, capa: 'quienes' },
  confirmar: { paso: 4 },
  error: { paso: 4, capa: 'error' },
};

/** «Moto Yamaha MT-03 20…»: el título de la rifa a la derecha de los pasos. */
export const tituloCorto = (titulo: string) => (titulo.length > 22 ? `${titulo.slice(0, 21).trimEnd()}…` : titulo);

export function NuevoCelular({ rifa, de, rifador, ahora, variante }: { rifa: Rifa; de: RegalosDeRifa; rifador: Rifador; ahora: InstanteISO; variante: string }) {
  const { t } = useIdioma();
  const repo = useRepositorio();
  const router = useRouter();
  const previa = repo.origen === 'ejemplo' ? PREVIAS[variante] : undefined;
  const deDinero = de.tipos.find((x) => x.tipo === 'dinero');
  const dinero = deDinero?.disponible ?? false;
  const [paso, setPaso] = useState<Paso>(previa?.paso ?? 1);
  const [f, setF] = useState<Formulario>(previa ? { ...BONO, ...previa.f } : { ...VACIO, tipo: dinero ? 'dinero' : 'bono' });
  const [capa, setCapa] = useState<Capa>(previa?.capa ?? null);
  const [sinDinero, setSinDinero] = useState(false);
  const [revisado, setRevisado] = useState(previa?.revisado ?? false);
  const [acepta, setAcepta] = useState(previa?.paso === 4);
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState('');
  const [otra, setOtra] = useState(10);
  const [foto, setFoto] = useState<{ file: File; url: string } | null>(null);
  const [falloFoto, setFalloFoto] = useState('');
  /** El mismo intento no crea dos regalos aunque se repita el envío. */
  const clave = useRef('');
  const subida = useRef<{ file: File; ref: string } | null>(null);
  const camara = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);
  useEffect(() => () => void (foto && URL.revokeObjectURL(foto.url)), [foto]);

  const cambiar = (c: Partial<Formulario>) => {
    setF((x) => ({ ...x, ...c }));
    setFallo('');
    clave.current = '';
  };
  const hora = horaDeTexto(f.hora);
  const elegirEn = f.cuando === 'fecha' && f.fecha && hora ? `${f.fecha}T${hora}:00-05:00` : undefined;
  const enFecha = paso === 3 && f.cuando === 'fecha';
  const errores = (): ErroresRegalo => validarRegalo({ tipo: f.tipo, descripcion: f.descripcion, valor: f.valor, cantidad: f.cantidad, enFecha, ...(elegirEn ? { elegirEn } : {}) }, de, ahora, formatearPesos, soloDia);
  const visibles = revisado ? errores() : {};
  const titulo = tituloRegalo(f.tipo, f.cantidad, f.valor, f.descripcion);
  const total = formatearPesos(f.valor * f.cantidad);
  const otraCantidad = !CANTIDADES.includes(f.cantidad);

  const irA = (n: Paso) => {
    setRevisado(false);
    setPaso(n);
    window.scrollTo?.(0, 0);
  };
  const salir = () => router.push(rutaRegalos(rifa.id));
  const atras = () => (paso === 1 ? salir() : irA((paso - 1) as Paso));
  const seguir = () => {
    if (paso > 1 && Object.keys(errores()).length) return setRevisado(true);
    irA((paso + 1) as Paso);
  };

  const recibirFoto = (file: File | undefined) => {
    setCapa(null);
    if (!file) return;
    const mal = validarArchivo('foto_regalo', { nombre: file.name, tipo: file.type, tamano: file.size });
    setFalloFoto(mal?.mensaje ?? '');
    if (!mal) setFoto({ file, url: URL.createObjectURL(file) });
  };

  const crear = async () => {
    if (!acepta) return setFallo('Marca que lo entregas en 3 días.');
    setEnviando(true);
    setFallo('');
    clave.current ||= typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}`;
    try {
      const elegida = f.tipo === 'producto' ? foto?.file : undefined;
      if (elegida && subida.current?.file !== elegida) subida.current = { file: elegida, ref: (await repo.subirArchivo('foto_regalo', elegida, elegida.name)).referencia };
      const r = await repo.crearRegalo(rifa.id, {
        tipo: f.tipo,
        descripcion: f.descripcion.trim(),
        valor: f.valor,
        cantidad: f.cantidad,
        ...(elegida && subida.current ? { fotoRef: subida.current.ref } : {}),
        ...(elegirEn ? { elegirEn } : {}),
        acepta,
        clave: clave.current,
      });
      router.replace(`${rutaRegalo(rifa.id, r.codigo)}?nuevo=1`);
    } catch (e) {
      setEnviando(false);
      // Sin respuesta se repite con la misma clave; con un «no» del servidor, se dice tal cual y es otro intento.
      if ((e as { codigo?: string }).codigo === 'red') return setCapa('error');
      clave.current = '';
      setFallo(mensajeDe(e, 'No pudimos crear el regalo. Intenta de nuevo.'));
    }
  };

  const capas = (
    <>
      {capa === 'otro' ? (
        <HojaApp titulo={t('¿Cuántos ganadores?')} alCerrar={() => setCapa(null)} acciones={<Boton onClick={() => { cambiar({ cantidad: otra }); setCapa(null); }}>{t(`Usar ${otra}`)}</Boton>}>
          <div className="rwa-contador">
            <BotonIcono variante="relleno" icono="menos" etiqueta={t('Uno menos')} deshabilitado={otra <= 1} onClick={() => setOtra(otra - 1)} />
            <output className="rwa-display" aria-live="polite">{otra}</output>
            <BotonIcono variante="relleno" icono="mas" etiqueta={t('Uno más')} deshabilitado={otra >= de.ganadoresMaximo} onClick={() => setOtra(otra + 1)} />
          </div>
          <p className="rwa-pie is-2 is-centrado">{t(`Hasta ${de.ganadoresMaximo} por ronda.`)}</p>
        </HojaApp>
      ) : null}
      {capa === 'quienes' ? (
        <HojaApp titulo={t('¿Quiénes participan?')} alCerrar={() => setCapa(null)} acciones={<Boton onClick={() => setCapa(null)}>{t('Entendido')}</Boton>}>
          <GrupoApp suelta>
            <FilaApp icono="perfil" titulo="Una oportunidad por persona" detalle={`${personas(de.participan)}, la misma probabilidad`} />
            <FilaApp icono="bloquear" titulo="Quedan por fuera" detalle="Tú, tu equipo y quienes comparten tu cuenta bancaria o tu dirección" />
          </GrupoApp>
          <NotaRegaloApp>También cuentan quienes compren antes de la hora elegida.</NotaRegaloApp>
        </HojaApp>
      ) : null}
      {capa === 'foto' ? (
        <HojaApp titulo={t('Foto del producto')} alCerrar={() => setCapa(null)}>
          <GrupoApp suelta>
            <FilaApp icono="camara" titulo="Tomar una foto" alTocar={() => camara.current?.click()} />
            <FilaApp icono="imagen" titulo="Elegir de mis fotos" alTocar={() => galeria.current?.click()} />
            {foto ? <FilaApp icono="eliminar" titulo="Quitar la foto" alTocar={() => { setFoto(null); setCapa(null); }} /> : null}
          </GrupoApp>
        </HojaApp>
      ) : null}
      {capa === 'error' ? (
        <DialogoApp
          titulo="No pudimos crear el regalo"
          texto="Se cortó la conexión. Tus datos siguen aquí. Si vuelves a intentar, no se crea dos veces."
          alCerrar={() => setCapa(null)}
          acciones={
            <>
              <Boton onClick={() => { setCapa(null); void crear(); }}>{t('Intentar de nuevo')}</Boton>
              <Boton variante="secundario" onClick={() => setCapa(null)}>{t('Cerrar')}</Boton>
            </>
          }
        />
      ) : null}
      <input ref={camara} type="file" hidden accept="image/*" capture="environment" aria-label={t('Tomar una foto')} onChange={(e) => { const a = e.target.files?.[0]; e.target.value = ''; recibirFoto(a); }} />
      <input ref={galeria} type="file" hidden accept="image/jpeg,image/png,image/webp" aria-label={t('Elegir de mis fotos')} onChange={(e) => { const a = e.target.files?.[0]; e.target.value = ''; recibirFoto(a); }} />
    </>
  );
  const marco = { rifa, tono: null, titulo: '', propio: true, aire: 24, atras, capas } as const;

  if (paso === 4) {
    const ya = f.cuando === 'ahora';
    return (
      <MarcoRifaApp {...marco}>
        <TituloApp>Revisa tu regalo</TituloApp>
        <div className="rwa-junto">
          <p className="rwa-pief is-verde">{t('Así les llega a tus compradores')}</p>
          <Bloque tono="trebol" className="rwa-bloque rwa-bloque--4">
            <span className="rwa-entre rwa-regalo__alto">
              <Caja52 tono="tinta" />
              <Etiqueta tono="activa">{t('Regalo')}</Etiqueta>
            </span>
            <p className="rwa-pief">{rifador.nombre}</p>
            <p className="rwa-h1">{t(sinCorte(titulo))}</p>
            <p className="rwa-fuerte">{t(ya ? 'Hoy mismo' : elegirEn ? diaYHora(elegirEn) : '')}</p>
            <p className="rwa-fuerte">{t('Ya participas por tener un boleto.')}</p>
          </Bloque>
          <TarjetaApp className="rwa-tarjeta--datos">
            <FilasDatoApp
              filas={[
                ...(f.tipo === 'bono' ? [{ concepto: 'Para usar en', valor: f.descripcion.trim() }] : []),
                { concepto: 'Participan', valor: personas(de.participan) },
                { concepto: 'Se elige', valor: elegirEn ? fechaYHora(elegirEn) : 'Apenas confirmes' },
                { concepto: 'Vas a entregar', valor: total, fuerte: true },
              ]}
            />
          </TarjetaApp>
        </div>
        <Casilla marcada={acepta} alCambiar={(v) => { setAcepta(v); setFallo(''); }}>{t(de.compromiso)}</Casilla>
        <NotaRegaloApp>{f.tipo === 'dinero' ? 'Se lo pasas tú, directo a su Nequi, Daviplata, llave o cuenta. Clover no recibe esa plata ni cobra por esto.' : 'Clover no cobra por esto.'}</NotaRegaloApp>
        <DockApp>
          {fallo ? <FalloApp>{fallo}</FalloApp> : null}
          <Boton variante="compra" cargando={enviando} onClick={() => void crear()}>{t(ya ? 'Elegir ahora' : 'Programar el regalo')}</Boton>
        </DockApp>
      </MarcoRifaApp>
    );
  }

  return (
    <MarcoRifaApp {...marco} acciones={<EnlaceApp alTocar={salir}>Cancelar</EnlaceApp>}>
      <BarraPasosApp actual={paso} nombres={PASOS} etiqueta="Avance del regalo" nota={tituloCorto(rifa.titulo)} />
      <form
        noValidate
        className="rwa-form"
        onSubmit={(e) => {
          e.preventDefault();
          seguir();
        }}
      >
        {paso === 1 ? (
          <>
            <TituloApp>¿Qué vas a regalar?</TituloApp>
            <div role="radiogroup" aria-label={t('¿Qué vas a regalar?')} className="rwa-junto">
              {TIPOS.map((x) => {
                const apagado = x.tipo === 'dinero' && !dinero;
                return (
                  <label key={x.tipo} className={`rwa-tipo${apagado ? ' is-apagado' : ''}`}>
                    <span className="rwa-caja52" aria-hidden="true"><Icono nombre={x.icono} tamano={24} /></span>
                    <span>
                      <b className="rwa-h3">{t(x.titulo)}</b>
                      <small className="rwa-pie is-2">{t(x.detalle)}</small>
                    </span>
                    {apagado ? <Etiqueta tono="pendiente">{t('No disponible')}</Etiqueta> : null}
                    <input
                      type="radio"
                      name="tipo"
                      className={apagado ? 'cl-solo-lector' : undefined}
                      checked={f.tipo === x.tipo}
                      onChange={() => {
                        setSinDinero(apagado);
                        if (!apagado && f.tipo !== x.tipo) cambiar({ tipo: x.tipo, descripcion: '' });
                      }}
                    />
                  </label>
                );
              })}
              {sinDinero ? (
                <div className="rwa-tarjeta rwa-aviso24" role="status">
                  <Icono nombre="info" tamano={24} />
                  <p className="rwa-pie">{t(deDinero?.nota ?? 'Regalar dinero no está disponible por ahora.')}</p>
                </div>
              ) : null}
            </div>
          </>
        ) : paso === 2 ? (
          <>
            <TituloApp>{f.tipo === 'bono' ? '¿Qué bono es?' : f.tipo === 'producto' ? '¿Qué producto es?' : '¿Cuánto para cada ganador?'}</TituloApp>
            {f.tipo === 'dinero' ? null : (
              <Campo etiqueta={t(f.tipo === 'bono' ? 'Para usar en' : 'Producto')} {...(visibles.descripcion ? { error: t(visibles.descripcion) } : {})}>
                <Entrada valor={f.descripcion} maxLength={160} placeholder={t(f.tipo === 'bono' ? 'Nombre de la tienda' : 'Casco integral')} alCambiar={(descripcion) => cambiar({ descripcion })} />
              </Campo>
            )}
            <div className="rwa-form rwa-form--12">
              {f.tipo === 'producto' ? null : (
                <div className="rwa-chips">
                  {VALORES.map((v) => (
                    <Chip key={v} seleccionado={f.valor === v} alPresionar={() => cambiar({ valor: v })}>{formatearPesos(v)}</Chip>
                  ))}
                </div>
              )}
              <Campo etiqueta={t(f.tipo === 'producto' ? 'Cuánto vale' : f.tipo === 'dinero' ? 'Cuánto recibe cada uno' : 'Cuánto vale cada uno')} {...(visibles.valor ? { error: t(visibles.valor) } : { ayuda: t(`Mínimo ${formatearPesos(de.valorMinimo)}`) })}>
                <Entrada tipo="numero" prefijo="$" valor={f.valor ? agruparMiles(f.valor) : ''} alCambiar={(x) => cambiar({ valor: Number(x.replace(/\D/g, '').slice(0, 10)) })} />
              </Campo>
            </div>
            {f.tipo === 'producto' ? (
              <div className="rwa-fotoregalo">
                <button type="button" className={foto ? 'is-lista' : undefined} aria-label={t(foto ? 'Cambiar la foto del producto' : 'Agregar una foto del producto')} onClick={() => setCapa('foto')}>
                  {foto ? (
                    // eslint-disable-next-line @next/next/no-img-element -- vista local, sin optimizar
                    <img src={foto.url} alt="" />
                  ) : (
                    <>
                      <Icono nombre="camara" tamano={24} />
                      <span className="rwa-fuerte">{t('Agregar una foto')}</span>
                    </>
                  )}
                </button>
                {falloFoto ? <FalloApp>{falloFoto}</FalloApp> : null}
              </div>
            ) : null}
            <SeccionApp arriba={0} titulo="¿Cuántos ganadores?">
              <div role="radiogroup" aria-label={t('¿Cuántos ganadores?')} className="rwa-cantidades">
                {CANTIDADES.filter((n) => n <= de.ganadoresMaximo).map((n) => (
                  <button key={n} type="button" role="radio" aria-checked={f.cantidad === n} aria-label={t(`${n} ${n === 1 ? 'ganador' : 'ganadores'}`)} className="rwa-h3" onClick={() => cambiar({ cantidad: n })}>{n}</button>
                ))}
                <button
                  type="button"
                  role="radio"
                  aria-checked={otraCantidad}
                  aria-label={t(otraCantidad ? `${f.cantidad} ganadores, cambiar` : 'Otra cantidad')}
                  className={otraCantidad ? 'rwa-h3' : 'rwa-pief'}
                  onClick={() => {
                    setOtra(otraCantidad ? f.cantidad : Math.min(10, de.ganadoresMaximo));
                    setCapa('otro');
                  }}
                >
                  {otraCantidad ? f.cantidad : t('Otro')}
                </button>
              </div>
              {visibles.cantidad ? <FalloApp>{visibles.cantidad}</FalloApp> : null}
              {f.tipo === 'producto' ? <NotaRegaloApp>El envío lo pagas tú. La talla se la pedimos a quien gane.</NotaRegaloApp> : null}
              {f.valor ? (
                <TarjetaApp>
                  <div className="rwa-entre">
                    <div>
                      <p className="rwa-h3">{t('Vas a entregar')}</p>
                      <p className="rwa-pie is-2">{`${f.cantidad} × ${formatearPesos(f.valor)}`}</p>
                    </div>
                    <p className="rwa-h2">{total}</p>
                  </div>
                </TarjetaApp>
              ) : null}
            </SeccionApp>
          </>
        ) : (
          <>
            <TituloApp>¿Cuándo se elige?</TituloApp>
            <Segmentado
              etiqueta={t('¿Cuándo se elige?')}
              opciones={[{ clave: 'fecha', etiqueta: t('En una fecha') }, { clave: 'ahora', etiqueta: t('Ahora mismo') }]}
              activa={f.cuando}
              alCambiar={(cuando) => { setRevisado(false); cambiar({ cuando: cuando as Formulario['cuando'] }); }}
            />
            {f.cuando === 'fecha' ? (
              <>
                <CampoFechaApp valor={f.fecha} alCambiar={(fecha) => cambiar({ fecha })} minimo={ahora.slice(0, 10)} {...(de.antesDe ? { maximo: de.antesDe.slice(0, 10), ayuda: `Antes del ${soloDia(de.antesDe)}, cuando cierran las ventas` } : {})} error={visibles.elegirEn} />
                <CampoHoraApp valor={f.hora} alCambiar={(h) => cambiar({ hora: h })} />
              </>
            ) : (
              <div className="rwa-tarjeta rwa-aviso24">
                <Icono nombre="azar" tamano={24} />
                <p className="rwa-pie">{t('Al confirmar, el sistema elige y les avisa de una vez.')}</p>
              </div>
            )}
            <SeccionApp arriba={0} titulo="Participan">
              <GrupoApp>
                <FilaApp icono="perfil" titulo="Todos los que ya compraron" detalle={`${personas(de.participan)} · una oportunidad cada una`} alTocar={() => setCapa('quienes')} />
              </GrupoApp>
              <NotaRegaloApp>Tú, tu equipo y quienes comparten tu cuenta bancaria o tu dirección quedan por fuera.</NotaRegaloApp>
            </SeccionApp>
          </>
        )}
        <DockApp>
          <Boton type="submit" deshabilitado={Object.keys(visibles).length > 0}>{t(paso === 3 ? 'Revisar' : 'Continuar')}<Icono nombre="adelante" tamano={20} /></Boton>
        </DockApp>
      </form>
    </MarcoRifaApp>
  );
}
