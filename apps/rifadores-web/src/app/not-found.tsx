import Link from 'next/link';

export default function NoEncontrada() {
  return (
    <main id="contenido" className="r-estado" style={{ minHeight: '100vh' }}>
      <p className="cl-h2">No encontramos esta página</p>
      <p className="cl-texto-2">Puede que el enlace esté incompleto o que la página ya no exista.</p>
      <Link className="cl-btn" href="/inicio">Ir a Inicio</Link>
    </main>
  );
}
