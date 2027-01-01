'use client';

/** Mi perfil en celular, igual que la app: la portada, cómo te ven y editar. Los datos y el guardado son los de `/perfil`. */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AYUDA_ALIAS, fecha, miles, type BoletoConRifa, type Comprador, type Conversacion, type Municipio, type PerfilComprador, type Persona, type Privacidad } from '@clover/datos-compradores';
import { Buscador, Campo, Entrada, useIdioma } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { useExcluida } from '@/datos/control';
import { useRepositorio } from '@/datos/proveedor';
import { useTextoRegion } from '@/idiomas';
import { Dialogo, Icono } from '@/locales';
import { useAvisosSinLeer } from '../cuenta2026/avisos';
import { Avatar, AvatarGrupo, CabezaPerfil, Centrado, ChipsGustos, Cifras, Circulo, Fila, FilaInterruptor, Grupo, HojaOpciones, Nota, PieFijo, Seccion } from './celular';
import { compartir, Confirmar, FotoMini, miembrosDe, useEstable } from './comunes';
import type { Cifra } from './perfil-publico';

/** Hasta cuántas rifas y grupos se ven en la portada. */
const MAXIMO = 3;
const corto = (nombre: string) => nombre.replace(/ S\.A\.S\.?$/i, '');
const cuantos = (n: number, uno: string, varios: string) => `${miles(n)} ${n === 1 ? uno : varios}`;

/** Una fila por rifa en la que va, con cuántos boletos tiene; primero la que se sortea antes. */
export function rifasEnLasQueVoy(boletos: BoletoConRifa[]): { rifa: BoletoConRifa['rifa']; cuantos: number }[] {
  const porRifa = new Map<string, { rifa: BoletoConRifa['rifa']; cuantos: number }>();
  for (const { rifa } of boletos) {
    if (rifa.estado !== 'en_venta' && rifa.estado !== 'sorteo_pendiente') continue;
    const x = porRifa.get(rifa.id) ?? { rifa, cuantos: 0 };
    x.cuantos += 1;
    porRifa.set(rifa.id, x);
  }
  return [...porRifa.values()].sort((a, b) => Date.parse(a.rifa.fechaSorteo) - Date.parse(b.rifa.fechaSorteo));
}

/* --- Lo que otros ven ------------------------------------------------------- */

/** Qué eligió mostrar, en una frase. */
export function notaPrivacidad(p: PerfilComprador, conFoto: boolean): string {
  const partes = [
    'su alias',
    ...(conFoto ? ['su foto'] : []),
    ...(p.intereses?.length ? ['sus intereses'] : []),
    ...(p.siguiendo?.length ? ['a quién sigue'] : []),
    ...(p.premios?.length ? ['sus premios'] : []),
    ...(p.rifas?.length ? ['las rifas por las que va'] : []),
    ...(p.grupos?.length ? ['sus grupos'] : []),
  ];
  const ultimo = partes.pop() as string;
  return `${p.alias} eligió mostrar solo ${partes.length ? `${partes.join(', ')} y ${ultimo}` : ultimo}.`;
}

export function cifrasDePerfil(p: PerfilComprador): Cifra[] {
  const grupos = p.grupos?.length ?? 0;
  return [
    ...(p.seguidores !== undefined ? [{ valor: miles(p.seguidores), texto: p.seguidores === 1 ? 'Seguidor' : 'Seguidores' }] : []),
    ...(grupos > 0 ? [{ valor: String(grupos), texto: grupos === 1 ? 'Grupo' : 'Grupos' }] : []),
    ...(p.enCloverDesde ? [{ valor: String(p.enCloverDesde), texto: 'En Clover desde' }] : []),
  ];
}

const TuTambien = () => <span className="cl-etiqueta cl-etiqueta--exito">Tú también</span>;

