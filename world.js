import * as THREE from 'three';
import { worldHour } from './daylight.js?v=2';
import { buildNightLife } from './night-life.js';
import { buildWolves } from './wolves.js';
import { buildCoast } from './coast.js?v=3';
import { displayInfo } from './graphics.js';
import { buildCamp } from './camp-scene.js?v=4';
import { campHeight } from './camp-ground.js';
import { survival } from './survival.js?v=4';
import { buildCaves, caveCutUniforms, caveCutGLSL, caveCutouts } from './caves.js?v=5';
import { buildLakeLife } from './lake-life.js?v=10';
import { butterflies, seeds } from './atmosphere.js';
import { balsamroot, lupine, paintbrush } from './flowers.js?v=3';
import { GLTFLoader } from './vendor/GLTFLoader.js';
import { Reflector } from './vendor/Reflector.js';
import { mergeVertices } from './vendor/BufferGeometryUtils.js';
import { bounds, start, landmarks, heightAt, noise, trailDistance, coastTrailDistance, gapDistance, gapCenter, coastShore, lakeLevel, isCoast, caveGround } from './world-data.js?v=8';

const { left, right, north, south } = bounds;
const waterLevel = lakeLevel;
const surfaceNoiseGLSL = `
      float pebble(vec3 p) {
        p = fract(p * .3183099 + vec3(.1031,.11369,.13787));
        p *= 17.;
        return fract(p.x*p.y*p.z*(p.x+p.y+p.z));
      }
      float surfaceNoise(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        f = f * f * (3. - 2. * f);
        return mix(mix(mix(pebble(i),pebble(i+vec3(1,0,0)),f.x),
                       mix(pebble(i+vec3(0,1,0)),pebble(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(pebble(i+vec3(0,0,1)),pebble(i+vec3(1,0,1)),f.x),
                       mix(pebble(i+vec3(0,1,1)),pebble(i+vec3(1,1,1)),f.x),f.y),f.z);
      }
`;
const groundMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
const groundTime = { value: 0 };
const waterLight = { value: 0 };
groundMaterial.onBeforeCompile = shader => {
  shader.uniforms.wetTime = groundTime;
  shader.uniforms.waterLight = waterLight;
  shader.uniforms.caveMouths = { value: caveCutUniforms() };
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vGround;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = position;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
      varying vec3 vGround;
      uniform float wetTime, waterLight;
      uniform vec4 caveMouths[${caveCutouts.length}];
      ${surfaceNoiseGLSL}
      void cutCave(vec4 entrance, float caveLength, float archHeight) {
        ${caveCutGLSL}
      }
    `)
    .replace('#include <color_fragment>', `#include <color_fragment>
      float detailStrength = 1. - smoothstep(.03,.48,length(fwidth(vGround)));
      float grit = surfaceNoise(vGround * 8.3) - .5;
      float patches = surfaceNoise(vGround * vec3(1.8,2.9,1.8)) - .5;
      diffuseColor.rgb *= 1. + grit * detailStrength * .34 + patches * .22;
      if (waterLight > 0. && vGround.y < .116 && (vGround.z < -630. || (abs(vGround.x - 7.) < 87. && abs(vGround.z + 5.) < 122.))) {
        vec2 p = vGround.xz + vGround.y * vec2(.30, -.18);
        float t = wetTime * .74;
        vec2 warp = sin(p.yx * .77 + vec2(t, -t)) * .83;
        vec2 q = p + warp;
        float a = sin(q.x * 1.46 + q.y * .58 + t);
        float b = sin(q.y * 1.82 - q.x * .63 - t * .73);
        float c = sin(q.x * 1.33 - q.y * 1.11 + t * .83);
        float light = pow(max(0., 1. - abs(a + b * .54 + c * .44)), 5.);
        float falloff = exp(vGround.y * .075) * (1. - smoothstep(.15, 1.45, length(fwidth(vGround))));
        diffuseColor.rgb *= .93 + light * falloff * waterLight;
        diffuseColor.rgb += vec3(.085,.17,.14) * light * falloff * waterLight;
      }
      ${caveCutouts.map((cave, i) => `cutCave(caveMouths[${i}], ${cave.length.toFixed(2)}, ${cave.height.toFixed(2)});`).join('\n')}
    `);
};
const matte = new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true });
const dummy = new THREE.Object3D();
const color = new THREE.Color();
const colorOf = hex => new THREE.Color(hex);
const mix = THREE.MathUtils.lerp;
let seed = 84517;
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}

const meadow = landmarks.find(landmark => landmark.id === 'meadow');

function meadowCover(x, z) {
  const edge = Math.hypot((x - meadow.x + 3) / 37, (z - meadow.z) / 48);
  return 1 - THREE.MathUtils.smoothstep(edge + (noise(x * .095, z * .095) - .5) * .25, .66, 1.10);
}

function terrain(from, to, segments, west=left, east=right, columns=430) {
  const geometry = new THREE.PlaneGeometry(east - west, to - from, columns, segments);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate((west + east) / 2, 0, (from + to) / 2);
  const position = geometry.attributes.position;
  const colors = new Float32Array(position.count * 3);
  const grass = colorOf('#6a7941'), dry = colorOf('#a59a59'), dark = colorOf('#344836');
  const roseStone = colorOf('#bb727f'), amberStone = colorOf('#e79c70');
  const shade = colorOf('#5b6693'), snow = colorOf('#e8d6d7');
  const meadowGreen = colorOf('#55783a'), meadowShade = colorOf('#426431');
  const fieldColor = new THREE.Color();
  const bank = colorOf('#a49368'), dirt = colorOf('#9f805d'), deep = colorOf('#556970');
  const sand = colorOf('#b1a98b'), lakeSilt = colorOf('#8b876c');
  const beach = colorOf('#c2ad87'), shingle = colorOf('#7f8277');
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), z = position.getZ(i);
    const y = heightAt(x, z);
    position.setY(i, y);
    const broad = noise(x * .023, z * .023);
    const detail = noise(x * .28, z * .28);
    color.copy(grass).lerp(dry, broad).lerp(dark, Math.max(0, .72 - broad) * .9);
    if (y < 3.5) color.lerp(bank, THREE.MathUtils.clamp((3.5 - y) / 3.5, 0, 1));
    if (z < -690 && y >= 0) {
      const distance = z-coastShore(x);
      const beachCover = 1-THREE.MathUtils.smoothstep(distance,6+broad*8,27+broad*15);
      const gravel = THREE.MathUtils.smoothstep(detail+broad*.4,.42,.94);
      color.lerp(fieldColor.copy(beach).lerp(shingle,gravel*.68),beachCover);
    }
    if (y < 0) {
      const depth = THREE.MathUtils.smoothstep(-y, 5, 33);
      const deposit = noise(x*.10 + 17,z*.093);
      color.copy(sand).lerp(lakeSilt, deposit * .88)
        .lerp(deep, depth * (.45 + broad * .41));
    }
    if (y >= 0 && y < 55) {
      const cover = meadowCover(x, z);
      if (cover > 0) color.lerp(fieldColor.copy(meadowGreen).lerp(meadowShade, detail * .63), cover * .91);
      const path = trailDistance(x, z) + detail * mix(1.7, .22, cover);
      const trackWidth = mix(4, 1.46, cover);
      if (path < trackWidth) color.lerp(dirt, (1 - path / trackWidth) * .89);
    }
    if (y > 43) {
      const dx = heightAt(x + 1.5, z) - y;
      const dz = heightAt(x, z + 1.5) - y;
      const steepness = Math.abs(dx) + Math.abs(dz);
      const facing = .46 + .23 * dx - .155 * dz + (broad - .5) * .34;
      const alpine = THREE.MathUtils.smoothstep(y, 52, 163);
      const glow = THREE.MathUtils.smoothstep(facing + alpine * .31, .13, .91);
      const sunlit = roseStone.clone().lerp(amberStone, alpine * (.47 + broad * .4));
      const strata = .92 + .13 * Math.sin(y * .53 + x * .23 + z * .19 + broad * 6);
      const rockColor = shade.clone().lerp(sunlit, glow).multiplyScalar(strata);
      color.lerp(rockColor, THREE.MathUtils.clamp((y - 43) / 65 + steepness * .055, 0, 1));
      const snowField = noise(x * .081 + z * .035, z * .083 - x * .022);
      const snowCover = THREE.MathUtils.smoothstep(y + snowField * 54 - steepness * 15, 173, 201);
      color.lerp(snow, snowCover * (.68 + .22 * glow));
    }
    if (z < -161 && z > -752 && x > 34 && x < 303 && y > 1) {
      const path = coastTrailDistance(x,z) + detail*.6;
      if (path < 2.6) color.lerp(dirt,(1-path/2.6)*.86);
    }
    const throughGap=gapDistance(x,z)+detail*1.1;
    if (throughGap<5 && y>0 && z < -146) {
      const track=1-THREE.MathUtils.smoothstep(throughGap,1.3,4.7);
      color.lerp(dirt,track*.78);
    }
    color.multiplyScalar(.78 + .33 * detail).toArray(colors, 3 * i);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const ground = new THREE.Mesh(geometry, groundMaterial);
  ground.receiveShadow = true;
  ground.castShadow = true;
  return ground;
}

function sky() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: colorOf('#72bce9') },
      horizon: { value: colorOf('#f6c584') },
      blush: { value: colorOf('#eca2ad') },
      cloud: { value: colorOf('#f7b5bd') },
      glow: { value: colorOf('#ffd27b') },
      haze: { value: 0 },
      darkness: { value: 0 },
      sunDirection: { value: new THREE.Vector3(-.44, .175, .88).normalize() }
    },
    vertexShader: `
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }
    `,
    fragmentShader: `
      uniform vec3 top, horizon, blush, cloud, glow, sunDirection;
      uniform float haze, darkness;
      varying vec3 vDirection;
      float rand(vec2 p) { return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453123); }
      float n(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(rand(i),rand(i+vec2(1.,0.)),f.x),mix(rand(i+vec2(0.,1.)),rand(i+1.),f.x),f.y);
      }
      void main() {
        vec3 v = normalize(vDirection);
        float elevation = max(v.y, 0.);
        vec3 c = mix(horizon, blush, smoothstep(-.035,.16,v.y));
        c = mix(c, top, smoothstep(.075,.46,elevation));
        float sunlight = max(dot(v, sunDirection), 0.);
        float light = max(dot(v,normalize(vec3(sunDirection.x,.14,sunDirection.z))),0.);
        c = mix(c, glow, pow(light,12.) * .34);
        vec2 p = v.xz * (3.8 / (max(.05,v.y) + .38)) + vec2(-5.,9.3);
        float billows = n(p)*.55 + n(p*2.21)*.24 + n(p*4.56)*.13 + n(p*10.8)*.06;
        float coverage = smoothstep(.52,.72,billows) * smoothstep(.01,.15,v.y);
        vec3 litCloud = mix(cloud, glow, pow(light,8.)*.65);
        c = mix(c, litCloud, coverage * .73);

        float arc = acos(clamp(dot(v, -sunDirection), -1., 1.));
        float band = (arc - .707) / .032;
        vec3 prismatic = mix(vec3(.44,.56,.88), vec3(.49,.75,.59), smoothstep(.11,.50,band));
        prismatic = mix(prismatic, vec3(1.,.82,.50), smoothstep(.38,.73,band));
        prismatic = mix(prismatic, vec3(1.,.53,.43), smoothstep(.69,.98,band));
        float bow = smoothstep(-.08,.24,band) * (1. - smoothstep(.71,1.14,band));
        float rain = smoothstep(.22,.72, n(v.xz * 4.1 + vec2(5.7, 1.9)));
        float strength = (.145 + haze * .098) * (.45 + rain * .55);
        c = mix(c, prismatic, bow * strength * (1.-darkness) * smoothstep(.05,.35,v.y) * (1. - coverage * .76));
        c = mix(c, mix(blush, horizon, .42), haze * .26 * (1. - smoothstep(.06,.53,v.y)));
        c += glow * (pow(sunlight, 1700.) * 1.13 + pow(sunlight, 55.) * .13 + pow(light, 40.) * .035) * (1.-darkness);
        vec2 starGrid = vec2(atan(v.z,v.x)*120., v.y*220.);
        vec2 cell = floor(starGrid);
        float star = (1.-smoothstep(.025,.16,length(fract(starGrid)-vec2(.3+.4*rand(cell+8.),.3+.4*rand(cell-11.)))));
        c += vec3(.63,.76,1.) * star * step(.978,rand(cell)) * darkness * (1.-coverage*.86) * smoothstep(.06,.27,v.y);
        float moon = max(0., dot(v,normalize(vec3(.45,.39,-.71))));
        c += vec3(.60,.71,.90) * (smoothstep(.99987,.99992,moon)*.76 + pow(moon,420.)*.13) * darkness * (1.-coverage*.66);
        gl_FragColor = vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1850, 30, 16), material);
  mesh.renderOrder = -5;
  return mesh;
}

