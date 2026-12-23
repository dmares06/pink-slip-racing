// All tunable game content: cars, parts, locations, courses, rivals, missions.

// shape: see car.js. perf: top km/h, a0 launch m/s², grip in g, mass kg, hp = crash resistance.
export const CARS = [
  { id: 'vesper', name: 'Vesper 220', cls: 'D', price: 0, color: '#c8323c', perf: { top: 228, a0: 9.0, grip: 1.62, mass: 1240, hp: 100, nitro: 1 },
    desc: 'Light front-engine coupe. Slow in a straight line, honest in a corner.',
    shape: { plate: 0.70, roof: 1, L: 4.36, W: 0.907, H: 1.24, belt: .86, hood: .80, nose: .60, deck: .92, cab: [.98, .22, -.55, -1.38], wb: [1.093, -1.240], wr: 0.328, tail: 'round', light: 'round' } },
  { id: 'kaido', name: 'Kaido RS-T', cls: 'D', price: 18000, color: '#e8e9ea', perf: { top: 240, a0: 9.8, grip: 1.66, mass: 1320, hp: 105, nitro: 1.15 },
    desc: 'Street tuner that lives on boost. Bigger nitro tank than anything near its price.',
    shape: { plate: 0.60, L: 4.55, W: 0.918, H: 1.28, belt: .88, hood: .84, nose: .64, deck: 1.0, cab: [.92, .18, -.72, -1.42], wb: [1.257, -1.307], wr: 0.327, tail: 'quad', light: 'slant', wing: 'gt' } },
  { id: 'brute', name: 'Brute 427', cls: 'C', price: 32000, color: '#23262b', perf: { top: 252, a0: 11.2, grip: 1.50, mass: 1720, hp: 145, nitro: 1 },
    desc: 'Big-block muscle. Heavy, hard to stop, and it wins every shoving match.',
    shape: { plate: 0.52, roof: 1, L: 4.78, W: 0.954, H: 1.41, belt: .94, hood: .95, nose: .76, deck: 1.02, cab: [.55, -.12, -.95, -1.75], wb: [1.476, -1.275], wr: 0.349, tail: 'bar', light: 'slit', blunt: 1 } },
  { id: 'corsa', name: 'Falcetto Corsa', cls: 'C', price: 58000, color: '#f2b705', perf: { top: 268, a0: 11.8, grip: 1.78, mass: 1360, hp: 105, nitro: 1 },
    desc: 'Mid-engine and wide awake. Turns in faster than you expect the first time.',
    shape: { plate: 0.55, L: 4.42, W: 0.909, H: 1.16, belt: .84, hood: .72, nose: .52, deck: .98, cab: [1.12, .26, -.38, -1.55], wb: [1.301, -1.236], wr: 0.297, tail: 'round', light: 'sweep' } },
  { id: 'norden', name: 'Norden 9 GTS', cls: 'B', price: 86000, color: '#5b7f95', perf: { top: 282, a0: 12.9, grip: 1.84, mass: 1430, hp: 115, nitro: 1 },
    desc: 'Rear-engine precision. Superb brakes and traction out of slow corners.',
    shape: { plate: 0.50, roof: 1, L: 4.50, W: 0.914, H: 1.34, belt: .88, hood: .80, nose: .60, deck: .84, cab: [1.05, .30, -.45, -1.95], wb: [1.256, -1.130], wr: 0.333, tail: 'bar', light: 'round', haunch: .07 } },
  { id: 'arc', name: 'Arclight E', cls: 'B', price: 115000, color: '#dfe5e8', perf: { top: 270, a0: 15.5, grip: 1.76, mass: 1890, hp: 130, nitro: .9 }, ev: true,
    desc: 'Electric. Nothing here launches harder, but the weight shows in fast bends.',
    shape: { plate: 0.50, L: 4.62, W: 0.962, H: 1.34, belt: .86, hood: .74, nose: .60, deck: .98, cab: [1.35, .30, -.55, -1.75], wb: [1.432, -1.337], wr: 0.361, tail: 'bar', light: 'bar' } },
  { id: 'strada', name: 'Toro Strada V10', cls: 'A', price: 168000, color: '#e2571b', perf: { top: 306, a0: 14.4, grip: 1.92, mass: 1410, hp: 110, nitro: 1.05 },
    desc: 'A wedge with ten cylinders. Loud, sharp and unforgiving over the limit.',
    shape: { L: 4.62, W: 1.05, H: 1.18, belt: .82, hood: .68, nose: .48, deck: .98, cab: [1.38, .28, -.35, -1.6], wb: [1.221, -1.425], wr: 0.368, tail: 'slit', light: 'slit' } },
  { id: 'regent', name: 'Regent Grand', cls: 'A', price: 210000, color: '#274b3d', perf: { top: 318, a0: 13.6, grip: 1.84, mass: 1780, hp: 155, nitro: 1.2 },
    desc: 'A fifties racing coupe with a modern V12 under the bonnet. Long legs, strong shell, deep nitro reserve.',
    shape: { plate: 0.36, roof: 1, L: 4.72, W: 0.845, H: 1.31, belt: .90, hood: .88, nose: .66, deck: .96, cab: [.52, -.18, -.95, -1.95], wb: [1.497, -1.031], wr: 0.356, tail: 'round', light: 'sweep' } },
  { id: 'sable', name: 'Sable LM', cls: 'S', price: 340000, color: '#1f4fa3', perf: { top: 338, a0: 16.4, grip: 2.10, mass: 1180, hp: 100, nitro: 1.1 },
    desc: 'Endurance prototype with number plates. Downforce for days, fragile bodywork.',
    shape: { L: 4.8, W: 1.03, H: 1.07, belt: .74, hood: .62, nose: .42, deck: .82, cab: [1.05, .35, -.25, -1.7], wb: [1.5, -1.42], wr: .355, tail: 'slit', light: 'stack', wing: 'gt', haunch: .10 } },
  { id: 'apex', name: 'Meridian Apex One', cls: 'S', price: 520000, color: '#b9bec4', perf: { top: 368, a0: 17.6, grip: 2.05, mass: 1480, hp: 125, nitro: 1.3 },
    desc: 'The four-turbo flagship. The fastest thing money can buy in this town.',
    shape: { plate: 0.52, L: 4.65, W: 0.971, H: 1.18, belt: .84, hood: .72, nose: .52, deck: .94, cab: [1.25, .30, -.35, -1.75], wb: [1.283, -1.452], wr: 0.367, tail: 'bar', light: 'stack', haunch: .06 } },
  { id: 'wraithe', name: 'Halden Proto-X', cls: 'S', price: null, how: 'Win the mission “Grand Theft Prototype”', color: '#8d1f2d', perf: { top: 352, a0: 17.2, grip: 2.14, mass: 1390, hp: 135, nitro: 1.25 },
    desc: 'Never went on sale. There is one, and somebody would like it back.',
    shape: { L: 4.68, W: 1.05, H: 0.979, belt: .80, hood: .66, nose: .46, deck: .92, cab: [1.42, .34, -.30, -1.8], wb: [1.359, -1.396], wr: 0.352, tail: 'slit', light: 'bar', haunch: .08 } },
  { id: 'warlord', name: 'Warlord 700', cls: 'A', price: null, how: 'Win the mission “Break the Convoy”', color: '#4b5138', perf: { top: 290, a0: 14.2, grip: 1.74, mass: 2050, hp: 230, nitro: 1 },
    desc: 'Armoured muscle taken from a cartel convoy. Traffic is now optional.',
    shape: { plate: 0.62, roof: 1, L: 4.87, W: 0.996, H: 1.35, belt: .98, hood: .98, nose: .80, deck: 1.06, cab: [.6, -.10, -1.0, -1.8], wb: [1.469, -1.300], wr: 0.351, tail: 'quad', light: 'slit', blunt: 1 } },
];
export const carById = id => CARS.find(c => c.id === id);

