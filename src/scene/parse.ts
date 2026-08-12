import type { SplatScene } from './types';
import { parsePly } from './ply';
import { parseSplat, SPLAT_STRIDE } from './splat';

/**
 * Wählt anhand des **Inhalts**, nicht der Dateiendung.
 *
 * Grund: eine umbenannte Datei ist der häufigste Fall beim Ausprobieren, und
 * eine Fehlermeldung über das falsche Format hilft niemandem weiter. Die
 * Endung dient nur noch dazu, eine bessere Meldung zu schreiben.
 */
export function parseScene(buffer: ArrayBuffer, name = ''): SplatScene {
  if (buffer.byteLength === 0) {
    throw new Error(name ? `"${name}" ist leer.` : 'Die Datei ist leer.');
  }

  // `.ply` beginnt immer mit der Kennung "ply".
  const head = new Uint8Array(buffer, 0, Math.min(3, buffer.byteLength));
  if (head[0] === 0x70 && head[1] === 0x6c && head[2] === 0x79) {
    return parsePly(buffer);
  }

  // `.splat` hat keinen Kopf, aber eine feste Blockgröße.
  if (buffer.byteLength % SPLAT_STRIDE === 0) {
    return parseSplat(buffer);
  }

  throw new Error(
    `${name ? `"${name}"` : 'Die Datei'} ist weder eine .ply-Datei (die Kennung am Anfang fehlt) noch eine .splat-Datei (die Größe geht nicht in Blöcke zu ${SPLAT_STRIDE} Byte auf).`,
  );
}