function shoreline() {
  const width = 160, height = 216;
  const depth = new Uint8Array(width * height);
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      const x = 7 + (i / (width - 1) - .5) * 177;
      const z = -5 + (j / (height - 1) - .5) * 245;
      depth[j * width + i] = Math.round(255 * THREE.MathUtils.clamp((waterLevel - heightAt(x, z)) / 5.7, 0, 1));
    }
  }
  const texture = new THREE.DataTexture(depth, width, height, THREE.RedFormat);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function water(quality) {
  const shader = {
    ...Reflector.ReflectorShader,
    uniforms: {
      ...Reflector.ReflectorShader.uniforms,
      time: { value: 0 },
      haze: { value: 0 },
      light: { value: 1 },
      sunDirection: { value: new THREE.Vector3() },
      tint: { value: colorOf('#246367') },
      shallow: { value: colorOf('#64998c') },
      lakeDepth: { value: shoreline() }
    },
    vertexShader: Reflector.ReflectorShader.vertexShader
      .replace('varying vec4 vUv;', 'varying vec4 vUv; varying vec3 worldPoint;')
      .replace('vUv =', 'worldPoint = (modelMatrix * vec4(position, 1.0)).xyz; vUv ='),
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform float time, haze, light;
      uniform vec3 sunDirection;
      uniform vec3 tint, shallow;
      uniform sampler2D lakeDepth;
      varying vec4 vUv;
      varying vec3 worldPoint;
      void main() {
        vec3 eye = normalize(cameraPosition - worldPoint);
        float grazing = pow(1. - max(eye.y,0.), 2.5);
        vec2 p = worldPoint.xz;
        float d = texture2D(lakeDepth, (p - vec2(7.,-5.)) / vec2(177.,245.) + .5).r;
        float crest = sin(p.y * 2.1 + p.x * .18 - time * 1.24);
        vec2 ripple = vec2(sin(p.x*.47 + p.y*.74 + time*.84) + crest*.44,
          sin(p.y*.91 + p.x*.31 + time*1.05) + crest*.37);
        vec2 uv = vUv.xy / vUv.w + ripple * (.00034 + grazing*.00075);
        vec3 reflected = texture2D(tDiffuse, clamp(uv, .001, .999)).rgb;
        vec3 body = mix(shallow, tint, smoothstep(0., .65, d)) * (.22 + .78 * light);
        vec3 waterColor = mix(body, reflected, (.28 + .60 * grazing) * smoothstep(-.035,.23,d));
        vec3 normal = normalize(vec3(ripple.x*.025, 1., ripple.y*.019));
        float specular = pow(max(dot(normalize(eye + sunDirection), normal), 0.), 140.);
        waterColor += vec3(1.,.79,.53) * specular * (.23 + grazing*.28) * light;
        waterColor += shallow * max(0., crest) * .035 * light;
        float stream = sin(p.y*.065 - time*.18 + sin(p.x*.072 + time*.085)*.85);
        float veil = smoothstep(8.,145.,distance(cameraPosition,worldPoint)) * haze * (.81 + stream*.19);
        waterColor = mix(waterColor, vec3(.53,.49,.54), veil * .48 * light);
        gl_FragColor = vec4(waterColor, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  };
  const mesh = new Reflector(new THREE.PlaneGeometry(177, 245), {
    textureWidth: quality.reflection[0], textureHeight: quality.reflection[1], clipBias: .0007, multisample: 0, shader
  });
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(7, waterLevel, -5);
  let lastPaint = -Infinity;
  let interval = quality.interval;
  const drawReflection = mesh.onBeforeRender;
  mesh.onBeforeRender = function (renderer, scene, camera) {
    const now = performance.now();
    if (now - lastPaint < interval) return;
    lastPaint = now;
    drawReflection.call(this, renderer, scene, camera);
  };
  function setQuality(settings) {
    const target = mesh.getRenderTarget();
    const [width, height] = settings.reflection;
    interval = settings.interval;
    if (width !== target.width || height !== target.height) {
      target.setSize(width, height);
      lastPaint = -Infinity;
    }
  }
  return { mesh, setQuality };
}

function instances(scene, geometry, rows, material = matte, castShadow = true) {
  if (!rows.length) return;
  const mesh = new THREE.InstancedMesh(geometry, material, rows.length);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  rows.forEach(({ x, y, z, sx, sy, sz, yaw, hex }, index) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
    mesh.setColorAt(index, color.set(hex));
  });
  scene.add(mesh);
  return mesh;
}

function vegetationTiles(scene, geometry, rows, material) {
  const width = 36;
  const tiles = new Map();
  rows.forEach((row, i) => {
    const x = Math.floor(row.x / width), z = Math.floor(row.z / width);
    const key = x + ',' + z;
    if (!tiles.has(key)) tiles.set(key, { x: (x+.5)*width, z: (z+.5)*width, rows: [] });
    tiles.get(key).rows.push({ row, rank: Math.imul(i+1, 0x9e3779b1) >>> 0 });
  });
  const batches = Array.from(tiles.values(), tile => {
    tile.rows.sort((a,b)=>a.rank-b.rank);
    const mesh = instances(scene, geometry, tile.rows.map(item=>item.row), material, false);
    mesh.computeBoundingSphere();
    return { x:tile.x, z:tile.z, mesh, size:mesh.count };
  });
  return (player, density) => {
    for (const { x, z, mesh, size } of batches) {
      // Fade density by distance so the player's immediate surroundings stay full.
      const distant = THREE.MathUtils.smoothstep(Math.hypot(x-player.x,z-player.z), 40, 105);
      mesh.count = Math.round(size * mix(1, density, distant));
    }
  };
}

function treeCards() {
  const positions = [], uv = [], indices = [];
  for (const angle of [0, Math.PI / 3, 2 * Math.PI / 3]) {
    const start = positions.length / 3;
    for (let row = 0; row <= 6; row++) {
      const y = row / 6;
      for (const side of [-1, 1]) {
        positions.push(Math.cos(angle) * side * .34, y, Math.sin(angle) * side * .34);
        uv.push((side + 1) / 2, y);
      }
      if (row) {
        const i = start + (row - 1) * 2;
        indices.push(i, i+1, i+2, i+2, i+1, i+3);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function treeMaterial(texture, wind) {
  const material = new THREE.MeshLambertMaterial({
    map: texture, alphaTest: .56, side: THREE.DoubleSide,
    emissive: '#5f5b50', emissiveMap: texture, emissiveIntensity: .46
  });
  material.onBeforeCompile = shader => {
    shader.uniforms.canopyTime = wind;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float canopyTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 root = instanceMatrix[3].xyz;
        float sway = sin(canopyTime * 1.36 + root.x * .081 + root.z * .106);
        float upper = position.y * position.y;
        transformed.x += sway * upper * .022 + sin(canopyTime * 2.9 + position.x * 7.2) * upper * .007;
        transformed.z += sway * upper * .011;
      `);
  };
  return material;
}

function stoneShape(detail, variation) {
  const base = new THREE.IcosahedronGeometry(1, detail);
  base.deleteAttribute('normal');
  base.deleteAttribute('uv');
  const geometry = mergeVertices(base);
  base.dispose();
  const vertices = geometry.attributes.position;
  const rounded = value => Math.sign(value) * Math.abs(value) ** .88;
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
    const cut = noise(x * 1.65 + variation, z * 1.65 + y * 1.25) - .5;
    const weathering = noise(y * 3.3 + z * 2.6, x * 3.7 + variation) - .5;
    const radius = 1 + cut * .24 + weathering * .08;
    vertices.setXYZ(i,
      rounded(x) * radius + y * .11 * Math.cos(variation),
      rounded(y) * radius + .11 * (x * z + x * Math.sin(variation)),
      rounded(z) * radius + y * .095
    );
  }
  geometry.computeVertexNormals();
  return geometry;
}

function stoneMaterial() {
  const material = new THREE.MeshStandardMaterial({ roughness: .93 });
  material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec3 vStone;
        varying vec3 vStonePoint;
      `)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vStone = position;
        vStonePoint = (modelMatrix * instanceMatrix * vec4(position, 1.)).xyz;
      `);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vStone;
        varying vec3 vStonePoint;
        ${surfaceNoiseGLSL}
      `)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 p = vStonePoint;
        float coarse = surfaceNoise(p * 2.7);
        float speckle = surfaceNoise(p * 31.);
        float grainVisibility = 1. - smoothstep(.009,.058,length(fwidth(p)));
        float layering = sin((vStone.y + vStone.x*.19 + vStone.z*.13) * 23. + coarse * 3.);
        float seam = smoothstep(.91,1.,layering) * smoothstep(.42,.74,coarse);
        diffuseColor.rgb *= .8 + coarse*.34 + (speckle-.5)*.42*grainVisibility;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.27, seam * .48);
        float lichen = smoothstep(.56,.77,surfaceNoise(p * 3.9) * .72 + coarse * .28);
        float exposure = smoothstep(-.42,.52,vStone.y);
        vec3 lichenColor = mix(vec3(.18,.20,.128), vec3(.28,.26,.153), speckle);
        diffuseColor.rgb = mix(diffuseColor.rgb, lichenColor, lichen * exposure * .58);
      `);
  };
  return material;
}

function forest(scene, spruce, larch) {
  const conifers = [], larches = [];
  const pebbles = [], rocks = [], boulders = [];
  const greens = ['#fff4e2', '#e0efd7', '#f5eedc', '#f9f3ce', '#dce8e3', '#e1ede2'];
  const golds = ['#fff3d3', '#fff4e3', '#e7dfd5'];
  const slate = ['#77786f', '#8a8782', '#676963', '#a09182'];
  function addTree(x, z, h, gold) {
    const y = heightAt(x, z);
    const yaw = random() * Math.PI * 2;
    const palette = gold ? golds : greens;
    const hex = palette[Math.floor(random() * palette.length)];
    const width = h * (.84 + random() * .40);
    const trees = gold ? larches : conifers;
    trees.push({ x, y: y - .12, z, sx: width, sy: h, sz: width, yaw, hex });
  }
  for (let i = 0; i < 11000; i++) {
    const x = mix(left + 12, right - 12, random()), z = mix(north + 16, south - 5, random());
    const y = heightAt(x, z);
    const clearing = x > -39 && x < -14 && z > 132 && z < 167;
    const gap=z < -145 && x < -35 ? gapDistance(x,z) : Infinity;
    if (gap > 6 && y > .8 && y < 100 && trailDistance(x, z) > 6 && Math.hypot(x + 110, (z - 6) * .8) > 35 &&
        noise(x * .03, z * .03) + random() * .35 > .68 &&
        Math.hypot(x - start.x, z - start.z) > 12) {
      const height = mix(3.5, 10.5, random()) * (y > 60 ? .7 : 1);
      const gold = random() < .08;
      if (!clearing) addTree(x, z, height, gold);
      else { random(); random(); random(); }
    }
    if (gap > 4 && i < 1900 && y > -.2 && y < 124 && trailDistance(x, z) > 3) {
      const size = .18 + random() ** 3 * 3.5;
      const visibleSize = clearing || Math.hypot(x - start.x, z - start.z) < 8 ? Math.min(.46, size) : size;
      const batch = visibleSize < .48 ? pebbles : visibleSize < 1.65 ? rocks : boulders;
      batch.push({
        x, y: y + visibleSize * .13, z,
        sx: visibleSize, sy: visibleSize * (.45 + random() * .5), sz: visibleSize * (.8 + random() * .6),
        yaw: random() * 6.3, hex: slate[i % slate.length]
      });
    }
  }
  for (const [x, z, h] of [[43,-46,8],[52,-56,11],[58,-53,8],[48,-51,9],[56,-40,6],[64,-57,7],[64,-42,5],[-22,132,7],[14,125,7],[22,130,8],[-40,109,7],[23,118,6]]) {
    addTree(x, z, h, z < 0);
  }
  for (let i=0; i<156; i++) {
    const z=-193-i*2.75;
    const side=i%2 ? -1 : 1;
    const x=gapCenter(z)+side*(8+noise(i*.27,20)*22);
    const y=heightAt(x,z);
    if (y>95 || noise(i*.7,33)<.31) continue;
    addTree(x,z,2.8+noise(i,2)*5.5,i%8===0);
  }
  const sway = { value: 0 };
  const cards = treeCards();
  instances(scene, cards, conifers, treeMaterial(spruce, sway));
  instances(scene, cards, larches, treeMaterial(larch, sway));
  const stone = stoneMaterial();
  instances(scene, stoneShape(2, 3.7), pebbles, stone);
  instances(scene, stoneShape(3, 11.9), rocks, stone);
  instances(scene, stoneShape(5, 7.4), boulders, stone);
  return sway;
}

function plume() {
  const points = [];
  const colors = [];
  const stalk = [colorOf('#899458'), colorOf('#b4ae72')];
  const seeds = [colorOf('#dacc9d'), colorOf('#ac905b'), colorOf('#f0dfb2')];
  function blade(start, finish, width, shade) {
    const [x1, y1, z1] = start, [x2, y2, z2] = finish;
    const offset = Math.abs(z2 - z1) > Math.abs(x2 - x1) ? [width, 0, 0] : [0, 0, width];
    points.push(x1 - offset[0], y1, z1 - offset[2], x1 + offset[0], y1, z1 + offset[2], x2, y2, z2);
    for (let i = 0; i < 3; i++) colors.push(shade.r, shade.g, shade.b);
  }
  for (let stem = 0; stem < 5; stem++) {
    const angle = stem * 2.4;
    const dx = Math.cos(angle), dz = Math.sin(angle);
    const height = .78 + random() * .52;
    const tip = y => [dx * (.05 + .30 * y * y), y * height, dz * (.05 + .30 * y * y)];
    for (let i = 0; i < 7; i++) {
      const t = i / 7;
      blade(tip(t), tip(t + 1 / 7), .015 - t * .011, stalk[i % stalk.length]);
      if (i > 0 && i < 4) {
        const [x, y, z] = tip(t);
        blade([x, y, z], [x + dx * .28, y + .17, z + dz * .26], .029, stalk[0]);
      }
    }
    for (let i = 0; i < 26; i++) {
      const t = i / 26;
      const [x, y, z] = tip(.79 + t * .21);
      const reach = (.021 + Math.sin(Math.PI * t) * .067) * (1 - t * .67);
      const a = i * 2.39996 + angle;
      const end = [x + Math.cos(a) * reach, y + .055 + random() * .042, z + Math.sin(a) * reach];
      const shade = seeds[i % seeds.length];
      blade([x, y, z], end, .011 * (1 - t * .52), shade);
      for (let hair = 0; hair < 3; hair++) {
        const p = .45 + hair * .16;
        const mid = [mix(x, end[0], p), mix(y, end[1], p), mix(z, end[2], p)];
        blade(mid, [mid[0] + Math.cos(a + hair) * .027, mid[1] + .031, mid[2] + Math.sin(a + hair) * .027], .0035, shade);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

const flowerModels = [balsamroot, lupine, paintbrush];
const flowerTints = ['#fff4db', '#f6efe8', '#ffffff', '#eee7eb'];

function flowerSpecies(x, z) {
  const species = noise(x * .14 + 24, z * .14 - 15) * .78 + random() * .22;
  return species < .60 ? 0 : species < .76 ? 1 : 2;
}

function plantMeadow(scene, material, scattered, understory) {
  const tiles = new Map();
  const tileSize = 8;
  const spacing = .35;
  for (let row = -135; row <= 135; row++) {
    for (let col = -105; col <= 105; col++) {
      const x = meadow.x + (col + random() * .85) * spacing;
      const z = meadow.z + (row + random() * .85) * spacing;
      const cover = meadowCover(x, z);
      if (cover < .025) continue;
      const path = trailDistance(x, z);
      const shoulder = .60 + noise(x * .23, z * .24) * .27;
      if (path < shoulder) continue;
      const patch = noise(x * .14, z * .14) * .68 + noise(x * .43, z * .43) * .32;
      const density = THREE.MathUtils.smoothstep(patch, .26, .64);
      const alongTrail = (1 - THREE.MathUtils.smoothstep(path, 2, 17)) * .46;
      const y = heightAt(x, z);
      if (y < 1 || y > 38) continue;

      if ((row + col) % 3 === 0 && random() < cover * .91) {
        const h = mix(.25, .56, random());
        understory.push({ x, y: y - .06, z, sx: h * 1.05, sy: h, sz: h * 1.05,
          yaw: random() * 6.3, hex: patch > .48 ? '#769448' : '#536f39' });
      }
      if (random() > cover * Math.min(.96, .08 + density * .77 + alongTrail)) continue;

      const tileX = Math.floor(x / tileSize), tileZ = Math.floor(z / tileSize);
      const key = `${tileX},${tileZ}`;
      let tile = tiles.get(key);
      if (!tile) {
        const centerX = (tileX + .5) * tileSize, centerZ = (tileZ + .5) * tileSize;
        tile = { x: centerX, y: heightAt(centerX, centerZ), z: centerZ, beds: [[], [], []] };
        tiles.set(key, tile);
      }
      const size = mix(.69, 1.47, random());
      tile.beds[flowerSpecies(x, z)].push({
        x: x - tile.x, y: y - tile.y - .065, z: z - tile.z,
        sx: size * 1.19, sy: size * mix(.69, 1.16, random()), sz: size * 1.19,
        yaw: random() * 6.3, hex: flowerTints[(col + row + 500) % flowerTints.length]
      });
    }
  }

  const close = flowerModels.map(model => model(true));
  const distant = flowerModels.map(model => model(false));
  scattered.forEach((bed, i) => instances(scene, close[i], bed, material, false));
  const patches = [];
  for (const tile of tiles.values()) {
    const lod = new THREE.LOD();
    lod.position.set(tile.x, tile.y, tile.z);
    const nearGroup = new THREE.Group(), farGroup = new THREE.Group();
    tile.beds.forEach((bed, i) => {
      instances(nearGroup, close[i], bed, material, false);
      const shuffled = bed.map((row,index)=>({ row, rank:Math.imul(index+1,0x9e3779b1)>>>0 }))
        .sort((a,b)=>a.rank-b.rank).map(entry=>entry.row);
      const mesh = instances(farGroup, distant[i], shuffled, material, false);
      if (mesh) {
        mesh.computeBoundingSphere();
        patches.push({ tile, mesh, size:mesh.count, lod });
      }
    });
    lod.addLevel(nearGroup, 0);
    lod.addLevel(farGroup, 13, .12);
    scene.add(lod);
  }
  return (player, detail, density) => {
    for (const { tile, mesh, size, lod } of patches) {
      if (lod.levels[1].distance !== detail) lod.levels[1].distance = detail;
      const distant = THREE.MathUtils.smoothstep(Math.hypot(tile.x-player.x,tile.z-player.z), 19, 57);
      mesh.count = Math.round(size * mix(1, density, distant));
    }
  };
}

function brush(scene) {
  const grassRows = [], scattered = [[], [], []], plumes = [];
  const grass = ['#a4a052', '#7d8a49', '#617947', '#918746', '#626a37'];
  for (let i = 0; i < 35500; i++) {
    let x, z;
    if (i < 9300) {
      x = mix(-150, -75, random());
      z = mix(-56, 50, random());
    } else if (i < 18000) {
      x = mix(-102, 108, random());
      z = mix(60, 170, random());
    } else {
      x = mix(-200, 195, random());
      z = mix(-181, 210, random());
    }
    const y = heightAt(x, z);
    if (y < -.22 || y > 56 || trailDistance(x, z) < 2.8 + random() || noise(x * .19, z * .19) < .26) continue;
    const h = .13 + random() ** 1.4 * (y < 2 ? 1.45 : .68);
    const yaw = random() * 6.3;
    grassRows.push({ x, y, z, sx: h * .69, sy: h, sz: h * .69, yaw, hex: grass[i % grass.length] });
    if (i >= 9300 && y > .5 && meadowCover(x, z) < .22 && random() < .065) {
      const size = .44 + random() * .51;
      scattered[flowerSpecies(x, z)].push({
        x, y: y - .04, z, sx: size, sy: size, sz: size,
        yaw, hex: flowerTints[i % flowerTints.length]
      });
    }
  }
  for (let i = 0; i < 4500 && plumes.length < 580; i++) {
    const x = mix(-110, 110, random()), z = mix(-129, 131, random());
    const y = heightAt(x, z);
    if (y < -.18 || y > 2.4 || trailDistance(x, z) < 2.1 || noise(x * .1, z * .1) < .39) continue;
    const size = .53 + random() * .67;
    plumes.push({ x, y, z, sx: size, sy: size, sz: size, yaw: random() * 6.3, hex: '#ffffff' });
  }
  for (const [x, z] of [[-10,132],[-11,131],[-9,133],[.1,136],[1.3,135],[-12,136],[-12.8,136]]) {
    plumes.push({ x, y: heightAt(x, z), z, sx: .9, sy: 1.03, sz: .9, yaw: random() * 6.3, hex: '#ffffff' });
  }
  const blades = new THREE.BufferGeometry();
  blades.setAttribute('position', new THREE.Float32BufferAttribute([
    -.12,0,0, .12,0,0, .15,1,.04, -.34,0,.19, -.14,0,.19, -.41,.69,-.04,
    .19,0,-.11, .32,0,-.11, .47,.77,.14, 0,0,-.27, .02,0,-.10, .15,.87,-.29,
    0,0,.06, .05,0,.20, .17,.71,.46
  ], 3));
  blades.computeVertexNormals();
  const grassMaterial = matte.clone();
  grassMaterial.side = THREE.DoubleSide;
  const wind = { value: 0 };
  grassMaterial.onBeforeCompile = shader => {
    shader.uniforms.windTime = wind;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float windTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 meadow = instanceMatrix[3].xyz;
        float wave = sin(windTime * 2.2 + meadow.x * .11 + meadow.z * .15) + sin(windTime * .94 + meadow.x * .069 - meadow.z * .057) * .58;
        transformed.x += (.15 + wave * .17) * position.y * position.y;
        transformed.z += .11 * sin(windTime * 1.6 + meadow.z * .4) * position.y;
      `);
  };
  const featherMaterial = grassMaterial.clone();
  featherMaterial.vertexColors = true;
  featherMaterial.onBeforeCompile = grassMaterial.onBeforeCompile;
  const flowers = plantMeadow(scene, featherMaterial, scattered, grassRows);
  const bladesAt = vegetationTiles(scene, blades, grassRows, grassMaterial);
  const plumesAt = vegetationTiles(scene, plume(), plumes, featherMaterial);
  return { wind, adjust(player, quality) {
    flowers(player, quality.detail, quality.flowers);
    bladesAt(player, quality.grass);
    plumesAt(player, quality.grass);
  } };
}

function piece(parent, geometry, hex, x, y, z, sx = 1, sy = 1, sz = 1) {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: hex, roughness: .92, flatShading: true }));
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  parent.add(mesh);
  return mesh;
}

