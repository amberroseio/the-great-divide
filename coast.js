import * as THREE from 'three';
import { coastTrail, gapCenter, coastShore, seaGlow, heightAt, lakeLevel, noise, reefGardens } from './world-data.js?v=8';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';

function branch(pieces, a, b, start, end) {
  const from = new THREE.Vector3(...a), to = new THREE.Vector3(...b);
  const direction = to.clone().sub(from);
  const form = new THREE.CylinderGeometry(end, start, direction.length(), 7);
  const rotation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  form.applyQuaternion(rotation);
  form.translate(...from.lerp(to,.5));
  pieces.push(form);
}

function coral(kind) {
  const pieces = [];
  if (kind === 2) {
    for (let i=0; i<5; i++) {
      const t=i/5, a=i*2.39996;
      const x=Math.cos(a)*t*.42, z=Math.sin(a)*t*.42;
      const y=.24+t*.79;
      branch(pieces,[0,.02,0],[x,y,z],.07,.036);
      const cap=new THREE.SphereGeometry(1,14,7);
      cap.scale(.66-t*.26,.075,.57-t*.22);
      cap.rotateX(Math.sin(a)*.24);
      cap.rotateZ(Math.cos(a)*.19);
      cap.translate(x,y,z);
      pieces.push(cap);
    }
  } else {
    for (let i=0; i<(kind === 0 ? 8 : 12); i++) {
      const a = i*2.39996, spread = .33+noise(i,17)*.37, height = .52+noise(i,21)*.76;
      const x = kind === 1 ? (i-5.5)*.134 : Math.cos(a)*spread;
      const z = kind === 1 ? Math.sin(a)*.105 : Math.sin(a)*spread;
      const middle = [x*.64,height*.55,z*.64], tip = [x,height,z];
      branch(pieces,[0,.055,0],middle,.074,.051);
      branch(pieces,middle,tip,.055,.019);
      for (const side of [-1,1]) {
        const fork=[x+Math.cos(a+side)*.24,height+.16+noise(i,side)*.25,z+Math.sin(a+side)*.23];
        branch(pieces,[x*.77,height*.71,z*.77],fork,.039,.016);
      }
      const bud = new THREE.SphereGeometry(.038,8,5).translate(...tip);
      pieces.push(bud);
    }
  }
  const merged=mergeGeometries(pieces);
  pieces.forEach(piece=>piece.dispose());
  return merged;
}

function reef(scene) {
  const gardens = reefGardens;
  const palettes = [
    ['#ee986e','#c77469','#efb36e','#dd8983'],
    ['#b380b9','#80689c','#c68cba','#9c6893'],
    ['#97af7a','#cbc081','#ce9f65','#b3bd8d']
  ].map(colors=>colors.map(hex=>new THREE.Color(hex)));
  const batches = [[],[],[]];
  for (let i=0; i<gardens.length; i++) {
    const [centerX, centerZ]=gardens[i];
    for (let j=0; j<24; j++) {
      const turn=j*2.399+i, radius=Math.sqrt((j+.5)/24)*(7+i%3*2);
      const x=centerX+Math.cos(turn)*radius,z=centerZ+Math.sin(turn)*radius;
      const y=heightAt(x,z);
      if (y> -1.9 || y< -32) continue;
      batches[(i+j)%3].push({x,y,z,turn,scale:.45+noise(i*1.3,j)*1.15});
    }
  }
  const material=new THREE.MeshStandardMaterial({ color:'#ffffff',roughness:.77,emissive:'#413a35',emissiveIntensity:.18 });
  const form=new THREE.Object3D();
  const group=new THREE.Group();
  batches.forEach((rows,i)=>{
    const mesh=new THREE.InstancedMesh(coral(i),material,rows.length);
    rows.forEach(({x,y,z,turn,scale},index)=>{
      form.position.set(x,y-.045,z);
      form.rotation.set(.15*Math.sin(turn),turn,.13*Math.cos(turn));
      form.scale.set(scale,scale*(.84+noise(index,6)*.4),scale);
      form.updateMatrix();
      mesh.setMatrixAt(index,form.matrix);
      mesh.setColorAt(index,palettes[i][index%4]);
    });
    group.add(mesh);
  });

  const stoneGeometry = new THREE.IcosahedronGeometry(1,3);
  const position = stoneGeometry.attributes.position;
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
    const bulge=.84+noise(x*2.1+y,z*2.7)*.29;
    position.setXYZ(i,x*bulge,y*bulge,z*bulge);
  }
  const stones=new THREE.InstancedMesh(stoneGeometry,new THREE.MeshStandardMaterial({roughness:.93,flatShading:false}),gardens.length*3);
  gardens.forEach(([cx,cz],i)=>{
    for(let j=0;j<3;j++){
      const x=cx+(j-1)*3.1,z=cz+Math.cos(i+j)*3.7,h=.58+noise(i,j)*1.86;
      form.position.set(x,heightAt(x,z)-.23,z);
      form.rotation.set(.24,j*2.4+i,-.12);
      form.scale.set(h*1.42,h,h*1.06);
      form.updateMatrix();
      const index=i*3+j;
      stones.setMatrixAt(index,form.matrix);
      stones.setColorAt(index,new THREE.Color(j%2?'#526e69':'#66837b'));
    }
  });
  group.add(stones);
  scene.add(group);
  return group;
}

