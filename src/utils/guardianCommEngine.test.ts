import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GUARDIAN_COMM_LIMITS,
  buildFirestoreGuardianMessagePayload,
  buildFirestoreLeaveRequestPayload,
  mapFirestoreLeaveToItem,
  mapFirestoreMessageToItem,
  mergeGuardianMessagesById,
  mergeLeaveRequestsById,
} from './guardianCommEngine';

test('buildFirestoreLeaveRequestPayload enforces bounds, strips unsafe ID chars, and preserves status', () => {
  const payload = buildFirestoreLeaveRequestPayload(
    {
      id: 'lv/123 456',
      studentId: 'STU-001',
      studentName: 'রাহিম আহমেদ',
      reasonType: 'অসুস্থতা',
      dateRange: '2026-12-22 থেকে 2026-12-23',
      note: 'জ্বরের কারণে ২ দিন উপস্থিত থাকতে পারবে না।'.repeat(60),
      status: 'pending',
    },
    'uid-parent-1',
    'sch-01'
  );

  assert.equal(payload.leaveId, 'lv-123-456');
  assert.equal(payload.schoolId, 'sch-01');
  assert.equal(payload.studentId, 'STU-001');
  assert.equal(payload.status, 'pending');
  assert.ok(payload.note.length <= GUARDIAN_COMM_LIMITS.noteMax);
});

test('buildFirestoreGuardianMessagePayload enforces sender enum and text length cap', () => {
  const payload = buildFirestoreGuardianMessagePayload(
    {
      id: 'msg-999',
      studentId: 'STU-001',
      sender: 'guardian',
      senderName: 'Md. Karim (Parent)',
      text: 'স্যার, আজকের বাড়ির কাজ সম্পর্কে একটু জানতে চাই।'.repeat(50),
      time: 'এইমাত্র',
    },
    'uid-parent-1',
    'sch-01'
  );

  assert.equal(payload.messageId, 'msg-999');
  assert.equal(payload.sender, 'guardian');
  assert.ok(payload.text.length <= GUARDIAN_COMM_LIMITS.messageTextMax);
});

test('mapFirestore* and merge* deduplicate optimistic and cloud records cleanly', () => {
  const leaveRemote = mapFirestoreLeaveToItem({
    leaveId: 'lv-200',
    schoolId: 'sch-01',
    studentId: 'STU-001',
    studentName: 'আয়েশা',
    reasonType: 'পারিবারিক কাজ',
    dateRange: '2026-12-25',
    note: 'অনুমতি প্রার্থনা করছি',
    status: 'approved',
  });
  assert.ok(leaveRemote);
  const mergedLeaves = mergeLeaveRequestsById(
    [
      { ...leaveRemote!, status: 'pending' },
      {
        id: 'lv-100',
        studentId: 'STU-001',
        studentName: 'আয়েশা',
        reasonType: 'অসুস্থতা',
        dateRange: '2026-12-20',
        note: 'পুরোনো আবেদন',
        status: 'pending',
      },
    ],
    [leaveRemote!]
  );
  assert.equal(mergedLeaves.length, 2);
  assert.equal(mergedLeaves[0].id, 'lv-200');
  assert.equal(mergedLeaves[0].status, 'approved');

  const msgRemote = mapFirestoreMessageToItem({
    messageId: 'msg-200',
    schoolId: 'sch-01',
    studentId: 'STU-001',
    sender: 'teacher',
    senderName: 'মোঃ রহিম স্যার',
    text: 'ধন্যবাদ, আমি দেখেছি।',
    time: '১০:৩০',
  });
  assert.ok(msgRemote);
  const mergedMsgs = mergeGuardianMessagesById(
    [
      {
        id: 'msg-100',
        studentId: 'STU-001',
        sender: 'guardian',
        senderName: 'অভিভাবক',
        text: 'আসসালামু আলাইকুম',
        time: '১০:২০',
      },
    ],
    [msgRemote!]
  );
  assert.equal(mergedMsgs.length, 2);
  assert.equal(mergedMsgs[0].id, 'msg-100');
  assert.equal(mergedMsgs[1].id, 'msg-200');
});
