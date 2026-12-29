import { clockLabel, untilMorning } from './daylight.js?v=2';
import { bounds, gapName, gapDistance, offshoreStart, offshoreLimit, start, landmarks, heightAt, lakeLevel, caveGround, cavePath, isCoast, grotto, grottoOpening, swimGrotto, destinations } from './world-data.js?v=8';
import { drawMap, mapLandmark } from './field-map.js?v=6';
import { setupSurvival } from './survival-game.js?v=6';
import { survival, camp } from './survival.js?v=4';
import { createGraphics, displayInfo, presets } from './graphics.js';
import { campAllows, campHeight } from './camp-ground.js';

const $ = id => document.getElementById(id);
let graphicsStorage;
try { graphicsStorage = localStorage; } catch { /* Private storage can be unavailable. */ }
const graphics = createGraphics(displayInfo(), graphicsStorage);
const player = { ...start, yaw: -.08, pitch: -.072, mounted: false, swimming: false, diveDepth: 0, climbing: false, cave: null, grotto: false };
const storageKey = 'great-divide-landmarks-v1';
const found = new Set();
try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
  for (const landmark of landmarks) if (saved.includes(landmark.id)) found.add(landmark.id);
} catch {
  // Storage can be unavailable in private or embedded browsers.
}
const keys = new Set();
const panel = $('panel');
const stage = $('stage');
const miniMap = $('mini-map');
const coarse = matchMedia('(pointer: coarse)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let world;
let loading = false;
let playing = false;
let active;
let mapChart;
let openPanel;
let toastTimer;
let lastFrame = 0;
let elapsed = 0;
let mapElapsed = 0;
let drag = null;
let advanced = false;
let region = 'Willow Basin';
const waypoint = $('waypoint');
const waypointName = waypoint.querySelector('strong');
const waypointDetail = waypoint.querySelector('small');

function updateProgress() {
  $('progress-count').textContent = `${found.size} / ${landmarks.length}`;
  document.querySelectorAll('.progress-dots i').forEach((dot, i) => dot.classList.toggle('found', i < found.size));
  drawMap(miniMap, player, found, active, false, journey.goal.target);
}

function formatDistance(distance) {
  return distance < 1000 ? `${Math.round(distance)} m` : `${(distance / 1000).toFixed(1)} km`;
}
function setWaypoint(landmark) {
  active = landmark.id;
  drawMap(miniMap, player, found, active, false, journey.goal.target);
  if (openPanel === 'map') populateMap();
}

function makeElement(tag, text, className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function populateMap() {
  const body = $('panel-body');
  const canvas = makeElement('canvas', '', 'field-map');
  canvas.width = 780;
  canvas.height = 465;
  canvas.setAttribute('aria-label', 'Topographic map of Willow Basin');
  canvas.addEventListener('click', event => {
    const landmark = mapLandmark(canvas, event);
    if (landmark) setWaypoint(landmark);
  });
  const tips={
    valley:'From Glacier Inlet, head northwest to the Fernstone Gap trail. The Mountain route chart shows both ways to the sea.',
    route:'Follow the green trail through Fernstone Gap to the west cove, or the gold trail over Saltwind Pass to the bay.',
    coast:'The two trails reach opposite sides of Tideglass Bay. Explore the reefs offshore.'
  };
  const note = makeElement('p', tips[mapChart], 'panel-note');
  const charts = makeElement('div', '', 'chart-tabs');
  for (const [id, label] of [['valley','Willow Basin'],['route','Mountain route'],['coast','Tideglass Bay']]) {
    const tab = makeElement('button',label,'landmark');
    tab.setAttribute('aria-pressed',String(mapChart===id));
    tab.addEventListener('click',()=>{mapChart=id;populateMap();$('panel-body').querySelector('[aria-pressed="true"]')?.focus();});
    charts.append(tab);
  }
  const follow = makeElement('button','Follow story objective','landmark');
  follow.addEventListener('click',()=>{active=undefined; populateMap();});
  follow.setAttribute('aria-pressed',String(!active));
  const list = makeElement('div', '', 'landmark-list');
  const places = mapChart==='valley' ? [...landmarks,...destinations.filter(place=>place.id==='grotto' || place.id==='gap')] : destinations.filter(place=>place.id!=='grotto');
  for (const place of places) {
    const button = makeElement('button', '', 'landmark');
    button.classList.toggle('active', active === place.id);
    button.setAttribute('aria-pressed', active === place.id);
    const icon = makeElement('span', found.has(place.id) ? '◆' : '◇');
    icon.setAttribute('aria-hidden', 'true');
    button.append(icon, document.createTextNode(place.name));
    button.addEventListener('click', () => {
      setWaypoint(place);
      $('panel-body').querySelector('.landmark-list .active')?.focus();
    });
    list.append(button);
  }
  body.replaceChildren(charts, canvas, note, follow, list);
  drawMap(canvas, player, found, active, true, journey.goal.target, mapChart);
}

function populateJournal() {
  const note = makeElement('p', `${found.size} of ${landmarks.length} landmarks recorded. Reach each site to add it to your field notes.`, 'panel-note');
  const grid = makeElement('div', '', 'journal-grid');
  for (const landmark of landmarks) {
    const recorded = found.has(landmark.id);
    const card = makeElement('article', '', 'journal-card');
    const photo = makeElement('div', recorded ? '' : '◇', 'card-image');
    photo.setAttribute('aria-hidden', 'true');
    if (recorded) photo.style.backgroundImage = `url("./assets/${landmark.image}")`;
    const copy = makeElement('div');
    copy.append(makeElement('h3', landmark.name), makeElement('p', recorded ? landmark.note : 'Undiscovered'));
    card.append(photo, copy);
    grid.append(card);
  }
  const story = makeElement('button','Read the camp story','landmark');
  story.addEventListener('click',()=>showPanel('story'));
  $('panel-body').replaceChildren(story, note, grid);
}

function populateHelp() {
  const controls = [
    [['W', 'A', 'S', 'D', 'or', '↑', '↓'], 'Walk'],
    [['Mouse', 'or', '←', '→'], 'Look around. Click the scene to capture the mouse, or drag to look.'],
    [['Shift'], 'Run or gallop'],
    [['W'], 'Walk uphill on foot to climb steep mountain faces.'],
    [['C', 'Space'], 'Dive and surface while swimming. Walk into the lake or sea to start swimming.'],
    [['F'], 'Interact or mark a hit during a timing task.'],
    [['E'], 'Mount a saddled, trusted horse or dismount.'],
    [['I'], 'Open your pack'],
    [['J'], 'Read the journal and camp story'],
    [['M'], 'Open the field map'],
    [['Esc'], 'Close a panel or release the mouse']
  ];
  const list = makeElement('dl', '', 'help-grid');
  for (const [labels, instruction] of controls) {
    const keys = makeElement('dt');
    labels.forEach((label, index) => {
      if (index) keys.append(' ');
      keys.append(label === 'or' ? 'or' : makeElement('kbd', label));
    });
    list.append(keys, makeElement('dd', instruction));
  }
  const note = makeElement('p', 'On touchscreens, drag the scene to look and hold the arrow buttons to walk. Use the horse button to mount or dismount. The dive and surface buttons appear in the lake.', 'panel-note');
  $('panel-body').replaceChildren(list, note);
}

function graphicsLabel() {
  $('graphics-mode').textContent = graphics.mode === 'auto'
    ? 'Auto' : presets.find(preset => preset.id === graphics.mode).label;
}

function populateGraphics() {
  const options = [
    ['auto', 'Auto', 'Adjusts quality as you play. Resolution changes first.'],
    ['low', 'Low', 'Lighter shadows and reflections, with less distant vegetation.'],
    ['medium', 'Medium', 'A balance of scene detail and performance.'],
    ['high', 'High', 'Full vegetation, sharper shadows, and the clearest reflections.']
  ];
  const choices = makeElement('fieldset', '', 'graphics-options');
  choices.append(makeElement('legend', 'Graphics quality'));
  for (const [id, name, description] of options) {
    const row = makeElement('label', '', 'graphics-choice');
    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = 'graphics-quality';
    radio.value = id;
    radio.checked = graphics.mode === id;
    radio.addEventListener('change', () => {
      if (!graphics.select(id)) return;
      graphicsLabel();
      world?.applyGraphics();
    });
    const words = makeElement('span', '', 'graphics-description');
    words.append(makeElement('strong', name), makeElement('small', description));
    row.append(radio, words);
    choices.append(row);
  }
  $('panel-body').replaceChildren(choices);
}

function showPanel(name) {
  if (panel.open && openPanel === name) {
    panel.close();
    return;
  }
  journey.stopTask();
  keys.clear();
  if (document.pointerLockElement) document.exitPointerLock();
  openPanel = name;
  if(name==='map') mapChart = player.z < -520 ? 'coast' : player.z < -211 ? 'route' : 'valley';
  $('panel-kicker').textContent = 'THE GREAT DIVIDE';
  $('panel-title').textContent = { map:'Field map', journal:'Field journal', help:'Controls',
    inventory:'Field pack', story:'Camp story', bench:'Workbench', oven:'Clay oven', graphics:'Graphics' }[name];
  populatePanel();
  if (!panel.open) panel.showModal();
}

function populatePanel(){
  if (openPanel === 'map') populateMap();
  else if (openPanel === 'journal') populateJournal();
  else if (openPanel === 'help') populateHelp();
  else if (openPanel === 'graphics') populateGraphics();
  else if (openPanel) journey.populate(openPanel,$('panel-body'));
}

function notify(type, title, copy) {
  $('toast').classList.toggle('milestone', /complete|earned/.test(type.toLowerCase()));
  $('toast-type').textContent = type;
  $('toast-title').textContent = title;
  $('toast-copy').textContent = copy;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 4200);
}

function discover(landmark) {
  found.add(landmark.id);
  try {
    localStorage.setItem(storageKey, JSON.stringify([...found]));
  } catch {
    // Progress remains available for the current session.
  }
  region = landmark.name;
  if (active === landmark.id) active = landmarks.find(point => !found.has(point.id))?.id;
  updateProgress();
  notify(found.size === landmarks.length ? 'Survey complete' : 'Landmark recorded', landmark.name, landmark.note);
}

function updateHud() {
  const heading = (Math.round(-player.yaw * 180 / Math.PI) % 360 + 360) % 360;
  const cardinal = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(heading / 45) % 8];
  $('compass-label').textContent = `${cardinal} ${String(heading).padStart(3, '0')}°`;
  const gap=player.z < -152 && player.z > -640 && gapDistance(player.x,player.z)<34;
  $('region-label').textContent = (player.grotto ? grotto.name : player.cave?.name ??
    (isCoast(player.z) ? 'Tideglass Bay' : player.swimming ? 'Willow Lake' : gap ? gapName : region)).toUpperCase();
  const land = player.cave ? caveGround(player.cave, player.x, player.z) : heightAt(player.x, player.z);
  const depth = Math.max(0, player.diveDepth - .44);
  $('elevation-label').textContent = player.swimming
    ? (depth > .07 ? `${depth.toFixed(1)} M DEEP` : 'SURFACE')
    : `${Math.round(1837 + Math.max(0, land)).toLocaleString('en-US')} M`;
  $('time-label').textContent=clockLabel(elapsed);
  const current=player.swimming && (player.z < offshoreStart || (isCoast(player.z) && Math.abs(player.x)>375));
  $('swim-tip').querySelector('small').hidden=!current;
  $('swim-tip').hidden = !player.swimming || coarse.matches;
  $('touch-swim').hidden = !player.swimming;
  $('climb-status').hidden = !player.climbing;
  $('mini-region').textContent = isCoast(player.z) ? 'TIDEGLASS BAY' : gap ? gapName.toUpperCase() : player.z < -211 ? 'MOUNTAIN ROUTES' : 'WILLOW BASIN';
  $('horse-button').hidden = player.swimming || Boolean(player.cave) || (!player.mounted && !journey.canMount);
  const marked = landmarks.find(place => place.id === active) ?? destinations.find(place => place.id === active) ?? journey.goal.target;
  journey.hud();
  guideTo(marked, depth);
}

