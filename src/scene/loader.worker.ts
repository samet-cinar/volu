import { parseScene } from './parse';
import { createStromleser, type Stromleser } from './strom';
import type { SplatScene } from './types';

/**
 * Der Umweg über eine eigene Beschreibung ist Absicht: die vollständigen
 * Worker-Typen von TypeScript vertragen sich nicht mit der DOM-Bibliothek,
 * und diese Datei braucht ohnehin nur zwei Dinge davon.
 */
interface WorkerScope {
  onmessage: ((event: MessageEvent<Auftrag>) => void) | null;
  postMessage(message: unknown, transfer?: Transferable[]): void;
}

export type Auftrag =
  /** Eine vollständige Datei am Stück — der Weg für „Datei ablegen". */
  | { kind: 'ganz'; buffer: ArrayBuffer; name: string }
  /** Ein Netzstück beim stufenweisen Laden. */
  | { kind: 'stueck'; bytes: ArrayBuffer }
  /** Das Laden ist zu Ende; was noch offen ist, kommt jetzt. */
  | { kind: 'ende' };

const ctx = self as unknown as WorkerScope;

let leser: Stromleser | null = null;
let kopfGemeldet = false;
/**
 * Eine `.splat` hat keinen Kopf und damit keine vorab bekannte Splat-Anzahl —
 * stufenweise geht das nicht. Das ist **kein Fehler**, sondern eine Eigenschaft
 * des Formats. Wird es hier als Fehler gemeldet, scheitert das Laden ganz.
 */
let stromUnmoeglich = false;

/** Die Felder einer Szene wandern ohne Kopie zur Hauptseite. */
function felder(scene: SplatScene): Transferable[] {
  return [
    scene.positions.buffer,
    scene.scales.buffer,
    scene.rotations.buffer,
    scene.opacities.buffer,
    scene.colors.buffer,
    scene.sh.buffer,
  ];
}

function melde(fehler: unknown): void {
  ctx.postMessage({
    ok: false,
    message: fehler instanceof Error ? fehler.message : String(fehler),
  });
}

/** Alles, was seit dem letzten Mal vollständig geworden ist, weitergeben. */
function liefere(): void {
  if (!leser) return;

  if (!kopfGemeldet && leser.bauplan) {
    kopfGemeldet = true;
    ctx.postMessage({
      ok: true,
      kind: 'kopf',
      count: leser.bauplan.count,
      shDegree: leser.bauplan.shDegree,
      shStride: leser.bauplan.shStride,
      // Muss mit: auf diesem Weg entsteht die Szene aus dem Kopf allein, und
      // ohne den Blick stünde die Kamera bei jeder gestreamten Datei wieder
      // außerhalb — also gerade bei der veröffentlichten.
      blick: leser.bauplan.blick,
    });
  }

  for (;;) {
    const stueck = leser.hole();
    if (!stueck) break;
    ctx.postMessage(
      { ok: true, kind: 'teil', von: stueck.von, bis: stueck.bis, teil: stueck.teil },
      felder(stueck.teil),
    );
  }
}

ctx.onmessage = (event: MessageEvent<Auftrag>): void => {
  const auftrag = event.data;
  try {
    if (auftrag.kind === 'ganz') {
      const scene = parseScene(auftrag.buffer, auftrag.name);
      ctx.postMessage({ ok: true, kind: 'ganz', scene }, felder(scene));
      return;
    }

    if (auftrag.kind === 'stueck') {
      if (stromUnmoeglich) return;
      leser ??= createStromleser();
      try {
        leser.nimm(new Uint8Array(auftrag.bytes));
      } catch (err: unknown) {
        // Nur „das ist keine .ply" ist harmlos. Eine kaputte .ply-Datei
        // (Textformat, fehlende Eigenschaft) bleibt ein echter Fehler.
        const keinPly = err instanceof Error && err.message.includes('keine .ply-Datei');
        if (!keinPly) throw err;
        stromUnmoeglich = true;
        leser = null;
        return;
      }
      liefere();
      return;
    }

    // 'ende': die Hauptseite holt bei `keinStrom` die Datei noch einmal am
    // Stück — ohne Zwischenstände, aber sie lädt.
    if (stromUnmoeglich) {
      ctx.postMessage({ ok: true, kind: 'keinStrom' });
      return;
    }
    liefere();
    ctx.postMessage({ ok: true, kind: 'fertig', gelesen: leser?.fertig ?? 0 });
  } catch (err: unknown) {
    melde(err);
  }
};
