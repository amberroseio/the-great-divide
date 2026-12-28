import * as THREE from 'three';
import { heightAt, lakeLevel, noise } from './world-data.js?v=4';

const TAU = Math.PI * 2;

function troutGeometry(salmon) {
  const positions = [], colors = [], indices = [];
  const back = new THREE.Color(salmon ? '#465e46' : '#325747');
  const side = new THREE.Color(salmon ? '#b7867f' : '#849896');
  const flank = new THREE.Color(salmon ? '#dd8793' : '#c2967c');
  const belly = new THREE.Color('#decea9'), dark = new THREE.Color('#334937');
  const color = new THREE.Color();
  const rings = 29, sides = 24;
  for (let row = 0; row <= rings; row++) {
    const t = row / rings;
    const z = -.48 + t * .95;
    const height = .136 * Math.sin(Math.PI * t) ** .67 + .018 * (1-t) + .002;
    for (let col = 0; col < sides; col++) {
      const angle = col / sides * TAU;
      const vertical = Math.sin(angle);
      positions.push(Math.cos(angle)*height*.66, vertical*height, z);
      const olive = THREE.MathUtils.smoothstep(vertical,.03,.85);
      color.copy(side).lerp(back,olive).lerp(belly,THREE.MathUtils.smoothstep(-vertical,.05,1));
      color.lerp(flank,(1-THREE.MathUtils.smoothstep(Math.abs(vertical+.045),.055,.28))*.70);
      const scale = noise(row*.88+6, col*.92+11);
      if (scale > .69 && vertical > -.3 && row > 3 && row < rings-5) {
        color.lerp(dark,(scale-.69)*1.9);
      }
      color.multiplyScalar(.94 + .079 * Math.sin(row * 2 + col * 1.9)).toArray(colors,colors.length);
      if (row) {
        const a = (row-1)*sides+col, b = (row-1)*sides+(col+1)%sides;
        indices.push(a,b,a+sides,b,b+sides,a+sides);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function fin(points) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(points.flat(),3));
  geometry.setIndex([0,1,2,0,2,3,0,3,4,0,4,5]);
  geometry.computeVertexNormals();
  return geometry;
}

function fishTypes() {
  const skin = new THREE.MeshStandardMaterial({vertexColors:true,roughness:.41,metalness:.16});
  skin.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vScales;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvScales = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vScales;
        float grain(vec2 p) {return fract(sin(dot(p,vec2(41.13,113.91)))*34725.1);}
      `)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 skin = vScales.zy * vec2(64.,90.);
        skin.x += mod(floor(skin.y),2.)*.48;
        vec2 cell = floor(skin);
        vec2 scale = fract(skin)-.5;
        float fade = 1.-smoothstep(.20,1.15,length(fwidth(skin)));
        float edge = exp(-abs(length(scale*vec2(.82,1.1))-.38)*18.);
        diffuseColor.rgb *= 1. + (edge*.16 + (grain(cell)-.5)*.17)*fade;
        vec2 spots = vScales.zy * vec2(23.,29.);
        vec2 tile = floor(spots);
        float dotSize = .11 + grain(tile+vec2(11.,4.))*.12;
        float freckle = (1.-smoothstep(dotSize,dotSize+.16,length(fract(spots)-.51)))
          * step(.51,grain(tile)) * smoothstep(-.032,.075,vScales.y);
        diffuseColor.rgb *= 1.-freckle*.54;
      `);
  };
  const fins = new THREE.MeshStandardMaterial({color:'#9d7457',roughness:.63,side:THREE.DoubleSide});
  const tail = fin([[0,0,0],[0,.064,-.09],[0,.135,-.23],[0,.018,-.18],[0,-.094,-.22],[0,-.066,-.09]]);
  const dorsal = fin([[0,.09,.18],[0,.202,.078],[0,.196,-.017],[0,.140,-.12],[0,.094,-.15],[0,.087,-.04]]);
  const pectoral = fin([[.055,-.040,.17],[.083,-.092,.13],[.135,-.110,.011],[.119,-.098,-.089],[.072,-.077,-.043],[.055,-.045,.07]]);
  const eyeball = new THREE.SphereGeometry(1,10,8);
  const iris = new THREE.MeshStandardMaterial({color:'#d6a453',roughness:.33});
  const pupil = new THREE.MeshStandardMaterial({color:'#1d2522',roughness:.25});
  const bodies = [troutGeometry(true),troutGeometry(false)];
  return (type) => {
    const group = new THREE.Group();
    group.add(new THREE.Mesh(bodies[type],skin),new THREE.Mesh(dorsal,fins));
    const tailFin = new THREE.Mesh(tail,fins);
    tailFin.position.z = -.435;
    group.add(tailFin);
    for (const sign of [-1,1]) {
      const lower = new THREE.Mesh(pectoral,fins);
      lower.scale.x = sign;
      group.add(lower);
      const eye = new THREE.Mesh(eyeball,iris);
      eye.scale.set(.011,.024,.024);
      eye.position.set(sign*.049,.032,.339);
      const dot = new THREE.Mesh(eyeball,pupil);
      dot.scale.set(.009,.013,.013);
      dot.position.set(sign*.059,.033,.342);
      group.add(eye,dot);
    }
    return {group,tailFin};
  };
}