function guideTo(target, depth) {
  waypoint.hidden = true;
  if (!target || journey.busy || player.cave || (player.swimming && depth > .07 && target.y === undefined)) return;
  const dx = target.x - player.x, dz = target.z - player.z;
  const distance = Math.hypot(dx, dz);
  if (distance < 1.2 || journey.nearTarget(target)) return;

  const position = world.project(target);
  const angle = Math.atan2(-dx, -dz) - player.yaw;
  const bearing = Math.atan2(Math.sin(angle), Math.cos(angle));
  let direction = '';
  if (!position || position.x < 12 || position.x > 88) {
    direction = bearing >= 0 ? 'left' : 'right';
  } else if (position.y < 12 || position.y > 78) {
    direction = position.y < 12 ? 'up' : 'down';
  }
  waypoint.dataset.direction = direction;
  waypoint.style.left = direction ? '' : `${position.x}%`;
  waypoint.style.top = direction ? '' : `${position.y}%`;
  waypointName.textContent = target.name;
  const hint = { left:'Turn left', right:'Turn right', up:'Look up', down:'Look down' }[direction];
  waypointDetail.textContent = hint ? `${hint} · ${formatDistance(distance)}` : formatDistance(distance);
  waypoint.hidden = false;
}

function setMounted(mounted) {
  player.mounted = mounted;
  $('horse-button').setAttribute('aria-pressed', mounted);
  $('horse-button-label').textContent = mounted ? 'Dismount' : 'Mount horse';
}