export const UPGRADES = [
  { id: 'engine', name: 'Engine', unit: 'top speed', costs: [4000, 11000, 26000, 60000], note: '+3% top speed a stage' },
  { id: 'turbo', name: 'Turbocharger', unit: 'acceleration', costs: [4500, 12000, 28000, 62000], note: '+7% acceleration a stage' },
  { id: 'tires', name: 'Tires', unit: 'grip', costs: [3500, 9500, 22000, 50000], note: '+4% grip a stage' },
  { id: 'brakes', name: 'Brakes', unit: 'braking', costs: [2500, 7000, 15000, 32000], note: '+9% braking a stage' },
  { id: 'nitro', name: 'Nitro tank', unit: 'nitro', costs: [3000, 9000, 20000, 45000], note: '+15% nitro capacity a stage' },
  { id: 'armor', name: 'Roll cage and armor', unit: 'strength', costs: [3000, 8500, 19000, 42000], note: '+18% crash strength a stage' },
];

// Consumable packs. unlock = race or mission wins needed.
export const PACKS = [
  { id: 'turbo', name: 'Turbo pack', qty: 3, price: 1800, unlock: 0, key: 'T', desc: 'Refills your nitro on the spot and fires a two-second overboost.' },
  { id: 'oil', name: 'Oil slick', qty: 3, price: 1500, unlock: 1, weapon: true, desc: 'Drops a slick behind you. Anyone who crosses it loses grip.' },
  { id: 'mine', name: 'Road mine', qty: 3, price: 2600, unlock: 2, weapon: true, desc: 'Drops behind you, arms in a second and throws whoever hits it.' },
  { id: 'rocket', name: 'Homing rocket', qty: 3, price: 4200, unlock: 3, weapon: true, desc: 'Locks the next car ahead. Heavy damage on contact.' },
  { id: 'shield', name: 'Deflector shield', qty: 2, price: 3600, unlock: 4, weapon: true, desc: 'Six seconds in which nothing can hurt you.' },
  { id: 'emp', name: 'EMP burst', qty: 2, price: 5200, unlock: 6, weapon: true, desc: 'Cuts power for every rival within 140 metres.' },
];
export const WEAPONS = PACKS.filter(p => p.weapon).map(p => p.id);

