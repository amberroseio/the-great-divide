import test from 'node:test';
import assert from 'node:assert/strict';
import { createGraphics } from '../graphics.js';

const device = { dpr: 2, pixels: 2200000, start: 2 };
const step = (graphics, fps, seconds, work = 6) => {
  for (let i = 0; i < Math.round(fps * seconds); i++) graphics.sample(1000 / fps, work);
};
function storage() {
  const values = new Map();
  return { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
}

test('Auto lowers resolution before changing the detail tier', () => {
  const graphics = createGraphics(device);
  step(graphics, 29, 3);
  assert.equal(graphics.settings().id, 'high');
  assert.ok(graphics.settings().pixelRatio < 1.45);
  assert.equal(graphics.settings().shadow, 3072);
  step(graphics, 29, 12);
  assert.notEqual(graphics.settings().id, 'high');
  assert.ok(graphics.settings().reflection[0] < 1024);
});

test('fixed presets ignore changes in frame time and are remembered', () => {
  const data = storage();
  const graphics = createGraphics(device, data);
  graphics.select('medium');
  step(graphics, 19, 25);
  assert.equal(graphics.settings().pixelRatio, 1.15);
  const reopened = createGraphics(device, data);
  assert.equal(reopened.mode, 'medium');
  reopened.select('low');
  assert.equal(reopened.settings().grass, .48);
  reopened.select('high');
  assert.equal(reopened.settings().reflection[0], 1024);
});

test('a pause and an isolated long frame do not lower quality', () => {
  const graphics = createGraphics(device);
  step(graphics, 60, 2.2);
  graphics.sample(220, 180);
  graphics.sample(4200, 0);
  step(graphics, 60, 2.8);
  assert.equal(graphics.settings().pixelRatio, 1.45);
});

test('Auto remembers a stable level on a similar display', () => {
  const data = storage();
  const graphics = createGraphics(device, data);
  step(graphics, 29, 27);
  step(graphics, 31, 22);
  const reopened = createGraphics(device, data);
  assert.equal(reopened.settings().id, graphics.settings().id);
  assert.equal(reopened.settings().pixelRatio, graphics.settings().pixelRatio);
  const otherDisplay = createGraphics({ ...device, pixels: 4200000 }, data);
  assert.equal(otherDisplay.settings().id, 'high');
});

test('Auto improves tiers gradually and rolls back an unsuccessful increase', () => {
  const graphics = createGraphics({ ...device, start: 1 });
  step(graphics, 60, 6);
  assert.equal(graphics.settings().id, 'high');
  assert.ok(graphics.settings().pixelRatio < 1.45);
  step(graphics, 29, 4.5);
  assert.equal(graphics.settings().id, 'medium');
  step(graphics, 60, 10);
  assert.equal(graphics.settings().id, 'medium');
});