function swim(dt) {
  const passage = player.grotto && grottoOpening(player.x, player.z);
  const bed = passage ? passage.floor : heightAt(player.x, player.z);
  const wasSwimming = player.swimming;
  player.swimming = !player.cave && bed < (wasSwimming ? -.49 : -.71);
  if (!player.swimming) {
    player.diveDepth = 0;
    return;
  }
  if (player.mounted) setMounted(false);
  const change = Number(keys.has('KeyC')) - Number(keys.has('Space'));
  const maximum = Math.max(0, lakeLevel + .44 - bed - .37);
  const minimum = passage ? lakeLevel + .44 - passage.roof + .29 : 0;
  player.diveDepth = Math.max(minimum, Math.min(maximum, player.diveDepth + change * dt * 3.3));
}

function advancePlayer(dt) {
  player.climbing = false;
  const turn = Number(keys.has('ArrowLeft')) - Number(keys.has('ArrowRight'));
  player.yaw += turn * dt * 1.75;
  swim(dt);
  const oceanDrift=player.swimming && isCoast(player.z);
  if (oceanDrift) {
    const offshore=Math.max(0,Math.min(1,(offshoreStart-player.z)/(offshoreStart-offshoreLimit)));
    const crossCurrent=Math.max(0,Math.min(1,(Math.abs(player.x)-355)/65));
    player.z += offshore*8.2*dt;
    player.x -= Math.sign(player.x)*crossCurrent*8.2*dt;
  }
  const forward = Number(keys.has('KeyW') || keys.has('ArrowUp')) - Number(keys.has('KeyS') || keys.has('ArrowDown'));
  const side = Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
  const fast = survival.energy>12 && (keys.has('ShiftLeft') || keys.has('ShiftRight'));
  player.galloping = player.mounted && fast && Boolean(forward || side);
  if (!forward && !side) return false;

  const distance = Math.hypot(forward, side);
  const dx = (side * Math.cos(player.yaw) - forward * Math.sin(player.yaw)) / distance;
  const dz = (-side * Math.sin(player.yaw) - forward * Math.cos(player.yaw)) / distance;
  const x = player.x, z = player.z;
  const currentFloor = player.cave ? caveGround(player.cave, x, z) : Math.max(lakeLevel, campHeight(x, z));
  const speed = player.swimming ? (fast ? 5.3 : 3.65) : player.mounted ? (player.leading ? 6.0 : fast ? 25 : 14) : (fast ? 13 : 7.5);
  let stride = dt * speed;
  const entry = cavePath(player.cave, x + dx * stride, z + dz * stride);
  const wetEntry = player.swimming && swimGrotto(player.grotto, x+dx*stride, z+dz*stride, lakeLevel+.44-player.diveDepth);
  if (wetEntry?.allowed === false || !entry.allowed || !campAllows(x,z,x+dx*stride,z+dz*stride)) return false;
  if (!entry.cave && !player.cave && !player.swimming) {
    const uphill = (Math.max(lakeLevel, campHeight(x + dx * stride, z + dz * stride)) - currentFloor) / stride;
    if (uphill > 1.18) {
      if (player.mounted) setMounted(false);
      stride = dt * Math.max(2.4, 4.5 / (1 + (uphill - 1.18) * .43));
      player.climbing = true;
    }
  }
  if (entry.cave && player.mounted) setMounted(false);
  player.x = Math.max(bounds.left + 4, Math.min(bounds.right - 4, x + dx * stride));
  player.z = Math.max(bounds.north + 4, Math.min(bounds.south - 4, z + dz * stride));
  player.cave = entry.cave;
  if (wetEntry?.inside && !player.grotto && !player.visitedGrotto) {
    player.visitedGrotto = true;
    notify('Exploration', grotto.name, 'Follow the crystals into the chamber. Swim back through the mouth to surface.');
  }
  player.grotto = Boolean(wetEntry?.inside);
  return true;
}

