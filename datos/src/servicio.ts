/**
 * Cuánto cuesta, cada cuánto pasa y en qué horario. Los números están en `servicio.json`, cada uno con su fuente, su
 * fecha y qué tan confiable es; acá solo se eligen y se acomodan.
 */
import { readFileSync } from "node:fs";
import type { Franja, Horario, Modo, Tarifa } from "../../motor/src/tipos.ts";
import type { Etiquetas } from "./osm.ts";

interface Dato<T> {
  valor: T;
}

interface Servicio {
  teleferico: {
    tarifa: { primeraLinea: Dato<number>; cadaLineaMas: Dato<number> };
    horario: Record<"lunesASabado" | "domingo" | "feriado", Dato<[string, string]>>;
    fila: Record<string, Dato<[number, number]>>;
    lineas: Record<string, {
      color: Dato<string>;
      estaciones: string[];
      segundosEntreEstaciones: Dato<number[]>;
    }>;
  };
  pumakatari: { tarifa: { efectivo: Dato<number>; transbordo: Dato<number> } };
  laPaz: {
    minibus: { corto: Dato<number>; largo: Dato<number> };
    micro: { dia: Dato<number> };
    trufi: { zonal: Dato<number>; largo: Dato<number> };
  };
  elAlto: { minibusCorto: Dato<number>; micro: Dato<number>; trufi: Dato<number> };
  entreCiudades: { paraElMotor: Dato<number> };
  minibusServicio: {
    esperaMedia: Dato<number>;
    horarioPorNorma: Dato<{ lunesAViernes: [string, string]; sabadoDomingoFeriado: [string, string] }>;
  };
}

export function leerServicio(ruta: string): Servicio {
  return JSON.parse(readFileSync(ruta, "utf8")) as Servicio;
}

export function armarTarifas(s: Servicio): Tarifa[] {
  const cruzar = s.entreCiudades.paraElMotor.valor;
  /** Fila: donde se sube. Columna: donde se baja. El Alto, centro, sur. */
  const porZonas = (elAlto: number, corto: number, largo: number) => {
    const aLaOtraCiudad = Math.max(cruzar, largo);
    return [
      [elAlto, cruzar, aLaOtraCiudad],
      [cruzar, corto, largo],
      [aLaOtraCiudad, largo, corto],
    ];
  };
  const { laPaz, elAlto } = s;
  const conZonas = (id: Modo, nombre: string, zonas: number[][]): Tarifa => ({
    id, nombre, zonas, centavos: Math.min(...zonas.flat()),
  });
  return [
    {
      id: "teleferico", nombre: "Teleférico",
      centavos: s.teleferico.tarifa.primeraLinea.valor, transbordo: s.teleferico.tarifa.cadaLineaMas.valor,
    },
    {
      id: "pumakatari", nombre: "PumaKatari",
      centavos: s.pumakatari.tarifa.efectivo.valor, transbordo: s.pumakatari.tarifa.transbordo.valor,
    },
    conZonas("minibus", "Minibús", porZonas(elAlto.minibusCorto.valor, laPaz.minibus.corto.valor, laPaz.minibus.largo.valor)),
    conZonas("micro", "Micro", porZonas(elAlto.micro.valor, laPaz.micro.dia.valor, laPaz.micro.dia.valor)),
    conZonas("trufi", "Trufi", porZonas(elAlto.trufi.valor, laPaz.trufi.zonal.valor, laPaz.trufi.largo.valor)),
  ];
}

/** Segundos entre un vehículo y el siguiente. El motor cuenta la mitad como espera. */
export function cadaCuanto(s: Servicio, modo: Modo): number {
  if (modo === "teleferico") {
    // Pasa una cabina cada 12 segundos: lo que se espera es la fila. Se usa la de media mañana.
    const [menos, mas] = s.teleferico.fila["09:00-12:00"].valor;
    return menos + mas;
  }
  // El PumaKatari no publica su frecuencia: quince minutos es una suposición, entre los 7 que tenía en hora pico en
  // 2014 y los 30 de fuera de pico.
  if (modo === "pumakatari") return 15 * 60;
  // La alcaldía preguntó en la calle cuánto se espera: 10,3 minutos.
  return Math.round((2 * s.minibusServicio.esperaMedia.valor) / 60) * 60;
}