export const PAINTS = ['#c8323c', '#8d1f2d', '#e2571b', '#f2b705', '#d7e021', '#3f9a4a', '#274b3d', '#1aa6a0', '#5b9bd1', '#1f4fa3', '#1b2a52', '#5b3b8c', '#f06a9b', '#f4f4f2', '#b9bec4', '#6d7278', '#23262b', '#0c0d0f', '#8a6a4a', '#d9c7a2'];
export const FINISHES = [
  { id: 'gloss', name: 'Gloss', price: 0 }, { id: 'metallic', name: 'Metallic', price: 1200 }, { id: 'pearl', name: 'Pearl', price: 2800 },
  { id: 'matte', name: 'Matte', price: 2200 }, { id: 'satin', name: 'Satin', price: 2000 }, { id: 'chrome', name: 'Chrome', price: 9000 },
];
export const RIMS = [
  { id: 'five', name: 'Five spoke', price: 0 }, { id: 'mesh', name: 'Mesh', price: 1500 }, { id: 'split', name: 'Split ten', price: 1800 },
  { id: 'turbine', name: 'Turbine', price: 2400 }, { id: 'dish', name: 'Deep dish', price: 2600 }, { id: 'aero', name: 'Aero disc', price: 3200 },
];
export const RIM_COLORS = ['#c9ccd0', '#2a2c30', '#0d0e10', '#b08a3c', '#f4f4f2', '#c8323c', '#1f4fa3', '#8a5a3c'];
export const WINGS = [
  { id: 'none', name: 'None', price: 0 }, { id: 'lip', name: 'Lip', price: 600 }, { id: 'duck', name: 'Ducktail', price: 1100 },
  { id: 'gt', name: 'GT wing', price: 2400, grip: .02 }, { id: 'twin', name: 'Twin deck', price: 3800, grip: .03 },
];
export const KITS = [
  { id: 'stock', name: 'Stock', price: 0 }, { id: 'street', name: 'Street kit', price: 2200 }, { id: 'wide', name: 'Track aero', price: 5200, grip: .02 },
];
export const HOODS = [
  { id: 'stock', name: 'Stock', price: 0 }, { id: 'vent', name: 'Vented', price: 900 }, { id: 'scoop', name: 'Ram scoop', price: 1400 }, { id: 'blower', name: 'Blower', price: 4600 },
];
export const DECALS = [
  { id: 'none', name: 'None', price: 0 }, { id: 'twin', name: 'Twin stripes', price: 500 }, { id: 'single', name: 'Centre stripe', price: 400 },
  { id: 'offset', name: 'Offset stripe', price: 500 }, { id: 'side', name: 'Side band', price: 500 }, { id: 'number', name: 'Race number', price: 700 }, { id: 'works', name: 'Works livery', price: 1800 },
];
export const GLOWS = [
  { id: 'none', name: 'Off', price: 0, color: '#000000' }, { id: 'pink', name: 'Pink', price: 1500, color: '#ff3d86' }, { id: 'ice', name: 'Ice', price: 1500, color: '#59d8ff' },
  { id: 'lime', name: 'Lime', price: 1500, color: '#a6ff3d' }, { id: 'amber', name: 'Amber', price: 1500, color: '#ff9b2e' }, { id: 'red', name: 'Red', price: 1500, color: '#ff2a2a' },
];
export const TINTS = [{ id: 'light', name: 'Light', price: 0 }, { id: 'dark', name: 'Limo', price: 400 }, { id: 'gold', name: 'Gold film', price: 1200 }, { id: 'blue', name: 'Blue film', price: 900 }];
export const RIDES = [{ id: 'stock', name: 'Stock', price: 0 }, { id: 'low', name: 'Lowered', price: 800 }, { id: 'slam', name: 'Slammed', price: 1500 }];

