import * as d from './drives.ts';
const r = (o: object) => JSON.stringify(o, (_k, v) => typeof v === 'number' ? Math.round(v * 1000) / 1000 : v);
const jobs: Record<string, () => unknown> = {
  accel: () => d.accel(), accelLoose: () => d.accel(1), brake: () => d.brake(), brakeLoose: () => d.brake(1),
  slide: () => d.slideRecovery(), slide45: () => d.slideRecovery(45, 80), slideLoose: () => d.slideRecovery(30, 80, 1), skidpad: () => d.skidpad(), skidLoose: () => d.skidpad(1),
  weight: () => d.weightTransfer(), tyrePacked: () => d.tyreCurve(0), tyreLoose: () => d.tyreCurve(1),
  lag: () => d.turboLag(false), lagALS: () => d.turboLag(true), handbrake: () => d.handbrakeTurn(), liftOff: () => d.liftOff(), jump: () => d.jump(), cost: () => d.cost(),
};
const only = process.argv.slice(2);
for (const [k, f] of Object.entries(jobs)) if (!only.length || only.includes(k)) console.log(k.padEnd(11), r(await f() as object));
