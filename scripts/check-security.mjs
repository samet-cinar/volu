/**
 * Prüft den Auslieferungsstand gegen das eigene Sicherheitsversprechen.
 *
 * Der Sinn: die Inhaltsrichtlinie in `public/_headers` ist streng — kein
 * `unsafe-inline`, keine Verbindung nach außen. Eine solche Richtlinie geht
 * beim Weiterbauen leicht kaputt (ein eingebettetes `<style>` genügt), und
 * das merkt man erst in der Live-Fassung. Dieses Skript macht daraus einen
 * Fehlschlag im Bau statt einer Überraschung beim Nutzer.
 *
 * Aufruf: node scripts/check-security.mjs   (läuft in `npm run verify`)
 */
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const problems = [];
const checks = [];

const ok = (what) => checks.push(what);
const fail = (what, detail) => problems.push(`${what}\n    ${detail}`);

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

const files = walk(distPath);

// ---- 1. Die Kopfzeilen müssen mit ausgeliefert werden ----------------------
const headers = files.find((f) => f.endsWith('_headers'));
if (!headers) {
  fail(
    'Die Datei _headers fehlt im Auslieferungsstand',
    'Ohne sie greift keine einzige Kopfzeile.',
  );
} else {
  // **Ohne Kommentarzeilen.** Die Datei erklaert ihre eigenen Entscheidungen,
  // und dabei kommen Kopfzeilennamen im Fliesstext vor — eine naive Suche
  // haelt die Erklaerung fuer die Sache selbst. Genau so hat diese Pruefung
  // am 14.08. eine Kopfzeile gemeldet, die gar nicht mehr gesetzt war.
  const text = readFileSync(headers, 'utf8')
    .split(/\r?\n/)
    .filter((z) => !z.trimStart().startsWith('#'))
    .join(' ');
  const required = [
    'Content-Security-Policy',
    'X-Content-Type-Options',
    'Referrer-Policy',
    'Permissions-Policy',
    'Strict-Transport-Security',
    'Cross-Origin-Opener-Policy',
  ];
  const missing = required.filter((h) => !text.includes(h));
  if (missing.length) fail('Kopfzeilen fehlen', missing.join(', '));
  else ok(`alle ${required.length} Sicherheitskopfzeilen vorhanden`);

  for (const verboten of ["'unsafe-inline'", "'unsafe-eval'", "'unsafe-hashes'"]) {
    if (text.includes(verboten)) fail('Die Inhaltsrichtlinie ist aufgeweicht', verboten);
  }
  if (!text.includes("default-src 'none'")) {
    fail('Die Inhaltsrichtlinie erlaubt zu viel', "default-src sollte 'none' sein");
  } else {
    ok("Inhaltsrichtlinie auf default-src 'none', ohne unsafe-*");
  }
  // Framing ist ausdruecklich erlaubt (Begruendung steht in public/_headers),
  // aber X-Frame-Options darf nicht zurueckkommen: die alte Kopfzeile kennt
  // kein "von ueberall" und wuerde die Erlaubnis in CSP still ueberstimmen.
  if (text.includes('X-Frame-Options')) {
    fail(
      'X-Frame-Options ist zurueck',
      'Es ueberstimmt frame-ancestors und verbietet das Einbetten bei Kunden.',
    );
  } else if (!text.includes('frame-ancestors *')) {
    fail('Einbetten ist verboten', 'frame-ancestors muss * sein, sonst ist die Ansicht nutzlos.');
  } else {
    ok('Einbetten in fremde Seiten erlaubt, ohne widersprechende Kopfzeile');
  }

  if (!text.includes("connect-src 'self'")) {
    fail('Verbindungen nach außen sind nicht ausgeschlossen', "connect-src muss 'self' sein");
  } else {
    ok("connect-src 'self' — die Seite kann nichts nach außen senden");
  }
}

// ---- 2. Keine eingebetteten Skripte oder Gestaltungen ----------------------
let inlineSauber = true;
for (const file of files.filter((f) => f.endsWith('.html'))) {
  const html = readFileSync(file, 'utf8');
  const name = basename(file);

  const beanstanden = (grund, hinweis) => {
    inlineSauber = false;
    fail(`${name}: ${grund}`, hinweis);
  };

  if (/<script(?![^>]*\bsrc=)[^>]*>[\s\S]*?\S[\s\S]*?<\/script>/i.test(html)) {
    beanstanden('eingebettetes Skript', "Die Richtlinie erlaubt nur script-src 'self'.");
  }
  if (/<style[^>]*>[\s\S]*?\S[\s\S]*?<\/style>/i.test(html)) {
    beanstanden('eingebettete Gestaltung', "Die Richtlinie erlaubt nur style-src 'self'.");
  }
  if (/\sstyle=/i.test(html)) {
    beanstanden('style-Attribut', 'Auch das bräuchte unsafe-inline.');
  }
  if (/\son[a-z]+\s*=/i.test(html)) {
    beanstanden('Ereignis-Aufruf im Markup', 'onclick und Verwandte sind verboten.');
  }
}
if (inlineSauber) ok('kein eingebettetes Skript, keine eingebettete Gestaltung');

// ---- 3. Keine Adressen nach draußen ---------------------------------------
//
// Reine Namensräume (w3.org bei SVG) sind erlaubt: sie werden nie abgerufen.
// Ebenso steam-studio.jp — das ist die erbetene Namensnennung zur CC0-Aufnahme,
// und ein <a href> ist etwas anderes als eine geladene Ressource: die Seite ruft
// die Adresse nicht ab, ein Mensch klickt sie oder eben nicht. Was die Richtlinie
// verbietet, bleibt verboten; `connect-src 'self'` gilt unverändert.
const ERLAUBT = /^https?:\/\/(www\.)?(w3\.org|localhost|steam-studio\.jp)/;
let keineFremden = true;
for (const file of files.filter((f) => /\.(js|css|html)$/.test(f))) {
  const text = readFileSync(file, 'utf8');
  const urls = [...text.matchAll(/https?:\/\/[^\s"'`)>]+/g)].map((m) => m[0]);
  const fremd = [...new Set(urls.filter((u) => !ERLAUBT.test(u)))];
  if (fremd.length) {
    keineFremden = false;
    fail(`${basename(file)} verweist nach draußen`, fremd.slice(0, 5).join(', '));
  }
}
if (keineFremden) ok('keine Verweise auf fremde Adressen im Auslieferungsstand');

// ---- 4. Größenbudget ------------------------------------------------------
const BUDGET_KB = 120;
const codeKb = Math.round(
  files.filter((f) => /\.(js|css)$/.test(f)).reduce((sum, f) => sum + statSync(f).size, 0) / 1024,
);
if (codeKb > BUDGET_KB) {
  fail('Der Auslieferungsstand ist zu groß', `${codeKb} kB, erlaubt sind ${BUDGET_KB} kB`);
} else {
  ok(`Größenbudget eingehalten: ${codeKb} kB von ${BUDGET_KB} kB`);
}

// ---- Ergebnis -------------------------------------------------------------
for (const check of checks) console.log(`  ok   ${check}`);

if (problems.length) {
  console.error(`\n${problems.length} Beanstandung(en):\n`);
  for (const p of problems) console.error(`  ---  ${p}\n`);
  process.exit(1);
}

console.log('\nSicherheitsprüfung bestanden.');