function step(now) {
  if (!playing) return;
  requestAnimationFrame(step);
  const frameMs = lastFrame ? now - lastFrame : 0;
  const dt = frameMs ? Math.min(.05, frameMs / 1000) : .016;
  const frameStart = performance.now();
  lastFrame = now;
  if (panel.open && advanced) return;
  elapsed += dt;
  const moving = !panel.open && !journey.busy && advancePlayer(dt);
  journey.update(dt, elapsed, moving);
  if (moving) {
    for (const landmark of landmarks) {
      const distance = Math.hypot(landmark.x - player.x, landmark.z - player.z);
      if (distance < 10 && !found.has(landmark.id)) discover(landmark);
    }
  }
  world.render(player, elapsed, dt, moving && !reduced.matches);
  updateHud();
  mapElapsed += dt;
  if (mapElapsed > .12) {
    mapElapsed = 0;
    drawMap(miniMap, player, found, active, false, journey.goal.target);
  }
  if (advanced && !panel.open && !document.hidden && graphics.sample(frameMs, performance.now() - frameStart)) {
    world.applyGraphics();
  }
  advanced = true;
}

function lockPointer() {
  if (coarse.matches || panel.open || !world.canvas.requestPointerLock) return;
  try {
    const request = world.canvas.requestPointerLock();
    request?.catch(() => {});
  } catch {
    // Drag controls cover environments that prevent pointer lock.
  }
}

