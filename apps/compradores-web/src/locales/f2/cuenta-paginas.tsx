'use client';

/**
 * C16 · Términos en corto (`/perfil/cuenta/terminos`) y eliminar la cuenta (`/perfil/cuenta/eliminar`).
 * Tableros «Legal» y «EliminarCuenta».
 *
 * Eliminar: con boletos por sortear o un premio por reclamar no se puede (se ve en la cuenta) y se explica. Si no hay
 * nada pendiente, se marca la casilla y se escribe ELIMINAR; decide el servidor: `cuenta_con_boletos` (por ejemplo,
 * una reserva activa) o `cuenta_con_rifas`. Al terminar, cierra la sesión y vuelve al inicio con el aviso.
 */
import { EnlaceDocumento } from '@/datos/documentos';
import Link from 'next/link';
import { useCallback, useId, useState } from 'react';
import { ErrorDatos, cantidad } from '@clover/datos-compradores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Campo, Casilla, Entrada, Preguntas } from '@clover/ui-web';
import { useRepositorio, useSesion } from '@/datos/proveedor';
import { Icono, avisarAlLlegar } from '@/locales';
import { Dialogo, Encabezado, Tarjeta } from '@/locales/kit';
import { CuentaCelular } from '../cuenta-celular/cuenta';
import { Aparte, Boton, Fila, Grupo, MarcoApp, Seccion, segunPantalla, Tarjeta as TarjetaApp, TituloGrande } from '../cuenta-celular/piezas';
import { Cuadro, Franja } from './comunes';
import { ConCuenta, FilaAjuste, MarcoCuenta, useDatosCuenta, type DatosDeCuenta } from './cuenta-marco';
import { navegarCompleto } from './piezas';

/* ------------------------------------------------------------------------- */
/* Términos                                                                  */
/* ------------------------------------------------------------------------- */

const EN_CORTO: { icono: NombreIcono; titulo: string; texto: string }[] = [
  { icono: 'perfil', titulo: 'Solo mayores de 18', texto: 'Y con tus datos reales' },
  { icono: 'boleto', titulo: 'Cada boleto es a tu nombre', texto: 'No se revende ni se pasa a otra persona' },
  { icono: 'verificado', titulo: 'Se compra solo en Clover', texto: 'Lo que pagues por fuera no participa' },
  { icono: 'premio', titulo: 'El premio se entrega', texto: 'Nunca se cambia por dinero' },
];

/** Resumen de lo que hoy hace la app. El texto legal completo es el PDF. */
const POR_TEMAS: { titulo: string; texto: string }[] = [
  { titulo: '1. Quiénes somos', texto: 'Clover es donde los rifadores publican sus rifas y tú compras tus boletos. Cada rifa dice quién la organiza y qué garantías tiene.' },
  { titulo: '2. Compra de boletos', texto: 'Pagas en Clover y el boleto queda a tu nombre apenas se aprueba el pago. Las ventas cierran el día hábil anterior al sorteo, a las 23:00.' },
  { titulo: '3. Sorteos y resultados', texto: 'El número ganador sale del premio mayor de la lotería que dice cada rifa. En la página del sorteo ves el resultado y cómo se calculó.' },
  { titulo: '4. Premios y entregas', texto: 'Tienes un año desde el sorteo para reclamar. Confirmamos tu identidad y acuerdas la entrega con el rifador.' },
  { titulo: '5. Devoluciones', texto: 'Un pago rechazado no se cobra. Si crees que te cobraron de más, abre un reclamo y lo revisamos con la pasarela.' },
];

export const PaginaTerminos = segunPantalla(TerminosCelular, TerminosEscritorio);

