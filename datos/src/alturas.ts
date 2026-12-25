/**
 * Alturas de la misión SRTM: una cuadrícula de 3601 × 3601 muestras por grado, cada unos 30 m.
 * El archivo es solo eso, una tabla de enteros de 16 bits de norte a sur y de oeste a este.
 */
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";

export class Alturas {
  readonly lado: number;
  readonly sur: number;
  readonly oeste: number;
  readonly metros: Int16Array;

  constructor(lado: number, sur: number, oeste: number, metros: Int16Array) {
    this.lado = lado;
    this.sur = sur;
    this.oeste = oeste;
    this.metros = metros;
  }

  /** `sur` y `oeste`: la esquina de la hoja, que es lo que dice el nombre del archivo (S17W069). */
  static leer(ruta: string, sur: number, oeste: number): Alturas {
    const bytes = gunzipSync(readFileSync(ruta));
    const lado = Math.sqrt(bytes.length / 2);
    const metros = new Int16Array(lado * lado);
    for (let i = 0; i < metros.length; i++) metros[i] = bytes.readInt16BE(i * 2);
    return new Alturas(lado, sur, oeste, metros);
  }

  /** Altura en un punto, mezclando las cuatro muestras que lo rodean. */
  en(lat: number, lon: number): number {
    const fila = (this.sur + 1 - lat) * (this.lado - 1);
    const columna = (lon - this.oeste) * (this.lado - 1);
    const f = Math.min(Math.max(Math.floor(fila), 0), this.lado - 2);
    const c = Math.min(Math.max(Math.floor(columna), 0), this.lado - 2);
    const df = fila - f;
    const dc = columna - c;
    const m = this.metros;
    const i = f * this.lado + c;
    return (
      (1 - df) * ((1 - dc) * m[i] + dc * m[i + 1]) + df * ((1 - dc) * m[i + this.lado] + dc * m[i + this.lado + 1])
    );
  }
}
