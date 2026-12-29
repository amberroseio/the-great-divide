import { heightAt, noise } from './world-data.js?v=8';

export const supplies = {
  hammer: { name: 'Survey hammer', mark: '⚒', note: 'The surveyor’s hammer opens up the workbench.' },
  wood: { name: 'Wood', mark: '▥' },
  fiber: { name: 'Reed cordage', mark: '≋' },
  iron: { name: 'Iron wedge', mark: '◇' },
  stone: { name: 'Stone', mark: '◆' },
  leather: { name: 'Salvaged leather', mark: '▰' },
  clay: { name: 'Lake clay', mark: '✦' },
  forage: { name: 'Sweet willow', mark: '⌁', note: 'Offer it to the horse and moose.' },
  roots: { name: 'Wild roots', mark: '✿' },
  berries: { name: 'Wild strawberries', mark: '✿', food: 14 },
  carrots: { name: 'Garden carrots', mark: '✿', food: 26 },
  rod: { name: 'Fishing rod', mark: '⌁' },
  trout: { name: 'Rainbow trout', mark: '≋', note: 'Cook it in the clay oven.' },
  seaBass: { name: 'Sea bass', mark: '≋', note: 'Cook it in the clay oven.' },
  cookedTrout: { name:'Cooked trout', mark:'≋', food:52 },
  cookedBass: { name:'Cooked sea bass', mark:'≋', food:60 },
  pick: { name: 'Rock pick', mark: '⚒' },
  hatchet: { name: 'Hatchet', mark: '⚒' },
  shovel: { name: 'Clay spade', mark: '♠' },
  saddle: { name: 'Saddle', mark: '▱' },
  pail: { name: 'Wooden pail', mark: '▤' },
  milk: { name: 'Moose milk', mark: '◈', food: 38 },
  meal: { name: 'Roasted roots', mark: '✿', food: 54 },
  brick: { name: 'Fired bricks', mark: '▤' }
};

export const camp = {
  hammer: { id: 'hammer', kind: 'hammer', name: 'Survey pack', x: -9.4, z: 133.7, reach: 3.1 },
  bench: { id: 'bench', kind: 'bench', name: 'Survey workbench', x: -16.2, z: 135.5, reach: 3.6 },
  cave: { id: 'refuge', kind: 'rest', name: 'Rock refuge', x: -23.6, z: 139.5, reach: 3.1 },
  fire: { id: 'fire', kind: 'rest', name: 'Campfire', x: -23.6, z: 143.0, reach: 3.5 },
  shelter: { id: 'shelter', kind: 'rest', name: 'Brush shelter', x: -21.1, z: 146.4, reach: 3.6 },
  oven: { id: 'oven', kind: 'oven', name: 'Clay oven', x: -27.4, z: 139, reach: 3.6 },
  hut: { id: 'hut', kind: 'rest', name: 'Clay-plastered hut', x: -34, z: 145.5, reach: 3.7 },
  cabin: { id: 'cabin', kind: 'rest', name: 'Log cabin', x: -32, z: 154.3, reach: 4 },
  garden: { id:'garden', kind:'garden', name:'Camp garden', x:-11.7, z:149.5, reach:4.5 },
  horse: { id: 'horse', kind: 'horse', name: 'Juniper', x: -33.4, z: 115.2, reach: 3.7 },
  bull: { id:'bull', kind:'bull', name:'Alder', x:-67, z:108, reach:4.8 },
  moose: { id: 'moose', kind: 'moose', name: 'Willow', x: -54.4, z: 96.4, reach: 4.6 }
};

export const resourceKinds = {
  wood: { name: 'Fallen limbs', action: 'Gather wood', skill: 'Snap and bundle', quantity: 4 },
  stone: { name: 'Fractured stone', action: 'Chip stone', skill: 'Strike the seam', tool: 'pick', quantity: 4 },
  fiber: { name: 'Cordage reeds', action: 'Strip reeds', skill: 'Pull the fibers free', quantity: 3 },
  forage: { name: 'Sweet willow', action: 'Gather willow', skill: 'Clip the young shoots', quantity: 3 },
  berries: { name:'Wild strawberries', action:'Pick wild strawberries', skill:'Pick the ripe berries without bruising them', quantity:2 },
  roots: { name: 'Wild roots', action: 'Gather roots', skill: 'Loosen the soil', quantity: 3 },
  clay: { name: 'Lakebed clay', action: 'Dig lake clay', skill: 'Lift the clay with the spade', tool: 'shovel', quantity: 5 },
  leather: { name: 'Abandoned tack', action: 'Salvage leather', skill: 'Untie the leather rolls', quantity: 3 }
};

