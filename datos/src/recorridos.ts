/**
 * Qué recorridos entran y con qué camino.
 *
 * Cada relación de OpenStreetMap se rearma y se sigue en los dos sentidos. El sentido bueno se nota solo: por él
 * se cubre la guía entera sin salirse, y por el otro hay que desviarse kilómetros. Lo que no llega a un mínimo de
 * calidad se descarta y queda anotado con su motivo.
 */
import type { Modo } from "../../motor/src/tipos.ts";
import type { Relacion, Via } from "./osm.ts";
import { rearmar } from "./rearmar.ts";
import type { RedDeRuedas } from "./ruedas.ts";
import { seguir, type Seguido } from "./seguir.ts";

export interface RecorridoArmado {
  relacion: Relacion;
  modo: Modo;
  numero: string;
  linea: string;
  desde: string;
  hasta: string;
  /** Números de `RedDeRuedas` por donde pasa. */
  nudos: number[];
  metros: number;
  nota: number;
  pedazos: number;
  /** El mapa lo listaba en el sentido contrario al de las calles. */
  estabaAlReves: boolean;
  /** El mismo recorrido en el otro sentido, si las calles también lo permiten. */
  otroSentido: { nudos: number[]; metros: number; nota: number } | null;
}

export interface Descartado {
  id: number;
  nombre: string;
  motivo: string;
}

/** Cero es perfecto. Suma la parte que se sale de la guía, la que va en contra (vale doble) y la que no se cubrió. */
export function nota(s: Seguido): number {
  if (s.metros === 0) return Infinity;
  return (s.fuera + 2 * s.enContra) / s.metros + (1 - s.cubierto);
}

export const NOTA_MAXIMA = 0.13;
/** Si el otro sentido también sale casi perfecto, la calle es de doble vía y el recorrido vale para los dos. */
const NOTA_DE_DOBLE_VIA = 0.01;
const LARGO_MINIMO = 3000;
/** Pasar dos veces por las mismas cuadras quiere decir que los pedazos se juntaron en mal orden. */
const REPASO_MAXIMO = 0.1;

export function modoDe({ etiquetas: e }: Relacion): Modo {
  const texto = `${e.name ?? ""} ${e.network ?? ""} ${e.operator ?? ""} ${e.ref ?? ""}`;
  if (e.route === "aerialway") return "teleferico";
  if (/puma\s*katari|lapazbus|la paz bus/i.test(texto)) return "pumakatari";
  if (/^trufi/i.test(e.name ?? "")) return "trufi";
  if (/^(micro\s*bus|micro|bus)\b/i.test(e.name ?? "")) return "micro";
  return "minibus";
}

/** El número va en el nombre («MiniBus 204»); la etiqueta `ref` a veces tiene un error de dedo. */
export function numeroDe({ etiquetas: e }: Relacion): string {
  return /(?:minibus|microbus|micro|trufi|bus)\s+(\d+)/i.exec(e.name ?? "")?.[1] ?? /^\d+$/.exec(e.ref ?? "")?.[0] ?? "";
}

const DE_UNA_RUTA = new Set(["", "forward", "backward", "route"]);

export function viasDe(r: Relacion, vias: ReadonlyMap<number, Via>): Via[] {
  return r.miembros
    .filter((m) => m.tipo === "way" && DE_UNA_RUTA.has(m.papel) && vias.has(m.id))
    .map((m) => vias.get(m.id)!);
}

