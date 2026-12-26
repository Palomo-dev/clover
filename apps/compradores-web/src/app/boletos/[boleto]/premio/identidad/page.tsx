'use client';

/**
 * C13 · Verificar la identidad de quien ganó (tableros Verificacion…, Camara…, Selfie y los de tableta).
 * En computador y tableta se elige entre seguir en el celular, con un QR de un solo uso, o la cámara del equipo; en
 * celular se toman las fotos ahí mismo. Las fotos se quedan en el navegador hasta enviarlas.
 * Revisión: `?reclamo=inicial|revision|rechazado|declaracion`, `?celular=qr|frente|conectado|vencido`,
 * `?fotos=listas|error`, `?dialogo=camara|persona`.
 */
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { NombreIcono } from '@clover/tokens/iconos';
import { fecha, hora, type Comprador } from '@clover/datos-compradores';
import { Casilla, Etiqueta, InsigniaVerificado, QrMarcador } from '@clover/ui-web';
import { useParametros } from '@/datos/parametros';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { Icono, Migas, Pagina } from '@/locales';
import { Columnas, Dialogo, Encabezado, EstadoCentrado, Tarjeta } from '@/locales/kit';
import { QrEnlace } from '@/locales/compra2026/qr';
import {
  Cuadro,
  Filas,
  Franja,
  Historia,
  PantallaPremio,
  VisorCamara,
  conPunto,
  copiarTexto,
  enlaceReclamoPremio,
  premioDe,
  reclamoDemo,
  useAviso,
  useMedia,
  type DatosPremio,
  type ModoCamara,
} from '@/locales/f2';

type Captura = 'frente' | 'respaldo' | 'selfie';
const CAPTURAS: { id: Captura; titulo: string; texto: string; icono: NombreIcono; boton: string; falta: string }[] = [
  { id: 'frente', titulo: 'Cédula, frente', texto: 'Con buena luz', icono: 'documento', boton: 'Tomar foto', falta: 'frente de la cédula' },
  { id: 'respaldo', titulo: 'Cédula, respaldo', texto: 'Sin reflejos', icono: 'documento', boton: 'Tomar foto', falta: 'respaldo de la cédula' },
  { id: 'selfie', titulo: 'Selfie con prueba de vida', texto: 'Sin gafas ni gorra', icono: 'perfil', boton: 'Empezar', falta: 'selfie' },
];
/** Nombres de la API para la foto que hay que repetir. */
const DE_LA_API: Record<string, Captura> = { cedula_frente: 'frente', cedula_reverso: 'respaldo', selfie: 'selfie' };
/** Foto que ya está guardada pero no se puede mostrar aquí (la recibió Clover desde el celular o en un envío anterior). */
const GUARDADA = 'guardada';

export default function PaginaIdentidad() {
  return (
    <PantallaPremio titulo="Tu identidad" hoja="Tu identidad" volverAlPremio>
      {(datos, poner) => <Identidad datos={datos} poner={poner} />}
    </PantallaPremio>
  );
}