/** Con las piezas de la app: la app abre el PDF y la web explica primero lo importante. */
function TerminosCelular() {
  return (
    <MarcoApp atras="/perfil/cuenta">
      <TituloGrande>Términos y condiciones</TituloGrande>
      <Seccion titulo="Lo importante, en corto">
        <Grupo>
          {EN_CORTO.map((x) => (
            <Fila key={x.titulo} icono={x.icono} titulo={x.titulo} detalle={x.texto} />
          ))}
        </Grupo>
      </Seccion>
      <Seccion titulo="Por temas">
        <TarjetaApp className="cc-preguntas">
          <Preguntas preguntas={POR_TEMAS.map((x) => ({ clave: x.titulo, pregunta: x.titulo, respuesta: x.texto }))} />
        </TarjetaApp>
      </Seccion>
      <Aparte>Esto es un resumen. El texto completo está en el PDF.</Aparte>
      <Boton variante="secundario" icono="descargar" documento={{ ejemplo: '/ejemplo/terminos.pdf', api: '/legales/terminos.pdf' }}>
        Descargar en PDF
      </Boton>
    </MarcoApp>
  );
}

function TerminosEscritorio() {
  return (
    <MarcoCuenta activa="cuenta" titulo="Términos y condiciones">
      <Encabezado titulo="Términos y condiciones" />
      <div className="cw-legal">
        <h2>Lo importante, en corto</h2>
        <ul className="cw-legal__corto">
          {EN_CORTO.map((x) => (
            <li key={x.titulo}>
              <Cuadro icono={x.icono} />
              <b>{x.titulo}</b>
              <small>{x.texto}</small>
            </li>
          ))}
        </ul>
        <h2>Por temas</h2>
        <Tarjeta className="cw-legal__temas">
          {POR_TEMAS.map((x) => (
            <details key={x.titulo}>
              <summary>
                {x.titulo}
                <Icono nombre="abajo" tam={20} />
              </summary>
              <p>{x.texto}</p>
            </details>
          ))}
        </Tarjeta>
        <p className="cw-apoyo">Esto es un resumen. El texto completo está en el PDF.</p>
        <EnlaceDocumento className="cl-btn cl-btn--secundario" ejemplo="/ejemplo/terminos.pdf" api="/legales/terminos.pdf">
          <Icono nombre="descargar" />
          Descargar en PDF
        </EnlaceDocumento>
      </div>
    </MarcoCuenta>
  );
}

/* ------------------------------------------------------------------------- */
/* Eliminar la cuenta                                                        */
/* ------------------------------------------------------------------------- */

/** En la app, eliminar es un diálogo de Cuenta y soporte. */
const EliminarCelular = () => <CuentaCelular eliminar />;

export const PaginaEliminarCuenta = segunPantalla(EliminarCelular, EliminarEscritorio);

function EliminarEscritorio() {
  const consulta = useDatosCuenta();
  return (
    <MarcoCuenta activa="cuenta" titulo="Eliminar mi cuenta">
      <Encabezado titulo="¿Eliminar tu cuenta?" apoyo="No se puede deshacer." />
      <ConCuenta consulta={consulta}>{(datos) => <Eliminar datos={datos} />}</ConCuenta>
    </MarcoCuenta>
  );
}

