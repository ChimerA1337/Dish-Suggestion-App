import { Store, TransportMode } from './types';

/** Every transport mode, in the order the UI shows them. */
export const TRANSPORT_MODES: TransportMode[] = ['gang', 'cykel', 'kollektivtrafik', 'bil'];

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
