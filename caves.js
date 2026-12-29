import * as THREE from 'three';
import { caveFloor, caveGround, caves, caveWidth, grotto, noise } from './world-data.js?v=7';
import { buildCavePool } from './cave-pool.js';
import { mergeVertices } from './vendor/BufferGeometryUtils.js';

export const caveCutouts = [...caves, grotto];

export function caveCutUniforms() {
  return caveCutouts.map(cave => new THREE.Vector4(cave.x, cave.z, cave.width, caveFloor(cave, cave.z)));
}

export const caveCutGLSL = `
  float depth = entrance.y - vGround.z;
  if (depth >= -.035 && depth < 26.) {
    float t = clamp(depth / caveLength, 0., 1.);
    float width = entrance.z * (1.-.19*sin(t*6.283185)-.20*t);
    float x = (vGround.x - entrance.x) / width;
    float roof = entrance.w - max(depth,0.)*.037 + archHeight * sqrt(max(0.,1.-x*x));
    if (depth < caveLength && abs(x) < .98 && vGround.y < roof-.15) discard;
  }
`;

function weatheredMaterial(properties) {
  const material = new THREE.MeshStandardMaterial({roughness:.98,...properties});
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCavePoint;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCavePoint = (modelMatrix * vec4(position,1.)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCavePoint;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 p = vCavePoint;
        float facets = sin(p.x*5.4+p.y*7.1+p.z*6.1) * sin(p.y*7.5-p.z*2.2);
        float veins = pow(max(0.,sin(p.y*17.7+p.z*3.8+sin(p.x*2.3+p.z)*2.1)),11.);
        float grit = fract(sin(dot(floor(p*32.),vec3(31.71,16.29,113.9)))*15269.4);
        float detail = 1.-smoothstep(.016,.14,length(fwidth(p)));
        diffuseColor.rgb *= .81 + .17*facets + .18*grit*detail;
        diffuseColor.rgb += veins*.029*vec3(.87,.91,1.);
      `);
  };
  return material;
}

function quartzGeometry() {
  const vertices = [], colors = [];
  const root = new THREE.Color('#4b5062'), middle = new THREE.Color('#8a95ac'), tip = new THREE.Color('#dbe4f8');
  const sides = 6;
  const rings = [[-.045, .74], [.18, .99], [.73, .84]];
  function point(ring, side) {
    const [y, radius] = rings[ring];
    const theta = side / sides * Math.PI * 2;
    const width = radius * (.91 + .14 * noise(side, 2));
    return [Math.cos(theta) * width + y * .10, y + (ring === 2 ? .16 * noise(side, 5) : 0), Math.sin(theta) * width];
  }
  function triangle(a, b, c, tones, shade) {
    vertices.push(...a, ...b, ...c);
    for (const color of tones) colors.push(color.r * shade, color.g * shade, color.b * shade);
  }
  for (let side = 0; side < sides; side++) {
    const tones = [root, middle, tip];
    const shade = .78 + .25 * noise(side, 15);
    for (let ring = 0; ring < rings.length - 1; ring++) {
      const a = point(ring, side), b = point(ring, side + 1);
      const c = point(ring + 1, side), d = point(ring + 1, side + 1);
      triangle(a, c, b, [tones[ring], tones[ring + 1], tones[ring]], shade);
      triangle(b, c, d, [tones[ring], tones[ring + 1], tones[ring + 1]], shade);
    }
    triangle(point(2, side), [.15, 1.14, -.13], point(2, side + 1), [middle, tip, tip], shade);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  return geometry;
}

function crystalGlowTexture() {
  const size = 40;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const r = Math.min(1, Math.hypot((x + .5) / size - .5, (y + .5) / size - .5) * 2);
      const offset = (y * size + x) * 4;
      data.set([255, 255, 255, 255 * (1 - r) ** 3.4], offset);
    }
  }
  const texture = new THREE.DataTexture(data,size,size);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function crystals(cave, group, quartz, glow) {
  const clusters = [
    { depth: .49, bank: -.69, size: 1.02, hue: '#9e9ae7', light: '#a89cf2' },
    { depth: .64, bank: .72, size: .69, hue: '#7bc6bf', light: '#9de8d9' },
    { depth: .86, bank: -.66, size: .54, hue: '#a49ed6', light: '#a9a2d9' }
  ];
  clusters.forEach(({ depth, bank, size, hue, light }, cluster) => {
    const z = cave.z - cave.length * depth;
    const x = cave.x + caveWidth(cave, cave.z - z) * bank;
    const y = caveGround(cave, x, z) - .07;
    const main = new THREE.MeshStandardMaterial({
      color: hue, vertexColors: true, emissive: hue, emissiveIntensity: .24, roughness: .35, metalness: .15
    });
    for (let i = 0; i < 11; i++) {
      const angle = i * 2.39996;
      const distance = i ? .15 + .40 * noise(i, cluster + 16) : 0;
      const height = i ? size * (.20 + .65 * noise(i * .75, cluster + 5)) : size * 1.21;
      const piece = new THREE.Mesh(quartz, main);
      piece.position.set(x + Math.cos(angle) * distance, y - distance * .10, z + Math.sin(angle) * distance);
      piece.scale.set(height * .18, height, height * .16);
      piece.rotation.set(Math.sin(angle) * distance * .85, angle, -Math.cos(angle) * distance * .82);
      group.add(piece);
    }
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glow, color: light, opacity: .24, blending: THREE.AdditiveBlending, depthWrite: false
    }));
    halo.position.set(x, y + size * .70, z + .23);
    halo.scale.set(size * 2.9, size * 2.9, 1);
    group.add(halo);
    if (cluster < 2) {
      const spill = new THREE.PointLight(light, size * 6.2, 5.4, 1.55);
      spill.position.set(x * .96 + cave.x * .04, y + size * .83, z + .31);
      group.add(spill);
    }
  });
}

function tunnel(cave) {
  const positions = [], colors = [], indices = [];
  const steps = 31, sections = 26;
  const underwater = cave.floor !== undefined;
  const near = new THREE.Color(underwater ? '#5c7978' : '#85716d');
  const inside = new THREE.Color(underwater ? '#31374a' : '#3a3639');
  const floorColor = new THREE.Color(underwater ? '#56636e' : '#605953'), color = new THREE.Color();
  const ground = caveFloor(cave, cave.z);
  for (let row = 0; row <= steps; row++) {
    const depth = cave.length * row / steps - .075;
    const z = cave.z - depth;
    const centerY = caveFloor(cave, z);
    const width = caveWidth(cave,depth);
    for (let col = 0; col <= sections; col++) {
      const phi = col / sections * Math.PI;
      const wobble = 1.01 + .15 * noise(col*.39 + cave.x,depth*.38) + .057 * Math.sin(col * 2.4 + depth);
      const cap = row === steps ? .015 : 1;
      const x = cave.x + Math.cos(phi) * width * wobble * cap;
      const y = centerY - .16 + Math.sin(phi) * cave.height * wobble * cap;
      positions.push(x,y,z);
      const rough = noise(x * 1.6, z*.89 + y);
      color.copy(near).lerp(inside, THREE.MathUtils.smoothstep(depth, .2, 10.5)).multiplyScalar(.71+rough*.48);
      colors.push(color.r,color.g,color.b);
      if (row && col) {
        const a = (row-1)*(sections+1)+col-1;
        indices.push(a,a+1,a+sections+1,a+1,a+sections+2,a+sections+1);
      }
    }
  }
  const wall = new THREE.BufferGeometry();
  wall.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  wall.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  wall.setIndex(indices);
  wall.computeVertexNormals();
  const wallMaterial = weatheredMaterial({vertexColors:true,side:THREE.DoubleSide});
  const group = new THREE.Group();
  group.add(new THREE.Mesh(wall,wallMaterial));

  const floor = new THREE.PlaneGeometry(2, cave.length + 2, 28, 75).rotateX(-Math.PI*.5);
  const vertices = floor.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    const z = cave.z + vertices.getZ(i) - cave.length * .5 + .26;
    const width = caveWidth(cave,cave.z-z);
    const x = cave.x + vertices.getX(i) * width * 1.1;
    vertices.setXYZ(i,x,caveGround(cave,x,z) - .07 + (noise(x*.62,z*.43)-.5)*.125,z);
  }
  floor.computeVertexNormals();
  const base = new THREE.Mesh(floor,weatheredMaterial({color:floorColor}));
  group.add(base);

  const roughRock = new THREE.IcosahedronGeometry(1,2);
  roughRock.deleteAttribute('normal');
  roughRock.deleteAttribute('uv');
  const archStone = mergeVertices(roughRock);
  const rock = archStone.attributes.position;
  for (let i = 0; i < rock.count; i++) {
    const x = rock.getX(i), y = rock.getY(i), z = rock.getZ(i);
    const scale = .89 + noise(x * 2.1 + y * 1.7, z * 2.9) * .24;
    rock.setXYZ(i,x*scale,y*scale,z*scale);
  }
  archStone.computeVertexNormals();
  const colorsAtMouth = underwater ? ['#49686f','#71908d','#556c72','#67837e'] : ['#74615e','#85716c','#756865','#9d8279'];
  for (let i = 0; i < 13; i++) {
    const a = i / 12 * Math.PI;
    const material = weatheredMaterial({color:colorsAtMouth[i%4]});
    const stone = new THREE.Mesh(archStone,material);
    stone.position.set(cave.x + Math.cos(a)*(cave.width+.28), ground + Math.sin(a)*(cave.height+.34), cave.z-.34);
    stone.scale.set(.72 + .23 * Math.sin(i*2.49)**2,.96,.87+.31*Math.cos(i*.82)**2);
    stone.rotation.set(i*.25,a,i*.42);
    stone.castShadow = !underwater;
    group.add(stone);
  }
  const calcite = weatheredMaterial({color:'#706863'});
  for (let i = 0; i < 19; i++) {
    const z = cave.z - 4 - (i*.618033) % 1 * (cave.length - 5.5);
    const rim = caveWidth(cave,cave.z-z);
    const mineral = new THREE.Mesh(archStone,calcite);
    const side = i%2 === 1 ? 1 : -1;
    const size = .10 + .45 * noise(i,3.6);
    const x = cave.x + side * rim * (.73 + noise(i,17) * .16);
    mineral.position.set(x,caveGround(cave,x,z)-.16,z);
    mineral.scale.set(size*.73,size*1.49,size*.86);
    mineral.rotation.set(.23,i*.82,-.27*side);
    group.add(mineral);
  }
  const light = new THREE.PointLight(underwater ? '#77deda' : '#b0c1df',26,21,1.41);
  light.position.set(cave.x+.20,ground+2.65,cave.z-3.8);
  const bounce = new THREE.PointLight(underwater ? '#a78cf7' : '#9ba5be', underwater ? 21 : 9,10,1.6);
  bounce.position.set(cave.x-.96,ground+1.20,cave.z - cave.length*.68);
  group.add(light,bounce);
  return group;
}

export function buildCaves(scene, lake) {
  const quartz = quartzGeometry(), glow = crystalGlowTexture();
  const time = { value: 0 };
  const pools = caves.map(cave => {
    const group = tunnel(cave);
    crystals(cave, group, quartz, glow);
    const surface = buildCavePool(cave, group, lake, time);
    scene.add(group);
    return { cave, surface };
  });
  const submerged = tunnel(grotto);
  crystals(grotto, submerged, quartz, glow);
  const crystalSpire = new THREE.Mesh(quartz, new THREE.MeshStandardMaterial({
    color:'#87cbc5', vertexColors:true, emissive:'#416f75', emissiveIntensity:.68, roughness:.42
  }));
  for (let i=0; i<8; i++) {
    const depth=6+i*1.43, z=grotto.z-depth;
    const width=caveWidth(grotto,depth);
    const shard=crystalSpire.clone();
    shard.position.set(grotto.x+Math.sin(i*2.4)*width*.58,caveFloor(grotto,z)+grotto.height*.91,z);
    const height=.32 + noise(i,26)*.58;
    shard.scale.set(.08,height,.10);
    shard.rotation.set(.32*Math.cos(i),i,Math.PI+.31*Math.sin(i));
    submerged.add(shard);
  }
  scene.add(submerged);
  return (player, elapsed) => {
    time.value = elapsed;
    for (const { cave, surface } of pools) {
      surface.visible = player.cave === cave || Math.hypot(player.x - cave.x, player.z - cave.z) < 9;
    }
  };
}
