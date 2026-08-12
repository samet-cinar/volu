/**
 * Grenzwerte gegen bösartige oder kaputte Dateien.
 *
 * Eine `.ply` ist fremde Eingabe. Ohne Grenzen genügt ein Kopf mit
 * `element vertex 4000000000`, um den Tab mit einer Speicheranforderung von
 * mehreren Gigabyte zu beenden — ganz ohne Schadcode. Alle Grenzen sind
 * großzügig gegenüber echten Aufnahmen und eng gegenüber Unsinn.
 */

/** Größte zugelassene Dateigröße. Eine dichte Aufnahme liegt bei 50–400 MB. */
export const MAX_FILE_BYTES = 2 * 1024 * 1024 * 1024;

/**
 * Größte zugelassene Splat-Anzahl.
 *
 * 16 Millionen belegen im internen Format rund 900 MB. Darüber hinaus ist auf
 * keiner heutigen Grafikkarte etwas Sinnvolles darzustellen.
 */
export const MAX_SPLATS = 16_000_000;

/** Der Kopf einer gültigen Datei ist wenige Kilobyte groß. */
export const MAX_HEADER_BYTES = 64 * 1024;

/** Mehr Eigenschaften als das hat keine echte 3DGS-Datei (3 + 3 + 45 + 1 + 3 + 4 = 59). */
export const MAX_PROPERTIES = 256;

/**
 * Grenze für den Rohwert der Skalierung vor dem Exponenten.
 * `Math.exp(710)` ist bereits unendlich; ein einzelner solcher Splat würde
 * die ganze Bildfläche überdecken.
 */
export const MAX_RAW_SCALE = 20;

/** Obergrenze der tatsächlichen Ausdehnung eines Splats, in Welteinheiten. */
export const MAX_SCALE = Math.exp(MAX_RAW_SCALE);

/**
 * Speicherbudget für die Kugelflächenfunktionen.
 *
 * Grad 3 belegt 15 Koeffizienten × 3 Kanäle × 4 Byte = 180 Byte je Splat.
 * Bei zwei Millionen Splats sind das 360 MB — mehr, als viele Grafikkarten
 * in einem einzelnen Block halten. Reicht es nicht, wird der Grad gesenkt
 * statt den Ladevorgang scheitern zu lassen: eine Szene ohne Glanzlichter
 * ist besser als gar keine.
 */
export const MAX_SH_BYTES = 192 * 1024 * 1024;