function markers(scene) {
  const pole = new THREE.CylinderGeometry(.055, .065, 1, 7);
  const board = new THREE.BoxGeometry(1, 1, 1);
  for (const landmark of landmarks) {
    const group = new THREE.Group();
    group.position.set(landmark.x, heightAt(landmark.x, landmark.z), landmark.z);
    group.rotation.y = -.35;
    piece(group, pole, '#634f34', 0, .83, 0, 1, 1.66, 1);
    const sign = piece(group, board, '#e3be72', 0, 1.61, 0, .29, .29, .08);
    sign.rotation.z = Math.PI / 4;
    scene.add(group);
  }
}

async function fauna(scene, camera) {
  const loader = new GLTFLoader();
  const [moose, horse, trailHorse, wolves] = await Promise.all([
    loader.loadAsync(new URL('./assets/models/moose.glb?v=5', import.meta.url).href),
    loader.loadAsync(new URL('./assets/models/horse.glb?v=4', import.meta.url).href),
    loader.loadAsync(new URL('./assets/models/juniper.glb?v=2', import.meta.url).href),
    loader.loadAsync(new URL('./assets/models/wolf.glb', import.meta.url).href)
  ]);
  const wildlife = moose.scene;
  const companion = wildlife.clone();
  ['AntlersLeft','AntlersRight'].forEach(name => {
    const antlers = companion.getObjectByName(name);
    if (antlers) antlers.visible = false;
  });
  companion.scale.set(.84,.90,.91);
  const femaleDewlap=companion.getObjectByName('Dewlap');
  if (femaleDewlap) femaleDewlap.scale.y*=.58;
  const companionGait = new THREE.AnimationMixer(companion);
  const companionWalk = companionGait.clipAction(moose.animations[0]).play();
  companionWalk.paused = true;
  const juniper = trailHorse.scene;
  const fitted = juniper.getObjectByName('SaddleFit');
  const idle = new THREE.AnimationMixer(juniper);
  idle.clipAction(trailHorse.animations[0]).play();
  scene.add(companion, juniper);
  const mount = horse.scene;
  const gait = new THREE.AnimationMixer(wildlife);
  const ears = new THREE.AnimationMixer(mount);
  const hair = [mount.getObjectByName('Mane'), mount.getObjectByName('Forelock')];
  const bullWalk=gait.clipAction(moose.animations[0]).play();
  const bullHead=wildlife.getObjectByName('MooseHead');
  const cowHead=companion.getObjectByName('MooseHead');
  const juniperTail=juniper.getObjectByName('JuniperTail');
  const juniperMane=juniper.getObjectByName('JuniperMane');
  ears.clipAction(horse.animations[0]).play();
  mount.scale.setScalar(.92);
  mount.traverse(object => object.layers.set(1));
  mount.visible = false;
  scene.add(wildlife);
  camera.layers.enable(1);
  camera.add(mount);
  return { wildlife, mount, gait, ears, hair, companion, companionGait, companionWalk, juniper, fitted, idle, bullWalk, bullHead, cowHead, juniperTail, juniperMane, roamWolves:buildWolves(scene,wolves) };
}

