"""La lista cerrada de productos, marcas y tipos de video. Lo que no está aquí no se adivina: queda sin detalle.

- `palabras`: cómo lo escribe un rifador (sin tildes y en minúsculas). Mandan las más largas.
- `frases`: cómo se le describe al modelo de imágenes, en inglés, que es donde mejor lee. Si cambian, hay que volver a
  armar `modelos_ia/frases.npz` con `python -m scripts.armar_frases_vision`; una prueba lo vigila. Sin frases, no se
  distingue a simple vista (un carro eléctrico se ve como cualquier otro) y solo cuenta si está escrito.
"""

from dataclasses import dataclass


@dataclass(frozen=True)
class Producto:
    codigo: str
    nombre: str
    plural: str  # «Porque te gustan {plural}»
    categoria: str
    palabras: tuple[str, ...]
    frases: tuple[str, ...]


@dataclass(frozen=True)
class Marca:
    codigo: str
    nombre: str
    categorias: tuple[str, ...]
    palabras: tuple[str, ...] = ()  # además del nombre: líneas que solo hace esa marca
    propias: tuple[tuple[str, str], ...] = ()  # (palabra, producto): el modelo dice qué producto es
    solo_con: tuple[str, ...] = ()  # palabra corriente (vaio, mini): solo si el texto trae además una de estas


@dataclass(frozen=True)
class Formato:
    codigo: str
    nombre: str
    plural: str  # «Porque ves {plural}»
    frases: tuple[str, ...]


_M, _C, _T, _E, _H = "motos", "carros", "computadores-y-tecnologia", "electrodomesticos", "hogar-y-muebles"
_B, _I, _V, _R = "bicicletas-y-deporte", "instrumentos-musicales", "videojuegos", "herramientas"


def _p(codigo: str, nombre: str, plural: str, categoria: str, palabras: str, *frases: str) -> Producto:
    return Producto(codigo, nombre, plural, categoria, tuple(palabras.split("|")), frases)


