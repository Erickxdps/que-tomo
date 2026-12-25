/**
 * Cómo se llaman los lugares en la calle. En el mapa, la Ceja es «Ceja El Alto - Reloj» y la Pérez es «Plaza Pérez
 * Velasco»; en un letrero de minibús, no. La posición sale siempre de OpenStreetMap: acá solo está el nombre que se
 * dice y qué tan conocido es (3: lo conoce cualquiera en La Paz; 1: solo quien vive cerca).
 */
import type { Lugar, Punto } from "../../motor/src/tipos.ts";

export interface Hito extends Punto {
  nombre: string;
  fama: 1 | 2 | 3;
}

export type FilaDeHito = [enElMapa: string, tipo: string, dicho: string, fama: 1 | 2 | 3];

export const HITOS: FilaDeHito[] = [
  // Centro y laderas
  ["Plaza Pérez Velasco", "Plaza", "Pérez Velasco", 3],
  ["Plaza San Francisco", "Plaza", "San Francisco", 3],
  ["El Prado", "Plaza", "El Prado", 3],
  ["Mercado Camacho", "Mercado", "Camacho", 2],
  ["Plaza Franz Tamayo", "Plaza", "Plaza del Estudiante", 3],
  ["Plaza Isabel La Católica", "Plaza", "Plaza Isabel La Católica", 3],
  ["Estación San Jorge / Jalsuri", "Teleférico", "San Jorge", 2],
  ["Terminal de Buses La Paz", "Terminal", "Terminal", 3],
  ["Plaza Vicenta Juaristi Eguino", "", "Plaza Eguino", 2],
  ["Plaza Murillo", "Plaza", "Plaza Murillo", 2],
  ["Plaza Riosinho", "", "Plaza Riosinho", 1],
  ["Plaza Mariscal Sucre", "", "San Pedro", 3],
  ["Plaza del Obelisco", "", "Obelisco", 2],
  ["Mercado Rodriguez", "Mercado", "Mercado Rodríguez", 2],
  ["Galerìa Gran Poder", "", "Gran Poder", 2],
  ["Mirador Garita de Lima", "Mirador", "Garita de Lima", 2],
  ["Administración Cementerio", "", "Cementerio", 3],
  ["Rotonda Topater", "Plaza", "Puente Topáter", 2],
  ["El Tejar", "Zona", "El Tejar", 2],
  ["La Portada", "Zona", "La Portada", 2],
  ["Munaypata", "Zona", "Munaypata", 2],
  ["Villa Victoria", "Zona", "Villa Victoria", 2],
  ["Pura Pura", "Zona", "Pura Pura", 2],
  ["Vino Tinto", "Zona", "Vino Tinto", 2],
  ["Achachicala", "Zona", "Achachicala", 2],
  ["Ciudadela Ferroviaria", "Zona", "Ciudadela Ferroviaria", 1],
  ["Caja Ferroviaria", "Zona", "Caja Ferroviaria", 1],
  ["Plaza Gualberto Villarroel", "Plaza", "Plaza Villarroel", 3],
  ["Villa Pabón", "Zona", "Villa Pabón", 1],
  ["Villa Fátima", "Zona", "Villa Fátima", 3],
  ["Villa El Carmen", "Zona", "Villa El Carmen", 2],
  ["Terminal Minasa", "Terminal", "Minasa", 2],
  ["Chuquiaguillo", "Zona", "Chuquiaguillo", 2],
  ["Estadio Hernando Siles", "Estadio", "Estadio", 3],
  ["Miraflores", "Zona", "Miraflores", 2],
  ["Hospital de Clínicas", "Hospital", "Hospital de Clínicas", 2],
  ["Hospital Obrero N° 1", "Hospital", "Hospital Obrero", 2],
  ["Villa Copacabana", "Zona", "Villa Copacabana", 2],
  ["San Antonio", "Zona", "San Antonio", 2],
  ["Pampahasi", "Zona", "Pampahasi", 2],
  ["Alto Pampahasi", "Zona", "Alto Pampahasi", 1],
  ["Villa Armonía", "Zona", "Villa Armonía", 2],
  ["KUPINI", "Zona", "Kupini", 2],
  ["Valle de las Flores", "Zona", "Valle de las Flores", 2],
  ["Callapa", "Zona", "Callapa", 2],
  ["Villa Salomé", "Zona", "Villa Salomé", 2],
  ["Sopocachi", "Zona", "Sopocachi", 2],
  ["Plaza Abaroa", "Plaza", "Plaza Abaroa", 2],
  ["Plaza España", "Plaza", "Plaza España", 2],
  ["Tembladerani Central", "Zona", "Tembladerani", 2],
  ["Bajo Llojeta", "Zona", "Llojeta", 2],
  ["Alto Pasankeri Sur", "Zona", "Pasankeri", 2],
  // Zona Sur
  ["Obrajes", "Zona", "Obrajes", 3],
  ["Mercado de Alto Obrajes", "Mercado", "Alto Obrajes", 2],
  ["Parque Bella Vista", "", "Bella Vista", 2],
  ["Bajo Seguencoma", "Zona", "Seguencoma", 2],
  ["Parque La Florida", "", "La Florida", 2],
  ["Calacoto", "Zona", "Calacoto", 3],
  ["San Miguel", "Zona", "San Miguel", 3],
  ["Los Pinos", "Zona", "Los Pinos", 2],
  ["Cota Cota", "Zona", "Cota Cota", 3],
  ["Achumani", "Zona", "Achumani", 3],
  ["Irpavi", "Zona", "Irpavi", 3],
  ["Irpavi II", "Zona", "Irpavi II", 2],
  ["Chasquipampa", "Zona", "Chasquipampa", 3],
  ["Ovejuyo", "Zona", "Ovejuyo", 2],
  ["Mallasilla", "Zona", "Mallasilla", 2],
  ["Mallasa", "Zona", "Mallasa", 3],
  ["Valle de Aranjuez", "Zona", "Aranjuez", 2],
  ["Plaza Central de Jupapina", "Plaza", "Jupapina", 2],
  // El Alto
  ["Ceja El Alto - Reloj", "", "Ceja", 3],
  ["16 de Julio", "Zona", "16 de Julio", 3],
  ["Ballivián", "Zona", "Villa Ballivián", 2],
  ["Alto Lima", "Zona", "Alto Lima", 2],
  ["Estación UPEA / Yatiña Uta", "Teleférico", "UPEA", 2],
  ["Estación Ex-tranca Río Seco / Waña Jawira", "Teleférico", "Río Seco", 3],
  ["Villa Adela", "Zona", "Villa Adela", 3],
  ["Ciudad Satélite", "Zona", "Ciudad Satélite", 3],
  ["Plaza 12 de Octubre", "Plaza", "12 de Octubre", 2],
  ["Santiago II", "Zona", "Santiago II", 2],
  ["Rosas Pampa", "Zona", "Rosas Pampa", 2],
  ["Nuevos Horizontes", "Zona", "Nuevos Horizontes", 2],
  ["Senkata", "Zona", "Senkata", 3],
  ["Ventilla I", "Zona", "Ventilla", 3],
  // El punto «Aeropuerto» del mapa está en medio de la pista; esta oficina queda en la terminal.
  ["Sindicato AASANA La Paz", "Oficina", "Aeropuerto", 3],
];

