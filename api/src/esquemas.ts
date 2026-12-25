/**
 * Qué entra y qué sale de la API. Con esto Fastify revisa los pedidos, arma las respuestas (lo que
 * no está en el esquema no sale) y `openapi.ts` escribe la documentación.
 *
 * La descripción de cada dato de entrada también se usa en el mensaje de error: «Tiene que ser: …».
 */
import { Type } from "@fastify/type-provider-typebox";
import type { TProperties } from "@fastify/type-provider-typebox";
import { ESTADOS_DE_BLOQUEO, TIPOS_DE_BLOQUEO } from "./bloqueos.ts";
import type { Modo } from "./motor.ts";

export const MODOS = ["teleferico", "pumakatari", "micro", "minibus", "trufi"] as const satisfies Modo[];
/** En el mismo orden que las franjas de un horario. */
export const DIAS = ["habil", "sabado", "domingo", "feriado"] as const;

/** Objeto que no acepta datos de más: un nombre mal escrito da error en vez de ignorarse. */
export function Exacto<T extends TProperties>(propiedades: T) {
  return Type.Object(propiedades, { additionalProperties: false });
}

const Lat = Type.Number({ minimum: -90, maximum: 90, description: "grados de latitud, entre -90 y 90" });
const Lon = Type.Number({ minimum: -180, maximum: 180, description: "grados de longitud, entre -180 y 180" });

const Color = Type.String({ description: "Color de la línea, como #rrggbb. Vacío si no tiene uno propio" });
const Trazo = Type.Array(Type.Array(Type.Number()), {
  description: "El dibujo: una lista de [lat, lon]",
});

export const ErrorSalida = Type.Object(
  { error: Type.Object({ codigo: Type.String(), mensaje: Type.String() }) },
  { description: "Error, con un código fijo y un mensaje para la persona" },
);

/** Todas las rutas responden los errores igual. */
export const ERRORES = { "4xx": ErrorSalida, "5xx": ErrorSalida };

// --- Salud ---

export const Salud = Type.Object(
  {
    estado: Type.Enum(["bien", "mal"]),
    base: Type.Enum(["bien", "sin-respuesta"]),
    avisos: Type.Enum(["conectado", "reconectando"]),
    ciudad: Type.String(),
    datosDel: Type.String({ description: "Fecha de los datos de OpenStreetMap" }),
  },
  { description: "Estado del servidor" },
);

// --- Bloqueos ---

export const Bloqueo = Type.Object(
  {
    id: Type.Integer(),
    tipo: Type.Enum([...TIPOS_DE_BLOQUEO]),
    lat: Type.Number(),
    lon: Type.Number(),
    radio: Type.Number({ description: "Metros alrededor por donde no pasan los vehículos" }),
    estado: Type.Enum([...ESTADOS_DE_BLOQUEO]),
    aFavor: Type.Integer(),
    enContra: Type.Integer(),
    creado: Type.String({ format: "date-time" }),
    vence: Type.String({ format: "date-time" }),
  },
  { description: "Un bloqueo" },
);

/** El flujo no es JSON: son líneas de texto que no terminan. */
export const FlujoDeBloqueos = {
  description: "Los avisos, a medida que llegan",
  content: {
    "text/event-stream": {
      schema: Type.String({ description: "Eventos `foto`, `cambio` y `fuera`, con JSON en `data`" }),
    },
  },
};

export const ListaDeBloqueos = Type.Object(
  { bloqueos: Type.Array(Bloqueo) },
  { description: "Los bloqueos vigentes" },
);

export const AvisoEntrada = Exacto({
  tipo: Type.Enum([...TIPOS_DE_BLOQUEO], { description: `uno de ${TIPOS_DE_BLOQUEO.join(", ")}` }),
  lat: Lat,
  lon: Lon,
});

export const VotoEntrada = Exacto({
  sigue: Type.Boolean({ description: "true si sigue ahí, false si ya pasó" }),
});

export const IdDeBloqueo = Exacto({
  // Hasta 999 999 999: entra en el `integer` de la base.
  id: Type.String({ pattern: "^[1-9][0-9]{0,8}$", description: "el número del bloqueo" }),
});

// --- Viajes ---

const POSICION = "-?[0-9]{1,3}(\\.[0-9]{1,15})?";
const PosicionEntrada = Type.String({
  pattern: `^${POSICION},${POSICION}$`,
  description: "latitud y longitud separadas por una coma, por ejemplo -16.4955,-68.1336",
});

