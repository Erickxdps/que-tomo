/**
 * Los tipos que comparten los datos, el motor, la API y la página.
 *
 * Unidades, siempre las mismas: metros, segundos y centavos de boliviano, en
 * números enteros. Las posiciones son metros al este (x) y al norte (y) de la
 * esquina suroeste del marco, para no arrastrar grados por todo el código.
 */

export interface Punto {
  x: number;
  y: number;
}

/** El rectángulo del mapa y cómo pasar de grados a metros. */
export interface Marco {
  lat0: number;
  lon0: number;
  metrosPorLat: number;
  metrosPorLon: number;
  ancho: number;
  alto: number;
}

export type Modo = "teleferico" | "pumakatari" | "micro" | "minibus" | "trufi";

/** Minutos del día en que pasa el primer y el último vehículo. `null`: ese día no hay. */
export type Franja = [abre: number, cierra: number] | null;

export type Horario = [habil: Franja, sabado: Franja, domingo: Franja, feriado: Franja];

/** Cuándo se sale. `dia` dice cuál de las franjas del horario vale: 0 es día hábil y 3, feriado. */
export interface Momento {
  minutos: number;
  dia: 0 | 1 | 2 | 3;
}

export interface Tarifa {
  id: string;
  nombre: string;
  /** Lo que se paga por un tramo; si hay zonas, el precio más bajo, para mostrar «desde». */
  centavos: number;
  /** Lo que se paga al subir si se viene de otra línea del mismo sistema en la misma estación. */
  transbordo?: number;
  /**
   * Lo que se paga en total por un tramo que va de una zona a otra: la fila es donde se sube y la columna,
   * donde se baja. Si falta, siempre se paga `centavos`. No se combina con `transbordo`.
   */
  zonas?: number[][];
}

/** Un recorrido es una línea en un solo sentido. */
export interface Recorrido {
  /** Identificador de la relación en OpenStreetMap, por ejemplo "r6911885". */
  id: string;
  /** Une la ida con la vuelta: "teleferico-roja", "minibus-204". */
  linea: string;
  modo: Modo;
  nombre: string;
  /** Lo que dice el letrero. */
  desde: string;
  hasta: string;
  /** Lugares conocidos por donde pasa, en orden: "Ceja", "Pérez Velasco"… Puede venir vacío. */
  por: string[];
  color: string;
  tarifa: string;
  /** Segundos entre un vehículo y el siguiente. */
  cada: number;
  horario: Horario;
  /** Nudos de la red de calles donde se puede subir y bajar, en orden de paso. */
  paradas: Int32Array;
  /** Segundos desde la primera parada hasta llegar a cada una. */
  llegada: Int32Array;
  /** El dibujo del recorrido: x0, y0, x1, y1… */
  trazo: Int32Array;
  /** Para cada parada, en qué punto del trazo está (número de punto, no de coordenada). */
  enTrazo: Int32Array;
  /** La zona de cada parada, para `Tarifa.zonas`. Todo ceros si la tarifa es la misma en todas partes. */
  zona: Uint8Array;
}

/**
 * La red para caminar. Los nudos son esquinas; las aristas, cuadras.
 * Las aristas del nudo n son las posiciones `inicio[n]` a `inicio[n + 1] - 1` de
 * `vecino`, `ida` y `cuadra`; cada cuadra aparece dos veces, una por sentido.
 */
export interface Calles {
  nudos: number;
  x: Int32Array;
  y: Int32Array;
  altura: Int16Array;
  inicio: Int32Array;
  vecino: Int32Array;
  /** Segundos caminando desde el nudo hacia el vecino. Subir cuesta más que bajar. */
  ida: Uint16Array;
  /** Número de cuadra, para llegar a su dibujo, su clase y su nombre. */
  cuadra: Int32Array;

