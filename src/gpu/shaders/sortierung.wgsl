// Zählsortierung der Splats nach Tiefe, auf der Grafikkarte.
//
// Derselbe Rechenweg wie `src/scene/depthSort.ts`, nur parallel: Tiefe auf
// 65.536 Fächer rastern, zählen, Präfixsumme, einsortieren. Drei Durchgänge:
//
//   zaehlen   — je Splat ein atomares Hochzählen seines Fachs
//   praefix   — aus den Zählern werden Anfangsadressen (aufsteigend, damit
//               die fernsten Splats zuerst gezeichnet werden)
//   streuen   — je Splat ein atomares Weiterrücken seiner Adresse
//
// **Was hier bewusst anders ist als auf dem Hauptprozessor:** innerhalb eines
// Fachs ist die Reihenfolge nicht mehr die aus der Datei, sondern die, in der
// die Recheneinheiten zufällig fertig werden. Für das Bild ist das ohne
// Bedeutung — ein Fach ist ein Tiefenintervall weit unter der Ausdehnung eines
// Splats. Für einen Vergleichstest ist es sehr wohl von Bedeutung: geprüft wird
// deshalb, dass das Ergebnis eine Permutation und nach Tiefe geordnet ist, nicht
// dass es Zahl für Zahl mit dem Hauptprozessor übereinstimmt.

const FAECHER : u32 = 65536u;
const GRUPPE : u32 = 256u;

struct Par {
  // Dritte Zeile der Blickmatrix. Damit ist die Tiefe ein Skalarprodukt —
  // und die Verwechslung von Zeile und Spalte kann gar nicht erst passieren.
  tiefenZeile : vec4f,
  tiefeMin : f32,
  faktor : f32,
  anzahl : u32,
  _fuell : u32,
};

@group(0) @binding(0) var<uniform> par : Par;
@group(0) @binding(1) var<storage, read> positionen : array<f32>;
@group(0) @binding(2) var<storage, read_write> faecher : array<atomic<u32>>;
@group(0) @binding(3) var<storage, read_write> reihenfolge : array<u32>;

fn fachVon(i : u32) -> u32 {
  let b = i * 3u;
  let tiefe = par.tiefenZeile.x * positionen[b]
            + par.tiefenZeile.y * positionen[b + 1u]
            + par.tiefenZeile.z * positionen[b + 2u]
            + par.tiefenZeile.w;
  let f = (tiefe - par.tiefeMin) * par.faktor;
  // Nicht endliche Werte fallen durch jeden Vergleich und landen bei clamp
  // auf der Untergrenze — genau richtig, ein kaputter Splat gehört nach hinten.
  return u32(clamp(f, 0.0, f32(FAECHER - 1u)));
}

@compute @workgroup_size(256)
fn zaehlen(@builtin(global_invocation_id) gid : vec3u) {
  let i = gid.x;
  if (i >= par.anzahl) { return; }
  atomicAdd(&faecher[fachVon(i)], 1u);
}

// Teilsummen der 256 Blöcke à 256 Fächer.
var<workgroup> teilsummen : array<u32, 256>;

/// Präfixsumme über alle 65.536 Fächer — in **einer** Arbeitsgruppe.
///
/// Bei nur 65.536 Werten lohnt kein mehrstufiger Scan über mehrere Aufrufe:
/// 256 Fäden nehmen sich je 256 aufeinanderfolgende Fächer vor. Erst summiert
/// jeder seinen Block, dann werden die 256 Blocksummen aufsummiert, dann
/// schreibt jeder Faden die laufenden Adressen in seinen Block zurück.
/// Insgesamt zweimal 65.536 Speicherzugriffe, im Mikrosekundenbereich.
@compute @workgroup_size(256)
fn praefix(@builtin(local_invocation_id) lid : vec3u) {
  let t = lid.x;
  let von = t * 256u;

  var summe = 0u;
  for (var k = 0u; k < 256u; k = k + 1u) {
    summe = summe + atomicLoad(&faecher[von + k]);
  }
  teilsummen[t] = summe;
  workgroupBarrier();

  // Ein einzelner Faden addiert die 256 Blocksummen auf. Ein Baumverfahren
  // wäre schneller und schwerer zu lesen; bei 256 Werten ist der Unterschied
  // nicht messbar.
  if (t == 0u) {
    var laufend = 0u;
    for (var k = 0u; k < 256u; k = k + 1u) {
      let c = teilsummen[k];
      teilsummen[k] = laufend;
      laufend = laufend + c;
    }
  }
  workgroupBarrier();

  var adresse = teilsummen[t];
  for (var k = 0u; k < 256u; k = k + 1u) {
    let c = atomicLoad(&faecher[von + k]);
    atomicStore(&faecher[von + k], adresse);
    adresse = adresse + c;
  }
}

@compute @workgroup_size(256)
fn streuen(@builtin(global_invocation_id) gid : vec3u) {
  let i = gid.x;
  if (i >= par.anzahl) { return; }
  let platz = atomicAdd(&faecher[fachVon(i)], 1u);
  reihenfolge[platz] = i;
}