export async function createWorld(host, graphics) {
  seed = 84517;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  let quality = graphics.settings();
  renderer.setPixelRatio(quality.pixelRatio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.16;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const textures = new THREE.TextureLoader();
  const [spruce, larch] = await Promise.all([
    textures.loadAsync(new URL('./assets/spruce.png', import.meta.url).href),
    textures.loadAsync(new URL('./assets/larch-tree.png', import.meta.url).href)
  ]);
  for (const texture of [spruce, larch]) {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  }
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2('#d9babb', .00112);
  const camera = new THREE.PerspectiveCamera(62, 1, .07, 2240);
  camera.rotation.order = 'YXZ';
  camera.layers.enable(2);
  scene.add(camera);
  const dome = sky();
  scene.add(dome);
  const ambient = new THREE.HemisphereLight('#dbe8ff', '#8b695b', 1.52);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight('#ffc588', 2.35);
  sun.position.set(-245, 190, 100);
  sun.target.position.set(0, 0, -55);
  sun.castShadow = true;
  sun.shadow.mapSize.set(quality.shadow, quality.shadow);
  sun.shadow.camera.left = -220;
  sun.shadow.camera.right = 220;
  sun.shadow.camera.top = 210;
  sun.shadow.camera.bottom = -210;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 740;
  sun.shadow.normalBias = .24;
  sun.shadow.bias = -.00008;
  scene.add(sun, sun.target);
  scene.add(terrain(-545,south,405), terrain(north,-545,185));
  const distanceTerrain = [
    terrain(north,-545,185,-1080,left,52), terrain(-545,south,405,-1080,left,52),
    terrain(north,-545,185,right,1080,52), terrain(-545,south,405,right,1080,52),
    terrain(south,880,62,-1080,1080,184)
  ];
  for (const backdrop of distanceTerrain) backdrop.castShadow=false;
  scene.add(...distanceTerrain);
  const reflections = water(quality);
  const lake = reflections.mesh;
  scene.add(lake);
  const swimLife = buildLakeLife(scene);
  const coastline = buildCoast(scene);
  const nightLife=buildNightLife(scene);
  const caveWater = buildCaves(scene, lake);
  const canopyWind = forest(scene, spruce, larch);
  const vegetation = brush(scene);
  const flutter = butterflies(scene);
  const drift = seeds(scene);
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  markers(scene);
  const visibleCamp = buildCamp(scene);
  const { wildlife, mount, gait: walkCycle, ears, hair, companion, companionGait, companionWalk, juniper, fitted, idle, bullWalk, bullHead, cowHead, juniperTail, juniperMane, roamWolves } = await fauna(scene, camera);
  const airFog = new THREE.Color(), waterFog = colorOf('#448ea2'), waterHorizon = colorOf('#307d9a');
  const seaFog = colorOf('#3087aa'), seaDeep = colorOf('#245483');
  const deepFog = colorOf('#285c7f'), deepHorizon = colorOf('#1b4466'), waterBackground = new THREE.Color();
  const lighting = [
    { top:'#083057', horizon:'#243153', blush:'#51436a', cloud:'#333960', glow:'#879ed4', air:'#273a59', ambient:'#9ebdf8', sun:'#a3bbed' },
    { top:'#72bce9', horizon:'#f6c584', blush:'#eca2ad', cloud:'#f7b5bd', glow:'#ffd27b', air:'#d9babb', ambient:'#dbe8ff', sun:'#ffc588' },
    { top:'#6fbae9', horizon:'#dbe6dc', blush:'#c3def0', cloud:'#edf6ff', glow:'#fff0bb', air:'#d6e2e7', ambient:'#e3eeff', sun:'#fff0da' }
  ].map(palette=>Object.fromEntries(Object.entries(palette).map(([key,hex])=>[key,colorOf(hex)])));
  const sunlight = new THREE.Vector3();
  const moonlight = new THREE.Vector3(.45,.39,-.71).normalize();
  let lastShadowAngle = Infinity;
  function lightWorld(time) {
    const angle = (worldHour(time)-12)*Math.PI/12;
    const height = Math.cos(angle)*.83;
    const daylight = THREE.MathUtils.smoothstep(height,-.19,.34);
    const dawn = THREE.MathUtils.smoothstep(height,-.22,.04);
    const highSun = THREE.MathUtils.smoothstep(height,.24,.66);
    const blend = (color,key) => color.copy(lighting[0][key]).lerp(lighting[1][key],dawn).lerp(lighting[2][key],highSun);
    const uniforms=dome.material.uniforms;
    for (const key of ['top','horizon','blush','cloud','glow']) blend(uniforms[key].value,key);
    blend(airFog,'air');
    blend(ambient.color,'ambient');
    blend(sun.color,'sun');
    uniforms.darkness.value=1-dawn;
    sunlight.set(-Math.sin(angle),height,.31).normalize();
    uniforms.sunDirection.value.copy(sunlight);
    ambient.intensity=mix(.37,1.52,daylight);
    sun.intensity=mix(.22,2.35,daylight);
    const shadowAngle=Math.round(angle*45);
    if (lastShadowAngle!==shadowAngle) {
      lastShadowAngle=shadowAngle;
      sun.position.copy(sunlight).lerp(moonlight,1-dawn).multiplyScalar(320).add(sun.target.position);
      renderer.shadowMap.needsUpdate=true;
    }
    return daylight;
  }
  host.replaceChildren(renderer.domElement);
  const target = new THREE.Vector3();
  let viewHeight = 0;
  let gait = 0;
  let foliageX = Infinity, foliageZ = Infinity, foliageQuality;
  function resize() {
    const { width, height } = host.getBoundingClientRect();
    if (width < 1 || height < 1) return;
    graphics.resize(displayInfo());
    applyGraphics();
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = camera.aspect < 1 ? 70 : 61;
    camera.updateProjectionMatrix();
  }
  function applyGraphics() {
    const next = graphics.settings();
    if (next.pixelRatio !== quality.pixelRatio) renderer.setPixelRatio(next.pixelRatio);
    if (next.shadow !== quality.shadow) {
      sun.shadow.map?.dispose();
      sun.shadow.map = null;
      sun.shadow.mapSize.set(next.shadow, next.shadow);
      renderer.shadowMap.needsUpdate = true;
    }
    reflections.setQuality(next);
    quality = next;
  }
  new ResizeObserver(resize).observe(host);
  resize();

  function render(player, time, dt, moving) {
    gait += dt * (player.mounted ? 10 : 12) * (moving ? 1 : 0);
    const terrainHeight = player.cave ? caveGround(player.cave, player.x, player.z) : campHeight(player.x, player.z);
    const eye = player.swimming ? waterLevel + .44 - player.diveDepth
      : Math.max(waterLevel - .12, terrainHeight) + (player.mounted ? 2.85 : 1.84);
    viewHeight = viewHeight ? mix(viewHeight, eye, 1 - Math.exp(-dt * 14)) : eye;
    const bob = moving ? Math.sin(gait) * (player.mounted ? .10 : player.swimming ? .027 : .039) : 0;
    camera.position.set(player.x, viewHeight + bob, player.z);
    camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
    camera.updateMatrixWorld();
    mount.visible = player.mounted;
    mount.position.y = -.053 + (moving ? Math.sin(gait) * .040 : Math.sin(time * 2) * .012);
    mount.rotation.z = moving ? Math.sin(gait * .5) * .036 : 0;
    if (player.mounted) {
      ears.update(dt * (moving ? 1.31 : .75));
      const windTime = time * (reducedMotion.matches ? .46 : 1);
      const force = moving ? (player.galloping ? .91 : .65) : .32;
      hair.forEach((lock, i) => {
        const wave = Math.sin(windTime * (moving ? 4.7 : 2.8) + i*.63) * .74 + Math.sin(windTime*7.1+i)*.26;
        lock.morphTargetInfluences[0] = Math.max(0, wave * force + .13);
        lock.morphTargetInfluences[1] = Math.max(0, -wave * force);
      });
    }
    visibleCamp(time);
    const { horse, moose, bull } = player.animals;
    juniper.visible = !player.mounted;
    juniper.position.set(horse.x, heightAt(horse.x,horse.z) - .045, horse.z);
    juniper.rotation.y = horse.yaw;
    fitted.visible = survival.tacked;
    if (juniper.visible) {
      idle.update(dt);
      const sway=time*(reducedMotion.matches?.36:1);
      juniperTail.rotation.z=Math.sin(sway*1.65)*.16 + Math.sin(sway*3.2)*.065;
      juniperMane.rotation.z=Math.sin(sway*2.14)*.055;
    }
    companion.position.set(moose.x, heightAt(moose.x,moose.z) - .065, moose.z);
    companion.rotation.y = moose.yaw;
    if (moose.moving) {
      companionWalk.paused = false;
      companionGait.update(dt * 1.55);
    } else {
      companionWalk.time = 0;
      companionWalk.paused = true;
      companionGait.update(0);
    }
    if (!moose.moving) {
      cowHead.rotation.set(Math.sin(time*.81)*.055,Math.sin(time*.46)*.15,0);
    }
    const bullFloor=heightAt(bull.x,bull.z);
    const facing=bull.yaw;
    const slope=heightAt(bull.x+Math.sin(facing)*.7,bull.z+Math.cos(facing)*.7)-bullFloor;
    const crossSlope=heightAt(bull.x+Math.cos(facing)*.63,bull.z-Math.sin(facing)*.63)-bullFloor;
    wildlife.position.set(bull.x,bullFloor+(bull.moving ? Math.sin(time*(bull.chasing?14:7))*.027 : 0),bull.z);
    wildlife.rotation.set(THREE.MathUtils.clamp(-slope*.45,-.19,.19),facing,
      THREE.MathUtils.clamp(crossSlope*.36,-.14,.14),'YXZ');
    bullWalk.paused=!bull.moving;
    if(bull.moving) {
      walkCycle.update(dt*(bull.chasing?2.45:1.15)*(reducedMotion.matches?.65:1));
      if(bull.chasing) bullHead.rotation.x+=.28;
    } else {
      bullWalk.time=0;
      walkCycle.update(0);
      bullHead.rotation.set(Math.sin(time*1.12)*.067,Math.sin(time*.49)*.18,0);
    }
    const daylight=lightWorld(time);
    roamWolves(player,time,dt,dome.material.uniforms.darkness.value);
    dome.position.copy(camera.position);
    const cycle = time % 82;
    const haze = THREE.MathUtils.smoothstep(cycle, 20, 37) * (1 - THREE.MathUtils.smoothstep(cycle, 49, 68));
    const underwater = player.swimming && camera.position.y < waterLevel - .022;
    const lakeDepth = THREE.MathUtils.smoothstep(waterLevel - camera.position.y, 2, 29);
    const atSea = isCoast(player.z);
    scene.fog.density = underwater ? mix(atSea ? .029 : .052, atSea ? .038 : .041, lakeDepth) : .00112 + haze * .00221;
    scene.fog.color.copy(underwater ? (atSea ? seaFog : waterFog) : airFog);
    if (underwater) scene.fog.color.lerp(atSea ? seaDeep : deepFog, lakeDepth);
    waterBackground.copy(atSea ? seaFog : waterHorizon).lerp(atSea ? seaDeep : deepHorizon, lakeDepth);
    waterBackground.multiplyScalar(mix(.34,1,daylight));
    if (underwater) scene.fog.color.multiplyScalar(mix(.34,1,daylight));
    dome.visible = !underwater;
    lake.visible = !underwater && player.z > -540;
    swimLife(time, underwater, waterBackground, quality.id, player, daylight);
    coastline(time, underwater, player, dome.material.uniforms.horizon.value, daylight, sunlight, moving);
    nightLife(time,dome.material.uniforms.darkness.value,underwater,player,reducedMotion.matches);
    waterLight.value = underwater ? (quality.id === 'low' ? 1.0 : 1.32) * mix(.05,1,daylight) : 0;
    caveWater(player, time);
    groundTime.value = time;
    dome.material.uniforms.haze.value = haze;
    lake.material.uniforms.haze.value = haze;
    lake.material.uniforms.time.value = time;
    lake.material.uniforms.light.value = daylight;
    lake.material.uniforms.sunDirection.value.copy(sunlight);
    if (foliageQuality !== quality.id || Math.hypot(player.x-foliageX,player.z-foliageZ) > 1.75) {
      vegetation.adjust(player, quality);
      foliageX = player.x;
      foliageZ = player.z;
      foliageQuality = quality.id;
    }
    vegetation.wind.value = reducedMotion.matches ? time * .4 : time;
    canopyWind.value = vegetation.wind.value;
    flutter(time, reducedMotion.matches);
    drift(reducedMotion.matches ? time * .4 : time);
    renderer.render(scene, camera);
  }
  function project(landmark) {
    target.set(landmark.x, landmark.y ?? heightAt(landmark.x, landmark.z) + 2.4, landmark.z);
    camera.worldToLocal(target);
    if (target.z >= 0) return null;
    target.applyMatrix4(camera.projectionMatrix);
    if (target.z > 1) return null;
    return { x: (target.x + 1) * 50, y: (1 - target.y) * 50 };
  }
  return { canvas: renderer.domElement, render, project, applyGraphics };
}
