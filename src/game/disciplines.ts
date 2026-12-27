import { CARS, STREET_CARS } from './cars.ts';
import { CIRCUITS, RALLIES, STAGES } from './stages.ts';

/** Circuit times use the street fleet. Championship indices always refer to the rally fleet. */
export const circuit = (stage: string) => CIRCUITS.find(c => c.id === stage);
export const grid = (stage: string) => circuit(stage) ? STREET_CARS : CARS;
export const eligible = (stage: string, car: string) =>
  (!!circuit(stage) || STAGES.some(s => s.id === stage)) && grid(stage).some(c => c.id === car);

// Keep the two sets of five track names on one line each in both record browsers.
export const meetings = [
  ...RALLIES,
  ...[0, 5].map(i => ({ id: 'tracks' + i, short: i ? 'Circuits II' : 'Circuits I', stages: CIRCUITS.slice(i, i + 5) })),
];
export const meetingOf = (stage: string) => meetings.find(m => m.stages.some(s => s.id === stage)) ?? meetings[0];
export const meetingById = (id: string) => meetings.find(m => m.id === id) ?? meetings[0];
