import assert from 'node:assert/strict';
import test from 'node:test';
import { isDismissKey, isTargetOutsideContainers } from './useDismissibleLayer.ts';

test('isTargetOutsideContainers returns false when target is inside any container', () => {
  const target = { id: 'child' };
  const inside = { contains: (t: unknown) => t === target };
  const other = { contains: () => false };

  assert.equal(isTargetOutsideContainers(target, [other, inside]), false);
});

test('isTargetOutsideContainers returns true when target is outside all containers', () => {
  const target = { id: 'outside' };
  const c1 = { contains: () => false };
  const c2 = { contains: () => false };

  assert.equal(isTargetOutsideContainers(target, [c1, c2, null]), true);
});

test('isTargetOutsideContainers ignores null targets', () => {
  const c1 = { contains: () => false };
  assert.equal(isTargetOutsideContainers(null, [c1]), false);
});

test('isDismissKey matches Escape only', () => {
  assert.equal(isDismissKey('Escape'), true);
  assert.equal(isDismissKey('Enter'), false);
  assert.equal(isDismissKey('Tab'), false);
});
