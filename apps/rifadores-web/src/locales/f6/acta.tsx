'use client';

/**
 * El acta de entrega (Acta, ActaFotos, ActaFirmas, ActaDeclaracion y sus diálogos): permisos, fotos, firmas y declaraciones.
 * Nada bloquea el paso siguiente; al registrar se dice qué falta y a dónde ir. Las fotos van como imagen y los documentos
 * solo en PDF (`validarArchivo`); el plazo de la declaración sale de `reglas.plazoDeclaracionDiasHabiles`.
 */
import { useCallback, useState } from 'react';
import { Boton, Campo, Casilla, Entrada, Icono, QrMarcador } from '@clover/ui-web';
import type { NombreIcono } from '@clover/tokens/iconos';
import { ErrorRepositorio } from '@clover/datos-rifadores';
import { AvisoFlotante, Dialogo, useCelular } from '@/locales/kit';
import { EnlaceSalida, MarcoPasos } from '@/locales/marcos';
import { DialogoFirma, DialogoFoto, FilaFoto, SubirPdf, TarjetaFirma, type Borrador, type ClaveFirma, type ClaveFoto } from './acta-piezas';
import { Datos, Fila, Filas } from './piezas-sorteo';
import { ActaCelular } from './celular/acta';

export const PASOS_ACTA = ['Permisos', 'Fotos', 'Firmas', 'Declaraciones'] as const;

/** Lo que dice el acta: sale de la rifa, el resultado y la cita. */
export interface TextosActa {
  /** Primer nombre de quien ganó. */
  corto: string;
  ganador: string;
  documento?: string | undefined;
  entrega: string;
  empresa: string;
  nit: string;
  /** «la moto», «el premio». */
  premioCorto: string;
  premio: string;
  vehiculo: boolean;
  serial?: string | undefined;
  rifaId: string;
  nivel: string;
  fecha: string;
  ciudad: string;
  plazo: string;
}

export type FaltaActa = 'premio' | 'tarjeta' | 'entrega' | 'recibe' | 'codigo' | 'declaro';

/** Lo que solo pide el servidor: el código de quien ganó, su cédula original y los documentos en PDF. */
export interface ActaServidor {
  pideCodigo: boolean;
  /** La tarjeta de propiedad o la factura no siempre hace falta. */
  exigePapel: boolean;
  /** Quien ganó ya subió su declaración desde su cuenta. */
  declaracionLista: boolean;
}

export function faltantes(b: Borrador, pideCodigo = false, exigePapel = true): FaltaActa[] {
  return [
    ...(b.fotos.premio ? [] : ['premio' as const]),
    ...(b.fotos.tarjeta || !exigePapel ? [] : ['tarjeta' as const]),
    ...(b.firmas.entrega ? [] : ['entrega' as const]),
    ...(b.firmas.recibe ? [] : ['recibe' as const]),
    ...(!pideCodigo || b.codigo?.trim() ? [] : ['codigo' as const]),
    ...(b.declaro ? [] : ['declaro' as const]),
  ];
}

const LUGAR: Record<FaltaActa, { paso: number; icono: NombreIcono }> = {
  premio: { paso: 1, icono: 'camara' },
  tarjeta: { paso: 1, icono: 'camara' },
  entrega: { paso: 2, icono: 'editar' },
  recibe: { paso: 2, icono: 'editar' },
  codigo: { paso: 3, icono: 'candado' },
  declaro: { paso: 3, icono: 'documento' },
};

export const papelTexto = (t: TextosActa) => (t.vehiculo ? 'Tarjeta de propiedad' : 'Factura o documento del premio');

/** «Yo, Andrés Gómez, en nombre de…»: también va en el PDF. */
export function textoDeclaracion(t: TextosActa): string {
  const quien = [t.entrega, t.entrega === t.empresa ? '' : `en nombre de ${t.empresa}`, t.nit].filter(Boolean).join(', ');
  return `Yo, ${quien}, declaro que el ${t.fecha} entregué a ${t.ganador}${t.documento ? `, ${t.documento}` : ''}, el premio ${t.premio} de la rifa ${t.rifaId}, nuevo y a su nombre, y que los datos de esta acta son ciertos.`;
}

