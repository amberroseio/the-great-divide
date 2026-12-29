export const bounds = { left: -430, right: 430, north: -1080, south: 270 };
export const mapBounds = { left: -215, right: 215, north: -206, south: 166 };
export const start = { x: -7, z: 142 };
export const landmarks = [
  { id: 'moose', name: 'Moose Crossing', x: -55, z: 95, image: 'moose.jpg', note: 'The reeds open onto a shallow crossing. Look along the waterline for moose.' },
  { id: 'meadow', name: 'Paintbrush Meadow', x: -108, z: 5, image: 'meadow.jpg', note: 'Blue lupine and yellow balsamroot grow in the open grass west of the lake.' },
  { id: 'basin', name: 'Glacier Inlet', x: -31, z: -130, image: 'basin.jpg', note: 'Meltwater from the high snowfields feeds this turquoise end of the basin.' },
  { id: 'larch', name: 'Larch Point', x: 51, z: -48, image: 'larch.jpg', note: 'A stand of golden larches marks the quiet path out to the point.' }
];

export const trail = [
  [-4, 170], [-7, 142], [-19, 118], [-55, 95], [-84, 77], [-99, 44],
  [-108, 5], [-104, -34], [-91, -78], [-73, -109], [-31, -130],
  [14, -137], [63, -123], [81, -95], [80, -66], [51, -48]
];

export const coastBoundary = -630;
export const coastTrail = [
  [60,-185],[115,-217],[161,-257],[203,-300],[246,-352],[270,-407],
  [277,-471],[250,-538],[226,-605],[205,-667],[179,-717],[155,-755]
];
export const gapName = 'Fernstone Gap';
export const gapTrail = [
  [-35,-130,7],[-72,-154,24],[-91,-185,31],[-108,-225,38],
  [-132,-275,53],[-117,-327,69],[-104,-365,74],[-97,-412,72],
  [-119,-454,63],[-134,-501,48],[-120,-548,38],[-100,-598,35],
  [-83,-650,29],[-103,-709,14],[-115,-746,2]
];
export const fernHollow = { x:-111, z:-347 };
export const seaGlow = [{x:-107,z:-761},{x:152,z:-752}];

function gapProfile(z) {
  for (let i=1;i<gapTrail.length;i++) {
    const [ax,az,ay]=gapTrail[i-1], [bx,bz,by]=gapTrail[i];
    if (z>az || z<bz) continue;
    const ratio=(az-z)/(az-bz);
    const ease=ratio*ratio*(3-2*ratio);
    return { x:ax+(bx-ax)*ease, y:ay+(by-ay)*ease };
  }
  return null;
}

export function gapDistance(x,z) {
  if (x > -22 || x < -220 || z > -130 || z < -746) return Infinity;
  const profile=gapProfile(z);
  return profile ? Math.abs(profile.x-x) : Infinity;
}

export function gapCenter(z) {
  return gapProfile(z)?.x;
}

export const grotto = { id:'grotto', name:'Moonreed Grotto', x:9, z:-76, floor:-11.6, width:3.75, height:5.45, length:22 };
export const destinations = [
  { id:'grotto', name:grotto.name, x:grotto.x, z:grotto.z+2, y:-8.65 },
  { id:'gap', name:gapName, x:-72, z:-154 },
  { id:'fern', name:'Fern Hollow', ...fernHollow },
  { id:'west-cove', name:'West Tideglass Cove', x:-115, z:-746 },
  { id:'pass', name:'Saltwind Pass', x:270, z:-407 },
  { id:'bay', name:'Tideglass Bay', x:171, z:-730 },
  { id:'reef', name:'Coral Garden', x:145, z:-781, y:-6.5 }
];
export const isCoast = z => z < coastBoundary;
export const offshoreStart = -960;
export const offshoreLimit = -1060;
export const coastShore = x => -750 + Math.sin(x*.012)*22 + Math.sin(x*.037)*8 + Math.sin(x*.006+1.4)*17;
export const shoreSpots = [
  { id:'lake-fishing', kind:'fishing', name:'Willow Lake fishing bank', x:-15, z:112, reach:5.5, fish:'trout' },
  { id:'sea-fishing', kind:'fishing', name:'Tideglass fishing bank', x:182, z:coastShore(182)+4, reach:5.5, fish:'seaBass' }
];
export const reefGardens = [
  [135,-755],[152,-770],[111,-777],[175,-786],[145,-801],
  [90,-814],[188,-815],[127,-828],[210,-780],[110,-753],
  [145,-780],[153,-789],[135,-791],[162,-799],
  [-95,-799],[-126,-827],[-155,-844],[-112,-865],
  [265,-807],[294,-840],[323,-861],[278,-875]
];

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const hash = (x, y) => {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
};
export function noise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const px = x - ix, pz = z - iz;
  const a = px * px * (3 - 2 * px), b = pz * pz * (3 - 2 * pz);
  const p = hash(ix, iz) * (1 - a) + hash(ix + 1, iz) * a;
  const q = hash(ix, iz + 1) * (1 - a) + hash(ix + 1, iz + 1) * a;
  return p * (1 - b) + q * b;
}

