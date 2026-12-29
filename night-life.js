import * as THREE from 'three';
import { fernHollow, heightAt, seaGlow, lakeLevel, noise } from './world-data.js?v=8';

function lights(scene, points, color, size) {
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  const material=new THREE.ShaderMaterial({
    transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    uniforms:{time:{value:0}, strength:{value:0}, tint:{value:new THREE.Color(color)}, size:{value:size}},
    vertexShader:`
      uniform float time,strength,size;
      varying float glow;
      void main() {
        float phase=fract(sin(dot(position.xz,vec2(25.13,81.79)))*32564.)*6.283;
        vec3 p=position;
        p.x+=sin(time*.68+phase)*.73;
        p.y+=sin(time*.96+phase*1.7)*.31;
        p.z+=cos(time*.58+phase)*.69;
        vec4 eye=modelViewMatrix*vec4(p,1.);
        float fade=1.-smoothstep(22.,66.,-eye.z);
        float pulse=.19+.81*pow(max(0.,sin(time*.81+phase*2.)),3.);
        glow=fade*pulse*strength;
        gl_PointSize=clamp(size/max(1.,-eye.z),2.,12.);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      uniform vec3 tint;
      varying float glow;
      void main() {
        float radius=length(gl_PointCoord-.5);
        float core=1.-smoothstep(.05,.17,radius);
        float halo=1.-smoothstep(.04,.50,radius);
        gl_FragColor=vec4(tint,(core*.73+halo*halo*.39)*glow);
        #include <colorspace_fragment>
      }`
  });
  const sprites=new THREE.Points(geometry,material);
  sprites.visible=false;
  scene.add(sprites);
  return (time,strength)=>{
    sprites.visible=strength>.008;
    material.uniforms.time.value=time;
    material.uniforms.strength.value=strength;
  };
}

export function buildNightLife(scene) {
  const fireflies=[];
  const plankton=[];
  for (let i=0;i<150;i++) {
    const turn=i*2.39996, range=Math.sqrt((i+.5)/150)*23;
    const x=fernHollow.x+Math.cos(turn)*range;
    const z=fernHollow.z+Math.sin(turn)*range*1.4;
    fireflies.push(x,heightAt(x,z)+.85+noise(i,29)*1.9,z);
  }
  for (const cove of seaGlow) {
    for (let i=0;i<390;i++) {
      const angle=i*2.39996, radius=Math.sqrt((i+.5)/390)*28;
      const x=cove.x+Math.cos(angle)*radius, z=cove.z+Math.sin(angle)*radius*.69;
      const floor=heightAt(x,z);
      if (floor>-.7) continue;
      const y=Math.max(floor+.32,lakeLevel-.55-noise(i,4)**2*8.5);
      plankton.push(x,y,z);
    }
  }
  const glow=lights(scene,fireflies,'#d8f48a',88);
  const sparkle=lights(scene,plankton,'#3ae8f3',43);
  return (time, darkness, underwater, player, reduced)=>{
    const movement=time*(reduced?.45:1);
    glow(movement,!underwater && Math.hypot(player.x-fernHollow.x,player.z-fernHollow.z)<110 ? darkness : 0);
    sparkle(movement,underwater && player.z < -670 ? darkness*.74 : 0);
  };
}
