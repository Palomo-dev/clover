"use client";
/* eslint-disable @next/next/no-html-link-for-pages -- «Volver» recarga la página a propósito: así se borran el usuario y el código escritos. */
/**
 * A1 · Ingreso: usuario y contraseña, código de 6 cifras y cuenta bloqueada, con la marca
 * a la izquierda. Usa las acciones comunes `ingresar` y `verificarCodigo`.
 */
import { useActionState, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { Datos } from "@clover/ui-web";
import { ingresar, verificarCodigo, type EstadoIngreso } from "@/acciones/sesion";
import { Dialogo } from "@/locales/Dialogo";
import { CajaIcono, Giro } from "@/locales/estados";
import { Icono } from "@/locales/Icono";

export type VistaIngreso = "usuario" | "codigo" | "bloqueada";

function Marco({ children }: { children: React.ReactNode }) {
  return (
    <div className="pn-ingreso">
      <aside className="pn-ingreso__marca">
        <p className="pn-ingreso__logo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/marca/clover_simbolo_negativo_sinfondo.svg" alt="" width={40} height={40} />
          <b>Clover</b>
          <span className="cl-etiqueta cl-etiqueta--exito">Panel</span>
        </p>
        <span className="pn-ingreso__giro">
          <Giro lado={420} />
        </span>
        <div className="pn-ingreso__frase">
          <p>Cada decisión deja huella.</p>
          <p>Todo lo que haces en el panel queda en la bitácora con tu usuario, la fecha y la hora.</p>
        </div>
      </aside>
      <main className="pn-ingreso__area">
        <div className="pn-ingreso__columna">{children}</div>
      </main>
    </div>
  );
}

function Fallo({ id, texto }: { id: string; texto: string }) {
  return (
    <p className="cl-campo__error" id={id} role="alert">
      {texto}
    </p>
  );
}

function Nota({ texto, icono }: { texto: string; icono: "reloj" | "info" }) {
  return (
    <div className="pn-nota is-bien pn-ingreso__nota" role="note">
      <Icono nombre={icono} />
      <p>{texto}</p>
    </div>
  );
}

/** Explicación sin formulario: «Pídele una nueva a un superadministrador». */
function Explica({ titulo, detalle, abierto, alCerrar }: { titulo: string; detalle: string; abierto: boolean; alCerrar: () => void }) {
  return (
    <Dialogo titulo={titulo} detalle={detalle} abierto={abierto} alCerrar={alCerrar} ancho={460}>
      <div className="pn-dialogo__pie">
        <button type="button" className="cl-btn" onClick={alCerrar}>
          Entendido
        </button>
      </div>
    </Dialogo>
  );
}

function PasoUsuario({
  accion,
  estado,
  enviando,
  inactividad,
  reemplazada = false,
  conContrasena,
  codigoPorCorreo,
  minutosInactividad,
}: {
  accion: (fd: FormData) => void;
  estado: EstadoIngreso;
  enviando: boolean;
  inactividad: boolean;
  /** Coljuegos A-06: la misma persona abrió el panel en otro dispositivo. */
  reemplazada?: boolean;
  /** Pide la contraseña en el paso 1 (con datos de ejemplo y con la API). */
  conContrasena: boolean;
  /** Con la API el código del paso 2 llega al correo, no a una app autenticadora. */
  codigoPorCorreo: boolean;
  minutosInactividad: number;
}) {
  const [ver, setVer] = useState(false);
  const [olvido, setOlvido] = useState(false);
  const error = estado.error;
  return (
    <form aria-label="Entrar al panel" action={accion} aria-busy={enviando}>
      {inactividad && <Nota icono="reloj" texto={`Cerramos tu sesión porque pasaron ${minutosInactividad} minutos sin actividad. Entra de nuevo.`} />}
      {reemplazada && (
        <Nota icono="info" texto="Abriste el panel en otro dispositivo. Solo puede haber una sesión abierta: cerramos esta. Si quieres seguir aquí, entra de nuevo." />
      )}
      <p className="pn-ingreso__paso">Paso 1 de 2</p>
      <h1 className="cl-h1">Entra al panel</h1>
      <p className="pn-tenue">
        {codigoPorCorreo
          ? "Usa tu usuario del equipo. Después te pedimos el código que te enviamos al correo."
          : "Usa tu usuario del equipo. Después te pedimos el código de tu app autenticadora."}
      </p>
      <div className="pn-ingreso__campos">
        <div className={`cl-campo${error ? " is-error" : ""}`}>
          <label className="cl-campo__etiqueta" htmlFor="a1-usuario">
            Usuario
          </label>
          <span className="cl-entrada">
            <input
              id="a1-usuario"
              name="usuario"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              defaultValue={estado.usuario ?? ""}
              disabled={enviando}
              required
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "a1-error" : undefined}
            />
          </span>
          {error && !conContrasena && <Fallo id="a1-error" texto={error} />}
        </div>
        {conContrasena && (
          <div className={`cl-campo${error ? " is-error" : ""}`}>
            <label className="cl-campo__etiqueta" htmlFor="a1-clave">
              Contraseña
            </label>
            <span className="cl-entrada">
              <input
                id="a1-clave"
                name="contrasena"
                type={ver ? "text" : "password"}
                autoComplete="current-password"
                disabled={enviando}
                required
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? "a1-error" : undefined}
              />
              <button type="button" className="pn-ingreso__ojo" aria-label={ver ? "Ocultar contraseña" : "Mostrar contraseña"} aria-pressed={ver} onClick={() => setVer((v) => !v)}>
                <Icono nombre={ver ? "ojo-tachado" : "ojo"} tam={20} />
              </button>
            </span>
            {error && <Fallo id="a1-error" texto={error} />}
          </div>
        )}
      </div>
      <div className="pn-ingreso__pie">
        <button type="submit" className="cl-btn cl-btn--compra" disabled={enviando}>
          {enviando ? "Verificando…" : "Continuar"}
        </button>
        {conContrasena && (
          <button type="button" className="cl-enlace pn-boton-enlace" aria-haspopup="dialog" onClick={() => setOlvido(true)}>
            ¿Olvidaste tu contraseña?
          </button>
        )}
      </div>
      <Explica
        titulo="Pídele una nueva a un superadministrador"
        detalle="Por seguridad no se cambia desde aquí. Verifica que eres tú, te da una contraseña temporal y la cambias al entrar. Queda en la bitácora."
        abierto={olvido}
        alCerrar={() => setOlvido(false)}
      />
    </form>
  );
}

