import { deflateSync, inflateSync } from 'node:zlib';
import type { Bild } from './reference';

/**
 * Ein winziger PNG-Schreiber und -Leser für die Vergleichsbilder.
 *
 * Warum selbst geschrieben: eine Abhängigkeit dafür wäre ein schlechter Tausch
 * — der Umfang ist gering, das Format an dieser Stelle festgelegt (8 Bit, RGB,
 * ohne Filter), und ein Vergleichsbild soll man ansehen können, ohne erst ein
 * Werkzeug zu installieren.
 *
 * Läuft nur in Node (wegen `zlib`) und wird daher ausschließlich von Tests und
 * Hilfsskripten benutzt, nie im Browser.
 */

const SIGNATUR = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function crc32(buf: Buffer): number {
  let c = ~0;
  for (const byte of buf) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(typ: string, daten: Buffer): Buffer {
  const laenge = Buffer.alloc(4);
  laenge.writeUInt32BE(daten.length);
  const koerper = Buffer.concat([Buffer.from(typ, 'ascii'), daten]);
  const pruefsumme = Buffer.alloc(4);
  pruefsumme.writeUInt32BE(crc32(koerper));
  return Buffer.concat([laenge, koerper, pruefsumme]);
}

export function encodePng(bild: Bild): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(bild.width, 0);
  ihdr.writeUInt32BE(bild.height, 4);
  ihdr[8] = 8; // Bittiefe
  ihdr[9] = 2; // Farbtyp 2 = RGB
  // Kompression, Filter, Verschränkung bleiben auf 0.

  // Je Zeile ein führendes Filterbyte, hier immer 0 („kein Filter").
  const roh = Buffer.alloc(bild.height * (1 + bild.width * 3));
  for (let y = 0; y < bild.height; y++) {
    const ziel = y * (1 + bild.width * 3);
    roh[ziel] = 0;
    for (let i = 0; i < bild.width * 3; i++) {
      roh[ziel + 1 + i] = bild.rgb[y * bild.width * 3 + i];
    }
  }

  return Buffer.concat([
    SIGNATUR,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(roh, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

export function decodePng(datei: Buffer): Bild {
  if (!datei.subarray(0, 8).equals(SIGNATUR)) {
    throw new Error('Das ist keine PNG-Datei.');
  }

  let width = 0;
  let height = 0;
  const teile: Buffer[] = [];

  let at = 8;
  while (at < datei.length) {
    const laenge = datei.readUInt32BE(at);
    const typ = datei.subarray(at + 4, at + 8).toString('ascii');
    const daten = datei.subarray(at + 8, at + 8 + laenge);

    if (typ === 'IHDR') {
      width = daten.readUInt32BE(0);
      height = daten.readUInt32BE(4);
      if (daten[8] !== 8 || daten[9] !== 2) {
        throw new Error('Nur 8 Bit RGB ohne Verschränkung wird unterstützt.');
      }
    } else if (typ === 'IDAT') {
      teile.push(daten);
    } else if (typ === 'IEND') {
      break;
    }

    at += 12 + laenge;
  }

  const roh = inflateSync(Buffer.concat(teile));
  const rgb = new Uint8ClampedArray(width * height * 3);

  for (let y = 0; y < height; y++) {
    const quelle = y * (1 + width * 3);
    if (roh[quelle] !== 0) {
      throw new Error(`Zeile ${y} nutzt Filter ${roh[quelle]}; unterstützt wird nur 0.`);
    }
    for (let i = 0; i < width * 3; i++) rgb[y * width * 3 + i] = roh[quelle + 1 + i];
  }

  return { width, height, rgb };
}