const deposits = {
  wood: [[-22,132],[14,125],[-37,121],[-77,66],[-118,34],[54,-115],[103,-64]],
  stone: [[-13,149],[-37,124],[-56,105],[-91,73],[-83,-65],[65,-155],[129,-129]],
  fiber: [[-10,117],[2,116],[-38,106],[-64,77],[57,-43],[-32,-124]],
  forage: [[-31,115],[-50,103],[-59,87],[-98,33],[75,-68],[-41,-129]],
  berries: [[-3,126],[-32,119],[-59,91],[-114,8]],
  roots: [[-31,122],[-9,126],[-59,103],[-109,30],[-117,-11]],
  clay: [[-9,105],[7,102],[21,101],[-24,79],[-48,29],[16,-101]],
  leather: [[-39,107]]
};
export const resources = Object.entries(deposits).flatMap(([kind, points]) =>
  points.map(([x,z], i) => ({ id: kind + i, kind, name: resourceKinds[kind].name, x, z, homeX:x, homeZ:z, respawnAt:0, generation:0, reach: kind === 'clay' ? 4.2 : 3.6 }))
);

const construction = {
  fire: [
    { name:'Lay the hearth ring', costs:{}, note:'Set loose stones in a ring on cleared ground.' },
    { name:'Lay dry tinder', costs:{ wood:3, fiber:1 }, note:'Arrange reed fibers and split kindling inside the ring.' },
    { name:'Strike the first spark', costs:{}, note:'Use the surveyor’s flint and steel to light the tinder.' }
  ],
  shelter: [
    { name:'Set the shelter posts', costs:{ wood:3 }, note:'Plant the main supports on level ground.' },
    { name:'Lash the frame', costs:{ wood:2, fiber:2 }, note:'Brace the uprights and lash the rafters.' },
    { name:'Thatch the shelter', costs:{ wood:2, fiber:2 }, note:'Overlap the brush and reed bundles so water sheds downhill.' }
  ],
  oven: [
    { name:'Set the stone hearth', costs:{ stone:4 }, note:'Stack the footing and level the hearth bed.' },
    { name:'Shape the clay dome', costs:{ clay:6 }, note:'Build a dome over a packed-earth form and cut its mouth.' },
    { name:'Cure the oven', costs:{ wood:2 }, note:'Dry the clay gently with a small fire before using the oven.' }
  ],
  hut: [
    { name:'Set the hut posts', costs:{ wood:4, stone:2 }, note:'Seat the posts on stones to keep them out of wet ground.' },
    { name:'Weave the wattle walls', costs:{ wood:3, fiber:3 }, note:'Weave flexible branches between the posts.' },
    { name:'Daub the walls', costs:{ clay:12, fiber:2 }, note:'Press clay and fiber into both sides of the woven walls.' },
    { name:'Roof the hut', costs:{ wood:3, fiber:2 }, note:'Fit a pitched roof and leave a gap to vent the interior.' }
  ],
  cabin: [
    { name:'Level the cabin footing', costs:{ stone:8 }, note:'Lay a dry stone base to keep the first logs clear of the ground.' },
    { name:'Hew the sill logs', costs:{ wood:6 }, note:'Square and notch the sill logs before laying the floor.' },
    { name:'Raise the log walls', costs:{ wood:12 }, note:'Stack and notch the logs, leaving a door and window opening.' },
    { name:'Fit the rafters', costs:{ wood:6, fiber:2 }, note:'Set a ridge beam and fasten the rafters in pairs.' },
    { name:'Roof the cabin', costs:{ wood:6 }, note:'Lay split shakes from eave to ridge to shed snow and rain.' },
    { name:'Finish the hearth and shutters', costs:{ stone:4, brick:8, wood:3 }, note:'Set the fireplace and chimney, then hang the wooden shutters.' }
  ]
};

