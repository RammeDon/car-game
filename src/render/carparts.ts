/** Names of the parts and materials of a car, shared by the tool that packs the models and by the game. No three.js in here. */
const HUB = new Set(['tyre', 'rim', 'nuts', 'disc', 'disc_holes', 'caliper', 'knuckle', 'damper', 'spring', 'arms']), STEER = new Set(['steer_rim', 'steer_mark', 'steer_hub', 'steer_buttons']), ARM = new Set(['arm_upper', 'arm_fore', 'glove']);
export const SPIN = new Set(['tyre', 'rim', 'nuts', 'disc', 'disc_holes']);
export const isWheel = (n: string): boolean => HUB.has(n), isSteer = (n: string): boolean => STEER.has(n), isArm = (n: string): boolean => ARM.has(n);
/** What sits on the driver's head is hidden while one looks out of the driver's eyes. */
export const isHead = (n: string): boolean => /^(helmet|visor|head)\w*L$/.test(n);
/** Inside the cabin. */
export const INSIDE = new Set(['lining', 'door_cards', 'sills_top', 'dash', 'gauge_face', 'gauge_box', 'trip_face', 'console', 'switches', 'toggles', 'red_bits', 'levers', 'knobs', 'pedals', 'tub', 'int_mirror_body', 'int_mirror', 'seat_shell', 'seat_pad', 'seat_rails', 'belts', 'cage', 'notes', 'suitL', 'suitR', 'bootsL', 'bootsR', 'helmetL', 'helmetR', 'visorL', 'visorR', 'dials', 'dial_rims', 'dial_needles', 'door_shell', 'door_bits', 'door_pocket', 'door_strap', 'cage_pads', 'spare_tyre', 'spare_rim', 'spare_straps', 'sunstrip_in', 'headL', 'headR', 'head_trimL', 'head_trimR', 'head_metalL', 'head_metalR', 'head_padL', 'head_padR', 'head_collarL', 'head_collarR', 'hans', 'hans_pads', 'belt_metal', 'belt_box', 'belt_turn', 'badges', 'glovesR', 'notes_rings', 'notes_pen']);
/** Of the inside only these throw a shadow. */
export const SHADOW = new Set(['cage', 'fabric', 'carbon', 'helmet', 'suit', 'lining']);
export const GLASS = new Set(['glass', 'glass_front', 'lens', 'lens_red', 'lens_orange']);
/** Thin things that are seen from both sides. */
export const DOUBLE = new Set(['black_gloss', 'steel', 'chrome', 'flap', 'lamp_black', 'carbon', 'lining', 'fabric', 'harness', 'disc', 'pipe']);
/** What the points of a car hang on: its body, the driver's head, the steering wheel, both arms, and the wheels, which are in the file once and get four of each in the game. */
export const BONE = { body: 0, head: 1, steer: 2, /** upper, fore, glove; left, then right. */ arms: 3, /** Wheels that turn, and what stays still beside them: front left, front right, rear left, rear right. */ spin: 9, hub: 13, /** Both headlamp units share a hinge axis. */ popups: 17, count: 18 };
export const FLAG = { inside: 1, shadow: 2, ghost: 4 };
/** What of a car its ghost consists of: the outside without glass, crew and small parts, and of the inside only what shows through the windows. */
const PALE = new Set(['paint', 'black_gloss', 'black_plastic', 'flap', 'lens', 'lens_red', 'lens_orange']), THROUGH = new Set(['cage', 'seat_shell', 'helmetL', 'helmetR', 'exhaust', 'tyre', 'rim']), SMALL = /_in$|mesh|pin|screw|seal|louvre|wiper|tray|floor|^pod|plate|hanger|muffler|shield/;
export const isGhost = (name: string, material: string): boolean => THROUGH.has(name) || PALE.has(material) && !INSIDE.has(name) && !HUB.has(name) && !STEER.has(name) && !ARM.has(name) && !SMALL.test(name);
/** Every material all cars have, in the order of the table in carskin.ts. A car's own ones follow, each twice: clean, and on a wheel. */
export const MATERIALS = ['paint', 'black_plastic', 'black_gloss', 'rubber', 'gold', 'steel', 'alu', 'red', 'chrome', 'mirror', 'flap', 'lamp_black', 'carbon', 'dash', 'lining', 'fabric', 'harness', 'cage', 'suede', 'yellow', 'suit', 'glove', 'helmet', 'white', 'emit_head', 'emit_tail', 'emit_brake', 'disc', 'pipe', 'gauge', 'trip', 'tyre', 'gold_w', 'glass', 'glass_front', 'lens', 'lens_red', 'lens_orange'];
/** Room for a car's own materials. */
export const OWN = 8;
/** Procedural parts sit after the packed slots so their indices never
 * displace an existing model's own materials. */
export const TITANIUM = MATERIALS.length + OWN * 2;