/** Rifas, grupos, premios, intereses y a quién sigue: solo lo que la persona decidió mostrar. */
export function ContenidoPublico({ perfil, conFoto }: { perfil: PerfilComprador; conFoto: boolean }) {
  const { intereses = [], siguiendo = [], premios = [], rifas = [], grupos = [] } = perfil;
  const fichas = useConsulta(async (r) => new Map((await Promise.all(rifas.map((x) => r.rifa(x.id).catch(() => null)))).flatMap((f) => (f ? [[f.rifa.id, f.rifa] as const] : []))), [perfil.id, rifas.length]);
  if (intereses.length + siguiendo.length + premios.length + rifas.length + grupos.length === 0)
    return (
      <div className="cs-tarjeta cs-reserva">
        <span className="cl-icono-caja cl-icono-caja--l" aria-hidden="true">
          <Icono nombre="candado" tam={32} />
        </span>
        <h2>Prefiere la reserva</h2>
        <p className="cs-gris">{notaPrivacidad(perfil, conFoto)}</p>
      </div>
    );
  return (
    <>
      {rifas.length > 0 && (
        <Seccion titulo="Va por estas rifas">
          <Grupo>
            {rifas.map((r) => {
              const ficha = fichas.datos?.get(r.id);
              const sorteo = r.fechaSorteo ?? ficha?.fechaSorteo;
              return (
                <Fila
                  key={r.id}
                  {...(ficha ? { izquierda: <FotoMini rifa={ficha} tam={56} /> } : { icono: 'boleto' as const })}
                  titulo={r.nombre}
                  {...(sorteo ? { detalle: `Sortea ${fecha(sorteo)}` } : {})}
                  {...(r.tuTambien ? { derecha: <TuTambien />, sinFlecha: true } : {})}
                  href={`/rifas/${r.id}`}
                />
              );
            })}
          </Grupo>
          <Nota>Decidió mostrarlas. Nunca se ven sus números ni cuánto gasta.</Nota>
        </Seccion>
      )}
      {grupos.length > 0 && (
        <Seccion titulo="Grupos">
          <Grupo>
            {grupos.map((g) => (
              <Fila
                key={g.id}
                izquierda={<AvatarGrupo foto={g.foto} nombre={g.nombre} tam={44} />}
                titulo={g.nombre}
                {...(g.miembros ? { detalle: miembrosDe(g.miembros) } : {})}
                {...(g.tuTambien ? { derecha: <TuTambien />, sinFlecha: true, href: `/mensajes/${g.id}` } : {})}
              />
            ))}
          </Grupo>
        </Seccion>
      )}
      {premios.length > 0 && (
        <Seccion titulo="Premios ganados">
          <Grupo>
            {premios.map((p) => (
              <Fila key={p.rifa} icono="premio" titulo={p.rifa} detalle={fecha(p.fecha)} />
            ))}
          </Grupo>
        </Seccion>
      )}
      {intereses.length > 0 && (
        <Seccion titulo="Le interesan">
          <ChipsGustos gustos={intereses} />
        </Seccion>
      )}
      {siguiendo.length > 0 && (
        <Seccion titulo="Sigue a">
          <p>{siguiendo.join(' · ')}</p>
        </Seccion>
      )}
      <Nota>{notaPrivacidad(perfil, conFoto)}</Nota>
    </>
  );
}

/* --- La portada -------------------------------------------------------------- */

interface PropsPortada {
  comprador: Comprador;
  foto: string | null;
  publico: PerfilComprador;
  privacidad: Privacidad;
  boletos: BoletoConRifa[];
  grupos: Conversacion[];
  siguiendo: Persona[];
  amigos: number;
  /** Regalos que esperan algo de la persona. */
  porResponder: number;
}