PRODUCTOS: tuple[Producto, ...] = (
    _p(
        "moto-deportiva",
        "Moto deportiva",
        "las motos deportivas",
        _M,
        "moto deportiva|motocicleta deportiva|superbike|moto pistera",
        "a photo of a sport motorcycle with full fairing",
        "a racing sportbike",
    ),
    _p(
        "moto-urbana",
        "Moto urbana",
        "las motos urbanas",
        _M,
        "moto urbana|moto de trabajo|moto calle|moto naked|naked",
        "a photo of a naked street motorcycle",
        "a small commuter motorcycle",
    ),
    _p(
        "moto-scooter",
        "Scooter",
        "las motos scooter",
        _M,
        "scooter|motoneta|moto automatica|moto semiautomatica",
        "a photo of a motor scooter with a step-through frame",
        "a moped scooter",
        "a maxi scooter with floorboard and windscreen",
    ),
    _p(
        "moto-todoterreno",
        "Moto todoterreno",
        "las motos todoterreno",
        _M,
        "todoterreno|doble proposito|enduro|motocross|moto de cross|moto trail|moto adventure",
        "a photo of an off-road dirt bike motorcycle",
        "a dual-sport enduro motorcycle",
        "an adventure touring motorcycle",
    ),
    _p(
        "moto-electrica",
        "Moto eléctrica",
        "las motos eléctricas",
        _M,
        "moto electrica|motocicleta electrica|scooter electrica|scooter electrico",
    ),
    _p(
        "carro-automovil",
        "Automóvil",
        "los automóviles",
        _C,
        "automovil|sedan|hatchback|coupe|carro deportivo",
        "a photo of a sedan car",
        "a hatchback car",
    ),
    _p(
        "carro-camioneta",
        "Camioneta de platón",
        "las camionetas",
        _C,
        "pickup|pick up|camioneta de platon|doble cabina|platon",
        "a photo of a pickup truck with an open cargo bed",
    ),
    _p(
        "carro-suv",
        "Camioneta SUV",
        "las camionetas SUV",
        _C,
        "suv|camioneta|crossover|campero",
        "a photo of an SUV car",
        "a compact crossover SUV",
    ),
    _p(
        "carro-electrico",
        "Carro eléctrico o híbrido",
        "los carros eléctricos",
        _C,
        "carro electrico|carro hibrido|automovil electrico|vehiculo electrico|camioneta hibrida|camioneta electrica"
        "|hibrido enchufable",
    ),
    _p(
        "celular-iphone",
        "iPhone",
        "los iPhone",
        "celulares",
        "iphone",
        "a photo of an Apple iPhone",
        "an iPhone with the Apple logo on the back",
    ),
    _p(
        "celular-android",
        "Celular Android",
        "los celulares Android",
        "celulares",
        "celular android|smartphone android",
        "a photo of an Android smartphone",
        "a Samsung Galaxy phone",
        "a Xiaomi phone",
    ),
    _p(
        "computador-portatil",
        "Computador portátil",
        "los computadores portátiles",
        _T,
        "portatil|laptop|notebook|chromebook|ultrabook",
        "a photo of a laptop computer",
    ),
    _p(
        "computador-escritorio",
        "Computador de escritorio",
        "los computadores de escritorio",
        _T,
        "computador de escritorio|pc de escritorio|pc gamer|torre gamer|todo en uno|pc de mesa",
        "a photo of a desktop computer with monitor and tower",
        "a gaming PC tower with RGB lights",
    ),
    _p(
        "tableta",
        "Tableta",
        "las tabletas",
        _T,
        "tableta|tablet|tabletas",
        "a photo of a tablet computer",
        "an iPad tablet",
    ),
    _p(
        "audifonos-y-parlantes",
        "Audífonos y parlantes",
        "los audífonos y parlantes",
        _T,
        "audifonos|parlante|parlantes|barra de sonido|bafle|cabina de sonido|earbuds|diademas",
        "a photo of headphones",
        "wireless earbuds in a charging case",
        "a bluetooth speaker",
    ),
    _p(
        "reloj-inteligente",
        "Reloj inteligente",
        "los relojes inteligentes",
        _T,
        "reloj inteligente|smartwatch|smart watch|banda inteligente",
        "a photo of a smartwatch",
    ),
    _p(
        "camara-o-dron",
        "Cámara o dron",
        "las cámaras y drones",
        _T,
        "camara|camara fotografica|camara de accion|dron|drone",
        "a photo of a digital camera with a lens",
        "a flying camera drone",
        "an action camera",
    ),
    _p(
        "televisor",
        "Televisor",
        "los televisores",
        _E,
        "televisor|televisor smart|smart tv|tv|television",
        "a photo of a flat screen television",
    ),
    _p(
        "nevera",
        "Nevera",
        "las neveras",
        _E,
        "nevera|nevecon|refrigerador|congelador",
        "a photo of a refrigerator",
    ),
    _p(
        "lavadora",
        "Lavadora",
        "las lavadoras",
        _E,
        "lavadora|secadora|lavadora secadora|torre de lavado",
        "a photo of a washing machine",
    ),
    _p(
        "cocina",
        "Estufa u horno",
        "las estufas y hornos",
        _E,
        "estufa|horno|cocina integral|microondas|freidora de aire|air fryer|cubierta de gas|licuadora|cafetera",
        "a photo of a kitchen stove",
        "a microwave oven",
        "an air fryer",
    ),
    _p(
        "aire-acondicionado",
        "Aire acondicionado",
        "los aires acondicionados",
        _E,
        "aire acondicionado|ventilador|minisplit|mini split",
        "a photo of a wall-mounted air conditioner",
        "an electric fan",
    ),
    _p(
        "sala",
        "Sala",
        "los muebles de sala",
        _H,
        "sala|sofa|sofa cama|mueble en l|poltrona",
        "a photo of a sofa in a living room",
    ),
    _p(
        "comedor",
        "Comedor",
        "los comedores",
        _H,
        "comedor|juego de comedor|mesa de comedor",
        "a photo of a dining table with chairs",
    ),
    _p(
        "alcoba",
        "Alcoba",
        "los muebles de alcoba",
        _H,
        "alcoba|cama|colchon|juego de alcoba|base cama|closet|armario",
        "a photo of a bed in a bedroom",
        "a mattress",
        "a wardrobe closet",
    ),
    _p(
        "decoracion",
        "Decoración",
        "las cosas de decoración",
        _H,
        "decoracion|lampara|cuadro decorativo|espejo|tapete",
        "a photo of a table lamp",
        "home decoration on a shelf",
    ),
    _p(
        "bicicleta",
        "Bicicleta",
        "las bicicletas",
        _B,
        "bicicleta|bici|bicicleta de montana|bicicleta de ruta|mtb",
        "a photo of a mountain bicycle",
        "a road bicycle",
    ),
    _p(
        "movilidad-electrica",
        "Bicicleta o patineta eléctrica",
        "las bicicletas y patinetas eléctricas",
        _B,
        "bicicleta electrica|bici electrica|patineta electrica|patineta|scooter electrica|scooter electrico",
        "a photo of an electric kick scooter",
        "an electric bicycle with a battery",
    ),
    _p(
        "gimnasio",
        "Equipo de gimnasio",
        "los equipos de gimnasio",
        _B,
        "gimnasio|trotadora|caminadora|mancuernas|bicicleta estatica|bicicleta de spinning|spinning|eliptica|pesas",
        "a photo of a treadmill",
        "gym exercise equipment with weights",
    ),
    _p(
        "consola",
        "Consola",
        "las consolas de videojuegos",
        _V,
        "consola|videoconsola",
        "a photo of a video game console",
        "a PlayStation console",
        "a handheld Nintendo Switch console",
        "an Xbox console",
    ),
    _p(
        "accesorios-de-videojuegos",
        "Accesorios de videojuegos",
        "los accesorios de videojuegos",
        _V,
        "control|controles|silla gamer|timon|gafas de realidad virtual|combo gamer|volante gamer",
        "a photo of a game controller",
        "a gaming chair",
        "a racing wheel for video games",
    ),
    _p(
        "guitarra",
        "Guitarra",
        "las guitarras",
        _I,
        "guitarra|bajo electrico|ukelele|guitarra electrica|guitarra acustica|requinto|tiple",
        "a photo of an acoustic guitar",
        "an electric guitar",
    ),
    _p(
        "teclado",
        "Piano o teclado",
        "los pianos y teclados",
        _I,
        "teclado|piano|organeta|sintetizador",
        "a photo of a digital piano keyboard instrument",
    ),
    _p(
        "bateria",
        "Batería",
        "las baterías",
        _I,
        "bateria|bateria acustica|bateria electronica",
        "a photo of a drum kit",
    ),
    _p(
        "otro-instrumento",
        "Otro instrumento",
        "los instrumentos musicales",
        _I,
        "acordeon|violin|saxofon|trompeta|flauta|clarinete|arpa|congas",
        "a photo of an accordion",
        "a violin",
        "a saxophone or a trumpet",
    ),
    _p(
        "herramienta-electrica",
        "Herramienta eléctrica",
        "las herramientas eléctricas",
        _R,
        "taladro|pulidora|sierra|soldador|compresor|rotomartillo|hidrolavadora|guadana|motosierra|planta electrica",
        "a photo of a cordless power drill",
        "an electric power tool",
    ),
    _p(
        "herramienta-manual",
        "Herramienta manual",
        "las herramientas manuales",
        _R,
        "juego de llaves|caja de herramientas|juego de copas|herramienta manual|destornilladores|alicates",
        "a photo of a set of wrenches",
        "a toolbox with hand tools",
    ),
    _p(
        "viaje",
        "Viaje",
        "los viajes",
        "viajes",
        "viaje|crucero|plan turistico|tiquetes|vacaciones|hotel|todo incluido",
        "a photo of a beach resort",
        "a hotel swimming pool",
        "an airplane trip",
    ),
    _p(
        "vivienda",
        "Vivienda",
        "las viviendas",
        "vivienda",
        "casa|apartamento|lote|finca|apartaestudio|cabana",
        "a photo of a house exterior",
        "an apartment building",
        "an empty apartment interior",
    ),
)

