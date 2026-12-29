import * as THREE from 'three';
import { heightAt, noise, shoreSpots } from './world-data.js?v=8';
import { camp, resources, survival } from './survival.js?v=4';
import { dwellings } from './camp-ground.js';
import { mergeVertices } from './vendor/BufferGeometryUtils.js';

const box = new THREE.BoxGeometry(1,1,1);
const cylinder = new THREE.CylinderGeometry(.89,1,1,9);
const stoneSource = new THREE.IcosahedronGeometry(1,2);
stoneSource.deleteAttribute('uv');
stoneSource.deleteAttribute('normal');
const stone = mergeVertices(stoneSource);
const vertices = stone.attributes.position;
for (let i=0; i<vertices.count; i++) {
  const x=vertices.getX(i),y=vertices.getY(i),z=vertices.getZ(i);
  const r=.88+noise(x*3.5+y*1.6,z*3.2)*.23;
  vertices.setXYZ(i,x*r,y*r,z*r);
}
stone.computeVertexNormals();
const sphere = new THREE.SphereGeometry(1,20,12);
const tone = hex => new THREE.MeshStandardMaterial({color:hex,roughness:.94});
const wood = ['#6e4c33','#846247','#927055','#77553c','#a17d5b'].map(tone);
const bark = ['#56402e','#654939','#735940'].map(tone);
const rock = ['#746f69','#817771','#695f60','#918780'].map(tone);
const clay = ['#a1674b','#b47a58','#956047'].map(tone);
const brush = ['#807743','#92834c','#a59456','#736741'].map(tone);
const foliage = ['#536d41','#637b47','#7b8d4c'].map(tone);
const berryColor = tone('#b0453e');
const dark = tone('#39281e');
const charcoal = tone('#342d29');
const leather = tone('#79533b');
const metal = tone('#686a67');
const waterStain = tone('#684737');

function mesh(group, shape, material, x,y,z, sx,sy,sz) {
  const item = new THREE.Mesh(shape,material);
  item.position.set(x,y,z);
  item.scale.set(sx,sy,sz);
  group.add(item);
  return item;
}
function beam(group, a,b,r,material) {
  const start=new THREE.Vector3(...a), end=new THREE.Vector3(...b);
  const axis=end.clone().sub(start);
  const midpoint=start.addScaledVector(axis,.5);
  const item=mesh(group,cylinder,material,...midpoint,r,axis.length(),r);
  item.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize());
  return item;
}
function block(group, material, x,y,z, w,h,d) {
  return mesh(group,box,material,x,y,z,w,h,d);
}
function pebble(group, i,x,y,z,w,h,d) {
  const item=mesh(group,stone,rock[i%rock.length],x,y,z,w,h,d);
  item.rotation.set(i*.38,i*.73,i*.11);
  return item;
}
function groundGroup(scene,point, offset=0) {
  const group=new THREE.Group();
  group.position.set(point.x,heightAt(point.x,point.z)+offset,point.z);
  scene.add(group);
  return group;
}
function appendStage(group, stages, assemble) {
  const stage=new THREE.Group();
  group.add(stage);
  stages.push(stage);
  assemble(stage);
}

