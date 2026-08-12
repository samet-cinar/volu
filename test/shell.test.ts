import { describe, it, expect } from 'vitest';
import { describeState } from '../src/ui/shell';

describe('describeState', () => {
  it('zeigt den Fortschritt beim Laden in Prozent', () => {
    expect(describeState({ kind: 'laden', fraction: 0.42 })).toContain('42');
  });

  it('nennt die Anzahl der Splats, wenn die Szene bereit ist', () => {
    expect(describeState({ kind: 'bereit', count: 1234567 })).toMatch(/1\.234\.567/);
  });

  it('gibt die Fehlermeldung unveraendert weiter', () => {
    const message = 'Dieser Browser kann kein WebGPU.';
    expect(describeState({ kind: 'fehler', message })).toContain(message);
  });
});
