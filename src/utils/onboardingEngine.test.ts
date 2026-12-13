import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CURRENT_TUTORIAL_VERSION,
  advanceTutorialStep,
  completeTutorial,
  createDefaultOnboardingProgress,
  getRoleTutorialSteps,
  getUnseenWhatsNew,
  markWhatsNewSeen,
  previousTutorialStep,
  restartTutorial,
  resumeTutorial,
  sanitizeOnboardingProgress,
  setHideFutureIntroduction,
  shouldShowFirstLoginWelcome,
  skipTutorial,
} from './onboardingEngine';

test('role tutorials return only permitted features for each role', () => {
  const caSteps = getRoleTutorialSteps('central_admin');
  const saSteps = getRoleTutorialSteps('school_admin');
  const tchSteps = getRoleTutorialSteps('teacher');
  const parSteps = getRoleTutorialSteps('guardian');

  assert.ok(caSteps.length >= 10);
  assert.ok(saSteps.length >= 10);
  assert.ok(tchSteps.length >= 9);
  assert.ok(parSteps.length >= 8);

  // Teacher tutorial must never contain Super Admin / Central Admin governance tabs
  assert.equal(
    tchSteps.some((s) => s.targetTab === 'schools' || s.targetTab === 'approval'),
    false
  );
  // Parent tutorial must never expose admin or teacher marks entry tabs
  assert.equal(
    parSteps.some((s) => s.targetTab === 'schools' || s.targetTab === 'assessment' || s.targetTab === 'teachers'),
    false
  );
});

test('first login welcome only shows once until skipped or completed, and stays per-UID isolated', () => {
  const userA = createDefaultOnboardingProgress('uid-A', 'teacher', '2026-12-01T10:00:00Z');
  const userB = createDefaultOnboardingProgress('uid-B', 'guardian', '2026-12-01T10:00:00Z');

  assert.equal(shouldShowFirstLoginWelcome(userA, false), true);
  assert.equal(shouldShowFirstLoginWelcome(userA, true), false); // bypassed in ?autostart=1

  const skippedA = skipTutorial(userA, false, '2026-12-01T10:05:00Z');
  assert.equal(shouldShowFirstLoginWelcome(skippedA, false), false);
  // Skipping for user A must never affect user B
  assert.equal(shouldShowFirstLoginWelcome(userB, false), true);

  const resumedA = resumeTutorial(skippedA);
  assert.equal(shouldShowFirstLoginWelcome(resumedA, false), true);

  const hiddenA = setHideFutureIntroduction(resumedA, true);
  assert.equal(shouldShowFirstLoginWelcome(hiddenA, false), false);
});

test('advancing, going back, completing, and restarting tutorial state cleanly', () => {
  let state = createDefaultOnboardingProgress('uid-1', 'guardian');
  const total = getRoleTutorialSteps('guardian').length;

  state = advanceTutorialStep(state);
  assert.equal(state.currentTutorialStep, 1);
  assert.equal(state.completedTutorials.length, 1);

  state = previousTutorialStep(state);
  assert.equal(state.currentTutorialStep, 0);

  for (let i = 0; i < total; i += 1) {
    state = advanceTutorialStep(state);
  }
  assert.equal(state.onboardingCompleted, true);
  assert.equal(state.tutorialSkipped, false);
  assert.equal(shouldShowFirstLoginWelcome(state, false), false);

  const restarted = restartTutorial(state);
  assert.equal(restarted.onboardingCompleted, false);
  assert.equal(restarted.currentTutorialStep, 0);
  assert.equal(restarted.completedTutorials.length, 0);
});

test('completeTutorial marks all steps done and WhatsNew updates do not force welcome tour replay', () => {
  const done = completeTutorial(createDefaultOnboardingProgress('uid-2', 'school_admin'));
  assert.equal(done.onboardingCompleted, true);
  assert.equal(done.tutorialVersion, CURRENT_TUTORIAL_VERSION);
  assert.equal(shouldShowFirstLoginWelcome(done, false), false);

  const unseen = getUnseenWhatsNew(done);
  assert.ok(unseen.length > 0);
  const afterSeen = markWhatsNewSeen(done, unseen[0].id);
  assert.equal(getUnseenWhatsNew(afterSeen).length, unseen.length - 1);
});

test('sanitizeOnboardingProgress clamps out-of-range steps safely', () => {
  const sanitized = sanitizeOnboardingProgress(
    {
      currentTutorialStep: 999,
      onboardingCompleted: false,
      tutorialSkipped: false,
    },
    'uid-3',
    'teacher'
  );
  assert.equal(sanitized.currentTutorialStep, getRoleTutorialSteps('teacher').length - 1);
  assert.equal(sanitized.userId, 'uid-3');
});

import {
  getContextualHelpGuide,
  getHelpFaqsForRole,
  getManualChaptersForRole,
} from './onboardingEngine';

test('contextual help, FAQs, and user manual respect user roles cleanly', () => {
  const secGuide = getContextualHelpGuide('account_security');
  assert.ok(secGuide);
  assert.ok(secGuide.rulesEn.length >= 2);
  assert.equal(getContextualHelpGuide('non_existent_topic'), null);

  const guardianFaqs = getHelpFaqsForRole('guardian');
  const adminFaqs = getHelpFaqsForRole('central_admin');
  assert.ok(guardianFaqs.length >= 3);
  assert.ok(adminFaqs.length >= 3);

  const teacherManual = getManualChaptersForRole('teacher');
  const schoolAdminManual = getManualChaptersForRole('school_admin');
  assert.ok(teacherManual.length >= 2);
  assert.ok(schoolAdminManual.length >= 2);
});

