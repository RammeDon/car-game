import type { CarInfo } from '../cars.ts';
import { colours, index, sections } from '../customs.ts';
import type { Setups } from '../setups.ts';
import { tuned } from '../tuning.ts';
import { curves } from './art.ts';

export class Customs {
  tab = 'Body';
  confirm = false;
  get parts() { return this.tab === 'Performance' || this.tab === 'Dyno'; }

  change(s: Setups, id: string, key: string, step: number) {
    const item = sections[this.tab].find(x => x.key === key)!;
    const values = this.parts ? s.now(id, 'tarmac').tune : s.look(id);
    if (item.requires && !values[item.requires]) return;
    const count = item.picks.length;
    const next = count ? (index(item, values) + step + count) % count : Math.max(-5, Math.min(5, (values[key] ?? 0) + step));
    if (this.parts) s.set(id, key, next, 'tarmac');
    else s.paint(id, { ...values, [key]: next });
  }

  help(key: string) {
    const guide: Record<string, string> = {
      part_engine: 'More torque across the rev range, with the largest gains near redline.',
      part_ecu: 'Sharper throttle response. Adjust the delivery across three rpm bands in Dyno.',
      part_turbo: 'Adds forced induction or raises boost. Set the pressure curve in Dyno.',
      part_transmission: 'Faster shifts and less power lost through the gearbox.',
      part_suspension: 'Lowers the car by 8 mm per stage and firms up the springs and dampers.',
      part_tyres: 'More grip for cornering, braking and putting power down.',
      part_brakes: 'Higher brake torque. Fine tune the balance between axles in Fine tuning.',
      part_weight: 'Shed 4%, 8.5% or 14% of kerb weight.',
      part_nitrous: 'Hold Z or press the right stick under throttle. More strength uses the bottle faster.',
      part_aero: 'Trade straight-line speed for grip at speed. Balance the axles in Dyno.',
      map_nitrous: 'Left for longer duration, right for a stronger burst.',
      map_frontAero: 'More front downforce helps the nose turn at speed but adds drag.',
      map_rearAero: 'More rear downforce settles the tail at speed but adds drag.',
    };
    if (guide[key]) return guide[key];
    if (this.tab === 'Dyno') return 'Raise one band to move power into it. Equal changes across all three cancel out.';
    if (this.parts) return 'Changes apply immediately. Save a named copy in Fine tuning.';
    return 'Drag, use J / K or move the right stick to rotate. Changes stay with this car.';
  }

  draw(c: CarInfo, s: Setups) {
    const { tune } = s.now(c.id, 'tarmac'), spec = tuned(c.physics, tune);
    const values = this.parts ? tune : s.look(c.id);
    const rows = sections[this.tab].map(item => {
      const n = index(item, values), key = item.key, v = values[key] || 0;
      const lock = item.requires && !values[item.requires] ? sections.Performance.find(p => p.key === item.requires)!.label : '';
      const chip = item.colour && n ? `<strong style="background:${colours[n]}"></strong>` : '';
      const scale = item.requires ? `<small style="--value:${(v + 5) * 10}%"></small>${v > 0 ? '+' : ''}${v}` : '';
      return `<div class="row${lock ? ' locked' : ''}" data-k="fit ${key}" tabindex="-1"><b>${item.label}</b><span><i></i><u>${lock ? 'Fit ' + lock : chip + (scale || item.picks[n])}</u><i></i></span></div>`;
    }).join('');
    const bottle = spec.vehicle.nitrous;
    return `<div class="shade left deep"></div><section class="customs">
      <p class="soft">${c.name} &nbsp; / &nbsp; ${c.drive}</p>
      <h1>Street workshop</h1>
      <div class="tabs" data-line>${Object.keys(sections).map(t => `<button data-do="section ${t}" class="${this.tab === t ? 'on' : ''}">${t}</button>`).join('')}</div>
      <div class="rows">${rows}</div>
      <div class="tabs acts" data-line><button data-do="fine">Fine tuning &amp; tests</button><button data-do="restore">${this.confirm ? 'Confirm reset' : 'Restore stock'}</button><button data-do="fitted">Done</button></div>
      <p class="soft fitHelp">${this.confirm ? 'Reset paint, parts and tuning on this car? Named setups are kept.' : this.parts ? 'Changes apply to your current setup. Save a copy in Fine tuning.' : 'Drag to rotate. Changes stay with this car.'}</p>
    </section>
    ${this.parts ? `<aside class="dyno"><p>${spec.vehicle.mass} kg &nbsp; / &nbsp; <span class="soft">Stock in dashes</span>${bottle ? ' &nbsp; / &nbsp; NOS ' + bottle.seconds.toFixed(1) + ' s · Hold Z or R3' : ''}</p>${curves(spec.engine, c.physics.engine)}</aside>` : ''}`;
  }
}
