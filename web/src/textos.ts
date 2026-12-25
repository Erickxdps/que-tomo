/** Cómo se escriben los números: minutos, plata, distancias y alturas. */

/** "76 min"; desde 100 minutos, "1 h 45 min". Nunca cero: nadie llega en cero minutos. */
export function duracion(segundos: number): string {
  const minutos = Math.max(1, Math.round(segundos / 60));
  if (minutos < 100) return `${minutos} min`;
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  return resto === 0 ? `${horas} h` : `${horas} h ${resto} min`;
}

/** "Bs 3" o "Bs 3,50": con coma, como en Bolivia. */
export function bolivianos(centavos: number): string {
  const resto = centavos % 100;
  const enteros = conPuntos(Math.trunc(centavos / 100));
  return resto === 0 ? `Bs ${enteros}` : `Bs ${enteros},${String(resto).padStart(2, "0")}`;
}

/** "350 m" o "1,2 km". Se redondea porque nadie camina 347 metros exactos. */
export function distancia(metros: number): string {
  if (metros >= 995) return `${(metros / 1000).toFixed(1).replace(".", ",")} km`;
  return `${metros < 100 ? Math.max(10, Math.round(metros / 10) * 10) : Math.round(metros / 50) * 50} m`;
}

/** "4.080 m". De diez en diez: el mapa de alturas no da para más. */
export const altura = (metros: number): string => `${conPuntos(10 * Math.round(metros / 10))} m`;

export const conPuntos = (entero: number): string => String(entero).replace(/\B(?=(\d{3})+$)/g, ".");

/** "8:05". */
export function hora(minutos: number): string {
  const enElDia = ((Math.round(minutos) % 1440) + 1440) % 1440;
  return `${Math.floor(enElDia / 60)}:${String(enElDia % 60).padStart(2, "0")}`;
}

/** "a", "a y b", "a, b y c". */
export function enumerar(cosas: string[]): string {
  if (cosas.length < 2) return cosas.join("");
  const ultima = cosas.at(-1)!;
  // «Plaza e Iglesia»: antes de «i» se dice «e».
  return `${cosas.slice(0, -1).join(", ")} ${/^h?[ií](?![aeo])/i.test(ultima) ? "e" : "y"} ${ultima}`;
}

export const cuantos = (n: number, uno: string, varios: string): string => `${conPuntos(n)} ${n === 1 ? uno : varios}`;