/** @throws si algún nombre ya no está en el mapa: mejor enterarse al armar que dejar un letrero a medias. */
export function ubicarHitos(lugares: Lugar[], filas: FilaDeHito[]): Hito[] {
  const faltan: string[] = [];
  const hitos = filas.flatMap(([enElMapa, tipo, nombre, fama]) => {
    const lugar = lugares.find((l) => l.nombre === enElMapa && (tipo === "" || l.tipo === tipo));
    if (!lugar) faltan.push(enElMapa);
    return lugar ? [{ nombre, fama, x: lugar.x, y: lugar.y }] : [];
  });
  if (faltan.length > 0) throw new Error(`Hitos que no están en el mapa: ${faltan.join(", ")}`);
  return hitos;
}

/** Los hitos también se buscan: quien escribe «ceja» quiere la Ceja, no la primera farmacia que se llame así. */
export function sumarHitos(lugares: Lugar[], hitos: Hito[]): Lugar[] {
  const plano = (n: string) => n.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const repetido = (l: Lugar) =>
    hitos.some((h) => plano(h.nombre) === plano(l.nombre) && Math.hypot(h.x - l.x, h.y - l.y) < 600) ||
    l.tipo === "Aeropuerto";
  return [
    ...hitos.map((h) => ({ nombre: h.nombre, tipo: "Lugar conocido", x: h.x, y: h.y, peso: 100 + 10 * h.fama })),
    ...lugares.filter((l) => !repetido(l)),
  ];
}
