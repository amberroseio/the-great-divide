import * as THREE from 'three';

const TAU = Math.PI * 2;
const swatches = {
  stem: ['#465a27', '#75874a'].map(hex => new THREE.Color(hex)),
  leaf: ['#35552d', '#75854b'].map(hex => new THREE.Color(hex)),
  gold: ['#d78c12', '#ffd135', '#ffe67a'].map(hex => new THREE.Color(hex)),
  disk: ['#7f4e1e', '#cf8523', '#f3ae36'].map(hex => new THREE.Color(hex)),
  lupine: ['#343273', '#625ab2', '#a18cda'].map(hex => new THREE.Color(hex)),
  scarlet: ['#8e2e35', '#d64d3e', '#f88352'].map(hex => new THREE.Color(hex))
};

function flowerGeometry(detailed, build) {
  const positions = [];
  const colors = [];
  function face(a, b, c, ca, cb, cc) {
    positions.push(...a, ...b, ...c);
    for (const color of [ca, cb, cc]) colors.push(color.r, color.g, color.b);
  }
  function blade(x, y, z, angle, length, width, rise, curl, palette) {
    const dx = Math.cos(angle), dz = Math.sin(angle);
    const root = [x, y, z];
    const tip = [x + dx * length, y + rise, z + dz * length];
    const mid = [x + dx * length * .55, y + rise * .55 + curl, z + dz * length * .55];
    const west = [mid[0] - dz * width, mid[1] - curl * .76, mid[2] + dx * width];
    const east = [mid[0] + dz * width, mid[1] - curl * .76, mid[2] - dx * width];
    const [dark, middle, bright = middle] = palette;
    if (!detailed) {
      face(root, west, tip, dark, middle, bright);
      face(root, tip, east, dark, bright, middle);
      return;
    }
    face(root, west, mid, dark, middle, bright);
    face(root, mid, east, dark, bright, middle);
    face(west, tip, mid, middle, middle, bright);
    face(mid, tip, east, bright, middle, middle);
  }
  function petal(x, y, z, angle, length, width, rise) {
    const dx = Math.cos(angle), dz = Math.sin(angle);
    function point(t, across, up) {
      return [x + dx * length * t - dz * width * across, y + t * rise + up, z + dz * length * t + dx * width * across];
    }
    if (!detailed) {
      blade(x, y, z, angle, length, width, rise, .011, swatches.gold);
      return;
    }
    const root = point(0, 0, 0);
    const center = point(.48, 0, .022);
    const tip = point(1, 0, .008);
    const [amber, yellow, light] = swatches.gold;
    const rim = [point(.43,-.80,0),point(.77,-1,.008),point(.94,-.61,.01),
      tip,point(.94,.61,.01),point(.77,1,.008),point(.43,.80,0)];
    face(root, rim[0], center, amber, yellow, light);
    for (let i = 0; i < rim.length - 1; i++) {
      face(center, rim[i], rim[i + 1], light, yellow, yellow);
    }
    face(center, rim.at(-1), root, light, yellow, amber);
  }
  function stem(height, bend, width) {
    const segments = detailed ? 5 : 1, sides = detailed ? 5 : 3;
    function ring(t, side) {
      const angle = side * TAU / sides;
      const radius = width * (1 - t * .57);
      return [bend * t * t + Math.cos(angle) * radius, height * t, Math.sin(angle) * radius];
    }
    const [base, top] = swatches.stem;
    for (let row = 0; row < segments; row++) {
      for (let side = 0; side < sides; side++) {
        const a = ring(row/segments, side), b = ring(row/segments, side + 1);
        const c = ring((row + 1)/segments, side), d = ring((row + 1)/segments, side + 1);
        face(a, c, b, base, top, base);
        face(b, c, d, base, top, top);
      }
    }
  }
  build(blade, stem, petal);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function balsamroot(detailed) {
  return flowerGeometry(detailed, (blade, stem, petal) => {
    stem(.59, .036, .009);
    for (let i = 0; i < (detailed ? 7 : 4); i++) {
      const root = .029 + i * .018;
      blade(0, root, 0, i * 2.4, .18 + .038 * Math.sin(i * 3), .043, .10 + i * .009, .018, swatches.leaf);
    }
    const rays = detailed ? 12 : 7;
    for (let i = 0; i < rays; i++) {
      const angle = TAU * i / rays + .045 * Math.sin(i * 4.3);
      petal(.036, .585, 0, angle, .117 + .013 * Math.sin(i * 2.7), .019,
        -.013 + .023 * Math.cos(angle));
    }
    const disk = detailed ? 8 : 4;
    for (let i = 0; i < disk; i++) {
      const angle = TAU * i / disk;
      blade(.036, .605, 0, angle, .040, .014, -.013, .008, swatches.disk);
    }
  });
}

export function lupine(detailed) {
  return flowerGeometry(detailed, (blade, stem) => {
    stem(.92, .052, .009);
    for (let i = 0; i < (detailed ? 3 : 1); i++) {
      const angle = i * 2.4;
      const x = Math.cos(angle) * .115, z = Math.sin(angle) * .115;
      const y = .15 + i * .085;
      blade(0, y - .09, 0, angle, .115, .008, .09, .008, swatches.stem);
      for (let leaf = 0; leaf < (detailed ? 6 : 4); leaf++) {
        blade(x, y, z, angle - 1.45 + leaf * .58, .088 - Math.abs(leaf - 2.5) * .009,
          .012, .021, .015, swatches.leaf);
      }
    }
    const rows = detailed ? 7 : 4;
    for (let row = 0; row < rows; row++) {
      const step = row / rows;
      const y = .56 + step * .38;
      for (let i = 0; i < 4; i++) {
        const angle = i * TAU / 4 + row * 1.21;
        const length = .064 * (1 - step * .62);
        const x = .052 * (y / .92) ** 2 + Math.cos(angle) * .011, z = Math.sin(angle) * .011;
        blade(x, y, z, angle, length, .019 * (1 - step * .51), -.021, .019, swatches.lupine);
        if (detailed) blade(x, y + .014, z, angle + .14, length * .81, .017 * (1 - step * .51), .024, .015, swatches.lupine);
      }
    }
  });
}

export function paintbrush(detailed) {
  return flowerGeometry(detailed, (blade, stem) => {
    stem(.71, .031, .008);
    for (let i = 0; i < (detailed ? 8 : 4); i++) {
      blade(.022, .09 + i * .050, 0, i * 2.40, .10 - i * .005,
        .016 - i * .001, .10 - i * .004, .015, swatches.leaf);
    }
    for (let row = 0; row < (detailed ? 5 : 3); row++) {
      const y = .49 + row * (detailed ? .046 : .077);
      for (let i = 0; i < 4; i++) {
        const angle = i * TAU / 4 + row * 1.35;
        blade(.029, y, 0, angle, .072 - row * .012, .017 - row * .0022,
          .088 - row * .008, .025, swatches.scarlet);
      }
    }
  });
}