function CampoCodigo({ invalido, enviando }: { invalido: boolean; enviando: boolean }) {
  const [cifras, setCifras] = useState<string[]>(["", "", "", "", "", ""]);
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const poner = (i: number, v: string) => {
    const d = v.replace(/\D/g, "").slice(-1);
    setCifras((c) => c.map((x, j) => (j === i ? d : x)));
    if (d && i < 5) refs.current[i + 1]?.focus();
  };
  const pegar = (e: ClipboardEvent<HTMLInputElement>) => {
    const d = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!d) return;
    e.preventDefault();
    setCifras(Array.from({ length: 6 }, (_, j) => d[j] ?? ""));
    refs.current[Math.min(d.length, 5)]?.focus();
  };
  const tecla = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !cifras[i] && i > 0) refs.current[i - 1]?.focus();
  };
  return (
    <>
      <input type="hidden" name="codigo" value={cifras.join("")} />
      <div className={`cl-codigo${invalido ? " is-error" : ""}`}>
        {cifras.map((c, i) => (
          <input
            key={i}
            ref={(el) => {
              refs.current[i] = el;
            }}
            aria-label={`Cifra ${i + 1}`}
            inputMode="numeric"
            autoComplete={i === 0 ? "one-time-code" : "off"}
            maxLength={1}
            value={c}
            disabled={enviando}
            aria-invalid={invalido ? true : undefined}
            aria-describedby={invalido ? "a1-error-codigo" : "a1-ayuda-codigo"}
            onChange={(e) => poner(i, e.target.value)}
            onPaste={pegar}
            onKeyDown={(e) => tecla(i, e)}
          />
        ))}
      </div>
    </>
  );
}

