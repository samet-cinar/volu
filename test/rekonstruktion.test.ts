import { describe, it, expect } from 'vitest';
import { join } from 'node:path';
import {
  findeWerkzeug,
  bilderRate,
  waehleAbgleich,
  leseModellBericht,
  bildpunkte,
  WERKZEUGE,
} from '../tools/kette.mjs';

describe('findeWerkzeug', () => {
  const nichts = { istDatei: () => false, imPfad: () => null };

  it('nimmt die Umgebungsvariable, wenn sie gesetzt ist', () => {
    expect(
      findeWerkzeug('colmap', {
        ...nichts,
        umgebung: { VOLU_COLMAP: 'D:\\colmap.exe' },
        istDatei: (p) => p === 'D:\\colmap.exe',
      }),
    ).toBe('D:\\colmap.exe');
  });

  it('meldet klar, wenn die Umgebungsvariable ins Leere zeigt', () => {
    // Sonst sucht das Werkzeug stillschweigend weiter und die Person wundert
    // sich, warum ihre Einstellung nichts bewirkt.
    expect(() =>
      findeWerkzeug('colmap', { ...nichts, umgebung: { VOLU_COLMAP: 'D:\\weg.exe' } }),
    ).toThrow(/zeigt auf/);
  });

  it('sucht im Werkzeugordner auch eine Ebene tiefer', () => {
    const colmap = join('W', 'colmap', 'bin', 'colmap.exe');
    expect(
      findeWerkzeug('colmap', {
        ...nichts,
        ordner: 'W',
        istDatei: (p) => p === colmap,
        unterordner: () => ['colmap'],
      }),
    ).toBe(colmap);
  });

  it('findet ein Programm auch, wenn sein Ordner anders heißt', () => {
    // Genau der Fall, an dem der erste Lauf scheiterte: Brush wird nach
    // `brush/` entpackt, das Programm darin heißt `brush_app.exe`. Wer nur
    // unter `brush_app/` nachsieht, findet nichts.
    const brush = join('W', 'brush', 'brush_app.exe');
    expect(
      findeWerkzeug('brush_app', {
        ...nichts,
        ordner: 'W',
        istDatei: (p) => p === brush,
        unterordner: () => ['brush', 'colmap'],
      }),
    ).toBe(brush);
  });

  it('hält ein gleichnamiges Verzeichnis nicht für das Programm', () => {
    // Der Fehler beim ersten echten Durchlauf: im Werkzeugordner liegt ein
    // Verzeichnis `colmap/`, und `existsSync` sagt dazu ja. Node versuchte
    // daraufhin, ein Verzeichnis auszuführen.
    const echt = join('W', 'colmap', 'bin', 'colmap.exe');
    expect(
      findeWerkzeug('colmap', {
        ...nichts,
        ordner: 'W',
        // Nur die .exe ist eine Datei; `W\colmap` wäre ein Verzeichnis.
        istDatei: (p) => p === echt,
        unterordner: () => ['colmap'],
      }),
    ).toBe(echt);
  });

  it('nimmt zuletzt den Suchpfad', () => {
    expect(findeWerkzeug('ffmpeg', { ...nichts, imPfad: (n) => n })).toBe('ffmpeg');
  });

  it('gibt null zurück, wenn es nirgends liegt', () => {
    expect(findeWerkzeug('brush_app', nichts)).toBeNull();
  });

  it('sagt zu jedem Werkzeug, wofür es da ist und woher es kommt', () => {
    for (const [name, eintrag] of Object.entries(WERKZEUGE)) {
      expect(eintrag.zweck, name).toBeTruthy();
      expect(eintrag.woher, name).toMatch(/^https?:\/\//);
    }
  });
});

describe('bilderRate', () => {
  it('verteilt die gewünschte Anzahl über die ganze Länge', () => {
    // 30 Sekunden, 240 Bilder: 8 Bilder je Sekunde.
    expect(bilderRate(30, 240)).toBeCloseTo(8, 10);
  });

  it('nimmt bei einem langen Video entsprechend weniger je Sekunde', () => {
    expect(bilderRate(120, 240)).toBeCloseTo(2, 10);
  });

  it('fällt auf eine sinnvolle Rate zurück, wenn die Länge unbekannt ist', () => {
    expect(bilderRate(0, 240)).toBe(1);
    expect(bilderRate(Number.NaN, 240)).toBe(1);
  });
});

describe('waehleAbgleich', () => {
  it('vergleicht bei wenigen Bildern jedes mit jedem', () => {
    expect(waehleAbgleich(240)).toBe('exhaustive_matcher');
  });

  it('schaltet bei vielen Bildern auf den Reihenfolge-Abgleich um', () => {
    // Jedes mit jedem wäre bei 1000 Bildern eine halbe Million Paare.
    expect(waehleAbgleich(1000)).toBe('sequential_matcher');
  });

  it('wechselt genau an der Grenze', () => {
    expect(waehleAbgleich(400)).toBe('exhaustive_matcher');
    expect(waehleAbgleich(401)).toBe('sequential_matcher');
  });
});

describe('leseModellBericht', () => {
  const echt = `
I20260813 10:19:11.089639 23568 model.cc:443] Registered frames: 120
I20260813 10:19:11.089655 23568 model.cc:445] Images: 120
I20260813 10:19:11.089667 23568 model.cc:446] Registered images: 120
I20260813 10:19:11.089679 23568 model.cc:448] Points: 13999
I20260813 10:19:11.089690 23568 model.cc:449] Observations: 117273
I20260813 10:19:11.089769 23568 model.cc:456] Mean reprojection error: 0.521788px
`;

  it('liest die Zahlen aus einer echten COLMAP-Ausgabe', () => {
    expect(leseModellBericht(echt)).toEqual({
      bilder: 120,
      punkte: 13999,
      beobachtungen: 117273,
      rueckprojektionPx: 0.521788,
    });
  });

  it('nimmt die registrierten Bilder, nicht die vorhandenen', () => {
    const halb = echt.replace('Registered images: 120', 'Registered images: 96');
    expect(leseModellBericht(halb).bilder).toBe(96);
  });

  it('gibt null zurück, statt eine Zahl zu erfinden', () => {
    expect(leseModellBericht('nichts brauchbares').bilder).toBeNull();
  });
});

describe('bildpunkte', () => {
  it('rechnet die Datenmenge aus, die am 13.08. alles erklärt hat', () => {
    // Der erste Versuch: 120 Bilder à 800×600.
    expect(bildpunkte(120, 800, 600)).toBe(57_600_000);
    // Die Vorlage-Aufnahme: 427 Fotos à 8256×5504.
    expect(bildpunkte(427, 8256, 5504)).toBe(19_403_317_248);
  });
});