  cuadras: number;
  /** Extremos de cada cuadra. El trazo va de `a` hacia `b`. */
  a: Int32Array;
  b: Int32Array;
  metros: Uint16Array;
  clase: Uint8Array;
  /** Número en `nombres`; 0 es sin nombre. */
  nombre: Uint16Array;
  /** Puntos intermedios de la cuadra c: posiciones `trazoInicio[c]` a `trazoInicio[c + 1] - 1` de `trazo` (x, y seguidos). */
  trazoInicio: Int32Array;
  trazo: Int32Array;
  nombres: string[];
}

/** Una cuadrícula de alturas para sombrear el relieve y dibujar el perfil de un viaje. */
export interface Relieve {
  /** Metros entre una muestra y la siguiente. */
  paso: number;
  columnas: number;
  filas: number;
  /** Fila 0 al sur, columna 0 al oeste. */
  alturas: Int16Array;
}

export interface Lugar {
  nombre: string;
  /** "Universidad", "Hospital", "Plaza"… lo que ayuda a distinguir dos lugares parecidos. */
  tipo: string;
  x: number;
  y: number;
  /** Más alto sale antes en el buscador. */
  peso: number;
}

export interface Ciudad {
  nombre: string;
  /** Fecha de los datos de OpenStreetMap, AAAA-MM-DD. */
  fecha: string;
  marco: Marco;
  calles: Calles;
  recorridos: Recorrido[];
  /** Nombre de cada parada (nudo → "Av. Camacho y Loayza" o el nombre de la estación). */
  paradas: Map<number, string>;
  tarifas: Map<string, Tarifa>;
  lugares: Lugar[];
  relieve: Relieve;
}

/** Un lugar por donde no pasan los vehículos con ruedas. A pie se puede cruzar. */
export interface Bloqueo extends Punto {
  radio: number;
}

export interface Consulta {
  desde: Punto;
  hasta: Punto;
  /** Si falta, no se mira el horario. */
  momento?: Momento;
  bloqueos?: Bloqueo[];
  /** Si falta, se usan todos. */
  modos?: Modo[];
  /** 1 es un paso normal; 1.3 es una persona que camina despacio. */
  paso?: number;
}

export interface TramoAPie {
  tipo: "a-pie";
  segundos: number;
  metros: number;
  sube: number;
  baja: number;
  /** x0, y0, x1, y1… desde donde se empieza hasta donde se llega. */
  trazo: Int32Array;
  /** Calles por las que se pasa, en orden y sin repetir seguidas. */
  calles: string[];
}

export interface TramoEnVehiculo {
  tipo: "en-vehiculo";
  /** Número en `Ciudad.recorridos`. */
  recorrido: number;
  /** Posiciones dentro de `Recorrido.paradas`. */
  subeEn: number;
  bajaEn: number;
  /** Lo que se espera en promedio: la mitad del tiempo entre vehículos. */
  espera: number;
  /** Tiempo a bordo, sin la espera. */
  segundos: number;
  metros: number;
  centavos: number;
  /** Otros recorridos que también sirven para este mismo tramo. */
  tambien: number[];
}

export type Tramo = TramoAPie | TramoEnVehiculo;

/** Por qué se ofrece un viaje. Un viaje puede tener varias razones o ninguna. */
export type Razon = "mas-rapido" | "mas-barato" | "menos-a-pie" | "menos-vehiculos";

export interface Viaje {
  razones: Razon[];
  /** Estimado: caminar + esperar + ir a bordo. */
  segundos: number;
  /** Si todo sale bien y si todo sale mal. */
  minimo: number;
  maximo: number;
  centavos: number;
  /** Segundos caminando en total. */
  aPie: number;
  /** Metros que hay que subir caminando. */
  sube: number;
  vehiculos: number;
  tramos: Tramo[];
}

/** El viaje visto de costado: a qué altura se está en cada momento. */
export interface Perfil {
  /** Altura más baja y más alta de todo el viaje. */
  minimo: number;
  maximo: number;
  tramos: {
    /** Número en `Viaje.tramos`. */
    tramo: number;
    /** segundo0, altura0, segundo1, altura1… contando desde que se sale. */
    puntos: Float32Array;
  }[];
}
