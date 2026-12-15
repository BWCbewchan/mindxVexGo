export type Signal = {
  a: number;
  angle: number;
  light: number;
  held: boolean;
  card: number;
};
export function mount(
  host: HTMLElement,
  id: number,
  ready: () => void,
  error: () => void,
  press: () => void,
): { update(s: Signal): void; home(): void; dispose(): void };