export function Acta({
  t,
  b,
  cambiar,
  pasoInicial = 0,
  intentoInicial = false,
  servidor,
  alSalir,
  alRegistrar,
}: {
  t: TextosActa;
  b: Borrador;
  cambiar: (c: Partial<Borrador> | ((x: Borrador) => Partial<Borrador>)) => void;
  pasoInicial?: number;
  /** Ya se intentó registrar: se señala lo que falta. */
  intentoInicial?: boolean;
  servidor?: ActaServidor | undefined;
  alSalir: () => void;
  /** Lanza si no se pudo registrar. */
  alRegistrar: () => Promise<void>;
}) {
  const celular = useCelular();
  const [paso, setPaso] = useState(pasoInicial);
  const [intento, setIntento] = useState(intentoInicial);
  const [foto, setFoto] = useState<ClaveFoto | null>(null);
  const [firma, setFirma] = useState<ClaveFirma | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState('');
  const cerrarFoto = useCallback(() => setFoto(null), []);
  const cerrarFirma = useCallback(() => setFirma(null), []);
  const cerrarConfirmar = useCallback(() => setConfirmar(false), []);

  const pideCodigo = !!servidor?.pideCodigo;
  const exigePapel = servidor?.exigePapel ?? true;
  const faltan = intento ? faltantes(b, pideCodigo, exigePapel) : [];
  const lejos = faltan.find((f) => LUGAR[f].paso < 3);
  const ir = (n: number) => {
    setPaso(n);
    window.scrollTo?.(0, 0);
  };
  const atras = () => (paso === 0 ? alSalir() : ir(paso - 1));

  const TEXTO: Record<FaltaActa, string> = {
    premio: 'La foto del premio',
    tarjeta: t.vehiculo ? 'La foto de la tarjeta de propiedad' : 'El documento del premio',
    entrega: `La firma de ${t.entrega.split(' ')[0] ?? t.entrega}`,
    recibe: `La firma de ${t.corto}`,
    codigo: `El código de ${t.corto}`,
    declaro: 'Aceptar la declaración',
  };
  const FOTOS: Record<ClaveFoto, { titulo: string; apoyo: string; ayuda: string; icono: NombreIcono }> = {
    premio: { titulo: 'El premio', apoyo: t.vehiculo ? 'Completo, con la placa visible' : 'Completo y con buena luz', ayuda: `Que se vea ${t.premioCorto} por completo y con buena luz.`, icono: 'imagen' },
    ganador: { titulo: `${t.corto} con el premio`, apoyo: 'Dio permiso', ayuda: `Que se vean ${t.corto} y ${t.premioCorto}, con buena luz y sin otras personas.`, icono: 'imagen' },
    tarjeta: { titulo: papelTexto(t), apoyo: servidor ? (exigePapel ? 'En PDF' : 'En PDF, si lo tienes') : 'Foto o PDF', ayuda: `${t.vehiculo ? 'O el trámite de matrícula. ' : ''}Que se alcance a leer el nombre de ${t.corto}.`, icono: 'documento' },
  };
  const claves: ClaveFoto[] = b.permisoFotos ? ['premio', 'ganador', 'tarjeta'] : ['premio', 'tarjeta'];
  const listas = claves.filter((k) => b.fotos[k]).length;
  const actual = foto ? FOTOS[foto] : null;

  const registrar = async () => {
    setEnviando(true);
    try {
      await alRegistrar();
    } catch (e) {
      setFallo(servidor && e instanceof ErrorRepositorio && e.codigo !== 'red' ? e.message : 'No pudimos registrar la entrega. Tus datos siguen aquí.');
      setConfirmar(false);
      setEnviando(false);
    }
  };

  const principal =
    paso < 3 ? (
      <Boton variante="compra" onClick={() => ir(paso + 1)}>
        {paso === 0 ? 'Seguir con las fotos' : paso === 1 ? 'Seguir con las firmas' : 'Seguir'}
      </Boton>
    ) : lejos ? (
      <Boton onClick={() => ir(LUGAR[lejos].paso)}>Ver lo que falta</Boton>
    ) : (
      <Boton
        variante="compra"
        onClick={() => {
          setIntento(true);
          setFallo('');
          if (faltantes(b, pideCodigo, exigePapel).length === 0) setConfirmar(true);
          else window.scrollTo?.(0, 0);
        }}
      >
        Registrar la entrega
      </Boton>
    );

  if (celular)
    return (
      <ActaCelular
        t={t}
        b={b}
        cambiar={cambiar}
        servidor={servidor}
        paso={paso}
        ir={ir}
        faltan={faltan}
        lugar={LUGAR}
        nombreFalta={{ ...TEXTO, ...(servidor && t.vehiculo ? { tarjeta: 'La tarjeta de propiedad' } : {}) }}
        principal={principal}
        atras={atras}
        alSalir={alSalir}
        firmando={firma}
        setFirmando={setFirma}
        confirmar={confirmar}
        cerrarConfirmar={cerrarConfirmar}
        enviando={enviando}
        registrar={() => void registrar()}
        fallo={fallo}
        quitarFallo={() => setFallo('')}
      />
    );

  return (
    <MarcoPasos
      pasos={PASOS_ACTA.map((nombre) => ({ nombre, href: '#contenido' }))}
      actual={paso + 1}
      alIr={(n) => ir(n - 1)}
      inicio={{ href: `/rifas/${encodeURIComponent(t.rifaId)}`, etiqueta: 'Clover, ir a la rifa' }}
      atras={{ etiqueta: 'Atrás', alPresionar: atras }}
      nota={
        b.guardado ? (
          <>
            <Icono nombre="check" tamano={16} /> Guardado {b.guardado}
          </>
        ) : null
      }
      salida={<EnlaceSalida alPresionar={alSalir}>Guardar y salir</EnlaceSalida>}
      // Con el servidor el borrador vive en este navegador: todavía no se puede seguir en otro equipo.
      lateral={servidor ? undefined : (
        <section className="rw-tarjeta rw-celu" aria-label="Sigue en tu celular">
          <h2>Sigue en tu celular</h2>
          <p className="rw-nota">Escanea el código para tomar las fotos y firmar allá mismo. Lo que ya llenaste no se pierde.</p>
          <div className="rw-codigo-qr">
            <QrMarcador etiqueta="Código para seguir el acta en tu celular" />
          </div>
        </section>
      )}
      etiquetaLateral="Seguir en el celular"
      className="rw-acta"
      capas={
        <>
          {actual && foto ? (
            <DialogoFoto
              abierto
              alCerrar={cerrarFoto}
              titulo={actual.titulo}
              ayuda={actual.ayuda}
              propositos={foto === 'tarjeta' ? (servidor ? ['acta_entrega'] : ['foto_entrega', 'acta_entrega']) : ['foto_entrega']}
              foto={b.fotos[foto]}
              alCambiar={(a) =>
                cambiar((x) => ({ fotos: { ...x.fotos, [foto]: a } }))
              }
            />
          ) : null}
          {firma ? (
            <DialogoFirma
              abierto
              alCerrar={cerrarFirma}
              nombre={firma === 'entrega' ? t.entrega : t.ganador}
              conCodigo={firma === 'recibe'}
              alGuardar={(f) => cambiar((x) => ({ firmas: { ...x.firmas, [firma]: f } }))}
            />
          ) : null}
          <Dialogo
            abierto={confirmar}
            alCerrar={cerrarConfirmar}
            titulo="¿Registrar la entrega?"
            pie={
              <>
                <Boton variante="secundario" onClick={cerrarConfirmar}>
                  Revisar otra vez
                </Boton>
                <Boton variante="compra" cargando={enviando} onClick={() => void registrar()}>
                  Registrar la entrega
                </Boton>
              </>
            }
          >
            <p>Después no podrás cambiar el acta. Clover la revisa.</p>
          </Dialogo>
          {fallo ? (
            <AvisoFlotante
              icono="alerta"
              texto={fallo}
              alCerrar={() => setFallo('')}
              accion={{ etiqueta: 'Reintentar', alPresionar: () => setConfirmar(true) }}
            />
          ) : null}
        </>
      }
    >
      {paso === 0 ? (
        <>
          <h1>Permisos de {t.corto}</h1>
          <p className="rw-acta__apoyo">Pídele permiso antes de tomar las fotos. Puede decir que no.</p>
          <div className="rw-acta__casillas">
            <Casilla
              marcada={b.permisoFotos}
              alCambiar={(v) =>
                cambiar((x) => {
                  // Sin permiso no queda ninguna foto de la persona, ni se publica nada.
                  return { permisoFotos: v, ...(v ? {} : { permisoPerfil: false, fotos: { ...x.fotos, ganador: undefined } }) };
                })
              }
            >
              {t.corto} dio permiso para tomar fotos de la entrega.
            </Casilla>
            <Casilla marcada={b.permisoPerfil} deshabilitado={!b.permisoFotos} alCambiar={(v) => cambiar({ permisoPerfil: v })}>
              {t.corto} dio permiso para que salgan en mi perfil de Clover.
            </Casilla>
          </div>
          <Datos
            className="rw-filas"
            filas={[
              { concepto: 'Premio', valor: t.premio },
              ...(t.serial ? [{ concepto: t.vehiculo ? 'Chasis' : 'Serial', valor: t.serial }] : []),
              { concepto: 'Rifa', valor: t.rifaId, apoyo: t.nivel },
              { concepto: 'Entrega', valor: [t.fecha, t.ciudad].filter(Boolean).join(' · ') },
            ]}
          />
        </>
      ) : null}

      {paso === 1 ? (
        <>
          <h1>Fotos de la entrega</h1>
          <div className="rw-filas rw-aire-16">
            {claves.map((k) => (
              <FilaFoto
                key={k}
                titulo={FOTOS[k].titulo}
                apoyo={FOTOS[k].apoyo}
                icono={FOTOS[k].icono}
                foto={b.fotos[k]}
                error={k !== 'ganador' && faltan.includes(k) ? (k === 'premio' ? 'Agrega la foto del premio.' : t.vehiculo ? 'Agrega la tarjeta de propiedad o el trámite de matrícula.' : 'Agrega la factura o el documento.') : undefined}
                alAbrir={() => setFoto(k)}
              />
            ))}
          </div>
          <p className="rw-nota rw-aire-12" role="status">
            {listas} de {claves.length} fotos listas{b.permisoFotos ? '' : `. ${t.corto} no ha dado permiso para salir en las fotos`}
          </p>
        </>
      ) : null}

      {paso === 2 ? (
        <>
          <h1>Firmas</h1>
          <p className="rw-acta__apoyo">Cada quien firma aquí o en el celular.</p>
          <TarjetaFirma
            nombre={t.entrega}
            papel={t.entrega === t.empresa ? 'Entrega el premio' : `En nombre de ${t.empresa}`}
            firma={b.firmas.entrega}
            fecha={t.fecha}
            error={faltan.includes('entrega') ? 'Falta esta firma.' : undefined}
            alFirmar={() => setFirma('entrega')}
          />
          <TarjetaFirma nombre={t.ganador} papel="Recibe el premio" firma={b.firmas.recibe} fecha={t.fecha} error={faltan.includes('recibe') ? 'Falta esta firma.' : undefined} alFirmar={() => setFirma('recibe')} />
        </>
      ) : null}

      {paso === 3 ? (
        <>
          {faltan.length ? (
            <section className="rw-filas rw-faltan" role="alert" aria-label="Lo que falta">
              <h2>{faltan.length === 1 ? 'Te falta 1 cosa' : `Te faltan ${faltan.length} cosas`}</h2>
              {faltan.map((f) =>
                LUGAR[f].paso === 3 ? <Fila key={f} icono={LUGAR[f].icono} titulo={TEXTO[f]} /> : <Fila key={f} icono={LUGAR[f].icono} titulo={TEXTO[f]} alPresionar={() => ir(LUGAR[f].paso)} />,
              )}
            </section>
          ) : null}
          <h1>Declaraciones</h1>
          <p className="rw-acta__declaracion">{textoDeclaracion(t)}</p>
          <Casilla marcada={b.declaro} alCambiar={(v) => cambiar({ declaro: v })} {...(faltan.includes('declaro') ? { error: 'Marca la casilla para registrar la entrega.' } : {})}>
            Leí la declaración y la firmo{t.entrega === t.empresa ? '' : ` en nombre de ${t.empresa}`}
          </Casilla>
          {servidor ? (
            <section className="rw-form rw-aire-28" aria-label={`Lo que confirma ${t.corto}`}>
              {pideCodigo ? (
                <Campo etiqueta={`Código de ${t.corto}`} ayuda={`${t.corto} lo pide en su boleto ganador. Que te lo dicte cuando reciba el premio.`} {...(faltan.includes('codigo') ? { error: 'Escribe el código.' } : {})}>
                  <Entrada valor={b.codigo ?? ''} alCambiar={(codigo) => cambiar({ codigo: codigo.toUpperCase() })} autoComplete="off" />
                </Campo>
              ) : null}
              <Casilla marcada={!!b.cedulaVista} alCambiar={(v) => cambiar({ cedulaVista: v })}>
                Vi la cédula original de {t.corto}
              </Casilla>
            </section>
          ) : null}
          <section className="rw-aire-28" aria-label={`Declaración de ${t.corto}`}>
            <h2 className="rw-acta__h2">Declaración de {t.corto}</h2>
            <p className="rw-nota">
              {servidor?.declaracionLista ? `${t.corto} ya la firmó y la subió.` : `${t.corto} dice que recibió el premio.${t.plazo ? ` Puedes subirla después, ${t.plazo}.` : ' Puedes subirla después.'}`}
            </p>
            {servidor?.declaracionLista ? null : <SubirPdf etiqueta={`Declaración de ${t.corto} en PDF`} proposito="declaracion_jurada" archivo={b.declaracionGanador} alCambiar={(a) => cambiar({ declaracionGanador: a })} />}
          </section>
        </>
      ) : null}

      <div className="rw-acta__pie rw-fija">
        <Boton variante="secundario" onClick={atras}>
          Atrás
        </Boton>
        {principal}
      </div>
    </MarcoPasos>
  );
}

