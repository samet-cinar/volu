import { describe, it, expect } from 'vitest';
import { istEingebettet, inFremdemFenster } from '../src/ui/einbetten';

describe('istEingebettet', () => {
  it('erkennt den Schalter', () => {
    expect(istEingebettet('?einbetten=1')).toBe(true);
    expect(istEingebettet('?szene=/a.ply&einbetten=1')).toBe(true);
  });

  it('nimmt auch einen leeren Wert als Ja', () => {
    // `?einbetten` ohne Wert ist die Schreibweise, die jeder zuerst probiert.
    expect(istEingebettet('?einbetten')).toBe(true);
  });

  it('lässt sich ausdrücklich abschalten', () => {
    expect(istEingebettet('?einbetten=0')).toBe(false);
    expect(istEingebettet('?einbetten=false')).toBe(false);
  });

  it('ist ohne Schalter aus', () => {
    expect(istEingebettet('')).toBe(false);
    expect(istEingebettet('?szene=/a.ply')).toBe(false);
  });
});

describe('inFremdemFenster', () => {
  it('erkennt ein Fenster im Fenster', () => {
    const oben = {};
    expect(inFremdemFenster({ self: {}, top: oben })).toBe(true);
  });

  it('erkennt das eigene Fenster', () => {
    // **Der Grund für diese zweite Prüfung.** Wer die Adresse mit
    // `?einbetten=1` weitergibt und sie direkt öffnet, soll die ganze
    // Oberfläche bekommen und nicht eine verstümmelte.
    const selbes = {};
    expect(inFremdemFenster({ self: selbes, top: selbes })).toBe(false);
  });
});