export function armarRecorridos(
  relaciones: Relacion[],
  vias: ReadonlyMap<number, Via>,
  red: RedDeRuedas,
): { armados: RecorridoArmado[]; descartados: Descartado[] } {
  const armados: RecorridoArmado[] = [];
  const descartados: Descartado[] = [];
  for (const relacion of relaciones) {
    const e = relacion.etiquetas;
    const nombre = e.name ?? e.ref ?? "sin nombre";
    const fuera = (motivo: string) => descartados.push({ id: relacion.id, nombre, motivo });
    const modo = modoDe(relacion);
    const ruta = modo === "pumakatari" ? (e.ref ?? "").replace(/^puma\s*katari-?/i, "") : "";
    const numero = modo === "pumakatari" ? "" : numeroDe(relacion);
    const propias = viasDe(relacion, vias);
    if (propias.length === 0) { fuera("no tiene calles"); continue; }
    if (modo === "pumakatari" ? ruta === "" || /^pk/i.test(ruta) : numero === "") { fuera("no dice qué línea es"); continue; }

    const guia = rearmar(propias, red)!;
    const ids = new Set(propias.map((v) => v.id));
    const probar = (nudos: number[]) => {
      const s = seguir(nudos, red, ids);
      return s && { ...s, nota: nota(s), seRepasa: repaso(s.nudos, red) > REPASO_MAXIMO * s.metros };
    };
    const ida = probar(guia.nudos);
    const reves = probar(guia.nudos.toReversed());
    // Una vuelta de sentido único también se puede seguir al revés sin salirse de ella: dando la vuelta entera por
    // cada tramo. Por eso primero se mira si se repasa y después la nota. Si empatan, vale el orden de la lista.
    const [mejor, otro] = [ida, reves]
      .filter((s) => s !== null)
      .sort((p, q) => Number(p.seRepasa) - Number(q.seRepasa) || p.nota - q.nota);
    if (!mejor || mejor.nota > NOTA_MAXIMA) {
      fuera(`no se puede seguir por las calles (nota ${(mejor?.nota ?? Infinity).toFixed(2)})`);
      continue;
    }
    if (mejor.seRepasa) { fuera("sus pedazos no dicen en qué orden van"); continue; }
    if (mejor.metros < LARGO_MINIMO) { fuera(`es un trozo suelto de ${(mejor.metros / 1000).toFixed(1)} km`); continue; }

    const elOtroSirve = otro && !otro.seRepasa && otro.nota <= NOTA_MAXIMA;
    armados.push({
      relacion, modo, numero, pedazos: guia.pedazos,
      linea: `${modo}-${(ruta || numero).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      desde: e.from ?? "", hasta: e.to ?? "",
      nudos: mejor.nudos, metros: mejor.metros, nota: mejor.nota, estabaAlReves: mejor === reves,
      otroSentido: elOtroSirve ? { nudos: otro.nudos, metros: otro.metros, nota: otro.nota } : null,
    });
  }
  juntarMicrosYMinibuses(armados);
  return emparejar(armados, descartados, red);
}

/** «MicroBus 18» de ida y «MiniBus 18» de vuelta son la misma línea mal rotulada en uno de los dos lados. */
function juntarMicrosYMinibuses(armados: RecorridoArmado[]): void {
  for (const r of armados) {
    if (r.modo === "micro" && armados.some((o) => o.modo === "minibus" && o.numero === r.numero)) {
      r.modo = "minibus";
      r.linea = `minibus-${r.numero}`;
    }
  }
}

/**
 * Cada línea queda con un recorrido por sentido. Si dos relaciones salieron para el mismo lado, una se da vuelta
 * cuando las calles lo permiten; si no, está repetida. Y si solo hay una y sus calles son todas de doble vía, vale
 * para la ida y para la vuelta.
 */
function emparejar(armados: RecorridoArmado[], descartados: Descartado[], red: RedDeRuedas) {
  const quedan: RecorridoArmado[] = [];
  const deLaLinea = (r: RecorridoArmado) => quedan.filter((q) => q.linea === r.linea);
  for (const r of armados.toSorted((a, b) => a.nota - b.nota || b.metros - a.metros)) {
    const repite = (x: RecorridoArmado) => deLaLinea(x).find((q) => compartido(x, q, red) > 0.6);
    const igual = repite(r);
    const vuelto = r.otroSentido && { ...r, ...r.otroSentido, estabaAlReves: !r.estabaAlReves };
    if (!igual) quedan.push(r);
    else if (vuelto && !repite(vuelto)) quedan.push(vuelto);
    else descartados.push({ id: r.relacion.id, nombre: r.relacion.etiquetas.name ?? r.numero, motivo: `repite a la relación ${igual.relacion.id}` });
  }
  for (const r of quedan.filter((q) => deLaLinea(q).length === 1)) {
    if (!r.otroSentido || r.otroSentido.nota > NOTA_DE_DOBLE_VIA) continue;
    quedan.push({ ...r, ...r.otroSentido, desde: r.hasta, hasta: r.desde });
  }
  return { armados: quedan, descartados };
}

/** Metros que se hacen por una cuadra ya recorrida, en cualquiera de los dos sentidos. */
function repaso(nudos: number[], red: RedDeRuedas): number {
  const vistas = new Set<string>();
  let metros = 0;
  for (let i = 1; i < nudos.length; i++) {
    const cuadra = nudos[i - 1] < nudos[i] ? `${nudos[i - 1]}-${nudos[i]}` : `${nudos[i]}-${nudos[i - 1]}`;
    if (vistas.has(cuadra)) metros += red.recta(nudos[i - 1], nudos[i]);
    vistas.add(cuadra);
  }
  return metros;
}

/** Parte de `a` que va por las mismas calles y en el mismo sentido que `b`. */
function compartido(a: RecorridoArmado, b: RecorridoArmado, red: RedDeRuedas): number {
  const flechas = new Set<string>();
  for (let i = 1; i < b.nudos.length; i++) flechas.add(`${b.nudos[i - 1]}>${b.nudos[i]}`);
  let igual = 0;
  for (let i = 1; i < a.nudos.length; i++) {
    if (flechas.has(`${a.nudos[i - 1]}>${a.nudos[i]}`)) igual += red.recta(a.nudos[i - 1], a.nudos[i]);
  }
  return igual / a.metros;
}