export const defaultLook = car => ({ paint: car.color, finish: 'gloss', rim: 'five', rimColor: '#c9ccd0', wing: car.shape.wing || 'none', kit: 'stock', hood: car.shape.scoop ? 'scoop' : 'stock', decal: 'none', decalColor: '#f4f4f2', glow: 'none', tint: 'light', ride: 'stock', number: 7 });

export const LOCATIONS = [
  { id: 'city', name: 'Meridian City', short: 'City', style: 'grid', cell: 150, blurb: 'Glass canyons, taxis and right-angle corners.', tints: ['#39424e', '#e8b04a'] },
  { id: 'mountain', name: 'Karst Pass', short: 'Mountains', style: 'organic', cell: 165, relief: 34, blurb: 'Hairpins, drops and avalanche galleries.', tints: ['#5a7360', '#dfe8ee'] },
  { id: 'beach', name: 'Coral Bay', short: 'Beach town', style: 'organic', cell: 160, relief: 5, blurb: 'Palms, surf shops and a fast ocean road.', tints: ['#1aa0a8', '#f6d9a0'] },
  { id: 'desert', name: 'Red Mesa', short: 'Desert', style: 'organic', cell: 195, relief: 13, blurb: 'Flat-out highway between sandstone towers.', tints: ['#c2643a', '#f0c48a'] },
  { id: 'forest', name: 'Ashwood Valley', short: 'Countryside', style: 'organic', cell: 160, relief: 17, blurb: 'Blind crests through autumn woods and farms.', tints: ['#b5532a', '#7c8a3f'] },
  { id: 'harbor', name: 'Port Kestrel', short: 'Harbor', style: 'grid', cell: 135, blurb: 'Container stacks, cranes and slick concrete.', tints: ['#35566b', '#d8743a'] },
];
export const locById = id => LOCATIONS.find(l => l.id === id);

const COURSE_NAMES = {
  city: [['Civic Loop', 'Museum Mile'], ['Exchange Circuit', 'Garment District'], ['Crosstown Knife', 'Midnight Grid']],
  mountain: [['Lakeside Drive', 'Shepherd Road'], ['Gallery Climb', 'Timberline'], ['Widow’s Ladder', 'The Corkscrew']],
  beach: [['Ocean Avenue', 'Pier Run'], ['Lighthouse Loop', 'Marina Mile'], ['Cliff Cottage Sprint', 'Hurricane Bend']],
  desert: [['Route 9', 'Sundown Straight'], ['Mesa Ring', 'Dry River'], ['Canyon Teeth', 'Rattlesnake']],
  forest: [['Orchard Lane', 'Millstream'], ['Covered Bridge', 'Harvest Loop'], ['Foxhollow', 'Black Oak Stages']],
  harbor: [['Quay One', 'Ferry Terminal'], ['Crane Alley', 'Bonded Row'], ['Drydock Maze', 'Smuggler’s Cut']],
};
export const DIFFS = [
  { id: 'easy', name: 'Easy', cells: 5, half: 8.2, lanes: 4, skill: .84, traffic: 5, laps: 3, minStake: 500, maxStake: 2500, pay: 1, grid: 5 },
  { id: 'medium', name: 'Medium', cells: 8, half: 7.2, lanes: 4, skill: .93, traffic: 8, laps: 3, minStake: 2000, maxStake: 12000, pay: 1.6, grid: 7 },
  { id: 'hard', name: 'Hard', cells: 11, half: 6.0, lanes: 2, skill: .985, traffic: 10, laps: 2, minStake: 8000, maxStake: 60000, pay: 2.6, grid: 7 },
];
export const diffById = id => DIFFS.find(d => d.id === id);

