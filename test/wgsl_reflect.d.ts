/**
 * Nur die Ausschnitte, die der Shader-Test braucht.
 *
 * Das Paket bringt zwar Typen mit, verweist aber im `main`-Eintrag auf eine
 * CommonJS-Datei, obwohl es als ES-Modul deklariert ist. Deshalb wird der
 * ES-Aufbau direkt eingebunden — und für diesen Pfad gibt es keine Typen.
 */
declare module 'wgsl_reflect/wgsl_reflect.module.js' {
  export interface TypeInfo {
    name: string;
    /** Größe der Struktur in Byte, wie WGSL sie berechnet. */
    size: number;
  }

  export interface ResourceInfo {
    name: string;
    group: number;
    binding: number;
    type: TypeInfo;
  }

  export interface EntryInfo {
    name: string;
  }

  export class WgslReflect {
    constructor(code: string);
    entry: { vertex: EntryInfo[]; fragment: EntryInfo[]; compute: EntryInfo[] };
    uniforms: ResourceInfo[];
    storage: ResourceInfo[];
  }
}
