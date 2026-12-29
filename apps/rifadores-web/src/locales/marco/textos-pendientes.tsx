'use client';

/**
 * Textos legales sin aceptar. No frenan lo que la persona está haciendo, salvo publicar una rifa o registrar dónde le
 * pagan: ahí se piden antes. Uso:
 *
 *   const textos = useTextosPendientes();
 *   <Boton onClick={() => textos.antesDe(publicar)}>Publicar</Boton>
 *   {textos.dialogo}
 *
 * `?estado=textos` muestra uno pendiente con los datos de ejemplo.
 */
import { useState, type ReactNode } from 'react';
import { ErrorRepositorio, type MisTextosLegales, type TextoPendiente } from '@clover/datos-rifadores';
import { Boton, TextoApp } from '@clover/ui-web';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { Dialogo } from '../kit/dialogo';
import { useVariante } from '../variante';
import { VistaTextoLegal, useTextoLegal } from './legales';

function Aceptar({ pendiente, faltan, alAceptar, alCerrar }: { pendiente: TextoPendiente; faltan: number; alAceptar: (m: MisTextosLegales) => void; alCerrar: () => void }) {
  const repo = useRepositorio();
  const { carga, leerEnEspanol } = useTextoLegal(pendiente.clave);
  const [guardando, setGuardando] = useState(false);
  const [fallo, setFallo] = useState('');
  const aceptar = async () => {
    if (carga.estado !== 'listo') return;
    setGuardando(true);
    setFallo('');
    try {
      const { clave, version, idioma } = carga.datos;
      alAceptar(await repo.aceptarTextoLegal({ clave, version, idioma }));
    } catch (e) {
      if (e instanceof ErrorRepositorio && e.codigoApi === 'TEXTO_CON_OTRA_VERSION') {
        setFallo('Acaba de salir otra versión de este texto. Léela antes de aceptar.');
        carga.recargar();
      } else setFallo(e instanceof ErrorRepositorio && e.codigo !== 'red' ? e.message : 'No pudimos guardar tu respuesta. Revisa tu conexión e intenta de nuevo.');
    } finally {
      setGuardando(false);
    }
  };
  return (
    <Dialogo
      abierto
      alCerrar={alCerrar}
      titulo={carga.estado === 'listo' ? carga.datos.titulo : pendiente.titulo}
      ancho={600}
      pie={
        <>
          <Boton variante="secundario" onClick={alCerrar} deshabilitado={guardando}>
            Ahora no
          </Boton>
          <Boton onClick={() => void aceptar()} cargando={guardando} deshabilitado={carga.estado !== 'listo'}>
            Leí y acepto
          </Boton>
        </>
      }
    >
      <p>
        <TextoApp>{faltan > 1 ? `Este texto cambió. Te quedan ${faltan} por aceptar.` : 'Este texto cambió desde la última vez que lo aceptaste.'}</TextoApp>
      </p>
      <VistaTextoLegal carga={carga} alLeerEnEspanol={leerEnEspanol} />
      {fallo ? (
        <p className="rw-legal__fallo" role="alert">
          <TextoApp>{fallo}</TextoApp>
        </p>
      ) : null}
    </Dialogo>
  );
}

export interface TextosPendientes {
  pendientes: TextoPendiente[];
  /** Corre `accion` si está todo aceptado; si no, primero pide aceptar. */
  antesDe: (accion: () => void) => void;
  /** Los abre para leerlos y aceptarlos, sin nada después. */
  abrir: () => void;
  dialogo: ReactNode;
}

export function useTextosPendientes(): TextosPendientes {
  const variante = useVariante();
  const repo = useRepositorio();
  const carga = useDatos((r) => r.misTextosLegales(), []);
  const [aceptados, setAceptados] = useState<MisTextosLegales | null>(null);
  const [despues, setDespues] = useState<{ accion: () => void } | null>(null);

  const escena = repo.origen === 'ejemplo' && variante === 'textos' && !aceptados;
  const pendientes: TextoPendiente[] = escena
    ? [{ clave: 'terminos-rifadores', titulo: 'Términos para rifadores', version: '2026-12-01' }]
    : (aceptados ?? (carga.estado === 'listo' ? carga.datos : null))?.pendientes ?? [];
  const uno = pendientes[0];

  return {
    pendientes,
    antesDe: (accion) => {
      if (uno) setDespues({ accion });
      else accion();
    },
    abrir: () => setDespues({ accion: () => undefined }),
    dialogo:
      despues && uno ? (
        <Aceptar
          key={uno.clave}
          pendiente={uno}
          faltan={pendientes.length}
          alCerrar={() => setDespues(null)}
          alAceptar={(m) => {
            setAceptados(m);
            if (m.pendientes.length > 0) return;
            setDespues(null);
            despues.accion();
          }}
        />
      ) : null,
  };
}
