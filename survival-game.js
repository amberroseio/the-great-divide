import {
  add, camp, canAfford, chapters, count, depleteResource, finishBuildStep, loadSurvival, makeRecipe,
  nextBuildStep, recipeBlock, recipes, recipeById, renewResources, resourceKinds, resources, saveSurvival,
  storyGoal, supplies, survival
} from './survival.js?v=4';
import { dwellings, onFloor } from './camp-ground.js';
import { isNight } from './daylight.js?v=2';
import { heightAt, shoreSpots } from './world-data.js?v=8';

const $ = id => document.getElementById(id);
const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const sites = [camp.fire,camp.shelter,camp.oven,camp.hut,camp.cabin];
const recipePanels = { bench:'Workbench', oven:'Clay oven' };

function element(tag, text, className) {
  const el=document.createElement(tag);
  if (text) el.textContent=text;
  if (className) el.className=className;
  return el;
}
function costText(costs) {
  return Object.entries(costs).map(([id,amount])=>`${supplies[id].name} ${Math.min(count(id),amount)}/${amount}`).join(' · ');
}
function shortfall(costs) {
  return Object.entries(costs).filter(([id,amount])=>count(id)<amount)
    .map(([id,amount])=>`${amount-count(id)} ${supplies[id].name.toLowerCase()}`).join(', ');
}

