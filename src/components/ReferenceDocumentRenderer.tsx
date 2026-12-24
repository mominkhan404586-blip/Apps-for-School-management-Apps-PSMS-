import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import type { ImmutableDocumentSnapshot } from '../types/documentManagement';
import { getDatePartsBn, toBnDigits } from '../utils/documentManagementEngine';

interface ReferenceDocumentRendererProps {
  snapshot: ImmutableDocumentSnapshot;
  /** Render full A4 millimeter dimensions for print/PDF or responsive preview wrapper */
  mode?: 'preview' | 'print';
}

function useQrDataUrl(url: string | undefined, enabled: boolean): string {
  const [dataUrl, setDataUrl] = useState('');
  useEffect(() => {
    if (!enabled || !url) {
      setDataUrl('');
      return;
    }
    let active = true;
    QRCode.toDataURL(url, { width: 120, margin: 1, color: { dark: '#0f172a', light: '#ffffff' } })
      .then((res) => {
        if (active) setDataUrl(res);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [url, enabled]);
  return dataUrl;
}

/**
 * Clean configurable emblem slot — displays uploaded School Logo or Optional Authorized Emblem,
 * or a clean labeled circle frame when blank. NEVER fabricates unauthorized government seals.
 */
const EmblemSlot: React.FC<{
  url?: string;
  size?: number;
  label?: string;
  borderColor?: string;
}> = ({ url, size = 56, label = 'লোগো', borderColor = '#1e5631' }) => {
  if (url) {
    return (
      <div
        className="rounded-full bg-white flex items-center justify-center overflow-hidden shrink-0"
        style={{ width: size, height: size, border: `1.5px solid ${borderColor}` }}
      >
        <img src={url} alt={label} className="w-full h-full object-contain p-0.5" />
      </div>
    );
  }
  return (
    <div
      className="rounded-full bg-white/80 flex items-center justify-center text-center shrink-0 select-none"
      style={{
        width: size,
        height: size,
        border: `1.2px dashed ${borderColor}66`,
        color: `${borderColor}aa`,
        fontSize: Math.max(8, Math.round(size * 0.16)),
        lineHeight: 1.15,
      }}
    >
      {label}
    </div>
  );
};

/**
 * Diagonal status stamp rendered on non-final or inactive documents (Draft / Reissued / Cancelled)
 */
const DocumentStatusStamp: React.FC<{ status?: string }> = ({ status }) => {
  if (!status || status === 'Issued' || status === 'Approved') return null;
  const isCancelled = status === 'Cancelled' || status === 'Rejected';
  const isReissued = status === 'Reissued';
  const label = isCancelled ? 'CANCELLED' : isReissued ? 'REISSUED' : 'DRAFT';
  const colorClass = isCancelled
    ? 'border-red-600 text-red-600'
    : isReissued
      ? 'border-amber-600 text-amber-600'
      : 'border-slate-500 text-slate-600';
  return (
    <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-30">
      <div
        className={`border-4 text-5xl font-black px-8 py-3 rotate-[-18deg] opacity-45 tracking-widest ${colorClass}`}
      >
        {label}
      </div>
    </div>
  );
};

/**
 * Repeating tiled school-name watermark used in Certificate V4 (gray diamond) & V5 (gold diamond)
 */
const TiledSchoolWatermark: React.FC<{ text: string; color: string; opacity?: number }> = ({
  text,
  color,
  opacity = 0.08,
}) => {
  if (!text.trim()) return null;
  const rows = Array.from({ length: 12 });
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 overflow-hidden z-0 flex flex-col justify-around"
      style={{ opacity }}
    >
      {rows.map((_, rIdx) => (
        <div
          key={rIdx}
          className="whitespace-nowrap flex justify-around text-[11px] font-bold tracking-wide"
          style={{
            color,
            transform: rIdx % 2 === 0 ? 'translateX(-16px)' : 'translateX(16px)',
          }}
        >
          <span>{text}</span>
          <span>{text}</span>
          <span>{text}</span>
          <span>{text}</span>
        </div>
      ))}
    </div>
  );
};

/**
 * Ornamental SVG Border Frame faithful to each reference design.
 */
const OrnamentalCertificateBorder: React.FC<{
  borderStyle: 'green_scallop' | 'green_chevron' | 'gray_diamond' | 'gold_diamond';
}> = ({ borderStyle }) => {
  const palette =
    borderStyle === 'gold_diamond'
      ? { stroke: '#8b6914', accent: '#c9a227', bg: '#fefdf5', wave: '#f5ecd2' }
      : borderStyle === 'gray_diamond'
        ? { stroke: '#374151', accent: '#6b7280', bg: '#fafbfa', wave: '#eceef0' }
        : borderStyle === 'green_chevron'
          ? { stroke: '#2d5a27', accent: '#4f7a38', bg: '#f6faf2', wave: '#e6f2de' }
          : { stroke: '#1e5631', accent: '#2f7a47', bg: '#f4faf5', wave: '#dfefe3' };

  const patternId = `psms-border-${borderStyle}`;
  const waveId = `psms-wave-${borderStyle}`;

  return (
    <>
      {/* Subtle Guilloche Wavy Backdrop */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full z-0"
        preserveAspectRatio="none"
        viewBox="0 0 1000 700"
      >
        <defs>
          <pattern id={waveId} width="120" height="40" patternUnits="userSpaceOnUse">
            <path
              d="M0 20 Q 30 0, 60 20 T 120 20"
              fill="none"
              stroke={palette.wave}
              strokeWidth="1.4"
            />
            <path
              d="M0 32 Q 30 12, 60 32 T 120 32"
              fill="none"
              stroke={palette.wave}
              strokeWidth="0.9"
            />
          </pattern>
        </defs>
        <rect x="0" y="0" width="1000" height="700" fill={palette.bg} />
        <rect x="0" y="0" width="1000" height="700" fill={`url(#${waveId})`} />
      </svg>

      {/* Ornamental Outer Chain Border */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 w-full h-full z-0"
        viewBox="0 0 1000 707"
        preserveAspectRatio="none"
      >
        <defs>
          {borderStyle === 'green_scallop' && (
            <pattern id={patternId} width="24" height="24" patternUnits="userSpaceOnUse">
              <circle cx="12" cy="12" r="9" fill="none" stroke={palette.stroke} strokeWidth="2.2" />
              <path d="M3 12 Q12 2 21 12 Q12 22 3 12 Z" fill={palette.accent} fillOpacity="0.28" stroke={palette.stroke} strokeWidth="1" />
              <circle cx="12" cy="12" r="2.2" fill={palette.stroke} />
            </pattern>
          )}
          {borderStyle === 'green_chevron' && (
            <pattern id={patternId} width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M0 12 L12 2 L24 12 L12 22 Z" fill={palette.accent} fillOpacity="0.22" stroke={palette.stroke} strokeWidth="1.8" />
              <path d="M6 12 L12 7 L18 12 L12 17 Z" fill={palette.stroke} fillOpacity="0.45" />
            </pattern>
          )}
          {(borderStyle === 'gray_diamond' || borderStyle === 'gold_diamond') && (
            <pattern id={patternId} width="20" height="20" patternUnits="userSpaceOnUse">
              <rect x="0" y="0" width="20" height="20" fill={palette.stroke} />
              <polygon points="10,2 18,10 10,18 2,10" fill={palette.accent} />
              <polygon points="10,6 14,10 10,14 6,10" fill={palette.bg} />
            </pattern>
          )}
        </defs>

        {/* Border Strips */}
        <rect x="10" y="10" width="980" height="18" fill={`url(#${patternId})`} />
        <rect x="10" y="679" width="980" height="18" fill={`url(#${patternId})`} />
        <rect x="10" y="10" width="18" height="687" fill={`url(#${patternId})`} />
        <rect x="972" y="10" width="18" height="687" fill={`url(#${patternId})`} />

        {/* Outer + Double Inner Hairlines */}
        <rect x="10" y="10" width="980" height="687" fill="none" stroke={palette.stroke} strokeWidth="2.5" />
        <rect x="28" y="28" width="944" height="651" fill="none" stroke={palette.stroke} strokeWidth="1.8" />
        <rect x="34" y="34" width="932" height="639" fill="none" stroke={palette.accent} strokeWidth="0.9" />

        {/* Corner Rosette Motifs */}
        {[
          [19, 19],
          [981, 19],
          [19, 688],
          [981, 688],
        ].map(([cx, cy], idx) => (
          <g key={idx}>
            <circle cx={cx} cy={cy} r="13" fill={palette.bg} stroke={palette.stroke} strokeWidth="2.2" />
            <circle cx={cx} cy={cy} r="7.5" fill={palette.accent} fillOpacity="0.35" stroke={palette.stroke} strokeWidth="1.2" />
            <circle cx={cx} cy={cy} r="3" fill={palette.stroke} />
          </g>
        ))}
      </svg>
    </>
  );
};

/* =====================================================================
 * TEMPLATE 1: DETAILED 3-TERM ACADEMIC MARKSHEET (Portrait A4 — Ref 1)
 * ===================================================================== */
const MarksheetDetailed3TermView: React.FC<{
  snapshot: ImmutableDocumentSnapshot;
  qrDataUrl: string;
}> = ({ snapshot, qrDataUrl }) => {
  const ms = snapshot.marksheet;
  const legend = ms?.gradeLegend ?? snapshot.gradeLegend;
  const subjects = ms?.subjects ?? [];
  const totals = ms?.termTotals;
  const qualities = ms?.personalQualities ?? [];
  const comments = ms?.teacherComments ?? { term1: '', term2: '', term3: '' };

  const renderCellNum = (val: number | null | undefined, absent?: boolean) => {
    if (absent) return 'অনু.';
    if (val === null || val === undefined) return '-';
    return toBnDigits(val);
  };

  return (
    <div
      className="official-ref-doc-sheet official-ref-doc-font bg-white text-slate-900 relative box-border"
      style={{
        width: '210mm',
        minHeight: '297mm',
        padding: '6mm',
        border: '1.5px solid #1e293b',
      }}
    >
      {/* Header Row */}
      <div className="flex items-start justify-between gap-3 pb-2">
        <div className="w-[72px] shrink-0">
          <EmblemSlot
            url={snapshot.school.logoUrl}
            size={64}
            label="লোগো"
            borderColor="#1e3a8a"
          />
        </div>
        <div className="flex-1 text-center pt-0.5">
          <h1
            className="font-extrabold tracking-tight leading-snug"
            style={{ color: '#0f2b66', fontSize: '21px' }}
          >
            {snapshot.school.schoolNameBn}
          </h1>
          <div className="text-[11px] font-medium text-slate-800 mt-0.5">
            {snapshot.school.upazilaBn ? `উপজেলা: ${snapshot.school.upazilaBn}` : ''}
            {snapshot.school.upazilaBn && snapshot.school.districtBn ? ', ' : ''}
            {snapshot.school.districtBn ? `জেলা: ${snapshot.school.districtBn}` : ''}
            {!snapshot.school.upazilaBn && !snapshot.school.districtBn ? snapshot.school.fullAddressBn : ''}
          </div>
          <div
            className="text-[11px] font-bold mt-0.5"
            style={{ color: '#4c1d95' }}
          >
            {snapshot.school.emisCode ? `EMIS No: ${toBnDigits(snapshot.school.emisCode)}` : ''}
            {snapshot.school.emisCode && snapshot.school.ipemisCode ? '; ' : ''}
            {snapshot.school.ipemisCode ? `IPEMIS Code: ${toBnDigits(snapshot.school.ipemisCode)}` : ''}
          </div>
        </div>
        <div className="w-[72px] shrink-0 flex flex-col items-end">
          {snapshot.showQrCode && qrDataUrl && (
            <div className="text-center">
              <img src={qrDataUrl} alt="QR Verification" className="w-[50px] h-[50px] border border-slate-300" />
              <div className="text-[7px] font-mono text-slate-600 mt-0.5">{snapshot.serialNumber}</div>
            </div>
          )}
        </div>
      </div>

      {/* Black Rounded Pill Badge: Mark Sheet */}
      <div className="flex justify-center my-1.5">
        <div
          className="px-8 py-1.5 text-white font-extrabold tracking-wide rounded-lg"
          style={{ backgroundColor: '#000000', fontSize: '16px' }}
        >
          Mark Sheet
        </div>
      </div>

      {/* Upper 2-Column Info + Grading Legend Block */}
      <div className="grid grid-cols-12 gap-3 mt-2 items-stretch">
        <div className="col-span-7 border-[1.5px] border-slate-800 p-2.5 flex flex-col justify-between bg-white">
          <div className="text-[13px] font-semibold text-slate-900">
            শিক্ষার্থীর নাম:{' '}
            <span className="font-extrabold">{snapshot.student.nameBn}</span>
          </div>
          <div className="mt-2.5 border border-slate-700 px-2.5 py-1.5 flex flex-wrap items-center gap-3 text-[12px]">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              শ্রেণি:
              <span
                className="inline-block px-2 py-0.5 text-white font-bold rounded-[3px] min-w-[44px] text-center"
                style={{ backgroundColor: '#2ea44f' }}
              >
                {snapshot.student.className}
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5 font-semibold">
              রোল:
              <span
                className="inline-block px-2 py-0.5 text-white font-bold rounded-[3px] min-w-[28px] text-center"
                style={{ backgroundColor: '#2ea44f' }}
              >
                {snapshot.student.roll}
              </span>
            </span>
            <span className="font-semibold">
              শাখা: <span className="font-normal">{snapshot.student.section || 'প্রযোজ্য নয়'}</span>
            </span>
            <span className="ml-auto text-[10px] text-slate-600">
              শিক্ষাবর্ষ: {snapshot.academicYear}
            </span>
          </div>
        </div>

        {/* Dynamic Grading Legend Table from PSMS School Settings */}
        <div className="col-span-5">
          {snapshot.showGradeTable && (
            <table className="w-full border-collapse border border-slate-800 text-[10px] text-center">
              <thead>
                <tr style={{ backgroundColor: '#e2ede2' }}>
                  <th className="border border-slate-800 px-1.5 py-1 font-bold">প্রাপ্ত নম্বর</th>
                  <th className="border border-slate-800 px-1.5 py-1 font-bold">গ্রেড</th>
                  <th className="border border-slate-800 px-1.5 py-1 font-bold">শিক্ষণ অর্জন</th>
                </tr>
              </thead>
              <tbody>
                {legend.slice(0, 7).map((item, idx) => (
                  <tr key={idx}>
                    <td className="border border-slate-800 px-1.5 py-0.5">{item.rangeLabelBn}</td>
                    <td className="border border-slate-800 px-1.5 py-0.5 font-bold">{item.gradeLabel}</td>
                    <td className="border border-slate-800 px-1.5 py-0.5">{item.remarkBn || item.remarkEn}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Section Title */}
      <div
        className="text-center font-bold text-[12px] mt-3 mb-1"
        style={{ color: '#0e5b88' }}
      >
        বিষয়ভিত্তিক বিস্তারিত তথ্য
      </div>

      {/* Main 3-Term Bordered Table */}
      <table className="w-full border-collapse border-[1.5px] border-slate-800 text-[10px] text-center">
        <thead>
          <tr style={{ backgroundColor: '#e2ede2' }}>
            <th rowSpan={2} className="border border-slate-800 px-2 py-1 font-bold text-left w-[20%]">
              বিষয়
            </th>
            <th colSpan={3} className="border border-slate-800 px-1 py-0.5 font-bold">
              ১ম প্রান্তিক
            </th>
            <th colSpan={3} className="border border-slate-800 px-1 py-0.5 font-bold">
              ২য় প্রান্তিক
            </th>
            <th colSpan={3} className="border border-slate-800 px-1 py-0.5 font-bold">
              ৩য় প্রান্তিক
            </th>
            <th colSpan={5} className="border border-slate-800 px-1 py-0.5 font-bold">
              চূড়ান্ত ফলাফল
            </th>
          </tr>
          <tr style={{ backgroundColor: '#edf4ed' }}>
            <th className="border border-slate-800 px-0.5 py-0.5">ধারা.</th>
            <th className="border border-slate-800 px-0.5 py-0.5">সাময়.</th>
            <th className="border border-slate-800 px-0.5 py-0.5 font-bold">মোট</th>
            <th className="border border-slate-800 px-0.5 py-0.5">ধারা.</th>
            <th className="border border-slate-800 px-0.5 py-0.5">সাময়.</th>
            <th className="border border-slate-800 px-0.5 py-0.5 font-bold">মোট</th>
            <th className="border border-slate-800 px-0.5 py-0.5">ধারা.</th>
            <th className="border border-slate-800 px-0.5 py-0.5">সাময়.</th>
            <th className="border border-slate-800 px-0.5 py-0.5 font-bold">মোট</th>
            <th className="border border-slate-800 px-1 py-0.5 font-bold">সর্বমোট</th>
            <th className="border border-slate-800 px-1 py-0.5 font-bold">গড়</th>
            <th className="border border-slate-800 px-1 py-0.5 font-bold">গ্রেড</th>
            <th className="border border-slate-800 px-1 py-0.5 font-bold">মেধা ক্রম</th>
            <th className="border border-slate-800 px-1 py-0.5 font-bold">মন্তব্য</th>
          </tr>
        </thead>
        <tbody>
          {subjects.length > 0 ? (
            subjects.map((row, idx) => (
              <tr key={idx}>
                <td className="border border-slate-800 px-2 py-1 text-left font-medium">
                  {row.subjectBn}-{toBnDigits(row.fullMarks)}
                </td>
                <td className="border border-slate-800 px-1 py-1">{renderCellNum(row.term1.continuous, row.term1.absent)}</td>
                <td className="border border-slate-800 px-1 py-1">{renderCellNum(row.term1.summative, row.term1.absent)}</td>
                <td className="border border-slate-800 px-1 py-1 font-bold">{renderCellNum(row.term1.total, row.term1.absent)}</td>
                <td className="border border-slate-800 px-1 py-1">{renderCellNum(row.term2.continuous, row.term2.absent)}</td>
                <td className="border border-slate-800 px-1 py-1">{renderCellNum(row.term2.summative, row.term2.absent)}</td>
                <td className="border border-slate-800 px-1 py-1 font-bold">{renderCellNum(row.term2.total, row.term2.absent)}</td>
                <td className="border border-slate-800 px-1 py-1">{renderCellNum(row.term3.continuous, row.term3.absent)}</td>
                <td className="border border-slate-800 px-1 py-1">{renderCellNum(row.term3.summative, row.term3.absent)}</td>
                <td className="border border-slate-800 px-1 py-1 font-bold">{renderCellNum(row.term3.total, row.term3.absent)}</td>
                {idx === 0 && (
                  <>
                    <td
                      rowSpan={subjects.length}
                      className="border border-slate-800 px-1.5 font-extrabold text-[12px]"
                      style={{ backgroundColor: '#fff9d6' }}
                    >
                      {totals ? toBnDigits(totals.grandTotal) : '০'}
                    </td>
                    <td rowSpan={subjects.length} className="border border-slate-800 px-1.5 font-semibold text-[11px]">
                      {totals ? toBnDigits(totals.average.toFixed(1)) : '০'}
                    </td>
                    <td rowSpan={subjects.length} className="border border-slate-800 px-1.5 font-extrabold text-[15px]">
                      {totals?.finalGrade || '—'}
                    </td>
                    <td rowSpan={subjects.length} className="border border-slate-800 px-1.5 font-bold text-[11px]">
                      {totals?.meritRankLabelBn || '—'}
                    </td>
                    <td rowSpan={subjects.length} className="border border-slate-800 px-1.5 font-medium text-[10px]">
                      {totals?.finalGradeRemarkBn || '—'}
                    </td>
                  </>
                )}
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={15} className="border border-slate-800 py-6 text-slate-500 text-[11px]">
                এই শিক্ষার্থীর কোনো পরীক্ষার নম্বর এখনো PSMS-এ যুক্ত করা হয়নি।
              </td>
            </tr>
          )}
          {/* Footer Total Row */}
          {subjects.length > 0 && totals && (
            <tr className="font-bold" style={{ backgroundColor: '#f3f6f3' }}>
              <td className="border border-slate-800 px-2 py-1 text-left">
                সর্বমোট-{toBnDigits(totals.grandMaxPossible)}
              </td>
              <td className="border border-slate-800 px-1 py-1">{toBnDigits(totals.term1Continuous)}</td>
              <td className="border border-slate-800 px-1 py-1">{toBnDigits(totals.term1Summative)}</td>
              <td className="border border-slate-800 px-1 py-1">{toBnDigits(totals.term1Total)}</td>
              <td className="border border-slate-800 px-1 py-1">{toBnDigits(totals.term2Continuous)}</td>
              <td className="border border-slate-800 px-1 py-1">{toBnDigits(totals.term2Summative)}</td>
              <td className="border border-slate-800 px-1 py-1">{toBnDigits(totals.term2Total)}</td>
              <td className="border border-slate-800 px-1 py-1">{toBnDigits(totals.term3Continuous)}</td>
              <td className="border border-slate-800 px-1 py-1">{toBnDigits(totals.term3Summative)}</td>
              <td className="border border-slate-800 px-1 py-1">{toBnDigits(totals.term3Total)}</td>
              <td colSpan={5} className="border border-slate-800 px-2 py-1 text-[10px]">
                শতকরা হার: {toBnDigits(totals.percentage.toFixed(1))}%
              </td>
            </tr>
          )}
        </tbody>
      </table>

      {/* Personal & Social Qualities Table (Sky-blue title bar) */}
      <table className="w-full border-collapse border-[1.5px] border-slate-800 text-[10px] mt-4">
        <thead>
          <tr style={{ backgroundColor: '#cfe6f5' }}>
            <th colSpan={5} className="border border-slate-800 py-1.5 font-extrabold text-[11px] text-center">
              ব্যক্তিগত ও সামাজিক গুণাবলি
            </th>
          </tr>
          <tr style={{ backgroundColor: '#e9f3fa' }}>
            <th className="border border-slate-800 px-2 py-1 font-bold w-[14%]">গুণাবলি</th>
            <th className="border border-slate-800 px-2 py-1 font-bold w-[56%] text-left">বর্ণনা</th>
            <th className="border border-slate-800 px-1 py-1 font-bold w-[10%]">১ম প্রান্তিক</th>
            <th className="border border-slate-800 px-1 py-1 font-bold w-[10%]">২য় প্রান্তিক</th>
            <th className="border border-slate-800 px-1 py-1 font-bold w-[10%]">৩য় প্রান্তিক</th>
          </tr>
        </thead>
        <tbody>
          {qualities.map((q) => (
            <tr key={q.key}>
              <td className="border border-slate-800 px-2 py-2 font-bold text-center">{q.labelBn}</td>
              <td className="border border-slate-800 px-2 py-2 text-[9.5px] leading-snug">{q.descriptionBn}</td>
              <td className="border border-slate-800 px-1 py-2 text-center font-medium">{q.term1 || '—'}</td>
              <td className="border border-slate-800 px-1 py-2 text-center font-medium">{q.term2 || '—'}</td>
              <td className="border border-slate-800 px-1 py-2 text-center font-medium">{q.term3 || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {/* Class Teacher Overall Remarks */}
      <table className="w-full border-collapse border-[1.5px] border-slate-800 text-[10px] mt-4">
        <thead>
          <tr style={{ backgroundColor: '#cfe6f5' }}>
            <th colSpan={3} className="border border-slate-800 py-1.5 font-extrabold text-[11px] text-center">
              শ্রেণি শিক্ষকের সার্বিক মতামত
            </th>
          </tr>
          <tr style={{ backgroundColor: '#edf4ed' }}>
            <th className="border border-slate-800 py-1 w-1/3 font-bold">১ম প্রান্তিক</th>
            <th className="border border-slate-800 py-1 w-1/3 font-bold">২য় প্রান্তিক</th>
            <th className="border border-slate-800 py-1 w-1/3 font-bold">৩য় প্রান্তিক</th>
          </tr>
        </thead>
        <tbody>
          <tr className="align-top">
            <td className="border border-slate-800 p-2 h-[66px] text-[10px]">{comments.term1}</td>
            <td className="border border-slate-800 p-2 h-[66px] text-[10px]">{comments.term2}</td>
            <td className="border border-slate-800 p-2 h-[66px] text-[10px]">{comments.term3}</td>
          </tr>
        </tbody>
      </table>

      {/* Bottom 3 Signature Lines */}
      <div className="mt-14 pt-2 flex items-end justify-between text-[11px] px-2">
        <div className="text-center w-44">
          {snapshot.school.classTeacherSignatureUrl && (
            <img
              src={snapshot.school.classTeacherSignatureUrl}
              alt=""
              className="h-9 mx-auto object-contain mb-0.5"
            />
          )}
          <div className="border-t border-dotted border-slate-800 pt-1 font-bold">
            {snapshot.school.classTeacherLabelBn || 'শ্রেণি শিক্ষকের স্বাক্ষর'}
          </div>
          {snapshot.school.classTeacherName && (
            <div className="text-[9.5px] text-slate-600">{snapshot.school.classTeacherName}</div>
          )}
        </div>

        <div className="text-center w-44">
          <div className="border-t border-dotted border-slate-800 pt-1 font-bold">
            {snapshot.school.guardianLabelBn || 'অভিভাবকের স্বাক্ষর'}
          </div>
        </div>

        <div className="text-center w-44 relative">
          {snapshot.showOfficialSealSlot && snapshot.school.officialSealUrl && (
            <img
              src={snapshot.school.officialSealUrl}
              alt=""
              className="w-14 h-14 object-contain opacity-80 absolute -top-12 left-1/2 -translate-x-1/2 pointer-events-none"
            />
          )}
          {snapshot.school.headTeacherSignatureUrl && (
            <img
              src={snapshot.school.headTeacherSignatureUrl}
              alt=""
              className="h-9 mx-auto object-contain mb-0.5 relative z-10"
            />
          )}
          <div className="border-t border-dotted border-slate-800 pt-1 font-bold relative z-10">
            {(() => {
              const title = (snapshot.school.headTeacherTitleBn || 'প্রধান শিক্ষক').trim();
              if (title.endsWith('শিক্ষক')) return `${title.slice(0, -'শিক্ষক'.length)}শিক্ষকের স্বাক্ষর`;
              return `${title}-এর স্বাক্ষর`;
            })()}
          </div>
          {snapshot.school.headTeacherName && (
            <div className="text-[9.5px] text-slate-600">{snapshot.school.headTeacherName}</div>
          )}
        </div>
      </div>

      {/* Footer note */}
      <div className="mt-4 flex items-center justify-between text-[8.5px] text-slate-500 border-t border-slate-200 pt-1">
        <span>ক্রমিক নং: {snapshot.serialNumber}</span>
        <span>প্রকাশের তারিখ: {snapshot.issueDateBn}</span>
      </div>

      <DocumentStatusStamp status={snapshot.status} />
    </div>
  );
};

/* =====================================================================
 * TEMPLATE 2 & 8: GOLD/OLIVE DOUBLE FRAME (Promotion / Testimonial / TC)
 * ===================================================================== */
const GoldDoubleFrameDocumentView: React.FC<{
  snapshot: ImmutableDocumentSnapshot;
  qrDataUrl: string;
}> = ({ snapshot, qrDataUrl }) => {
  const isTransfer = snapshot.category === 'transfer';
  const tc = snapshot.tcOptional;

  return (
    <div
      className="official-ref-doc-sheet official-ref-doc-font bg-white text-slate-900 relative box-border p-[10mm]"
      style={{ width: '297mm', minHeight: '210mm' }}
    >
      {/* Thick Outer Gold/Olive Frame + Thin Inner Frame */}
      <div
        className="w-full h-full relative box-border flex flex-col justify-between"
        style={{
          minHeight: '190mm',
          border: '6px solid #a69244',
          padding: '4px',
        }}
      >
        <div
          className="w-full flex-1 relative box-border px-10 py-6 flex flex-col justify-between"
          style={{
            border: '1.5px solid #6b6852',
            minHeight: '182mm',
          }}
        >
          {/* Faint school logo watermark */}
          {snapshot.showWatermark && snapshot.school.logoUrl && (
            <img
              src={snapshot.school.logoUrl}
              alt=""
              aria-hidden="true"
              className="pointer-events-none select-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-72 h-72 object-contain opacity-[0.05] z-0"
            />
          )}

          {/* Top Bar: Serial + Center Header + Date & Mini Grade Table */}
          <div className="relative z-10 flex items-start justify-between gap-4">
            <div className="w-[180px] text-[12px] font-bold text-slate-900 pt-1">
              সিরিয়াল নং: <span className="font-mono text-[11px]">{snapshot.serialNumber}</span>
              {snapshot.showQrCode && qrDataUrl && (
                <div className="mt-2">
                  <img src={qrDataUrl} alt="QR" className="w-12 h-12 border border-slate-300" />
                </div>
              )}
            </div>

            <div className="flex-1 text-center">
              <div className="flex items-center justify-center gap-3 mb-1.5">
                {snapshot.showAuthorizedEmblemSlot && (
                  <EmblemSlot
                    url={snapshot.school.authorizedEmblemUrl}
                    size={54}
                    label="প্রতীক"
                    borderColor="#a69244"
                  />
                )}
                <EmblemSlot
                  url={snapshot.school.logoUrl}
                  size={54}
                  label="লোগো"
                  borderColor="#a69244"
                />
              </div>
              {snapshot.school.headerLine1Bn && (
                <div className="text-[11px] font-bold leading-tight">{snapshot.school.headerLine1Bn}</div>
              )}
              {snapshot.school.headerLine2Bn && (
                <div className="text-[11px] font-bold leading-tight">{snapshot.school.headerLine2Bn}</div>
              )}
              {snapshot.school.headerLine3Bn && (
                <div className="text-[11px] font-bold leading-tight">{snapshot.school.headerLine3Bn}</div>
              )}
              <h1 className="text-[24px] font-extrabold text-slate-900 mt-1.5 leading-snug">
                {snapshot.school.schoolNameBn}
              </h1>
              <div className="text-[11.5px] font-semibold text-slate-800">
                {[
                  snapshot.school.villageBn && `গ্রাম: ${snapshot.school.villageBn}`,
                  snapshot.school.postOfficeBn && `ডাকঘর: ${snapshot.school.postOfficeBn}`,
                  snapshot.school.upazilaBn && `উপজেলা: ${snapshot.school.upazilaBn}`,
                  snapshot.school.districtBn && `জেলা: ${snapshot.school.districtBn}`,
                ]
                  .filter(Boolean)
                  .join(', ') || snapshot.school.fullAddressBn}
              </div>
              <div className="text-[11px] font-bold text-slate-800 mt-0.5">
                {snapshot.school.establishedYear && `স্থাপিত: ${toBnDigits(snapshot.school.establishedYear)} খ্রি: `}
                {snapshot.school.emisCode && `ইএমআইএস কোড নং ${toBnDigits(snapshot.school.emisCode)}`}
              </div>

              {/* Centered Royal-Blue Solid Rectangle Title Badge */}
              <div className="mt-3 flex justify-center">
                <div
                  className="px-7 py-1.5 text-white font-extrabold text-[17px] tracking-wide"
                  style={{ backgroundColor: '#1e40af' }}
                >
                  {snapshot.docTitleBn}
                </div>
              </div>
            </div>

            <div className="w-[180px] flex flex-col items-end gap-2">
              <div className="text-[12px] font-bold text-slate-900 pt-1">
                তারিখ: {snapshot.issueDateBn} খ্রি:
              </div>
              {!isTransfer && snapshot.showGradeTable && snapshot.gradeLegend.length > 0 && (
                <table className="w-[155px] border-collapse border border-slate-800 text-[9.5px] text-center bg-white">
                  <thead>
                    <tr className="bg-slate-100">
                      <th className="border border-slate-800 px-1 py-0.5 font-bold">নম্বর</th>
                      <th className="border border-slate-800 px-1 py-0.5 font-bold">গ্রেড ও অবস্থান</th>
                    </tr>
                  </thead>
                  <tbody>
                    {snapshot.gradeLegend.slice(0, 6).map((g, i) => (
                      <tr key={i}>
                        <td className="border border-slate-800 px-1 py-0.5">{g.rangeLabelBn}</td>
                        <td className="border border-slate-800 px-1 py-0.5 font-medium">
                          {g.gradeLabel} - {g.remarkBn || g.remarkEn}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* Formal Bengali Paragraph Body */}
          <div className="relative z-10 px-4 my-auto py-8 text-[16px] leading-[2.2] text-slate-900 text-justify">
            {isTransfer ? (
              <>
                <p>
                  এই মর্মে প্রত্যয়ন করা যাচ্ছে যে, <strong>{snapshot.student.nameBn}</strong> পিতা:{' '}
                  <strong>{snapshot.student.fatherName || '—'}</strong> মাতা:{' '}
                  <strong>{snapshot.student.motherName || '—'}</strong>
                  {snapshot.student.villageBn ? <> গ্রাম: <strong>{snapshot.student.villageBn}</strong></> : null}
                  {snapshot.student.postOfficeBn ? <> পোস্ট: <strong>{snapshot.student.postOfficeBn}</strong></> : null}
                  {snapshot.student.upazilaBn ? <> থানা: <strong>{snapshot.student.upazilaBn}</strong></> : null}
                  {snapshot.student.districtBn ? <> জেলা: <strong>{snapshot.student.districtBn}</strong></> : null}{' '}
                  শ্রেণি: <strong>{snapshot.student.className}</strong> রোল নং{' '}
                  <strong>{snapshot.student.roll}</strong> এই বিদ্যালয়ে{' '}
                  <strong>{snapshot.academicYear}</strong> শিক্ষাবর্ষে অধ্যয়নরত ছিল।
                  {snapshot.student.dobBnDigits && (
                    <>
                      {' '}তার জন্ম তারিখ: <strong>{snapshot.student.dobBnDigits}</strong>
                      {snapshot.showBirthDateInWords && snapshot.student.dobBnWords && (
                        <> (কথায়) <strong>{snapshot.student.dobBnWords}</strong></>
                      )}।
                    </>
                  )}
                </p>
                <p className="mt-2">
                  <strong>{tc?.leavingReason || 'অভিভাবকের আবেদন অনুযায়ী'}</strong> এর কারণে তাকে অত্র বিদ্যালয় থেকে ছাড়পত্র প্রদান করা হলো।
                </p>
                {snapshot.showOptionalTcFields && tc && (
                  <div className="mt-4 grid grid-cols-2 gap-x-8 gap-y-1 text-[12.5px] leading-relaxed border-t border-dashed border-slate-300 pt-3">
                    {tc.admissionNo && <div>ভর্তি নম্বর: <strong>{tc.admissionNo}</strong></div>}
                    {tc.studentId && <div>শিক্ষার্থী আইডি: <strong>{tc.studentId}</strong></div>}
                    {tc.admissionDate && <div>ভর্তির তারিখ: <strong>{tc.admissionDate}</strong></div>}
                    {tc.leavingDate && <div>ছাড়পত্র প্রদানের তারিখ: <strong>{tc.leavingDate}</strong></div>}
                    {tc.duesCleared && <div>বকেয়া নিষ্পত্তি: <strong>{tc.duesCleared}</strong></div>}
                    {tc.conductRemark && <div>আচরণ ও অগ্রগতি: <strong>{tc.conductRemark}</strong></div>}
                    {tc.nextSchoolName && <div className="col-span-2">পরবর্তী বিদ্যালয়: <strong>{tc.nextSchoolName}</strong></div>}
                  </div>
                )}
              </>
            ) : (
              <p>
                এই মর্মে প্রত্যয়ন করা যাচ্ছে যে, <strong>{snapshot.student.nameBn}</strong> পিতা:{' '}
                <strong>{snapshot.student.fatherName || '—'}</strong> মাতা:{' '}
                <strong>{snapshot.student.motherName || '—'}</strong>
                {snapshot.student.villageBn ? <> গ্রাম: <strong>{snapshot.student.villageBn}</strong></> : null}
                {snapshot.student.postOfficeBn ? <> পোস্ট: <strong>{snapshot.student.postOfficeBn}</strong></> : null}
                {snapshot.student.upazilaBn ? <> থানা: <strong>{snapshot.student.upazilaBn}</strong></> : null}
                {snapshot.student.districtBn ? <> জেলা: <strong>{snapshot.student.districtBn}</strong></> : null}{' '}
                শ্রেণি: <strong>{snapshot.student.className}</strong> রোল নং{' '}
                <strong>{snapshot.student.roll}</strong> এই বিদ্যালয়ে{' '}
                <strong>{snapshot.academicYear}</strong> শিক্ষাবর্ষে{' '}
                <strong>{snapshot.student.className}</strong> শ্রেণিতে অধ্যয়ন শেষে{' '}
                <strong>{snapshot.examNameBn}</strong> পরীক্ষায় অংশগ্রহণ করে সাফল্যের সাথে উত্তীর্ণ হয়েছে।
                {(snapshot.gradeLabel || snapshot.gradeRemarkBn) && (
                  <>
                    {' '}তার অর্জিত গ্রেড ও অবস্থান:{' '}
                    <strong>
                      {[snapshot.gradeLabel, snapshot.gradeRemarkBn].filter(Boolean).join(' - ')}
                    </strong>।
                  </>
                )}
                {snapshot.student.dobBnDigits && (
                  <>
                    {' '}জন্ম তারিখ: <strong>{snapshot.student.dobBnDigits}</strong>
                    {snapshot.showBirthDateInWords && snapshot.student.dobBnWords && (
                      <> (কথায়) <strong>{snapshot.student.dobBnWords}</strong></>
                    )}।
                  </>
                )}
                {' '}সে{' '}
                {snapshot.promotedToClass ? <strong>{snapshot.promotedToClass}</strong> : 'পরবর্তী'}{' '}
                শ্রেণিতে উত্তীর্ণ হওয়ার যোগ্য।
              </p>
            )}

            <p className="mt-6 font-bold text-[15px]">
              {snapshot.closingWishBn}
            </p>
          </div>

          {/* Bottom Signature Row (Clean — fixes reference sample duplicate line) */}
          <div className="relative z-10 flex items-end justify-between px-4 pt-6 text-[12.5px]">
            <div className="text-center min-w-[160px]">
              {snapshot.school.classTeacherSignatureUrl && (
                <img src={snapshot.school.classTeacherSignatureUrl} alt="" className="h-9 mx-auto object-contain mb-0.5" />
              )}
              <div className="font-bold">{snapshot.school.classTeacherLabelBn || 'শ্রেণি শিক্ষক'}</div>
              {snapshot.school.classTeacherName && (
                <div className="text-[11px] text-slate-600">{snapshot.school.classTeacherName}</div>
              )}
            </div>

            {snapshot.showOfficialSealSlot && (
              <div className="text-center">
                {snapshot.school.officialSealUrl ? (
                  <img src={snapshot.school.officialSealUrl} alt="সীল" className="w-16 h-16 object-contain mx-auto opacity-85" />
                ) : (
                  <div className="w-14 h-14 rounded-full border border-dashed border-slate-400 flex items-center justify-center text-[10px] text-slate-400 mx-auto">
                    সীল
                  </div>
                )}
              </div>
            )}

            <div className="text-center min-w-[180px]">
              {snapshot.school.headTeacherSignatureUrl && (
                <img src={snapshot.school.headTeacherSignatureUrl} alt="" className="h-9 mx-auto object-contain mb-0.5" />
              )}
              <div className="font-bold">{snapshot.school.headTeacherTitleBn || 'প্রধান শিক্ষক'}</div>
              {snapshot.school.headTeacherName && (
                <div className="text-[11px] text-slate-700 font-semibold">{snapshot.school.headTeacherName}</div>
              )}
              <div className="text-[10px] text-slate-600">{snapshot.school.schoolNameBn}</div>
            </div>
          </div>

          <DocumentStatusStamp status={snapshot.status} />
        </div>
      </div>
    </div>
  );
};

/* =====================================================================
 * TEMPLATES 3–7: 5 DISTINCT প্রত্যয়নপত্র VARIATIONS (Landscape A4)
 * ===================================================================== */
const CertificateVariationView: React.FC<{
  snapshot: ImmutableDocumentSnapshot;
  qrDataUrl: string;
}> = ({ snapshot, qrDataUrl }) => {
  const { dd, mm, yyyy } = getDatePartsBn(snapshot.issueDateIso);

  const variantConfig = (() => {
    switch (snapshot.templateId) {
      case 'cert_v2_green_ribbon':
        return {
          borderStyle: 'green_scallop' as const,
          accent: '#14532d',
          secondary: '#b8860b',
          tiledWatermark: false,
        };
      case 'cert_v3_navy_chevron':
        return {
          borderStyle: 'green_chevron' as const,
          accent: '#1e3a5f',
          secondary: '#b8860b',
          tiledWatermark: false,
        };
      case 'cert_v4_gray_diamond':
        return {
          borderStyle: 'gray_diamond' as const,
          accent: '#064e3b',
          secondary: '#374151',
          tiledWatermark: true,
        };
      case 'cert_v5_gold_diamond':
        return {
          borderStyle: 'gold_diamond' as const,
          accent: '#8b6914',
          secondary: '#b8860b',
          tiledWatermark: true,
        };
      case 'cert_v1_green_pill':
      default:
        return {
          borderStyle: 'green_scallop' as const,
          accent: '#1e5631',
          secondary: '#2f7a47',
          tiledWatermark: false,
        };
    }
  })();

  const renderTitleBadge = () => {
    const title = snapshot.docTitleBn || 'প্রত্যয়নপত্র';
    if (snapshot.templateId === 'cert_v2_green_ribbon') {
      return (
        <div
          className="inline-flex items-center gap-3 px-10 py-1.5 text-white font-extrabold text-[22px] tracking-wider shadow-xs"
          style={{
            backgroundColor: '#14532d',
            border: '2px solid #c9a227',
            outline: '2px solid #14532d',
          }}
        >
          <span className="text-[14px] text-[#f5d76e]">✦</span>
          <span>{title}</span>
          <span className="text-[14px] text-[#f5d76e]">✦</span>
        </div>
      );
    }
    if (snapshot.templateId === 'cert_v3_navy_chevron') {
      return (
        <div
          className="inline-flex items-center gap-3 px-10 py-1.5 text-white font-extrabold text-[22px] tracking-wider"
          style={{
            backgroundColor: '#1e3a5f',
            borderTop: '2px solid #c9a227',
            borderBottom: '3px solid #c9a227',
            borderLeft: '2px solid #c9a227',
            borderRight: '2px solid #c9a227',
          }}
        >
          <span className="text-[14px] text-[#f5d76e]">✦</span>
          <span>{title}</span>
          <span className="text-[14px] text-[#f5d76e]">✦</span>
        </div>
      );
    }
    if (snapshot.templateId === 'cert_v4_gray_diamond') {
      return (
        <div
          className="inline-flex items-center justify-center px-12 py-1.5 rounded-full text-white font-extrabold text-[22px] tracking-wider"
          style={{
            backgroundColor: '#064e3b',
            border: '2px solid #ffffff',
            boxShadow: '0 0 0 2px #064e3b',
          }}
        >
          {title}
        </div>
      );
    }
    if (snapshot.templateId === 'cert_v5_gold_diamond') {
      return (
        <div
          className="inline-flex items-center gap-3 px-10 py-1.5 rounded-full font-extrabold text-[22px] tracking-wider"
          style={{
            backgroundColor: '#fef9e7',
            color: '#6e4e0a',
            border: '2.5px solid #b8860b',
            boxShadow: '0 0 0 2px #fef9e7, 0 0 0 3.5px #8b6914',
          }}
        >
          <span className="text-[13px] text-[#b8860b]">◆</span>
          <span>{title}</span>
          <span className="text-[13px] text-[#b8860b]">◆</span>
        </div>
      );
    }
    // cert_v1_green_pill
    return (
      <div
        className="inline-flex items-center gap-3 px-10 py-1.5 rounded-full font-extrabold text-[22px] tracking-wider"
        style={{
          backgroundColor: '#e8f5ec',
          color: '#1e5631',
          border: '2.5px solid #1e5631',
          boxShadow: '0 0 0 2px #f4faf5, 0 0 0 3.5px #2f7a47',
        }}
      >
        <span className="text-[13px] text-[#1e5631]">◆</span>
        <span>{title}</span>
        <span className="text-[13px] text-[#1e5631]">◆</span>
      </div>
    );
  };

  const DottedField: React.FC<{ value?: string; minWidth?: string; bold?: boolean }> = ({
    value,
    minWidth = '110px',
    bold = true,
  }) => (
    <span
      className={`inline-block text-center px-2 border-b-[1.5px] border-dotted leading-tight ${bold ? 'font-bold' : 'font-medium'}`}
      style={{
        minWidth,
        borderColor: variantConfig.accent,
        color: '#0f172a',
      }}
    >
      {value || '\u00A0'}
    </span>
  );

  return (
    <div
      className="official-ref-doc-sheet official-ref-doc-font relative box-border overflow-hidden"
      style={{ width: '297mm', minHeight: '210mm', padding: '14mm 18mm' }}
    >
      <OrnamentalCertificateBorder borderStyle={variantConfig.borderStyle} />

      {/* Repeating School-Name Watermark for V4 & V5 */}
      {snapshot.showWatermark && variantConfig.tiledWatermark && (
        <TiledSchoolWatermark
          text={snapshot.school.schoolNameBn}
          color={variantConfig.accent}
          opacity={snapshot.templateId === 'cert_v5_gold_diamond' ? 0.08 : 0.06}
        />
      )}

      {/* Faint Center Logo Watermark for V1–V3 */}
      {snapshot.showWatermark && !variantConfig.tiledWatermark && snapshot.school.logoUrl && (
        <img
          src={snapshot.school.logoUrl}
          alt=""
          aria-hidden="true"
          className="pointer-events-none select-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 object-contain opacity-[0.06] z-0"
        />
      )}

      {/* Main Content */}
      <div className="relative z-10 flex flex-col justify-between" style={{ minHeight: '182mm' }}>
        {/* Header Row */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2 w-[155px] shrink-0 pt-1">
            {snapshot.showAuthorizedEmblemSlot && (
              <EmblemSlot
                url={snapshot.school.authorizedEmblemUrl}
                size={52}
                label="প্রতীক"
                borderColor={variantConfig.accent}
              />
            )}
            <EmblemSlot
              url={snapshot.school.logoUrl}
              size={52}
              label="লোগো"
              borderColor={variantConfig.accent}
            />
          </div>

          <div className="flex-1 text-center">
            {snapshot.school.headerLine1Bn && (
              <div className="text-[11px] font-bold" style={{ color: variantConfig.accent }}>
                {snapshot.school.headerLine1Bn}
              </div>
            )}
            {snapshot.school.headerLine2Bn && (
              <div className="text-[11px] font-bold" style={{ color: variantConfig.accent }}>
                {snapshot.school.headerLine2Bn}
              </div>
            )}
            {snapshot.school.headerLine3Bn && (
              <div className="text-[11px] font-bold" style={{ color: variantConfig.accent }}>
                {snapshot.school.headerLine3Bn}
              </div>
            )}
            <h1
              className="text-[26px] font-extrabold leading-snug mt-1"
              style={{ color: variantConfig.accent }}
            >
              {snapshot.school.schoolNameBn}
            </h1>
            <div className="text-[12px] font-semibold text-slate-800">
              {[
                snapshot.school.villageBn && `গ্রাম: ${snapshot.school.villageBn}`,
                snapshot.school.postOfficeBn && `ডাকঘর: ${snapshot.school.postOfficeBn}`,
                snapshot.school.upazilaBn && `উপজেলা: ${snapshot.school.upazilaBn}`,
                snapshot.school.districtBn && `জেলা: ${snapshot.school.districtBn}`,
              ]
                .filter(Boolean)
                .join(', ') || snapshot.school.fullAddressBn}
            </div>
            {snapshot.school.establishedYear && (
              <div className="text-[11px] font-bold text-slate-700 mt-0.5">
                বিদ্যালয় প্রতিষ্ঠার সন : {toBnDigits(snapshot.school.establishedYear)} খ্রি.
                {snapshot.school.emisCode ? ` | EMIS: ${toBnDigits(snapshot.school.emisCode)}` : ''}
              </div>
            )}
          </div>

          {/* Mini 3-column Grade Table (top right) */}
          <div className="w-[180px] shrink-0">
            {snapshot.showGradeTable && snapshot.gradeLegend.length > 0 && (
              <table
                className="w-full border-collapse text-[8.5px] text-center bg-white/95"
                style={{ border: `1px solid ${variantConfig.accent}` }}
              >
                <thead>
                  <tr style={{ backgroundColor: `${variantConfig.accent}18` }}>
                    <th className="px-1 py-0.5 font-bold" style={{ border: `1px solid ${variantConfig.accent}` }}>নম্বর</th>
                    <th className="px-1 py-0.5 font-bold" style={{ border: `1px solid ${variantConfig.accent}` }}>গ্রেড</th>
                    <th className="px-1 py-0.5 font-bold" style={{ border: `1px solid ${variantConfig.accent}` }}>অর্জিত মাত্রা</th>
                  </tr>
                </thead>
                <tbody>
                  {snapshot.gradeLegend.slice(0, 5).map((g, idx) => (
                    <tr key={idx}>
                      <td className="px-1 py-0.5" style={{ border: `1px solid ${variantConfig.accent}` }}>{g.rangeLabelBn}</td>
                      <td className="px-1 py-0.5 font-bold" style={{ border: `1px solid ${variantConfig.accent}` }}>{g.gradeLabel}</td>
                      <td className="px-1 py-0.5" style={{ border: `1px solid ${variantConfig.accent}` }}>{g.remarkBn || g.remarkEn}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Serial Box (Left) + Date Split Boxes (Right) */}
        <div className="flex items-center justify-between mt-3 px-1">
          <div className="flex items-center gap-2 text-[12px] font-bold" style={{ color: variantConfig.accent }}>
            <span>সিরিয়াল নং-</span>
            <span
              className="px-3 py-0.5 rounded-md bg-white font-mono text-[11px] text-slate-900"
              style={{ border: `1.5px solid ${variantConfig.accent}` }}
            >
              {snapshot.serialNumber}
            </span>
          </div>

          <div className="flex items-center gap-1.5 text-[12px] font-bold" style={{ color: variantConfig.accent }}>
            <span>তারিখ:</span>
            <span className="px-2 py-0.5 rounded bg-white text-slate-900" style={{ border: `1.5px solid ${variantConfig.accent}` }}>
              {dd}
            </span>
            <span className="px-2 py-0.5 rounded bg-white text-slate-900" style={{ border: `1.5px solid ${variantConfig.accent}` }}>
              {mm}
            </span>
            <span className="px-2.5 py-0.5 rounded bg-white text-slate-900" style={{ border: `1.5px solid ${variantConfig.accent}` }}>
              {yyyy}
            </span>
          </div>
        </div>

        {/* Ornamental Title Badge */}
        <div className="flex justify-center my-4">{renderTitleBadge()}</div>

        {/* Dotted Fill-in Lines Body */}
        <div className="px-3 text-[15.5px] leading-[2.45] text-slate-900 space-y-1">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span>এই মর্মে প্রত্যয়ন করা যাচ্ছে যে,</span>
            <DottedField value={snapshot.student.nameBn} minWidth="200px" />
            <span>পিতা:</span>
            <DottedField value={snapshot.student.fatherName} minWidth="180px" />
          </div>
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span>মাতা:</span>
            <DottedField value={snapshot.student.motherName} minWidth="180px" />
            <span>গ্রাম:</span>
            <DottedField value={snapshot.student.villageBn} minWidth="140px" />
            <span>ডাকঘর:</span>
            <DottedField value={snapshot.student.postOfficeBn} minWidth="140px" />
          </div>
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span>উপজেলা:</span>
            <DottedField value={snapshot.student.upazilaBn} minWidth="145px" />
            <span>জেলা:</span>
            <DottedField value={snapshot.student.districtBn} minWidth="145px" />
            <span>, বাংলাদেশ।</span>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span>তার জন্ম তারিখ:</span>
            <DottedField
              value={
                snapshot.student.dobBnDigits
                  ? snapshot.showBirthDateInWords && snapshot.student.dobBnWords
                    ? `${snapshot.student.dobBnDigits} (${snapshot.student.dobBnWords})`
                    : snapshot.student.dobBnDigits
                  : ''
              }
              minWidth="280px"
            />
            <span>রোল নম্বর:</span>
            <DottedField value={snapshot.student.roll} minWidth="75px" />
          </div>
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span>সে</span>
            <DottedField value={snapshot.academicYear} minWidth="75px" />
            <span>শিক্ষাবর্ষে অত্র বিদ্যালয়ের</span>
            <DottedField value={snapshot.student.className} minWidth="95px" />
            <span>শ্রেণিতে অধ্যয়ন করে</span>
            <DottedField value={snapshot.examNameBn} minWidth="160px" />
            <span>পরীক্ষায় অংশগ্রহণ করে</span>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span>কৃতিত্বের সাথে উত্তীর্ণ হয়েছে। তার অর্জিত গ্রেড:</span>
            <DottedField value={snapshot.gradeLabel} minWidth="75px" />
            <span>শিক্ষনের অর্জিত মাত্রা:</span>
            <DottedField value={snapshot.gradeRemarkBn} minWidth="120px" />
            <span>এবং</span>
            <DottedField value={snapshot.promotedToClass || 'পরবর্তী'} minWidth="90px" />
            <span>শ্রেণিতে উন্নীত।</span>
          </div>

          <div className="text-center font-bold text-[15px] pt-3" style={{ color: variantConfig.accent }}>
            {snapshot.closingWishBn}
          </div>
        </div>

        {/* Footer Signature & Seal Row — NO third-party credit text */}
        <div className="flex items-end justify-between px-4 pt-6">
          <div className="text-center w-52">
            {snapshot.school.classTeacherSignatureUrl && (
              <img src={snapshot.school.classTeacherSignatureUrl} alt="" className="h-9 mx-auto object-contain mb-0.5" />
            )}
            <div className="border-t border-dotted pt-1 text-[12px] font-bold" style={{ borderColor: variantConfig.accent }}>
              {snapshot.school.classTeacherLabelBn || 'শ্রেণি শিক্ষক'}
            </div>
            {snapshot.school.classTeacherName && (
              <div className="text-[10.5px] text-slate-700">{snapshot.school.classTeacherName}</div>
            )}
          </div>

          <div className="flex items-center gap-4">
            {snapshot.showQrCode && qrDataUrl && (
              <div className="text-center">
                <img src={qrDataUrl} alt="QR" className="w-12 h-12 border border-slate-300 bg-white mx-auto" />
                <div className="text-[7.5px] font-mono text-slate-600 mt-0.5">যাচাই QR</div>
              </div>
            )}
            {snapshot.showOfficialSealSlot && (
              <div className="text-center">
                {snapshot.school.officialSealUrl ? (
                  <img src={snapshot.school.officialSealUrl} alt="সীল" className="w-16 h-16 object-contain opacity-85" />
                ) : (
                  <div
                    className="w-16 h-16 rounded-full border border-dashed flex items-center justify-center text-[10px] font-semibold bg-white/60"
                    style={{ borderColor: variantConfig.accent, color: variantConfig.accent }}
                  >
                    সীল
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="text-center w-56">
            {snapshot.school.headTeacherSignatureUrl && (
              <img src={snapshot.school.headTeacherSignatureUrl} alt="" className="h-9 mx-auto object-contain mb-0.5" />
            )}
            <div className="border-t border-dotted pt-1 text-[12px] font-bold" style={{ borderColor: variantConfig.accent }}>
              {snapshot.school.headTeacherTitleBn || 'প্রধান শিক্ষক'}
            </div>
            {snapshot.school.headTeacherName && (
              <div className="text-[10.5px] font-semibold text-slate-800">{snapshot.school.headTeacherName}</div>
            )}
            <div className="text-[9.5px] text-slate-600">{snapshot.school.schoolNameBn}</div>
            {snapshot.showContactInFooter && snapshot.school.contactMobile && (
              <div className="text-[9px] text-slate-600">মোবাইল: {toBnDigits(snapshot.school.contactMobile)}</div>
            )}
          </div>
        </div>
      </div>

      <DocumentStatusStamp status={snapshot.status} />
    </div>
  );
};

/* =====================================================================
 * TEMPLATE 9: PRE-PRIMARY (5+) COMPLETION CERTIFICATE (Forest Green Frame)
 * ===================================================================== */
const PrePrimaryGreenCertificateView: React.FC<{
  snapshot: ImmutableDocumentSnapshot;
  qrDataUrl: string;
}> = ({ snapshot, qrDataUrl }) => {
  return (
    <div
      className="official-ref-doc-sheet official-ref-doc-font relative box-border overflow-hidden"
      style={{
        width: '297mm',
        minHeight: '210mm',
        border: '12px solid #0d6e1e',
        background:
          'repeating-conic-gradient(from 0deg at 50% 45%, #f9fae6 0deg 10deg, #f1f6d7 10deg 20deg)',
        padding: '10mm 16mm',
      }}
    >
      {/* Faint central watermark slot */}
      {snapshot.showWatermark && snapshot.school.logoUrl && (
        <img
          src={snapshot.school.logoUrl}
          alt=""
          aria-hidden="true"
          className="pointer-events-none select-none absolute left-1/2 top-[56%] -translate-x-1/2 -translate-y-1/2 w-80 h-80 object-contain opacity-[0.08] z-0"
        />
      )}

      <div className="relative z-10 flex flex-col justify-between" style={{ minHeight: '182mm' }}>
        {/* Top Row: Serial Box | Center Emblem | EMIS Code */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-2 text-[14px] font-bold text-slate-900 pt-2">
            <span>সিরিয়াল নং-</span>
            <span className="inline-block bg-white border border-slate-700 px-4 py-1 min-w-[110px] text-center font-mono text-[12px]">
              {snapshot.serialNumber}
            </span>
          </div>

          <div className="flex flex-col items-center">
            <EmblemSlot
              url={snapshot.school.logoUrl || snapshot.school.authorizedEmblemUrl}
              size={72}
              label="লোগো"
              borderColor="#0d6e1e"
            />
          </div>

          <div className="text-[14px] font-bold text-slate-900 pt-2 text-right">
            EMIS Code :{' '}
            <span className="inline-block border-b border-dotted border-slate-800 min-w-[110px] text-center px-1">
              {snapshot.school.emisCode ? toBnDigits(snapshot.school.emisCode) : ''}
            </span>
          </div>
        </div>

        {/* School Name & Location */}
        <div className="text-center mt-2">
          <h1
            className="text-[36px] font-extrabold leading-tight"
            style={{ color: '#0b2e8a' }}
          >
            {snapshot.school.schoolNameBn}
          </h1>
          <div className="text-[20px] font-extrabold text-slate-900 mt-0.5">
            {[snapshot.school.upazilaBn, snapshot.school.districtBn].filter(Boolean).join(' ') ||
              snapshot.school.fullAddressBn}
          </div>

          {/* Bright Green Rounded Pill Badge */}
          <div className="mt-3 flex justify-center">
            <div
              className="px-10 py-1.5 rounded-full text-white font-extrabold text-[19px]"
              style={{
                background: 'linear-gradient(90deg, #1b8c25 0%, #31aa35 50%, #1b8c25 100%)',
                boxShadow: '0 2px 4px rgba(0,0,0,0.12)',
              }}
            >
              প্রাক-প্রাথমিক (৫+ বয়সি) সমাপ্তি
            </div>
          </div>

          {/* Stylized Dark-Blue Title with Decorative Filigree Line */}
          <div className="mt-3 flex flex-col items-center">
            <div
              className="text-[44px] font-black leading-none tracking-wide"
              style={{ color: '#0b2e8a' }}
            >
              প্রত্যয়নপত্র
            </div>
            <svg width="260" height="18" viewBox="0 0 260 18" className="mt-1" aria-hidden="true">
              <path d="M5 9 Q65 2 130 9 T255 9" fill="none" stroke="#c9a227" strokeWidth="2" />
              <path d="M40 13 Q130 4 220 13" fill="none" stroke="#0b2e8a" strokeWidth="1.4" />
              <circle cx="130" cy="9" r="3.5" fill="#0b2e8a" />
            </svg>
          </div>
        </div>

        {/* Dotted Fill-in Lines */}
        <div className="mt-6 px-4 text-[18px] leading-[2.35] text-slate-900 space-y-1.5">
          <div className="flex items-baseline gap-2">
            <span className="shrink-0 font-medium">শিশুর নাম :</span>
            <span className="flex-1 border-b-2 border-dotted border-slate-800 px-3 font-bold">
              {snapshot.student.nameBn}
            </span>
          </div>

          <div className="flex items-baseline gap-2">
            <span className="shrink-0 font-medium">মাতার নাম :</span>
            <span className="flex-1 border-b-2 border-dotted border-slate-800 px-2 font-bold">
              {snapshot.student.motherName}
            </span>
            <span className="shrink-0 font-medium">পিতার নাম :</span>
            <span className="flex-1 border-b-2 border-dotted border-slate-800 px-2 font-bold">
              {snapshot.student.fatherName}
            </span>
          </div>

          <div className="flex items-baseline gap-2">
            <span className="shrink-0 font-medium">অভিভাবকের নাম :</span>
            <span className="flex-[2] border-b-2 border-dotted border-slate-800 px-2 font-bold">
              {snapshot.student.guardianName}
            </span>
            <span className="shrink-0 font-medium">রোল নং :</span>
            <span className="flex-1 border-b-2 border-dotted border-slate-800 px-2 text-center font-bold">
              {snapshot.student.roll}
            </span>
          </div>

          <div className="flex items-baseline gap-2">
            <span className="shrink-0 font-medium">শিক্ষাবর্ষ :</span>
            <span className="w-32 border-b-2 border-dotted border-slate-800 px-2 text-center font-bold">
              {snapshot.academicYear}
            </span>
            <span>,</span>
            <span className="flex-1 border-b-2 border-dotted border-slate-800 px-2 text-center font-bold">
              {snapshot.school.schoolNameBn}
            </span>
            <span className="shrink-0 font-medium">বিদ্যালয়ে</span>
          </div>

          <p className="pt-1 leading-[1.9] font-medium">
            এক বছর মেয়াদি প্রাক-প্রাথমিক (৫+ বয়সী) শিক্ষা কার্যক্রমে সফলতার সঙ্গে অংশগ্রহণ করেছে। সে এখন প্রথম শ্রেণিতে ভর্তির জন্য প্রস্তুত।
          </p>
        </div>

        {/* Bottom Signature Row */}
        <div className="mt-8 flex items-end justify-between px-4">
          <div className="text-center w-56">
            {snapshot.school.classTeacherSignatureUrl && (
              <img src={snapshot.school.classTeacherSignatureUrl} alt="" className="h-9 mx-auto object-contain mb-0.5" />
            )}
            <div className="border-t-2 border-slate-900 pt-1.5 text-[16px] font-bold">
              শ্রেণি শিক্ষকের স্বাক্ষর
            </div>
          </div>

          <div className="flex items-center gap-3">
            {snapshot.showQrCode && qrDataUrl && (
              <img src={qrDataUrl} alt="QR" className="w-12 h-12 border border-slate-400 bg-white" />
            )}
            {snapshot.showOfficialSealSlot && snapshot.school.officialSealUrl && (
              <img src={snapshot.school.officialSealUrl} alt="সীল" className="w-16 h-16 object-contain opacity-85" />
            )}
          </div>

          <div className="text-center w-56">
            {snapshot.school.headTeacherSignatureUrl && (
              <img src={snapshot.school.headTeacherSignatureUrl} alt="" className="h-9 mx-auto object-contain mb-0.5" />
            )}
            <div className="border-t-2 border-slate-900 pt-1.5 text-[16px] font-bold">
              প্রধান শিক্ষকের স্বাক্ষর
            </div>
          </div>
        </div>
      </div>

      <DocumentStatusStamp status={snapshot.status} />
    </div>
  );
};

/* =====================================================================
 * PUBLIC UNIFIED RENDERER DISPATCHER
 * ===================================================================== */
export const ReferenceDocumentRenderer: React.FC<ReferenceDocumentRendererProps> = ({
  snapshot,
  mode = 'preview',
}) => {
  const qrDataUrl = useQrDataUrl(snapshot.qrVerifyUrl, snapshot.showQrCode);

  const renderContent = () => {
    switch (snapshot.templateId) {
      case 'marksheet_detailed_3term':
        return <MarksheetDetailed3TermView snapshot={snapshot} qrDataUrl={qrDataUrl} />;
      case 'promo_testimonial_gold':
      case 'transfer_cert_gold':
        return <GoldDoubleFrameDocumentView snapshot={snapshot} qrDataUrl={qrDataUrl} />;
      case 'cert_preprimary_green':
        return <PrePrimaryGreenCertificateView snapshot={snapshot} qrDataUrl={qrDataUrl} />;
      case 'cert_v1_green_pill':
      case 'cert_v2_green_ribbon':
      case 'cert_v3_navy_chevron':
      case 'cert_v4_gray_diamond':
      case 'cert_v5_gold_diamond':
      default:
        return <CertificateVariationView snapshot={snapshot} qrDataUrl={qrDataUrl} />;
    }
  };

  if (mode === 'print') {
    return renderContent();
  }

  // Scaled responsive preview wrapper so landscape 297mm & portrait 210mm fit neatly on any screen
  const isPortrait = snapshot.orientation === 'portrait';
  return (
    <div className="w-full overflow-x-auto bg-slate-200/70 dark:bg-slate-950/60 p-3 sm:p-4 rounded-xl border border-slate-300 dark:border-slate-700">
      <div
        className="mx-auto origin-top shadow-lg"
        style={{
          width: isPortrait ? '210mm' : '297mm',
          transform: isPortrait ? 'scale(0.88)' : 'scale(0.68)',
          marginBottom: isPortrait ? '-34mm' : '-66mm',
        }}
      >
        {renderContent()}
      </div>
    </div>
  );
};
