import assert from "node:assert/strict";
import { test } from "node:test";
import { elegir, type Propuesta } from "../src/elegir.ts";

/** Una propuesta con los minutos, bolivianos y vehículos que se digan. */
function propuesta(minutos: number, bolivianos: number, minutosAPie: number, vehiculos: number): Propuesta {
  const vehiculo = {
    recorrido: 0, subeEn: 0, bajaEn: 1, espera: 0, segundos: 0, metros: 0, centavos: 0, tambien: [],
  };
  const segundos = minutos * 60;
  return {
    segundos, minimo: segundos, maximo: segundos, centavos: bolivianos * 100, aPie: minutosAPie * 60,
    vehiculos: Array.from({ length: vehiculos }, () => vehiculo), caminatas: [],
  };
}

const resumen = (propuestas: Propuesta[]) =>
  elegir(propuestas).map(({ propuesta: p, razones }) => [p.segundos / 60, ...razones]);

test("cada razón va al viaje que gana en eso", () => {
  const salida = resumen([
    propuesta(40, 2, 10, 2), propuesta(20, 6, 9, 3), propuesta(35, 5, 2, 2), propuesta(45, 4, 12, 1),
  ]);
  assert.deepEqual(salida, [
    [20, "mas-rapido"], [35, "menos-a-pie"], [40, "mas-barato"], [45, "menos-vehiculos"],
  ]);
});

test("lo que no distingue a nadie no es una razón", () => {
  assert.deepEqual(resumen([propuesta(20, 3, 10, 1)]), [[20]]);
  // Los dos cuestan lo mismo y usan los mismos vehículos.
  assert.deepEqual(resumen([propuesta(20, 3, 10, 1), propuesta(26, 3, 4, 1)]), [[20, "mas-rapido"], [26, "menos-a-pie"]]);
});

test("en un empate, la razón es del más rápido", () => {
  assert.deepEqual(resumen([propuesta(20, 6, 5, 2), propuesta(30, 2, 5, 2), propuesta(40, 2, 5, 1)]), [
    [20, "mas-rapido"], [30, "mas-barato"], [40, "menos-vehiculos"],
  ]);
  // También si el más lento de los dos se siente mejor en total, porque se camina menos.
  assert.deepEqual(resumen([propuesta(20, 6, 5, 2), propuesta(30, 2, 14, 2), propuesta(33, 2, 2, 2)]), [
    [20, "mas-rapido"], [30, "mas-barato"], [33, "menos-a-pie"],
  ]);
});

test("un viaje tiene que aportar algo que se note", () => {
  const base = propuesta(30, 3, 10, 2);
  const cuantos = (otra: Propuesta) => elegir([base, otra]).length;
  assert.equal(cuantos(propuesta(35, 2.5, 10, 2)), 2, "50 centavos se notan");
  assert.equal(cuantos(propuesta(35, 2.6, 10, 2)), 1, "40 centavos no");
  assert.equal(cuantos(propuesta(35, 3, 6, 2)), 2, "4 minutos menos a pie se notan");
  assert.equal(cuantos(propuesta(35, 3, 6.1, 2)), 1);
  assert.equal(cuantos(propuesta(35, 3, 10, 1)), 2, "un vehículo menos se nota");
  // Si el más rápido gana por poco, igual es el primero que se elige; el otro es el que sobra.
  assert.deepEqual(resumen([propuesta(30, 3, 10, 2), propuesta(28, 3, 10, 2)]), [[28]]);
});

test("se descarta lo que tarda más del doble que el más rápido y diez minutos", () => {
  assert.deepEqual(resumen([propuesta(20, 6, 0, 1), propuesta(50, 3, 0, 1), propuesta(50.1, 0, 0, 1)]), [
    [20, "mas-rapido"], [50, "mas-barato"],
  ]);
});

test("son cinco como mucho, aunque haya más que aporten", () => {
  const muchas = Array.from({ length: 12 }, (_, i) => propuesta(30 + 4 * i, 14 - i, 10, 3));
  const salida = resumen([...muchas, propuesta(36, 14, 3, 3), propuesta(40, 14, 12, 1)]);
  assert.equal(salida.length, 5);
  assert.deepEqual(salida.flatMap(([, ...razones]) => razones).sort(), [
    "mas-barato", "mas-rapido", "menos-a-pie", "menos-vehiculos",
  ]);
});

test("caminar gratis 45 minutos es razonable frente a 38 minutos y Bs 3,50", () => {
  assert.deepEqual(resumen([propuesta(38, 3.5, 19, 1), propuesta(45, 0, 45, 0)]), [
    [38, "mas-rapido", "menos-a-pie"], [45, "mas-barato", "menos-vehiculos"],
  ]);
});

test("no se ofrece tardar una hora más para ahorrarse muy poco", () => {
  // Los dos casos salieron de la ciudad de verdad.
  const mallasa = propuesta(78, 7, 14, 2);
  assert.deepEqual(resumen([mallasa, propuesta(120, 10.8, 10, 4)]), [[78]]);
  const irpavi = propuesta(113, 7.9, 10, 3);
  assert.deepEqual(resumen([irpavi, propuesta(180, 6, 10, 3)]), [[113]]);
});

