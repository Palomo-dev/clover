'use client';

/** C23 · Privacidad (`/perfil/privacidad`). */
import { useId } from 'react';
import type { Privacidad, Visibilidad } from '@clover/datos-compradores';
import type { NombreIcono } from '@clover/tokens/iconos';
import Link from 'next/link';
import { useConsulta } from '@/datos/consulta';
import { Cargando, Icono, Marco, Pagina } from '@/locales';
import { useEditarPrivacidad } from '@/locales/cuenta-celular/editar-privacidad';
import { useCelular } from '@/locales/cuenta-celular/piezas';
import { PrivacidadCelular, PrivacidadEsperando } from '@/locales/cuenta-celular/privacidad';
import { Encabezado, EstadoErrorCarga } from '@/locales/kit';
import { Av, Avisos, Confirmar, Modal, SubnavAjustes } from '@/locales/f3/comunes';
import { NotaPerfil } from '@/locales/f3/perfil-publico';
import { useExigirSesion } from '@/locales/f3/sesion';

type Clave = 'mostrarFoto' | 'mostrarIntereses' | 'mostrarSiguiendo' | 'mostrarPremios';
const INTERRUPTORES: { clave: Clave; icono: NombreIcono; texto: string; ayuda?: string }[] = [
  { clave: 'mostrarFoto', icono: 'imagen', texto: 'Foto' },
  { clave: 'mostrarIntereses', icono: 'guardar', texto: 'Intereses' },
  { clave: 'mostrarSiguiendo', icono: 'siguiendo', texto: 'A quién sigo' },
  { clave: 'mostrarPremios', icono: 'premio', texto: 'Premios ganados', ayuda: 'La rifa, nunca el valor' },
];
const OPCIONES: { valor: Visibilidad; texto: string }[] = [
  { valor: 'todos', texto: 'Todos' },
  { valor: 'seguidos', texto: 'Personas que sigo' },
  { valor: 'nadie', texto: 'Nadie' },
];

export default function PaginaPrivacidad() {
  const { comprador, cargando } = useExigirSesion('/perfil/privacidad');
  const c = useConsulta((repo) => repo.privacidad(), [comprador?.id], { activa: !cargando });
  const celular = useCelular();
  if (celular) return c.estado === 'listo' ? <PrivacidadCelular inicial={c.datos} /> : <PrivacidadEsperando {...(c.estado === 'error' ? { alReintentar: c.recargar } : {})} />;
  return (
    <Marco activa="perfil" pie celular={{ titulo: 'Privacidad', atras: '/perfil' }}>
      <Pagina>
        <div className="cw-ajustes">
          <SubnavAjustes activa="privacidad" />
          <div className="cw-ajustes__contenido">
            <Encabezado titulo="Privacidad" />
            {c.estado === 'listo' && <Formulario inicial={c.datos} />}
            {c.estado === 'error' && <EstadoErrorCarga nivel={2} titulo="No cargó tu privacidad" alReintentar={c.recargar} />}
            {c.estado === 'cargando' && (
              <Cargando etiqueta="Cargando tu privacidad">
                <div className="cw-p-columnas">
                  <span className="cl-esqueleto cw-p-esq-alto" />
                  <span className="cl-esqueleto cw-p-esq-bloque" />
                </div>
              </Cargando>
            )}
          </div>
        </div>
      </Pagina>
      <Avisos />
    </Marco>
  );
}