function Eliminar({ datos: { boletos, premios } }: { datos: DatosDeCuenta }) {
  const repo = useRepositorio();
  const { salir } = useSesion();
  const idFormulario = useId();
  const [entiendo, setEntiendo] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [texto, setTexto] = useState('');
  const [rechazo, setRechazo] = useState<'cuenta_con_boletos' | 'cuenta_con_rifas' | null>(null);
  const [error, setError] = useState(false);
  const [eliminando, setEliminando] = useState(false);
  const cerrar = useCallback(() => {
    setConfirmando(false);
    setTexto('');
    setError(false);
  }, []);

  const pendientes = boletos.filter((b) => b.boleto.estado === 'en_venta' || b.boleto.estado === 'sorteo_pendiente').length;
  const porReclamar = premios.filter((r) => r.pasos.declaracion !== 'hecho');
  const primero = porReclamar[0] ? boletos.find((b) => b.boleto.id === porReclamar[0]?.boletoId) : undefined;
  const bloqueada = pendientes > 0 || porReclamar.length > 0 || rechazo !== null;

  const eliminar = async () => {
    if (texto !== 'ELIMINAR' || eliminando) return;
    setEliminando(true);
    setError(false);
    try {
      await repo.eliminarCuenta();
      // La API ya cerró la sesión; aquí se olvida en el navegador y se vuelve al inicio con el aviso.
      avisarAlLlegar('Tu cuenta fue eliminada.');
      await salir().catch(() => undefined);
      // Navegación completa: si no, esta página (que pide sesión) alcanza a mandar a /ingresar.
      navegarCompleto('/descubrir');
    } catch (e) {
      if (e instanceof ErrorDatos && (e.codigo === 'cuenta_con_boletos' || e.codigo === 'cuenta_con_rifas')) {
        setRechazo(e.codigo);
        cerrar();
      } else setError(true);
    } finally {
      setEliminando(false);
    }
  };

  return (
    <div className="cw-eliminar">
      <div className="cw-ajustes-lista">
        {pendientes > 0 && (
          <FilaAjuste icono="boleto" titulo={`Tienes ${cantidad(pendientes, 'boleto')} por sortear`} detalle="Siguen participando. Si ganas, te avisamos por aquí." />
        )}
        {porReclamar.length > 0 && (
          <FilaAjuste
            icono="premio"
            titulo={porReclamar.length === 1 ? 'Tienes un premio por reclamar' : `Tienes ${porReclamar.length} premios por reclamar`}
            detalle="Reclámalo antes de eliminarla"
            final={
              primero ? (
                <Link className="cl-btn cl-btn--compacto" href={`/boletos/${primero.boleto.id}/premio`}>
                  Reclamar
                </Link>
              ) : null
            }
          />
        )}
        <FilaAjuste icono="documento" titulo="Guardamos lo que exige la ley" detalle="Tus compras, tus boletos y los sorteos en los que participaste" />
      </div>

      {bloqueada ? (
        <Franja icono="info" tono="ambar">
          <h2>Todavía no puedes eliminar tu cuenta</h2>
          <p>
            {rechazo === 'cuenta_con_rifas'
              ? 'No puedes eliminar tu cuenta mientras tengas rifas en curso. Escríbenos a soporte.'
              : pendientes > 0 || porReclamar.length > 0
                ? 'Tus boletos están a tu nombre y necesitamos tu cuenta para avisarte y entregarte lo que ganes.'
                : 'No puedes eliminar tu cuenta mientras tengas boletos por sortear, un premio por reclamar o una reserva activa.'}
          </p>
          <Link className="cw-enlace" href="/perfil/cuenta/reclamo?tipo=cuenta">
            Abrir un reclamo
          </Link>
        </Franja>
      ) : (
        <Casilla marcada={entiendo} alCambiar={setEntiendo}>
          Entiendo que pierdo mi perfil, mis mensajes y mis grupos.
        </Casilla>
      )}

      <div className="cw-eliminar__botones">
        <Link className="cl-btn" href="/perfil/cuenta">
          Conservarla
        </Link>
        <button className="cl-btn cl-btn--secundario" type="button" disabled={bloqueada || !entiendo} onClick={() => setConfirmando(true)}>
          Eliminar mi cuenta
        </button>
      </div>

      <Dialogo
        abierto={confirmando}
        alCerrar={cerrar}
        titulo="Confirma que quieres eliminarla"
        className="cw-dialogo--480"
        pie={
          <>
            <button className="cl-btn cl-btn--secundario" type="button" onClick={cerrar}>
              Cancelar
            </button>
            <button className="cl-btn" type="submit" form={idFormulario} disabled={texto !== 'ELIMINAR' || eliminando}>
              Eliminar mi cuenta
            </button>
          </>
        }
      >
        <form
          id={idFormulario}
          className="cw-cuenta__editar"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void eliminar();
          }}
        >
          <p>Borramos tu perfil, tus mensajes y tus preferencias. No se puede deshacer.</p>
          <Campo etiqueta="Escribe ELIMINAR para confirmar" {...(error ? { error: 'No pudimos eliminar tu cuenta. Intenta de nuevo en un momento.' } : {})}>
            <Entrada mono valor={texto} alCambiar={(v) => setTexto(v.toUpperCase())} autoComplete="off" />
          </Campo>
        </form>
      </Dialogo>
    </div>
  );
}