/** Lo que quedó en el acta: fotos, firmas y declaraciones, solo para leer. */
export function DialogoActa({ abierto, alCerrar, t, b, declaraciones }: { abierto: boolean; alCerrar: () => void; t: TextosActa; b: Borrador; declaraciones: { concepto: string; valor: string }[] }) {
  const fotos: { k: ClaveFoto; titulo: string; icono: NombreIcono }[] = [
    { k: 'premio', titulo: 'El premio', icono: 'imagen' },
    { k: 'ganador', titulo: `${t.corto} con el premio`, icono: 'usuarios' },
    { k: 'tarjeta', titulo: papelTexto(t), icono: 'documento' },
  ];
  return (
    <Dialogo abierto={abierto} alCerrar={alCerrar} titulo="Fotos y firmas" ancho={680}>
      <ul className="rw-acta__fotos">
        {fotos
          .filter((f) => b.fotos[f.k])
          .map((f) => (
            <li key={f.k}>
              <span>
                {b.fotos[f.k]?.mini ? (
                  // eslint-disable-next-line @next/next/no-img-element -- miniatura local en data:
                  <img src={b.fotos[f.k]?.mini} alt="" />
                ) : (
                  <Icono nombre={f.icono} tamano={32} />
                )}
              </span>
              <b>{f.titulo}</b>
              <small>{b.fotos[f.k]?.hora}</small>
            </li>
          ))}
      </ul>
      <TarjetaFirma nombre={t.entrega} papel={t.entrega === t.empresa ? 'Entrega el premio' : `En nombre de ${t.empresa}`} firma={b.firmas.entrega} fecha={t.fecha} />
      <TarjetaFirma nombre={t.ganador} papel="Recibe el premio" firma={b.firmas.recibe} fecha={t.fecha} />
      {declaraciones.length ? (
        <Filas className="rw-filas--gris rw-aire-12">
          <Datos filas={declaraciones} />
        </Filas>
      ) : null}
    </Dialogo>
  );
}