# Lo que se ve cuando no hay ningún producto: sin esto, el modelo tendría que escoger uno siempre.
NADA: tuple[str, ...] = (
    "a photo of a person talking to the camera",
    "a close-up of a face",
    "a plain wall",
    "text on a solid color background",
    "a city street",
    "a photo of food",
    "a landscape",
    "a blurry image",
)


def _m(
    codigo: str, nombre: str, categorias: tuple[str, ...], palabras: str = "", propias: str = "", con: str = ""
) -> Marca:
    """`propias`: «nmax=moto-scooter|r15=moto-deportiva»."""
    return Marca(
        codigo,
        nombre,
        categorias,
        tuple(p for p in palabras.split("|") if p),
        tuple((a, b) for a, b in (x.split("=") for x in propias.split("|") if x)),
        tuple(p for p in con.split("|") if p),
    )


_S, _D, _U, _TODO = "moto-scooter", "moto-deportiva", "moto-urbana", "moto-todoterreno"
MARCAS: tuple[Marca, ...] = (
    _m("yamaha", "Yamaha", (_M, _I), "", f"nmax={_S}|bws={_S}|aerox={_S}|r15={_D}|r3={_D}|r6={_D}|r1={_D}|yzf={_D}"
       f"|fz={_U}|fz25={_U}|mt 03={_U}|mt 07={_U}|mt 09={_U}|mt 15={_U}|xtz={_TODO}|tenere={_TODO}"),
    _m("honda", "Honda", (_M, _C), "", f"pcx={_S}|dio={_S}|elite={_S}|cbr={_D}|cb125f={_U}|cb 125={_U}|cb190r={_U}"
       f"|cb 190={_U}|xr150={_TODO}|xr 150={_TODO}|xr190={_TODO}|xr 190={_TODO}|xre={_TODO}|crf={_TODO}"
       "|civic=carro-automovil|cr v=carro-suv|hr v=carro-suv"),
    _m("suzuki", "Suzuki", (_M, _C), "", f"gixxer={_U}|gn125={_U}|burgman={_S}|v strom={_TODO}|dr 150={_TODO}"
       f"|gsx r={_D}|swift=carro-automovil|vitara=carro-suv|jimny=carro-suv"),
    _m("bajaj", "Bajaj", (_M,), "", f"pulsar={_U}|boxer={_U}|discover={_U}|dominar={_U}|platina={_U}"),
    _m("akt", "AKT", (_M,), "", f"nkd={_U}|dynamic={_S}|ttr={_TODO}"),
    _m("ktm", "KTM", (_M, _B), "", f"duke={_U}|390 rc={_D}|rc 200={_D}|rc 390={_D}|390 adventure={_TODO}"),
    _m("tvs", "TVS", (_M,), "", f"apache={_U}|ntorq={_S}|raider={_U}"),
    _m("hero", "Hero", (_M,), "", f"eco deluxe={_U}|hunk={_U}|xpulse={_TODO}", "splendor|deluxe|hunk|xpulse|moto"),
    _m("kawasaki", "Kawasaki", (_M,), "", f"ninja={_D}|versys={_TODO}|klx={_TODO}|klr={_TODO}|z400={_U}"),
    _m("vespa", "Vespa", (_M,), "", f"vespa={_S}"),
    _m("kymco", "Kymco", (_M,), "", f"agility={_S}"),
    _m("royal-enfield", "Royal Enfield", (_M,), "", f"himalayan={_TODO}|meteor={_U}"),
    _m("ducati", "Ducati", (_M,), "", f"panigale={_D}|multistrada={_TODO}"),
    _m("harley-davidson", "Harley-Davidson", (_M,), "harley"),
    _m("bmw", "BMW", (_M, _C), "", f"r1250={_TODO}|g310={_U}|x1=carro-suv|x3=carro-suv|x5=carro-suv"),
    _m("mazda", "Mazda", (_C,), "", "mazda 2=carro-automovil|mazda 3=carro-automovil|mazda2=carro-automovil"
       "|mazda3=carro-automovil|cx 3=carro-suv|cx 30=carro-suv|cx 5=carro-suv|cx5=carro-suv"
       "|cx30=carro-suv|cx 50=carro-suv"),
    _m("renault", "Renault", (_C,), "", "sandero=carro-automovil|logan=carro-automovil|stepway=carro-automovil"
       "|kwid=carro-automovil|duster=carro-suv|koleos=carro-suv|captur=carro-suv|oroch=carro-camioneta"),
    _m("chevrolet", "Chevrolet", (_C,), "", "onix=carro-automovil|spark=carro-automovil|joy=carro-automovil"
       "|tracker=carro-suv|captiva=carro-suv|colorado=carro-camioneta|dmax=carro-camioneta|d max=carro-camioneta"),
    _m("kia", "Kia", (_C,), "", "picanto=carro-automovil|rio=carro-automovil|soluto=carro-automovil|k3=carro-automovil"
       "|sportage=carro-suv|sonet=carro-suv|seltos=carro-suv|sorento=carro-suv|niro=carro-electrico"),
    _m("toyota", "Toyota", (_C,), "", "corolla=carro-automovil|yaris=carro-automovil|hilux=carro-camioneta"
       "|fortuner=carro-suv|prado=carro-suv|rav4=carro-suv|corolla cross=carro-suv|prius=carro-electrico"),
    _m("nissan", "Nissan", (_C,), "", "versa=carro-automovil|march=carro-automovil|sentra=carro-automovil"
       "|kicks=carro-suv|qashqai=carro-suv|x trail=carro-suv|frontier=carro-camioneta|leaf=carro-electrico"),
    _m("hyundai", "Hyundai", (_C,), "", "hb20=carro-automovil|accent=carro-automovil|creta=carro-suv|tucson=carro-suv"
       "|kona=carro-suv"),
    _m("ford", "Ford", (_C,), "", "fiesta=carro-automovil|ranger=carro-camioneta|f150=carro-camioneta"
       "|escape=carro-suv|bronco=carro-suv|explorer=carro-suv|ecosport=carro-suv"),
    _m("volkswagen", "Volkswagen", (_C,), "vw", "gol=carro-automovil|polo=carro-automovil|jetta=carro-automovil"
       "|t cross=carro-suv|nivus=carro-suv|taos=carro-suv|tiguan=carro-suv|amarok=carro-camioneta"),
    _m("byd", "BYD", (_C,), "", "dolphin=carro-electrico|seagull=carro-electrico|yuan=carro-electrico"
       "|song=carro-electrico"),
    _m("tesla", "Tesla", (_C,), "", "model 3=carro-electrico|model y=carro-electrico"),
    _m("mercedes-benz", "Mercedes-Benz", (_C,), "mercedes"),
    _m("audi", "Audi", (_C,)),
    _m("jeep", "Jeep", (_C,), "", "wrangler=carro-suv|renegade=carro-suv|compass=carro-suv"),
    _m("apple", "Apple", ("celulares", _T), "", "iphone=celular-iphone|macbook=computador-portatil"
       "|imac=computador-escritorio|mac mini=computador-escritorio|ipad=tableta|apple watch=reloj-inteligente"
       "|airpods=audifonos-y-parlantes"),
    _m("samsung", "Samsung", ("celulares", _T, _E), "", "galaxy watch=reloj-inteligente|galaxy tab=tableta"
       "|galaxy buds=audifonos-y-parlantes|galaxy book=computador-portatil|galaxy=celular-android"),
    _m("xiaomi", "Xiaomi", ("celulares", _T, _E, _B), "", "redmi=celular-android|poco x=celular-android"
       "|poco f=celular-android|redmi pad=tableta|redmi buds=audifonos-y-parlantes|redmi watch=reloj-inteligente"),
    _m("motorola", "Motorola", ("celulares",), "", "moto g=celular-android|moto e=celular-android"
       "|motorola edge=celular-android|razr=celular-android"),
    _m("huawei", "Huawei", ("celulares", _T), "", "matebook=computador-portatil|matepad=tableta"),
    _m("honor", "Honor", ("celulares", _T), con="magic|celular|smartphone"),
    _m("oppo", "OPPO", ("celulares",), "", "reno=celular-android"),
    _m("vivo", "vivo", ("celulares",), con="celular vivo|smartphone vivo|telefono vivo|gb"),
    _m("realme", "realme", ("celulares",)),
    _m("google", "Google", ("celulares",), "", "pixel=celular-android"),
    _m("asus", "ASUS", (_T, "celulares"), "", "vivobook=computador-portatil|zenbook=computador-portatil"),
    _m("lenovo", "Lenovo", (_T,), "", "ideapad=computador-portatil|thinkpad=computador-portatil"
       "|legion=computador-portatil"),
    _m("hp", "HP", (_T,), "", "pavilion=computador-portatil|victus=computador-portatil"),
    _m("dell", "Dell", (_T,), "", "inspiron=computador-portatil|alienware=computador-portatil"),
    _m("acer", "Acer", (_T,), "", "aspire=computador-portatil|nitro=computador-portatil"),
    _m("msi", "MSI", (_T,)),
    _m("jbl", "JBL", (_T,), "", "jbl flip=audifonos-y-parlantes|jbl charge=audifonos-y-parlantes"
       "|partybox=audifonos-y-parlantes|jbl=audifonos-y-parlantes"),
    _m("bose", "Bose", (_T,), "", "bose=audifonos-y-parlantes"),
    _m("garmin", "Garmin", (_T,), "", "garmin=reloj-inteligente"),
    _m("canon", "Canon", (_T,), "", "eos=camara-o-dron"),
    _m("nikon", "Nikon", (_T,), "", "nikon=camara-o-dron"),
    _m("gopro", "GoPro", (_T,), "", "gopro=camara-o-dron|go pro=camara-o-dron"),
    _m("dji", "DJI", (_T,), "", "dji=camara-o-dron|mavic=camara-o-dron"),
    _m("sony", "Sony", (_V, _E, _T), "", "playstation=consola|play station=consola|ps5=consola|ps4=consola"
       "|ps 5=consola|play 5=consola|bravia=televisor|dualsense=accesorios-de-videojuegos"),
    _m("microsoft", "Microsoft", (_V, _T), "", "xbox=consola"),
    _m("nintendo", "Nintendo", (_V,), "", "nintendo switch=consola|switch=consola"),
    _m("lg", "LG", (_E, _T)),
    _m("mabe", "Mabe", (_E,)),
    _m("haceb", "Haceb", (_E,)),
    _m("whirlpool", "Whirlpool", (_E,)),
    _m("electrolux", "Electrolux", (_E,)),
    _m("challenger", "Challenger", (_E,)),
    _m("kalley", "Kalley", (_E, _T)),
    _m("hisense", "Hisense", (_E,)),
    _m("tcl", "TCL", (_E, "celulares")),
    _m("oster", "Oster", (_E,)),
    _m("trek", "Trek", (_B,), con="bicicleta|bici|marlin"),
    _m("specialized", "Specialized", (_B,)),
    _m("gw", "GW", (_B,), con="bicicleta|bici"),
    _m("scott", "Scott", (_B,), con="bicicleta|bici"),
    _m("giant", "Giant", (_B,), con="bicicleta|bici"),
    _m("fender", "Fender", (_I,), "", "stratocaster=guitarra|telecaster=guitarra"),
    _m("gibson", "Gibson", (_I,), "", "les paul=guitarra"),
    _m("casio", "Casio", (_I,), "", "privia=teclado|casiotone=teclado"),
    _m("roland", "Roland", (_I,)),
    _m("hohner", "Hohner", (_I,), "", "hohner=otro-instrumento"),
    _m("bosch", "Bosch", (_R, _E)),
    _m("dewalt", "DeWalt", (_R,), "de walt"),
    _m("makita", "Makita", (_R,)),
    _m("stanley", "Stanley", (_R,)),
    _m("black-decker", "Black+Decker", (_R, _E), "black decker|black and decker"),
    _m("milwaukee", "Milwaukee", (_R,)),
)  # fmt: skip

