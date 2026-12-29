import * as THREE from '../vendor/three.module.min.js';
import { GLTFExporter } from './GLTFExporter.js';
import { writeFile } from 'node:fs/promises';

// The exporter uses FileReader to assemble its binary container.
globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend?.();
  }
};

function motion(node, times, angles, axis) {
  const direction = new THREE.Vector3(axis === 'X' ? 1 : 0, 0, axis === 'Z' ? 1 : 0);
  const rotation = new THREE.Quaternion();
  const values = angles.flatMap(angle => rotation.setFromAxisAngle(direction, angle).toArray());
  return new THREE.QuaternionKeyframeTrack(`${node.name}.quaternion`, times, values);
}

function piece(parent, geometry, hex, x, y, z, sx = 1, sy = 1, sz = 1) {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: hex, roughness: .92, flatShading: false }));
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  parent.add(mesh);
  return mesh;
}

const TAU = Math.PI * 2;
const vector = values => new THREE.Vector3(...values);
const axisX = new THREE.Vector3(1, 0, 0);
const coatMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .74 });

function loft(parent, rings, baseHex, lightHex, detail = 20) {
  const positions = [], colors = [], indices = [];
  const base = new THREE.Color(baseHex), light = new THREE.Color(lightHex);
  const color = new THREE.Color();
  const centers = rings.map(ring => vector(ring.slice(0, 3)));
  rings.forEach(([, , , rx, ry], i) => {
    const tangent = centers[Math.min(i + 1, rings.length - 1)].clone().sub(centers[Math.max(0, i - 1)]).normalize();
    const normal = tangent.clone().cross(axisX).normalize();
    for (let j = 0; j < detail; j++) {
      const theta = j * TAU / detail;
      const x = Math.cos(theta), y = Math.sin(theta);
      const point = centers[i].clone().addScaledVector(axisX, x * rx).addScaledVector(normal, y * ry);
      positions.push(...point);
      const sheen = .32 + .25 * Math.abs(y) + .12 * Math.sin(i * .95 + theta * 2) + .035 * Math.sin(theta*13 + i*4);
      color.copy(base).lerp(light, sheen);
      colors.push(color.r, color.g, color.b);
      if (i) {
        const a = (i - 1) * detail + j, b = (i - 1) * detail + (j + 1) % detail;
        indices.push(a, b, a + detail, b, b + detail, a + detail);
      }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  parent.add(new THREE.Mesh(geometry, coatMaterial));
}

function limb(parent, endpoints, r1, r2, color, segments = 10) {
  const start = vector(endpoints[0]), end = vector(endpoints[1]);
  const delta = end.clone().sub(start);
  const mesh = piece(parent, new THREE.CylinderGeometry(r2, r1, delta.length(), segments), color, ...start.clone().lerp(end,.5));
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0), delta.normalize());
}

function moose() {
  const group = new THREE.Group();
  group.name = 'Moose';
  const ball = new THREE.SphereGeometry(1,20,14);
  loft(group, [
    [0,1.52,-1.14,.025,.06],[0,1.58,-1.08,.29,.29],[0,1.64,-.87,.46,.44],
    [0,1.65,-.52,.51,.52],[0,1.64,-.15,.53,.57],[0,1.70,.25,.57,.64],
    [0,1.80,.55,.54,.66],[0,1.85,.78,.46,.56],[0,1.83,.99,.26,.37],[0,1.83,1.10,.02,.035]
  ], '#34221e', '#684c39');
  piece(group,ball,'#51382a',0,2.16,.46,.35,.34,.43).rotation.x=-.23;
  piece(group,ball,'#4f372b',0,1.63,-1.12,.075,.14,.14).rotation.x=-.17;

  const head = new THREE.Group();
  head.name = 'MooseHead';
  head.position.set(0,1.93,.79);
  group.add(head);
  loft(head, [
    [0,.00,-.17,.34,.25],[0,.14,.05,.35,.31],[0,.26,.27,.265,.29],
    [0,.215,.50,.21,.235],[0,.10,.69,.202,.212],[0,.015,.88,.205,.18],
    [0,-.033,1.02,.155,.115],[0,-.038,1.075,.027,.052]
  ], '#35231e', '#785848');
  piece(head,ball,'#47302a',0,-.135,.70,.178,.12,.305).rotation.x=-.06;
  const dewlap=piece(head,ball,'#44342b',0,-.28,.15,.109,.275,.12);
  dewlap.name='Dewlap';
  dewlap.rotation.x=-.34;
  piece(head,ball,'#674a3e',0,-.079,1.025,.113,.046,.041);
  const tracks = [motion(head, [0,.45,.90,1.35,1.8], [0,.039,-.018,.024,0], 'X')];
  for (const side of [-1,1]) {
    const ear = piece(head,ball,'#57463a',side*.27,.40,.19,.244,.085,.058);
    ear.rotation.set(.36,side*-.18,side*.38);
    const inside = piece(head,ball,'#817064',side*.31,.43,.228,.152,.044,.031);
    inside.rotation.copy(ear.rotation);
    piece(head,ball,'#211a18',side*.206,.247,.57,.026,.029,.042);
    piece(head,ball,'#786658',side*.195,.257,.545,.023,.006,.035);
    piece(head,ball,'#b2997e',side*.226,.256,.576,.007,.008,.009);
    piece(head,ball,'#453329',side*.145,-.097,.947,.018,.012,.084).rotation.y=side*.14;
    piece(head,ball,'#291d1b',side*.133,.010,1.013,.039,.021,.057).rotation.y=side*.32;

    const antlers = new THREE.Group();
    antlers.name = side === -1 ? 'AntlersLeft' : 'AntlersRight';
    head.add(antlers);
    const base = [side*.15,.47,.20], beam = [side*.49,.61,.20];
    limb(antlers,[base,beam],.080,.062,'#806755');
    const palm = new THREE.Shape();
    palm.moveTo(.02,0);
    palm.bezierCurveTo(.12,-.12,.42,-.11,.58,.06);
    palm.bezierCurveTo(.70,.17,.68,.29,.59,.37);
    palm.bezierCurveTo(.53,.32,.46,.39,.40,.48);
    palm.bezierCurveTo(.30,.42,.26,.34,.16,.29);
    palm.bezierCurveTo(.03,.21,-.01,.11,.02,0);
    const plate = new THREE.ExtrudeGeometry(palm,{depth:.044,bevelThickness:.018,bevelSize:.020,bevelSegments:2,steps:1,curveSegments:9});
    const palmMesh = piece(antlers,plate,'#977a5f',side*.42,.63,.21,side,1,1);
    palmMesh.rotation.set(-.29,side*.14,side*.09);
    palmMesh.updateMatrix();
    const branches = [
      [[.105,.223,.021],[.048,.392,.013],[.042,.472,.024]],
      [[.225,.288,.024],[.213,.465,.014],[.238,.55,.035]],
      [[.353,.377,.021],[.361,.561,.001],[.419,.653,.009]],
      [[.477,.335,.025],[.566,.507,.006],[.660,.545,.001]],
      [[.543,.252,.023],[.720,.347,.002],[.790,.387,.014]],
      [[.554,.122,.023],[.729,.170,.003],[.811,.227,.011]],
    ];
    for (const [a,b,c] of branches) {
      const place = coordinates => vector(coordinates).applyMatrix4(palmMesh.matrix).toArray();
      limb(antlers,[place(a),place(b)],.041,.024,'#94765d',8);
      limb(antlers,[place(b),place(c)],.026,.001,'#a38667',8);
    }

    for (const front of [false,true]) {
      const leg = new THREE.Group(), shin = new THREE.Group();
      leg.name = `Leg${side === 1 ? 'R' : 'L'}${front ? 'F' : 'H'}`;
      shin.name = `${leg.name}Shin`;
      leg.position.set(side*.35,1.47,front ? .63 : -.78);
      const knee = [0,-.66,front ? .035 : -.20];
      limb(leg,[[0,.15,0],knee],front ? .134 : .177,.066,'#503c32');
      piece(leg,ball,'#554236',0,-.12,front ? 0 : -.025,front ? .122 : .161,.31,.14);
      shin.position.set(...knee);
      const ankle = [0,-.57,front ? -.035 : .15];
      limb(shin,[[0,0,0],ankle],.073,.046,'#816d59');
      piece(shin,ball,'#756456',0,0,0,.079,.101,.082);
      limb(shin,[ankle,[0,-.716,front ? .045 : .20]],.052,.062,'#56483d',8);
      for (const toe of [-1,1]) piece(shin,ball,'#322b27',toe*.035,-.716,front ? .09 : .24,.036,.055,.096);
      leg.add(shin);
      group.add(leg);
      const phase = (front ? 0 : .8) + (side === 1 ? Math.PI : 0);
      const times = Array.from({length:13},(_,i)=>i*.15);
      const stride = times.map(t=>Math.sin(t/1.8*TAU+phase));
      tracks.push(motion(leg,times,stride.map(v=>v*.27),'X'));
      tracks.push(motion(shin,times,stride.map(v=>Math.max(0,v)*.48),'X'));
    }
  }
  return { group, animations: [new THREE.AnimationClip('Walk',1.8,tracks)] };
}

function maneGeometry(forelock) {
  const positions = [], colors = [], windA = [], windB = [], indices = [];
  const shades = ['#281915','#45291e','#603b29','#794d34','#91613e','#aa784d'].map(color=>new THREE.Color(color));
  const count = forelock ? 92 : 408;
  for (let i = 0; i < count; i++) {
    const t = (i * .618033989) % 1, u = (i * .754877666) % 1, v = (i * .56984029) % 1;
    const side = v > .26 ? 1 : -1;
    const shade = shades[Math.floor(u*shades.length)];
    const first = positions.length / 3;
    const rise = Math.min(1,t*4) * .104;
    const x = (v - .5) * (forelock ? .174 : .096);
    const y = forelock ? -.294 - .052*t : -.304 - t*.67 + rise;
    const z = forelock ? -1.088 + u*.074 : -.978 + t*.650 + rise;
    const length = forelock ? .085 + u*.104 : .105 + u*.28;
    for (let segment = 0; segment <= 7; segment++) {
      const p = segment / 7;
      const width = (forelock ? .0065 : .011) * (.46+v*.68) * (1 - .88*p);
      const px = x + side * length * p * (.80 + .24*Math.sin(3*p+t*5));
      const py = y + Math.sin(Math.PI*p)*(.034+v*.044) - length*p*p*(forelock ? .38 : .67);
      const pz = z + length*p*(forelock ? -.43 : .68) + Math.sin(p*9+t*11)*.018*p;
      for (const edge of [-1,1]) {
        positions.push(px + edge*width*.58,py + edge*width*.77,pz);
        const tone = .80 + .18*p + (edge + 1)*.12;
        colors.push(shade.r*tone,shade.g*tone,shade.b*tone);
        windA.push(p*p*(.05+ u*.11),p*p*(.025+ v*.065),p*p*.072);
        windB.push(-p*p*(.054+ v*.12),p*p*(.015+ u*.070),p*p*(.077+u*.045));
      }
      if (segment) {
        const a = first+(segment-1)*2;
        indices.push(a,a+2,a+1,a+1,a+2,a+3);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.morphTargetsRelative = true;
  geometry.morphAttributes.position = [windA,windB].map((positions,index)=>{
    const attribute = new THREE.Float32BufferAttribute(positions,3);
    attribute.name = index ? 'WindLeft' : 'WindRight';
    return attribute;
  });
  return geometry;
}

function horse() {
  const group = new THREE.Group();
  group.name = 'Horse';
  loft(group, [
    [0,-1.15,-.24,.32,.19],[0,-1.02,-.37,.29,.22],[0,-.89,-.49,.24,.224],
    [0,-.75,-.61,.197,.197],[0,-.61,-.75,.162,.17],[0,-.46,-.91,.139,.13],
    [0,-.36,-1.03,.122,.107],[0,-.336,-1.105,.04,.039]
  ], '#6b3520', '#af704b', 26);
  loft(group, [
    [0,-.329,-.974,.025,.040],[0,-.336,-1.025,.113,.091],[0,-.367,-1.133,.140,.114],
    [0,-.401,-1.208,.111,.103],[0,-.449,-1.291,.084,.092],[0,-.508,-1.397,.072,.083],
    [0,-.553,-1.493,.080,.063],[0,-.559,-1.526,.013,.022]
  ], '#714229', '#bd7e58', 26);
  const ball = new THREE.SphereGeometry(1,18,12);
  const hairMaterial = new THREE.MeshStandardMaterial({ vertexColors:true,roughness:.54,side:THREE.DoubleSide });
  for (const isForelock of [false,true]) {
    const hair = new THREE.Mesh(maneGeometry(isForelock),hairMaterial);
    hair.name = isForelock ? 'Forelock' : 'Mane';
    group.add(hair);
  }
  for (const side of [-1, 1]) {
    piece(group,ball,'#291e1b',side*.118,-.398,-1.17,.018,.023,.033);
    piece(group,ball,'#9d7352',side*.134,-.391,-1.18,.004,.005,.006);
    piece(group,ball,'#4c3229',side*.061,-.537,-1.451,.022,.012,.038).rotation.x=-.3;
    const ear = new THREE.Group();
    ear.name = side < 0 ? 'LeftEar' : 'RightEar';
    ear.position.set(side*.091,-.310,-1.074);
    ear.rotation.z = -side*.17;
    loft(ear, [
      [0,-.020,0,.031,.027],[0,.031,-.004,.041,.029],[0,.081,-.012,.036,.022],
      [0,.125,-.021,.027,.017],[0,.170,-.026,.015,.011],[0,.196,-.034,.002,.003]
    ], '#683620', '#a86b4a', 16);
    const cup = piece(ear,ball,'#613c31',0,.085,.013,.027,.071,.012);
    cup.rotation.x = -.12;
    piece(ear,ball,'#4d2e22',0,.050,.018,.023,.027,.014);
    group.add(ear);
  }
  const tracks = [
    motion(group.getObjectByName('LeftEar'), [0,.9,1.7,2.1,3.2,4], [.17,.25,.16,.32,.21,.17], 'Z'),
    motion(group.getObjectByName('RightEar'), [0,1.0,1.8,2.45,3.05,4], [-.17,-.20,-.31,-.17,-.24,-.17], 'Z')
  ];
  return { group, animations: [new THREE.AnimationClip('Ears',4,tracks)] };
}

function trailHorse() {
  const group = new THREE.Group();
  group.name = 'Juniper';
  const ball = new THREE.SphereGeometry(1,18,12);
  const base = '#613c2d', light = '#a16c4c';
  loft(group, [
    [0,1.35,-1.09,.012,.020],[0,1.37,-.98,.29,.35],[0,1.35,-.68,.39,.44],
    [0,1.32,-.35,.39,.42],[0,1.32,.05,.39,.44],[0,1.34,.45,.37,.43],
    [0,1.31,.76,.21,.36],[0,1.30,.89,.02,.04]
  ],base,light);
  loft(group, [
    [0,1.16,.46,.29,.22],[0,1.46,.51,.29,.28],[0,1.69,.62,.23,.20],
    [0,1.93,.78,.15,.16],[0,2.09,.86,.13,.12],[0,2.19,.89,.02,.025]
  ],base,light);
  const head = new THREE.Group();
  head.name='JuniperHead';
  head.position.set(0,2.04,.79);
  group.add(head);
  loft(head, [
    [0,.09,-.028,.018,.028],[0,.11,.042,.122,.135],[0,.07,.164,.145,.135],
    [0,.025,.264,.107,.119],[0,-.052,.347,.09,.103],[0,-.139,.445,.104,.086],
    [0,-.149,.516,.021,.035]
  ],base,light);
  piece(head,ball,'#513b2e',0,-.153,.461,.102,.077,.087);
  for(const side of [-1,1]){
    const ear=piece(head,ball,base,side*.092,.286,.054,.049,.146,.036);
    ear.rotation.z=-side*.23;
    piece(head,ball,'#36281f',side*.119,.303,.071,.024,.075,.015).rotation.z=-side*.23;
    piece(head,ball,'#9d6545',side*.126,.096,.221,.026,.030,.043);
    piece(head,ball,'#251c17',side*.138,.094,.222,.019,.020,.031);
    piece(head,ball,'#e0b493',side*.153,.102,.232,.005,.006,.006);
    piece(head,ball,'#382b22',side*.068,-.112,.497,.021,.015,.020);
    for (const front of [false,true]){
      const z=front?.56:-.77,x=side*.248;
      const knee=[x,.76,z+(front?.025:-.14)];
      const ankle=[x,.16,z+(front?.074:-.035)];
      limb(group,[[x,1.39,z],knee],front?.132:.175,.054,base);
      limb(group,[knee,ankle],.060,.043,'#634334');
      piece(group,ball,'#70503b',...knee,.066,.080,.071);
      piece(group,ball,'#3d332a',x,.091,ankle[2]+.034,.078,.086,.096);
    }
  }
  const mane=new THREE.Group();
  mane.name='JuniperMane';
  mane.position.set(0,1.75,.49);
  group.add(mane);
  for(let i=0;i<48;i++){
    const p=i/47, y=2.10-p*.54, z=.73-p*.53;
    const strand=piece(mane,ball,i%3?'#483026':'#704a35',.029+Math.sin(i*2.4)*.047,y-1.75,z-.49,.036,.16+Math.sin(i*1.9)*.043,.046);
    strand.rotation.set(-.64,0,.24+Math.sin(i)*.13);
  }
  const tailRoot=new THREE.Group();
  tailRoot.name='JuniperTail';
  tailRoot.position.set(0,1.28,-1.06);
  group.add(tailRoot);
  for(let i=0;i<35;i++){
    const angle=i*2.4;
    const tail=piece(tailRoot,ball,i%3?'#483229':'#684633',Math.cos(angle)*.063,-.34-Math.sin(i)*.081,-.059+Math.sin(angle)*.052,.019,.392,.027);
    tail.rotation.x=.30+Math.sin(i)*.24;
  }

  const tack=new THREE.Group();
  tack.name='SaddleFit';
  group.add(tack);
  const blanket=piece(tack,ball,'#7b7752',0,1.69,-.14,.37,.09,.40);
  blanket.rotation.x=-.04;
  piece(tack,ball,'#503125',0,1.78,-.16,.269,.14,.33);
  piece(tack,ball,'#644032',0,1.88,.115,.21,.103,.082);
  for(const side of [-1,1]){
    piece(tack,ball,'#603d2e',side*.31,1.50,-.075,.075,.285,.175).rotation.z=side*.20;
    limb(tack,[[side*.324,1.59,-.07],[side*.361,1.25,-.08]],.032,.025,'#533b2a');
    torus(tack,side*.36,1.18,-.08);
  }
  return { group, animations:[new THREE.AnimationClip('Idle',4.8,[
    motion(head,[0,1.2,2.4,3.6,4.8],[0,.08,-.045,.04,0],'X')
  ])] };
}

function torus(parent,x,y,z){
  const ring=piece(parent,new THREE.TorusGeometry(.071,.012,6,15),'#77716a',x,y,z,1,1.22,1);
  ring.rotation.y=Math.PI/2;
}

function wolf() {
  const group=new THREE.Group();
  group.name='Wolf';
  const ball=new THREE.SphereGeometry(1,14,9);
  const grey='#635e57', ash='#909088', dark='#464746';
  loft(group,[
    [0,.63,-.62,.024,.04],[0,.65,-.55,.15,.20],[0,.67,-.36,.17,.22],
    [0,.64,-.08,.15,.22],[0,.69,.23,.20,.27],[0,.70,.43,.16,.23],
    [0,.73,.60,.04,.071]
  ],grey,ash,18);
  loft(group,[
    [0,.63,.28,.16,.20],[0,.78,.38,.18,.23],[0,.89,.50,.134,.158],
    [0,1.00,.60,.074,.088]
  ],dark,ash,18);
  const head=new THREE.Group();
  head.name='WolfHead';
  head.position.set(0,.92,.54);
  group.add(head);
  loft(head,[
    [0,.04,-.14,.035,.055],[0,.06,-.05,.13,.13],[0,.049,.08,.113,.123],
    [0,.009,.16,.064,.067],[0,-.026,.30,.044,.046],[0,-.025,.347,.018,.026]
  ],grey,'#a0998c',18);
  piece(head,ball,'#2a2b29',0,-.022,.319,.047,.036,.038);
  piece(head,ball,'#8a8276',0,-.070,.20,.060,.036,.103);
  const tail=new THREE.Group();
  tail.name='WolfTail';
  tail.position.set(0,.69,-.53);
  group.add(tail);
  loft(tail,[
    [0,0,0,.055,.071],[0,-.095,-.13,.079,.085],[0,-.21,-.26,.079,.08],
    [0,-.29,-.38,.049,.055],[0,-.35,-.47,.012,.018]
  ],dark,grey,14);
  const tracks=[
    motion(head,[0,.3,.6,.9,1.2],[0,.039,-.027,.02,0],'X'),
    motion(tail,[0,.3,.6,.9,1.2],[-.08,.10,.13,-.07,-.08],'Z')
  ];
  for(const side of [-1,1]){
    const ear=piece(head,new THREE.ConeGeometry(.078,.235,9),dark,side*.086,.194,-.016,.74,1,.65);
    ear.rotation.z=-side*.21;
    ear.rotation.x=.13;
    piece(head,ball,'#a48f73',side*.101,.188,.014,.029,.061,.013).rotation.z=-side*.23;
    piece(head,ball,'#b29a5b',side*.098,.066,.127,.014,.015,.019);
    piece(head,ball,'#262622',side*.108,.066,.133,.008,.009,.009);
    for(const front of [true,false]){
      const leg=new THREE.Group(), lower=new THREE.Group();
      leg.name=`WolfLeg${side<0?'L':'R'}${front?'F':'H'}`;
      lower.name=leg.name+'Hock';
      leg.position.set(side*.14,.59,front?.33:-.39);
      const joint=[0,-.25,front?.035:-.093];
      limb(leg,[[0,.08,0],joint],front?.069:.096,.045,grey);
      lower.position.set(...joint);
      limb(lower,[[0,0,0],[0,-.27,.026]],.046,.031,ash);
      piece(lower,ball,dark,0,-.299,.058,.053,.041,.083);
      leg.add(lower);
      group.add(leg);
      const t=[0,.15,.30,.45,.60,.75,.90,1.05,1.20];
      const phase=(side<0?Math.PI:0)+(front?0:Math.PI*.78);
      const step=t.map(time=>Math.sin(time/1.2*TAU+phase));
      tracks.push(motion(leg,t,step.map(value=>value*.49),'X'));
      tracks.push(motion(lower,t,step.map(value=>Math.max(0,value)*.60),'X'));
    }
  }
  return {group,animations:[new THREE.AnimationClip('Wolf trot',1.2,tracks)]};
}

for (const [name, makeModel] of [['moose', moose], ['horse', horse], ['juniper', trailHorse], ['wolf', wolf]]) {
  const { group, animations } = makeModel();
  const binary = await new GLTFExporter().parseAsync(group, { binary: true, animations });
  await writeFile(new URL(`../assets/models/${name}.glb`, import.meta.url), new Uint8Array(binary));
}