export const recipes = [
  { id:'rod', name:'Fishing rod', station:'bench', costs:{wood:2,fiber:2}, note:'Bind reed cordage to a springy branch for shore fishing.' },
  { id: 'fire', name: 'Campfire', station: 'bench', note: 'Lay a stone-ring fire at the mouth of the rock refuge.' },
  { id: 'pick', name: 'Rock pick', station: 'bench', costs: { wood: 2, iron: 1 }, note: 'Mount the salvaged iron wedge on a hardwood handle.' },
  { id: 'shelter', name: 'Brush shelter', station: 'bench', requires: 'fire', note: 'A lashed frame and a weather-shedding brush roof.' },
  { id: 'hatchet', name: 'Hatchet', station: 'bench', costs: { wood: 2, stone: 2 }, note: 'Split heavier deadwood and gather two extra wood per bundle.' },
  { id: 'shovel', name: 'Clay spade', station: 'bench', costs: { wood: 2, stone: 2, fiber: 1 }, note: 'Dig fine clay from the shallows of Willow Lake.' },
  { id: 'saddle', name: 'Saddle', station: 'bench', costs: { wood: 3, leather: 3, fiber: 2 }, note: 'Shape a wooden saddle tree and stitch on the salvaged leather and girth.' },
  { id: 'pail', name: 'Wooden pail', station: 'bench', costs: { wood: 2, fiber: 1 }, note: 'Fit wooden staves into a pail to carry Willow’s milk.' },
  { id: 'oven', name: 'Clay oven', station: 'bench', requires: 'shelter', note: 'A clay dome on a stone hearth for roasting and firing bricks.' },
  { id: 'hut', name: 'Clay-plastered hut', station: 'bench', requires: 'shelter', note: 'Woven timber walls sealed with clay and reed fiber.' },
  { id: 'cabin', name: 'Log cabin', station: 'bench', requires: 'hut', note: 'A six-stage winter home with a stone footing and a fired-brick chimney.' },
  { id: 'meal', name: 'Roasted roots', station: 'oven', costs: { roots: 2, wood: 1 }, note: 'Roast roots in the clay oven for a filling trail meal.', repeat: true },
  { id:'cookedTrout', name:'Cooked trout', station:'oven', costs:{trout:1,wood:1}, repeat:true, note:'Roast a lake trout.' },
  { id:'cookedBass', name:'Cooked sea bass', station:'oven', costs:{seaBass:1,wood:1}, repeat:true, note:'Roast a sea bass from Tideglass Bay.' },
  { id: 'brick', name: 'Fired bricks', station: 'oven', costs: { clay: 3, wood: 1 }, quantity: 2, note: 'Fire two dry clay bricks for the cabin chimney.', repeat: true }
].map(recipe => ({ ...recipe, steps: construction[recipe.id] || null }));
export const recipeById = Object.fromEntries(recipes.map(recipe => [recipe.id, recipe]));

const saveKey = 'great-divide-survival-v1';
export const survival = {
  inventory: {}, built: {}, plans: {}, salvaged: false, sheltered: false, occupied: false, horseTrust: 0, mooseTrust: 0, tacked: false,
  bullTrust: 0, missedSleep: false, rode: false, milked: false, broughtMoose: false, energy: 100, garden:{ stage:0, readyAt:0 }
};
export function loadSurvival() {
  try {
    const saved = JSON.parse(localStorage.getItem(saveKey) || '{}');
    for (const key of Object.keys(supplies)) {
      const amount = saved?.inventory?.[key];
      if (Number.isSafeInteger(amount) && amount > 0) survival.inventory[key] = amount;
    }
    for (const { id, steps } of recipes) {
      if (!steps) continue;
      const progress = saved?.plans?.[id];
      if (Number.isInteger(progress) && progress >= 0 && progress <= steps.length) survival.plans[id] = progress;
      if (progress === steps.length || saved?.built?.[id] === true) survival.built[id] = true;
    }
    for (const key of ['tacked','rode','milked','broughtMoose','occupied','salvaged','sheltered','missedSleep']) survival[key] = saved?.[key] === true;
    for (const key of ['horseTrust', 'mooseTrust', 'bullTrust']) {
      if ([0,1,2].includes(saved?.[key])) survival[key] = saved[key];
    }
    if (saved?.bullTrust===undefined && (survival.mooseTrust>0 || survival.milked)) survival.bullTrust=2;
    for (const node of resources) {
      const record=saved?.resourcePatches?.[node.id];
      if (!Number.isSafeInteger(record?.generation) || record.generation<1) continue;
      if (!Number.isFinite(record.x) || !Number.isFinite(record.z) ||
          Math.hypot(record.x-node.homeX,record.z-node.homeZ)>16 || !Number.isFinite(record.respawnAt)) continue;
      Object.assign(node,{x:record.x,z:record.z,generation:record.generation,respawnAt:record.respawnAt});
    }
    renewResources();
    if ([1,2].includes(saved?.garden?.stage)) {
      survival.garden={ stage:saved.garden.stage, readyAt:Number.isFinite(saved.garden.readyAt) ? saved.garden.readyAt : 0 };
    }
    if (Number.isFinite(saved?.energy)) survival.energy = Math.max(0, Math.min(100, saved.energy));
  } catch {
    // A fresh camp is playable when local storage is unavailable.
  }
}

