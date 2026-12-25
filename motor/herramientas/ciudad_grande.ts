/**
 * Una ciudad inventada del tamaño de La Paz y El Alto, para medir sin depender de los datos reales.
 *
 * Es una malla de calles torcida sobre una ladera. Lo que importa para que la medida no engañe es que
 * los recorridos se parezcan a los de verdad: casi todos van de un barrio alejado a otro pasando por el
 * centro, por las mismas avenidas, así que comparten paradas y hay muchas combinaciones posibles.
 */
import { segundosAPie } from "../src/paso.ts";
import type { Calles, Ciudad, Modo, Punto, Recorrido, Tarifa } from "../src/tipos.ts";

const LADO = 245;
const ENTRE_ESQUINAS = 70;
/** Una de cada tantas calles es avenida, y por ahí van los vehículos. */
const CADA_AVENIDA = 7;

/** Números al azar que salen siempre iguales con la misma semilla (mulberry32). */
export function azarCon(semilla: number): () => number {
  let s = semilla >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** El Alto plano al oeste, la hoyada en medio y el sur más bajo. */
function alturaDe(x: number, y: number): number {
  const ancho = LADO * ENTRE_ESQUINAS;
  const ladera = 1 / (1 + Math.exp((x / ancho - 0.4) * 14));
  return Math.round(3300 + 300 * (y / ancho) + 500 * ladera + 25 * Math.sin(x / 300) * Math.cos(y / 260));
}

function armarCalles(azar: () => number): Calles {
  const nudos = LADO * LADO;
  const x = new Int32Array(nudos);
  const y = new Int32Array(nudos);
  const altura = new Int16Array(nudos);
  for (let n = 0; n < nudos; n++) {
    x[n] = (n % LADO) * ENTRE_ESQUINAS + Math.round(azar() * 24);
    y[n] = Math.floor(n / LADO) * ENTRE_ESQUINAS + Math.round(azar() * 24);
    altura[n] = alturaDe(x[n], y[n]);
  }
  const a: number[] = [];
  const b: number[] = [];
  const cruzar = (desde: number, hasta: number) => {
    a.push(desde);
    b.push(hasta);
  };
  for (let n = 0; n < nudos; n++) {
    const columna = n % LADO;
    const fila = Math.floor(n / LADO);
    // Faltan calles, como en las laderas, pero nunca un pedazo de avenida.
    if (columna + 1 < LADO && (fila % CADA_AVENIDA === 0 || azar() < 0.8)) cruzar(n, n + 1);
    if (fila + 1 < LADO && (columna % CADA_AVENIDA === 0 || azar() < 0.8)) cruzar(n, n + LADO);
  }
  const cuadras = a.length;
  const metros = Uint16Array.from(a, (n, c) => Math.max(1, Math.hypot(x[n] - x[b[c]], y[n] - y[b[c]])));
  const inicio = new Int32Array(nudos + 1);
  for (const n of [...a, ...b]) inicio[n + 1]++;
  for (let n = 0; n < nudos; n++) inicio[n + 1] += inicio[n];
  const lleno = inicio.slice();
  const vecino = new Int32Array(2 * cuadras);
  const ida = new Uint16Array(2 * cuadras);
  const cuadra = new Int32Array(2 * cuadras);
  for (let c = 0; c < cuadras; c++) {
    for (const [n, m] of [[a[c], b[c]], [b[c], a[c]]]) {
      const e = lleno[n]++;
      vecino[e] = m;
      ida[e] = segundosAPie(metros[c], altura[m] - altura[n], false);
      cuadra[e] = c;
    }
  }
  return {
    nudos, x, y, altura, inicio, vecino, ida, cuadra, cuadras,
    a: Int32Array.from(a), b: Int32Array.from(b), metros,
    clase: new Uint8Array(cuadras).fill(4),
    nombre: Uint16Array.from(a, (n, c) => 1 + (b[c] === n + 1 ? Math.floor(n / LADO) : LADO + (n % LADO))),
    trazoInicio: new Int32Array(cuadras + 1),
    trazo: new Int32Array(0),
    nombres: ["", ...Array.from({ length: LADO }, (_, i) => `Calle ${i}`),
      ...Array.from({ length: LADO }, (_, i) => `Avenida ${i}`)],
  };
}

const TARIFAS: Tarifa[] = [
  { id: "minibus", nombre: "Minibús", centavos: 240, zonas: [[240, 350, 500], [350, 240, 300], [500, 300, 240]] },
  { id: "micro", nombre: "Micro", centavos: 200 },
  { id: "pumakatari", nombre: "PumaKatari", centavos: 300, transbordo: 100 },
  { id: "teleferico", nombre: "Teleférico", centavos: 300, transbordo: 200 },
];
const FLOTA: Record<Modo, { cuantos: number; metrosPorSegundo: number; cada: number; tarifa: string }> = {
  teleferico: { cuantos: 20, metrosPorSegundo: 5, cada: 12, tarifa: "teleferico" },
  pumakatari: { cuantos: 14, metrosPorSegundo: 5, cada: 600, tarifa: "pumakatari" },
  micro: { cuantos: 20, metrosPorSegundo: 3.6, cada: 600, tarifa: "micro" },
  trufi: { cuantos: 16, metrosPorSegundo: 4.4, cada: 420, tarifa: "minibus" },
  minibus: { cuantos: 80, metrosPorSegundo: 4.4, cada: 300, tarifa: "minibus" },
};

/** El Alto, La Paz y el sur, como en los pasajes de verdad. */
function zonaDe(nudo: number): number {
  if (nudo % LADO < LADO * 0.4) return 0;
  return Math.floor(nudo / LADO) > LADO * 0.35 ? 1 : 2;
}

export function armarCiudadGrande(semilla = 1): Ciudad {
  const azar = azarCon(semilla);
  const calles = armarCalles(azar);
  const avenidas = Math.floor((LADO - 1) / CADA_AVENIDA);
  const cruce = (centro: number, radio: number) => {
    const uno = () => Math.min(avenidas, Math.max(0, Math.round(centro + (2 * azar() - 1) * radio)));
    return [uno() * CADA_AVENIDA, uno() * CADA_AVENIDA];
  };

  const recorridos: Recorrido[] = [];
  const agregar = (modo: Modo, linea: number, nudos: number[], cadaCuantos: number, saltos: boolean) => {
    const { metrosPorSegundo, cada, tarifa } = FLOTA[modo];
    const paradas: number[] = [];
    const llegada: number[] = [];
    const enTrazo: number[] = [];
    let metros = 0;
    nudos.forEach((n, i) => {
      if (i > 0) metros += Math.hypot(calles.x[n] - calles.x[nudos[i - 1]], calles.y[n] - calles.y[nudos[i - 1]]);
      // Las paradas son de la avenida, no del recorrido: por eso se comparten.
      const para = saltos || ((n % LADO) + Math.floor(n / LADO)) % cadaCuantos === 0;
      if (!para && i > 0 && i < nudos.length - 1) return;
      paradas.push(n);
      llegada.push(Math.round(metros / metrosPorSegundo));
      enTrazo.push(i);
    });
    recorridos.push({
      id: `r${recorridos.length}`, linea: `${modo}-${linea}`, modo, nombre: `${modo} ${linea}`,
      desde: "", hasta: "", por: [], color: "#888888", tarifa, cada: Math.round(cada * (0.6 + azar())),
      horario: [[300, 1380], [300, 1380], [360, 1320], [360, 1320]],
      paradas: Int32Array.from(paradas), llegada: Int32Array.from(llegada),
      trazo: Int32Array.from(nudos.flatMap((n) => [calles.x[n], calles.y[n]])),
      enTrazo: Int32Array.from(enTrazo),
      zona: Uint8Array.from(paradas, (n) => (tarifa === "minibus" ? zonaDe(n) : 0)),
    });
  };

  for (const modo of Object.keys(FLOTA) as Modo[]) {
    for (let linea = 0; linea < FLOTA[modo].cuantos / 2; linea++) {
      const medio = avenidas / 2;
      const puntos = [cruce(medio, medio), cruce(medio, 4), cruce(medio, medio)];
      let nudos: number[];
      if (modo === "teleferico") {
        const [desde, , hasta] = puntos;
        const estaciones = 5 + Math.floor(azar() * 4);
        nudos = Array.from({ length: estaciones }, (_, i) => {
          const parte = i / (estaciones - 1) / 2;
          const columna = Math.round(desde[0] + (hasta[0] - desde[0]) * parte);
          return Math.round(desde[1] + (hasta[1] - desde[1]) * parte) * LADO + columna;
        });
      } else {
        nudos = [puntos[0][1] * LADO + puntos[0][0]];
        for (const [columna, fila] of puntos.slice(1)) {
          // Va zigzagueando de avenida en avenida hasta el siguiente punto.
          for (;;) {
            const n = nudos.at(-1)!;
            const faltaX = columna - (n % LADO);
            const faltaY = fila - Math.floor(n / LADO);
            if (faltaX === 0 && faltaY === 0) break;
            const porX = azar() < Math.abs(faltaX) / (Math.abs(faltaX) + Math.abs(faltaY));
            const paso = porX ? Math.sign(faltaX) : Math.sign(faltaY) * LADO;
            for (let i = 0; i < CADA_AVENIDA; i++) nudos.push(nudos.at(-1)! + paso);
          }
        }
      }
      const cadaCuantos = modo === "pumakatari" ? 7 : 3;
      agregar(modo, linea, nudos, cadaCuantos, modo === "teleferico");
      agregar(modo, linea, nudos.toReversed(), cadaCuantos, modo === "teleferico");
    }
  }

  const lado = LADO * ENTRE_ESQUINAS;
  const columnas = Math.ceil(lado / 90) + 1;
  return {
    nombre: "Ciudad inventada", fecha: "2026-01-01",
    marco: { lat0: -16.6, lon0: -68.25, metrosPorLat: 111195, metrosPorLon: 106600, ancho: lado, alto: lado },
    calles, recorridos, paradas: new Map(), tarifas: new Map(TARIFAS.map((t) => [t.id, t])), lugares: [],
    relieve: {
      paso: 90, columnas, filas: columnas,
      alturas: Int16Array.from({ length: columnas * columnas }, (_, i) =>
        alturaDe((i % columnas) * 90, Math.floor(i / columnas) * 90)),
    },
  };
}

/** Un punto cualquiera, más seguido cerca del centro que en las orillas, como los viajes de verdad. */
export function puntoAlAzar(azar: () => number): Punto {
  const lado = LADO * ENTRE_ESQUINAS;
  const uno = () => Math.round(lado * (0.05 + 0.9 * ((azar() + azar()) / 2)));
  return { x: uno(), y: uno() };
}
