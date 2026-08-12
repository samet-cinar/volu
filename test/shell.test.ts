import { describe, it, expect } from 'vitest';
import { describeState, formatStats } from '../src/ui/shell';
import type { RenderStats } from '../src/gpu/renderer';

const stats = (over: Partial<RenderStats> = {}): RenderStats => ({
  fps: 60,
  frameMs: 16.7,
  scale: 1,
  width: 1920,
  height: 1080,
  splats: 1234567,
  shDegree: 0,
  ...over,
});

describe('describeState', () => {
  it('zeigt den Fortschritt beim Laden in Prozent', () => {
    expect(describeState({ kind: 'laden', anteil: 0.42, quelle: 'a.ply' }).titel).toContain('42');
  });

  it('nennt beim Laden, woher die Szene kommt', () => {
    expect(describeState({ kind: 'laden', anteil: 0, quelle: 'werkstatt.ply' }).text).toBe(
      'werkstatt.ply',
    );
  });

  it('nennt die Anzahl der Splats mit Tausenderpunkten', () => {
    const { titel } = describeState({ kind: 'bereit', splats: 1234567, quelle: 'a.ply' });
    expect(titel).toMatch(/1\.234\.567/);
  });

  it('sagt bei fertiger Szene, dass alles lokal gerechnet wurde', () => {
    const { text } = describeState({ kind: 'bereit', splats: 10, quelle: 'a.ply' });
    expect(text).toMatch(/auf diesem Gerät/);
  });

  it('gibt Titel und Text eines Fehlers unverändert weiter', () => {
    const state = { kind: 'fehler', titel: 'Kaputt', text: 'Grund' } as const;
    expect(describeState(state)).toEqual({ titel: 'Kaputt', text: 'Grund' });
  });
});

describe('formatStats', () => {
  it('rundet die Bildrate auf ganze Zahlen', () => {
    const zeilen = new Map(formatStats(stats({ fps: 59.6 })));
    expect(zeilen.get('Bilder/s')).toBe('60');
  });

  it('zeigt einen Strich, solange noch nicht genug gemessen wurde', () => {
    const zeilen = new Map(formatStats(stats({ fps: 0, frameMs: 0 })));
    expect(zeilen.get('Bilder/s')).toBe('—');
    expect(zeilen.get('Bildzeit')).toBe('—');
  });

  it('nennt die tatsächliche Bildgröße', () => {
    const zeilen = new Map(formatStats(stats({ width: 1280, height: 720 })));
    expect(zeilen.get('Auflösung')).toBe('1280×720');
  });

  it('zeigt die Güte als Prozentwert', () => {
    const zeilen = new Map(formatStats(stats({ scale: 0.75 })));
    expect(zeilen.get('Güte')).toBe('75 %');
  });

  it('weist die Serverlast aus — sie ist der Kern des Versprechens', () => {
    const zeilen = new Map(formatStats(stats()));
    expect(zeilen.get('Serverlast')).toBe('0');
  });
});
