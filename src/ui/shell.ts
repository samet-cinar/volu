import './shell.css';
import type { RenderStats } from '../gpu/renderer';

export const BRAND = 'VOLU';
export const CLAIM = 'Räume, gerechnet auf deinem Gerät';

export type ShellState =
  | { kind: 'laden'; anteil: number; quelle: string }
  | { kind: 'bereit'; splats: number; quelle: string }
  | { kind: 'fehler'; titel: string; text: string };

const de = (n: number): string => n.toLocaleString('de-DE');

/** Überschrift und Text eines Zustands. Rein, damit prüfbar. */
export function describeState(state: ShellState): { titel: string; text: string } {
  switch (state.kind) {
    case 'laden':
      return {
        titel: `${Math.round(state.anteil * 100)} % geladen`,
        text: state.quelle,
      };
    case 'bereit':
      return {
        titel: `${de(state.splats)} Splats`,
        text: `${state.quelle} · alles auf diesem Gerät gerechnet`,
      };
    case 'fehler':
      return { titel: state.titel, text: state.text };
  }
}

/** Die Messwerte als lesbare Paare. Rein, damit prüfbar. */
export function formatStats(stats: RenderStats): [string, string][] {
  return [
    ['Bilder/s', stats.fps > 0 ? Math.round(stats.fps).toString() : '—'],
    ['Bildzeit', stats.frameMs > 0 ? `${stats.frameMs.toFixed(1)} ms` : '—'],
    ['Auflösung', `${stats.width}×${stats.height}`],
    ['Güte', `${Math.round(stats.scale * 100)} %`],
    ['Splats', de(stats.splats)],
    ['Glanz', stats.shDegree > 0 ? `SH Grad ${stats.shDegree}` : 'flach'],
    ['Serverlast', '0'],
  ];
}

export interface Shell {
  set(state: ShellState): void;
  /** Auf das Nötigste zusammenstreichen — für die Anzeige in einer fremden Seite. */
  alsFenster(): void;
  /** Vorschaubild statt Anzeige, falls es lädt; sonst `onFehlschlag`. */
  zeigeErsatzbild(adresse: string, onFehlschlag: () => void): void;
  setModus(modus: 'umkreisen' | 'fliegen'): void;
  onModusWechsel(handler: () => void): void;
  setStats(stats: RenderStats): void;
  setDropActive(active: boolean): void;
  onResetView(handler: () => void): void;
  onOpenFile(handler: (file: File) => void): void;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  node.append(...children);
  return node;
}

/** Das Zeichen: drei sich überlagernde weiche Flecken — ein Splat, wie er ist. */
function mark(): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const blobs: [number, number, number, number, string][] = [
    [9, 10, 7, 5, '0.85'],
    [15.5, 12.5, 6, 4.5, '0.55'],
    [12, 15.5, 5.5, 3.5, '0.3'],
  ];
  for (const [cx, cy, rx, ry, opacity] of blobs) {
    const ellipse = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
    ellipse.setAttribute('cx', String(cx));
    ellipse.setAttribute('cy', String(cy));
    ellipse.setAttribute('rx', String(rx));
    ellipse.setAttribute('ry', String(ry));
    ellipse.setAttribute('fill', '#e8a44e');
    ellipse.setAttribute('opacity', opacity);
    svg.append(ellipse);
  }
  return svg;
}

