import Link from "next/link";

export default function NoEncontrada() {
  return (
    <main className="cl-estado" style={{ minHeight: "100dvh", justifyContent: "center" }}>
      <h1 className="cl-estado__titulo">No encontramos esta página.</h1>
      <p className="cl-estado__codigo">ERR-404</p>
      <div className="cl-grupo-botones">
        <Link className="cl-btn cl-btn--secundario" href="/">
          Volver al inicio
        </Link>
      </div>
    </main>
  );
}
