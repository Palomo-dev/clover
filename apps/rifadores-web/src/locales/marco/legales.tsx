'use client';

/**
 * Textos legales: los abren el pie, el registro, la verificación y lo que está por aceptar.
 * Los da el servidor en el idioma de la app. Mientras digan «Por revisar por abogado» son borradores y así se muestran;
 * una traducción lleva su aviso y se puede leer en español, que es el que vale en Colombia.
 */
import { useState, type ReactNode } from 'react';
import { formatearFecha, type ClaveTextoLegal, type CodigoIdioma, type TextoLegal } from '@clover/datos-rifadores';
import { Boton, Icono, TextoApp } from '@clover/ui-web';
import type { NombreIcono } from '@clover/tokens/iconos';
import { useDatos } from '@/datos/proveedor';
import { useIdiomaApp } from '@/idiomas';
import { Dialogo } from '../kit/dialogo';

const BIOMETRIA = [
  ['Qué autorizas', 'Que Clover trate tu imagen facial para verificar tu identidad y saber si ya está en otro perfil.'],
  ['Quién la usa', 'Clover y su proveedor de verificación, que no puede usarla para nada más.'],
  ['Cuánto tiempo', 'Borramos las imágenes y el patrón cifrado de tu cara a los 90 días, y guardamos solo el resultado.'],
  ['Si cambias de idea', 'Puedes consultar, corregir o retirar este permiso en Perfil, Privacidad.'],
] as const;

/** El dibujo de cada punto de los datos. Los textos vienen del servidor: si uno no encaja, va el de documento. */
const DIBUJOS: readonly (readonly [RegExp, NombreIcono])[] = [
  [/cifra|encrypt|cript/i, 'candado'],
  [/90|cuánto tiempo|how long|quanto tempo/i, 'historial'],
  [/mostramos|show|mostra/i, 'ojo-tachado'],
  [/pedir|ask|request|pode/i, 'mensajes'],
];
const dibujoDe = (titulo: string): NombreIcono => DIBUJOS.find(([r]) => r.test(titulo))?.[1] ?? 'documento';

const version = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? formatearFecha(v) : v);

/** Lee un texto en el idioma de la app, o en español si la persona lo pide. */
export function useTextoLegal(clave: ClaveTextoLegal) {
  const idioma = useIdiomaApp();
  const [enEspanol, setEnEspanol] = useState(false);
  const pedido: CodigoIdioma = enEspanol ? 'es' : idioma;
  const carga = useDatos((r) => r.leerTextoLegal(clave, pedido), [clave, pedido]);
  return { carga, leerEnEspanol: () => setEnEspanol(true) };
}

export function CuerpoTextoLegal({ texto, conIconos = false, alLeerEnEspanol }: { texto: TextoLegal; conIconos?: boolean; alLeerEnEspanol: () => void }) {
  const mas = texto.puntos.length > texto.corto.length || texto.puntos.some((p, i) => p.texto !== texto.corto[i]?.texto);
  return (
    <div lang={texto.idioma}>
      <p className="rw-legal__version">
        <TextoApp>{`Versión del ${version(texto.version)}`}</TextoApp>
      </p>
      {texto.porRevisar || !texto.vale ? (
        <div className="rw-legal__aviso">
          <Icono nombre="info" tamano={20} />
          <div>
            {texto.porRevisar ? (
              <p>
                <TextoApp>Este texto es un borrador y puede cambiar.</TextoApp> {texto.porRevisar.replace(/\.?$/, '.')}
              </p>
            ) : null}
            {texto.vale ? null : (
              <>
                {texto.aviso ? <p>{texto.aviso}</p> : null}
                <button type="button" className="cl-btn cl-btn--texto cl-btn--compacto rw-idi-enlace" onClick={alLeerEnEspanol}>
                  <TextoApp>Leer en español</TextoApp>
                </button>
              </>
            )}
          </div>
        </div>
      ) : null}
      <dl className={`rw-legal${conIconos ? ' rw-legal--iconos' : ''}`}>
        {texto.corto.map((p) => (
          <div key={p.titulo}>
            {conIconos ? <Icono nombre={dibujoDe(p.titulo)} tamano={24} /> : null}
            <dt>{p.titulo}</dt>
            <dd>{p.texto}</dd>
          </div>
        ))}
      </dl>
      {mas ? (
        <details className="rw-legal__todo">
          <summary>
            <TextoApp>Leer el texto completo</TextoApp>
          </summary>
          <dl className="rw-legal">
            {texto.puntos.map((p) => (
              <div key={p.titulo}>
                <dt>{p.titulo}</dt>
                <dd>{p.texto}</dd>
              </div>
            ))}
          </dl>
        </details>
      ) : null}
    </div>
  );
}

/** Carga, falla y texto, para el cuerpo de un diálogo. */
export function VistaTextoLegal({ carga, conIconos, alLeerEnEspanol }: { carga: ReturnType<typeof useTextoLegal>['carga']; conIconos?: boolean; alLeerEnEspanol: () => void }): ReactNode {
  if (carga.estado === 'cargando')
    return (
      <div className="rw-legal" role="status" aria-label="Cargando el texto">
        {[0, 1, 2].map((i) => (
          <span key={i} className="cl-esqueleto rw-legal__esq" />
        ))}
      </div>
    );
  if (carga.estado === 'error')
    return (
      <div role="alert">
        <p>
          <TextoApp>No pudimos cargar el texto. Revisa tu conexión e intenta de nuevo.</TextoApp>
        </p>
        <Boton variante="secundario" className="rw-aire-12" onClick={carga.recargar}>
          Reintentar
        </Boton>
      </div>
    );
  return <CuerpoTextoLegal texto={carga.datos} alLeerEnEspanol={alLeerEnEspanol} {...(conIconos ? { conIconos } : {})} />;
}

function Lectura({ clave, conIconos }: { clave: ClaveTextoLegal; conIconos?: boolean }) {
  const { carga, leerEnEspanol } = useTextoLegal(clave);
  return <VistaTextoLegal carga={carga} alLeerEnEspanol={leerEnEspanol} {...(conIconos ? { conIconos } : {})} />;
}

interface Props {
  abierto: boolean;
  alCerrar: () => void;
}

export function DialogoTerminos({ abierto, alCerrar }: Props) {
  return (
    <Dialogo abierto={abierto} alCerrar={alCerrar} titulo="Términos para rifadores" ancho={600} pie={<Boton onClick={alCerrar}>Entendido</Boton>}>
      <Lectura clave="terminos-rifadores" />
    </Dialogo>
  );
}

export function DialogoDatosPersonales({ abierto, alCerrar }: Props) {
  return (
    <Dialogo abierto={abierto} alCerrar={alCerrar} titulo="Tus datos" pie={<Boton onClick={alCerrar}>Entendido</Boton>}>
      <Lectura clave="politica-datos" conIconos />
    </Dialogo>
  );
}

/** El servidor todavía no da este texto: va en español y como borrador. */
export function DialogoBiometria({ abierto, alCerrar }: Props) {
  return (
    <Dialogo abierto={abierto} alCerrar={alCerrar} titulo="Autorización biométrica" pie={<Boton onClick={alCerrar}>Entendido</Boton>}>
      <div className="rw-legal__aviso">
        <Icono nombre="info" tamano={20} />
        <p>Este texto es un borrador y puede cambiar. Por revisar por abogado.</p>
      </div>
      <dl className="rw-legal">
        {BIOMETRIA.map(([t, x]) => (
          <div key={t}>
            <dt>{t}</dt>
            <dd>{x}</dd>
          </div>
        ))}
      </dl>
    </Dialogo>
  );
}
