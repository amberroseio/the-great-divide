import { heightAt } from './world-data.js?v=6';
import { camp, survival } from './survival.js?v=2';

export const dwellings = [
  { id:'shelter', w:1.55, d:1.06, door:.62, floorStep:1, wallStep:3 },
  { id:'hut', w:1.83, d:1.64, door:.51, floorStep:1, wallStep:2 },
  { id:'cabin', w:2.53, d:2.03, door:.59, floorStep:2, wallStep:3 }
].map(plot => {
  const { x, z } = camp[plot.id];
  const heights = [-1,1].flatMap(i => [-1,1].map(j => heightAt(x + i * plot.w, z + j * plot.d)));
  return { ...plot, x, z, y:Math.max(heightAt(x,z), ...heights) + .08 };
});

export function onFloor(plot,x,z) {
  return Math.abs(x - plot.x) < plot.w - .1 && Math.abs(z - plot.z) < plot.d - .10;
}
export function campHeight(x,z) {
  const plot = dwellings.find(plot => (survival.plans[plot.id] || 0) >= plot.floorStep && onFloor(plot,x,z));
  return plot?.y ?? heightAt(x,z);
}
export function campAllows(x,z,nx,nz) {
  return !dwellings.some(plot => {
    if ((survival.plans[plot.id] || 0) < plot.wallStep) return false;
    const px = nx - plot.x, pz = nz - plot.z;
    const edge = Math.abs(px) <= plot.w + .14 && Math.abs(pz) <= plot.d + .14 &&
      (Math.abs(px) >= plot.w - .19 || Math.abs(pz) >= plot.d - .19);
    if (!edge) return false;
    if (pz > 0 && (plot.id === 'shelter' || Math.abs(px) < plot.door)) return false;
    const oldX = Math.abs(x - plot.x), oldZ = Math.abs(z - plot.z);
    return !(oldX >= plot.w - .19 && oldX <= plot.w + .14 && Math.abs(px) > oldX)
      && !(oldZ >= plot.d - .19 && oldZ <= plot.d + .14 && Math.abs(pz) > oldZ);
  });
}
