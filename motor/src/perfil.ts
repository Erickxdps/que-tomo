/**
 * El viaje visto de costado: a qué altura se está en cada momento. Es lo que muestra que el
 * teleférico sube 400 metros en diez minutos y cuánto de la subida toca hacer a pie.
 */
import { enganchar } from "./enganchar.ts";
import { preparar } from "./planear.ts";
import type { Ciudad, Perfil, Relieve, TramoAPie, TramoEnVehiculo, Viaje } from "./tipos.ts";

export function perfil(ciudad: Ciudad, viaje: Viaje): Perfil {
  let ahora = 0;
  const tramos = viaje.tramos.map((tramo, i) => {
    const puntos = tramo.tipo === "a-pie" ? caminando(ciudad, tramo, ahora) : enVehiculo(ciudad, tramo, ahora);
    ahora += tramo.segundos + (tramo.tipo === "a-pie" ? 0 : tramo.espera);
    return { tramo: i, puntos: Float32Array.from(puntos) };
  });

  let minimo = Infinity;
  let maximo = -Infinity;
  for (const { puntos } of tramos) {
    for (let i = 1; i < puntos.length; i += 2) {
      minimo = Math.min(minimo, puntos[i]);
      maximo = Math.max(maximo, puntos[i]);
    }
  }
  return { minimo, maximo, tramos };
}

/**
 * Cada punto del dibujo está sobre una cuadra, así que su altura sale de las dos esquinas de ella. Se
 * reparte el tiempo según los metros, como si se fuera siempre al mismo paso.
 */
function caminando(ciudad: Ciudad, { trazo, segundos }: TramoAPie, empieza: number): number[] {
  const { cuadricula } = preparar(ciudad);
  const largos = acumular(trazo, 0, trazo.length / 2 - 1);
  const total = largos.at(-1)!;
  return largos.flatMap((largo, i) => {
    const enLaCalle = enganchar(ciudad.calles, cuadricula, { x: trazo[2 * i], y: trazo[2 * i + 1] })!;
    const parte = total === 0 ? i / (largos.length - 1) : largo / total;
    return [empieza + segundos * parte, enLaCalle.altura];
  });
}

function enVehiculo(ciudad: Ciudad, tramo: TramoEnVehiculo, empieza: number): number[] {
  const { modo, paradas, llegada, trazo, enTrazo } = ciudad.recorridos[tramo.recorrido];
  const { calles, relieve } = ciudad;
  const porCable = modo === "teleferico";
  const alturaEnParada = (j: number) =>
    porCable
      ? calles.altura[paradas[j]]
      : alturaEn(relieve, trazo[2 * enTrazo[j]], trazo[2 * enTrazo[j] + 1]);

  // Mientras se espera no se sube ni se baja.
  const puntos = [empieza, alturaEnParada(tramo.subeEn)];
  const sale = empieza + tramo.espera - llegada[tramo.subeEn];
  for (let j = tramo.subeEn; j <= tramo.bajaEn; j++) {
    puntos.push(sale + llegada[j], alturaEnParada(j));
    if (porCable || j === tramo.bajaEn) continue;

    // Con ruedas se va pegado al suelo: se mira el relieve cada tantos metros como muestras tiene.
    const largos = acumular(trazo, enTrazo[j], enTrazo[j + 1]);
    const total = largos.at(-1)!;
    let k = 1;
    for (let metros = relieve.paso; metros < total; metros += relieve.paso) {
      while (largos[k] < metros) k++;
      const t = (metros - largos[k - 1]) / (largos[k] - largos[k - 1]);
      const p = 2 * (enTrazo[j] + k);
      const x = trazo[p - 2] + t * (trazo[p] - trazo[p - 2]);
      const y = trazo[p - 1] + t * (trazo[p + 1] - trazo[p - 1]);
      const segundo = llegada[j] + (metros / total) * (llegada[j + 1] - llegada[j]);
      puntos.push(sale + segundo, alturaEn(relieve, x, y));
    }
  }
  return puntos;
}

/** Metros desde el punto `desde` del trazo hasta cada uno de los siguientes, `hasta` incluido. */
function acumular(trazo: Int32Array, desde: number, hasta: number): number[] {
  const largos = [0];
  for (let i = desde + 1; i <= hasta; i++) {
    const metros = Math.hypot(trazo[2 * i] - trazo[2 * i - 2], trazo[2 * i + 1] - trazo[2 * i - 1]);
    largos.push(largos.at(-1)! + metros);
  }
  return largos;
}

/** Altura en un punto cualquiera, promediando las cuatro muestras que lo rodean según lo cerca que están. */
export function alturaEn({ paso, columnas, filas, alturas }: Relieve, x: number, y: number): number {
  const c = Math.min(columnas - 1, Math.max(0, x / paso));
  const f = Math.min(filas - 1, Math.max(0, y / paso));
  const c0 = Math.floor(c);
  const f0 = Math.floor(f);
  const c1 = Math.min(columnas - 1, c0 + 1);
  const f1 = Math.min(filas - 1, f0 + 1);
  const alSur = alturas[f0 * columnas + c0] * (1 - c + c0) + alturas[f0 * columnas + c1] * (c - c0);
  const alNorte = alturas[f1 * columnas + c0] * (1 - c + c0) + alturas[f1 * columnas + c1] * (c - c0);
  return alSur * (1 - f + f0) + alNorte * (f - f0);
}
