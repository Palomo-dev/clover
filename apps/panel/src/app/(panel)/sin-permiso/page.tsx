import Link from "next/link";

export const metadata = { title: "Sin permiso" };

export default function SinPermiso() {
  return (
    <div className="cl-estado" role="alert" style={{ margin: "auto" }}>
      <h1 className="cl-estado__titulo">Tu rol no tiene acceso a esta pantalla.</h1>
      <p className="cl-estado__texto">Si lo necesitas, pídeselo a un superadministrador. Queda en la bitácora.</p>
      <p className="cl-estado__codigo">ERR-403</p>
      <div className="cl-grupo-botones">
        <Link className="cl-btn cl-btn--secundario" href="/">
          Volver al inicio
        </Link>
      </div>
    </div>
  );
}
