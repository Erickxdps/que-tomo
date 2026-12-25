import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Perfil, Viaje } from "../../motor/src/tipos.ts";
import { hiloTirante, tensar } from "../src/viaje/cable.ts";
import { enLaRuta, lineasCortadas, masCerca, pasaPor } from "../src/viaje/cortadas.ts";
import { escalaDe, suelo, trazador, trozosDe } from "../src/viaje/dibujo.ts";
import { claveDe, desnivel, pasosDe, queToma } from "../src/viaje/pasos.ts";
import { alturaEnElMomento, aLoLargo, posicionEn, trazoABordo } from "../src/viaje/posicion.ts";
import { ciudadReal, lugar, viajes } from "./apoyo.ts";

const ciudad = ciudadReal();
const ejemplo = viajes("Ciudad Satélite", "Cota Cota");
const lejos = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe("dónde se está en cada momento", () => {
  it("empieza en el origen y termina en el destino", () => {
    for (const viaje of ejemplo.viajes) {
      assert.ok(lejos(posicionEn(ciudad, viaje, 0), lugar("Ciudad Satélite")) < 60);
      assert.ok(lejos(posicionEn(ciudad, viaje, viaje.segundos), lugar("Cota Cota")) < 60);
    }
  });

  it("avanza sin saltos: en 5 segundos nadie recorre más de 120 metros", () => {
    for (const viaje of ejemplo.viajes) {
      let antes = posicionEn(ciudad, viaje, 0);
      for (let s = 5; s <= viaje.segundos; s += 5) {
        const ahora = posicionEn(ciudad, viaje, s);
        assert.ok(lejos(antes, ahora) < 120, `salta ${Math.round(lejos(antes, ahora))} m en el segundo ${s}`);
        assert.ok(ahora.tramo >= antes.tramo);
        antes = ahora;
      }
    }
  });

  it("mientras se espera no se mueve", () => {
    const [viaje] = ejemplo.viajes;
    const i = viaje.tramos.findIndex((t) => t.tipo === "en-vehiculo");
    const llega = viaje.tramos.slice(0, i).reduce((s, t) => s + t.segundos, 0);
    const [a, b] = [posicionEn(ciudad, viaje, llega + 5), posicionEn(ciudad, viaje, llega + 60)];
    assert.ok(a.esperando && b.esperando);
    assert.equal(lejos(a, b), 0);
  });

  it("a bordo, el dibujo va de donde se sube a donde se baja", () => {
    for (const viaje of ejemplo.viajes) {
      let termina = 0;
      for (const tramo of viaje.tramos) {
        const sale = termina + (tramo.tipo === "en-vehiculo" ? tramo.espera : 0);
        termina = sale + tramo.segundos;
        if (tramo.tipo === "a-pie") continue;
        const trazo = trazoABordo(ciudad.recorridos[tramo.recorrido], tramo);
        assert.ok(lejos(posicionEn(ciudad, viaje, sale), { x: trazo[0], y: trazo[1] }) < 1);
        assert.ok(lejos(posicionEn(ciudad, viaje, termina), { x: trazo.at(-2)!, y: trazo.at(-1)! }) < 1);
      }
    }
  });

  it("reparte el camino por metros, no por puntos", () => {
    const trazo = Int32Array.from([0, 0, 10, 0, 10, 90]);
    assert.deepEqual(aLoLargo(trazo, 0, 2, 0.5), { x: 10, y: 40 });
    assert.deepEqual(aLoLargo(trazo, 0, 2, 1), { x: 10, y: 90 });
    assert.deepEqual(aLoLargo(trazo, 1, 1, 0.5), { x: 10, y: 0 });
  });
});