export function saveSurvival() {
  const resourcePatches=Object.fromEntries(resources.filter(node=>node.generation>0).map(node=>[
    node.id, { x:node.x, z:node.z, generation:node.generation, respawnAt:node.respawnAt }
  ]));
  try { localStorage.setItem(saveKey, JSON.stringify({...survival,resourcePatches})); } catch { /* Play can continue in memory. */ }
}

export const count = id => survival.inventory[id] || 0;
export function add(id, amount = 1) {
  if (!supplies[id]) return;
  survival.inventory[id] = Math.max(0, count(id) + amount);
}
export function hasRecipe(recipe) {
  return recipe.steps ? Boolean(survival.built[recipe.id]) : !recipe.repeat && count(recipe.id) > 0;
}
export function recipeBlock(recipe) {
  if (hasRecipe(recipe)) return recipe.steps ? 'Built' : 'Crafted';
  if (recipe.station === 'bench' && !count('hammer')) return 'Find the survey hammer first';
  if (recipe.station === 'oven' && !survival.built.oven) return 'Build the clay oven first';
  if (recipe.id === 'cabin' && !survival.built.oven) return 'Build the clay oven to fire chimney bricks';
  if (recipe.requires && !survival.built[recipe.requires]) return 'Build the ' + recipes.find(r => r.id === recipe.requires).name.toLowerCase() + ' first';
  if (recipe.steps) return survival.plans[recipe.id] === undefined ? '' : 'Build site is marked';
  if (!canAfford(recipe.costs)) return 'Gather the remaining materials';
  return '';
}
export const canAfford = costs => Object.entries(costs).every(([id, amount]) => count(id) >= amount);
const spend = costs => Object.entries(costs).forEach(([id, amount]) => add(id, -amount));
export const nextBuildStep = recipe => recipe.steps?.[survival.plans[recipe.id]];

export function makeRecipe(recipe) {
  if (recipeBlock(recipe)) return false;
  if (recipe.steps) survival.plans[recipe.id] = 0;
  else {
    spend(recipe.costs);
    add(recipe.id, recipe.quantity || 1);
  }
  saveSurvival();
  return true;
}

export function finishBuildStep(recipe, step) {
  if (nextBuildStep(recipe) !== step || !canAfford(step.costs)) return false;
  spend(step.costs);
  survival.plans[recipe.id]++;
  if (!nextBuildStep(recipe)) survival.built[recipe.id] = true;
  saveSurvival();
  return true;
}

export function depleteResource(node) {
  if (node.kind==='leather') return;
  node.generation++;
  node.respawnAt=Date.now()+(node.kind==='wood' || node.kind==='stone' ? 110_000 : 75_000);
}

export function renewResources(now=Date.now()) {
  let changed=false;
  for (const node of resources) {
    if (!node.respawnAt || now<node.respawnAt) continue;
    const angle=noise(node.homeX+node.generation*2.71,node.homeZ)*Math.PI*2;
    for(let candidate=0;candidate<18;candidate++){
      const a=angle+candidate*2.39996;
      const radius=6+candidate%4*2;
      const x=node.homeX+Math.cos(a)*radius, z=node.homeZ+Math.sin(a)*radius;
      const bed=heightAt(x,z);
      if (node.kind==='clay' ? bed>-.85 || bed< -8 : bed<.12) continue;
      if (Math.hypot(x-node.x,z-node.z)<4) continue;
      if (resources.some(other=>other!==node && Math.hypot(x-other.x,z-other.z)<2.1)) continue;
      if (Object.values(camp).some(site=>Math.hypot(x-site.x,z-site.z)<3.8)) continue;
      Object.assign(node,{x,z});
      break;
    }
    node.respawnAt=0;
    changed=true;
  }
  if (changed) saveSurvival();
}

export function nearestResource(id, player) {
  let nearest;
  let distance = Infinity;
  for (const node of resources) {
    if (node.kind !== id || node.respawnAt) continue;
    const d = Math.hypot(node.x - player.x, node.z - player.z);
    if (d < distance) {
      nearest = node;
      distance = d;
    }
  }
  return nearest;
}