async function begin() {
  if (playing || loading) return;
  loading = true;
  const button = $('start-button');
  button.disabled = true;
  button.firstChild.textContent = 'Loading the valley ';
  $('load-error').hidden = true;
  try {
    const { createWorld } = await import('./world.js?v=18');
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    world = await createWorld($('scene'), graphics);
    graphics.hold();
    playing = true;
    stage.classList.add('playing');
    $('intro').hidden = true;
    $('compass').hidden = false;
    $('aim').hidden = coarse.matches;
    $('touch-controls').hidden = !coarse.matches;
    $('survival-hud').hidden = false;
    requestAnimationFrame(step);
  } catch (error) {
    console.error(error);
    $('load-error').textContent = 'The valley could not load. Check that WebGL is available in your browser and try again.';
    $('load-error').hidden = false;
    button.firstChild.textContent = 'Try again ';
    button.disabled = false;
  } finally {
    loading = false;
  }
}

function look(dx, dy) {
  player.yaw -= dx * .0025;
  player.pitch = Math.max(-1.22, Math.min(1.24, player.pitch - dy * .0025));
}
const journey = setupSurvival({ sleepUntilMorning:()=>{elapsed+=untilMorning(elapsed)+1;},
  player, keys, notify, showPanel, closePanel:()=>panel.close(),
  refreshPanel:populatePanel, onMounted:setMounted, reduced
});

