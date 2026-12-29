"""Qué producto y qué marca declaró el rifador: solo lo que está escrito, sin adivinar."""

import pytest

from app.modulos.catalogo.listas_base import CATEGORIAS_BASE
from app.modulos.social_contenido.vision import catalogo, texto


@pytest.mark.parametrize(
    ("categoria", "nombre", "producto", "marca"),
    [
        ("motos", "Yamaha NMAX Connected 2026", "moto-scooter", "yamaha"),
        ("motos", "Moto Yamaha MT-03", "moto-urbana", "yamaha"),
        ("motos", "Yamaha MT03 cero kilómetros", "moto-urbana", "yamaha"),
        ("motos", "Moto Yamaha R15 V4", "moto-deportiva", "yamaha"),
        ("motos", "Honda XR 150L", None, "honda"),  # «150L» no es un modelo de la lista: no se adivina
        ("motos", "Honda XR150", "moto-todoterreno", "honda"),
        ("motos", "Moto eléctrica Honda", "moto-electrica", "honda"),
        ("motos", "Moto 0 km", None, None),
        ("motos", "Moto Hero Splendor", None, "hero"),
        ("carros", "Camioneta Toyota Hilux doble cabina", "carro-camioneta", "toyota"),
        ("carros", "Camioneta Mazda CX-5", "carro-suv", "mazda"),
        ("carros", "Mazda 3 sedán", "carro-automovil", "mazda"),
        ("carros", "Kia Rio 2025", "carro-automovil", "kia"),
        ("carros", "BYD Dolphin", "carro-electrico", "byd"),
        ("celulares", "iPhone 17 Pro Max", "celular-iphone", "apple"),
        ("celulares", "Samsung Galaxy S26", "celular-android", "samsung"),
        ("celulares", "Celular vivo Y29", None, "vivo"),
        ("celulares", "Celular nuevo en vivo y en directo", None, None),
        ("computadores-y-tecnologia", "Samsung Galaxy Tab S10", "tableta", "samsung"),
        ("computadores-y-tecnologia", "MacBook Air M4", "computador-portatil", "apple"),
        ("computadores-y-tecnologia", "Portátil HP y audífonos JBL", None, None),  # dos productos y dos marcas
        ("electrodomesticos", "Televisor LG de 65 pulgadas", "televisor", "lg"),
        ("electrodomesticos", "Televisores Samsung", "televisor", "samsung"),
        ("bicicletas-y-deporte", "Bicicleta eléctrica", "movilidad-electrica", None),
        ("bicicletas-y-deporte", "Bicicleta Trek Marlin 5", "bicicleta", "trek"),
        ("videojuegos", "PlayStation 5 Slim", "consola", "sony"),
        ("videojuegos", "PS5 con dos controles", "consola", "sony"),
        ("instrumentos-musicales", "Guitarra eléctrica Fender", "guitarra", "fender"),
        ("herramientas", "Taladro percutor DeWalt", "herramienta-electrica", "dewalt"),
        ("viajes", "Viaje a San Andrés para dos", "viaje", None),
        ("vivienda", "Apartamento en Medellín con sala y comedor", "vivienda", None),
        ("vivienda", "Casa Honda", "vivienda", None),  # la marca no es de esa categoría
        (None, "Yamaha NMAX", None, None),
    ],
)
def test_lee_lo_que_declaro_el_rifador(categoria, nombre, producto, marca) -> None:
    assert texto.leer(categoria, nombre, None) == (producto, marca)


def test_la_descripcion_solo_ayuda_si_el_nombre_no_dice() -> None:
    assert texto.leer("motos", "La moto de tus sueños", "Es una Yamaha NMAX modelo 2026.") == ("moto-scooter", "yamaha")
    assert texto.leer("motos", "Honda XR150", "La cambiamos por una Yamaha scooter si quieres.") == (
        "moto-todoterreno",
        "honda",
    )
    # Un modelo de dos letras en la descripción, sin su marca, puede ser cualquier cosa.
    assert texto.leer("carros", "Carro familiar", "Para pasear al río con la familia.") == (None, None)


def test_el_catalogo_esta_bien_armado() -> None:
    categorias = {c["codigo"] for c in CATEGORIAS_BASE}
    assert len(catalogo.PRODUCTO) == len(catalogo.PRODUCTOS) and len(catalogo.MARCA) == len(catalogo.MARCAS)
    for p in catalogo.PRODUCTOS:
        assert p.categoria in categorias and p.palabras and len(p.codigo) <= 40, p.codigo
        assert all(texto.llano(w) == w for w in p.palabras), p.codigo
    for m in catalogo.MARCAS:
        assert set(m.categorias) <= categorias, m.codigo
        for palabra, producto in m.propias:
            assert catalogo.PRODUCTO[producto].categoria in m.categorias, (m.codigo, palabra)
    # Cada producto se lee por su propio nombre.
    for p in catalogo.PRODUCTOS:
        assert texto.leer(p.categoria, p.palabras[0], None)[0] == p.codigo


@pytest.mark.parametrize(
    ("categoria", "nombre", "producto", "marca"),
    [
        ("computadores-y-tecnologia", "Televisor LG de 65 pulgadas", "televisor", "lg"),
        ("celulares", "Audífonos inalámbricos JBL", "audifonos-y-parlantes", "jbl"),
        ("celulares", "Tableta Lenovo de 11 pulgadas", "tableta", "lenovo"),
        ("electrodomesticos", "Barra de sonido Sony", "audifonos-y-parlantes", "sony"),
        ("videojuegos", "Computador portátil MSI", "computador-portatil", "msi"),
        # Lo propio de la categoría manda: los audífonos vienen de regalo.
        ("celulares", "iPhone 16 con audífonos", "celular-iphone", "apple"),
        ("celulares", "Celular de 256 GB con audífonos", None, None),
        ("hogar-y-muebles", "Televisor de 65 pulgadas", None, None),
    ],
)
def test_reconoce_lo_que_quedo_en_una_categoria_vecina(categoria, nombre, producto, marca) -> None:
    assert texto.leer(categoria, nombre, None) == (producto, marca)