export const COURSES = [];
for (const l of LOCATIONS) DIFFS.forEach((d, di) => COURSE_NAMES[l.id][di].forEach((name, i) => COURSES.push({ id: `${l.id}-${d.id}-${i + 1}`, seed: `${l.id}-${d.id}-${i + 1}`, loc: l.id, diff: d.id, name })));
export const courseById = id => COURSES.find(c => c.id === id) || customCourse(id);
// "x:<loc>:<diff>:<number>" builds an endless supply of generated courses.
export function customCourse(id) { const [, loc, diff, n] = id.split(':'); return { id, seed: id, loc, diff, name: `Open course ${n}`, custom: true }; }

export const TIMES = [{ id: 'dawn', name: 'Dawn' }, { id: 'day', name: 'Midday' }, { id: 'sunset', name: 'Sunset' }, { id: 'night', name: 'Night' }];
export const WEATHERS = [{ id: 'clear', name: 'Clear', grip: 1 }, { id: 'cloudy', name: 'Overcast', grip: 1 }, { id: 'fog', name: 'Fog', grip: .97 }, { id: 'rain', name: 'Rain', grip: .84 }, { id: 'storm', name: 'Storm', grip: .78 }, { id: 'snow', name: 'Snow', grip: .72 }];
export const weatherById = id => WEATHERS.find(w => w.id === id);

export const MODES = [
  { id: 'circuit', name: 'Circuit', desc: 'Full grid, set laps. Pot splits 60 / 25 / 15.' },
  { id: 'knockout', name: 'Knockout', desc: 'Every 25 seconds the last car is out. Winner takes the pot.' },
  { id: 'duel', name: 'Pink slip', desc: 'One rival, one race. Loser hands over the car.' },
  { id: 'trial', name: 'Time trial', desc: 'Empty road, no stakes. Beat the target for prize money.' },
];

export const RIVALS = [
  { name: 'Mako Reyes', car: 'kaido', color: '#1aa6a0', agg: .7, skill: 1.0, line: 'You drive like you’re late for church.' },
  { name: 'Dela Voss', car: 'corsa', color: '#f4f4f2', agg: .4, skill: 1.04, line: 'I’ve already spent your stake.' },
  { name: 'Tank Oduya', car: 'brute', color: '#8d1f2d', agg: 1.0, skill: .96, line: 'Leave me a gap and I’ll make it bigger.' },
  { name: 'Ingrid Sol', car: 'norden', color: '#f2b705', agg: .3, skill: 1.05, line: 'Clean lines. Try to watch and learn.' },
  { name: 'Pike', car: 'strada', color: '#3f9a4a', agg: .8, skill: 1.02, line: 'Mirrors are for people who get passed.' },
  { name: 'Juno Park', car: 'arc', color: '#5b3b8c', agg: .5, skill: 1.01, line: 'Zero to gone. Bye.' },
  { name: 'Sal Brandt', car: 'regent', color: '#1b2a52', agg: .6, skill: 1.0, line: 'Older, richer, faster.' },
  { name: 'Nyx', car: 'sable', color: '#0c0d0f', agg: .7, skill: 1.06, line: '...' },
  { name: 'Hollis Crane', car: 'apex', color: '#e2571b', agg: .6, skill: 1.06, line: 'That car has my name on it. Literally, in an hour.' },
  { name: 'Bex Amari', car: 'vesper', color: '#f06a9b', agg: .5, skill: .99, line: 'It’s not the car, darling.' },
];