function Formulario({ inicial }: { inicial: Privacidad }) {
  const id = useId();
  const { borrador, cambiar, bloqueados, cambios, guardando, guardar, salirA, setSalirA, salir, guardarYSalir, desbloquear, setDesbloquear, confirmarDesbloqueo } = useEditarPrivacidad(inicial);

  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void guardar();
        }}
      >
        <div className="cw-p-columnas">
          <div>
            <section aria-labelledby={`${id}-ver`}>
              <h2 className="cw-p-subtitulo" id={`${id}-ver`}>
                Qué ven otros compradores
              </h2>
              <ul className="cw-p-lista">
                <li className="cw-p-ajuste">
                  <span className="cw-p-caja">
                    <Icono nombre="perfil" tam={20} />
                  </span>
                  <span className="cw-p-fila__texto">
                    <b>Alias</b>
                    <small>Siempre visible</small>
                  </span>
                  <Icono nombre="candado" tam={20} />
                </li>
                {INTERRUPTORES.map((i) => (
                  <li key={i.clave}>
                    <label className="cw-p-ajuste">
                      <span className="cw-p-caja">
                        <Icono nombre={i.icono} tam={20} />
                      </span>
                      <span className="cw-p-fila__texto">
                        <b>{i.texto}</b>
                        {i.ayuda && <small id={`${id}-${i.clave}`}>{i.ayuda}</small>}
                      </span>
                      <input
                        type="checkbox"
                        role="switch"
                        className="cl-interruptor"
                        aria-label={i.texto}
                        checked={borrador[i.clave]}
                        onChange={(e) => cambiar({ [i.clave]: e.target.checked })}
                        aria-describedby={i.ayuda ? `${id}-${i.clave}` : undefined}
                      />
                    </label>
                  </li>
                ))}
              </ul>
            </section>
            <NotaPerfil icono="candado">Tu nombre, documento, celular, correo y lo que gastas nunca se muestran.</NotaPerfil>
          </div>
          <div>
            <section>
              <h2 className="cw-p-subtitulo" id={`${id}-escribir`}>
                Quién puede escribirte
              </h2>
              <div className="cw-p-lista" role="radiogroup" aria-labelledby={`${id}-escribir`} aria-describedby={`${id}-escribir-ayuda`}>
                {OPCIONES.map((o) => (
                  <label key={o.valor} className="cw-p-ajuste">
                    <span className="cw-p-fila__texto">
                      <b>{o.texto}</b>
                    </span>
                    <input
                      type="radio"
                      className="cw-radio"
                      name={`${id}-escribir`}
                      checked={borrador.quienPuedeEscribir === o.valor}
                      onChange={() => cambiar({ quienPuedeEscribir: o.valor })}
                    />
                  </label>
                ))}
              </div>
              <p className="cw-m-letra cw-p-aire" id={`${id}-escribir-ayuda`}>
                Los canales de tus rifas, tus grupos y los avisos de Clover siguen igual. Las invitaciones a grupos usan esta misma regla.
              </p>
            </section>
            <section>
              <h2 className="cw-p-subtitulo">Bloqueados · {bloqueados.length}</h2>
              {bloqueados.length > 0 && (
                <ul className="cw-p-lista">
                  {bloqueados.map((b) => (
                    <li key={b.id} className="cw-p-ajuste">
                      <Av nombre={b.alias} tam={52} />
                      <span className="cw-p-fila__texto">
                        <b>{b.alias}</b>
                      </span>
                      <button type="button" className="cl-btn cl-btn--secundario cl-btn--compacto" onClick={() => setDesbloquear(b)} aria-label={`Desbloquear a ${b.alias}`}>
                        Desbloquear
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="cw-m-letra cw-p-aire">
                {bloqueados.length === 0 ? 'No has bloqueado a nadie. ' : ''}
                Las personas bloqueadas no pueden escribirte, ver tu perfil ni invitarte a grupos. No les avisamos.
              </p>
            </section>
          </div>
        </div>
        <div className="cw-p-guardar">
          <button className="cl-btn" type="submit" disabled={!cambios || guardando}>
            {guardando ? 'Guardando…' : 'Guardar'}
          </button>
          <Link className="cl-btn cl-btn--secundario" href="/perfil?ver=publico">
            <Icono nombre="ojo" tam={20} />
            Ver cómo te ven
          </Link>
        </div>
      </form>

      <Modal
        abierto={salirA !== null}
        alCerrar={() => setSalirA(null)}
        titulo="¿Salir sin guardar?"
        ancho={480}
        pie={
          <>
            <button type="button" className="cl-btn cl-btn--secundario" onClick={salir}>
              Salir sin guardar
            </button>
            <button type="button" className="cl-btn" disabled={guardando} onClick={() => void guardarYSalir()}>
              Guardar y salir
            </button>
          </>
        }
      >
        <p>Cambiaste tu privacidad y todavía no la guardas.</p>
      </Modal>
      <Confirmar
        abierto={desbloquear !== null}
        alCerrar={() => setDesbloquear(null)}
        titulo={`¿Desbloquear a ${desbloquear?.alias ?? ''}?`}
        texto="Podrá volver a escribirte según lo que elegiste arriba."
        confirmar={{ texto: 'Desbloquear', alElegir: () => void confirmarDesbloqueo() }}
      />
    </>
  );
}
