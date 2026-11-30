import { FeeRecord, Language, StudentAttendanceHistoryEntry, StudentRecord } from '../types';

export function escapeCsvCell(value: unknown): string {
  const str = value === undefined || value === null ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function attendanceHistoryToCsv(input: {
  records: StudentAttendanceHistoryEntry[];
  students: StudentRecord[];
  lang: Language;
}): string {
  const studentMap = new Map(input.students.map((s) => [s.id, s]));
  const headers =
    input.lang === 'bn'
      ? ['তারিখ', 'স্থায়ী আইডি', 'শিক্ষার্থীর নাম', 'শ্রেণি', 'শাখা', 'রোল', 'অবস্থা', 'প্রবেশ সময়', 'প্রস্থান সময়', 'উৎস']
      : ['Date', 'Permanent ID', 'Student Name', 'Class', 'Section', 'Roll', 'Status', 'Entry Time', 'Exit Time', 'Source'];

  const rows = input.records.map((r) => {
    const stu = studentMap.get(r.studentId);
    const name = stu ? (input.lang === 'bn' ? stu.nameBn : stu.nameEn) : r.studentId;
    return [
      r.dateIso,
      stu?.permanentId ?? '',
      name,
      stu?.className ?? '',
      stu?.section ?? '',
      stu?.roll ?? '',
      r.status,
      r.scanTime ?? '',
      r.exitTime ?? '',
      r.source,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return `\uFEFF${[headers.map(escapeCsvCell).join(','), ...rows].join('\r\n')}`;
}

export function feeLedgerToCsv(input: {
  fees: FeeRecord[];
  students: StudentRecord[];
  lang: Language;
}): string {
  const studentMap = new Map(input.students.map((s) => [s.id, s]));
  const headers =
    input.lang === 'bn'
      ? ['রশিদ নং', 'স্থায়ী আইডি', 'শিক্ষার্থীর নাম', 'শ্রেণি', 'খাত', 'মাস', 'মোট ফি (টাকা)', 'পরিশোধিত (টাকা)', 'বকেয়া (টাকা)', 'মাধ্যম', 'লেনদেন আইডি', 'পরিশোধের তারিখ']
      : ['Receipt No', 'Permanent ID', 'Student Name', 'Class', 'Category', 'Month', 'Total (BDT)', 'Paid (BDT)', 'Due (BDT)', 'Method', 'Transaction Ref', 'Paid Date'];

  const rows = input.fees.map((f) => {
    const stu = studentMap.get(f.studentId);
    const due = Math.max(0, f.totalAmount - f.paidAmount);
    return [
      f.receiptNo,
      stu?.permanentId ?? f.studentId,
      f.studentName,
      f.className,
      input.lang === 'bn' ? f.categoryBn : f.categoryEn,
      f.month,
      f.totalAmount,
      f.paidAmount,
      due,
      f.method,
      f.transactionRef,
      f.paidDate,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return `\uFEFF${[headers.map(escapeCsvCell).join(','), ...rows].join('\r\n')}`;
}

export function computeAttendanceExportSummary(records: StudentAttendanceHistoryEntry[]) {
  let present = 0;
  let late = 0;
  let absent = 0;
  for (const r of records) {
    if (r.status === 'present') present += 1;
    else if (r.status === 'late') late += 1;
    else if (r.status === 'absent') absent += 1;
  }
  const total = present + late + absent;
  const ratePct = total > 0 ? Math.round(((present + late) / total) * 1000) / 10 : 0;
  return { present, late, absent, total, ratePct };
}

export function computeFeeExportSummary(fees: FeeRecord[]) {
  let totalExpected = 0;
  let totalCollected = 0;
  for (const f of fees) {
    totalExpected += f.totalAmount;
    totalCollected += f.paidAmount;
  }
  const totalDue = Math.max(0, totalExpected - totalCollected);
  return { totalExpected, totalCollected, totalDue, count: fees.length };
}
