import { heightAt, noise, trail, landmarks, mapBounds, caves, coastTrail, gapCenter, destinations, shoreSpots } from './world-data.js?v=8';

const backgrounds = new Map();
const water = [.21, .34, .34];
const grass = [.32, .37, .27];
const rock = [.57, .55, .43];

const overviewBounds = { left:-390, right:390, north:-1080, south:179 };
const coastBounds = { left:-225, right:418, north:-1080, south:-519 };
const chartBounds = { valley:mapBounds, route:overviewBounds, coast:coastBounds };

function transform(width, height, chart) {
  const mapBounds=chartBounds[chart] ?? chartBounds.valley;
  const midX = (mapBounds.right + mapBounds.left) / 2;
  const midZ = (mapBounds.south + mapBounds.north) / 2;
  const scale = Math.min(width / (mapBounds.right - mapBounds.left), height / (mapBounds.south - mapBounds.north));
  return {
    scale,
    point: (x, z) => [width / 2 + (x - midX) * scale, height / 2 + (z - midZ) * scale],
    world: (x, y) => [midX + (x - width / 2) / scale, midZ + (y - height / 2) / scale]
  };
}

function background(width, height, chart) {
  const key = `${width}x${height}:${chart}`;
  if (backgrounds.has(key)) return backgrounds.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  const pixels = context.createImageData(width, height);
  const map = transform(width, height, chart);
  for (let py = 0; py < height; py += 2) {
    for (let px = 0; px < width; px += 2) {
      const [x, z] = map.world(px, py);
      const y = heightAt(x, z);
      const north = heightAt(x - 1.6, z - 1.6);
      const shade = Math.max(-.10, Math.min(.10, (y - north) * .024));
      const grain = (noise(x * .31, z * .31) - .5) * .035;
      const contour = y > 0 && Math.floor(y / 7) !== Math.floor(north / 7) ? -.064 : 0;
      const stone = Math.min(1, Math.max(0, (y - 15) / 95));
      const edge = y > -1.1 && y < .7 ? .078 : 0;
      const depth = z < -630 && y < 0 ? Math.min(1,-y/85)*.72 : 0;
      const base = y < 0 ? water.map((component,i)=>component-([.08,.10,.065][i]*depth)) : grass.map((component, i) => component + (rock[i] - component) * stone);
      const channels = base.map(component => 255 * (component + shade + grain + contour + edge));
      for (let oy = 0; oy < 2 && py + oy < height; oy++) {
        for (let ox = 0; ox < 2 && px + ox < width; ox++) {
          const index = ((py + oy) * width + px + ox) * 4;
          pixels.data[index] = channels[0];
          pixels.data[index + 1] = channels[1];
          pixels.data[index + 2] = channels[2];
          pixels.data[index + 3] = 255;
        }
      }
    }
  }
  context.putImageData(pixels, 0, 0);
  context.lineWidth = width > 500 ? 2 : 1.5;
  context.setLineDash([4,4]);
  function trace(route, color) {
    context.strokeStyle = color;
    context.beginPath();
    route.forEach(([x,z], i)=>{
      const [px,py] = map.point(x,z);
      if(i) context.lineTo(px,py);
      else context.moveTo(px,py);
    });
    context.stroke();
  }
  trace(trail, '#d2b37ca6');
  trace(coastTrail, '#edc586cc');
  const gapLine=Array.from({length:124},(_,index)=>{
    const z=-130-index*(616/123);
    return [gapCenter(z),z];
  });
  trace(gapLine, '#b4d7a1');
  backgrounds.set(key, canvas);
  return canvas;
}

