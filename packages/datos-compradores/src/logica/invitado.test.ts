import { describe, expect, it, vi } from 'vitest';
import { CODIGO_EJEMPLO, crearRepositorioEjemplo } from '../ejemplo';
import { ErrorDatos, type RepositorioCompradores } from '../repositorio';
import { conInvitado, leerInvitado } from './invitado';

function armar(sesionIniciada = false) {
  let texto: string | null = null;
  const real = crearRepositorioEjemplo({ latenciaMs: 0, sesionIniciada });
  const almacen = { leer: () => texto, guardar: (t: string) => void (texto = t) };
  return { real, almacen, repo: conInvitado(real, almacen), equipo: () => leerInvitado(texto) };
}
const CORREO = 'laura@ejemplo.com';
/** Ingresa con el código de ejemplo que acepta el repositorio. */
const ingresar = async (repo: ReturnType<typeof armar>['repo']) => {
  await repo.enviarCodigo(CORREO);
  return repo.verificarCodigo(CORREO, CODIGO_EJEMPLO);
};

describe('sin cuenta', () => {
  it('seguir, guardar e intereses quedan en el equipo y se ven al volver a cargar', async () => {
    const { repo, equipo } = armar();
    const [, uno] = await repo.descubrir();
    if (!uno) throw new Error('faltan videos');
    await repo.seguir(uno.rifador.id, true);
    await repo.guardarRifa(uno.rifa.id, true);
    await repo.guardarIntereses(['Hogar']);
    expect(equipo()).toEqual({ intereses: ['Hogar'], guardadas: [uno.rifa.id], siguiendo: [uno.rifador.id] });
    expect((await repo.descubrir()).find((x) => x.rifa.id === uno.rifa.id)).toMatchObject({ siguiendo: true, guardada: true });
    expect(await repo.rifasGuardadas()).toEqual([uno.rifa.id]);
    expect((await repo.rifador(uno.rifador.id)).loSigo).toBe(true);
    await repo.seguir(uno.rifador.id, false);
    await repo.guardarRifa(uno.rifa.id, false);
    expect(equipo()).toEqual({ intereses: ['Hogar'], guardadas: [], siguiendo: [] });
  });

  it('lo que le gusta sale primero en las recomendadas; los otros órdenes no cambian', async () => {
    const { repo, real } = armar();
    await repo.guardarIntereses(['Tecnología']);
    const recomendadas = await repo.rifas();
    const suyas = recomendadas.filter((r) => r.categoria === 'Tecnología').length;
    expect(suyas).toBeGreaterThan(0);
    expect(recomendadas.slice(0, suyas).every((r) => r.categoria === 'Tecnología')).toBe(true);
    expect((await repo.rifas({ orden: 'precio_menor' })).map((r) => r.id)).toEqual((await real.rifas({ orden: 'precio_menor' })).map((r) => r.id));
  });

  it('un error que no es de sesión se muestra: no se guarda a escondidas', async () => {
    const { repo, real, almacen, equipo } = armar();
    const otro: RepositorioCompradores = conInvitado({ ...real, seguir: () => Promise.reject(new ErrorDatos('sin_conexion')) }, almacen);
    await expect(otro.seguir('x', true)).rejects.toMatchObject({ codigo: 'sin_conexion' });
    expect(equipo().siguiendo).toEqual([]);
    await expect(repo.preguntar('moto-yamaha-mt03', '¿Es nueva la moto?')).rejects.toMatchObject({ codigo: 'sin_sesion' });
  });
});

describe('al ingresar', () => {
  it('todo pasa a la cuenta, los intereses se suman y el equipo queda limpio', async () => {
    const { repo, real, equipo } = armar();
    await repo.seguir('celulares-del-eje', true);
    await repo.guardarRifa('moto-yamaha-mt03', true);
    await repo.guardarIntereses(['Viajes']);
    expect((await ingresar(repo)).existe).toBe(true);
    expect(equipo()).toEqual({ intereses: [], guardadas: [], siguiendo: [] });
    const c = await real.sesion();
    expect(c?.siguiendo).toContain('celulares-del-eje');
    expect(c?.intereses).toEqual(expect.arrayContaining(['Motos', 'Viajes']));
    expect(await real.rifasGuardadas()).toContain('moto-yamaha-mt03');
  });

  it('lo que falla por la conexión espera; lo que ya no existe se olvida; ingresar nunca falla por esto', async () => {
    const { real, almacen, equipo } = armar();
    almacen.guardar(JSON.stringify({ guardadas: ['ya-no-esta', 'moto-yamaha-mt03'], siguiendo: ['celulares-del-eje'] }));
    const seguir = vi.fn(() => Promise.reject(new ErrorDatos('sin_conexion')));
    await ingresar(conInvitado({ ...real, seguir }, almacen));
    expect(equipo()).toEqual({ intereses: [], guardadas: [], siguiendo: ['celulares-del-eje'] });
    // La próxima vez que abre la app, ya con conexión.
    await conInvitado(real, almacen).sesion();
    expect(equipo().siguiendo).toEqual([]);
    expect((await real.sesion())?.siguiendo).toContain('celulares-del-eje');
  });

  it('un texto dañado no rompe nada', () => {
    expect(leerInvitado('{mal')).toEqual({ intereses: [], guardadas: [], siguiendo: [] });
    expect(leerInvitado('null')).toEqual({ intereses: [], guardadas: [], siguiendo: [] });
  });
});