function PasoCodigo({ inicial, porCorreo = false, minutosInactividad }: { inicial: EstadoIngreso; /** Con la API el código llega al correo. */ porCorreo?: boolean; minutosInactividad: number }) {
  const [estado, accion, enviando] = useActionState(verificarCodigo, inicial);
  const [sinApp, setSinApp] = useState(false);
  const error = estado.error;
  const vencio = estado.paso === 1;
  return (
    <form aria-label="Segundo paso" action={accion} aria-busy={enviando}>
      <p className="pn-ingreso__paso">Paso 2 de 2</p>
      <h1 className="cl-h1">{porCorreo ? "Escribe el código que te enviamos" : "Escribe el código de tu app"}</h1>
      <p className="pn-tenue">
        {porCorreo ? (
          <>Te lo enviamos {inicial.destino ?? "a tu correo"}. Tiene 6 cifras y sirve una sola vez.</>
        ) : (
          <>
            Abre la app autenticadora que vinculaste a <b className="pn-fuerte">{inicial.usuario ?? "tu usuario"}</b> y escribe el código de 6 cifras de «Clover Panel».
          </>
        )}
      </p>
      <fieldset className="pn-ingreso__campos">
        <legend className="cl-solo-lector">Código de verificación</legend>
        <CampoCodigo invalido={!!error} enviando={enviando} />
        {error ? (
          <Fallo id="a1-error-codigo" texto={error} />
        ) : (
          <p className="cl-campo__ayuda" id="a1-ayuda-codigo">
            {porCorreo ? "Vence en pocos minutos. No lo compartas con nadie, tampoco con el equipo." : "Cambia cada 30 segundos. No lo compartas con nadie, tampoco con el equipo."}
          </p>
        )}
      </fieldset>
      <div className="pn-ingreso__pie">
        {vencio ? (
          <a className="cl-btn cl-btn--compra" href="/ingreso">
            Volver a entrar
          </a>
        ) : (
          <>
            <button type="submit" className="cl-btn cl-btn--compra" disabled={enviando}>
              {enviando ? "Verificando…" : "Entrar"}
            </button>
            <a className="cl-btn cl-btn--secundario" href="/ingreso">
              Usar otro usuario
            </a>
          </>
        )}
        {!porCorreo && (
          <button type="button" className="cl-enlace pn-boton-enlace" aria-haspopup="dialog" onClick={() => setSinApp(true)}>
            ¿No tienes tu app?
          </button>
        )}
      </div>
      <p className="pn-ingreso__sesion">La sesión se cierra sola tras {minutosInactividad} minutos sin actividad.</p>
      <Explica
        titulo="Vuelve a vincular tu app"
        detalle="Un superadministrador verifica que eres tú y te da un código de vinculación que sirve una sola vez. Mientras tanto no puedes entrar."
        abierto={sinApp}
        alCerrar={() => setSinApp(false)}
      />
    </form>
  );
}

export function CuentaBloqueada({ usuario, cuando }: { usuario: string; cuando: string }) {
  return (
    <div role="alert" className="pn-ingreso__bloqueo">
      <CajaIcono nombre="candado" grande tono="mal" />
      <h1 className="cl-h1">Bloqueamos tu cuenta</h1>
      <p>Hubo 5 intentos fallidos seguidos con el usuario {usuario}.</p>
      <Datos
        columnas={2}
        filas={[
          { etiqueta: "Bloqueada", valor: cuando },
          { etiqueta: "Intentos fallidos", valor: "5" },
        ]}
      />
      <p className="pn-tenue">
        Para desbloquearla, un superadministrador tiene que verificar que eres tú. Si no fuiste tú quien intentó entrar, díselo también: revisaremos la bitácora.
      </p>
      <a className="cl-btn cl-btn--secundario" href="/ingreso">
        Volver al inicio
      </a>
    </div>
  );
}

export function Ingreso({
  vista,
  usuarioInicial,
  inactividad,
  reemplazada = false,
  ahora,
  conContrasena = true,
  codigoPorCorreo = false,
  minutosInactividad = 30,
}: {
  vista: VistaIngreso;
  usuarioInicial?: string;
  inactividad: boolean;
  /** Coljuegos A-06 (`/ingreso?motivo=reemplazada`). */
  reemplazada?: boolean;
  ahora: string;
  conContrasena?: boolean;
  codigoPorCorreo?: boolean;
  minutosInactividad?: number;
}) {
  const [estado, accion, enviando] = useActionState(ingresar, { paso: 1, ...(usuarioInicial ? { usuario: usuarioInicial } : {}) } as EstadoIngreso);
  const bloqueada = vista === "bloqueada" || estado.bloqueada;
  const paso2 = vista === "codigo" || estado.paso === 2;
  if (bloqueada) {
    return (
      <Marco>
        <CuentaBloqueada usuario={estado.usuario ?? usuarioInicial ?? "tu usuario"} cuando={ahora} />
      </Marco>
    );
  }
  if (paso2) {
    return (
      <Marco>
        <PasoCodigo
          inicial={estado.paso === 2 ? estado : { paso: 2, ...(usuarioInicial ? { usuario: usuarioInicial } : {}) }}
          porCorreo={codigoPorCorreo || !conContrasena}
          minutosInactividad={minutosInactividad}
        />
      </Marco>
    );
  }
  return (
    <Marco>
      <PasoUsuario
        accion={accion}
        estado={estado}
        enviando={enviando}
        inactividad={inactividad}
        reemplazada={reemplazada}
        conContrasena={conContrasena}
        codigoPorCorreo={codigoPorCorreo}
        minutosInactividad={minutosInactividad}
      />
    </Marco>
  );
}
