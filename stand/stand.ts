import './stand.css';

/**
 * Stand-Bildschirm: zeigt, wie weit VOLU ist — und die laufende Szene daneben.
 *
 * Die Daten kommen aus `stand/stand.json`, erzeugt von `tools/stand.mjs` aus
 * Git, `package.json` und einem echten Testlauf. Die Seite lädt sie alle paar
 * Sekunden neu, damit ein `npm run stand` sofort sichtbar wird.
 *
 * Nur für den Entwicklungsserver. Vite nimmt beim Bauen nur `index.html` im
 * Wurzelverzeichnis als Einstieg — `npm run check:security` bestätigt, dass
 * `dist/` diese Seite nicht enthält.
 */

interface Schritt {
  text: string;
  fertig: boolean;
}

interface Phase {
  name: string;
  zustand: 'fertig' | 'offen';
  beschreibung: string;
  schritte: Schritt[];
}

interface Punkt {
  text: string;
  wer: string;
  gewicht: string;
}

interface Commit {
  kurz: string;
  betreff: string;
  datum: string;
}

interface Stand {
  erzeugt: string;
  version: string;
  marke: string;
  anspruch: string;
  geraet: string;
  messung: {
    splats: number;
    fps: number;
    bildzeitMs: number;
    aufloesung: string;
    shGrad: number;
  };
  zahlen: Record<string, number>;
  fortschritt: { schritteGesamt: number; schritteFertig: number };
  letzteCommits: Commit[];
  phasen: Phase[];
  offenePunkte: Punkt[];
}

const app = document.getElementById('app') as HTMLDivElement;
const de = (n: number): string => n.toLocaleString('de-DE');

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  node.append(...children);
  return node;
}

function zahl(wert: string, beschriftung: string, ton?: string): HTMLElement {
  const box = el('div', ton ? { class: 'zahl', 'data-ton': ton } : { class: 'zahl' });
  box.append(el('b', {}, wert), el('span', {}, beschriftung));
  return box;
}

function balken(anteil: number, fertig = false): HTMLElement {
  const fuellung = el('i');
  fuellung.style.transform = `scaleX(${Math.min(1, Math.max(0, anteil))})`;
  return el('div', { class: fertig ? 'balken fertig' : 'balken' }, fuellung);
}

function seitAnfang(iso: string): string {
  const minuten = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minuten < 1) return 'gerade eben';
  if (minuten < 60) return `vor ${minuten} min`;
  const stunden = Math.round(minuten / 60);
  if (stunden < 24) return `vor ${stunden} h`;
  return `vor ${Math.round(stunden / 24)} d`;
}

function baueKopf(stand: Stand): HTMLElement {
  const kopf = el('header');
  kopf.append(
    el('h1', {}, stand.marke),
    el('span', { class: 'anspruch' }, stand.anspruch),
    el(
      'div',
      { class: 'rechts' },
      el('span', { class: 'mono' }, `v${stand.version}`),
      el('span', { class: 'puls' }, 'live'),
    ),
  );
  return kopf;
}

function baueZahlen(stand: Stand): HTMLElement {
  const karte = el('div', { class: 'karte' }, el('h2', {}, 'Gemessen'));
  const gitter = el('div', { class: 'zahlen' });
  const z = stand.zahlen;

  gitter.append(
    zahl(de(z.tests), 'Tests grün', 'gut'),
    zahl(de(stand.messung.fps), 'Bilder/s auf deiner Karte', 'akzent'),
    zahl(de(stand.messung.splats), 'Splats gleichzeitig'),
    zahl(`${stand.messung.bildzeitMs} ms`, 'Bildzeit'),
    zahl(de(z.commits), 'Commits'),
    zahl(`${de(z.auslieferungKb)} kB`, `von ${z.budgetKb} kB Budget`),
    zahl(de(z.laufzeitAbhaengigkeiten), 'fremde Bibliotheken', 'gut'),
    zahl('0', 'Serverlast', 'gut'),
    zahl(de(z.zeilenQuelle), 'Zeilen Quellcode'),
    zahl(de(z.zeilenTests), 'Zeilen Tests'),
  );

  karte.append(gitter);
  return karte;
}