describe("el cable del teleférico", () => {
  it("es un hilo tirante: pasa por encima de todo y nunca se hunde", () => {
    const puntos: [number, number][] = [[0, 100], [1, 80], [2, 130], [3, 90], [4, 95], [5, 60]];
    assert.deepEqual(hiloTirante(puntos), [[0, 100], [2, 130], [4, 95], [5, 60]]);
    assert.deepEqual(hiloTirante([[0, 5], [1, 0], [2, 5]]), [[0, 5], [2, 5]]);
  });

  it("no cambia cuándo empieza ni cuándo termina cada tramo", () => {
    ejemplo.viajes.forEach((viaje, i) => {
      const [antes, despues] = [ejemplo.perfiles[i], tensar(ciudad, viaje, ejemplo.perfiles[i])];
      antes.tramos.forEach(({ puntos }, k) => {
        const nuevos = despues.tramos[k].puntos;
        assert.deepEqual(nuevos.slice(0, 4), puntos.slice(0, 4));
        assert.deepEqual(nuevos.slice(-2), puntos.slice(-2));
        // Los dos primeros coinciden si no se espera nada; de ahí en adelante no se repite ningún momento.
        for (let j = 4; j < nuevos.length; j += 2) assert.ok(nuevos[j] > nuevos[j - 2]);
      });
      assert.ok(despues.maximo >= antes.maximo && despues.minimo <= antes.minimo);
    });
  });
});

describe("el dibujo del perfil", () => {
  const [viaje] = ejemplo.viajes;
  const perfil = tensar(ciudad, viaje, ejemplo.perfiles[0]);
  const cuadro = { ancho: 360, alto: 160, arriba: 30, abajo: 30, lados: 10 };

  it("los trozos van seguidos y cubren todo el viaje", () => {
    const trozos = trozosDe(viaje, perfil, trazador(escalaDe([viaje], [perfil]), cuadro));
    assert.equal(trozos[0].desde, 0);
    for (let i = 1; i < trozos.length; i++) assert.ok(Math.abs(trozos[i].desde - trozos[i - 1].hasta) < 0.01);
    assert.ok(Math.abs(trozos.at(-1)!.hasta - viaje.segundos) < 1);
    for (const t of trozos) assert.match(t.d, /^M[\d.]+ [\d.]+(L[\d.]+ [\d.]+)+$/);
    // Y se tocan: cada uno empieza en el mismo píxel donde termina el anterior.
    const horizontales = trozos.map((t) => [...t.d.matchAll(/[ML]([\d.]+)/g)].map((m) => Number(m[1])));
    for (let i = 1; i < trozos.length; i++) assert.ok(Math.abs(horizontales[i][0] - horizontales[i - 1].at(-1)!) < 0.11);
  });

  it("todo queda dentro del cuadro, también el suelo", () => {
    const t = trazador(escalaDe(ejemplo.viajes, ejemplo.perfiles), cuadro);
    for (const { d } of trozosDe(viaje, ejemplo.perfiles[0], t)) {
      for (const [x, y] of [...d.matchAll(/[ML]([\d.-]+) ([\d.-]+)/g)].map((m) => [Number(m[1]), Number(m[2])])) {
        assert.ok(x >= 9.9 && x <= 350.1 && y >= 29.9 && y <= 130.1, `${x} ${y}`);
      }
    }
    assert.match(suelo(ciudad, viaje, perfil, t, 140), /^M.*L[\d.]+ 140L10 140Z$/);
  });

  it("un viaje casi plano se dibuja casi plano", () => {
    const { minimo, maximo } = escalaDe([viaje], [{ minimo: 3600, maximo: 3620, tramos: [] }]);
    assert.equal(maximo - minimo, 300);
    assert.equal((maximo + minimo) / 2, 3610);
  });

  it("la altura entre dos puntos es la del medio", () => {
    const uno = { minimo: 0, maximo: 0, tramos: [{ tramo: 0, puntos: Float32Array.from([0, 100, 10, 200]) }] };
    assert.equal(alturaEnElMomento(uno, 5), 150);
    assert.equal(alturaEnElMomento(uno, 99), 200);
  });
});