const ABOUT_HTML = `
  <h2>Wie das hier funktioniert</h2>
  <p>
    Diese Seite zeigt eine Aufnahme aus <strong>3D-Gauss-Splats</strong>: statt Dreiecken
    besteht die Szene aus Millionen weicher, gerichteter Farbflecken. Jeder davon hat eine
    Lage, eine Ausdehnung, eine Drehung und eine Deckkraft.
  </p>
  <h3>Was dein Gerät gerade tut</h3>
  <p>
    Für jedes Bild wird jeder Splat in die Bildebene projiziert, seine Ellipse berechnet und
    von hinten nach vorne übereinandergelegt. Das läuft auf <strong>deiner Grafikkarte</strong>,
    über WebGPU. Die Reihenfolge wird nebenher in einem zweiten Rechenweg sortiert, damit die
    Bildrate nie an der Sortierung hängt.
  </p>
  <h3>Warum die Farbe hier nicht mit dem Blickwinkel wandert</h3>
  <p>
    Ein Splat kann neben seiner Grundfarbe <strong>Kugelflächenfunktionen</strong> tragen —
    Koeffizienten, aus denen sich für jede Blickrichtung eine eigene Farbe ergibt. Dann
    wandern Glanzlichter mit, statt aufgemalt zu sein. Der Renderer kann das bis Grad 3;
    was eine Aufnahme mitbringt, steht in den Messwerten unter <em>Glanz</em>.
  </p>
  <p>
    Diese Aufnahme ist bewusst <strong>flach</strong>. Der Platz reichte für beides nicht,
    und gemessen war die Wahl eindeutig: mit doppelt so vielen Splats und ohne Glanz liegt
    das Bild näher an der bestmöglichen Fassung als umgekehrt. Auf mattem Ton und wolligen
    Stacheln trägt der Blickwinkel eben wenig bei.
  </p>
  <h3>Was hier nicht passiert</h3>
  <p>
    Es wird nichts hochgeladen und nichts gemessen. Die Seite darf gar keine Verbindung nach
    außen aufbauen — das verbietet ihre eigene Inhaltsrichtlinie, nachlesbar in den
    Kopfzeilen. Ziehst du eine eigene Datei hierher, bleibt sie in diesem Tab.
  </p>
  <h3>Steuerung</h3>
  <dl class="keys">
    <dt><kbd>Ziehen</kbd></dt><dd>drehen</dd>
    <dt><kbd>Umschalt</kbd> + Ziehen</dt><dd>verschieben</dd>
    <dt><kbd>Rad</kbd> · <kbd>+</kbd> <kbd>−</kbd></dt><dd>näher, weiter</dd>
    <dt><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> · Pfeile</dt><dd>umkreisen</dd>
    <dt><kbd>Datei ablegen</kbd></dt><dd>eigene .ply oder .splat ansehen</dd>
  </dl>
  <h3>Woher diese Aufnahme kommt</h3>
  <p>
    Ein Kaktus, aufgenommen von <strong>steam studio / 3D SCAN STUDIO iris</strong> in Tokio:
    427 Fotos mit einer Nikon Z7II, gerechnet mit Postshot. Veröffentlicht unter
    <strong>CC0</strong> — die Namensnennung ist nicht verlangt, sondern erbeten:
    <a href="https://www.steam-studio.jp" rel="noreferrer external">steam-studio.jp</a>.
    Wir haben sie nur verkleinert: von 102 auf 24 MiB, indem die Kugelflächenfunktionen
    entfielen. <strong>449.377 der 452.451 Splats</strong> sind noch da; weggefallen sind
    die 3.074 mit der geringsten sichtbaren Wirkung.
  </p>
`;

