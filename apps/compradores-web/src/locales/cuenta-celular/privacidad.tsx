'use client';

/** C23 · Privacidad en celular, como la app. */
import type { Privacidad, Visibilidad } from '@clover/datos-compradores';
import { Esqueleto, Icono } from '@/locales';
import { Av } from '../f3/comunes';
import { useEditarPrivacidad } from './editar-privacidad';
import { Boton, Confirma, Fila, FilaInterruptor, FilaRadio, Grupo, MarcoApp, NoCargo, Seccion } from './piezas';

const OPCIONES: { valor: Visibilidad; texto: string; detalle?: string }[] = [
  { valor: 'todos', texto: 'Todos' },
  { valor: 'seguidos', texto: 'Personas que sigo', detalle: 'Los demás te mandan una solicitud y tú decides' },
  { valor: 'nadie', texto: 'Nadie' },
];

const Nota = ({ children }: { children: string }) => <p className="cc-pie cc-suave">{children}</p>;

/** Mientras llega, o si no llegó. */
export function PrivacidadEsperando({ alReintentar }: { alReintentar?: () => void }) {
  return (
    <MarcoApp titulo="Privacidad" atras="/perfil" className="cc-pagina--holgada" {...(alReintentar ? { centrada: true } : {})}>
      {alReintentar ? (
        <NoCargo titulo="No cargó tu privacidad" alReintentar={alReintentar} />
      ) : (
        <div className="cc-privacidad-espera" role="status" aria-label="Cargando tu privacidad">
          {[0, 1, 2].map((i) => (
            <div key={i}>
              <Esqueleto alto={24} ancho="60%" />
              <Esqueleto alto={48} />
              <Esqueleto alto={48} />
            </div>
          ))}
        </div>
      )}
    </MarcoApp>
  );
}

export function PrivacidadCelular({ inicial }: { inicial: Privacidad }) {
  const { borrador, cambiar, bloqueados, cambios, guardando, guardar, salirA, setSalirA, salir, guardarYSalir, desbloquear, setDesbloquear, confirmarDesbloqueo } = useEditarPrivacidad(inicial);
  return (
    <MarcoApp
      titulo="Privacidad"
      atras={cambios ? () => setSalirA('/perfil') : '/perfil'}
      className="cc-pagina--holgada"
      dock={
        <Boton deshabilitado={!cambios} cargando={guardando} alTocar={() => void guardar()}>
          {guardando ? 'Guardando…' : 'Guardar'}
        </Boton>
      }
    >
      <Seccion titulo="Qué ven otros compradores">
        <Grupo className="cc-grupo--altas">
          <Fila icono="perfil" titulo="Alias" detalle="Siempre visible" derecha={<Icono nombre="candado" tam={20} className="cc-check" />} />
          <FilaInterruptor icono="imagen" titulo="Foto" activo={borrador.mostrarFoto} alCambiar={(v) => cambiar({ mostrarFoto: v })} />
          <FilaInterruptor icono="guardar" titulo="Intereses" activo={borrador.mostrarIntereses} alCambiar={(v) => cambiar({ mostrarIntereses: v })} />
          <FilaInterruptor icono="usuarios" titulo="Grupos" activo={borrador.mostrarGrupos ?? false} alCambiar={(v) => cambiar({ mostrarGrupos: v })} />
          <FilaInterruptor icono="boleto" titulo="Rifas en las que voy" detalle="Nunca tus números ni cuánto gastas" activo={borrador.mostrarRifas ?? false} alCambiar={(v) => cambiar({ mostrarRifas: v })} />
          <FilaInterruptor icono="seguir" titulo="A quién sigo" activo={borrador.mostrarSiguiendo} alCambiar={(v) => cambiar({ mostrarSiguiendo: v })} />
          <FilaInterruptor icono="ganador" titulo="Premios ganados" detalle="La rifa, nunca el valor" activo={borrador.mostrarPremios} alCambiar={(v) => cambiar({ mostrarPremios: v })} />
        </Grupo>
        <Nota>Tu nombre, documento, celular, correo y lo que gastas nunca se muestran.</Nota>
      </Seccion>

      <Seccion titulo="Quién puede escribirte">
        <Grupo radios etiqueta="Quién puede escribirte">
          {OPCIONES.map((o) => (
            <FilaRadio key={o.valor} texto={o.texto} {...(o.detalle ? { detalle: o.detalle } : {})} elegida={borrador.quienPuedeEscribir === o.valor} alTocar={() => cambiar({ quienPuedeEscribir: o.valor })} />
          ))}
        </Grupo>
        <Nota>Vale también para las invitaciones a grupos. Los canales de tus rifas, tus grupos y los avisos de Clover siguen igual.</Nota>
      </Seccion>

      <Seccion titulo="Lo que Clover aprende">
        <Grupo>
          <Fila icono="guardar" titulo="Lo que te gusta" detalle="Míralo, cámbialo o apágalo" href="/perfil/intereses" />
        </Grupo>
      </Seccion>

      <Seccion titulo={`Bloqueados · ${bloqueados.length}`}>
        {bloqueados.length === 0 ? (
          <p className="cc-cuerpo cc-suave">No has bloqueado a nadie.</p>
        ) : (
          <Grupo>
            {bloqueados.map((b) => (
              <Fila
                key={b.id}
                titulo={b.alias}
                detalle={b.desde}
                izquierda={<Av nombre={b.alias} tam={40} apagado />}
                derecha={
                  <Boton compacto variante="secundario" etiqueta={`Desbloquear a ${b.alias}`} alTocar={() => setDesbloquear(b)}>
                    Desbloquear
                  </Boton>
                }
              />
            ))}
          </Grupo>
        )}
        <Nota>No pueden escribirte, ver tu perfil ni invitarte a grupos. No les avisamos.</Nota>
      </Seccion>

      {salirA !== null && (
        <Confirma
          titulo="¿Salir sin guardar?"
          texto="Cambiaste tu privacidad y todavía no la guardas."
          alCerrar={() => setSalirA(null)}
          confirmar={{ texto: 'Guardar y salir', alTocar: () => void guardarYSalir(), cargando: guardando }}
          cancelar={{ texto: 'Salir sin guardar', alTocar: salir }}
        />
      )}
      {desbloquear && (
        <Confirma
          titulo={`¿Desbloquear a ${desbloquear.alias}?`}
          texto="Podrá volver a escribirte según lo que elegiste arriba."
          alCerrar={() => setDesbloquear(null)}
          confirmar={{ texto: 'Desbloquear', alTocar: () => void confirmarDesbloqueo() }}
          cancelar={{ texto: 'Cancelar' }}
        />
      )}
    </MarcoApp>
  );
}
