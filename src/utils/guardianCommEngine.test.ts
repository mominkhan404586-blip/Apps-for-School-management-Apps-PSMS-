import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GUARDIAN_COMM_LIMITS,
  buildFirestoreGuardianMessagePayload,
  buildFirestoreLeaveRequestPayload,
  countPendingLeaves,
  filterLeavesForSchool,
  groupMessageThreadsByStudent,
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

test('filterLeavesForSchool, countPendingLeaves, and groupMessageThreadsByStudent isolate by school and sort pending first', () => {
  const leaves = filterLeavesForSchool(
    [
      {
        id: 'lv-300',
        schoolId: 'sch-01',
        studentId: 'STU-1',
        studentName: 'রাহিম',
        reasonType: 'অসুস্থতা',
        dateRange: '2026-12-22',
        note: 'জ্বর',
        status: 'approved',
      },
      {
        id: 'lv-100',
        schoolId: 'sch-01',
        studentId: 'STU-2',
        studentName: 'করিম',
        reasonType: 'পারিবারিক',
        dateRange: '2026-12-23',
        note: 'জরুরি কাজ',
        status: 'pending',
      },
      {
        id: 'lv-999',
        schoolId: 'sch-99',
        studentId: 'STU-9',
        studentName: 'অন্য স্কুল',
        reasonType: 'ভ্রমণ',
        dateRange: '2026-12-24',
        note: 'অন্য',
        status: 'pending',
      },
    ],
    'sch-01'
  );
  assert.equal(leaves.length, 2);
  assert.equal(leaves[0].id, 'lv-100');
  assert.equal(countPendingLeaves(leaves), 1);

  const threads = groupMessageThreadsByStudent(
    [
      {
        id: 'msg-1',
        schoolId: 'sch-01',
        studentId: 'STU-1',
        sender: 'guardian',
        senderName: 'মা',
        text: 'সালাম স্যার',
        time: '০৯:০০',
      },
      {
        id: 'msg-2',
        schoolId: 'sch-01',
        studentId: 'STU-1',
        sender: 'teacher',
        senderName: 'শিক্ষক',
        text: 'ওয়ালাইকুম সালাম',
        time: '০৯:০৫',
      },
      {
        id: 'msg-3',
        schoolId: 'sch-99',
        studentId: 'STU-9',
        sender: 'guardian',
        senderName: 'অন্য অভিভাবক',
        text: 'অন্য স্কুলের বার্তা',
        time: '০৯:১০',
      },
    ],
    [{ id: 'STU-1', nameBn: 'রাহিম', nameEn: 'Rahim', className: 'Class 5', roll: 1, schoolId: 'sch-01' }],
    'sch-01'
  );
  assert.equal(threads.length, 1);
  assert.equal(threads[0].messages.length, 2);
  assert.equal(threads[0].lastMessage.id, 'msg-2');
});