function mountain(x, z, cx, cz, w, d, peak) {
  const a = (x - cx + (z - cz) * .21) / w;
  const b = (z - cz) / d;
  const angle = Math.atan2(b, a);
  const ridges = 1 + .15 * Math.cos(angle * 3 + cx) + .10 * Math.sin(angle * 6 + cz)
    + .055 * Math.sin(angle * 11 + cx * .4);
  const distance = Math.hypot(a, b);
  return peak * Math.max(0, 1 - distance * ridges) ** (peak > 160 ? 1.41 : 1.25);
}

const peaks = [
  [-398, -363, 154, 192, 143], [-332, -416, 180, 190, 165],
  [-270, -396, 140, 193, 177], [-224, -387, 126, 181, 150],
  [-175, -381, 153, 192, 191], [-130, -407, 127, 194, 142],
  [-86, -373, 138, 194, 183], [-52, -416, 121, 168, 189],
  [-8, -385, 151, 205, 259], [20, -369, 94, 134, 186],
  [53, -397, 154, 195, 222], [92, -424, 107, 171, 173],
  [128, -389, 143, 199, 204], [161, -414, 101, 174, 208],
  [201, -393, 137, 180, 182], [262, -371, 156, 183, 151],
  [309, -396, 161, 192, 162], [377, -337, 164, 189, 175],
  [-288, -122, 167, 179, 99], [317, -105, 194, 170, 110],
  [-375, 92, 173, 180, 82], [371, 130, 184, 185, 95]
];

function coastalHeight(x,z) {
  const shoreline = coastShore(x);
  const coastalDrop = z - shoreline;
  const offshore = Math.max(0, -coastalDrop);
  const reef = Math.exp(-(((x-145)/95)**2 + ((z+804)/52)**2));
  const outerReef = Math.max(
    Math.exp(-(((x+115)/84)**2 + ((z+833)/50)**2)),
    Math.exp(-(((x-284)/84)**2 + ((z+844)/54)**2))
  );
  const covered = Math.max(reef, outerReef);
  const seabed = -Math.min(105, offshore*(.47-covered*.35)) +
    (noise(x*.036,z*.045)-.5)*Math.min(7,offshore*.21) +
    Math.sin(x*.16+z*.07)*Math.min(1.9,offshore*.13)*covered;
  return coastalDrop > 0
    ? Math.min(33,coastalDrop*.37) + (noise(x*.032,z*.042)-.5)*Math.min(15,coastalDrop*.32)
    : seabed;
}

export function heightAt(x, z) {
  if (z <= -718) return coastalHeight(x,z);
  const lakeCenter = 7 + 12 * Math.sin(z * .025);
  const q = Math.hypot((x - lakeCenter) / 72, (z + 5) / 113) + (noise(x * .05, z * .05) - .5) * .13;
  const ripples = (noise(x * .045, z * .045) - .5) * 1.65;
  const shelf = clamp((.84 - q) / .69, 0, 1);
  const basin = shelf * shelf * (3 - 2 * shelf);
  const channel = 30 + noise(x * .033, z * .021) * 3.8 + noise(x * .11, z * .068) * 1.25;
  const valley = Math.min(18, Math.max(-5.5, (q - 1) * 16)) + ripples - basin * channel;
  const rolls = Math.max(0, Math.min(1, (q - 1.11) * 1.55)) *
    (3 + 11 * noise(x * .011, z * .011) + 3 * noise(x * .03, z * .03));
  const peninsula = 11 * Math.exp(-(((x - 65) / 30) ** 2 + ((z + 49) / 16) ** 2));
  let ridge = 0;
  for (const peak of peaks) ridge = Math.max(ridge, mountain(x, z, ...peak));
  const crags = noise(x * .053 - z * .028, z * .036);
  const gullies = 1 - Math.abs(noise(x * .124 + z * .038, z * .053) * 2 - 1);
  const exposure = clamp((ridge - 32) / 67, 0, 1);
  const rockFaces = exposure * (
    (crags - .50) * 24 +
    (gullies * gullies - .44) * 15 +
    (noise(x * .313 - z * .076, z * .24) - .50) * 5.6
  );
  const outerRidge = clamp((Math.abs(x)-365)/85,0,1) * (18+36*noise(x*.009,z*.014))
    + clamp((z-211)/90,0,1) * (15+42*noise(x*.013,z*.012));
  let land = valley + rolls + peninsula + ridge * .88 + rockFaces + outerRidge;
  if (z < -154 && z > -650 && x < -24 && x > -235) {
    const gap=gapProfile(z);
    const distance=Math.abs(x-gap.x);
    const walls=54+22*noise(z*.017,x*.016);
    const inside=clamp((distance-7)/walls,0,1);
    const blend=1-inside*inside*(3-2*inside);
    const start=clamp((-z-154)/57,0,1);
    const end=clamp((z+650)/77,0,1);
    const base=gap.y + (noise(x*.044,z*.045)-.5)*2.4 + Math.min(7,distance)*.075;
    land -= Math.max(0,land-base)*blend*start*start*(3-2*start)*end*end*(3-2*end);
  }
  if (z > -616) return land;
  const t = clamp((-z - 616)/102,0,1);
  return land + (coastalHeight(x,z)-land) * t*t*(3-2*t);
}

