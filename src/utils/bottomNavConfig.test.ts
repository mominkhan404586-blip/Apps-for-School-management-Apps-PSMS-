import test from 'node:test';
import assert from 'node:assert/strict';
import type { Role } from '../types';
import { getBottomNavConfig, isMoreDrawerTabActive } from './bottomNavConfig';

const ALL_ROLES: Role[] = ['central_admin', 'school_admin', 'teacher', 'guardian'];

test('every role has exactly 5 primary tabs and non-empty more tabs', () => {
  for (const role of ALL_ROLES) {
    const cfg = getBottomNavConfig(role);
    assert.equal(cfg.primaryTabs.length, 5, `${role} should have 5 primary tabs`);
    assert.ok(cfg.moreTabs.length >= 8, `${role} should have comprehensive More drawer items`);

    const primaryIds = new Set(cfg.primaryTabs.map((t) => t.id));
    assert.equal(primaryIds.size, 5, `${role} primary tab IDs must be unique`);

    for (const moreItem of cfg.moreTabs) {
      assert.equal(
        primaryIds.has(moreItem.id),
        false,
        `${role} moreTabs item "${moreItem.id}" should not duplicate primaryTabs`
      );
    }
  }
});

test('guardian profile tab is strictly inside More menu and never on primary bottom bar', () => {
  const guardianCfg = getBottomNavConfig('guardian');
  assert.deepEqual(
    guardianCfg.primaryTabs.map((t) => t.id),
    ['dashboard', 'child', 'attendance', 'routine', 'todays_lessons']
  );
  assert.equal(
    guardianCfg.primaryTabs.some((t) => t.id === 'profile'),
    false
  );
  assert.equal(
    guardianCfg.moreTabs.some((t) => t.id === 'profile'),
    true
  );
  assert.equal(isMoreDrawerTabActive('guardian', 'profile'), true);
  assert.equal(isMoreDrawerTabActive('guardian', 'child'), false);
});

test('central_admin, school_admin, and teacher primary tabs match strict role specification', () => {
  assert.deepEqual(
    getBottomNavConfig('central_admin').primaryTabs.map((t) => t.id),
    ['dashboard', 'schools', 'teachers', 'academics', 'notices']
  );
  assert.deepEqual(
    getBottomNavConfig('school_admin').primaryTabs.map((t) => t.id),
    ['dashboard', 'student_attendance_qr', 'school_operations', 'classes', 'notices']
  );
  assert.deepEqual(
    getBottomNavConfig('teacher').primaryTabs.map((t) => t.id),
    ['dashboard', 'student_attendance_qr', 'my_work', 'my_classes', 'notices']
  );
});
