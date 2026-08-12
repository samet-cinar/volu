import type { Vec3 } from './vec3';

/** Quaternion in der Reihenfolge (x, y, z, w). */
export type Quat = readonly [number, number, number, number];

/**
 * Symmetrische 3x3-Kovarianz, gespeichert als sechs Werte:
 * `[c00, c01, c02, c11, c12, c22]`. Der Rest ergibt sich durch Spiegelung.
 */
export type Cov3 = Float32Array;

/** 2D-Kovarianz als `[a, b, c]` fuer die Matrix `[[a, b], [b, c]]`. */
export type Cov2 = [number, number, number];

/**
 * Untergrenze fuer die Ausdehnung eines projizierten Splats, in Bildpunkten
 * zum Quadrat. Ohne sie schrumpfen weit entfernte Splats unter die
 * Bildpunktgroesse und flackern beim Bewegen.
 */
const DILATION = 0.3;

/** 3x3-Matrix in Spaltenreihenfolge: `m[spalte * 3 + zeile]`. */
export function quatToMat3(q: Quat): Float32Array {
  const [x, y, z, w] = q;
  const m = new Float32Array(9);

  m[0] = 1 - 2 * (y * y + z * z);
  m[1] = 2 * (x * y + w * z);
  m[2] = 2 * (x * z - w * y);

  m[3] = 2 * (x * y - w * z);
  m[4] = 1 - 2 * (x * x + z * z);
  m[5] = 2 * (y * z + w * x);

  m[6] = 2 * (x * z + w * y);
  m[7] = 2 * (y * z - w * x);
  m[8] = 1 - 2 * (x * x + y * y);

  return m;
}

/**
 * Sigma = R * S * S^T * R^T.
 *
 * Anschaulich: die Skalierung spannt eine Ellipse entlang der Achsen auf,
 * die Drehung dreht sie in die Lage, die in der Datei steht.
 */
export function covariance3D(scale: Vec3 | readonly number[], rotation: Quat): Cov3 {
  const r = quatToMat3(rotation);

  // M = R * S — die Skalierung wirkt auf die Spalten von R.
  const m = new Float32Array(9);
  for (let col = 0; col < 3; col++) {
    const s = scale[col];
    m[col * 3] = r[col * 3] * s;
    m[col * 3 + 1] = r[col * 3 + 1] * s;
    m[col * 3 + 2] = r[col * 3 + 2] * s;
  }

  // Sigma = M * M^T, davon die sechs Werte des oberen Dreiecks.
  const at = (row: number, k: number): number => m[k * 3 + row];
  const dot = (a: number, b: number): number =>
    at(a, 0) * at(b, 0) + at(a, 1) * at(b, 1) + at(a, 2) * at(b, 2);

  const cov = new Float32Array(6);
  cov[0] = dot(0, 0);
  cov[1] = dot(0, 1);
  cov[2] = dot(0, 2);
  cov[3] = dot(1, 1);
  cov[4] = dot(1, 2);
  cov[5] = dot(2, 2);
  return cov;
}

/**
 * Projiziert die 3D-Kovarianz in die Bildebene.
 *
 * @param cov3    Kovarianz im Weltraum (sechs Werte)
 * @param viewRot Drehanteil der Blickmatrix, 3x3 in Spaltenreihenfolge
 * @param t       Position des Splats im Kameraraum (die Kamera schaut nach -z)
 * @param focal   Brennweite in Bildpunkten, `[fx, fy]`
 * @returns       `[a, b, c]` oder `null`, wenn der Splat hinter der Kamera liegt
 *
 * Verfahren: die perspektivische Abbildung wird am Ort des Splats linear
 * angenaehert (Jacobi-Matrix J). Dann gilt Sigma_2D = (J * W) * Sigma * (J * W)^T.
 */
export function projectCovariance(
  cov3: Cov3,
  viewRot: Float32Array,
  t: Vec3 | readonly number[],
  focal: readonly [number, number],
  nearLimit = 0.2,
): Cov2 | null {
  const depth = -t[2];
  if (!(depth > nearLimit)) return null;

  const [fx, fy] = focal;
  const invZ = 1 / depth;
  const invZ2 = invZ * invZ;

  // J, 2x3, in Spaltenreihenfolge gedacht:
  //   Spalte 0 = d(Bildpunkt)/d(tx), Spalte 1 = .../d(ty), Spalte 2 = .../d(tz)
  const j = [fx * invZ, 0, 0, fy * invZ, fx * t[0] * invZ2, fy * t[1] * invZ2];
  const jAt = (row: number, col: number): number => j[col * 2 + row];

  // T = J * W  (2x3)
  const wAt = (row: number, col: number): number => viewRot[col * 3 + row];
  const tm = new Float32Array(6);
  for (let col = 0; col < 3; col++) {
    for (let row = 0; row < 2; row++) {
      let sum = 0;
      for (let k = 0; k < 3; k++) sum += jAt(row, k) * wAt(k, col);
      tm[col * 2 + row] = sum;
    }
  }
  const tAt = (row: number, col: number): number => tm[col * 2 + row];

  // Sigma als volle 3x3 aus den sechs Werten.
  const s = [
    cov3[0], cov3[1], cov3[2],
    cov3[1], cov3[3], cov3[4],
    cov3[2], cov3[4], cov3[5],
  ];
  const sAt = (row: number, col: number): number => s[row * 3 + col];

  // Sigma_2D = T * Sigma * T^T
  const quad = (rowA: number, rowB: number): number => {
    let sum = 0;
    for (let i = 0; i < 3; i++) {
      for (let k = 0; k < 3; k++) sum += tAt(rowA, i) * sAt(i, k) * tAt(rowB, k);
    }
    return sum;
  };

  return [quad(0, 0) + DILATION, quad(0, 1), quad(1, 1) + DILATION];
}
