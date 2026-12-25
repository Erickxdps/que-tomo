/** Precios, frecuencias y horarios. */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Horario } from "../../motor/src/tipos.ts";
import { armarTarifas, cadaCuanto, horarioDe, leerHorario, leerServicio, lineaOficial, nombreOficial } from "../src/servicio.ts";

/** Los datos de verdad, con precios inventados y todos distintos para ver a dónde va a parar cada uno. */
function inventado() {
  const s = leerServicio(new URL("../servicio.json", import.meta.url).pathname);
  s.teleferico.tarifa.primeraLinea.valor = 31;
  s.teleferico.tarifa.cadaLineaMas.valor = 21;
  s.pumakatari.tarifa.efectivo.valor = 32;
  s.pumakatari.tarifa.transbordo.valor = 12;
  s.elAlto = { minibusCorto: { valor: 100 }, micro: { valor: 110 }, trufi: { valor: 120 } };
  s.laPaz.minibus = { corto: { valor: 200 }, largo: { valor: 300 } };
  s.laPaz.micro = { dia: { valor: 150 } };
  s.laPaz.trufi = { zonal: { valor: 220 }, largo: { valor: 500 } };
  s.entreCiudades.paraElMotor.valor = 400;
  return s;
}

const HORAS = (abre: number, cierra: number): [number, number] => [60 * abre, 60 * cierra];

test("un horario de OpenStreetMap da una franja para cada tipo de día", () => {
  assert.deepEqual(leerHorario("Mo-Fr 06:50-23:12; Sa 08:20-22:30; PH,Su 09:22-21:30"), [[410, 1392], [500, 1350], [562, 1290], [562, 1290]]);
  const casos: Record<string, Horario> = {
    "Mo-Su 05:00-23:00": [HORAS(5, 23), HORAS(5, 23), HORAS(5, 23), HORAS(5, 23)],
    // Del feriado no dice nada: es como un domingo.
    "Mo-Sa 06:00-23:00; Su 07:00-21:00": [HORAS(6, 23), HORAS(6, 23), HORAS(7, 21), HORAS(7, 21)],
    "Mo-Su 06:00-23:00; PH 07:00-21:00": [HORAS(6, 23), HORAS(6, 23), HORAS(6, 23), HORAS(7, 21)],
    // El día que no se nombra no hay servicio.
    "Mo-Fr 06:00-20:00": [HORAS(6, 20), null, null, null],
    "Sa,Su 08:00-20:00": [null, HORAS(8, 20), HORAS(8, 20), HORAS(8, 20)],
    // Lo que se dice después corrige a lo de antes.
    "Mo-Su 06:00-22:00; Su 08:00-20:00": [HORAS(6, 22), HORAS(6, 22), HORAS(8, 20), HORAS(8, 20)],
    "  Mo-Su   06:00-22:00 ; ": [HORAS(6, 22), HORAS(6, 22), HORAS(6, 22), HORAS(6, 22)],
  };
  for (const [texto, esperado] of Object.entries(casos)) assert.deepEqual(leerHorario(texto), esperado, texto);
});

test("un servicio de noche cierra al día siguiente", () => {
  assert.deepEqual(leerHorario("Fr-Sa 18:00-02:00"), [null, HORAS(18, 26), null, null]);
  assert.deepEqual(leerHorario("Mo-Su 05:00-00:00")?.[0], HORAS(5, 24));
  assert.deepEqual(leerHorario("Mo-Su 05:00-24:00")?.[0], HORAS(5, 24));
});

test("ante un horario que no se entiende no se adivina", () => {
  const raros = [
    undefined, "", "24/7", "06:00-22:00", "Mo-Fr 6:00-22:00", "Mo-Sa 06:30-23:30, Su 07:00-21:00", "Lu-Vi 06:00-22:00",
    "Su-Mo 06:00-22:00", "Mo-Fr 06:00-10:00,16:00-20:00", "Mo-Su 06:00-22:00; PH off",
  ];
  for (const texto of raros) assert.equal(leerHorario(texto), null, texto);
});

