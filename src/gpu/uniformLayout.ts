/**
 * Belegung des Uniform-Blocks, den `splats.wgsl` erwartet.
 *
 * | Index | Inhalt                        |
 * |-------|-------------------------------|
 * |  0…15 | `view`                        |
 * | 16…31 | `viewProj`                    |
 * | 32…33 | `focal`                       |
 * | 34…35 | `viewport`                    |
 * | 36…38 | `camPos`                      |
 * |    39 | `splatScale`                  |
 * |    40 | `shDegree` (als Ganzzahl)     |
 * | 41…43 | Füllwerte                     |
 *
 * **Warum das eine eigene Datei ist:** die Größe muss auf das Byte genau zur
 * Struktur im Shader passen. Stimmt sie nicht, lehnt WebGPU die Bindung ab —
 * und zwar **stumm**, ohne Ausnahme und ohne Eintrag in der Konsole. Das
 * Ergebnis ist ein schwarzes Bild ohne jeden Hinweis. Genau das ist am
 * 13.08.2026 passiert, weil ein abschließendes `vec3u` die Struktur auf
 * 192 Byte aufgebläht hat.
 *
 * `test/shader.test.ts` liest die Struktur aus dem Shader und vergleicht sie
 * mit diesem Wert. Der Fehler kann deshalb nicht zurückkommen.
 */
export const UNIFORM_FLOATS = 44;

/** Größe des Blocks in Byte — der Wert, den die Struktur im Shader haben muss. */
export const UNIFORM_BYTES = UNIFORM_FLOATS * 4;
