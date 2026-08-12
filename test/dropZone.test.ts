import { describe, it, expect } from 'vitest';
import { looksLikeScene } from '../src/ui/dropZone';

describe('looksLikeScene', () => {
  it('erkennt beide unterstützten Endungen', () => {
    expect(looksLikeScene('werkstatt.ply')).toBe(true);
    expect(looksLikeScene('werkstatt.splat')).toBe(true);
  });

  it('achtet nicht auf Groß- und Kleinschreibung', () => {
    expect(looksLikeScene('WERKSTATT.PLY')).toBe(true);
  });

  it('lässt sich von einer Endung in der Mitte nicht täuschen', () => {
    expect(looksLikeScene('szene.ply.txt')).toBe(false);
  });

  it('weist andere Dateien ab', () => {
    for (const name of ['foto.jpg', 'notizen.txt', 'ohne-endung', '']) {
      expect(looksLikeScene(name)).toBe(false);
    }
  });
});