test("lo que se gana cuenta cuatro veces: justo en el límite se queda, un poco más allá no", () => {
  // Bs 1 menos son 300 segundos sentidos; por cuatro, 20 minutos.
  const base = propuesta(60, 5, 10, 2);
  assert.equal(elegir([base, propuesta(80, 4, 10, 2)]).length, 2);
  assert.equal(elegir([base, propuesta(80.1, 4, 10, 2)]).length, 1);
  // Lo que se pierde se suma: 15 minutos más de viaje y 5 más a pie.
  assert.equal(elegir([base, propuesta(75, 4, 15, 2)]).length, 2);
  assert.equal(elegir([base, propuesta(75, 4, 15.1, 2)]).length, 1);
  // Un vehículo menos vale lo mismo que ese boliviano.
  assert.equal(elegir([base, propuesta(80, 5, 10, 1)]).length, 2);
  assert.equal(elegir([base, propuesta(80, 5, 10.1, 1)]).length, 1);
});

test("si el más barato es absurdo, se ofrece el siguiente que no lo sea", () => {
  const salida = resumen([propuesta(40, 7, 5, 1), propuesta(55, 5, 5, 1), propuesta(95, 4.5, 5, 1)]);
  assert.deepEqual(salida, [[40, "mas-rapido"], [55, "mas-barato"]]);
  // Y se le guarda el lugar aunque haya otros cuatro que en total se sienten mejor.
  const conMuchos = resumen([
    ...[40, 44, 48, 52, 56].map((minutos, i) => propuesta(minutos, 10 - i, 5, 1)),
    propuesta(75, 5, 5, 1), propuesta(90, 4.5, 5, 1),
  ]);
  assert.deepEqual(conMuchos, [[40, "mas-rapido"], [48], [52], [56], [75, "mas-barato"]]);
});

test("al final se saca al que quedó en ridículo por uno que entró después", () => {
  // El de 88 entra por ser el más barato y razonable frente al de 40; recién después entra el de 55.
  const salida = resumen([propuesta(40, 7, 5, 1), propuesta(55, 5, 5, 1), propuesta(88, 4.5, 5, 1)]);
  assert.deepEqual(salida, [[40, "mas-rapido"], [55, "mas-barato"]], "y la razón pasa al que queda");
});

test("hay que ser razonable frente a todos los elegidos, no solo frente al primero", () => {
  // El tercero ahorra Bs 3 frente al primero, pero frente al segundo tarda 25 minutos más por 50 centavos.
  const salida = resumen([propuesta(30, 5, 5, 1), propuesta(35, 2.5, 5, 1), propuesta(60, 2, 5, 1)]);
  assert.deepEqual(salida, [[30, "mas-rapido"], [35, "mas-barato"]]);
});

/** La misma propuesta, pero empezando por otro recorrido, que tiene otros que dan lo mismo. */
function tomando(p: Propuesta, recorrido: number, tambien: number[] = []): Propuesta {
  return { ...p, vehiculos: p.vehiculos.map((v, i) => (i === 0 ? { ...v, recorrido, tambien } : v)) };
}

test("si queda uno solo, se completa con alternativas que empiezan con otro vehículo", () => {
  // En segundos sentidos: 3.600 el mejor, así que caben hasta 4.680. Los demás son peores en todo.
  const mejor = tomando(propuesta(35, 3, 5, 1), 1, [2]);
  const minutos = (...otras: Propuesta[]) => resumen([mejor, ...otras]);
  const peor = (min: number, recorrido: number, tambien: number[] = []) => tomando(propuesta(min, 3, 5, 1), recorrido, tambien);
  assert.deepEqual(minutos(peor(40, 3), peor(45, 4), peor(46, 5)), [[35], [40], [45]], "tres como mucho y sin razón");
  assert.deepEqual(minutos(peor(40, 1), peor(41, 2), peor(42, 3)), [[35], [42]], "el mismo, o uno que da lo mismo");
  assert.deepEqual(minutos(peor(40, 3, [4]), peor(41, 4), peor(42, 3)), [[35], [40]], "tampoco como otra alternativa");
  assert.deepEqual(minutos(peor(53, 3)), [[35], [53]], "justo 1,3 veces");
  assert.deepEqual(minutos(peor(53.1, 3)), [[35]]);
  assert.deepEqual(minutos(propuesta(38, 0, 38, 0)), [[35, "mas-rapido", "menos-a-pie"], [38, "mas-barato", "menos-vehiculos"]]);
});

test("ir a pie cuenta como empezar distinto, y las razones siguen siendo de los razonables", () => {
  // Gratis pero caro en pasos: 44 minutos a pie frente a 20 y Bs 1 no se justifica; como plan B, sí.
  const enMinibus = tomando(propuesta(20, 1, 0, 1), 1);
  const aPie = propuesta(44, 0, 44, 0);
  assert.equal(elegir([enMinibus, aPie]).length, 1, "se siente 2,9 veces peor");
  const conDos = [tomando(propuesta(40, 6, 5, 1), 1), tomando(propuesta(55, 2, 5, 1), 2), tomando(propuesta(57, 2.4, 6, 1), 3)];
  assert.deepEqual(resumen(conDos), [[40, "mas-rapido"], [55, "mas-barato"], [57]]);
  // 35 minutos a pie en vez de 30 con 20 a pie: apenas no se justifica, pero se siente solo 1,29 veces peor.
  const caminable = [tomando(propuesta(30, 0, 20, 1), 1), propuesta(35.4, 0, 35.4, 0)];
  assert.deepEqual(resumen(caminable), [[30], [35.4]]);
});
