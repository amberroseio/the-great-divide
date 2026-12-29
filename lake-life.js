import * as THREE from 'three';
import { heightAt, lakeLevel, noise, isCoast, grotto, grottoOpening } from './world-data.js?v=8';

const TAU = Math.PI * 2;

const fishPalettes = [
  { back:'#45674c',side:'#b5867f',flank:'#f387a0',belly:'#e0ce9e',fin:'#a97655',shape:1 },
  { back:'#416357',side:'#91afac',flank:'#d1c1a7',belly:'#e1ddbd',fin:'#847f60',shape:.87 },
  { back:'#405346',side:'#9a824c',flank:'#ddab55',belly:'#ce8a5d',fin:'#c67448',shape:1.16 },
  { back:'#31548c',side:'#4aa7cf',flank:'#e1bd54',belly:'#a8dbdf',fin:'#d5a748',shape:1.56 },
  { back:'#5c4681',side:'#b772b2',flank:'#e7b466',belly:'#e5a88a',fin:'#a77ac9',shape:1.27 },
  { back:'#376e72',side:'#84cbad',flank:'#d6e7b3',belly:'#afd8bd',fin:'#57959a',shape:1.08 },
  { back:'#607f88',side:'#aecdd3',flank:'#d8efed',belly:'#e5eee2',fin:'#728f9c',shape:.63 },
  { back:'#685146',side:'#b6856f',flank:'#dabb84',belly:'#d2b087',fin:'#866251',shape:1.31 }
];