function refuge(scene) {
  const group=groundGroup(scene,camp.cave);
  pebble(group,0,-1.7,.79,-.12,1.04,1.59,1.75);
  pebble(group,1,1.53,.77,-.23,.90,1.44,1.65);
  pebble(group,2,-.08,2.17,-.19,2.72,.55,1.91).rotation.z=-.12;
  pebble(group,3,-.08,.86,-1.40,1.78,1.4,.98);
  block(group,brush[2],-.16,.02,-.02,1.52,.055,1.46).rotation.y=.10;
  block(group,leather,.22,.07,-.52,.67,.09,.40);
}
function workbench(scene) {
  const group=groundGroup(scene,camp.bench);
  for (const x of [-.70,.70]) for (const z of [-.34,.34]) {
    beam(group,[x,-.25,z],[x*.89,.78,z*.94],.072,bark[1]);
  }
  for(let i=0;i<5;i++) block(group,wood[i],0,.82,-.38+i*.19,1.76,.074,.185);
  beam(group,[-.79,.23,0],[.79,.23,0],.070,bark[0]);
  block(group,leather,-.46,.873,.03,.39,.045,.29).rotation.y=.24;
}
function surveyPack(scene) {
  const group=groundGroup(scene,camp.hammer);
  mesh(group,sphere,leather,0,.26,0,.37,.38,.22).rotation.y=-.4;
  block(group,dark,.15,.29,.17,.045,.40,.07);
  const hammer=new THREE.Group();
  hammer.position.set(-.37,.12,.33);
  hammer.rotation.set(0,-.6,1.25);
  group.add(hammer);
  beam(hammer,[0,0,0],[0,.36,0],.035,wood[2]);
  block(hammer,metal,0,.36,0,.25,.088,.105);
  return group;
}
function props(scene) {
  const patches=resources.map((node,index)=>{
    const group=groundGroup(scene,node);
    const turn=index*2.399;
    group.rotation.y=turn;
    if(node.kind==='wood') {
      for(let i=0;i<4;i++) beam(group,[-.44-i*.12,.09,i*.19-.39],[.57+i*.11,.15,i*.17-.18],.058+i*.013,bark[i%3]);
      beam(group,[-.27,.18,-.38],[.15,.27,.58],.049,wood[3]);
    }
    if(node.kind==='stone') {
      for(let i=0;i<4;i++) pebble(group,i,Math.cos(i*2.1)*.33,.12,Math.sin(i*2.1)*.30,.32+(i%2)*.19,.22+(i%2)*.24,.26);
    }
    if(node.kind==='fiber' || node.kind==='forage' || node.kind==='roots' || node.kind==='berries') {
      for(let i=0;i<7;i++) {
        const a=i*2.4, x=Math.sin(a)*.25, z=Math.cos(a)*.25;
        const h=(node.kind==='roots'?.17:.53)+noise(i,index)*.20;
        beam(group,[x*.52,-.03,z*.52],[x,h,z],.011,foliage[i%3]);
        for(const sign of [-1,1]) {
          const leaf=mesh(group,sphere,foliage[(i+1)%3],x+sign*.062,h*.77,z,.103,.023,.039);
          leaf.rotation.set(.19,a,sign*.42);
        }
        if(node.kind==='berries') mesh(group,sphere,berryColor,x,h*.56,z,.055,.054,.055);
        if(node.kind==='fiber') mesh(group,sphere,brush[0],x,h,z,.031,.078,.026);
      }
    }
    if(node.kind==='clay') {
      for(let i=0;i<6;i++) {
        const a=i*2.4;
        mesh(group,stone,clay[i%3],Math.cos(a)*.41,-.018,Math.sin(a)*.43,.32,.07+noise(index,i)*.13,.38);
      }
    }
    if(node.kind==='leather') {
      for(let i=0;i<4;i++) block(group,wood[i],0,.24+i*.11,0,.80,.097,.54);
      for(const x of [-.32,.32]) block(group,dark,x,.38,0,.067,.44,.57);
      mesh(group,cylinder,leather,.04,.73,.05,.20,.55,.20).rotation.z=Math.PI/2;

    }
    return {node,group};
  });
  return () => {
    for (const {node,group} of patches) {
      group.visible=!node.respawnAt && !(node.kind==='leather' && survival.salvaged);
      if (node.x!==group.position.x || node.z!==group.position.z) {
        group.position.set(node.x,heightAt(node.x,node.z),node.z);
      }
    }
  };
}