function coastWater() {
  const material = new THREE.ShaderMaterial({
    side:THREE.FrontSide, uniforms:{
      time:{value:0}, horizon:{value:new THREE.Color()}, light:{value:1}, sunDirection:{value:new THREE.Vector3()},
      plankton:{value:seaGlow.map(cove=>new THREE.Vector2(cove.x,cove.z))},
      swimmer:{value:new THREE.Vector2()}, swimWake:{value:0}
    },
    vertexShader:`
      varying vec3 point;
      void main() {
        point = (modelMatrix * vec4(position,1.)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }
    `,
    fragmentShader:`
      uniform float time, light;
      uniform vec3 horizon, sunDirection;
      uniform vec2 plankton[2], swimmer;
      uniform float swimWake;
      float grain(vec2 q) { return fract(sin(dot(q,vec2(21.31,64.17)))*43674.4); }
      varying vec3 point;
      void main() {
        vec2 q=point.xz;
        float swell = sin(q.y*.39+sin(q.x*.092+q.y*.045)*1.4-time*1.35);
        float crossWave = sin(q.x*.91+q.y*.61+time*1.46+sin(q.y*.18));
        float detail = 1.-smoothstep(.09,1.25,length(fwidth(q)));
        float s = swell*.37 + crossWave*.37 + sin(q.y*3.25-q.x*.82-time*2.2)*.20*detail;
        float c = cos(q.y*.83+q.x*.51+time*1.34)*.44+swell*.22;
        vec3 normal=normalize(vec3(s*.087,1.,c*.087));
        vec3 eye=normalize(cameraPosition - point);
        float fresnel=pow(1.-max(0.,dot(normal,eye)),3.);
        float shore=-750. + sin(q.x*.012)*22. + sin(q.x*.037)*8. + sin(q.x*.006+1.4)*17.;
        float depth=shore-q.y;
        float shallow=1.-smoothstep(0.,53.,depth);
        vec3 sea=mix(vec3(.025,.146,.235),vec3(.105,.415,.41),shallow*.78);
        sea=mix(sea,vec3(.37,.57,.68),fresnel*.76);
        float glint=pow(max(0.,dot(normal,normalize(eye+sunDirection))),141.);
        float foam=(1.-smoothstep(.8,3.5,abs(depth-1.5+s*2.))) * smoothstep(.18,.57,s+c*.4);
        sea += vec3(1.,.83,.63)*glint*.50 + vec3(.55,.7,.69)*foam*.24;
        sea *= 1. + swell*.065 + crossWave*.045*detail;
        sea *= .19 + light*.81;
        sea=mix(sea,horizon,smoothstep(260.,1540.,distance(cameraPosition,point)));
        if (light<.46 && depth > .4 && depth < 38.) {
          float cove=max(exp(-length((q-plankton[0])*vec2(.047,.062))),
            exp(-length((q-plankton[1])*vec2(.047,.062))));
          float reach=1.-smoothstep(16.,69.,distance(point,cameraPosition));
          float local=max(0.,cove-.15)*reach;
          if (local>.002) {
            vec2 grid=q*9.+vec2(.18,-.13)*time;
            vec2 cell=floor(grid);
            float fleck=1.-smoothstep(.04,.34,length(fract(grid)-.5));
            float flicker=sin(grain(cell)*12.+time*1.9);
            float splash=swimWake*exp(-length(q-swimmer)*.77);
            float luminous=local*(.07*(.23+s*s)+fleck*max(0.,flicker-.34)*(.34+splash*2.1));
            sea += vec3(.02,.83,.91)*luminous*smoothstep(0.,.46,.46-light);
          }
        }
        gl_FragColor=vec4(sea,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const water=new THREE.Mesh(new THREE.PlaneGeometry(5400,3200),material);
  water.position.set(0,lakeLevel,-2248);
  water.rotation.x=-Math.PI/2;
  return water;
}

function cairns(scene) {
  const stone = new THREE.DodecahedronGeometry(1,1);
  const material = new THREE.MeshStandardMaterial({color:'#928475',roughness:.98});
  const gapMarkers=Array.from({length:24},(_,i)=>{
    const z=-151-i*25;
    return [gapCenter(z),z];
  });
  for (const [x,z] of [...coastTrail.slice(0,-1),...gapMarkers]) {
    const y=heightAt(x+2,z);
    if(y < 1) continue;
    for(let i=0;i<4;i++){
      const pile=new THREE.Mesh(stone,material);
      const width=.40-i*.079;
      pile.scale.set(width,width*.61,width);
      pile.position.set(x+2.0+Math.sin(i*2.2)*.073,y+.14+i*.17,z);
      pile.rotation.set(.12,i*.84,.08);
      scene.add(pile);
    }
  }
}

function shoreStones(scene) {
  const geometry=new THREE.IcosahedronGeometry(1,2);
  const vertices=geometry.attributes.position;
  for(let i=0;i<vertices.count;i++){
    const x=vertices.getX(i), y=vertices.getY(i), z=vertices.getZ(i);
    const radius=.82+.29*noise(x*2.6+y,z*2.5);
    vertices.setXYZ(i,x*radius,y*radius,z*radius);
  }
  const stones=new THREE.InstancedMesh(geometry,new THREE.MeshStandardMaterial({roughness:.92}),184);
  const form=new THREE.Object3D();
  const pale=new THREE.Color('#a49981'), dark=new THREE.Color('#656c68');
  for(let i=0;i<stones.count;i++){
    const x=(noise(i,33)-.5)*810;
    const z=coastShore(x)+noise(i,17)*19;
    const size=.23+noise(i,72)**3*1.85;
    form.position.set(x,heightAt(x,z)+size*.04,z);
    form.rotation.set(.18, i*2.399, .21);
    form.scale.set(size*1.45,size*.58,size);
    form.updateMatrix();
    stones.setMatrixAt(i,form.matrix);
    stones.setColorAt(i,pale.clone().lerp(dark,noise(i,44)));
  }
  scene.add(stones);
  return stones;
}

export function buildCoast(scene) {
  const coral = reef(scene), sea = coastWater();
  scene.add(sea);
  cairns(scene);
  const stones=shoreStones(scene);
  return (time, underwater, player, horizon, light, sunDirection, moving) => {
    const playerZ=player.z;
    sea.visible = !underwater;
    const uniforms=sea.material.uniforms;
    uniforms.time.value=time;
    uniforms.horizon.value.copy(horizon);
    uniforms.light.value=light;
    uniforms.sunDirection.value.copy(sunDirection);
    uniforms.swimmer.value.set(player.x,player.z);
    uniforms.swimWake.value=player.swimming && moving ? 1 : 0;
    coral.visible=underwater && playerZ < -600;
    stones.visible=playerZ < -570;
  };
}
