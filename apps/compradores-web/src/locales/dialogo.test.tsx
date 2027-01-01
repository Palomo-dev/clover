/** El foco del diálogo: va al campo cuando la hoja es para escribir y no se sale al teclear. */
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Dialogo } from './dialogo';

afterEach(cleanup);

function Hoja() {
  const [texto, setTexto] = useState('');
  const [abierto, setAbierto] = useState(true);
  return (
    <Dialogo abierto={abierto} alCerrar={() => setAbierto(false)} titulo="Haz tu pregunta">
      <div data-escribir>
        <textarea aria-label="Tu pregunta" value={texto} onChange={(e) => setTexto(e.target.value)} />
      </div>
    </Dialogo>
  );
}

describe('Dialogo', () => {
  it('deja el foco en el campo mientras se escribe y cierra con Escape', () => {
    render(<Hoja />);
    const campo = screen.getByLabelText('Tu pregunta');
    expect(document.activeElement).toBe(campo);
    fireEvent.change(campo, { target: { value: 'H' } });
    expect(document.activeElement).toBe(campo);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