function footing(g,p,w=p.w,d=p.d) {
  for(let i=0;i<13;i++){
    const angle=i*2.399;
    const x=Math.cos(angle)*w*.92,z=Math.sin(angle)*d*.90;
    const ground=heightAt(p.x+x,p.z+z)-p.y;
    const h=Math.max(.18, -ground*.56);
    pebble(g,i,x,ground+h-.04,z,.37,h+.09,.39);
  }
  block(g,rock[0],0,-.17,0,w*1.92,.32,d*1.90);
}
function floorBoards(g,p) {
  for(let i=0;i<12;i++) block(g,wood[i%5],0,-.028,-p.d+(i+.5)*(2*p.d/12),2*p.w,.073,2*p.d/12-.014);
  const ground=heightAt(p.x,p.z+p.d+.34)-p.y;
  const height=Math.max(.10,-ground);
  block(g,wood[2],0,-height*.49,p.d+.34,1.23,height,.62);
}
function supports(g,p,height) {
  for(const side of [-1,1]) for(const edge of [-1,1]){
    beam(g,[side*(p.w-.08),-.05,edge*(p.d-.08)],[side*(p.w-.08),height,edge*(p.d-.08)],.105,bark[1]);
  }
}
function rafters(g,p,wall,peak) {
  beam(g,[0,peak,-p.d-.26],[0,peak,p.d+.26],.11,bark[0]);
  for(let i=0;i<7;i++) {
    const z=-p.d-.19+i*(2*p.d+.38)/6;
    for(const side of [-1,1]) beam(g,[0,peak,z],[side*(p.w+.28),wall-.10,z],.07,bark[i%3]);
  }
}
function roof(g,p,wall,peak,materials) {
  const run=p.w+.36, fall=peak-wall+.10;
  for(const side of [-1,1]) {
    for(let row=0;row<5;row++) for(let plank=0;plank<10;plank++){
      const t=(row+.54)/5, z=-p.d-.25+(plank+.5)*(2*p.d+.50)/10;
      const shingle=block(g,materials[(row*3+plank)%materials.length],side*run*t,peak-fall*t,z,
        Math.hypot(run,fall)/5+.055,.083,(2*p.d+.51)/10+.016);
      shingle.rotation.z=-side*Math.atan2(fall,run);
    }
  }
  beam(g,[0,peak+.075,-p.d-.27],[0,peak+.075,p.d+.27],.085,bark[1]);
}
function gables(g,p) {
  for(const end of [-1,1]) for(let row=0;row<6;row++){
    const y=2.39 + row*.133;
    const span=(1-(y-2.35)/(.99))*p.w*2;
    block(g,wood[row%5],0,y,end*(p.d-.01),span,.141,.078);
  }
}
function plasterWalls(g,p,height,material) {
  for(const x of [-p.w,p.w]) block(g,material,x,height*.5,0,.17,height,2*p.d);
  block(g,material,0,height*.5,-p.d,2*p.w,height,.17);
  const band=p.w-p.door;
  for(const side of [-1,1]) block(g,material,side*(p.door+band*.5),height*.5,p.d,band,height,.17);
  block(g,material,0,height-.13,p.d,2*p.door,.26,.17);
}
function wattles(g,p,height) {
  for(let i=0;i<14;i++){
    const y=.12+i*(height-.15)/14;
    for(const side of [-1,1]){
      const x=side*(p.w+Math.sin(i*1.7)*.022);
      beam(g,[x,y,-p.d],[x,y,p.d],.043,bark[i%3]);
      beam(g,[side*p.door,y,p.d],[side*p.w,y,p.d],.042,bark[(i+1)%3]);
    }
    beam(g,[-p.w,y,-p.d],[p.w,y,-p.d],.041,bark[i%3]);
  }
}
function logWalls(g,p,height) {
  const counts=12, step=height/counts;
  for(let i=0;i<counts;i++){
    const y=.09+i*step, extra=(i%2)*.17;
    for(const side of [-1,1]){
      const x=side*(p.w-.045);
      if(side===1 && i>=5 && i<=8) {
        beam(g,[x,y,-p.d-extra],[x,y,-.73],.105,wood[i%5]);
        beam(g,[x,y,.40],[x,y,p.d+extra],.105,wood[i%5]);
      } else beam(g,[x,y,-p.d-extra],[x,y,p.d+extra],.105,wood[i%5]);
      beam(g,[side*p.door,y,p.d-.02],[side*(p.w+.16-extra),y,p.d-.02],.105,wood[(i+1)%5]);
    }
    beam(g,[-p.w-.17+extra,y,-p.d],[p.w+.17-extra,y,-p.d],.105,wood[(i+2)%5]);
    if(i>=9) beam(g,[-p.door,y,p.d-.02],[p.door,y,p.d-.02],.11,wood[(i+2)%5]);
  }
}
function makeDwellings(scene) {
  const builds={};
  for(const p of dwellings) {
    const group=new THREE.Group();
    group.position.set(p.x,p.y,p.z);
    scene.add(group);
    const stages=builds[p.id]=[];
    if(p.id==='shelter') {
      appendStage(group,stages,g=>{ footing(g,p); floorBoards(g,p); supports(g,p,1.62); });
      appendStage(group,stages,g=>rafters(g,p,1.62,2.23));
      appendStage(group,stages,g=>{ roof(g,p,1.62,2.23,brush); block(g,leather,0,.04,-.28,1.06,.10,1.02); });
    }
    if(p.id==='hut') {
      appendStage(group,stages,g=>{ footing(g,p); floorBoards(g,p); supports(g,p,2.04); });
      const woven=new THREE.Group(); group.add(woven); wattles(woven,p,1.91);
      stages.push(woven);
      appendStage(group,stages,g=>plasterWalls(g,p,1.98,clay[1]));
      appendStage(group,stages,g=>{ rafters(g,p,2.06,2.77); roof(g,p,2.06,2.77,brush); });
    }
    if(p.id==='cabin') {
      appendStage(group,stages,g=>footing(g,p));
      appendStage(group,stages,g=>floorBoards(g,p));
      appendStage(group,stages,g=>logWalls(g,p,2.32));
      appendStage(group,stages,g=>rafters(g,p,2.35,3.32));
      appendStage(group,stages,g=>{ roof(g,p,2.35,3.32,wood); gables(g,p); });
      appendStage(group,stages,g=>{
        block(g,rock[1],p.w-.46,.37,-p.d+.37,.86,.75,.71);
        block(g,clay[2],p.w-.46,2.26,-p.d+.37,.464,3.36,.51);
        block(g,rock[2],p.w-.46,3.99,-p.d+.37,.59,.12,.63);
        block(g,leather,-p.w+.67,.24,-p.d+.89,.81,.34,1.50);
        block(g,brush[2],-p.w+.67,.43,-p.d+.89,.85,.12,1.52);
        block(g,wood[2],p.w-.013,1.00,-.17,.27,.072,1.24);
        block(g,wood[2],p.w-.013,1.72,-.17,.27,.072,1.24);
        for(const z of [-.77,.44]) block(g,wood[3],p.w+.050,1.36,z,.095,.78,.086);
        for(const z of [-1.01,.68]) block(g,wood[0],p.w+.104,1.36,z,.063,.66,.41);
        for(const side of [-1,1]) block(g,wood[1],side*(p.door+.074),.92,p.d+.033,.12,1.86,.11);
      });
    }
  }
  return builds;
}
function campfire(scene) {
  const group=groundGroup(scene,camp.fire);
  const stages=[];
  appendStage(group,stages,g=>{
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6;
      pebble(g,i,Math.cos(a)*.60,.022,Math.sin(a)*.60,.20,.12,.17);
    }
    block(g,charcoal,0,.007,0,.94,.026,.94).rotation.y=.13;
  });
  appendStage(group,stages,g=>{
    for(let i=0;i<6;i++){
      const a=i*1.92;
      beam(g,[-Math.cos(a)*.38,.11,-Math.sin(a)*.38],[Math.cos(a)*.31,.14+(i%2)*.14,Math.sin(a)*.32],.07,bark[i%3]);
    }
  });
  const flames=[];
  const hot=['#ffad51','#ffd59a','#e47732'].map(hex=>new THREE.MeshBasicMaterial({color:hex,transparent:true,opacity:.70,depthWrite:false}));
  let light;
  appendStage(group,stages,g=>{
    for(let i=0;i<8;i++) {
      const flame=mesh(g,sphere,hot[i%3],0,.24,0,.11,.34,.13);
      const a=i*2.4;
      flame.position.x=Math.cos(a)*.23;
      flame.position.z=Math.sin(a)*.19;
      flames.push(flame);
    }
    light=new THREE.PointLight('#ffb16a',15,9,1.68);
    light.position.set(0,.59,0);
    g.add(light);
  });
  return { stages, update(time) {
    flames.forEach((mesh,i)=>{
      mesh.scale.y=.22+Math.sin(time*9.2+i*3.7)*.085+Math.sin(time*3+i)*.041;
      mesh.rotation.z=.32*Math.sin(time*4.2+i);
    });
    light.intensity=13+Math.sin(time*10)*2.8+Math.sin(time*4.3)*1.8;
  } };
}
function oven(scene) {
  const group=groundGroup(scene,camp.oven);
  const stages=[];
  appendStage(group,stages,g=>{
    for(let row=0;row<2;row++) for(let i=0;i<8;i++){
      const a=i*Math.PI/4;
      pebble(g,i,Math.cos(a)*.62,row*.24+.04,Math.sin(a)*.58,.30,.235,.29);
    }
    block(g,rock[0],0,.49,0,1.81,.17,1.69);
  });
  appendStage(group,stages,g=>{
    const dome=new THREE.SphereGeometry(1,25,14,0,Math.PI*2,0,Math.PI*.64);
    mesh(g,dome,clay[1],0,.77,-.11,.79,.70,.78);
    const face=new THREE.Shape();
    face.moveTo(-.32,0); face.lineTo(-.32,.21); face.quadraticCurveTo(0,.66,.32,.21); face.lineTo(.32,0);
    mesh(g,new THREE.ShapeGeometry(face,12),dark,0,.569,.661,1,1,1);
    for(let i=0;i<9;i++){
      const a=i*Math.PI/8;
      mesh(g,stone,clay[i%3],Math.cos(a)*.36,.66+Math.sin(a)*.36,.705,.105,.12,.095);
    }
  });
  appendStage(group,stages,g=>{
    mesh(g,stone,charcoal,0,1.17,.13,.23,.29,.33);
    block(g,wood[1],.71,.60,.27,.52,.058,.69);
  });
  return stages;
}

