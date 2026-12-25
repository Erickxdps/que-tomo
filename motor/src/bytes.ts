/**
 * Números en pocos bytes.
 *
 * Una coordenada como 13.482 gasta cinco letras en JSON. Pero la esquina siguiente está a 80 metros, y ese 80
 * entra en un byte. Se guardan diferencias, con largo variable: siete bits de número por byte, y el octavo dice
 * si sigue otro.
 */

export class Escritor {
  private bytes = new Uint8Array(1024);
  private largo = 0;

  /** Un número de cero para arriba. */
  natural(n: number): void {
    if (this.largo + 5 > this.bytes.length) {
      const mas = new Uint8Array(this.bytes.length * 2);
      mas.set(this.bytes);
      this.bytes = mas;
    }
    while (n >= 128) {
      this.bytes[this.largo++] = (n % 128) + 128;
      n = Math.floor(n / 128);
    }
    this.bytes[this.largo++] = n;
  }

  /** Un número con signo. 0, -1, 1, -2, 2… pasan a 0, 1, 2, 3, 4…: así los chicos siguen siendo chicos. */
  entero(n: number): void {
    this.natural(n < 0 ? -2 * n - 1 : 2 * n);
  }

  terminar(): string {
    let texto = "";
    for (let i = 0; i < this.largo; i += 8192) {
      texto += String.fromCharCode(...this.bytes.subarray(i, Math.min(i + 8192, this.largo)));
    }
    return btoa(texto);
  }
}

export class Lector {
  private readonly bytes: Uint8Array;
  private lugar = 0;

  constructor(base64: string) {
    const texto = atob(base64);
    this.bytes = new Uint8Array(texto.length);
    for (let i = 0; i < texto.length; i++) this.bytes[i] = texto.charCodeAt(i);
  }

  natural(): number {
    let n = 0;
    let peso = 1;
    while (true) {
      if (this.lugar >= this.bytes.length) throw new Error("El archivo de la ciudad está cortado");
      const b = this.bytes[this.lugar++];
      n += (b & 127) * peso;
      if (b < 128) return n;
      peso *= 128;
    }
  }

  entero(): number {
    const n = this.natural();
    return n % 2 === 0 ? n / 2 : -(n + 1) / 2;
  }

  get termino(): boolean {
    return this.lugar === this.bytes.length;
  }
}
