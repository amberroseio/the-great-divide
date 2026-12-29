import * as THREE from 'three';
import { Reflector } from './vendor/Reflector.js';
import { caveFloor, caveGround, cavePool, noise } from './world-data.js?v=8';

function poolReflector(cave, lake, time) {
  const pool = cavePool(cave);
  const shader = {
    ...Reflector.ReflectorShader,
    uniforms: {
      ...Reflector.ReflectorShader.uniforms,
      time: { value: 0 }
    },
    vertexShader: `
      uniform mat4 textureMatrix;
      varying vec4 vReflection;
      varying vec2 vBasin;
      varying vec3 vPoolPoint;
      void main() {
        vBasin = (uv * 2. - 1.) * 1.135;
        vReflection = textureMatrix * vec4(position, 1.);
        vPoolPoint = (modelMatrix * vec4(position, 1.)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader: `
      uniform sampler2D tDiffuse;
      uniform vec3 color;
      uniform float time;
      varying vec2 vBasin;
      varying vec3 vPoolPoint;
      varying vec4 vReflection;
      void main() {
        vec2 p = vBasin * vec2(1., -1.);
        float angle = atan(p.y, p.x);
        float rim = 1. + .075 * sin(angle * 3. + .7) + .04 * cos(angle * 5.);
        float edge = rim - length(p);
        if (edge < .005) discard;
        vec3 eye = normalize(cameraPosition - vPoolPoint);
        float fresnel = .055 + .72 * pow(1. - clamp(eye.y, 0., 1.), 2.6);
        vec2 q = vPoolPoint.xz;
        float wave = sin(q.y * 20. + q.x * 6. - time * 1.46);
        float swell = sin(q.x * 14. - q.y * 4. + time * 1.12);
        vec2 waves = vec2(wave * .85 + swell * .35, swell * .68 + wave * .25);
        vec2 uv = vReflection.xy / vReflection.w + waves * (.00045 + fresnel * .0011);
        vec3 reflection = texture2D(tDiffuse, clamp(uv, .001, .999)).rgb;
        float tint = smoothstep(.0, .46, edge);
        vec3 clearWater = mix(color * .18, color * .49, tint);
        vec3 surface = mix(clearWater, reflection, .57 + fresnel * .29);
        float glint = pow(max(0., wave * swell), 12.) * .018;
        surface += color * glint;
        gl_FragColor = vec4(surface, (.15 + tint * .21 + fresnel * .50) * smoothstep(.005, .07, edge));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  };
  const surface = new Reflector(new THREE.PlaneGeometry(pool.rx * 2.27, pool.rz * 2.27), {
    color: '#62b9b3', textureWidth: 512, textureHeight: 320, multisample: 0, clipBias: .0009, shader
  });
  surface.position.set(pool.x, caveFloor(cave, pool.z) - .185, pool.z);
  surface.rotation.x = -Math.PI / 2;
  surface.layers.set(2);
  surface.material.transparent = true;
  surface.material.depthWrite = false;
  surface.material.uniforms.time = time;

  const reflect = surface.onBeforeRender;
  surface.onBeforeRender = function (renderer, scene, camera) {
    const visible = lake.visible;
    lake.visible = false;
    try {
      reflect.call(this, renderer, scene, camera);
    } finally {
      lake.visible = visible;
    }
  };
  return surface;
}

function submergedStones(cave, group) {
  const pool = cavePool(cave);
  const pebbles = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 9, 7),
    new THREE.MeshStandardMaterial({ roughness: .84 }),
    90
  );
  const shape = new THREE.Object3D();
  const paler = new THREE.Color('#90978b'), darker = new THREE.Color('#53645c');
  const color = new THREE.Color();
  for (let i = 0; i < pebbles.count; i++) {
    const theta = i * 2.39996;
    const radius = Math.sqrt((i + .5) / pebbles.count) * .86;
    const x = pool.x + Math.cos(theta) * pool.rx * radius;
    const z = pool.z + Math.sin(theta) * pool.rz * radius;
    const size = .038 + noise(i * .57, 11) ** 2.8 * .195;
    shape.position.set(x, caveGround(cave, x, z) - .063, z);
    shape.scale.set(size, size * .51, size * .77);
    shape.rotation.set(.14, theta, -.21);
    shape.updateMatrix();
    pebbles.setMatrixAt(i, shape.matrix);
    pebbles.setColorAt(i, color.copy(darker).lerp(paler, noise(theta, 6)));
  }
  group.add(pebbles);
}

export function buildCavePool(cave, group, lake, time) {
  submergedStones(cave, group);
  const surface = poolReflector(cave, lake, time);
  surface.visible = false;
  group.add(surface);
  return surface;
}
