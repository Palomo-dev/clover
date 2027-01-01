'use client';

/** Idioma y país, y «Todavía no estamos en México», en celular como la app. */
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { IDIOMAS, buscarPaises, nombrePais, type CodigoIdioma, type Pais } from '@clover/datos-compradores';
import { Buscador } from '@clover/ui-web';
import { useConsulta } from '@/datos/consulta';
import { useSesion } from '@/datos/proveedor';
import { fijarIdioma, fijarPais, idiomaActual, useIdiomaApp, usePaisApp } from '@/idiomas';
import { AHORA, esCodigo, useAvisarPais, useGuardarRegion } from '../cuenta2026/region';
import { avisar } from '../f3/comunes';
import { AvisoFlotante } from '../kit';
import { Aparte, Boton, Caja, Centrado, Enlace, Esperando, Fila, FilaRadio, Grupo, Hoja, MarcoApp, Seccion, TituloGrande, useTx } from './piezas';

/** Colombia se elige; los demás llevan a «Todavía no estamos en…». */
function ListaPaises({ elegido, alElegir, alSinAbrir }: { elegido: string; alElegir: (p: string) => void; alSinAbrir: (p: string) => void }) {
  const t = useTx();
  const [buscando, setBuscando] = useState(false);
  const [texto, setTexto] = useState('');
  const c = useConsulta((r) => r.paises(), []);
  // Si la lista no llega, Colombia siempre se puede elegir y los demás se buscan por su nombre.
  const conocidos: Pais[] = c.estado === 'listo' ? c.datos : [{ codigo: 'CO', nombre: 'Colombia', disponible: true }];
  if (c.estado === 'cargando') return <Esperando etiqueta="Cargando los países" altos={[260]} />;
  const cortos = [...conocidos.filter((p) => p.disponible), ...conocidos.filter((p) => !p.disponible && ['MX', 'PE'].includes(p.codigo))];
  const suyo = conocidos.find((p) => p.codigo === elegido) ?? { codigo: elegido, nombre: nombrePais(elegido), disponible: false };
  const visibles = buscando ? buscarPaises(texto, conocidos).slice(0, 8) : cortos.some((p) => p.codigo === suyo.codigo) ? cortos : [...cortos, suyo];
  return (
    <>
      {buscando && (
        <div ref={(n) => n?.querySelector('input')?.focus()}>
          <Buscador valor={texto} alCambiar={setTexto} etiqueta={t('Busca tu país')} />
        </div>
      )}
      {visibles.length > 0 ? (
        <div className="cc-lisa" aria-live={buscando ? 'polite' : undefined}>
          {visibles.map((p) =>
            p.disponible ? (
              <FilaRadio key={p.codigo} texto={p.nombre} detalle="Puedes participar" elegida={elegido === p.codigo} alTocar={() => alElegir(p.codigo)} izquierda={<Caja icono="ubicacion" />} />
            ) : (
              <Fila key={p.codigo} icono="ubicacion" titulo={p.nombre} detalle="Todavía no disponible" alTocar={() => alSinAbrir(p.codigo)} />
            ),
          )}
          {!buscando && <Fila icono="buscar" titulo="Otro país" detalle="Busca el tuyo" alTocar={() => setBuscando(true)} />}
        </div>
      ) : (
        <p className="cc-suave" role="status">
          {t('No encontramos ese país. Revisa cómo lo escribiste.')}
        </p>
      )}
      <Aparte>{buscando ? 'Abrimos un país cuando tenemos sus permisos.' : 'Antes de pagar confirmamos que estés en ese país.'}</Aparte>
    </>
  );
}