export const trailDistance = (x,z) => distanceToTrail(trail,x,z);
export const coastTrailDistance = (x,z) => distanceToTrail(coastTrail,x,z);

function distanceToTrail(route,x,z) {
  let nearest = Infinity;
  for (let i = 1; i < route.length; i++) {
    const [ax, az] = route[i - 1], [bx, bz] = route[i];
    const dx = bx - ax, dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1);
    nearest = Math.min(nearest, (x - ax - t * dx) ** 2 + (z - az - t * dz) ** 2);
  }
  return Math.sqrt(nearest);
}

export const lakeLevel = .12;
export const caves = [
  { name: 'West Ridge Cave', x: -55, z: -172, width: 3.15, height: 4.1, length: 19 },
  { name: 'Glacier Cave', x: 60, z: -197, width: 3.65, height: 4.55, length: 24 }
];

export function caveFloor(cave, z) {
  const base = cave.floor ?? heightAt(cave.x, cave.z + .65);
  return base - Math.max(0, cave.z - z) * .037;
}

export function cavePool(cave) {
  return {
    x: cave.x - cave.width * .22,
    z: cave.z - cave.length * .66,
    rx: cave.width * .48,
    rz: cave.length * .22
  };
}

export function caveGround(cave, x, z) {
  if (cave.floor !== undefined) return caveFloor(cave,z);
  const pool = cavePool(cave);
  const dx = (x - pool.x) / pool.rx;
  const dz = (z - pool.z) / pool.rz;
  const angle = Math.atan2(dz, dx);
  const border = 1 + .075 * Math.sin(angle * 3 + .7) + .04 * Math.cos(angle * 5);
  const edge = clamp((border - Math.hypot(dx, dz)) / .48, 0, 1);
  return caveFloor(cave, z) - .63 * edge * edge * (3 - 2 * edge);
}

export function caveWidth(cave, depth) {
  const t = clamp(depth / cave.length, 0, 1);
  return cave.width * (1 - .19 * Math.sin(t * Math.PI * 2) - .20 * t);
}

export function cavePath(current, x, z) {
  if (current) {
    const depth = current.z - z;
    if (depth < 0) return { allowed: true, cave: null };
    const inside = depth < current.length - .85 && Math.abs(x - current.x) < caveWidth(current, depth) * .87;
    return { allowed: inside, cave: current };
  }
  const next = caves.find(cave => {
    const depth = cave.z - z;
    return depth >= 0 && depth < 1.35 && Math.abs(x - cave.x) < caveWidth(cave, depth) * .86;
  });
  return { allowed: true, cave: next ?? null };
}

export function grottoOpening(x,z) {
  const depth = grotto.z - z;
  if (depth < 0 || depth > grotto.length - 1.3) return null;
  const side = (x - grotto.x) / caveWidth(grotto,depth);
  if (Math.abs(side) > .84) return null;
  const floor = caveFloor(grotto,z);
  const roof = floor + grotto.height * Math.sqrt(1 - side * side);
  return { floor, roof, depth };
}

export function swimGrotto(inside, x, z, eyeY) {
  if (z > grotto.z) return { inside:false, allowed:true };
  const passage = grottoOpening(x,z);
  if (inside) return { inside:true, allowed:Boolean(passage && eyeY > passage.floor+.23 && eyeY < passage.roof-.17) };
  const entering = passage && passage.depth < 1.3 && eyeY > passage.floor+.22 && eyeY < passage.roof-.23;
  return { inside:Boolean(entering), allowed:true };
}
