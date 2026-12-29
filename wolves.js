import * as THREE from 'three';
import { gapCenter, heightAt } from './world-data.js?v=8';

export function buildWolves(scene, asset) {
  const pack=Array.from({length:3},(_,index)=>{
    const model=asset.scene.clone();
    model.scale.setScalar([1,.89,.94][index]);
    const mixer=new THREE.AnimationMixer(model);
    mixer.clipAction(asset.animations[0]).play();
    const head=model.getObjectByName('WolfHead');
    scene.add(model);
    return { model,mixer,head };
  });
  return (player,time,dt,darkness)=>{
    for(let i=0;i<pack.length;i++){
      const { model,mixer,head }=pack[i];
      const t=time*.048+i*.23;
      const base=-475+Math.sin(t)*28-i*2.6;
      const x=gapCenter(base)+22-darkness*12+i*3+Math.cos(t*.78)*7;
      const distance=Math.hypot(x-player.x,base-player.z);
      model.visible=distance<150;
      if(!model.visible) continue;
      const shy=1-THREE.MathUtils.smoothstep(distance,6,24);
      const away=Math.sign(x-player.x) || 1;
      const px=x+away*shy*8;
      const pz=base+Math.sign(base-player.z)*shy*8;
      const look=Math.atan2(player.x-px,player.z-pz);
      const direction=Math.atan2(-Math.sin(t*.78)*5.4,Math.cos(t)*28);
      const watch=distance>12 && distance<27;
      model.position.set(px,heightAt(px,pz),pz);
      model.rotation.y=watch ? look : shy>.7 ? look+Math.PI : direction;
      if (watch) {
        mixer.setTime(0);
        head.rotation.set(Math.sin(time*1.4+i)*.055,Math.sin(time*.5+i)*.11,0);
      } else {
        mixer.update(dt*(shy>.7?2.2:darkness>.45?1.30:.78));
      }
    }
  };
}