export function RegionCelular() {
  const router = useRouter();
  const params = useSearchParams();
  const t = useTx();
  const { comprador, cargando } = useSesion();
  const idioma = useIdiomaApp();
  const pais = usePaisApp();
  const guardar = useGuardarRegion();
  const c = useConsulta((r) => r.paises(), []);
  const [cambiando, setCambiando] = useState(params.get('cambiar') === 'pais');
  const [elegido, setElegido] = useState(pais);
  const [cambio, setCambio] = useState<{ a: CodigoIdioma; antes: CodigoIdioma } | null>(null);
  const datos = c.estado === 'listo' ? c.datos.find((p) => p.codigo === pais) : undefined;
  // Sin cuenta también se elige: queda en este navegador.
  const invitado = !comprador && !cargando;

  const poner = (nuevo: CodigoIdioma, conDeshacer = true) => {
    const antes = idiomaActual();
    if (nuevo === antes) return;
    fijarIdioma(nuevo);
    guardar({ idioma: nuevo });
    setCambio(conDeshacer ? { a: nuevo, antes } : null);
  };
  const apoyo = datos?.disponible ? [datos.moneda ? t(datos.moneda.nombre) : '', t(`hora de ${datos.nombre}`)].filter(Boolean).join(' · ') : t(pais === 'CO' ? 'Pesos colombianos' : 'Todavía no disponible');

  return (
    <MarcoApp atras={invitado ? '/descubrir' : '/perfil'} activa={invitado ? null : 'perfil'}>
      <TituloGrande>Idioma y país</TituloGrande>
      <Seccion titulo="Idioma de la app">
        <Grupo radios etiqueta="Idioma de la app">
          {IDIOMAS.map((i) => (
            <FilaRadio
              key={i.codigo}
              texto={i.nombre}
              idioma={i.codigo}
              detalle={i.disponible ? i.apoyo : `${t(i.apoyo)} · ${t('Todavía no disponible')}`}
              deshabilitada={!i.disponible}
              elegida={idioma === i.codigo}
              alTocar={() => esCodigo(i.codigo) && poner(i.codigo)}
            />
          ))}
        </Grupo>
        <Aparte>Los mensajes y videos de otras personas siguen en el idioma en que los publicaron.</Aparte>
        {idioma !== 'es' && <Aparte>Vamos traduciendo Clover por partes. Lo que falta sale en español y te lo decimos arriba.</Aparte>}
      </Seccion>
      <Seccion titulo="Dónde participas">
        <Grupo>
          <Fila
            icono="ubicacion"
            titulo={nombrePais(pais)}
            detalle={apoyo}
            derecha={
              <Enlace
                alTocar={() => {
                  setElegido(pais);
                  setCambiando(true);
                }}
              >
                Cambiar
              </Enlace>
            }
          />
        </Grupo>
        <Aparte>Tus boletos no cambian si cambias de idioma o de país.</Aparte>
      </Seccion>
      {cambiando && (
        <Hoja
          titulo="Dónde participas"
          alCerrar={() => setCambiando(false)}
          acciones={
            <Boton
              alTocar={() => {
                setCambiando(false);
                if (elegido === pais) return;
                fijarPais(elegido);
                guardar({ pais: elegido });
                avisar(t(`Ahora participas en ${nombrePais(elegido)}.`));
              }}
            >
              Listo
            </Boton>
          }
        >
          <ListaPaises
            elegido={elegido}
            alElegir={setElegido}
            alSinAbrir={(p) => {
              fijarPais(p);
              router.push(`/pais/${p}`);
            }}
          />
          <div className="cc-pegado">
            <Aparte>Si te mudaste, cambia tu país y confirma tu celular de allá.</Aparte>
          </div>
        </Hoja>
      )}
      {cambio && <AvisoFlotante texto={t(AHORA[cambio.a])} alCerrar={() => setCambio(null)} accion={{ etiqueta: t('Deshacer'), alPresionar: () => poner(cambio.antes, false) }} />}
    </MarcoApp>
  );
}

const CAMBIAR = '/perfil/idioma?cambiar=pais';

/** Un país donde todavía no se vende. */
export function PaisCelular() {
  const { pais: codigo } = useParams<{ pais: string }>();
  const pais = codigo.toUpperCase();
  const nombre = nombrePais(pais);
  const { avisado, ocupado, pedir, quitar } = useAvisarPais(pais);
  const abiertos = useConsulta((r) => r.paises(), []);
  const seVende = abiertos.estado === 'listo' && abiertos.datos.some((p) => p.codigo === pais && p.disponible);
  return (
    <MarcoApp atras="/perfil/idioma" activa={null} centrada>
      {seVende ? (
        <Centrado icono="ubicacion" titulo={`Clover ya está en ${nombre}`} texto="Puedes comprar boletos de las rifas que se venden allá." acciones={[{ texto: 'Ver rifas', href: '/rifas' }]} />
      ) : avisado ? (
        <Centrado
          icono="check"
          tono="trebol"
          titulo="Listo, te avisamos"
          texto={`Te escribimos una sola vez, cuando puedas comprar boletos en ${nombre}.`}
          acciones={[
            { texto: 'Ir a Descubrir', href: '/descubrir' },
            { texto: 'Cambiar de país', href: CAMBIAR },
            { texto: 'Ya no me avisen', variante: 'texto', cargando: ocupado, alTocar: () => void quitar() },
          ]}
        />
      ) : (
        <Centrado
          icono="ubicacion"
          titulo={`Todavía no estamos en ${nombre}`}
          texto="Puedes ver los videos y seguir a los rifadores. Para comprar boletos tienes que esperar a que abramos allá."
          acciones={[
            { texto: 'Avísame cuando abran', cargando: ocupado, alTocar: () => void pedir() },
            { texto: 'Mirar sin comprar', href: '/descubrir' },
          ]}
        />
      )}
    </MarcoApp>
  );
}