describe("los pasos", () => {
  it("cuentan el viaje completo, en orden y con nombres", () => {
    for (const viaje of ejemplo.viajes) {
      const pasos = pasosDe(ciudad, viaje, "Cota Cota");
      assert.equal(pasos.length, viaje.tramos.length);
      for (const paso of pasos) {
        if (paso.tipo === "a-pie") assert.match(paso.titulo, /^(Camina \d+ min hasta|Cambia en) \S/);
        else assert.ok(paso.sube && paso.baja && !paso.sube.includes("undefined"));
      }
      const ultimo = pasos.at(-1)!;
      if (ultimo.tipo === "a-pie") assert.match(ultimo.titulo, /hasta Cota Cota$/);
    }
  });

  it("dicen «cambia» solo entre dos vehículos que paran casi juntos", () => {
    const aPie = (metros: number) => ({ tipo: "a-pie" as const, segundos: 30, metros, sube: 0, baja: 0, trazo: new Int32Array(4), calles: [] });
    const enTeleferico = ejemplo.viajes.flatMap((v) => v.tramos).find((t) => t.tipo === "en-vehiculo")!;
    const con = (metros: number): Viaje => ({ ...ejemplo.viajes[0], tramos: [aPie(metros), enTeleferico, aPie(metros), enTeleferico, aPie(metros)] });
    const titulos = (metros: number) => pasosDe(ciudad, con(metros), "casa").flatMap((p) => (p.tipo === "a-pie" ? [p.titulo.split(" ")[0]] : []));
    assert.deepEqual(titulos(40), ["Camina", "Cambia", "Camina"]);
    assert.deepEqual(titulos(200), ["Camina", "Camina", "Camina"]);
  });

  it("las otras líneas que sirven van una vez y sin la que ya se nombró", () => {
    const los = (nombre: string) => ciudad.recorridos.flatMap((r, i) => (r.nombre === nombre ? [i] : []));
    const [amarilla, roja] = [los("Línea Amarilla"), los("Línea Roja")];
    assert.ok(amarilla.length === 2 && roja.length === 2, "ida y vuelta");
    const tramos = ejemplo.viajes[0].tramos.map((t) =>
      t.tipo === "en-vehiculo" && amarilla.includes(t.recorrido) ? { ...t, tambien: [...roja, ...amarilla] } : t,
    );
    const pasos = pasosDe(ciudad, { ...ejemplo.viajes[0], tramos }, "casa");
    assert.ok(pasos.some((p) => p.tipo === "en-vehiculo" && p.tambien === "Roja"));
  });

  it("el pasaje de una ciudad a la otra va con «unos»; los que alguien publicó, no", () => {
    const paga = (desde: string, hasta: string) =>
      viajes(desde, hasta).viajes.flatMap((v) => pasosDe(ciudad, v, hasta).flatMap((p) => (p.tipo === "a-pie" ? [] : [{ paga: p.paga, r: ciudad.recorridos[p.recorrido] }])));
    const bajando = paga("Ceja", "Pérez Velasco");
    assert.ok(bajando.some((p) => p.paga === "unos Bs 3,50" && p.r.modo === "minibus"));
    for (const { paga: precio, r } of bajando) if (r.modo === "teleferico" || r.modo === "pumakatari") assert.match(precio, /^Bs /);
    for (const { paga: precio, r } of paga("Pérez Velasco", "Obrajes")) assert.match(precio, /^Bs /, r.nombre);
  });

  it("queToma da los recorridos en orden", () => {
    const [viaje] = ejemplo.viajes;
    assert.equal(queToma(viaje).length, viaje.vehiculos);
  });
});

describe("el toque sobre la ruta", () => {
  const viaje = ejemplo.viajes.find((v) => v.tramos.some((t) => t.tipo === "en-vehiculo" && ciudad.recorridos[t.recorrido].modo !== "teleferico"))!;
  const enCalle = viaje.tramos.find((t) => t.tipo === "en-vehiculo" && ciudad.recorridos[t.recorrido].modo !== "teleferico")!;
  assert.ok(enCalle.tipo === "en-vehiculo");
  const { trazo, enTrazo } = ciudad.recorridos[enCalle.recorrido];
  const medio = 2 * Math.round((enTrazo[enCalle.subeEn] + enTrazo[enCalle.bajaEn]) / 2);
  const enLaCalle = { x: trazo[medio], y: trazo[medio + 1] };

  it("si cae cerca se pega a la calle por donde va el viaje, y si cae lejos no", () => {
    const pegado = enLaRuta(ciudad, viaje, { x: enLaCalle.x + 60, y: enLaCalle.y + 60 }, 700)!;
    assert.ok(masCerca(trazo, pegado).metros < 1);
    assert.ok(lejos(pegado, enLaCalle) < 200);
    assert.equal(enLaRuta(ciudad, viaje, { x: enLaCalle.x, y: 500 }, 50), null);
  });

  it("no se pega al cable del teleférico: ahí no hay calle que bloquear", () => {
    const soloCable = { ...viaje, tramos: viaje.tramos.filter((t) => t.tipo === "a-pie" || ciudad.recorridos[t.recorrido].modo === "teleferico") };
    assert.equal(enLaRuta(ciudad, soloCable, enLaCalle, 1e6), null);
  });

  it("un bloqueo puesto así corta esa línea", () => {
    const pegado = enLaRuta(ciudad, viaje, { x: enLaCalle.x + 300, y: enLaCalle.y - 200 }, 700)!;
    const cortadas = lineasCortadas(ciudad, [{ x: Math.round(pegado.x), y: Math.round(pegado.y), radio: 90 }]);
    assert.ok(cortadas.includes(ciudad.recorridos[enCalle.recorrido].nombre));
  });
});