$('start-button').addEventListener('click', begin);
$('horse-button').addEventListener('click', journey.tryMount);
$('map-button').addEventListener('click', () => showPanel('map'));
$('mini-button').addEventListener('click', () => showPanel('map'));
$('journal-button').addEventListener('click', () => showPanel('journal'));
$('inventory-button').addEventListener('click', () => showPanel('inventory'));
$('story-button').addEventListener('click', () => showPanel('story'));
$('help-button').addEventListener('click', () => showPanel('help'));
$('close-panel').addEventListener('click', () => panel.close());
panel.addEventListener('close', () => { openPanel = undefined; graphics.hold(); });
$('graphics-button').addEventListener('click', () => showPanel('graphics'));
graphicsLabel();
coarse.addEventListener('change', () => {
  $('touch-controls').hidden = !playing || !coarse.matches;
  $('aim').hidden = !playing || coarse.matches;
});

const movementKeys = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight', 'KeyC', 'Space'];
window.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  if (journey.busy) {
    if (!event.repeat && ['KeyF','Space','Escape'].includes(event.code)) {
      event.preventDefault();
      if (event.code==='Escape') journey.stopTask();
      else journey.pulse();
    }
    return;
  }
  if (!event.repeat && event.code === 'KeyI') showPanel('inventory');
  if (!event.repeat && event.code === 'KeyM') showPanel('map');
  if (!event.repeat && event.code === 'KeyJ') showPanel('journal');
  if (!playing || panel.open) return;
  if (!event.repeat && event.code === 'KeyE') journey.tryMount();
  if (!event.repeat && event.code === 'KeyF') journey.interact();
  if (event.code === 'Space' && (!player.swimming || event.target instanceof HTMLButtonElement)) return;
  if (movementKeys.includes(event.code)) {
    event.preventDefault();
    keys.add(event.code);
  }
});
window.addEventListener('keyup', event => keys.delete(event.code));
window.addEventListener('blur', () => { keys.clear(); drag = null; });
document.addEventListener('visibilitychange', () => { if (document.hidden) keys.clear(); graphics.hold(); });
document.addEventListener('mousemove', event => {
  if (playing && !journey.busy && !panel.open && document.pointerLockElement === world.canvas) look(event.movementX, event.movementY);
});

$('scene').addEventListener('pointerdown', event => {
  if (!playing || journey.busy || panel.open || document.pointerLockElement || event.button !== 0) return;
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY, distance: 0 };
  event.target.setPointerCapture(event.pointerId);
});
$('scene').addEventListener('pointermove', event => {
  if (drag?.id !== event.pointerId) return;
  const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
  drag.x = event.clientX;
  drag.y = event.clientY;
  drag.distance += Math.abs(dx) + Math.abs(dy);
  look(dx, dy);
});
$('scene').addEventListener('pointerup', event => {
  if (drag?.id !== event.pointerId) return;
  if (event.pointerType === 'mouse' && drag.distance < 5) lockPointer();
  drag = null;
});
$('scene').addEventListener('pointercancel', () => { drag = null; });
for (const button of document.querySelectorAll('[data-move]')) {
  button.addEventListener('pointerdown', event => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    keys.add(button.dataset.move);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(type, () => keys.delete(button.dataset.move));
  }
}
updateProgress();

if (new URLSearchParams(location.search).get('play') === '1') begin();