/* ---------- horario ---------- */

const minutos = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3, 5));
/** «18:00-02:00» cierra al día siguiente: para el motor son los minutos 1080 a 1560. */
const franja = ([abre, cierra]: [string, string]): Franja =>
  [minutos(abre), minutos(cierra) + (minutos(cierra) <= minutos(abre) ? 24 * 60 : 0)];

const DIAS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su", "PH"];

/**
 * El horario como se escribe en OpenStreetMap: «Mo-Fr 06:50-23:12; Sa 08:20-22:30; PH,Su 09:22-21:30».
 * Solo la parte que usan estos recorridos; ante cualquier otra cosa devuelve `null` y se usa el horario general.
 */
export function leerHorario(texto: string | undefined): Horario | null {
  if (!texto) return null;
  const porDia = new Map<string, Franja>();
  for (const regla of texto.replace(/;\s*$/, "").split(";")) {
    const partes = /^\s*([A-Za-z,-]+)\s+(\d\d:\d\d)-(\d\d:\d\d)\s*$/.exec(regla);
    if (!partes) return null;
    for (const grupo of partes[1].split(",")) {
      const [desde, hasta = desde] = grupo.split("-").map((d) => DIAS.indexOf(d));
      if (desde < 0 || hasta < desde) return null;
      for (let d = desde; d <= hasta; d++) porDia.set(DIAS[d], franja([partes[2], partes[3]]));
    }
  }
  const domingo = porDia.get("Su") ?? null;
  // Si no dice nada de los feriados, son como un domingo.
  return [porDia.get("We") ?? null, porDia.get("Sa") ?? null, domingo, porDia.get("PH") ?? domingo];
}

export function horarioDe(s: Servicio, modo: Modo, etiquetas: Etiquetas): Horario {
  if (modo === "teleferico") {
    const { lunesASabado, domingo, feriado } = s.teleferico.horario;
    return [franja(lunesASabado.valor), franja(lunesASabado.valor), franja(domingo.valor), franja(feriado.valor)];
  }
  const { lunesAViernes, sabadoDomingoFeriado } = s.minibusServicio.horarioPorNorma.valor;
  const descanso = franja(sabadoDomingoFeriado);
  return leerHorario(etiquetas.opening_hours) ?? [franja(lunesAViernes), descanso, descanso, descanso];
}

/* ---------- teleférico ---------- */

/** El mapa y el sitio oficial no siempre llaman igual a una estación. Va el nombre que ayuda a encontrarla. */
const ESTACIONES: Record<string, string> = {
  "Ciudad Satélite": "Mirador (Ciudad Satélite)",
  "San Jorge": "Av. Poeta (San Jorge)",
  Busch: "Monumento Busch",
  Villarroel: "Plaza Villarroel",
  "San José": "San José (Obelisco)",
};

export function nombreOficial(estacion: string): string {
  return ESTACIONES[estacion] ?? estacion;
}

const plano = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Color y tiempos oficiales de una línea, en el orden en que el mapa trae sus estaciones. */
export function lineaOficial(s: Servicio, etiqueta: string, estaciones: string[]): { color: string; segundos: number[] } {
  const linea = s.teleferico.lineas[plano(etiqueta)];
  if (!linea) throw new Error(`Sin datos oficiales de la línea ${etiqueta}`);
  const oficiales = linea.estaciones.map(plano);
  const segundos = linea.segundosEntreEstaciones.valor;
  if (oficiales.length !== estaciones.length) {
    throw new Error(`La línea ${etiqueta} tiene ${oficiales.length} estaciones y el mapa trae ${estaciones.length}`);
  }
  const coincide = (lista: string[]) =>
    lista.filter((o, i) => plano(nombreOficial(estaciones[i])).includes(o)).length;
  const derecho = coincide(oficiales);
  const reves = coincide(oficiales.toReversed());
  if (Math.max(derecho, reves) < estaciones.length) {
    throw new Error(`Los nombres de la línea ${etiqueta} no coinciden: ${oficiales} y ${estaciones}`);
  }
  return { color: linea.color.valor, segundos: derecho >= reves ? segundos : segundos.toReversed() };
}