function lakePlants(scene) {
  const positions = [], colors = [];
  const bottom = new THREE.Color('#384e32'), tip = new THREE.Color('#81a060');
  for (let i = 0; i < 1800; i++) {
    const x = -81 + ((i*.618033989)%1)*171;
    const z = -119 + ((i*.754877666)%1)*235;
    const y = heightAt(x,z);
    if (y > -.48 || y < -4.9 || noise(x*.24,z*.24) < .427) continue;
    const h = .35 + noise(z*.41,x*.57)*.79;
    for (let blade = 0; blade < 7; blade++) {
      const a = blade * 2.4 + i;
      const dx = Math.cos(a), dz = Math.sin(a);
      const reach = .15 + noise(i,blade*.82)*.47;
      const high = h*(.52 + noise(blade*.22,i)*.57);
      const mid = [x+dx*reach*.26,y+high*.55,z+dz*reach*.26];
      const end = [x+dx*reach,y+high,z+dz*reach];
      const spread = .035;
      const left = [mid[0]-dz*spread,mid[1],mid[2]+dx*spread];
      const right = [mid[0]+dz*spread,mid[1],mid[2]-dx*spread];
      positions.push(x,y-.055,z,...left,...right,...left,...end,...right);
      for (const color of [bottom,tip,bottom,tip,tip,bottom]) color.toArray(colors,colors.length);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.81});
  scene.add(new THREE.Mesh(geometry,material));
  const cobbles = new THREE.InstancedMesh(new THREE.SphereGeometry(1,9,6),
    new THREE.MeshStandardMaterial({color:'#938778',roughness:.93}), 550);
  const transform = new THREE.Object3D();
  const earth = new THREE.Color(), dark = new THREE.Color('#778572'), warm = new THREE.Color('#bbb29f');
  let count = 0;
  for (let i = 0; i < 1600 && count < 550; i++) {
    const x = -80 + ((i*.671043607)%1)*169, z = -116 + ((i*.821341912)%1)*230;
    const y = heightAt(x,z);
    if (y > -.32 || noise(x*.37,z*.43) < .40) continue;
    const size = .075 + ((i*.6047384)%1) ** 2.4 * .52;
    transform.position.set(x,y + size*.10,z);
    transform.rotation.set(.10,i*.58,-.11);
    transform.scale.set(size,size*.51,size*.72);
    transform.updateMatrix();
    cobbles.setMatrixAt(count,transform.matrix);
    cobbles.setColorAt(count,earth.copy(dark).lerp(warm,(i*.414713)%1));
    count++;
  }
  cobbles.count = count;
  scene.add(cobbles);
}

export function buildLakeLife(scene) {
  lakePlants(scene);
  const makeFish = fishTypes();
  const routes = [
    [1,79,10,16,1.15], [-16,46,16,12,2.05], [11,16,26,22,2.6],
    [30,-24,20,18,3.1], [-10,-58,22,18,1.55], [12,-85,19,11,2.35],
    [1,16,15,20,9], [-9,-16,14,19,16], [8,-12,8,15,26]
  ];
  const fish = routes.flatMap(([x,z,rx,rz,depth],school)=>Array.from({length:7},(_,i)=>{
    const {group,tailFin} = makeFish((i+school)%2);
    group.scale.setScalar(.52 + i*.079 + (school%2)*.064);
    scene.add(group);
    return {group,tailFin,x,z,rx,rz,phase:i*.16+school*1.6,i,depth};
  }));

  const waterUnderside = new THREE.ShaderMaterial({
    side:THREE.BackSide, uniforms:{
      time:{value:0}, wash:{value:new THREE.Color('#2b797e')}
    },
    vertexShader:`
      varying vec3 vLake;
      void main(){
        vLake = (modelMatrix * vec4(position,1.)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float time;
      uniform vec3 wash;
      varying vec3 vLake;
      void main(){
        vec3 viewDir = normalize(vLake-cameraPosition);
        vec2 p = vLake.xz;
        float ripples = sin(p.x*3.1+p.y*2.3+time*1.56) * sin(p.y*4.26-time*1.1);
        float light = smoothstep(.12,.9,viewDir.y+.061*ripples);
        float glints = pow(max(0.,ripples),8.) * .12;
        vec3 water = mix(vec3(.065,.26,.29),vec3(.45,.71,.70),light*.73);
        water += glints * (light*.36+.2);
        water = mix(water,wash,smoothstep(5.,49.,distance(vLake,cameraPosition)));
        gl_FragColor = vec4(water,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(177,245),waterUnderside);
  surface.rotation.x = -Math.PI/2;
  surface.position.set(7,lakeLevel-.006,-5);
  surface.visible = false;
  scene.add(surface);
  return (time, underwater, hazeColor) => {
    surface.visible = underwater;
    waterUnderside.uniforms.time.value = time;
    waterUnderside.uniforms.wash.value.copy(hazeColor);
    for (const {group,tailFin,x,z,rx,rz,phase,i,depth} of fish) {
      const t = time*.061 + phase;
      const px = x + Math.cos(t)*rx + Math.sin(t*2.1+i)*1.6;
      const pz = z + Math.sin(t)*rz + i*.72;
      const floor = heightAt(px,pz);
      const targetDepth = depth + Math.sin(t*1.93) * (.43 + depth * .048) + (i%3)*.19;
      group.visible = floor < -.73;
      group.position.set(px,Math.max(floor+.40, lakeLevel-targetDepth),pz);
      group.rotation.y = Math.atan2(-Math.sin(t)*rx + Math.cos(t*2.1+i)*3.36,Math.cos(t)*rz);
      group.rotation.z = Math.sin(time*3.1+phase)*.078;
      tailFin.rotation.y = Math.sin(time*9.2+phase*10.2)*.46;
    }
  };
}