function bauePhasen(stand: Stand): HTMLElement {
  const karte = el('div', { class: 'karte' });
  const anteil = stand.fortschritt.schritteFertig / stand.fortschritt.schritteGesamt;

  karte.append(
    el(
      'h2',
      {},
      `Fortschritt — ${stand.fortschritt.schritteFertig} von ${stand.fortschritt.schritteGesamt} Schritten`,
    ),
    balken(anteil),
  );

  for (const phase of stand.phasen) {
    const block = el('div', { class: 'phase' });
    const fertig = phase.schritte.filter((s) => s.fertig).length;

    const kopf = el('div', { class: 'kopf' });
    kopf.append(
      el('h3', {}, phase.name),
      el('span', { class: 'marke', 'data-zustand': phase.zustand }, phase.zustand),
      el('span', { class: 'anteil' }, `${fertig}/${phase.schritte.length}`),
    );

    const liste = el('ul', { class: 'schritte' });
    for (const schritt of phase.schritte) {
      liste.append(el('li', { 'data-fertig': String(schritt.fertig) }, schritt.text));
    }

    block.append(
      kopf,
      el('p', {}, phase.beschreibung),
      balken(fertig / phase.schritte.length, fertig === phase.schritte.length),
      liste,
    );
    karte.append(block);
  }

  return karte;
}

function baueBuehne(stand: Stand): HTMLElement {
  const karte = el('figure', { class: 'karte buehne' });
  const rahmen = el('div', { class: 'rahmen' });
  rahmen.append(
    el('iframe', {
      src: '/index.html',
      title: 'VOLU — laufende Szene',
      loading: 'lazy',
    }),
  );

  const unterschrift = el('figcaption');
  unterschrift.append(
    el('b', {}, 'Das läuft gerade wirklich.'),
    ` Ziehen dreht, Rad zoomt, Umschalt + Ziehen verschiebt. ${de(stand.messung.splats)} Splats, ` +
      `${stand.messung.aufloesung}, Kugelflächenfunktionen Grad ${stand.messung.shGrad} — ` +
      `alles auf deiner Grafikkarte, ohne Server.`,
  );

  karte.append(rahmen, unterschrift);
  return karte;
}

function bauePunkte(stand: Stand): HTMLElement {
  const karte = el('div', { class: 'karte' }, el('h2', {}, 'Offen'));
  const liste = el('ul', { class: 'punkte' });
  for (const punkt of stand.offenePunkte) {
    liste.append(
      el(
        'li',
        {},
        el('span', { class: 'wer', 'data-wer': punkt.wer }, punkt.wer),
        el('span', {}, punkt.text),
      ),
    );
  }
  karte.append(liste);
  return karte;
}

function baueCommits(stand: Stand): HTMLElement {
  const karte = el('div', { class: 'karte' }, el('h2', {}, 'Zuletzt gebaut'));
  const liste = el('ol', { class: 'commits' });
  for (const commit of stand.letzteCommits) {
    liste.append(
      el(
        'li',
        {},
        el('span', { class: 'kurz' }, commit.kurz),
        el('span', { class: 'betreff', title: commit.betreff }, commit.betreff),
        el('span', { class: 'wann' }, seitAnfang(commit.datum)),
      ),
    );
  }
  karte.append(liste);
  return karte;
}

function zeichne(stand: Stand): void {
  // Zwei Spalten: links das Lesen, rechts das Schauen.
  const linkeSpalte = el('div', { class: 'spalte' }, bauePhasen(stand));
  const rechteSpalte = el(
    'div',
    { class: 'spalte' },
    baueBuehne(stand),
    bauePunkte(stand),
    baueCommits(stand),
  );

  const spalten = el('div', { class: 'spalten' }, linkeSpalte, rechteSpalte);

  app.replaceChildren(
    baueKopf(stand),
    baueZahlen(stand),
    spalten,
    el(
      'footer',
      {},
      `Stand erzeugt ${seitAnfang(stand.erzeugt)} · ${stand.geraet} · ` +
        `neu erzeugen mit "npm run stand"`,
    ),
  );
}

async function lade(): Promise<void> {
  try {
    const antwort = await fetch(`./stand.json?t=${Date.now()}`);
    if (!antwort.ok) throw new Error(`HTTP ${antwort.status}`);
    zeichne((await antwort.json()) as Stand);
  } catch (err: unknown) {
    app.textContent = `Stand nicht lesbar: ${err instanceof Error ? err.message : String(err)} — "npm run stand" ausführen.`;
  }
}

void lade();
setInterval(() => void lade(), 5000);