describe("líneas cortadas por un bloqueo", () => {
  const recto = { trazo: Int32Array.from([0, 0, 100, 0]) };

  it("mira la distancia al tramo, no solo a sus puntas", () => {
    assert.ok(pasaPor(recto, { x: 50, y: 20, radio: 20 }));
    assert.ok(!pasaPor(recto, { x: 50, y: 21, radio: 20 }));
    assert.ok(pasaPor(recto, { x: 110, y: 0, radio: 10 }));
    assert.ok(!pasaPor(recto, { x: 111, y: 0, radio: 10 }));
  });

  it("en la Autopista corta a los minibuses y no al teleférico, y los dudosos no cortan", () => {
    const autopista = { x: 11500, y: 16100, radio: 400 };
    const cortadas = lineasCortadas(ciudad, [autopista]);
    assert.ok(cortadas.some((n) => n.startsWith("Minibús")), cortadas.join());
    assert.equal(new Set(cortadas).size, cortadas.length);
    assert.deepEqual(lineasCortadas(ciudad, [{ ...autopista, dudoso: true }]), []);
  });

  it("debajo del cable corta a los de la calle y no al teleférico", () => {
    for (const { trazo } of ciudad.recorridos.filter((r) => r.modo === "teleferico")) {
      const cortadas = lineasCortadas(ciudad, [{ x: trazo[0], y: trazo[1], radio: 300 }]);
      assert.ok(!cortadas.some((n) => n.startsWith("Línea")), cortadas.join());
    }
  });
});

describe("reconocer un viaje", () => {
  it("cada manera de llegar tiene su clave, y es la misma cuando se vuelve a calcular", () => {
    for (const [desde, hasta] of [["Ciudad Satélite", "Cota Cota"], ["Senkata", "Obrajes"], ["Villa Fátima", "Mallasa"], ["Ceja", "Pérez Velasco"]]) {
      const claves = viajes(desde, hasta).viajes.map(claveDe);
      assert.equal(new Set(claves).size, claves.length, claves.join(" / "));
      assert.deepEqual(viajes(desde, hasta).viajes.map(claveDe), claves);
    }
  });
});

describe("contar el desnivel", () => {
  const dice = (...alturas: number[]) => {
    const puntos = Float64Array.from(alturas.flatMap((metros, i) => [i * 60, metros]));
    return desnivel({ minimo: 0, maximo: 0, tramos: [{ tramo: 0, puntos }] } as unknown as Perfil);
  };

  it("de punta a punta, con números que dan", () => {
    // Sin redondear antes de restar diría que de 4.080 a 3.440 hay 650.
    assert.equal(dice(4084, 3700, 3436), "Bajas 640 metros: de 4.080 a 3.440 m.");
    assert.equal(dice(3436, 3700, 4084), "Subes 640 metros: de 3.440 a 4.080 m.");
  });

  it("solo es casi plano si nunca se aleja de donde salió", () => {
    assert.equal(dice(3601, 3612, 3590, 3608), "Casi plano: todo el viaje cerca de los 3.600 m.");
    assert.equal(dice(3600, 3750, 3610), "Sales y llegas cerca de los 3.600 m, pasando por los 3.750 m.");
    assert.equal(dice(4100, 3650, 4090), "Sales y llegas cerca de los 4.100 m, pasando por los 3.650 m.");
  });

  it("si en el medio pasa de las puntas, lo dice", () => {
    assert.equal(dice(4000, 4150, 3500, 3600), "Bajas 400 metros: de 4.000 a 3.600 m, pasando por los 4.150 m y los 3.500 m.");
    assert.equal(dice(4000, 3500, 4150, 3600), "Bajas 400 metros: de 4.000 a 3.600 m, pasando por los 3.500 m y los 4.150 m.");
  });
});