export function createShell(root: HTMLElement): Shell {
  const brandLine = el('div', { class: 'wordmark panel' });
  brandLine.append(mark(), el('b', {}, BRAND), el('span', {}, CLAIM));

  const fileInput = el('input', {
    type: 'file',
    accept: '.ply,.splat',
    hidden: '',
    id: 'datei',
  });

  const openButton = el('button', { type: 'button' }, 'Datei öffnen');
  const resetButton = el('button', { type: 'button' }, 'Ansicht zurück');
  const statsButton = el('button', { type: 'button', 'aria-pressed': 'true' }, 'Messwerte');
  const modusButton = el('button', { type: 'button' }, 'Fliegen');
  const aboutButton = el('button', { type: 'button', 'aria-pressed': 'false' }, 'Wie das geht');

  const modusHinweis = el('p', { class: 'modus panel' });
  const tools = el('div', { class: 'hud', id: 'tools' });
  tools.append(openButton, resetButton, modusButton, statsButton, aboutButton, fileInput);

  const title = el('h2');
  const text = el('p');
  const fill = el('i');
  const bar = el('div', { class: 'bar' }, fill);
  const card = el('div', { class: 'card panel', 'data-kind': 'laden' }, title, text, bar);
  const status = el('div', {
    class: 'hud',
    id: 'status',
    role: 'status',
    'aria-live': 'polite',
  });
  status.append(card);

  const readout = el('dl', { class: 'readout panel' });
  const stats = el('div', { class: 'hud', id: 'stats' });
  stats.append(readout, modusHinweis);

  const about = el('aside', { class: 'panel', id: 'about', hidden: '' });
  about.innerHTML = ABOUT_HTML;

  const drop = el(
    'div',
    { id: 'drop', hidden: '' },
    el(
      'div',
      {},
      'Datei hier ablegen',
      el('small', {}, '.ply oder .splat · verlässt dieses Gerät nicht'),
    ),
  );

  /**
   * Tritt an die Stelle der Anzeige, wenn die Grafikkarte nicht mitspielt.
   * Steht vor allem anderen im Baum, damit die Karte darüber liegt.
   */
  const ersatz = el('img', { id: 'ersatz', alt: '', hidden: '' });

  const brand = el('div', { class: 'hud', id: 'brand' });
  brand.append(brandLine);
  root.append(ersatz, brand, tools, status, stats, about, drop);

  /**
   * Im Einbett-Modus bleibt nur, was zur **Szene** gehört. Werkzeugleiste,
   * Erklärtafel, Messwerte und Ablagefläche gehören zu unserer Seite und haben
   * auf der Seite eines Kunden nichts verloren.
   *
   * Die Marke bleibt, klein: sie ist der einzige Hinweis darauf, womit der
   * Raum gebaut wurde — und damit die einzige Werbung, die mitreist.
   */
  let alsFensterAn = false;
  function alsFenster(): void {
    alsFensterAn = true;
    root.dataset.einbetten = 'ja';
    tools.hidden = true;
    stats.hidden = true;
    about.hidden = true;
    drop.hidden = true;
  }

  statsButton.addEventListener('click', () => {
    const shown = statsButton.getAttribute('aria-pressed') === 'true';
    statsButton.setAttribute('aria-pressed', String(!shown));
    stats.hidden = shown;
  });

  aboutButton.addEventListener('click', () => {
    const shown = aboutButton.getAttribute('aria-pressed') === 'true';
    aboutButton.setAttribute('aria-pressed', String(!shown));
    about.hidden = shown;
  });

  openButton.addEventListener('click', () => {
    fileInput.click();
  });

  return {
    alsFenster,

    /**
     * Zeigt das Vorschaubild — aber nur, wenn es wirklich lädt. Ein kaputter
     * Bildverweis wäre schlimmer als die Meldung, die er ersetzen soll.
     */
    zeigeErsatzbild(adresse: string, onFehlschlag: () => void): void {
      ersatz.addEventListener('load', () => {
        ersatz.hidden = false;
        card.dataset.ersatz = 'ja';
      });
      ersatz.addEventListener('error', onFehlschlag);
      ersatz.src = adresse;
    },

    set(state: ShellState): void {
      const { titel, text: body } = describeState(state);
      card.dataset.kind = state.kind;
      title.textContent = titel;
      text.textContent = body;
      bar.hidden = state.kind !== 'laden';
      // Eingebettet verschwindet die Karte, sobald die Szene steht: beim Laden
      // und bei einem Fehler will der Besucher wissen, was los ist — danach
      // ist der Dateipfad auf einer Kundenseite nur Rauschen.
      status.hidden = alsFensterAn && state.kind === 'bereit';
      if (state.kind === 'laden') {
        // Über die Skalierung, nicht die Breite — siehe Begründung in shell.css.
        fill.style.transform = `scaleX(${Math.min(1, Math.max(0, state.anteil))})`;
      }
    },

    setStats(next: RenderStats): void {
      if (stats.hidden) return;
      const rows = formatStats(next);
      if (readout.children.length !== rows.length * 2) {
        readout.replaceChildren(...rows.flatMap(([k]) => [el('dt', {}, k), el('dd', {}, '')]));
      }
      rows.forEach(([, value], i) => {
        const dd = readout.children[i * 2 + 1];
        if (dd.textContent !== value) dd.textContent = value;
      });
    },

    setDropActive(active: boolean): void {
      drop.hidden = !active;
    },

    /**
     * Zeigt an, wie man sich gerade bewegt — und wie es anders ginge.
     *
     * Ohne diese Zeile probiert niemand die Tasten aus. Der Hinweis steht bei
     * den Messwerten und nicht als Überblendung im Bild: er soll erreichbar
     * sein, nicht im Weg stehen.
     */
    setModus(modus: 'umkreisen' | 'fliegen'): void {
      const fliegt = modus === 'fliegen';
      modusButton.textContent = fliegt ? 'Umkreisen' : 'Fliegen';
      modusButton.title = fliegt
        ? 'Zurück zum Umkreisen eines Punktes (Taste F)'
        : 'Frei durch die Szene fliegen (Taste F)';
      modusHinweis.textContent = fliegt
        ? 'Fliegen · W A S D bewegen · Leertaste hoch, Q runter · Umschalt schneller · ziehen zum Umsehen · F wechselt'
        : 'Umkreisen · ziehen zum Drehen · Rad zoomt · rechte Taste schiebt · F wechselt zum Fliegen';
    },

    onModusWechsel(handler: () => void): void {
      modusButton.addEventListener('click', handler);
    },

    onResetView(handler: () => void): void {
      resetButton.addEventListener('click', handler);
    },

    onOpenFile(handler: (file: File) => void): void {
      fileInput.addEventListener('change', () => {
        const file = fileInput.files?.[0];
        if (file) handler(file);
        fileInput.value = '';
      });
    },
  };
}