export function setupSurvival({ player, keys, notify, showPanel, closePanel, refreshPanel, onMounted, reduced, sleepUntilMorning }) {
  loadSurvival();
  const animals = {
    horse:{ ...camp.horse, yaw:-.72 },
    moose:{ ...camp.moose, yaw:.45, moving:false },
    bull:{ ...camp.bull, yaw:.8, moving:false, chasing:false }
  };
  player.animals=animals;
  let task;
  let interaction;
  let goal=storyGoal(player,animals);
  let lastGoal;
  let lastPrompt;
  let lastMilk=-60;
  let lastRest=-60;
  const lastCatch=new Map();
  let clock=0;
  let nextRenewal=0;
  let night=false;
  let awakeAtNight=0;
  const maxEnergy=()=>survival.missedSleep?75:100;
  let workshopResult='';
  const touchInput=matchMedia('(pointer: coarse)');

  function stopTask() {
    task=undefined;
    $('work-task').hidden=true;
    keys.clear();
  }
  function updateTask() {
    if (!task) return;
    const period = reduced.matches ? 2.85 : 1.90;
    const travel=(task.elapsed/period+.07)%1;
    task.position=travel<.5 ? travel*2 : (1-travel)*2;
    const centers=[.43,.68,.54,.36];
    task.center=centers[task.hit%centers.length];
    task.radius=Math.min(.235,(reduced.matches?.149:.113)+task.misses*.027);
    $('work-track').classList.toggle('in-zone', Math.abs(task.position-task.center)<=task.radius);
    $('work-cursor').style.left=`${task.position*100}%`;
    $('work-zone').style.left=`${(task.center-task.radius)*100}%`;
    $('work-zone').style.width=`${task.radius*200}%`;
  }
  function needsEnergy(cost) {
    return survival.energy + .001 < cost;
  }
  function spendEnergy(cost) {
    survival.energy=Math.max(0,survival.energy-cost);
    saveSurvival();
  }
  function beginTask(name, note, beats, done, energyPerHit=4, cues=[]) {
    if (task) return;
    const cost=beats*energyPerHit;
    if (needsEnergy(cost)) {
      notify('Too tired',name,`This needs ${cost}% energy. Rest at camp or eat something from your pack.`);
      return;
    }
    keys.clear();
    document.exitPointerLock?.();
    task={beats, done, energyPerHit, cues, hit:0, misses:0, elapsed:0};
    $('work-title').textContent=name;
    $('work-note').textContent=`${note} · ${energyPerHit}% energy per hit`;
    $('work-count').textContent=`0 of ${beats} hits`;
    $('work-feedback').textContent=cues[0] ?? 'Watch the marker move, then time your first hit.';
    $('work-task').hidden=false;
    updateTask();
  }
  function pulse() {
    if (!task) return;
    if (Math.abs(task.position-task.center)>task.radius) {
      task.misses++;
      $('work-feedback').textContent='Missed. Wait for the marker to return to the green zone.';
      updateTask();
      return;
    }
    spendEnergy(task.energyPerHit);
    task.hit++;
    if (task.hit >= task.beats) {
      const done = task.done;
      stopTask();
      done();
      return;
    }
    task.elapsed=0;
    $('work-count').textContent=`${task.hit} of ${task.beats} hits`;
    $('work-feedback').textContent=task.cues[task.hit] ?? 'Good hit. Time the next one.';
    updateTask();
  }

  function forage(node) {
    const kind=resourceKinds[node.kind];
    if (node.respawnAt) return;
    if (kind.tool && !count(kind.tool)) {
      notify('Tool needed',kind.name,`Make a ${supplies[kind.tool].name.toLowerCase()} at the workbench.`);
      return;
    }
    if (node.kind==='clay' && (!player.swimming || player.diveDepth < .55)) {
      notify('Lakebed clay','Dive to the deposit','Hold C to dive, then press F above the clay. Hold Space to surface.');
      return;
    }
    beginTask(kind.action,kind.skill,2,()=>{
      const extra=node.kind==='wood' && count('hatchet') ? 2 : 0;
      add(node.kind,kind.quantity+extra);
      depleteResource(node);
      if (node.kind==='leather') survival.salvaged=true;
      saveSurvival();
      notify('Packed',`+${kind.quantity+extra} ${supplies[node.kind].name.toLowerCase()}`,
        node.kind==='clay' ? 'The fine clay can be shaped at camp.' : node.kind==='leather' ? 'Added to your pack.' : 'This patch is spent. A fresh one will appear nearby.');
    }, kind.tool ? 6 : 4);
  }
  function workOn(site) {
    const recipe=recipeById[site.id];
    const step=nextBuildStep(recipe);
    if (!step) return;
    if (!canAfford(step.costs)) {
      notify('Materials needed',step.name,`Still needed: ${shortfall(step.costs)}.`);
      return;
    }
    const phase=survival.plans[site.id]+1;
    beginTask(step.name,step.note,site.id==='cabin'?3:2,()=>{
      if (!finishBuildStep(recipe,step)) return;
      const complete=survival.built[site.id];
      const next=nextBuildStep(recipe);
      notify(complete?'Build complete':`Stage ${phase} of ${recipe.steps.length} complete`,
        complete?recipe.name:step.name,
        complete ? (site.id==='cabin' ? 'Step inside and rest in your new home.' : 'Your work at camp has paid off.')
          : `Next: ${next.name}.`);
    }, site.id==='cabin' ? 8 : 6);
  }
  const canSleep = site => site.id!=='fire' && isNight(clock);

  function rest(site) {
    if (player.mounted) {
      notify('Rest','Dismount to rest','Press E to get down from Juniper.');
      return;
    }
    const firstShelter = site.id==='refuge' && !survival.sheltered;
    if (!firstShelter && !canSleep(site) && site.id!=='cabin' && clock-lastRest<45) {
      notify('Rest','You just rested','Give yourself a little time or eat something from your pack.');
      return;
    }
    if (firstShelter) survival.sheltered = true;
    if (site.id==='cabin') {
      const cabin=dwellings.find(plot=>plot.id==='cabin');
      if (!onFloor(cabin,player.x,player.z)) {
        notify('Home for winter','Step inside the cabin','Use the door on the south side.');
        return;
      }
      survival.occupied=true;
    }
    lastRest=clock;
    if (canSleep(site)) {
      sleepUntilMorning();
      night=false;
      awakeAtNight=0;
      survival.missedSleep=false;
      survival.energy=100;
      saveSurvival();
      notify('Morning',site.name,'You slept until dawn and recovered your energy.');
      if (site.id==='cabin') notify('Story complete','Home for winter','You turned a weathered survey camp into a home.');
      return;
    }
    survival.energy=Math.min(maxEnergy(),survival.energy+(site.id==='refuge'?65:100));
    saveSurvival();
    notify(site.id==='cabin'?'Story complete':firstShelter?'Chapter complete':'Rested',site.name,
      site.id==='cabin'?'You turned a weathered survey camp into a home for winter.':'Your energy has recovered.');
  }
  function tame(animal) {
    const isHorse=animal.kind==='horse';
    const trust=isHorse?'horseTrust':animal.kind==='bull'?'bullTrust':'mooseTrust';
    if (player.mounted) {
      notify('Approach on foot',animal.name,'Dismount and approach slowly to offer willow.');
      return;
    }
    if (!count('forage')) {
      notify('Bring an offering',animal.name,'Gather sweet willow shoots from the valley.');
      return;
    }
    beginTask(`Offer willow to ${animal.name}`,'Keep your hands steady and let the animal come to you.',2,()=>{
      if (!count('forage')||survival[trust]>=2) return;
      add('forage',-1);
      survival[trust]++;
      saveSurvival();
      notify(survival[trust]===2?'Trust earned':'A little closer',animal.name,
        survival[trust]===2?(isHorse?'Juniper will let you fit a saddle.':animal.kind==='bull'?'Alder will let you approach Willow.':'Willow is comfortable with you nearby.')
          :'One more calm offering will earn their trust.');
    });
  }
  function horseAction() {
    if (survival.horseTrust<2) return tame(animals.horse);
    if (!count('saddle')) {
      notify('Juniper trusts you','Craft a saddle','Salvage leather at the abandoned tack and use the workbench.');
      return;
    }
    if (!survival.tacked) {
      beginTask('Fit Juniper’s saddle','Set the saddle on the blanket and tighten the girth.',2,()=>{
        survival.tacked=true;
        saveSurvival();
        notify('Ready to ride','Juniper is saddled','Press E nearby or use the Mount button.');
      });
      return;
    }
    tryMount();
  }
  function startLead() {
    if (player.leading) {
      player.leading=false;
      notify('Companion','Willow is waiting','Approach from horseback to ask her to follow again.');
    } else {
      player.leading=true;
      notify('Companion','Willow is following','Ride at an easy pace. Bring her to the campfire.');
    }
  }
  function mooseAction(time) {
    if (survival.bullTrust<2 || animals.bull.chasing) return;
    if (survival.mooseTrust<2) return tame(animals.moose);
    if (player.mounted) return startLead();
    if (!count('pail')) {
      notify('Pail needed','Collect Willow’s milk','Craft a wooden pail at the workbench.');
      return;
    }
    if (time-lastMilk<25) {
      notify('Resting','Give Willow time','Try again after she’s had a little time to rest.');
      return;
    }
    beginTask('Collect moose milk','Set the pail down and work gently.',2,()=>{
      add('milk');
      lastMilk=time;
      survival.milked=true;
      saveSurvival();
      notify('Packed','Moose milk','Drink it from your pack to restore energy, or ride back with Willow following.');
    });
  }

  function fish(spot) {
    if (!count('rod')) {
      notify('Fishing',spot.name,'Craft a fishing rod from wood and reed cordage at the workbench.');
      return;
    }
    if (clock-(lastCatch.get(spot.id) ?? -60)<25) {
      notify('Quiet water',spot.name,'Give the fish a moment to come back.');
      return;
    }
    beginTask('Shore fishing','Time the hook and keep steady tension on the line.',3,()=>{
      add(spot.fish);
      lastCatch.set(spot.id,clock);
      saveSurvival();
      notify('Catch landed',supplies[spot.fish].name,'Cook your catch in the clay oven for an energy-restoring meal.');
    },3,['Watch for the bite, then set the hook.','Fish on. Reel in while the line is steady.','Bring the fish in close for the final pull.']);
  }

  function gardenLabel() {
    if (survival.garden.stage===0) return 'Plant the garden';
    if (survival.garden.stage===1) return 'Water the garden';
    return Date.now()>=survival.garden.readyAt ? 'Harvest the garden' : 'Check the garden';
  }

  function tendGarden() {
    const {stage,readyAt}=survival.garden;
    if (stage===0 && (!count('roots') || !count('berries'))) {
      notify('Seeds needed','Camp garden','Bring one wild root and one wild strawberry to plant.');
      return;
    }
    if (stage===1 && !count('pail')) {
      notify('Pail needed','Water the garden','Craft a wooden pail at the workbench to carry water to the beds.');
      return;
    }
    if (stage===2 && Date.now()<readyAt) {
      const wait=Math.ceil((readyAt-Date.now())/1000);
      notify('Seedlings growing','Camp garden',`Check back in about ${wait} seconds.`);
      return;
    }
    const note=['Make shallow rows and sow the seeds.','Soak the soil around the seedlings.','Lift the carrots and pick the ripe strawberries.'][stage];
    beginTask(gardenLabel(),note,2,()=>{
      if (stage===0) { add('roots',-1); add('berries',-1); }
      if (stage===2) { add('carrots',3); add('berries',3); }
      survival.garden={stage:(stage+1)%3,readyAt:stage===1 ? Date.now()+3*60*1000 : 0};
      saveSurvival();
      notify('Camp garden',['Seeds planted','Beds watered','Harvest packed'][stage],
        ['Water the beds with a wooden pail.','Come back in three minutes to harvest.','Packed three carrots and three strawberries.'][stage]);
    },3);
  }

  function available(time) {
    const points=[];
    function offer(point, label, run, range=point.reach) {
      const d=distance(player,point);
      if(d<=range) points.push({point,label,run,d});
    }
    if(player.cave || animals.bull.chasing) return null;
    if(player.swimming) {
      resources.filter(p=>p.kind==='clay' && !p.respawnAt).forEach(point=>offer(point,'Dig lake clay',()=>forage(point)));
    } else {
      if(!player.mounted) {
        if(!count('hammer')) offer(camp.hammer,'Search survey pack',()=>{
          add('hammer'); add('iron');
          saveSurvival();
          notify('Chapter complete','Survey hammer found','You also recovered an iron wedge. The workbench is yours to use.');
        });
        if(count('hammer')) offer(camp.bench,'Use workbench',()=>showPanel('bench'));
        offer(camp.cave,canSleep(camp.cave) ? 'Sleep until dawn at the refuge' : 'Rest at the rock refuge',()=>rest(camp.cave));
        sites.forEach(site=>{
          const recipe=recipeById[site.id];
          const step=nextBuildStep(recipe);
          if(step) offer(site,step.name,()=>workOn(site));
          else if(survival.built[site.id]) {
            if(site.id==='oven') offer(site,'Use clay oven',()=>showPanel('oven'));
            else offer(site,canSleep(site) ? 'Sleep until dawn' : `Rest at ${site.name.toLowerCase()}`,()=>rest(site));
          }
        });
        resources.forEach(node=>{
          if(!node.respawnAt && node.kind!=='clay' && !(node.kind==='leather' && survival.salvaged)) offer(node,resourceKinds[node.kind].action,()=>forage(node));
        });
        shoreSpots.forEach(spot=>offer(spot,'Fish from the bank',()=>fish(spot)));
        if (survival.built.fire) offer(camp.garden,gardenLabel(),tendGarden);
        if (survival.bullTrust<2) offer(animals.bull,'Offer willow to Alder',()=>tame(animals.bull));
        const label=survival.horseTrust<2 ? 'Offer willow to Juniper' : !survival.tacked ? 'Fit Juniper’s saddle' : 'Mount Juniper';
        offer(animals.horse,label,horseAction);
      }
      if(survival.bullTrust===2 && (!player.mounted || survival.mooseTrust===2)) {
        const label=survival.mooseTrust<2 ? 'Offer willow to Willow'
          : player.mounted ? (player.leading?'Ask Willow to wait':'Lead Willow') : 'Collect moose milk';
        offer(animals.moose,label,()=>mooseAction(time),player.mounted?7:animals.moose.reach);
      }
    }
    const target=goal.target?.id;
    points.sort((a,b)=>Number(b.point.id===target)-Number(a.point.id===target) || a.d-b.d);
    return points[0];
  }
  function tryMount() {
    if(player.mounted) {
      const dx=Math.cos(player.yaw)*1.6,dz=-Math.sin(player.yaw)*1.6;
      Object.assign(animals.horse,{x:player.x+dx,z:player.z+dz,yaw:player.yaw+Math.PI});
      player.leading=false;
      onMounted(false);
      return;
    }
    if(player.swimming || player.cave || !survival.tacked || distance(player,animals.horse)>5) {
      notify('Horseback travel','Approach Juniper','Build a saddle, earn Juniper’s trust, and fit the saddle before mounting nearby.');
      return;
    }
    if(!survival.rode) {
      survival.rode=true;
      saveSurvival();
      notify('Chapter complete','In the saddle','Juniper is ready to ride. Head to Willow Crossing when you’re ready.');
    }
    onMounted(true);
  }

  function updateBull(dt) {
    const {bull,moose}=animals;
    const distanceToWillow=distance(player,moose);
    const canChase=survival.bullTrust<2 && !player.swimming && !player.cave;
    if (!canChase || distanceToWillow>26) bull.chasing=false;
    if (canChase && distanceToWillow<11 && !bull.chasing) {
      if (task) stopTask();
      bull.chasing=true;
      notify('Wildlife','Alder is chasing you','Leave the crossing to give Willow space. Offer Alder sweet willow from the trail.');
    }
    const point=bull.chasing ? player : camp.bull;
    const dx=point.x-bull.x, dz=point.z-bull.z;
    const remaining=Math.hypot(dx,dz);
    bull.moving=remaining>.22;
    if (!bull.moving) return;
    if (bull.chasing && remaining<2.05) {
      if (player.mounted) onMounted(false);
      player.x=camp.bull.x-11;
      player.z=camp.bull.z+9;
      player.leading=false;
      bull.chasing=false;
      spendEnergy(14);
      notify('Chased off','Back on the trail','Alder drove you away from Willow. You lost 14% energy.');
      return;
    }
    const stride=Math.min(remaining,dt*(bull.chasing?9.0:2.1));
    const x=bull.x+dx/remaining*stride, z=bull.z+dz/remaining*stride;
    if (heightAt(x,z)<-.39) {
      bull.chasing=false;
      return;
    }
    bull.x=x;
    bull.z=z;
    bull.yaw=Math.atan2(dx,dz);
  }

  function update(dt,time,moving) {
    clock=time;
    const dark=isNight(time);
    if (dark) awakeAtNight+=dt;
    if (!dark && night && awakeAtNight>60) {
      survival.missedSleep=true;
      survival.energy=Math.min(survival.energy,maxEnergy());
      saveSurvival();
      notify('Fatigue','You missed a night’s sleep','Your energy is capped at 75% until you sleep in shelter.');
    }
    if (!dark) awakeAtNight=0;
    night=dark;
    if (time>=nextRenewal) {
      nextRenewal=time+1;
      renewResources();
    }
    updateBull(dt);
    if(task) {
      task.elapsed+=dt;
      updateTask();
    }
    const hard=moving && (player.galloping || player.climbing || keys.has('ShiftLeft') || keys.has('ShiftRight'));
    const use=task ? 0 : (player.swimming ? -.34 : hard ? -.95 : 0)-(night?.075:0);
    survival.energy=Math.min(maxEnergy(),Math.max(0,survival.energy+use*dt));
    if(player.mounted) Object.assign(animals.horse,{x:player.x,z:player.z,yaw:player.yaw+Math.PI});
    if(!player.mounted) player.leading=false;
    const moose=animals.moose;
    moose.moving=false;
    if(player.leading) {
      const dx=player.x-moose.x,dz=player.z-moose.z;
      const separation=Math.hypot(dx,dz);
      if(separation>4.0) {
        const stride=Math.min(separation-3.8,dt*6.7);
        const nx=moose.x+dx/separation*stride,nz=moose.z+dz/separation*stride;
        if(heightAt(nx,nz)>-.42) {
          moose.x=nx; moose.z=nz; moose.yaw=Math.atan2(dx,dz); moose.moving=true;
        }
      }
      if(!survival.broughtMoose && survival.milked && distance(player,camp.fire)<7 && distance(moose,camp.fire)<10) {
        survival.broughtMoose=true;
        saveSurvival();
        notify('Chapter complete','Willow at camp','You brought Willow back safely. The lake clay is your next step.');
      }
    }
    goal=storyGoal(player,animals);
    interaction=task?null:available(time);
  }

  function promptDetail({ point }) {
    if (point.id==='hammer') return 'Recover the hammer and unlock the workbench.';
    if (point.id==='bench') return 'Craft tools and mark building sites.';
    if (point.kind==='fishing') return count('rod') ? 'Hook and reel in a fish · 9% energy' : 'Craft a fishing rod at the workbench.';
    if (point.kind==='garden') {
      if (survival.garden.stage===0) return 'Use one wild root and one strawberry · 6% energy';
      if (survival.garden.stage===1) return 'Use a wooden pail · 6% energy';
      return Date.now()>=survival.garden.readyAt ? 'Pick carrots and strawberries · 6% energy' : 'Seedlings are growing.';
    }
    const resource=resourceKinds[point.kind];
    if (resource) {
      if (resource.tool && !count(resource.tool)) return `Requires a ${supplies[resource.tool].name.toLowerCase()}. Craft one at the workbench.`;
      if (point.kind==='clay' && player.diveDepth<.55) return touchInput.matches ? 'Use Dive to reach the clay.' : 'Hold C to dive to the clay.';
      return '';
    }
    const step=recipeById[point.id] && nextBuildStep(recipeById[point.id]);
    if (step) {
      const facts=canAfford(step.costs)?step.note:`Still needed: ${shortfall(step.costs)}.`;
      return `Stage ${survival.plans[point.id]+1} of ${recipeById[point.id].steps.length} · ${facts}`;
    }
    if (point.kind==='bull') return count('forage') ? `Alder’s trust · ${survival.bullTrust} of 2 offerings` : 'Bring sweet willow before you approach Willow.';
    if (point.kind==='horse' && survival.horseTrust<2) {
      return count('forage') ? `Juniper’s trust · ${survival.horseTrust} of 2 offerings` : 'Gather sweet willow to earn Juniper’s trust.';
    }
    if (point.kind==='horse' && !survival.tacked && !count('saddle')) return 'Craft a saddle at the workbench first.';
    if (point.kind==='moose' && survival.mooseTrust<2) {
      return count('forage') ? `Willow’s trust · ${survival.mooseTrust} of 2 offerings` : 'Gather sweet willow to earn her trust.';
    }
    if (point.kind==='moose' && !player.mounted && !count('pail')) return 'Craft a wooden pail at the workbench first.';
    return '';
  }

  function hud() {
    $('energy-bar').value=Math.round(survival.energy);
    $('energy-bar').title=survival.missedSleep ? 'Fatigued. Sleep in shelter tonight to restore your maximum energy.' : '';
    $('energy-value').textContent=`${Math.round(survival.energy)}%`;
    const title=goal.title, action=goal.action;
    const distanceToGoal=goal.target ? Math.round(distance(player,goal.target)) : null;
    const status=distanceToGoal === null ? '' : `${distanceToGoal} m`;
    const message=title+action+status;
    if(lastGoal!==message) {
      $('story-title').textContent=title;
      $('story-action').textContent=action;
      $('story-progress').textContent=status;
      lastGoal=message;
    }
    const label=interaction?.label || '';
    const detail=interaction ? promptDetail(interaction) : '';
    if(lastPrompt!==label+detail) {
      $('interact-label').textContent=label;
      $('interact-detail').textContent=detail;
      lastPrompt=label+detail;
    }
    const starter=!task && !interaction && !count('hammer');
    $('action-dock').hidden=!interaction && !starter;
    $('starter-keys').hidden=!starter;
    $('interact-detail').hidden=!detail;
    $('interact-button').hidden=!interaction;
    const animalNotice=$('lead-status');
    animalNotice.hidden=!player.leading && !animals.bull.chasing;
    animalNotice.textContent=animals.bull.chasing ? 'Alder is chasing you · Leave the crossing' : 'Willow is following';
    animalNotice.classList.toggle('wildlife-warning',animals.bull.chasing);
  }

  function addItems(body) {
    const list=element('div',null,'pack-grid');
    for(const [id,item] of Object.entries(supplies)) {
      const amount=count(id);
      if(!amount) continue;
      const card=element('article',null,'pack-item');
      const mark=element('span',item.mark,'item-mark');
      mark.setAttribute('aria-hidden','true');
      const data=element('div');
      data.append(element('strong',`${item.name} ×${amount}`));
      if(item.note) data.append(element('small',item.note));
      card.append(mark,data);
      if(item.food) {
        const eat=element('button',`Use · +${item.food}`,'landmark');
        eat.addEventListener('click',()=>{
          if(!count(id) || survival.energy>=maxEnergy()) return;
          add(id,-1);
          survival.energy=Math.min(maxEnergy(),survival.energy+item.food);
          saveSurvival();
          refreshPanel();
        });
        eat.disabled=survival.energy>=maxEnergy();
        data.append(eat);
      }
      list.append(card);
    }
    if(!list.childElementCount) list.append(element('p','Your pack is empty. Check the survey pack near the trail.','panel-note'));
    body.append(element('p',`Energy ${Math.round(survival.energy)}%. ${survival.missedSleep ? 'Sleep in shelter tonight to restore your maximum energy.' : 'Rest at camp or use food to recover.'}`,'panel-note'),list);
  }

  function addStory(body) {
    const entries=element('ol', null, 'story-list');
    const current=chapters.find(chapter=>!chapter.complete())?.id;
    chapters.forEach(chapter=>{
      const complete=chapter.complete();
      const item=element('li',null,complete?'story-done':chapter.id===current?'story-current':'');
      const name=element('strong',chapter.title);
      const label=element('small',complete?'Complete':chapter.id===current?'In progress':'Ahead');
      item.append(name,label);
      if(complete||chapter.id===current) item.append(element('p',chapter.note));
      const recipe=recipeById[chapter.id];
      if(recipe?.steps && survival.plans[recipe.id]!==undefined) {
        const step=nextBuildStep(recipe);
        item.append(element('p',step?`${survival.plans[recipe.id]}/${recipe.steps.length} stages complete · ${step.name}`:`${recipe.steps.length}/${recipe.steps.length} stages complete`));
      }
      entries.append(item);
    });
    body.append(entries);
  }

  function listRecipes(body,station) {
    body.append(element('p',station==='bench'?'Craft tools here. Mark a build site, then finish its stages at the plot.':'Burn wood to roast roots or fire clay bricks.','panel-note'));
    if (workshopResult) {
      const result=element('p',workshopResult,'workshop-result');
      result.setAttribute('role','status');
      body.append(result);
      workshopResult='';
    }
    const list=element('div',null,'recipe-grid');
    recipes.filter(recipe=>recipe.station===station).forEach(recipe=>{
      const card=element('article',null,'recipe-card');
      const cost=recipe.steps ? 0 : station==='oven' ? 5 : 8;
      const block=recipeBlock(recipe) || (needsEnergy(cost) ? 'Rest or eat first' : '');
      const phase=survival.plans[recipe.id];
      card.append(element('strong',recipe.name),element('p',recipe.note));
      if(recipe.steps) {
        const progress=phase===undefined?'':` · ${phase} complete`;
        card.append(element('div',`${recipe.steps.length} stages${progress}`,'recipe-cost'));
        if(phase!==undefined && nextBuildStep(recipe)) card.append(element('small',`Next: ${nextBuildStep(recipe).name}`));
      } else {
        card.append(element('div',costText(recipe.costs)+` · ${cost}% energy`,'recipe-cost'));
      }
      const button=element('button',block || (recipe.steps?'Mark build site':station==='oven'?'Fire oven':'Craft'),'landmark');
      button.disabled=Boolean(block);
      button.addEventListener('click',()=>{
        const point=station==='bench'?camp.bench:camp.oven;
        if(distance(player,point)>point.reach || needsEnergy(cost) || !makeRecipe(recipe)) return;
        if (cost) spendEnergy(cost);
        if(recipe.steps) {
          closePanel();
          notify('Plan marked',recipe.name,`Go to the plot to begin: ${nextBuildStep(recipe).name.toLowerCase()}.`);
        } else {
          workshopResult=`${recipe.name} added to your pack${recipe.quantity ? ' ×'+recipe.quantity : ''}.`;
          refreshPanel();
        }
      });
      card.append(button);
      list.append(card);
    });
    body.append(list);
  }
  function populate(name,body) {
    body.replaceChildren();
    if(name==='inventory') addItems(body);
    if(name==='story') addStory(body);
    if(name in recipePanels) listRecipes(body,name);
  }

  $('work-hit').addEventListener('click',pulse);
  $('work-cancel').addEventListener('click',stopTask);
  $('interact-button').addEventListener('click',()=>interaction?.run());
  return {
    update,hud,populate,tryMount, pulse, stopTask,
    get goal(){return goal;},
    get busy(){return Boolean(task);},
    nearTarget(target){return interaction?.point.id===target.id;},
    get canMount(){return survival.tacked && distance(player,animals.horse)<5;},
    interact(){interaction?.run();}
  };
}