function troutGeometry(palette, type) {
  const positions = [], colors = [], indices = [];
  const back = new THREE.Color(palette.back), side = new THREE.Color(palette.side);
  const flank = new THREE.Color(palette.flank), belly = new THREE.Color(palette.belly);
  const dark = new THREE.Color('#334937');
  const color = new THREE.Color();
  const rings = 29, sides = 24;
  for (let row = 0; row <= rings; row++) {
    const t = row / rings;
    const z = -.48 + t * .95;
    const height = .136 * Math.sin(Math.PI * t) ** .67 + .018 * (1-t) + .002;
    for (let col = 0; col < sides; col++) {
      const angle = col / sides * TAU;
      const vertical = Math.sin(angle);
      positions.push(Math.cos(angle)*height*.66, vertical*height*palette.shape, z);
      const olive = THREE.MathUtils.smoothstep(vertical,.03,.85);
      color.copy(side).lerp(back,olive).lerp(belly,THREE.MathUtils.smoothstep(-vertical,.05,1));
      color.lerp(flank,(1-THREE.MathUtils.smoothstep(Math.abs(vertical+.045),.055,.28))*.70);
      const scale = noise(row*.88+6, col*.92+11);
      if (scale > .69 && vertical > -.3 && row > 3 && row < rings-5) {
        color.lerp(dark,(scale-.69)*1.9);
      }
      if (type >= 3) {
        const bar = Math.sin(t*(type===4?38:24)+vertical*1.5);
        if (bar>.52) color.lerp(type===3 ? flank : back, (bar-.52)*.97);
      }
      if (type===2 && scale>.74 && vertical > -.4) color.lerp(flank,(scale-.74)*1.8);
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
  const fins = fishPalettes.map(palette=>new THREE.MeshStandardMaterial({color:palette.fin,roughness:.59,side:THREE.DoubleSide}));
  const tail = fin([[0,0,0],[0,.064,-.09],[0,.135,-.23],[0,.018,-.18],[0,-.094,-.22],[0,-.066,-.09]]);
  const forkTail=fin([[0,0,0],[0,.046,-.083],[0,.111,-.272],[0,.005,-.133],[0,-.102,-.251],[0,-.040,-.077]]);
  const dorsal = fin([[0,.09,.18],[0,.202,.078],[0,.196,-.017],[0,.140,-.12],[0,.094,-.15],[0,.087,-.04]]);
  const pectoral = fin([[.055,-.040,.17],[.083,-.092,.13],[.135,-.110,.011],[.119,-.098,-.089],[.072,-.077,-.043],[.055,-.045,.07]]);
  const eyeball = new THREE.SphereGeometry(1,10,8);
  const iris = new THREE.MeshStandardMaterial({color:'#d6a453',roughness:.33});
  const pupil = new THREE.MeshStandardMaterial({color:'#1d2522',roughness:.25});
  const bodies = fishPalettes.map(troutGeometry);
  return (type) => {
    const group = new THREE.Group();
    const body=new THREE.Mesh(bodies[type],skin);
    const topFin=new THREE.Mesh(dorsal,fins[type]);
    if(type===6) topFin.scale.y=.62;
    group.add(body,topFin);
    const tailFin = new THREE.Mesh(type===6 || type===7 ? forkTail : tail,fins[type]);
    tailFin.position.z = -.435;
    group.add(tailFin);
    for (const sign of [-1,1]) {
      const lower = new THREE.Mesh(pectoral,fins[type]);
      lower.scale.x = sign;
      group.add(lower);
      const eye = new THREE.Mesh(eyeball,iris);
      eye.scale.set(.011,.024,.024);
      eye.position.set(sign*.049,.032*fishPalettes[type].shape,.339);
      const dot = new THREE.Mesh(eyeball,pupil);
      dot.scale.set(.009,.013,.013);
      dot.position.set(sign*.059,.033*fishPalettes[type].shape,.342);
      group.add(eye,dot);
    }
    return {group,tailFin};
  };
}

function lakePlants(scene) {
  const positions = [], colors = [], tips = [], faces = [];
  const bottom = new THREE.Color('#3b623d'), tip = new THREE.Color('#a5ae5b');
  const ribbonLow = new THREE.Color('#496a4a'), ribbonHigh = new THREE.Color('#89ab69');
  function ribbon(x, y, z, angle, length, rise, width, bend, baseColor, tipColor) {
    const dx = Math.cos(angle), dz = Math.sin(angle);
    const first = tips.length;
    const segments = 6;
    for (let j=0; j<=segments; j++) {
      const t = j/segments;
      const curve = Math.sin(angle + t*3.2) * .10 * t;
      for (const side of [-1,1]) {
        const spread = (width * Math.sin(Math.PI*t) ** .72 * side) + curve;
        positions.push(x + dx*length*t*t - dz*spread, y + rise*t, z + dz*length*t*t + dx*spread);
        (t < .4 ? baseColor : tipColor).toArray(colors,colors.length);
        tips.push(t * bend);
      }
      if (j) {
        const i = first + (j-1)*2;
        faces.push(i,i+2,i+1,i+1,i+2,i+3);
      }
    }
  }
  for (let i = 0; i < 5100; i++) {
    const x = -81 + ((i*.618033989)%1)*171;
    const z = -119 + ((i*.754877666)%1)*235;
    const y = heightAt(x,z);
    const bed = noise(x*.16,z*.16);
    if (y > -.52 || y < -12 || bed < .475) continue;
    const long = noise(i*.17,8) < .44 && y < -2.4;
    const h = long ? 1.1 + bed * 1.42 : .32 + noise(z*.41,x*.57)*.91;
    for (let blade = 0; blade < (long ? 6 : 8); blade++) {
      const a = blade * 2.4 + i;
      const reach = .15 + noise(i,blade*.82)*(long ? .67 : .44);
      const high = Math.min(-.13-y, h*(.52 + noise(blade*.22,i)*.57));
      ribbon(x,y-.035,z,a,reach,high,long?.040:.023,long?.78:.42,long?ribbonLow:bottom,long?ribbonHigh:tip);
    }
  }
  const shelves = [[-14,97],[-8,92],[5,91],[11,88],[17,99],[-32,77],[35,62],[-34,-72],[8,-100],[-24,96],[22,87],[30,72],[50,43],[-47,46],[-52,18],[-43,-30],[-29,-92],[26,-96],[44,-61]];
  for (const [ox,oz] of shelves) {
    for (let i=0; i<19; i++) {
      const a = i*2.39996, radius = Math.sqrt(i/19)*2.35;
      const x = ox+Math.cos(a)*radius, z = oz+Math.sin(a)*radius;
      const y = heightAt(x,z);
      if (y > -.75 || y < -13) continue;
      const height = Math.min(.83 + noise(x,z)*1.28, -y-.14);
      for (let leaf=0; leaf<6; leaf++) {
        ribbon(x,y-.04,z,a+leaf*2.4,.33+noise(i,leaf)*.38,height*(.64+noise(leaf,i)*.42),
          .025+noise(i*.9,leaf)*.023,.61,ribbonLow,ribbonHigh);
      }
    }
  }
  const rushes = [[-10,103],[12,101],[18,98],[-15,-89],[1,-73],[17,-72],[-21,107],[4,107],[28,98],[40,79],[-46,63],[-53,26],[45,-56],[-27,-101],[13,-104]];
  const stems = new THREE.Color('#7b7b43');
  for(const [ox,oz] of rushes){
    for(let i=0;i<9;i++){
      const a=i*2.39996,r=Math.sqrt(i/9)*2.1;
      const x=ox+Math.cos(a)*r,z=oz+Math.sin(a)*r,y=heightAt(x,z);
      if(y>-.9||y< -15) continue;
      const h=Math.min(4.0, 1.85+noise(x,z)*2.3);
      ribbon(x,y-.04,z,a,.25,h,.018,.93,stems,tip);
      for(let j=1;j<=5;j++){
        const t=j/6;
        ribbon(x,y+t*h,z,a+j*2.399,.44+noise(i,j)*.53,.28+noise(j,i)*.50,.035,.38+t*.44,ribbonLow,ribbonHigh);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setAttribute('bend',new THREE.Float32BufferAttribute(tips,1));
  geometry.setIndex(faces);
  geometry.computeVertexNormals();
  const material = new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.84});
  const current = { value:0 };
  material.onBeforeCompile = shader => {
    shader.uniforms.current = current;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float bend; uniform float current;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float flow = current * .87 + position.x * .36 + position.z * .29;
        transformed.x += sin(flow) * bend * .24;
        transformed.z += cos(flow * 1.13) * bend * .11;
      `);
  };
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
  return current;
}

function waterMotes(scene) {
  const points = [];
  for(let i=0;i<124;i++){
    const angle=i*2.39996, radius=Math.sqrt(i/124)*3.2;
    const x=grotto.x+Math.cos(angle)*radius,z=grotto.z-2-(i*.618033989%1)*18;
    const cave=grottoOpening(x,z);
    if(cave) points.push(x,THREE.MathUtils.lerp(cave.floor+.36,cave.roof-.40,(i*.7632)%1),z);
  }
  for (let i=0; i<2400 && points.length<2250; i++) {
    const x = -68 + ((i*.618033989)%1)*146;
    const z = -103 + ((i*.754877666)%1)*211;
    const bed = heightAt(x,z);
    if (bed > -.95) continue;
    const y = THREE.MathUtils.lerp(Math.max(-33,bed+.34), -.26, (i*.8725032)%1);
    points.push(x,y,z);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points,3));
  const time = { value:0 };
  const material = new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{time},
    vertexShader:`
      uniform float time;
      varying float opacity;
      void main() {
        vec3 p = position;
        p.x += sin(time*.37 + position.z*.73) * .68;
        p.y += cos(time*.43 + position.x*.51) * .26;
        vec4 view = modelViewMatrix * vec4(p,1.);
        float d = -view.z;
        opacity = smoothstep(.6, 3., d) * (1.-smoothstep(12.,39.,d)) *  (1. - smoothstep(-.61,-.12,p.y));
        gl_PointSize = clamp(12./ max(d,1.),1.,3.);
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader:`
      varying float opacity;
      void main() {
        float bubble = 1. - smoothstep(.08,.51,length(gl_PointCoord-.5));
        gl_FragColor = vec4(.54,.76,.81, bubble*opacity*.36);
        #include <colorspace_fragment>
      }
    `
  });
  const drift = new THREE.Points(geometry,material);
  drift.visible = false;
  scene.add(drift);
  return (elapsed, underwater, quality) => {
    drift.visible = underwater;
    time.value = elapsed;
    geometry.setDrawRange(0, Math.round(points.length / 3 * (quality === 'low' ? .52 : 1)));
  };
}

export function buildLakeLife(scene) {
  const current = lakePlants(scene);
  const motes = waterMotes(scene);
  const makeFish = fishTypes();
  const routes = [
    [1,79,10,16,1.15,0,7], [-16,46,16,12,2.05,1,11], [11,16,26,22,2.6,0,7],
    [30,-24,20,18,3.1,2,6], [-10,-58,22,18,1.55,1,10], [12,-85,19,11,2.35,0,7],
    [1,16,15,20,9,2,7], [-9,-16,14,19,16,1,9], [8,-12,8,15,26,2,6],
    [4,90,8,7,1.6,1,12], [11,-70,7,7,6.7,2,7], [9,-87,1.65,5.5,8.7,0,6],
    [-36,62,9,13,2.4,0,9], [27,68,12,9,2.7,1,12], [43,24,10,14,4.4,2,9],
    [-43,-14,12,19,4.6,1,12], [17,-53,11,14,7.7,0,10], [29,-93,13,9,3.4,2,8],
    [143,-759,17,12,4,3,9], [155,-781,18,15,5,4,14], [122,-786,19,16,4.7,5,12],
    [176,-798,13,18,7.0,4,10], [127,-810,18,13,8.5,3,10], [170,-830,20,13,13,5,10],
    [-99,-808,21,15,6,4,11], [-123,-846,19,16,10,5,12], [-157,-859,23,17,16,3,11],
    [264,-815,21,14,6,3,11], [295,-845,20,15,12,4,13], [311,-874,22,17,19,5,12],
    [4,-899,33,18,16,4,11], [166,-946,27,17,23,3,13],
    [-115,-770,12,9,2.2,6,24], [-93,-803,19,13,4.7,7,7], [-131,-819,17,12,7.8,3,12],
    [-157,-840,20,15,10,6,22], [-89,-854,24,14,11,4,12],
    [-9,-789,22,11,4.2,6,20], [66,-803,21,15,8,7,7], [142,-797,20,17,4.8,6,21],
    [150,-859,29,18,12,7,8], [243,-790,17,9,4,6,19], [295,-881,26,17,16,6,22],
    [-233,-907,34,22,15,6,18], [72,-946,31,16,26,7,9]
  ];
  const fish = routes.flatMap(([x,z,rx,rz,depth,type,number],school)=>Array.from({length:number},(_,i)=>{
    const {group,tailFin} = makeFish(type);
    const size = type===1 || type===6 ? .28+(i%7)*.055 : type===2 || type===7 ? .72+(i%5)*.18 : .48+(i%6)*.089;
    group.scale.setScalar(size);
    scene.add(group);
    return {group,tailFin,x,z,rx,rz,phase:i*.096+school*1.6,i,depth,type,cave:school===11};
  }));

  const wash = {value:new THREE.Color('#2b797e')};
  const waterUnderside = new THREE.ShaderMaterial({
    side:THREE.BackSide, uniforms:{
      time:{value:0}, lightLevel:{value:1}, wash
    },
    vertexShader:`
      varying vec3 vLake;
      void main(){
        vLake = (modelMatrix * vec4(position,1.)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float time, lightLevel;
      uniform vec3 wash;
      varying vec3 vLake;
      void main(){
        vec3 viewDir = normalize(vLake-cameraPosition);
        vec2 p = vLake.xz;
        vec2 q = p + sin(p.yx * .79 + vec2(time*.87, -time*.71)) * .64;
        float waves = sin(q.x*4.4+p.y*2.1+time*1.31) * sin(q.y*3.7-time*1.1);
        float shear = sin(q.x*12.6-q.y*10.7+time*1.91) * .23;
        float ripples = waves*.77+shear;
        float light = smoothstep(.10,.9,viewDir.y+.112*ripples);
        float glitter = pow(max(0.,ripples + .15), 4.);
        float sunlight = pow(max(0., dot(viewDir, normalize(vec3(-.44,.54,.71)))), 7.);
        vec3 water = mix(vec3(.044,.19,.29),vec3(.44,.69,.72),light*.65);
        water += vec3(.10,.28,.32) * glitter * (.25 + .75 * light);
        water += vec3(.88,.93,.76) * sunlight * (.09 + .32 * glitter);
        float horizon = smoothstep(-.73,.48,viewDir.y);
        water = mix(water * lightLevel,wash * (.63 + .37 * horizon),smoothstep(7.,46.,distance(vLake,cameraPosition)));
        gl_FragColor = vec4(water,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const volume = new THREE.Mesh(new THREE.SphereGeometry(1920,24,14),new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,uniforms:{wash},
    vertexShader:`
      varying vec3 ray;
      void main() {
        ray = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec3 ray;
      uniform vec3 wash;
      void main() {
        float horizon = smoothstep(-.73,.48,normalize(ray).y);
        gl_FragColor = vec4(wash * (.63 + .37 * horizon),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  volume.renderOrder = -10;
  volume.visible = false;
  scene.add(volume);
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(177,245),waterUnderside);
  surface.rotation.x = -Math.PI/2;
  surface.position.set(7,lakeLevel-.006,-5);
  surface.visible = false;
  const seaSurface = new THREE.Mesh(new THREE.PlaneGeometry(5400,3200),waterUnderside);
  seaSurface.rotation.x=-Math.PI/2;
  seaSurface.position.set(0,lakeLevel-.006,-2248);
  seaSurface.visible=false;
  scene.add(surface,seaSurface);
  return (time, underwater, hazeColor, quality, player, daylight) => {
    const atSea=isCoast(player.z);
    surface.visible = underwater && !atSea;
    seaSurface.visible = underwater && atSea;
    volume.visible = underwater;
    volume.position.set(player.x, lakeLevel, player.z);
    current.value = time;
    motes(time, underwater && !atSea, quality);
    waterUnderside.uniforms.time.value = time;
    waterUnderside.uniforms.lightLevel.value = .28 + .72*daylight;
    waterUnderside.uniforms.wash.value.copy(hazeColor);
    for (const {group,tailFin,x,z,rx,rz,phase,i,depth,type,cave} of fish) {
      group.visible = underwater && atSea === (type >= 3) && Math.hypot(x-player.x,z-player.z)<(quality==='low'?55:84) && !(quality==='low' && i>=11);
      if (!group.visible) continue;
      const t = time*(type===1 || type===6 ? .13 : .075) + phase;
      const nudge = cave ? .25 : 1.32;
      const px = x + Math.cos(t)*rx + Math.sin(t*2.1+i)*nudge;
      const pz = z + Math.sin(t)*rz + (i%6-2.5)*(cave ? .22 : .54);
      const floor = cave ? (grottoOpening(px,pz)?.floor ?? grotto.floor) : heightAt(px,pz);
      const targetDepth = depth + Math.sin(t*1.93)*(.38 + depth*.044) + (type===6 ? Math.sin(i*2.4)*1.14 : (i%3)*.16);
      group.visible = floor < -.66;
      group.position.set(px,Math.max(floor+.27, lakeLevel-targetDepth),pz);
      group.rotation.y = Math.atan2(-Math.sin(t)*rx + Math.cos(t*2.1+i)*(2.1*nudge),Math.cos(t)*rz);
      group.rotation.z = Math.sin(time*3.1+phase)*.067;
      tailFin.rotation.y = Math.sin(time*(type===1 ? 13 : 9.2)+phase*10.2)*.46;
    }
  };
}