export function PortadaPerfil({ comprador, foto, publico, privacidad, boletos, grupos, siguiendo, amigos, porResponder }: PropsPortada) {
  const { t } = useIdioma();
  // Con la autoexclusión activa nada invita a ver rifas ni a juntarse para comprarlas.
  const excluida = useExcluida();
  const region = useTextoRegion();
  const { cuantos: sinLeer } = useAvisosSinLeer();
  const { alias, ciudad, intereses } = comprador;
  const enJuego = rifasEnLasQueVoy(boletos);
  const premios = boletos.filter((b) => b.boleto.estado === 'ganador');
  const seguidores = publico.seguidores ?? 0;
  return (
    <>
      <div className="cs-pila">
        <div className="cs-circulos">
          <Circulo icono="compartir" etiqueta="Compartir mi perfil" alTocar={() => void compartir(`/compradores/${encodeURIComponent(alias)}`, alias)} />
          <Circulo icono="ajustes" etiqueta="Cuenta y soporte" href="/perfil/cuenta" />
        </div>
        <CabezaPerfil avatar={<Avatar nombre={alias} iniciales={publico.iniciales} tam={88} foto={foto} />} nombre={alias} detalle={ciudad} />
        <Cifras
          cifras={[
            { valor: miles(amigos), texto: amigos === 1 ? 'Amigo' : 'Amigos', href: '/perfil?ver=amigos' },
            { valor: miles(siguiendo.length), texto: 'Siguiendo', href: '/perfil?ver=siguiendo' },
            { valor: miles(seguidores), texto: seguidores === 1 ? 'Seguidor' : 'Seguidores', href: '/perfil?ver=seguidores' },
          ]}
        />
        <div className="cs-par">
          <Link className="cl-btn" href="/perfil?editar=1">
            {t('Editar')}
          </Link>
          <Link className="cl-btn cl-btn--secundario" href="/perfil?ver=publico">
            {t('Ver cómo te ven')}
          </Link>
        </div>
        <Nota>Tu nombre y tus datos de contacto no se muestran en tu perfil.</Nota>
        {!excluida && (
          <Link className="cs-gente-invita" href="/comunidad">
            <span aria-hidden="true">
              <Icono nombre="usuarios" />
            </span>
            <span>
              <b>{t('Encuentra a tu gente')}</b>
              <small>{t('Personas y grupos como tú')}</small>
            </span>
            <Icono nombre="adelante" tam={20} />
          </Link>
        )}
      </div>

      <Seccion titulo="Tus grupos" accion={excluida ? undefined : { texto: 'Crear', href: '/mensajes/nuevo-grupo' }}>
        {grupos.length > 0 ? (
          <Grupo>
            {grupos.slice(0, MAXIMO).map((g) => (
              <Fila key={g.id} izquierda={<AvatarGrupo foto={g.foto} nombre={g.nombre} tam={44} />} titulo={g.nombre} {...(g.miembros ? { detalle: miembrosDe(g.miembros) } : {})} href={`/mensajes/${g.id}`} />
            ))}
          </Grupo>
        ) : (
          <p className="cs-gris">{t(excluida ? 'No estás en ningún grupo.' : 'Crea uno con quienes sigues o busca uno de lo que te gusta.')}</p>
        )}
      </Seccion>

      {enJuego.length > 0 && (
        <Seccion titulo="Tus rifas" accion={{ texto: 'Ver boletos', href: '/boletos' }}>
          <Grupo>
            {enJuego.slice(0, MAXIMO).map(({ rifa, cuantos: n }) => (
              <Fila
                key={rifa.id}
                izquierda={<FotoMini rifa={rifa} tam={56} />}
                titulo={rifa.nombre}
                detalle={`${cuantos(n, 'boleto', 'boletos')} · ${privacidad.mostrarRifas ? 'Se ve la rifa, no tus números' : 'Solo tú lo ves'}`}
                href={`/rifas/${rifa.id}`}
              />
            ))}
          </Grupo>
        </Seccion>
      )}

      {premios.length > 0 && (
        <Seccion titulo="Premios ganados" accion={{ texto: privacidad.mostrarPremios ? 'Cambiar' : 'Mostrar', href: '/perfil/privacidad' }}>
          <Grupo>
            {premios.map((p) => (
              <Fila
                key={p.boleto.id}
                izquierda={<FotoMini rifa={p.rifa} tam={56} />}
                titulo={p.rifa.nombre}
                detalle={`Boleto ${p.boleto.numero} · ${privacidad.mostrarPremios ? 'Visible en tu perfil' : 'Solo tú lo ves'}`}
                href={`/boletos/${p.boleto.id}`}
              />
            ))}
          </Grupo>
        </Seccion>
      )}

      {!excluida && (
        <Seccion titulo="Te interesan" accion={{ texto: intereses.length > 0 ? 'Editar' : 'Elegir', href: '/perfil/intereses' }}>
          {intereses.length > 0 ? <ChipsGustos gustos={intereses} /> : <p className="cs-gris">{t('Elige qué te gusta y te mostramos esas rifas primero.')}</p>}
        </Seccion>
      )}

      <Seccion titulo="Sigues a" accion={siguiendo.length > 0 ? { texto: 'Ver todos', href: '/perfil?ver=siguiendo' } : excluida ? undefined : { texto: 'Ver rifas', href: '/rifas' }}>
        {siguiendo.length > 0 ? (
          <ul className="cs-sigues">
            {siguiendo.slice(0, 4).map((p) => {
              const nombre = p.alias ?? p.nombre;
              const rifador = p.tipo === 'rifador';
              return (
                <li key={p.id}>
                  <Link href={rifador ? `/rifadores/${p.id}?desde=perfil` : `/compradores/${encodeURIComponent(nombre)}?desde=perfil`}>
                    <Avatar nombre={nombre} tam={48} rifador={rifador} verificado={rifador && Boolean(p.verificado)} foto={p.foto ?? null} />
                    <span>{corto(nombre)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="cs-gris">{t(excluida ? 'Aquí ves a quiénes sigues.' : 'Sigue a rifadores para ver sus rifas y sus videos primero.')}</p>
        )}
      </Seccion>

      <Grupo>
        <Fila icono="regalo" titulo="Tus regalos" detalle={porResponder > 0 ? cuantos(porResponder, 'pendiente', 'pendientes') : undefined} href="/perfil/regalos" />
        <Fila icono="guardar" titulo="Lo que te gusta" href="/perfil/intereses" />
        <Fila icono="notificaciones" titulo="Avisos" detalle={sinLeer > 0 ? `${miles(sinLeer)} sin leer` : undefined} href="/avisos" />
        <Fila icono="ubicacion" titulo="Idioma y país" detalle={region} href="/perfil/idioma" />
      </Grupo>

      <Grupo>
        <Fila icono="ojo" titulo="Privacidad" detalle="Tú eliges qué se ve y quién te escribe" href="/perfil/privacidad" />
        <Fila icono="autorizacion" titulo="Verificar un boleto" href="/verificar" />
        <Fila icono="ajustes" titulo="Cuenta y soporte" href="/perfil/cuenta" />
      </Grupo>
    </>
  );
}

/** «Ver cómo te ven»: el perfil con lo que dejó a la vista en Privacidad. */
export function AsiTeVen({ comprador, foto, publico, privacidad, boletos, siguiendo }: Omit<PropsPortada, 'grupos' | 'amigos' | 'porResponder'>) {
  const { t } = useIdioma();
  const { intereses: _i, rifas: _r, grupos, siguiendo: _s, premios, ...base } = publico;
  const visible: PerfilComprador = {
    ...base,
    alias: comprador.alias,
    ...(privacidad.mostrarIntereses ? { intereses: comprador.intereses } : {}),
    ...(privacidad.mostrarRifas ? { rifas: rifasEnLasQueVoy(boletos).map(({ rifa }) => ({ id: rifa.id, nombre: rifa.nombre, fechaSorteo: rifa.fechaSorteo })) } : {}),
    ...(privacidad.mostrarGrupos && grupos ? { grupos } : {}),
    ...(privacidad.mostrarSiguiendo ? { siguiendo: siguiendo.map((p) => p.alias ?? p.nombre) } : {}),
    ...(privacidad.mostrarPremios && premios ? { premios } : {}),
  };
  return (
    <>
      <div className="cs-asi-te-ven" role="status">
        <p>{t('Así te ven otros compradores')}</p>
        <Link className="cl-btn cl-btn--secundario cl-btn--compacto" href="/perfil">
          {t('Salir')}
        </Link>
      </div>
      <CabezaPerfil avatar={<Avatar nombre={comprador.alias} iniciales={publico.iniciales} tam={88} foto={privacidad.mostrarFoto ? foto : null} />} nombre={comprador.alias} detalle={privacidad.mostrarCiudad ? comprador.ciudad : undefined} />
      <Cifras cifras={cifrasDePerfil(visible)} />
      <ContenidoPublico perfil={visible} conFoto={privacidad.mostrarFoto} />
      <div>
        <Link className="cs-enlace" href="/perfil/privacidad">
          {t('Cambiar lo que se ve')}
        </Link>
      </div>
    </>
  );
}

/* --- Editar ------------------------------------------------------------------- */

/** Busca el municipio y devuelve su nombre: solo cambia la ciudad del perfil. */
function HojaCiudad({ abierto, alCerrar, alElegir }: { abierto: boolean; alCerrar: () => void; alElegir: (nombre: string) => void }) {
  const { t } = useIdioma();
  const repo = useRepositorio();
  const [texto, setTexto] = useState('');
  const [hallados, setHallados] = useState<{ q: string; lista: Municipio[]; fallo?: boolean } | null>(null);
  const q = texto.trim();
  const buscando = q.length >= 2;
  useEffect(() => {
    if (!buscando) return;
    let vigente = true;
    const espera = window.setTimeout(() => {
      repo.buscarMunicipios(q).then(
        (lista) => vigente && setHallados({ q, lista: lista.slice(0, 6) }),
        () => vigente && setHallados({ q, lista: [], fallo: true }),
      );
    }, 200);
    return () => {
      vigente = false;
      window.clearTimeout(espera);
    };
  }, [q, buscando, repo]);
  const cerrar = useEstable(() => {
    setTexto('');
    setHallados(null);
    alCerrar();
  });
  const lista = buscando ? (hallados?.lista ?? null) : null;
  const nota = !buscando ? '' : !hallados ? 'Buscando…' : hallados.fallo ? 'No pudimos buscar. Revisa tu conexión.' : hallados.lista.length === 0 ? 'No encontramos ese municipio. Revisa cómo lo escribiste.' : '';
  return (
    <Dialogo abierto={abierto} alCerrar={cerrar} titulo={t('Busca tu municipio')} className="cs-hoja">
      <Buscador etiqueta={t('Busca tu municipio')} valor={texto} alCambiar={setTexto} />
      {lista && lista.length > 0 && (
        <Grupo suelto>
          {lista.map((m) => (
            <Fila
              key={m.codigoDane}
              titulo={m.nombre}
              detalle={m.departamento}
              sinFlecha
              alTocar={() => {
                alElegir(m.nombre);
                cerrar();
              }}
            />
          ))}
        </Grupo>
      )}
      <p className="cs-nota" aria-live="polite">
        {t(nota)}
      </p>
    </Dialogo>
  );
}

/** «Así se verá tu foto»: pantalla negra con el recorte en círculo. */
export function Recorte({ uri, alUsar, alRepetir, alCerrar }: { uri: string; alUsar: () => void; alRepetir: () => void; alCerrar: () => void }) {
  const { t } = useIdioma();
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    caja.current?.focus();
  }, []);
  return (
    <div ref={caja} className="cs-recorte" role="dialog" aria-modal="true" aria-label={t('Así se verá tu foto')} tabIndex={-1} onKeyDown={(e) => e.key === 'Escape' && alCerrar()}>
      <div>
        <h2>{t('Así se verá tu foto')}</h2>
        <p>{t('La mostramos en círculo.')}</p>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={uri} alt={t('Vista previa de tu foto')} />
      <div>
        <button type="button" className="cl-btn cl-btn--compra" onClick={alUsar}>
          {t('Usar foto')}
        </button>
        <button type="button" className="cl-btn cl-btn--secundario" onClick={alRepetir}>
          {t('Elegir otra')}
        </button>
      </div>
    </div>
  );
}

export interface PropsEditarCelular {
  alias: string;
  setAlias: (v: string) => void;
  error: string | null;
  ciudad: string;
  setCiudad: (v: string) => void;
  foto: string | null;
  quitarFoto: () => void;
  elegirArchivo: (f: File | undefined) => void;
  recorte: string | null;
  usarRecorte: () => void;
  cerrarRecorte: () => void;
  mostrarFoto: boolean;
  setMostrarFoto: (v: boolean) => void;
  mostrarCiudad: boolean;
  setMostrarCiudad: (v: boolean) => void;
  subiendo: boolean;
  guardando: boolean;
  /** Hay algo sin guardar: salir pregunta. */
  cambios: boolean;
  guardar: () => void;
  alSalir: () => void;
}

export function EditarCelular(p: PropsEditarCelular) {
  const { t } = useIdioma();
  const [hojaFoto, setHojaFoto] = useState(false);
  const [hojaCiudad, setHojaCiudad] = useState(false);
  const [descartar, setDescartar] = useState(false);
  const camara = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);
  const ultima = useRef(galeria);
  const abrir = (cual: typeof camara) => {
    ultima.current = cual;
    cual.current?.click();
  };
  const entrada = {
    type: 'file',
    accept: 'image/jpeg,image/png',
    hidden: true,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      p.elegirArchivo(e.target.files?.[0]);
      e.target.value = '';
    },
  } as const;
  return (
    <form
      className="cs-editar"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        p.guardar();
      }}
    >
      <div className="cs-cabecera">
        <Circulo icono="cerrar" etiqueta="Cerrar" alTocar={() => (p.cambios && !p.guardando ? setDescartar(true) : p.alSalir())} />
        <h1>{t('Editar perfil')}</h1>
      </div>
      <div className="cs-editar__foto">
        <Avatar nombre={p.alias} tam={88} foto={p.foto} apagado={p.subiendo} />
        <div className="cs-enlaces">
          <button type="button" className="cs-enlace" aria-haspopup="dialog" disabled={p.subiendo} onClick={() => setHojaFoto(true)}>
            {t(p.subiendo ? 'Subiendo…' : p.foto ? 'Cambiar foto' : 'Agregar foto')}
          </button>
          {p.foto && !p.subiendo && (
            <button type="button" className="cs-enlace cs-enlace--peligro" onClick={p.quitarFoto}>
              {t('Quitar foto')}
            </button>
          )}
        </div>
        <input ref={camara} capture="user" {...entrada} />
        <input ref={galeria} {...entrada} />
      </div>
      <Campo etiqueta={t('Alias')} ayuda={t(AYUDA_ALIAS)} {...(p.error ? { error: t(p.error) } : {})}>
        <Entrada valor={p.alias} alCambiar={p.setAlias} maxLength={20} autoCapitalize="words" autoCorrect="off" spellCheck={false} />
      </Campo>
      <div className="cs-campo">
        <b id="cs-ciudad">{t('Ciudad')}</b>
        <button type="button" className={`cs-ciudad${p.ciudad ? '' : ' is-vacia'}`} aria-haspopup="dialog" aria-labelledby="cs-ciudad cs-ciudad-valor" aria-describedby="cs-ciudad-ayuda" onClick={() => setHojaCiudad(true)}>
          <span id="cs-ciudad-valor">{p.ciudad || t('Elige tu ciudad')}</span>
          <Icono nombre="abajo" tam={20} />
        </button>
        <p className="cs-nota" id="cs-ciudad-ayuda">
          {t('Es la de tu perfil. No cambia las rifas que ves.')}
        </p>
      </div>
      <Grupo>
        {p.foto && <FilaInterruptor titulo="Mostrar mi foto" detalle={p.mostrarFoto ? 'En tu perfil, los chats y los grupos' : 'Ahora los demás ven tus iniciales'} activo={p.mostrarFoto} alCambiar={p.setMostrarFoto} />}
        <FilaInterruptor titulo="Mostrar mi ciudad" detalle="En tu perfil público" activo={p.mostrarCiudad} alCambiar={p.setMostrarCiudad} />
      </Grupo>
      <PieFijo>
        <button className="cl-btn" type="submit" disabled={p.guardando || p.subiendo}>
          {t(p.guardando ? 'Guardando…' : 'Guardar')}
        </button>
      </PieFijo>

      <HojaCiudad abierto={hojaCiudad} alCerrar={() => setHojaCiudad(false)} alElegir={p.setCiudad} />
      <HojaOpciones
        abierto={hojaFoto}
        alCerrar={() => setHojaFoto(false)}
        titulo={t('Foto de perfil')}
        opciones={[
          { texto: 'Tomar una foto', icono: 'camara', alElegir: () => abrir(camara) },
          { texto: 'Elegir de la galería', icono: 'imagen', alElegir: () => abrir(galeria) },
        ]}
      />
      {p.recorte && <Recorte uri={p.recorte} alUsar={p.usarRecorte} alCerrar={p.cerrarRecorte} alRepetir={() => ultima.current.current?.click()} />}
      <Confirmar
        abierto={descartar}
        alCerrar={() => setDescartar(false)}
        titulo={t('¿Descartar los cambios?')}
        texto={t('Perderás lo que escribiste.')}
        confirmar={{ texto: t('Descartar'), alElegir: p.alSalir }}
        cancelar={t('Seguir editando')}
      />
    </form>
  );
}

/** Lo que llega cuando el perfil no carga. */
export function PerfilSinCarga({ alReintentar, children }: { alReintentar: () => void; children?: ReactNode }) {
  const { t } = useIdioma();
  const router = useRouter();
  return (
    <div className="cs-al-centro">
      <Centrado
        ambar
        nivel={1}
        icono="alerta"
        titulo="No pudimos cargar esto"
        texto="Revisa tu conexión e inténtalo de nuevo."
        acciones={
          <>
            <button type="button" className="cl-btn" onClick={alReintentar}>
              {t('Reintentar')}
            </button>
            <button type="button" className="cl-btn cl-btn--secundario" onClick={() => router.push('/perfil/cuenta')}>
              {t('Cuenta y soporte')}
            </button>
            {children}
          </>
        }
      />
    </div>
  );
}
