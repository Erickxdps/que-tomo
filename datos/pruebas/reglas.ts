/** Lo que tiene que cumplir cualquier ciudad ya armada, la de verdad o una de mentira. */
import assert from "node:assert/strict";
import { abrirCiudad, empaquetar } from "../../motor/src/formato.ts";
import type { Calles, Ciudad, Recorrido } from "../../motor/src/tipos.ts";
import { alSegmento2, largoDe } from "../src/geometria.ts";

const seguidos = (lista: ArrayLike<number>) => Array.from({ length: lista.length - 1 }, (_, i) => lista[i + 1] - lista[i]);
const quien = (r: Recorrido) => `${r.id} ${r.nombre}`;

export const REGLAS: Record<string, (ciudad: Ciudad) => void> = {
  "cada recorrido pasa por paradas que existen, y a cada una llega después que a la anterior": ({ recorridos, paradas, calles }) => {
    assert.equal(new Set(recorridos.map((r) => r.id)).size, recorridos.length, "hay un identificador repetido");
    for (const r of recorridos) {
      const n = r.paradas.length;
      assert.ok(n >= 2, quien(r));
      assert.deepEqual([r.llegada.length, r.enTrazo.length, r.zona.length], [n, n, n], quien(r));
      assert.equal(r.llegada[0], 0, quien(r));
      assert.ok(seguidos(r.llegada).every((s) => s > 0), `${quien(r)}: el tiempo no avanza`);
      assert.ok(seguidos(r.paradas).every((s) => s !== 0), `${quien(r)}: repite una parada`);
      for (const p of r.paradas) {
        assert.ok(p >= 0 && p < calles.nudos, `${quien(r)}: la parada ${p} no está en la red`);
        assert.ok(paradas.get(p), `${quien(r)}: la parada ${p} no tiene nombre`);
      }
    }
  },

  "cada parada está junto a su lugar en el dibujo, y en orden": ({ recorridos, calles }) => {
    for (const r of recorridos) {
      assert.deepEqual([r.enTrazo[0], r.enTrazo.at(-1)], [0, r.trazo.length / 2 - 1], quien(r));
      assert.ok(seguidos(r.enTrazo).every((s) => s > 0), quien(r));
      r.paradas.forEach((p, i) => {
        const [x, y] = [r.trazo[2 * r.enTrazo[i]], r.trazo[2 * r.enTrazo[i] + 1]];
        const lejos = Math.hypot(calles.x[p] - x, calles.y[p] - y);
        assert.ok(lejos <= 50, `${quien(r)}: la parada ${i} está a ${Math.round(lejos)} m del dibujo`);
      });
    }
  },

  // Un tramo recto de dos kilómetros no es un salto: una avenida recta no necesita puntos en el medio. Un salto se
  // nota en que la línea pasa por donde no hay calle. Por la Autopista no se camina, así que no está en la red.
  "el dibujo va siempre por una calle, menos el teleférico y lo que va por la Autopista": ({ recorridos, calles }) => {
    const aLaCalle = distanciaALaCalle(calles);
    for (const r of recorridos.filter((x) => x.modo !== "teleferico")) {
      let afuera = 0;
      for (let i = 2; i < r.trazo.length; i += 2) {
        const [x0, y0, x1, y1] = r.trazo.subarray(i - 2, i + 2);
        const pasos = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / PASO);
        for (let k = 0; k < pasos; k++) {
          if (aLaCalle(x0 + ((x1 - x0) * k) / pasos, y0 + ((y1 - y0) * k) / pasos) > 40) afuera += PASO;
        }
      }
      const permitido = r.por.includes("Autopista") ? 6000 : 0;
      assert.ok(afuera <= permitido, `${quien(r)}: ${afuera} m fuera de toda calle`);
    }
  },

  "ningún vehículo va más rápido ni más lento de lo creíble": ({ recorridos }) => {
    for (const r of recorridos) {
      const porHora = (3.6 * largoDe(r.trazo)) / r.llegada.at(-1)!;
      assert.ok(porHora > 6 && porHora < 40, `${quien(r)}: ${porHora.toFixed(1)} km/h`);
      assert.ok(r.cada >= 60 && r.cada <= 3600, quien(r));
      for (const franja of r.horario) {
        if (franja) assert.ok(franja[0] >= 0 && franja[0] < franja[1] && franja[1] - franja[0] <= 1440, `${quien(r)}: ${franja}`);
      }
    }
  },

  // En la Autopista no se para, y un puente puede dejar un tramo más largo que los demás.
  "el que para donde se lo piden no pasa un kilómetro sin una parada, salvo por la Autopista": ({ recorridos }) => {
    const conParadas = new Set(["teleferico", "pumakatari"]);
    for (const r of recorridos.filter((x) => !conParadas.has(x.modo) && !x.por.includes("Autopista"))) {
      r.enTrazo.forEach((hasta, i) => {
        const metros = i === 0 ? 0 : largoDe(r.trazo.subarray(2 * r.enTrazo[i - 1], 2 * hasta + 2));
        assert.ok(metros < 1000, `${quien(r)}: ${Math.round(metros)} m antes de la parada ${i}`);
      });
    }
  },

  "una línea es la ida, la vuelta o las dos, con el mismo nombre, y su color se entiende": ({ recorridos }) => {
    for (const [linea, suyos] of Map.groupBy(recorridos, (r) => r.linea)) {
      assert.ok(suyos.length <= 2, `${linea} tiene ${suyos.length} recorridos`);
      assert.equal(new Set(suyos.map((r) => `${r.modo} ${r.nombre}`)).size, 1, linea);
      assert.ok(linea.startsWith(`${suyos[0].modo}-`), linea);
    }
    for (const r of recorridos) {
      assert.match(r.color, /^(#[0-9a-f]{6})?$/i, quien(r));
      assert.ok(r.desde && r.hasta && r.por.every((p) => p && p !== r.desde && p !== r.hasta), quien(r));
    }
  },

  "todo tramo tiene un precio": ({ recorridos, tarifas }) => {
    for (const t of tarifas.values()) {
      const precios = t.zonas?.flat() ?? [t.centavos];
      if (t.zonas) assert.deepEqual(t.zonas.map((fila) => fila.length), [3, 3, 3], t.id);
      assert.ok(precios.every((p) => Number.isInteger(p) && p > 0), t.id);
      assert.equal(t.centavos, Math.min(...precios), t.id);
      assert.ok((t.transbordo ?? 0) <= t.centavos, t.id);
    }
    for (const r of recorridos) {
      const tarifa = tarifas.get(r.tarifa);
      assert.ok(tarifa, `${quien(r)} no tiene tarifa`);
      assert.ok(r.zona.every((z) => z <= (tarifa.zonas ? 2 : 0)), quien(r));
    }
  },

  "desde cualquier parada se puede caminar a cualquier otra": ({ calles, paradas }) => {
    const vistos = new Uint8Array(calles.nudos);
    const pila = [[...paradas.keys()][0]];
    vistos[pila[0]] = 1;
    while (pila.length > 0) {
      const n = pila.pop()!;
      for (let i = calles.inicio[n]; i < calles.inicio[n + 1]; i++) {
        if (vistos[calles.vecino[i]]) continue;
        vistos[calles.vecino[i]] = 1;
        pila.push(calles.vecino[i]);
      }
    }
    assert.equal(vistos.filter((v) => v === 0).length, 0, "hay esquinas a las que no se llega");
  },

  "ninguna cuadra mide menos que la línea recta entre sus puntas": ({ calles }) => {
    for (let c = 0; c < calles.cuadras; c++) {
      const [a, b] = [calles.a[c], calles.b[c]];
      const recta = Math.hypot(calles.x[a] - calles.x[b], calles.y[a] - calles.y[b]);
      assert.ok(a !== b && calles.metros[c] >= Math.floor(recta), `cuadra ${c}: ${calles.metros[c]} m, y en línea recta ${recta}`);
    }
  },

  "los lugares tienen nombre y están dentro del mapa": ({ lugares, marco }) => {
    for (const { nombre, tipo, x, y } of lugares) {
      assert.ok(nombre && tipo, `${nombre} (${tipo})`);
      assert.ok(x >= 0 && x <= marco.ancho && y >= 0 && y <= marco.alto, `${nombre}: ${x}, ${y}`);
    }
  },

  "guardar y volver a abrir da lo mismo": (ciudad) => {
    const texto = JSON.stringify(empaquetar(ciudad));
    const abierta = abrirCiudad(JSON.parse(texto));
    assert.deepEqual(abierta, ciudad);
    assert.ok(JSON.stringify(empaquetar(abierta)) === texto, "al guardarla de nuevo cambió");
  },
};

const PASO = 25;
const CELDA = 60;

/** Cuánto hay de un punto a la calle más cercana. Solo mira las que están a menos de una celda; si no hay, infinito. */
function distanciaALaCalle({ cuadras, a, b, x, y, trazo, trazoInicio }: Calles): (px: number, py: number) => number {
  type Segmento = [x0: number, y0: number, x1: number, y1: number];
  const celdas = new Map<number, Segmento[]>();
  const celda = (px: number, py: number) => Math.floor(px / CELDA) * 100_000 + Math.floor(py / CELDA);
  for (let c = 0; c < cuadras; c++) {
    const puntos = [x[a[c]], y[a[c]], ...trazo.subarray(trazoInicio[c], trazoInicio[c + 1]), x[b[c]], y[b[c]]];
    for (let i = 2; i < puntos.length; i += 2) {
      const [x0, y0, x1, y1] = puntos.slice(i - 2, i + 2);
      const pasos = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (CELDA / 2)) || 1;
      const suyas = Array.from({ length: pasos + 1 }, (_, k) => celda(x0 + ((x1 - x0) * k) / pasos, y0 + ((y1 - y0) * k) / pasos));
      for (const clave of new Set(suyas)) {
        const lista = celdas.get(clave);
        if (lista) lista.push([x0, y0, x1, y1]);
        else celdas.set(clave, [[x0, y0, x1, y1]]);
      }
    }
  }
  return (px, py) => {
    let menor = Infinity;
    for (const dx of [-CELDA, 0, CELDA]) {
      for (const dy of [-CELDA, 0, CELDA]) {
        for (const s of celdas.get(celda(px + dx, py + dy)) ?? []) menor = Math.min(menor, alSegmento2(px, py, ...s));
      }
    }
    return Math.sqrt(menor);
  };
}
