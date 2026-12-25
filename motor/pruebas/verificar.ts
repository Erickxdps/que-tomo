/**
 * Un viaje se tiene que sostener solo. Aquí se vuelve a contar tramo por tramo, con las cuentas del
 * oráculo y sin creerle nada al motor: ni los segundos, ni los centavos, ni que se pueda pasar por ahí.
 */
import assert from "node:assert/strict";
import type { Ciudad, Consulta, Punto, TramoAPie, TramoEnVehiculo, Viaje } from "../src/tipos.ts";
import { cortado, medirDistancias, metrosHasta, pegar, ventana } from "./oraculo.ts";

export function verificarViaje(ciudad: Ciudad, consulta: Consulta, viaje: Viaje): void {
  const { calles, recorridos, tarifas } = ciudad;
  const { paso = 1, bloqueos = [], modos, momento } = consulta;
  const { entre, origen, destino } = medirDistancias(ciudad, consulta.desde, consulta.hasta);
  const puntoDe = (n: number): Punto =>
    n === origen ? consulta.desde : n === destino ? consulta.hasta : { x: calles.x[n], y: calles.y[n] };
  const alturaDe = (n: number): number => {
    if (n < calles.nudos) return calles.altura[n];
    const { cuadra, fraccion } = pegar(ciudad, puntoDe(n));
    const [a, b] = [calles.altura[calles.a[cuadra]], calles.altura[calles.b[cuadra]]];
    return a + (b - a) * fraccion;
  };

  function revisarAPie(tramo: TramoAPie, de: number, a: number, limite: number): void {
    assert.equal(tramo.segundos, Math.round(entre(de, a) * paso), "segundos a pie");
    assert.ok(tramo.segundos <= limite, `${tramo.segundos} s a pie pasan de ${limite}`);
    const { trazo } = tramo;
    assert.deepEqual({ x: trazo[0], y: trazo[1] }, puntoDe(de), "empieza donde terminó el anterior");
    assert.deepEqual({ x: trazo.at(-2), y: trazo.at(-1) }, puntoDe(a), "llega a donde empieza el siguiente");
    let largo = 0;
    for (let i = 2; i < trazo.length; i += 2) {
      largo += Math.hypot(trazo[i] - trazo[i - 2], trazo[i + 1] - trazo[i - 1]);
      // Fuera de la primera y la última recta, se va siempre por una calle.
      if ((i === 2 && de === origen) || (i === trazo.length - 2 && a === destino)) continue;
      const medio = { x: (trazo[i] + trazo[i - 2]) / 2, y: (trazo[i + 1] + trazo[i - 1]) / 2 };
      assert.ok(pegar(ciudad, medio).lejos <= 1.5, "el trazo se sale de la calle");
    }
    assert.ok(Math.abs(tramo.metros - largo) <= 2 + trazo.length / 2, `${tramo.metros} m y el trazo mide ${largo}`);
    assert.ok(tramo.sube >= 0 && tramo.baja >= 0);
    assert.ok(Math.abs(tramo.sube - tramo.baja - (alturaDe(a) - alturaDe(de))) <= 1.01, "subida y bajada");
    tramo.calles.forEach((calle, i) => assert.ok(calle !== "" && calle !== tramo.calles[i - 1], "nombres de calles"));
  }

  function revisarEnVehiculo(v: TramoEnVehiculo, ahora: number, sistema: string | null, pie: number): void {
    const r = recorridos[v.recorrido];
    const tarifa = tarifas.get(r.tarifa)!;
    assert.ok(v.subeEn < v.bajaEn, "se baja después de subir");
    assert.ok(!modos || modos.includes(r.modo), "modo que no se pidió");
    for (let j = v.subeEn; j < v.bajaEn; j++) assert.ok(!cortado(r, j, bloqueos), "pasa por un bloqueo");
    assert.equal(v.segundos, r.llegada[v.bajaEn] - r.llegada[v.subeEn], "segundos a bordo");
    assert.equal(v.metros, metrosHasta(r, v.bajaEn) - metrosHasta(r, v.subeEn), "metros a bordo");
    const conTransbordo = sistema === r.tarifa && pie <= 300 && tarifa.transbordo !== undefined;
    const pasaje = (otro: typeof r, i: number, j: number) => tarifa.zonas?.[otro.zona[i]][otro.zona[j]] ?? tarifa.centavos;
    assert.equal(v.centavos, conTransbordo ? tarifa.transbordo : pasaje(r, v.subeEn, v.bajaEn), "pasaje");

    const abierto = ventana(r, momento);
    assert.ok(abierto && ahora <= abierto[1], "fuera de horario");
    const listo = Math.max(ahora, abierto[0]);
    const tambien = recorridos.flatMap((otro, n) => {
      const suyo = ventana(otro, momento);
      if (n === v.recorrido || otro.tarifa !== r.tarifa || (modos && !modos.includes(otro.modo))) return [];
      if (!suyo || suyo[0] > listo || suyo[1] < listo) return [];
      for (let i = 0; i < otro.paradas.length; i++) {
        for (let j = i + 1; j < otro.paradas.length && !cortado(otro, j - 1, bloqueos); j++) {
          if (otro.paradas[i] !== r.paradas[v.subeEn] || otro.paradas[j] !== r.paradas[v.bajaEn]) continue;
          if (otro.llegada[j] - otro.llegada[i] > 1.25 * v.segundos) continue;
          if (pasaje(otro, i, j) === pasaje(r, v.subeEn, v.bajaEn)) return [n];
        }
      }
      return [];
    });
    assert.deepEqual(v.tambien, tambien, "otras líneas que sirven");
    const porSegundo = [v.recorrido, ...tambien].reduce((suma, n) => suma + 1 / recorridos[n].cada, 0);
    assert.equal(v.espera, listo - ahora + Math.round(1 / porSegundo / 2), "espera");
  }

  let donde = origen;
  let ahora = 0;
  let centavos = 0;
  let aPie = 0;
  let sube = 0;
  let sistema: string | null = null;
  let ultimaCaminata = 0;
  const enVehiculo = viaje.tramos.filter((t) => t.tipo === "en-vehiculo");
  viaje.tramos.forEach((tramo, i) => {
    if (tramo.tipo === "a-pie") {
      const siguiente = viaje.tramos[i + 1];
      assert.ok(siguiente?.tipo !== "a-pie", "dos caminatas seguidas");
      const a = siguiente ? recorridos[siguiente.recorrido].paradas[siguiente.subeEn] : destino;
      const enPuntas = donde === origen || a === destino;
      revisarAPie(tramo, donde, a, 60 * (enVehiculo.length === 0 ? 45 : enPuntas ? 25 : 8));
      donde = a;
      ahora += tramo.segundos;
      aPie += tramo.segundos;
      sube += tramo.sube;
      ultimaCaminata = tramo.segundos;
      return;
    }
    const { paradas, tarifa } = recorridos[tramo.recorrido];
    // Sin caminata de por medio hay que estar ya en la parada.
    assert.deepEqual(puntoDe(donde), puntoDe(paradas[tramo.subeEn]), "sube donde está parado");
    revisarEnVehiculo(tramo, ahora, sistema, ultimaCaminata);
    donde = paradas[tramo.bajaEn];
    ahora += tramo.espera + tramo.segundos;
    centavos += tramo.centavos;
    sistema = tarifa;
    ultimaCaminata = 0;
  });
  assert.deepEqual(puntoDe(donde), consulta.hasta, "termina en el destino");
  assert.deepEqual(
    [viaje.segundos, viaje.centavos, viaje.aPie, viaje.sube, viaje.vehiculos],
    [ahora, centavos, aPie, sube, enVehiculo.length],
    "los totales son la suma de los tramos",
  );
  assert.ok(viaje.vehiculos <= 4);
  assert.ok(viaje.minimo <= viaje.segundos && viaje.segundos <= viaje.maximo, "el rango contiene al estimado");
}