FORMATOS: tuple[Formato, ...] = (
    Formato(
        "producto_de_cerca",
        "El producto de cerca",
        "videos que muestran el producto de cerca",
        ("a close-up product shot with nobody in it", "a product displayed on its own"),
    ),
    Formato(
        "persona_explica",
        "Una persona explica",
        "videos donde alguien explica",
        ("a person talking to the camera", "a presenter standing next to a product and speaking"),
    ),
    Formato(
        "prueba_en_uso",
        "Prueba en uso",
        "videos de pruebas en uso",
        ("a person riding or driving a vehicle", "hands using a device", "a person using a product"),
    ),
    Formato("recorrido_detalles", "Recorrido por los detalles", "videos que recorren los detalles", ()),
    Formato("texto_y_musica", "Letreros sobre imágenes", "videos con letreros", ("a poster with a lot of text",)),
    Formato("otro", "Otro", "otros videos", ()),
)

PRODUCTO = {p.codigo: p for p in PRODUCTOS}
MARCA = {m.codigo: m for m in MARCAS}
FORMATO = {f.codigo: f for f in FORMATOS}


# La gente también los pone en estas categorías: el televisor en tecnología, los audífonos con los celulares.
VECINOS: dict[str, tuple[str, ...]] = {
    "celulares": ("tableta", "audifonos-y-parlantes", "reloj-inteligente"),
    _T: ("televisor", "consola"),
    _E: ("audifonos-y-parlantes", "consola"),
    _V: ("televisor", "computador-portatil", "computador-escritorio", "audifonos-y-parlantes"),
}


def vecinos(categoria: str | None) -> list[Producto]:
    return [PRODUCTO[c] for c in VECINOS.get(categoria or "", ())]


def productos_de(categoria: str | None, con_vecinos: bool = False) -> list[Producto]:
    """Los de la categoría. `con_vecinos`: también los de otra que se aceptan en esta."""
    return [p for p in PRODUCTOS if p.categoria == categoria] + (vecinos(categoria) if con_vecinos else [])


def marcas_de(categoria: str | None) -> list[Marca]:
    """Las que valen para los premios de esa categoría, contando las de sus vecinos."""
    suyas = {categoria, *(p.categoria for p in vecinos(categoria))}
    return [m for m in MARCAS if suyas & set(m.categorias)]


def visibles() -> list[Producto]:
    return [p for p in PRODUCTOS if p.frases]


def frases() -> list[str]:
    """Todas, en el orden en que quedan en `frases.npz`."""
    return [f for p in PRODUCTOS for f in p.frases] + list(NADA) + [f for x in FORMATOS for f in x.frases]