export const chapters = [
  { id:'hammer', title:'The empty camp', note:'A storm took the survey camp. Find the hammer in the pack the surveyor left by the trail.', complete:()=>count('hammer')>0 },
  { id:'refuge', title:'Under the overhang', note:'Take a breath in the surveyor’s rock refuge before setting up camp.', complete:()=>survival.sheltered },
  { id:'fire', title:'Fire in the refuge', note:'Start a fire outside the rock refuge. Warmth and a place to rest come first.', complete:()=>survival.built.fire },
  { id:'pick', title:'Tools of the valley', note:'Use the survey hammer and the iron wedge to make a rock pick.', complete:()=>count('pick')>0 },
  { id:'shelter', title:'A roof before night', note:'Lash a brush shelter as your first home above ground.', complete:()=>survival.built.shelter },
  { id:'saddle', title:'The patient horse', note:'Salvage the old tack and craft a saddle for Juniper.', complete:()=>count('saddle')>0 },
  { id:'horse', title:'A partner on the trail', note:'Earn Juniper’s trust with two calm offerings. Fit the saddle and take your first ride.', complete:()=>survival.rode },
  { id:'moose', title:'At Willow Crossing', note:'Earn Alder’s trust before approaching Willow. Collect her milk in a pail and lead her back from horseback.', complete:()=>survival.broughtMoose },
  { id:'oven', title:'Clay from the shallows', note:'Make a spade, dig lakebed clay, and build a clay oven that can roast roots and fire bricks.', complete:()=>survival.built.oven },
  { id:'hut', title:'Walls of earth', note:'Build a woven frame and plaster it with reed fiber and clay.', complete:()=>survival.built.hut },
  { id:'cabin', title:'A home for winter', note:'Raise a log cabin with a stone footing and a fired-brick chimney.', complete:()=>survival.occupied }
];

export function storyGoal(player, animals) {
  const chapter = chapters.find(chapter => !chapter.complete());
  if (!chapter) return { title:'A home in the Divide', action:'Camp is ready for winter.', target:null };
  const goal = (action, target) => ({ title:chapter.title, action, target });
  function craft(id) {
    const recipe = recipeById[id];
    if (recipe.steps && survival.built[id]) return goal('Rest in your new log cabin', camp.cabin);
    if (recipe.steps && survival.plans[id] === undefined) return goal('Plan the ' + recipe.name.toLowerCase(), camp.bench);
    const step = nextBuildStep(recipe);
    for (const [item, amount] of Object.entries(step?.costs ?? recipe.costs)) {
      if (count(item) >= amount) continue;
      const needed = resourceKinds[item];
      if (needed?.tool && !count(needed.tool)) return craft(needed.tool);
      if (needed) return goal('Gather ' + supplies[item].name.toLowerCase(), nearestResource(item,player));
      if (item === 'brick') return craft('brick');
    }
    if (step) return goal(step.name, camp[recipe.id]);
    return goal('Craft ' + recipe.name.toLowerCase(), camp[recipe.station]);
  }
  switch (chapter.id) {
    case 'hammer': return goal('Find the survey hammer', camp.hammer);
    case 'refuge': return goal('Rest in the rock refuge', camp.cave);
    case 'horse':
      if (survival.horseTrust < 2) return count('forage') ? goal('Offer willow to Juniper', animals.horse)
        : goal('Gather sweet willow for Juniper', nearestResource('forage',player));
      return goal(survival.tacked ? 'Mount Juniper' : 'Fit Juniper’s saddle', animals.horse);
    case 'moose':
      if (survival.bullTrust < 2) return count('forage') ? goal('Offer willow to Alder', animals.bull)
        : goal('Gather sweet willow for Alder', nearestResource('forage',player));
      if (survival.mooseTrust < 2) return count('forage') ? goal('Offer willow to Willow', animals.moose)
        : goal('Gather sweet willow for the moose', nearestResource('forage',player));
      if (!count('pail')) return craft('pail');
      if (!survival.milked) return goal('Collect Willow’s milk', animals.moose);
      if (!player.mounted) return goal('Mount Juniper to lead Willow', animals.horse);
      return player.leading ? goal('Bring Willow to camp', camp.fire) : goal('Lead Willow from horseback', animals.moose);
    default: return craft(chapter.id);
  }
}
