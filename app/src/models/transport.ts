import { Store, TransportMode } from './types';

/** Every transport mode, in the order the UI shows them. */
export const TRANSPORT_MODES: TransportMode[] = ['gang', 'cykel', 'kollektivtrafik', 'bil'];

/** How each mode reads after a travel time: "8 min till fots", "4 min med cykel". */
const TRANSPORT_PHRASES: Record<TransportMode, string> = {
  gang: 'till fots',
  cykel: 'med cykel',
  kollektivtrafik: 'med kollektivtrafik',
  bil: 'med bil',
};

/** "till fots, med cykel eller med bil" */
export function transportPhrase(modes: TransportMode[]): string {
  const phrases = modes.map((m) => TRANSPORT_PHRASES[m]);
  if (phrases.length < 2) return phrases.join('');
  return `${phrases.slice(0, -1).join(', ')} eller ${phrases[phrases.length - 1]}`;
}

/** Adds or removes a mode, keeping the display order. */
export function toggleTransportMode(modes: TransportMode[], mode: TransportMode): TransportMode[] {
  return TRANSPORT_MODES.filter((m) => (m === mode ? !modes.includes(m) : modes.includes(m)));
}

/** The quickest way to a store among the modes the user can use. */
export function fastestTravel(store: Store, modes: TransportMode[]): { mode: TransportMode; minutes: number } {
  if (modes.length === 0) throw new Error('fastestTravel needs at least one transport mode');
  const mode = modes.reduce((best, m) => (store.travelMinutes[m] < store.travelMinutes[best] ? m : best));
  return { mode, minutes: store.travelMinutes[mode] };
}
