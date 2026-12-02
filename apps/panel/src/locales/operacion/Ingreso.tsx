"use client";
/**
 * A1 · Ingreso en negativo: paso 1 (usuario y contraseña), paso 2 (código de 6 cifras)
 * y cuenta bloqueada. Usa las acciones comunes `ingresar` y `verificarCodigo`.
 */
import { useActionState, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { ingresar, verificarCodigo, type EstadoIngreso } from "@/acciones/sesion";
import { Icono } from "@/locales/Icono";

export type VistaIngreso = "usuario" | "codigo" | "bloqueada";

function Marco({ children, pie, entorno }: { children: React.ReactNode; pie: string; entorno: string }) {
  return (
    <section className="cl-negativo px-ingreso" aria-label="Ingreso al panel">
      <div className="px-ingreso__marca">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="px-ingreso__logo" src="/marca/clover_vertical_negativo_sinfondo.svg" alt="Clover" />
        <p className="cl-rotulo">Panel de administración</p>
      </div>
      <div className="px-ingreso__columna">{children}</div>
      <p className="px-ingreso__pie cl-pie cl-texto-2">{pie}</p>
      <p className="px-ingreso__entorno cl-pie cl-mono cl-texto-2">Entorno: {entorno}</p>
    </section>
  );
}

function ErrorNegativo({ id, texto }: { id: string; texto: string }) {
  return (
    <p className="px-error-negativo" id={id} role="alert">
      <Icono nombre="error-circulo" tam={16} />
      <span>{texto}</span>
    </p>
  );
}

function AvisoNegativo({ id, texto, icono }: { id?: string; texto: string; icono?: "reloj" | "info" | "celular" }) {
  return (
    <div className="px-aviso-negativo" id={id} role="note">
      {icono && <Icono nombre={icono} tam={16} />}
      <p className="cl-pie">{texto}</p>
    </div>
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
    <form className="px-ingreso__form" aria-label="Entrar al panel" action={accion} aria-busy={enviando}>
      {inactividad && <AvisoNegativo icono="reloj" texto={`Cerramos tu sesión porque pasaron ${minutosInactividad} minutos sin actividad. Entra de nuevo.`} />}
      {reemplazada && (
        <AvisoNegativo icono="celular" texto="Abriste el panel en otro dispositivo. Solo puede haber una sesión abierta: cerramos esta. Si quieres seguir aquí, entra de nuevo." />
      )}
      <div className="px-ingreso__titulo">
        <p className="cl-rotulo">Paso 1 de 2</p>
        <h1 className="cl-h1">Entra al panel</h1>
        <p className="cl-cuerpo cl-texto-2">
          {codigoPorCorreo
            ? "Usa tu usuario del equipo y tu contraseña. Después te pedimos el código que te enviamos al correo."
            : "Usa tu usuario del equipo. Después te pedimos el código de tu app autenticadora."}
        </p>
      </div>
      <div className={`cl-campo${error ? " is-error" : ""}`}>
        <label className="cl-campo__etiqueta" htmlFor="a1-usuario">
          Usuario
        </label>
        <span className="cl-entrada cl-entrada--mono">
          <input
            id="a1-usuario"
            name="usuario"
            autoComplete="username"
            defaultValue={estado.usuario ?? ""}
            disabled={enviando}
            required
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "a1-error" : undefined}
          />
        </span>
      </div>
      {conContrasena && (
      <div className={`cl-campo${error ? " is-error" : ""}`}>
        <label className="cl-campo__etiqueta" htmlFor="a1-clave">
          Contraseña
        </label>
        <span className="cl-entrada" style={{ paddingRight: 4 }}>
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
          <button
            type="button"
            className="cl-btn-icono"
            style={{ width: 40, height: 40 }}
            aria-label={ver ? "Ocultar contraseña" : "Mostrar contraseña"}
            aria-pressed={ver}
            onClick={() => setVer((v) => !v)}
          >
            <Icono nombre="ojo" />
          </button>
        </span>
        <button
          type="button"
          className="px-enlace cl-pie px-boton-enlace"
          style={{ alignSelf: "flex-end" }}
          aria-expanded={olvido}
          aria-controls="a1-olvido"
          onClick={() => setOlvido((v) => !v)}
        >
          ¿Olvidaste tu contraseña?
        </button>
        {olvido && (
          <AvisoNegativo
            id="a1-olvido"
            texto="Pídele a un superadministrador del equipo que te envíe un enlace para crear una nueva. El enlace vence en 30 minutos. Por seguridad, el panel no la restablece solo con tu correo."
          />
        )}
      </div>
      )}
      <button type="submit" className="cl-btn cl-btn--bloque" disabled={enviando}>
        {enviando ? "Verificando…" : "Continuar"}
      </button>
      {error && <ErrorNegativo id="a1-error" texto={error} />}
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

function PasoCodigo({ inicial, porCorreo = false }: { inicial: EstadoIngreso; /** Con la API el código llega al correo. */ porCorreo?: boolean }) {
  const [estado, accion, enviando] = useActionState(verificarCodigo, inicial);
  const [sinApp, setSinApp] = useState(false);
  const error = estado.error;
  const vencio = estado.paso === 1;
  return (
    <form className="px-ingreso__form" aria-label="Segundo paso" action={accion} aria-busy={enviando}>
      <div className="px-ingreso__titulo">
        <p className="cl-rotulo">Paso 2 de 2</p>
        <h1 className="cl-h1">{porCorreo ? "Escribe el código que te enviamos" : "Escribe el código de tu app"}</h1>
        {porCorreo ? (
          <p className="cl-cuerpo cl-texto-2">
            Te lo enviamos {inicial.destino ?? "a tu correo"}. Tiene 6 cifras y sirve una sola vez.
          </p>
        ) : (
          <p className="cl-cuerpo cl-texto-2">
            Abre la app autenticadora que vinculaste a{" "}
            <b className="cl-mono" style={{ color: "var(--cl-texto)" }}>
              {inicial.usuario ?? "tu usuario"}
            </b>{" "}
            y escribe el código de 6 cifras de «Clover Panel».
          </p>
        )}
      </div>
      <fieldset className="cl-campo" style={{ border: 0, margin: 0, padding: 0 }}>
        <legend className="cl-campo__etiqueta" style={{ padding: 0, marginBottom: 6 }}>
          Código de verificación
        </legend>
        <CampoCodigo invalido={!!error} enviando={enviando} />
        <p className="cl-campo__ayuda" id="a1-ayuda-codigo" style={{ marginTop: 6 }}>
          {porCorreo
            ? "Vence en pocos minutos. No lo compartas con nadie, tampoco con el equipo."
            : "Cambia cada 30 segundos. No lo compartas con nadie, tampoco con el equipo."}
        </p>
      </fieldset>
      {vencio ? (
        <a className="cl-btn cl-btn--bloque" href="/ingreso">
          Volver a entrar
        </a>
      ) : (
        <button type="submit" className="cl-btn cl-btn--bloque" disabled={enviando}>
          {enviando ? "Verificando…" : "Entrar"}
        </button>
      )}
      {error && <ErrorNegativo id="a1-error-codigo" texto={error} />}
      <div className="px-enlaces cl-pie">
        <a className="px-enlace" href="/ingreso">
          Volver y usar otro usuario
        </a>
        {!porCorreo && (
        <button
          type="button"
          className="px-enlace px-boton-enlace"
          aria-expanded={sinApp}
          aria-controls="a1-sin-app"
          onClick={() => setSinApp((v) => !v)}
        >
          ¿No tienes tu app?
        </button>
        )}
      </div>
      {sinApp && (
        <AvisoNegativo
          id="a1-sin-app"
          texto="Pídele a un superadministrador que restablezca tu segundo paso. Tiene que verificar que eres tú; no lo hacemos por correo ni por teléfono."
        />
      )}
    </form>
  );
}

export function CuentaBloqueada({ usuario, cuando }: { usuario: string; cuando: string }) {
  return (
    <div className="px-ingreso__form" role="alert">
      <span className="px-caja-negativo">
        <Icono nombre="candado" />
      </span>
      <div className="px-ingreso__titulo">
        <h1 className="cl-h2">Bloqueamos tu cuenta</h1>
        <p className="cl-cuerpo cl-texto-2">
          Hubo 5 intentos fallidos seguidos con el usuario{" "}
          <b className="cl-mono" style={{ color: "var(--cl-texto)" }}>
            {usuario}
          </b>
          . Por seguridad, la cuenta quedó bloqueada.
        </p>
      </div>
      <dl className="px-datos-negativo">
        <div>
          <dt>Bloqueada</dt>
          <dd className="cl-dato">{cuando}</dd>
        </div>
        <div>
          <dt>Intentos fallidos</dt>
          <dd className="cl-dato">5</dd>
        </div>
      </dl>
      <p className="cl-cuerpo cl-texto-2">
        Para desbloquearla, un superadministrador tiene que verificar que eres tú. Si no fuiste tú quien intentó entrar, díselo también: revisaremos la bitácora.
      </p>
      <a className="cl-btn cl-btn--secundario cl-btn--bloque" href="/ingreso">
        Volver al inicio
      </a>
    </div>
  );
}

export function Ingreso({
  entorno,
  vista,
  usuarioInicial,
  inactividad,
  reemplazada = false,
  ahora,
  conContrasena = true,
  codigoPorCorreo = false,
  minutosInactividad = 30,
}: {
  entorno: string;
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
  const pieBitacora = "Toda actividad en el panel queda en la bitácora con tu usuario, la fecha y la hora.";
  if (bloqueada) {
    return (
      <Marco entorno={entorno} pie={pieBitacora}>
        <CuentaBloqueada usuario={estado.usuario ?? usuarioInicial ?? "tu usuario"} cuando={ahora} />
      </Marco>
    );
  }
  if (paso2) {
    return (
      <Marco entorno={entorno} pie={`La sesión se cierra sola tras ${minutosInactividad} minutos sin actividad.`}>
        <PasoCodigo
          inicial={estado.paso === 2 ? estado : { paso: 2, ...(usuarioInicial ? { usuario: usuarioInicial } : {}) }}
          porCorreo={codigoPorCorreo || !conContrasena}
        />
      </Marco>
    );
  }
  return (
    <Marco entorno={entorno} pie={pieBitacora}>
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