function gardenBeds(scene) {
  const garden=new THREE.Group();
  const sprouts=new THREE.Group(), crop=new THREE.Group();
  const dirt=tone('#523c2e'), carrot=tone('#c48139');
  const {x,z}=camp.garden;
  garden.position.set(x,heightAt(x,z),z);
  for (const offset of [-.87,.87]) {
    block(garden,dirt,offset,-.04,0,1.58,.25,3.1);
    for (const edge of [-.8,.8]) block(garden,wood[1],offset+edge,.10,0,.09,.15,3.2);
    for (const edge of [-1.55,1.55]) block(garden,wood[2],offset,.10,edge,1.65,.15,.09);
    for (let i=0;i<10;i++) {
      const row=offset+(i%2-.5)*.65, col=(Math.floor(i/2)-2)*.56;
      const h=.085+noise(i,offset)*.1;
      for (const side of [-1,1]) {
        mesh(sprouts,sphere,foliage[i%3],row+side*.04,.18+h*.42,col,.04,h,.038).rotation.z=side*.47;
        mesh(crop,sphere,foliage[(i+1)%3],row+side*.09,.29+h*.45,col,.062,.17,.045).rotation.z=side*.52;
      }
      mesh(crop,sphere,offset<0 ? berryColor : carrot,row,.22,col,.066,offset<0 ? .063 : .137,.067);
    }
  }
  garden.add(sprouts,crop);
  scene.add(garden);
  for (const spot of shoreSpots) {
    const marker=new THREE.Group();
    marker.position.set(spot.x,heightAt(spot.x,spot.z),spot.z);
    block(marker,wood[0],0,.42,0,.10,.86,.10);
    block(marker,wood[2],0,.76,0,.48,.23,.08);
    const fish=mesh(marker,sphere,tone('#c1ddd3'),-.031,.76,.046,.108,.044,.01);
    fish.rotation.z=.10;
    block(marker,foliage[2],.087,.76,.048,.055,.055,.022).rotation.z=.78;
    scene.add(marker);
  }
  return ()=>{
    garden.visible=Boolean(survival.built.fire);
    const ready=survival.garden.stage===2 && Date.now()>=survival.garden.readyAt;
    sprouts.visible=survival.garden.stage>0 && !ready;
    crop.visible=ready;
  };
}

export function buildCamp(scene) {
  refuge(scene);
  workbench(scene);
  const pack=surveyPack(scene);
  const updatePatches=props(scene);
  const sites=makeDwellings(scene);
  const hearth=campfire(scene);
  const showGarden=gardenBeds(scene);
  sites.fire=hearth.stages;
  sites.oven=oven(scene);
  return time=>{
    showGarden();
    pack.visible=!survival.inventory.hammer;
    updatePatches();
    for(const [id,stages] of Object.entries(sites)){
      const progress=survival.plans[id] || 0;
      for(let i=0;i<stages.length;i++) stages[i].visible=progress>i && !(id==='hut' && i===1 && progress>=3);
    }
    if(survival.built.fire) hearth.update(time);
  };
}
