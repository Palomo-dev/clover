'use client';

/** Lámina 08: `/rifas/{id}/en-vivo/programar`. El día y la hora los revisa el servidor; aquí se muestra lo que diga. */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { formatearHora, sumarDias, type Rifa, type VivoDeRifa } from '@clover/datos-rifadores';
import type { NombreIcono } from '@clover/tokens/iconos';
import { Boton, Calendario, Icono, useIdioma } from '@clover/ui-web';
import { useDatos, useRepositorio } from '@/datos/proveedor';
import { useRifaId } from '@/locales/f6/comunes';
import { Cargando, EstadoCentrado, EstadoErrorCarga } from '@/locales/kit';
import { Marco } from '@/locales/marcos';
import { Renglon } from './piezas';
import { diaEnPalabras, horaEnPalabras } from './textos';

const HORAS = Array.from({ length: 96 }, (_, i) => `${String(Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`);
/** Lo más lejos que deja programar el servidor. */
const DIAS = 30;

export function ProgramarEnVivo() {
  const id = useRifaId();
  const ruta = `/rifas/${encodeURIComponent(id)}`;
  const carga = useDatos<{ vivo: VivoDeRifa; rifa: Rifa; hoy: string }>(async (r) => {
    const [vivo, rifa, sesion] = await Promise.all([r.obtenerVivo(id), r.obtenerRifa(id), r.obtenerSesion()]);
    return { vivo, rifa, hoy: sesion?.hoy ?? new Date().toISOString().slice(0, 10) };
  }, [id]);
  const marco = (contenido: ReactNode) => (
    <Marco activo="rifas" titulo="Programar el en vivo" sinCabeceraEnMovil sinBarra="celular" celular={{ titulo: 'Programar el en vivo', atras: ruta }}>
      <div className="rwa-estados" style={{ display: 'contents' }}>{contenido}</div>
    </Marco>
  );
  if (carga.estado === 'error') return marco(<EstadoErrorCarga alReintentar={carga.recargar} />);
  if (carga.estado !== 'listo') {
    return marco(
      <Cargando etiqueta="Abriendo el calendario">
        <span className="cl-esqueleto rv-esqueleto" />
      </Cargando>,
    );
  }
  const { vivo } = carga.datos;
  if (vivo.estado === 'en_vivo' || vivo.estado === 'reconectando') {
    return marco(<EstadoCentrado nivel={2} icono="video" titulo="Estás en vivo ahora" texto="Cuando termines puedes programar otro." acciones={<Boton href={`${ruta}/en-vivo`} comoEnlace={Link}>Volver a tu en vivo</Boton>} />);
  }
  if (!vivo.puede) {
    return marco(<EstadoCentrado nivel={2} icono="video" titulo="Ahora no puedes salir en vivo" texto={vivo.porQueNo?.texto} acciones={<Boton href={ruta} comoEnlace={Link}>Volver a la rifa</Boton>} />);
  }
  return marco(<Formulario {...carga.datos} ruta={ruta} />);
}

function Formulario({ vivo, rifa, hoy, ruta }: { vivo: VivoDeRifa; rifa: Rifa; hoy: string; ruta: string }) {
  const repo = useRepositorio();
  const router = useRouter();
  const { idioma } = useIdioma();
  const cierre = rifa.cierreVentas?.slice(0, 10);
  const lejos = sumarDias(hoy, DIAS);
  const maximo = cierre && cierre < lejos ? cierre : lejos;
  const manana = sumarDias(hoy, 1);
  const [dia, setDia] = useState(vivo.programadoPara?.slice(0, 10) ?? (manana <= maximo ? manana : hoy));
  const [hora, setHora] = useState(vivo.programadoPara ? formatearHora(vivo.programadoPara) : '19:00');
  const [calendario, setCalendario] = useState(false);
  const [ocupado, setOcupado] = useState<'guardar' | 'quitar' | null>(null);
  const [error, setError] = useState('');

  const hacer = async (que: 'guardar' | 'quitar') => {
    setOcupado(que);
    setError('');
    try {
      await (que === 'guardar' ? repo.programarVivo(rifa.id, `${dia}T${hora}:00-05:00`) : repo.quitarVivo(rifa.id));
      router.push(ruta);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'No pudimos guardarlo. Intenta de nuevo.');
      setOcupado(null);
    }
  };

  return (
    <div className="rv-programar">
      <div>
        <h2 className="rv-programar__titulo">¿Cuándo sales en vivo?</h2>
        <CampoVivo etiqueta="Día" valor={diaEnPalabras(dia, idioma)} icono="fecha">
          <button type="button" aria-expanded={calendario} aria-label={`Día: ${diaEnPalabras(dia, idioma)}`} onClick={() => setCalendario((c) => !c)} />
        </CampoVivo>
        {calendario ? (
          <Calendario
            valor={dia}
            minimo={hoy}
            maximo={maximo}
            etiqueta="Día del en vivo"
            leyenda={false}
            alElegir={(f) => {
              setDia(f);
              setCalendario(false);
              setError('');
            }}
          />
        ) : null}
        <CampoVivo etiqueta="Hora de Colombia" valor={horaEnPalabras(hora, idioma)} icono="reloj">
          <select
            aria-label="Hora de Colombia"
            value={hora}
            onChange={(e) => {
              setHora(e.target.value);
              setError('');
            }}
          >
            {(HORAS.includes(hora) ? HORAS : [hora, ...HORAS]).map((h) => (
              <option key={h} value={h} translate="no">
                {horaEnPalabras(h, idioma)}
              </option>
            ))}
          </select>
        </CampoVivo>
        {error ? (
          <p className="rv-error" role="alert">
            <Icono nombre="alerta" tamano={20} />
            <span>{error}</span>
          </p>
        ) : null}
      </div>
      <section className="rv-tarjeta rv-despues">
        <h3>Qué pasa después</h3>
        <ul>
          <Renglon marca="negra" icono="notificaciones" titulo="Tus seguidores reciben un aviso" apoyo="Otro les llega 10 minutos antes" />
          <Renglon marca="negra" icono="enlace" titulo="Tienes un enlace para compartir" apoyo="El mismo para antes, durante y después" />
        </ul>
      </section>
      <div className="rv-pie">
        <Boton variante="compra" bloque onClick={() => void hacer('guardar')} cargando={ocupado === 'guardar'} deshabilitado={ocupado !== null}>
          {vivo.programadoPara ? 'Guardar el cambio' : 'Programar'}
        </Boton>
        {vivo.programadoPara ? (
          <Boton variante="texto" bloque onClick={() => void hacer('quitar')} cargando={ocupado === 'quitar'} deshabilitado={ocupado !== null}>
            Quitarlo
          </Boton>
        ) : null}
      </div>
    </div>
  );
}

/** El campo del diseño: rótulo arriba, el valor en palabras y el ícono. El control de verdad va encima, transparente. */
function CampoVivo({ etiqueta, valor, icono, children }: { etiqueta: string; valor: string; icono: NombreIcono; children: ReactNode }) {
  return (
    <div className="rv-campo">
      <span className="rv-campo__rotulo" aria-hidden="true">
        {etiqueta}
      </span>
      <span className="rv-campo__caja">
        <span aria-hidden="true" translate="no">
          {valor}
        </span>
        <Icono nombre={icono} tamano={20} />
        {children}
      </span>
    </div>
  );
}