export const ViajesEntrada = Exacto({
  desde: PosicionEntrada,
  hasta: PosicionEntrada,
  hora: Type.Optional(
    Type.String({ pattern: "^([01][0-9]|2[0-3]):[0-5][0-9]$", description: "una hora de 00:00 a 23:59" }),
  ),
  dia: Type.Optional(Type.Enum([...DIAS], { description: `uno de ${DIAS.join(", ")}` })),
  modos: Type.Optional(
    Type.String({
      pattern: `^(${MODOS.join("|")})(,(${MODOS.join("|")})){0,${MODOS.length - 1}}$`,
      description: `uno o varios de ${MODOS.join(", ")}, separados por comas`,
    }),
  ),
  bloqueos: Type.Optional(
    Type.Enum(["si", "no"], { description: "«no» para armar el viaje como si no hubiera bloqueos" }),
  ),
});

const Lugar = { nombre: Type.String(), lat: Type.Number(), lon: Type.Number() };

const Por = Type.Array(Type.String(), { description: "Lugares conocidos por donde pasa, en orden" });

const RecorridoCorto = Type.Object({
  id: Type.String(),
  linea: Type.String(),
  modo: Type.Enum([...MODOS]),
  nombre: Type.String(),
  desde: Type.String(),
  hasta: Type.String(),
  por: Por,
  color: Color,
});

const TramoAPie = Type.Object({
  tipo: Type.Literal("a-pie"),
  segundos: Type.Number(),
  metros: Type.Number(),
  sube: Type.Number(),
  baja: Type.Number(),
  calles: Type.Array(Type.String()),
  trazo: Trazo,
});

const TramoEnVehiculo = Type.Object({
  tipo: Type.Literal("en-vehiculo"),
  recorrido: RecorridoCorto,
  subeEn: Type.Object(Lugar),
  bajaEn: Type.Object(Lugar),
  espera: Type.Number(),
  segundos: Type.Number(),
  metros: Type.Number(),
  centavos: Type.Number(),
  tambien: Type.Array(RecorridoCorto, { description: "Otros recorridos que sirven para este tramo" }),
  trazo: Trazo,
});

export const Viaje = Type.Object({
  razones: Type.Array(Type.Enum(["mas-rapido", "mas-barato", "menos-a-pie", "menos-vehiculos"])),
  segundos: Type.Number(),
  minimo: Type.Number(),
  maximo: Type.Number(),
  centavos: Type.Number(),
  aPie: Type.Number({ description: "Segundos caminando" }),
  sube: Type.Number({ description: "Metros que se suben caminando" }),
  vehiculos: Type.Number(),
  tramos: Type.Array(Type.Union([TramoAPie, TramoEnVehiculo])),
});

export const ViajesSalida = Type.Object(
  {
    viajes: Type.Array(Viaje),
    bloqueos: Type.Array(Bloqueo, { description: "Los bloqueos confirmados de toda la ciudad: ningún viaje pasa por ellos" }),
  },
  { description: "Viajes, del más rápido al más lento. Vacío si no se puede llegar" },
);

// --- Lugares ---

export const LugaresEntrada = Exacto({
  q: Type.String({ minLength: 1, maxLength: 80, description: "lo que se busca, hasta 80 letras" }),
});

export const LugaresSalida = Type.Object(
  {
    lugares: Type.Array(
      Type.Object({
        ...Lugar,
        detalle: Type.String({ description: "Qué es y por dónde queda: «Hospital cerca de Estadio»" }),
      }),
    ),
  },
  { description: "Hasta ocho lugares, calles o esquinas, lo más parecido primero" },
);

// --- Líneas ---

const LineaCorta = {
  id: Type.String(),
  modo: Type.Enum([...MODOS]),
  nombre: Type.String(),
  color: Color,
};

export const LineasSalida = Type.Object(
  { lineas: Type.Array(Type.Object({ ...LineaCorta, recorridos: Type.Integer() })) },
  { description: "Todas las líneas" },
);

export const IdDeLinea = Exacto({
  id: Type.String({ maxLength: 100, description: "el identificador de la línea" }),
});

const Franja = Type.Union([Type.Array(Type.Number()), Type.Null()], {
  description: "[abre, cierra] en minutos del día, o null si no funciona",
});

export const LineaSalida = Type.Object(
  {
    ...LineaCorta,
    recorridos: Type.Array(
      Type.Object({
        id: Type.String(),
        desde: Type.String(),
        hasta: Type.String(),
        por: Por,
        tarifa: Type.Object({
          nombre: Type.String(),
          centavos: Type.Number({ description: "Lo que cuesta un tramo; si varía, el precio más bajo" }),
          varia: Type.Boolean({ description: "Si el precio depende de dónde se sube y dónde se baja" }),
        }),
        cada: Type.Number({ description: "Segundos entre un vehículo y el siguiente" }),
        horario: Type.Object({ habil: Franja, sabado: Franja, domingo: Franja, feriado: Franja }),
        paradas: Type.Array(Type.Object(Lugar)),
        trazo: Trazo,
      }),
    ),
  },
  { description: "Una línea con sus recorridos" },
);
