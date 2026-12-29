import * as THREE from 'three';
import { heightAt } from './world-data.js?v=7';

function wingTexture(main, rim, pale) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const pen = canvas.getContext('2d');
  pen.translate(3, 7);
  const gradient = pen.createRadialGradient(40, 69, 3, 65, 53, 64);
  gradient.addColorStop(0, pale);
  gradient.addColorStop(.48, main);
  gradient.addColorStop(1, rim);
  pen.beginPath();
  pen.moveTo(4, 75);
  pen.bezierCurveTo(24, 50, 42, 7, 101, 7);
  pen.bezierCurveTo(122, 8, 122, 30, 102, 54);
  pen.bezierCurveTo(114, 61, 104, 92, 81, 105);
  pen.bezierCurveTo(57, 120, 37, 111, 4, 75);
  pen.fillStyle = gradient;
  pen.fill();
  pen.lineWidth = 4;
  pen.strokeStyle = rim;
  pen.stroke();
  pen.lineWidth = 1.7;
  for (const [x, y] of [[108,25],[100,42],[102,73],[93,94],[72,105],[49,104]]) {
    pen.beginPath();
    pen.moveTo(12, 76);
    pen.quadraticCurveTo(x * .59, y * .78 + 17, x, y);
    pen.stroke();
    pen.beginPath();
    pen.ellipse(x - 4, y - 3, 3.2, 2.3, -.36, 0, Math.PI * 2);
    pen.fillStyle = pale;
    pen.fill();
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

export function butterflies(scene) {
  const palettes = [['#f3a73f','#53392e','#fff0b8'], ['#d290bb','#62486d','#ffe1ee'], ['#f5d775','#a6894e','#fff5d8']];
  const materials = palettes.map(colors => new THREE.MeshBasicMaterial({
    map: wingTexture(...colors), alphaTest: .38, side: THREE.DoubleSide
  }));
  const geometry = new THREE.PlaneGeometry(.22, .25).rotateX(-Math.PI / 2).translate(.11, 0, 0);
  const body = new THREE.CapsuleGeometry(.009, .105, 2, 5).rotateX(Math.PI / 2);
  const bodyMaterial = new THREE.MeshBasicMaterial({ color: '#493630' });
  const paths = [
    [-10,137],[-5,130],[2,131],[-18,127],[-29,112],[-50,98],[-62,82],[-87,60],
    [-95,21],[-107,13],[-115,6],[-121,-4],[-100,-16],[-92,-32],[-45,-119], [49,-50], [67,-65]
  ];
  const insects = paths.map(([x, z], i) => {
    const group = new THREE.Group();
    const wings = [new THREE.Mesh(geometry, materials[i % palettes.length]), new THREE.Mesh(geometry, materials[i % palettes.length])];
    wings[1].scale.x = -1;
    group.add(...wings, new THREE.Mesh(body, bodyMaterial));
    group.scale.setScalar(.75 + (i % 5) * .07);
    scene.add(group);
    return { group, wings, x, z, phase: i * 3.81, radius: 1.25 + (i % 3) * .48 };
  });
  return (time, reducedMotion) => {
    for (const { group, wings, x, z, phase, radius } of insects) {
      const t = time * (reducedMotion ? .35 : .91) + phase;
      const dx = Math.sin(t) * radius, dz = Math.sin(t * 1.2 + .65) * radius * .63;
      const px = x + dx, pz = z + dz;
      group.position.set(px, heightAt(px, pz) + .9 + Math.sin(t * 2.12) * .31 + Math.cos(t * 3.17) * .12, pz);
      group.rotation.y = Math.atan2(-Math.cos(t), -Math.cos(t * 1.2 + .65) * .75);
      const flap = Math.sin(time * (reducedMotion ? 13 : 48) + phase) * .9 + .13;
      wings[0].rotation.z = flap;
      wings[1].rotation.z = -flap;
    }
  };
}

export function seeds(scene) {
  const clusters = [[-12,136],[2,128],[-29,115],[-56,95],[-70,73],[-105,7],[-119,-7],[-81,-55],[-26,-119],[49,-44]];
  const points = [];
  const offset = [];
  for (const [x,z] of clusters) {
    for (let i = 0; i < 38; i++) {
      const phase = i * 2.39996 + x;
      const px = x + Math.cos(phase) * (i % 9) * 1.07;
      const pz = z + Math.sin(phase) * (i % 7) * 1.41;
      points.push(px, heightAt(px, pz), pz);
      offset.push(phase);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('phase', new THREE.Float32BufferAttribute(offset, 1));
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { time: { value: 0 }, pixelRatio: { value: Math.min(devicePixelRatio, 1.45) } },
    vertexShader: `
      attribute float phase;
      uniform float time, pixelRatio;
      varying float opacity;
      void main() {
        float lifetime = fract(time * (.10 + .01 * sin(phase)) + phase);
        vec3 p = position;
        p.x += lifetime * 7.3 + sin(time * 1.08 + phase) * .63;
        p.z += lifetime * 3.6 + cos(time * 1.3 + phase) * .51;
        p.y += max(.59, 1.18 + sin(time * .72 + phase) * .66 + lifetime * 1.12);
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        opacity = sin(lifetime * 3.14159) * smoothstep(2.,6.,-mv.z) * (1. - smoothstep(24.,52.,-mv.z));
        gl_PointSize = clamp(46. / max(1., -mv.z), .65, 5.) * pixelRatio;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying float opacity;
      void main() {
        float d = length(gl_PointCoord - .5);
        float seed = 1. - smoothstep(.10,.50,d);
        gl_FragColor = vec4(.95,.87,.69,opacity * seed * .56);
        #include <colorspace_fragment>
      }
    `
  });
  const cloud = new THREE.Points(geometry, material);
  cloud.frustumCulled = false;
  scene.add(cloud);
  return time => { material.uniforms.time.value = time; };
}
