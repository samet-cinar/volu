/**
 * Erzeugt `stand/stand.json` für den Stand-Bildschirm.
 *
 * Alles Messbare kommt aus der Quelle selbst — Git, `package.json`, ein echter
 * Testlauf, die Größe des Auslieferungsstandes. Nur was sich nicht messen lässt
 * (Phasen, offene Punkte), steht von Hand in `stand/fortschritt.json`.
 *
 * Aufruf: `npm run stand`
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const wurzel = fileURLToPath(new URL('..', import.meta.url));
const lies = (p) => readFileSync(join(wurzel, p), 'utf8');

function git(...args) {
  try {
    return execFileSync('git', args, { cwd: wurzel, encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}

// ---- Git ------------------------------------------------------------------
const commits = git('log', '--pretty=format:%h%x1f%s%x1f%aI')
  .split('\n')
  .filter(Boolean)
  .map((zeile) => {
    const [kurz, betreff, datum] = zeile.split('');
    return { kurz, betreff, datum };
  });

// ---- Tests ----------------------------------------------------------------
let tests = { gesamt: 0, bestanden: 0, dateien: 0 };
try {
  const ziel = join(wurzel, 'stand', '.vitest.json');
  // Direkt über Node statt über npx: das spart die Shell und damit die
  // Warnung, dass Argumente in einer Shell nicht escaped werden.
  const vitestCli = join(wurzel, 'node_modules', 'vitest', 'vitest.mjs');
  execFileSync(process.execPath, [vitestCli, 'run', '--reporter=json', `--outputFile=${ziel}`], {
    cwd: wurzel,
    stdio: 'ignore',
  });
  const roh = JSON.parse(readFileSync(ziel, 'utf8'));
  tests = {
    gesamt: roh.numTotalTests ?? 0,
    bestanden: roh.numPassedTests ?? 0,
    dateien: roh.numTotalTestSuites ?? 0,
  };
} catch {
  console.warn('Testlauf nicht auswertbar — Testzahlen bleiben auf 0.');
}

// ---- Umfang ---------------------------------------------------------------
function zeilen(muster) {
  const dateien = git('ls-files', ...muster)
    .split('\n')
    .filter(Boolean);
  return dateien.reduce((summe, datei) => {
    try {
      return summe + lies(datei).split('\n').length;
    } catch {
      return summe;
    }
  }, 0);
}

function ordnerGroesse(pfad, endungen) {
  if (!existsSync(pfad)) return 0;
  let summe = 0;
  for (const eintrag of readdirSync(pfad)) {
    const voll = join(pfad, eintrag);
    if (statSync(voll).isDirectory()) summe += ordnerGroesse(voll, endungen);
    else if (endungen.some((e) => eintrag.endsWith(e))) summe += statSync(voll).size;
  }
  return summe;
}

const paket = JSON.parse(lies('package.json'));
const fortschritt = JSON.parse(lies('stand/fortschritt.json'));

const schritte = fortschritt.phasen.flatMap((p) => p.schritte);

const stand = {
  erzeugt: new Date().toISOString(),
  version: paket.version,
  marke: 'VOLU',
  anspruch: 'Räume, gerechnet auf deinem Gerät',

  zahlen: {
    tests: tests.gesamt,
    testsBestanden: tests.bestanden,
    testdateien: tests.dateien,
    commits: commits.length,
    zeilenQuelle: zeilen(['src/*']),
    zeilenTests: zeilen(['test/*.ts']),
    zeilenDoku: zeilen(['*.md', 'docs/*']),
    laufzeitAbhaengigkeiten: Object.keys(paket.dependencies ?? {}).length,
    auslieferungKb: Math.round(ordnerGroesse(join(wurzel, 'dist'), ['.js', '.css']) / 1024),
    budgetKb: 120,
  },

  fortschritt: {
    schritteGesamt: schritte.length,
    schritteFertig: schritte.filter((s) => s.fertig).length,
  },

  letzteCommits: commits.slice(0, 10),
  ...fortschritt,
};

delete stand.hinweis;

writeFileSync(join(wurzel, 'stand', 'stand.json'), JSON.stringify(stand, null, 2) + '\n');
console.log(
  `stand/stand.json geschrieben — ${stand.zahlen.tests} Tests, ` +
    `${stand.zahlen.commits} Commits, ` +
    `${stand.fortschritt.schritteFertig}/${stand.fortschritt.schritteGesamt} Schritte`,
);
