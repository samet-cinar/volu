export interface DropHandlers {
  onEnter(): void;
  onLeave(): void;
  onFile(file: File): void;
}

const ACCEPTED = ['.ply', '.splat'];

/** Ob der Dateiname nach einer Szene aussieht. Rein, damit prüfbar. */
export function looksLikeScene(name: string): boolean {
  const lower = name.toLowerCase();
  return ACCEPTED.some((ending) => lower.endsWith(ending));
}

/**
 * Nimmt Dateien entgegen, die jemand auf die Seite zieht.
 *
 * Zähler statt Wahrheitswert: `dragleave` feuert auch beim Wechsel zwischen
 * verschachtelten Elementen. Ohne Zähler flackert die Anzeige.
 */
export function attachDropZone(root: HTMLElement, handlers: DropHandlers): () => void {
  let depth = 0;

  const hasFiles = (e: DragEvent): boolean =>
    Array.from(e.dataTransfer?.types ?? []).includes('Files');

  const enter = (e: DragEvent): void => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    depth++;
    if (depth === 1) handlers.onEnter();
  };

  const over = (e: DragEvent): void => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
  };

  const leave = (e: DragEvent): void => {
    if (!hasFiles(e)) return;
    depth = Math.max(0, depth - 1);
    if (depth === 0) handlers.onLeave();
  };

  const drop = (e: DragEvent): void => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    depth = 0;
    handlers.onLeave();

    // Werden mehrere Dateien abgelegt, wird die genommen, die nach einer Szene
    // aussieht — sonst gewinnt sonst zufällig die erste. Über das Format
    // entscheidet trotzdem der Inhalt, nicht die Endung.
    // `at(0)` statt `[0]`: der Rückgabetyp ist ehrlich `File | undefined`,
    // während die Indexschreibweise ein vorhandenes Element behauptet.
    const files = [...(e.dataTransfer?.files ?? [])];
    const file = files.find((f) => looksLikeScene(f.name)) ?? files.at(0);
    if (file) handlers.onFile(file);
  };

  root.addEventListener('dragenter', enter);
  root.addEventListener('dragover', over);
  root.addEventListener('dragleave', leave);
  root.addEventListener('drop', drop);

  return () => {
    root.removeEventListener('dragenter', enter);
    root.removeEventListener('dragover', over);
    root.removeEventListener('dragleave', leave);
    root.removeEventListener('drop', drop);
  };
}
