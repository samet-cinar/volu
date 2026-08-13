/**
 * Prüft den Auslieferungsstand gegen die Grenzen der Veröffentlichung.
 *
 * Der Sinn: `public/` wird beim Bau **unverändert** nach `dist/` kopiert. Wer dort
 * eine Prüfszene ablegt, merkt das erst, wenn die Veröffentlichung abbricht — und
 * zwar nach mehreren Minuten Hochladen. Cloudflare Pages nimmt keine Datei über
 * 25 MiB an (Stand 13.08.2026, geprüft in der Anbieter-Dokumentation) und im
 * kostenlosen Tarif höchstens 20.000 Dateien je Seite.
 *
 * Zusätzlich eine Warnschwelle: die Demo-Szene liegt heute bei rund 22 MiB. Eine
 * weitere Ordnung Kugelflächenfunktionen würde sie über die harte Grenze heben.
 * Lieber vorher Bescheid wissen als beim Hochladen.
 *
 * Aufruf: node scripts/check-grenzen.mjs   (läuft in `npm run verify`)
 */
import { readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Harte Grenze des Anbieters je Datei. */
const MAX_DATEI = 25 * 1024 * 1024;
/** Ab hier wird gewarnt, ohne den Bau scheitern zu lassen. */
const WARNUNG_DATEI = 20 * 1024 * 1024;
/** Harte Grenze des kostenlosen Tarifs für die Anzahl Dateien. */
const MAX_ANZAHL = 20000;

const problems = [];
const warnungen = [];
const checks = [];

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

const distPath = fileURLToPath(new URL('../dist', import.meta.url));
if (!existsSync(distPath)) {
  console.error('dist/ fehlt — bitte zuerst `npm run build` ausführen.');
  process.exit(1);
}

const mib = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MiB`;
const files = walk(distPath).map((f) => ({
  pfad: relative(distPath, f),
  groesse: statSync(f).size,
}));

// ---- 1. Keine Datei über der harten Grenze --------------------------------
const zuGross = files.filter((f) => f.groesse > MAX_DATEI);
if (zuGross.length) {
  for (const f of zuGross) {
    problems.push(
      `${f.pfad} ist ${mib(f.groesse)} groß\n    Erlaubt sind ${mib(MAX_DATEI)} je Datei. ` +
        `Prüfszenen gehören nach pruefung/szenen/, nicht nach public/.`,
    );
  }
} else {
  const groesste = files.reduce((a, b) => (a.groesse > b.groesse ? a : b), {
    groesse: 0,
    pfad: '—',
  });
  checks.push(
    `keine Datei über ${mib(MAX_DATEI)} — größte: ${groesste.pfad} (${mib(groesste.groesse)})`,
  );
}

// ---- 2. Warnschwelle ------------------------------------------------------
for (const f of files.filter((f) => f.groesse > WARNUNG_DATEI && f.groesse <= MAX_DATEI)) {
  warnungen.push(
    `${f.pfad} ist ${mib(f.groesse)} — die Grenze liegt bei ${mib(MAX_DATEI)}. Wenig Luft.`,
  );
}

// ---- 3. Anzahl Dateien ----------------------------------------------------
if (files.length > MAX_ANZAHL) {
  problems.push(
    `${files.length} Dateien im Auslieferungsstand\n    Erlaubt sind ${MAX_ANZAHL} im kostenlosen Tarif.`,
  );
} else {
  checks.push(`${files.length} Dateien von ${MAX_ANZAHL.toLocaleString('de-DE')} erlaubten`);
}

// ---- Ergebnis -------------------------------------------------------------
for (const check of checks) console.log(`  ok   ${check}`);
for (const w of warnungen) console.warn(`  !    ${w}`);

if (problems.length) {
  console.error(`\n${problems.length} Beanstandung(en):\n`);
  for (const p of problems) console.error(`  ---  ${p}\n`);
  process.exit(1);
}

console.log('\nGrenzen der Veröffentlichung eingehalten.');
