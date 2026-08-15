import { describe, it, expect } from 'vitest';
import { vorschauAdresse } from '../src/ui/ersatzbild';

describe('vorschauAdresse', () => {
  it('setzt .png an die Stelle der Szene', () => {
    // Genau so legt die Rekonstruktion die beiden Dateien nebeneinander.
    expect(vorschauAdresse('/szenen/leuchtturm.ply')).toBe('/szenen/leuchtturm.png');
    expect(vorschauAdresse('/szenen/werkstatt.splat')).toBe('/szenen/werkstatt.png');
  });

  it('wirft Fragezeichen und Anker weg', () => {
    // Sonst zeigt der Bildverweis ins Leere, und der Ersatz braucht selbst
    // einen Ersatz.
    expect(vorschauAdresse('/a/b.ply?v=3')).toBe('/a/b.png');
    expect(vorschauAdresse('/a/b.ply#oben')).toBe('/a/b.png');
    expect(vorschauAdresse('/a/b.ply?v=3#oben')).toBe('/a/b.png');
  });

  it('achtet nicht auf Gross- und Kleinschreibung', () => {
    expect(vorschauAdresse('/a/B.PLY')).toBe('/a/B.png');
  });

  it('gibt nichts zurück, wo nichts abzuleiten ist', () => {
    expect(vorschauAdresse(null)).toBeNull();
    expect(vorschauAdresse('')).toBeNull();
    expect(vorschauAdresse('/szenen/ordner/')).toBeNull();
    expect(vorschauAdresse('https://fremd.example/x.jpg')).toBeNull();
  });

  it('lässt eine vollständige Adresse heil', () => {
    expect(vorschauAdresse('https://volu.example/s/haus.ply')).toBe(
      'https://volu.example/s/haus.png',
    );
  });
});