test("el horario sale de la etiqueta y, si no sirve, del general", () => {
  const s = inventado();
  s.minibusServicio.horarioPorNorma.valor = { lunesAViernes: ["06:00", "22:00"], sabadoDomingoFeriado: ["07:00", "21:00"] };
  s.teleferico.horario = {
    lunesASabado: { valor: ["05:00", "23:00"] }, domingo: { valor: ["08:00", "20:00"] }, feriado: { valor: ["09:00", "19:00"] },
  };
  const general = [HORAS(6, 22), HORAS(7, 21), HORAS(7, 21), HORAS(7, 21)];
  assert.deepEqual(horarioDe(s, "minibus", {}), general);
  assert.deepEqual(horarioDe(s, "minibus", { opening_hours: "24/7" }), general);
  assert.deepEqual(horarioDe(s, "pumakatari", { opening_hours: "Mo-Su 09:00-10:00" })[2], HORAS(9, 10));
  // El del teleférico es el oficial, diga lo que diga el mapa.
  const deCable = horarioDe(s, "teleferico", { opening_hours: "Mo-Su 09:00-10:00" });
  assert.deepEqual(deCable, [HORAS(5, 23), HORAS(5, 23), HORAS(8, 20), HORAS(9, 19)]);
});

test("el pasaje depende de dónde se sube y dónde se baja, y ninguna casilla queda vacía", () => {
  const tarifas = new Map(armarTarifas(inventado()).map((t) => [t.id, t]));
  // Filas y columnas: El Alto, centro, sur.
  assert.deepEqual(tarifas.get("minibus")!.zonas, [[100, 400, 400], [400, 200, 300], [400, 300, 200]]);
  assert.deepEqual(tarifas.get("micro")!.zonas, [[110, 400, 400], [400, 150, 150], [400, 150, 150]]);
  // De El Alto al sur no hay precio publicado: por lo menos lo que cuesta cruzar y por lo menos el tramo largo.
  assert.deepEqual(tarifas.get("trufi")!.zonas, [[120, 400, 500], [400, 220, 500], [500, 500, 220]]);
  assert.deepEqual(["minibus", "micro", "trufi"].map((id) => tarifas.get(id)!.centavos), [100, 110, 120]);
});

test("el teleférico y el PumaKatari cobran igual en todas partes, y menos al pasar de una línea a otra", () => {
  const [teleferico, pumakatari] = armarTarifas(inventado());
  assert.deepEqual(teleferico, { id: "teleferico", nombre: "Teleférico", centavos: 31, transbordo: 21 });
  assert.deepEqual(pumakatari, { id: "pumakatari", nombre: "PumaKatari", centavos: 32, transbordo: 12 });
});

test("cada cuánto pasa es el doble de lo que se espera en promedio", () => {
  const s = inventado();
  s.minibusServicio.esperaMedia.valor = 615;
  s.teleferico.fila["09:00-12:00"].valor = [60, 180];
  assert.deepEqual([cadaCuanto(s, "minibus"), cadaCuanto(s, "trufi"), cadaCuanto(s, "teleferico")], [21 * 60, 21 * 60, 240]);
});

test("los tiempos oficiales de una línea de cable se acomodan al orden en que el mapa trae las estaciones", () => {
  const s = inventado();
  s.teleferico.lineas.cafe = {
    color: { valor: "#4E3629" }, estaciones: ["Busch", "Villarroel", "Las Villas"], segundosEntreEstaciones: { valor: [100, 200] },
  };
  const deIda = ["Busch", "Villarroel", "Las Villas"];
  assert.deepEqual(lineaOficial(s, "Café", deIda), { color: "#4E3629", segundos: [100, 200] });
  assert.deepEqual(lineaOficial(s, "Café", deIda.toReversed()).segundos, [200, 100]);
  assert.equal(nombreOficial("Busch"), "Monumento Busch");
  // Si el mapa y los datos oficiales no hablan de lo mismo, mejor no armar nada.
  assert.throws(() => lineaOficial(s, "Dorada", deIda), /Sin datos oficiales de la línea Dorada/);
  assert.throws(() => lineaOficial(s, "Café", ["Busch", "Las Villas"]), /tiene 3 estaciones y el mapa trae 2/);
  assert.throws(() => lineaOficial(s, "Café", ["Busch", "Irpavi", "Las Villas"]), /no coinciden/);
});