// Missions. bond = what you put up; lose it if you fail. target distances in metres.
export const MISSIONS = [
  { id: 'hot', name: 'Hot Package', type: 'courier', course: 'beach-easy-1', time: 'sunset', weather: 'clear', dist: 3600, limit: 125, bond: 500, prize: 3500, need: 0, brief: 'A cooler has to cross Coral Bay before the ferry leaves. The client counts dents: past 60% damage, no sale.' },
  { id: 'needle', name: 'Thread the Needle', type: 'nearmiss', course: 'city-easy-2', time: 'day', weather: 'clear', count: 10, limit: 120, bond: 800, prize: 4500, need: 0, brief: 'A betting ring wants proof you have nerve. Ten near misses with live traffic in two minutes. Touching a car resets your streak bonus.' },
  { id: 'outrun', name: 'Outrun', type: 'pursuit', course: 'city-medium-1', time: 'night', weather: 'clear', limit: 95, cops: 3, bond: 2000, prize: 9000, need: 2, brief: 'Dispatch has your plate. Stay ahead of three units for ninety-five seconds. If they box you in, you are done.' },
  { id: 'fuse', name: 'Short Fuse', type: 'bomb', course: 'desert-easy-1', time: 'day', weather: 'clear', dist: 5200, minSpeed: 100, bond: 2500, prize: 11000, need: 3, brief: 'Somebody wired your car to the speedometer. Hold it above 100 km/h until you reach the disposal team.' },
  { id: 'dust', name: 'Wall of Dust', type: 'chase', course: 'desert-medium-1', time: 'sunset', weather: 'clear', dist: 5600, wall: 'sand', wallSpeed: 36, bond: 3000, prize: 14000, need: 4, brief: 'A haboob is rolling over Red Mesa and the evacuation road is the only road. Do not let it catch you.' },
  { id: 'convoy', name: 'Break the Convoy', type: 'takedown', course: 'harbor-medium-1', time: 'night', weather: 'rain', count: 4, limit: 200, bond: 6000, prize: 18000, car: 'warlord', need: 6, brief: 'Four cartel cars are moving product through Port Kestrel. Wreck all of them. The armoured one in the garage is yours after that.' },
  { id: 'serum', name: 'White-Out', type: 'courier', course: 'mountain-medium-1', time: 'dawn', weather: 'snow', dist: 4600, limit: 190, bond: 4000, prize: 16000, need: 5, brief: 'Medical delivery over Karst Pass in heavy snow. The glass will not survive a serious crash and the clinic will not wait.' },
  { id: 'slide', name: 'Avalanche', type: 'chase', course: 'mountain-medium-2', time: 'day', weather: 'snow', dist: 5000, wall: 'snow', wallSpeed: 28, bond: 7000, prize: 24000, need: 8, brief: 'The slope above the pass has let go. Everything behind you is about to be white.' },
  { id: 'storm', name: 'Hurricane Run', type: 'courier', course: 'beach-hard-2', time: 'night', weather: 'storm', dist: 5200, limit: 200, bond: 9000, prize: 30000, need: 10, brief: 'The bridge closes when the eyewall lands. Get the hard drives out of Coral Bay first.' },
  { id: 'manhunt', name: 'Manhunt', type: 'pursuit', course: 'forest-hard-1', time: 'night', weather: 'fog', limit: 140, cops: 5, bond: 12000, prize: 38000, need: 12, brief: 'Five interceptors, narrow lanes, thick fog. Survive two minutes twenty and they call it off.' },
  { id: 'fuse2', name: 'Longer Fuse', type: 'bomb', course: 'beach-medium-2', time: 'night', weather: 'rain', dist: 6000, minSpeed: 75, bond: 14000, prize: 42000, need: 14, brief: 'Same bomber, wetter road. 75 km/h minimum on a town circuit full of traffic.' },
  { id: 'proto', name: 'Grand Theft Prototype', type: 'heist', course: 'city-hard-2', time: 'night', weather: 'rain', dist: 6200, limit: 210, cops: 3, bond: 25000, prize: 20000, car: 'wraithe', need: 16, drive: 'wraithe', brief: 'You are already in the driver’s seat of the only Halden Proto-X ever built. Get it across town in one piece and keep it. Lose it and you owe the crew.' },
];

export const TYPE_NAMES = { courier: 'Delivery', nearmiss: 'Nerve test', pursuit: 'Pursuit', bomb: 'Speed bomb', chase: 'Escape', takedown: 'Takedown', heist: 'Heist' };
export const RANKS = [[0, 'Unknown'], [2, 'Street name'], [6, 'Contender'], [12, 'Made driver'], [20, 'Headliner'], [35, 'Kingpin']];
export const rankFor = w => RANKS.filter(r => w >= r[0]).pop()[1];