export function drawMap(canvas, player, found, active, detailed = false, objective = null, selectedChart) {
  const { width, height } = canvas;
  const context = canvas.getContext('2d');
  const chart = selectedChart ?? (player.z < -520 ? 'coast' : player.z < -211 ? 'route' : 'valley');
  canvas.dataset.chart = chart;
  const map = transform(width, height, chart);
  context.drawImage(background(width, height, chart), 0, 0);
  const radius = detailed ? 6 : 4.5;
  for (const landmark of landmarks) {
    if (chart==='route' && landmark.id!=='basin') continue;
    const [x, y] = map.point(landmark.x, landmark.z);
    const marked = active === landmark.id;
    context.save();
    context.translate(x, y);
    context.rotate(Math.PI / 4);
    context.fillStyle = found.has(landmark.id) ? '#eac68a' : '#2c3630';
    context.strokeStyle = marked ? '#fff7d6' : '#ddba80';
    context.lineWidth = marked ? 2.4 : 1.5;
    context.fillRect(-radius, -radius, radius * 2, radius * 2);
    context.strokeRect(-radius, -radius, radius * 2, radius * 2);
    context.restore();
    if (detailed) {
      context.font = '600 13px system-ui';
      context.lineWidth = 4;
      context.strokeStyle = '#29342a';
      context.strokeText(landmark.name, x + 12, y + 4);
      context.fillStyle = '#f7e8c8';
      context.fillText(landmark.name, x + 12, y + 4);
    }
  }
  if (detailed && chart==='valley') {
    for (const cave of caves) {
      const [x, y] = map.point(cave.x, cave.z);
      context.fillStyle = '#26231f';
      context.strokeStyle = '#e1af86';
      context.lineWidth = 1.6;
      context.beginPath();
      context.moveTo(x - 6, y + 5);
      context.lineTo(x - 6, y);
      context.quadraticCurveTo(x, y - 10, x + 6, y);
      context.lineTo(x + 6, y + 5);
      context.closePath();
      context.fill();
      context.stroke();
      context.font = '600 11px system-ui';
      context.lineWidth = 3;
      context.strokeStyle = '#29342a';
      context.strokeText(cave.name, x + 11, y + 4);
      context.fillStyle = '#f2c7aa';
      context.fillText(cave.name, x + 11, y + 4);
    }
  }
  if(detailed) for(const place of destinations) {
    if (chart==='route' && place.id==='reef') continue;
    if (chart!=='valley' && place.id==='grotto') continue;
    const [x,y]=map.point(place.x,place.z);
    if(x<8 || x>width-8 || y<8 || y>height-8) continue;
    context.beginPath();
    context.arc(x,y,6,0,Math.PI*2);
    context.fillStyle=active===place.id ? '#ffe2a1' : '#393e38';
    context.strokeStyle='#f1c878';context.lineWidth=1.6;
    context.fill();context.stroke();
    context.font='650 12px system-ui';
    context.strokeStyle='#253327';context.lineWidth=3;
    const west=place.id==='west-cove' || place.id==='gap';
    const labelX=west ? x-10 : x+10;
    context.textAlign=west ? 'right' : 'left';
    context.strokeText(place.name,labelX,y+4);
    context.fillStyle='#ffe5ac';context.fillText(place.name,labelX,y+4);
    context.textAlign='start';
  }
  if (detailed && chart!=='route') for(const spot of shoreSpots) {
    const [x,y]=map.point(spot.x,spot.z);
    if (x<12 || x>width-12 || y<12 || y>height-12) continue;
    context.fillStyle='#a8dae0';
    context.beginPath();
    context.ellipse(x,y,5,2.6,0,0,Math.PI*2);
    context.fill();
    context.beginPath();
    context.moveTo(x+3,y);
    context.lineTo(x+8,y-3.5);
    context.lineTo(x+8,y+3.5);
    context.closePath();
    context.fill();
    context.font='650 11px system-ui';
    context.lineWidth=3;
    context.strokeStyle='#29342a';
    context.strokeText('Fishing bank',x+12,y+4);
    context.fillText('Fishing bank',x+12,y+4);
  }
  if (objective && !active) {
    const [ox,oy]=map.point(objective.x,objective.z);
    context.beginPath();
    context.arc(ox,oy,detailed?7:5,0,Math.PI*2);
    context.lineWidth=2;
    context.strokeStyle='#ffe2a1';
    context.stroke();
    if(detailed) {
      context.font='600 11px system-ui';
      context.strokeStyle='#29342a';
      context.lineWidth=3;
      context.strokeText('Story objective',ox+12,oy+5);
      context.fillStyle='#ffe2a1';
      context.fillText('Story objective',ox+12,oy+5);
    }
  }
  const [x, y] = map.point(player.x, player.z);
  const px = Math.min(width - 10, Math.max(10, x));
  const py = Math.min(height - 10, Math.max(10, y));
  context.save();
  context.translate(px, py);
  context.rotate(-player.yaw);
  context.fillStyle = '#fff5dc';
  context.strokeStyle = '#17251d';
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(0, -9);
  context.lineTo(6, 7);
  context.lineTo(0, 4);
  context.lineTo(-6, 7);
  context.closePath();
  context.fill();
  context.stroke();
  context.restore();
  if (detailed) {
    context.font = '700 15px monospace';
    context.fillStyle = '#ece0bf';
    context.fillText('N ↑', width - 53, 27);
    if (chart==='route') {
      context.font='700 11px system-ui';
      context.fillStyle='#b4d7a1';
      context.fillText('Fernstone Gap',18,height-37);
      context.fillStyle='#edc586';
      context.fillText('Saltwind Pass',18,height-19);
    }
  }
}

export function mapLandmark(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  const x = (event.clientX - rect.left) * canvas.width / rect.width;
  const y = (event.clientY - rect.top) * canvas.height / rect.height;
  const chart = canvas.dataset.chart;
  const map = transform(canvas.width, canvas.height, chart);
  const surveyPoints=chart==='route' ? landmarks.filter(place=>place.id==='basin') : landmarks;
  return [...surveyPoints,...destinations].filter(place => !(chart==='route' && place.id==='reef') && !(chart!=='valley' && place.id==='grotto')).find(landmark => {
    const [px, py] = map.point(landmark.x, landmark.z);
    return Math.hypot(x - px, y - py) < 19;
  });
}