function Identidad({ datos, poner }: { datos: DatosPremio; poner: (d: DatosPremio) => void }) {
  const params = useSearchParams();
  const router = useRouter();
  const repo = useRepositorio();
  const { comprador } = useSesion();
  const { boleto, rifa, rifador } = datos.actual;
  const reclamo = reclamoDemo(datos.reclamo, params.get('reclamo'));
  const base = `/boletos/${boleto.id}/premio`;
  const estado = reclamo.pasos.identidad;
  const rechazada = estado === 'rechazado';
  // Se repite solo la foto que falló; sin esa pista (la cédula no coincide) se toman todas de nuevo.
  const rechazo = reclamo.rechazo;
  const mala: Captura | undefined = !rechazada ? undefined : rechazo ? DE_LA_API[rechazo.fotoARepetir ?? ''] : 'respaldo';
  const enCelular = useMedia('(max-width: 767px)');
  const enTableta = useMedia('(max-width: 1023px)');
  const demoCelular = params.get('celular');
  const demoFotos = params.get('fotos');
  const demoCamara = params.get('dialogo') === 'camara';

  const [elegida, setElegida] = useState<'opciones' | 'celular' | 'fotos'>(demoCelular ? 'celular' : demoCamara || demoFotos || rechazada ? 'fotos' : 'opciones');
  const [fotos, setFotos] = useState<Partial<Record<Captura, string>>>(() =>
    demoFotos
      ? { frente: GUARDADA, respaldo: GUARDADA, selfie: GUARDADA }
      : mala
        ? Object.fromEntries(CAPTURAS.filter((c) => c.id !== mala).map((c) => [c.id, GUARDADA]))
        : demoCelular === 'conectado'
          ? { frente: GUARDADA, respaldo: GUARDADA }
          : demoCelular === 'frente'
            ? { frente: GUARDADA }
            : {},
  );
  const [autoriza, setAutoriza] = useState(false);
  const [visor, setVisor] = useState<ModoCamara | null>(demoCamara ? 'frente' : null);
  const [persona, setPersona] = useState(params.get('dialogo') === 'persona');
  const [pidiendo, setPidiendo] = useState<'no' | 'si' | 'error'>('no');
  const [envio, setEnvio] = useState<{ estado: 'nada' | 'enviando' | 'error'; pct: number }>({ estado: demoFotos === 'error' ? 'error' : 'nada', pct: 0 });
  const [enviadasEn, setEnviadasEn] = useState<Date | null>(null);
  const [vence, setVence] = useState(() => (demoCelular === 'vencido' ? 0 : 600));
  const { mostrar, aviso } = useAviso();
  // Cuánto se guardan las fotos (`identidad_ganador_retencion_meses`), de los parámetros.
  const retencion = useParametros()?.textos.retencionIdentidad;

  const completas = CAPTURAS.every((c) => fotos[c.id]);
  const pantalla = enCelular || (elegida === 'celular' && completas) ? 'fotos' : elegida;
  const conectado = demoCelular === 'conectado' || demoCelular === 'frente';

  // El QR de un solo uso, que sigue sin entrar de nuevo, está diseñado y le falta el servidor: solo se ve en revisión.
  useEffect(() => {
    if (pantalla !== 'celular' || !demoCelular || conectado || vence <= 0) return;
    const t = window.setTimeout(() => setVence((s) => s - 1), 1000);
    return () => window.clearTimeout(t);
  }, [pantalla, demoCelular, conectado, vence]);

  const enviar = async () => {
    setEnvio({ estado: 'enviando', pct: 0 });
    for (const pct of [20, 40, 60, 80]) {
      await new Promise((r) => window.setTimeout(r, 180));
      setEnvio({ estado: 'enviando', pct });
    }
    try {
      const nuevo = await repo.enviarVerificacion(boleto.id, { cedula: [fotos.frente ?? '', fotos.respaldo ?? ''], selfie: fotos.selfie ?? '' });
      setEnviadasEn(new Date());
      setEnvio({ estado: 'nada', pct: 100 });
      if (params.get('reclamo')) router.replace(`${base}/identidad`);
      poner({ actual: datos.actual, reclamo: nuevo });
    } catch {
      setEnvio({ estado: 'error', pct: 0 });
    }
  };

  /** Sin datos biométricos: la cédula se muestra el día de la entrega. */
  const verificarEnPersona = async () => {
    setPidiendo('si');
    try {
      const nuevo = await repo.enviarVerificacion(boleto.id, { cedula: [], selfie: '' }, { biometriaAutorizada: false });
      setPersona(false);
      setPidiendo('no');
      if (params.get('reclamo')) router.replace(`${base}/identidad`);
      poner({ actual: datos.actual, reclamo: nuevo });
    } catch {
      setPidiendo('error');
    }
  };

  if (estado === 'en_revision')
    return (
      <Pagina className="cw-llena">
        <EstadoCentrado
          icono="reloj"
          titulo="Recibimos tus fotos"
          texto={`Las revisamos en menos de 24 horas. Te avisamos por notificación y a ${comprador?.correo ?? 'tu correo'}.`}
          acciones={
            <Link className="cl-btn" href={base}>
              Volver a mi premio
            </Link>
          }
        >
          {enviadasEn && (
            <p className="cw-verifica__enviadas">
              Enviadas el {fecha(enviadasEn)} · {hora(enviadasEn)}
            </p>
          )}
        </EstadoCentrado>
      </Pagina>
    );

  if (estado === 'hecho' && reclamo.modalidadIdentidad === 'en_persona')
    return (
      <Pagina className="cw-llena">
        <EstadoCentrado
          icono="cedula"
          titulo="Te verificas en persona"
          texto={conPunto(`Lleva tu cédula original y tu boleto el día de la entrega. Ya puedes acordarla con ${rifador.nombre}`)}
          acciones={
            <Link className="cl-btn" href={`${base}/entrega`}>
              Coordinar la entrega
            </Link>
          }
        />
      </Pagina>
    );

  if (estado === 'hecho')
    return (
      <Pagina className="cw-llena">
        <div className="cw-estado" role="status">
          <InsigniaVerificado tamano={40} decorativo className="cw-verifica__insignia" />
          <h1 className="cw-estado__titulo">Sí, eres tú</h1>
          <p className="cw-estado__texto cw-verifica__lista">{conPunto(`Tu identidad quedó verificada. Ya puedes acordar la entrega con ${rifador.nombre}`)}</p>
          <div className="cw-estado__acciones">
            <Link className="cl-btn" href={`${base}/entrega`}>
              Coordinar la entrega
            </Link>
          </div>
        </div>
      </Pagina>
    );

  const enviando = envio.estado === 'enviando';
  const repetir = mala && !fotos[mala];
  const faltan = [...CAPTURAS.filter((c) => !fotos[c.id]).map((c) => c.falta), ...(autoriza ? [] : ['autorización'])];
  const listo = faltan.length === 0;
  const textoFaltan = faltan.length > 1 ? `${faltan.slice(0, -1).join(', ')} y ${faltan[faltan.length - 1]}` : faltan[0];
  const guardado = `Guardamos tus fotos cifradas y las borramos ${retencion ? `${retencion} ` : ''}después de entregado el premio.`;
  const equipo = enTableta ? 'esta tableta' : 'este computador';
  const enlace = typeof window === 'undefined' ? '' : `${window.location.origin}${base}/identidad`;
  const copiarEnlace = async () => {
    const bien = await copiarTexto(enlace);
    mostrar(bien ? 'Copiamos el enlace.' : 'No pudimos copiar el enlace. Escanea el código.', bien ? 'copiar' : 'alerta');
  };
  const usarCamara = () => {
    setElegida('fotos');
    setVisor(CAPTURAS.find((c) => !fotos[c.id])?.id ?? null);
  };

  const migas = <Migas pasos={[{ texto: 'Boletos', href: '/boletos' }, { texto: premioDe(rifa), href: base }, { texto: 'Tu identidad' }]} />;
  const datosTitular = <Titular numero={boleto.numero} comprador={comprador} titular={boleto.titular} premio={rifa.nombre} boletoId={boleto.id} consejos={!completas} />;
  const enPersona = (
    <button type="button" className="cw-enlace" disabled={enviando} onClick={() => setPersona(true)}>
      Prefiero verificarme en persona
    </button>
  );
  const tarjetas = (conCamara: boolean) => (
    <ul className="cw-capturas" aria-label="Tus fotos">
      {CAPTURAS.map((c) => {
        const foto = fotos[c.id];
        const falla = c.id === mala && !foto;
        return (
          <li key={c.id} className={falla ? 'is-mala' : foto ? 'is-lista' : undefined}>
            <div className="cw-captura__foto">
              {foto && foto !== GUARDADA ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={foto} alt={`Tu foto: ${c.titulo}`} />
              ) : (
                <Icono nombre={falla ? 'alerta' : c.icono} tam={48} />
              )}
            </div>
            <h2>{c.titulo}</h2>
            <div className="cw-captura__pie">
              <span>{falla ? 'Salió borrosa' : foto ? 'Lista' : c.texto}</span>
              {(foto || falla) && (
                <button
                  type="button"
                  className="cw-enlace"
                  disabled={enviando}
                  aria-label={`Repetir: ${c.titulo}`}
                  onClick={() => {
                    setFotos((f) => ({ ...f, [c.id]: undefined }));
                    if (conCamara) setVisor(c.id);
                  }}
                >
                  Repetir
                </button>
              )}
              {!foto && !falla && conCamara && (
                <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" aria-label={`${c.boton}: ${c.titulo}`} onClick={() => setVisor(c.id)}>
                  {c.boton}
                </button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );

  return (
    <>
      <Pagina className="cw-verifica">
        {migas}
        {pantalla === 'opciones' && (
          <Columnas ancho={320} className="cw-verifica__columnas" etiquetaLateral="A nombre de quién está el boleto" lateral={datosTitular}>
            <Encabezado titulo="¿Cómo quieres tomar las fotos?" apoyo="Son dos fotos de tu cédula y una selfie. Toma menos de 2 minutos y revisamos en menos de 24 horas." />
            <div className="cw-verifica__opciones">
              <section className="cl-bloque--menta">
                <div className="cw-verifica__opcion">
                  <Cuadro icono="celular" tono="negro" />
                  <Etiqueta tono="activa">Recomendado</Etiqueta>
                </div>
                <h2>Con mi celular</h2>
                <p>Escaneas un código y las tomas con la cámara del celular. Salen más claras.</p>
                <button type="button" className="cl-btn cl-btn--bloque" onClick={() => setElegida('celular')}>
                  Continuar en el celular
                  <Icono nombre="adelante" />
                </button>
              </section>
              <section>
                <div className="cw-verifica__opcion">
                  <Cuadro icono="camara" />
                </div>
                <h2>Con {equipo}</h2>
                <p>Usas la cámara de este equipo. Necesitas buena luz y la cédula a la mano.</p>
                <button type="button" className="cl-btn cl-btn--secundario cl-btn--bloque" onClick={usarCamara}>
                  Usar la cámara
                </button>
              </section>
            </div>
            <div className="cw-enlaces cw-verifica__enlaces">{enPersona}</div>
            <p className="cw-apoyo">{guardado}</p>
          </Columnas>
        )}

        {pantalla === 'celular' && !demoCelular && (
          <div className="cw-verifica__celular">
            <Tarjeta className="cw-verifica__qr">
              <QrEnlace enlace={enlace} etiqueta="Código QR para seguir en el celular" />
            </Tarjeta>
            <div>
              <Encabezado titulo="Escanea el código con tu celular" apoyo="Se abre esta misma página. Ingresa allá con tu cuenta y toma las fotos." />
              <Tarjeta className="cw-verifica__guia">
                <Historia
                  etiqueta="Cómo seguir en el celular"
                  pasos={[
                    { titulo: 'Escanea el código', texto: 'Con la cámara del celular', estado: 'actual' },
                    { titulo: 'Ingresa con tu cuenta', texto: 'Al entrar allá, tu cuenta se cierra aquí', estado: 'pendiente' },
                    { titulo: 'Toma las dos fotos y la selfie', texto: 'Te avisamos cuando las revisemos', estado: 'pendiente' },
                  ]}
                />
              </Tarjeta>
              <Tarjeta className="cw-verifica__sms">
                <Cuadro icono="copiar" />
                <div>
                  <h2>¿No puedes escanearlo?</h2>
                  <p>Copia el enlace y ábrelo en tu celular.</p>
                </div>
                <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" onClick={() => void copiarEnlace()}>
                  Copiar el enlace
                </button>
              </Tarjeta>
              <div className="cw-enlaces cw-verifica__enlaces">
                <button type="button" className="cw-enlace" onClick={usarCamara}>
                  Usar la cámara de {equipo}
                </button>
                {enPersona}
              </div>
            </div>
          </div>
        )}

        {pantalla === 'celular' && demoCelular && (
          <div className="cw-verifica__celular">
            <Tarjeta className={`cw-verifica__qr${conectado ? ' is-conectado' : ''}`}>
              {vence > 0 ? (
                <QrMarcador etiqueta="Código QR para seguir en el celular" />
              ) : (
                <p className="cw-verifica__vencido">Este código venció</p>
              )}
              {conectado ? (
                <div role="status">
                  <p className="cw-verifica__vence">Celular conectado</p>
                  <p className="cw-apoyo">Sigue los pasos en la pantalla del celular.</p>
                </div>
              ) : (
                <>
                  {vence > 0 && (
                    <p className="cw-verifica__vence">
                      Vence en {String(Math.floor(vence / 60)).padStart(2, '0')}:{String(vence % 60).padStart(2, '0')}
                    </p>
                  )}
                  <button type="button" className={vence > 0 ? 'cw-enlace' : 'cl-btn'} onClick={() => setVence(600)}>
                    Generar otro código
                  </button>
                </>
              )}
            </Tarjeta>
            <div>
              <Encabezado
                titulo={conectado ? 'Tu celular está conectado' : 'Escanea el código con tu celular'}
                apoyo={conectado ? 'No cierres esta página. Aquí ves cada foto apenas llega.' : 'Se abre directo en la cámara. No tienes que volver a ingresar.'}
              />
              <Tarjeta className="cw-verifica__guia">
                <Historia
                  etiqueta="Cómo seguir en el celular"
                  pasos={[
                    { titulo: 'Escanea el código', texto: 'Con la cámara del celular', estado: conectado ? 'hecho' : 'actual' },
                    {
                      titulo: 'Toma las dos fotos y la selfie',
                      texto: conectado ? `${CAPTURAS.filter((c) => fotos[c.id]).length} de 3 fotos recibidas` : 'El celular te va guiando',
                      estado: conectado ? 'actual' : 'pendiente',
                    },
                    { titulo: 'Vuelve a esta página', texto: 'Se actualiza sola', estado: 'pendiente' },
                  ]}
                />
              </Tarjeta>
              {conectado ? (
                tarjetas(false)
              ) : (
                <Tarjeta className="cw-verifica__sms">
                  <Cuadro icono="mensajes" />
                  <div>
                    <h2>¿No puedes escanearlo?</h2>
                    <p>Te enviamos el enlace por SMS al {comprador?.celular}.</p>
                  </div>
                  <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" onClick={() => mostrar(`Te enviamos el enlace al ${comprador?.celular ?? ''}`, 'enviar')}>
                    Enviar el enlace
                  </button>
                </Tarjeta>
              )}
              <div className="cw-enlaces cw-verifica__enlaces">
                <button type="button" className="cw-enlace" onClick={usarCamara}>
                  Usar la cámara de {equipo}
                </button>
                {enPersona}
              </div>
            </div>
          </div>
        )}

        {pantalla === 'fotos' && (
          <Columnas ancho={320} className="cw-verifica__columnas" etiquetaLateral="A nombre de quién está el boleto" lateral={datosTitular}>
            <Encabezado
              titulo={mala ? 'Falta una foto clara' : rechazada ? 'No pudimos verificarte' : 'Dos fotos de tu cédula y una selfie'}
              apoyo={
                mala
                  ? `${rechazo ? conPunto(rechazo.motivo) : 'El respaldo de tu cédula salió borroso y no se leen los datos.'} Repite solo esa foto; las demás quedaron guardadas.`
                  : rechazada
                    ? `${conPunto(rechazo?.motivo ?? '')} Toma las fotos de nuevo, o abre un reclamo si los datos del boleto están mal.`
                  : 'Toma menos de 2 minutos. Revisamos en menos de 24 horas.'
              }
            />
            {tarjetas(true)}
            {enviando && (
              <Tarjeta className="cw-verifica__enviando">
                <div>
                  <b>Enviando tus fotos</b>
                  <b>{envio.pct} %</b>
                </div>
                <progress max={100} value={envio.pct} aria-label="Enviando tus fotos" />
                <p className="cw-apoyo">No cierres esta página hasta que termine.</p>
              </Tarjeta>
            )}
            {envio.estado === 'error' && (
              <Franja icono="alerta" tono="ambar" className="cw-verifica__error">
                No pudimos enviar tus fotos. Revisa tu conexión: tus fotos siguen aquí.
              </Franja>
            )}
            <div className="cw-verifica__autoriza">
              <Casilla marcada={autoriza} alCambiar={setAutoriza} deshabilitado={enviando}>
                Autorizo a Clover a tratar mis datos biométricos (las fotos de mi rostro y de mi cédula) solo para verificar que soy la persona ganadora. Sé que son
                datos sensibles y que no tengo obligación de autorizarlo.
              </Casilla>
              <div className="cw-enlaces">
                <Link className="cw-enlace" href="/perfil/cuenta#datos">
                  Leer la política de datos
                </Link>
                {enPersona}
              </div>
            </div>
            {repetir ? (
              <button type="button" className="cl-btn cl-btn--bloque" onClick={() => setVisor(mala)}>
                Repetir la foto
              </button>
            ) : (
              <button type="button" className="cl-btn cl-btn--bloque" disabled={!listo || enviando} onClick={() => void enviar()} aria-describedby={listo ? undefined : 'faltan-c13'}>
                {enviando ? 'Enviando…' : envio.estado === 'error' ? 'Enviar de nuevo' : 'Enviar'}
              </button>
            )}
            <div className="cw-verifica__notas">
              {!listo && !repetir && <p id="faltan-c13">{faltan.length === 1 ? 'Falta: ' : 'Faltan: '}{textoFaltan}.</p>}
              {rechazada && <p>{rechazo?.contactoPersona ? 'Alguien del equipo de Clover te escribe para ayudarte.' : 'Si vuelve a fallar, alguien del equipo de Clover te escribe para ayudarte.'}</p>}
              <p>{guardado}</p>
            </div>
          </Columnas>
        )}
      </Pagina>

      <VisorCamara
        abierto={visor !== null}
        modo={visor ?? 'frente'}
        cuenta={visor === 'frente' ? 'Foto 1 de 3' : visor === 'respaldo' ? 'Foto 2 de 3' : undefined}
        alCerrar={() => setVisor(null)}
        textoSalida={enCelular || visor === 'selfie' ? 'Lo hago en persona' : 'Seguir en el celular'}
        alSalida={() => {
          if (enCelular || visor === 'selfie') setPersona(true);
          else setElegida('celular');
          setVisor(null);
        }}
        alCapturar={(foto) => {
          if (!visor || visor === 'qr') return;
          const nuevas = { ...fotos, [visor]: foto };
          setFotos(nuevas);
          // De una foto pasa a la siguiente que falte.
          setVisor(CAPTURAS.find((c) => !nuevas[c.id])?.id ?? null);
        }}
      />

      <Dialogo
        abierto={persona}
        alCerrar={() => setPersona(false)}
        titulo="También en persona"
        className="cw-dialogo--460 cw-verifica__persona"
        pie={
          <>
            <button type="button" className="cl-btn cl-btn--secundario" onClick={() => setPersona(false)}>
              Volver
            </button>
            <button type="button" className="cl-btn" disabled={pidiendo === 'si'} onClick={() => void verificarEnPersona()}>
              {pidiendo === 'si' ? 'Un momento…' : 'Verificarme en persona'}
            </button>
          </>
        }
      >
        <p>Llevas tu cédula original y tu boleto el día de la entrega, y así no usamos tus datos biométricos. Coordinarla puede tardar un poco más.</p>
        {pidiendo === 'error' && (
          <Franja icono="alerta" tono="ambar">
            No pudimos guardarlo. Revisa tu conexión e intenta de nuevo.
          </Franja>
        )}
      </Dialogo>
      {aviso}
    </>
  );
}

function Titular({ numero, comprador, titular, premio, boletoId, consejos }: { numero: string; comprador: Comprador | null; titular: string; premio: string; boletoId: string; consejos: boolean }) {
  return (
    <>
      <Tarjeta className="cw-verifica__titular">
        <p className="cw-verifica__rotulo">Boleto ganador</p>
        <p className="cw-verifica__numero">{numero}</p>
        <Filas
          datos={[
            ['Titular', comprador ? `${comprador.nombre} ${comprador.apellido}` : titular],
            comprador?.documentoTerminaEn && ['Documento', `C.C. *${comprador.documentoTerminaEn}`],
            ['Premio', premio],
          ]}
        />
      </Tarjeta>
      <p className="cw-apoyo cw-verifica__coincide">
        Tu cédula debe coincidir con estos datos. Si no coincide, <Link href={enlaceReclamoPremio(boletoId)}>abre un reclamo</Link> antes de seguir.
      </p>
      {consejos && (
        <section className="cw-verifica__consejos">
          <h2>Para que salgan bien</h2>
          <ul>
            <li>Usa tu cédula original, no fotocopias ni fotos de otra pantalla.</li>
            <li>Busca buena luz y evita el flash y los reflejos.</li>
            <li>Que se vean las cuatro esquinas de la cédula.</li>
            <li>Para la selfie, el rostro descubierto, sin gafas oscuras ni gorra.</li>
          </ul>
        </section>
      )}
    </>
  );
}
