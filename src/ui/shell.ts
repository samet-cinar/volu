export type ShellState =
  | { kind: 'laden'; fraction: number }
  | { kind: 'bereit'; count: number }
  | { kind: 'fehler'; message: string };

export function describeState(state: ShellState): string {
  switch (state.kind) {
    case 'laden':
      return `Szene wird geladen … ${Math.round(state.fraction * 100)} %`;
    case 'bereit':
      // Bewusst de-DE statt de-AT: Node trennt bei de-AT mit einem schmalen
      // geschuetzten Leerzeichen, das je nach Schrift unsauber bricht.
      // Der Punkt ist auf jedem Geraet eindeutig.
      return `${state.count.toLocaleString('de-DE')} Splats geladen.`;
    case 'fehler':
      return state.message;
  }
}

export interface Shell {
  set(state: ShellState): void;
}

export function createShell(element: HTMLElement): Shell {
  return {
    set(state: ShellState): void {
      element.textContent = describeState(state);
      element.dataset.kind = state.kind;
    },
  };
}
