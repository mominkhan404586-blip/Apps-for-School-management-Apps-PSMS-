import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { BarChart3 } from 'lucide-react';
import { KioskScanEvent, Language, StudentAttendanceHistoryEntry } from '../types';
import { b } from '../i18n/translations';
import {
  AttendanceTrendDayBucket,
  computeLast30DaysAttendanceTrends,
} from '../utils/attendanceTrends';

interface AttendanceTrendsD3ChartProps {
  lang: Language;
  schoolId: string;
  attendanceHistory: StudentAttendanceHistoryEntry[];
  kioskScans: KioskScanEvent[];
  totalActiveStudents: number;
  onGoToAttendance?: () => void;
}

export const AttendanceTrendsD3Chart: React.FC<AttendanceTrendsD3ChartProps> = ({
  lang,
  schoolId,
  attendanceHistory,
  kioskScans,
  totalActiveStudents,
  onGoToAttendance,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoveredDay, setHoveredDay] = useState<AttendanceTrendDayBucket | null>(null);

  const summary = useMemo(
    () =>
      computeLast30DaysAttendanceTrends({
        attendanceHistory,
        kioskScans,
        schoolId,
        totalActiveStudents,
      }),
    [attendanceHistory, kioskScans, schoolId, totalActiveStudents]
  );

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl || !summary.hasAnyRecords) return;

    const width = 760;
    const height = 240;
    const margin = { top: 18, right: 20, bottom: 34, left: 42 };
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const defs = svg.append('defs');
    const gradient = defs
      .append('linearGradient')
      .attr('id', 'psms-att-area-grad')
      .attr('x1', '0%')
      .attr('y1', '0%')
      .attr('x2', '0%')
      .attr('y2', '100%');
    gradient.append('stop').attr('offset', '0%').attr('stop-color', '#0d9488').attr('stop-opacity', 0.34);
    gradient.append('stop').attr('offset', '100%').attr('stop-color', '#0d9488').attr('stop-opacity', 0.02);

    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    const x = d3
      .scalePoint<string>()
      .domain(summary.days.map((d) => d.dateIso))
      .range([0, innerWidth])
      .padding(0.2);

    const y = d3.scaleLinear().domain([0, 100]).range([innerHeight, 0]);

    // Horizontal grid lines
    const yTicks = [0, 25, 50, 75, 100];
    g.selectAll('.grid-line')
      .data(yTicks)
      .enter()
      .append('line')
      .attr('x1', 0)
      .attr('x2', innerWidth)
      .attr('y1', (d) => y(d))
      .attr('y2', (d) => y(d))
      .attr('stroke', '#cbd5e1')
      .attr('stroke-opacity', 0.45)
      .attr('stroke-dasharray', '3,3');

    // Axes
    const tickDates = summary.days
      .filter((_, idx) => idx === 0 || idx % 5 === 0 || idx === summary.days.length - 1)
      .map((d) => d.dateIso);

    const xAxis = d3
      .axisBottom(x)
      .tickValues(tickDates)
      .tickFormat((iso) => {
        const match = summary.days.find((d) => d.dateIso === iso);
        return match ? match.shortLabel : String(iso).slice(5);
      });

    g.append('g')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(xAxis)
      .call((axisG) => axisG.select('.domain').attr('stroke', '#94a3b8'))
      .selectAll('text')
      .attr('fill', '#64748b')
      .style('font-size', '11px');

    const yAxis = d3
      .axisLeft(y)
      .tickValues(yTicks)
      .tickFormat((val) => `${val}%`);

    g.append('g')
      .call(yAxis)
      .call((axisG) => axisG.select('.domain').remove())
      .selectAll('text')
      .attr('fill', '#64748b')
      .style('font-size', '11px');

    const areaGenerator = d3
      .area<AttendanceTrendDayBucket>()
      .x((d) => x(d.dateIso) ?? 0)
      .y0(innerHeight)
      .y1((d) => y(d.attendanceRatePct))
      .curve(d3.curveMonotoneX);

    const lineGenerator = d3
      .line<AttendanceTrendDayBucket>()
      .x((d) => x(d.dateIso) ?? 0)
      .y((d) => y(d.attendanceRatePct))
      .curve(d3.curveMonotoneX);

    g.append('path')
      .datum(summary.days)
      .attr('fill', 'url(#psms-att-area-grad)')
      .attr('d', areaGenerator);

    g.append('path')
      .datum(summary.days)
      .attr('fill', 'none')
      .attr('stroke', '#0d9488')
      .attr('stroke-width', 2.5)
      .attr('d', lineGenerator);

    // Interactive points for days with records
    const stepW = innerWidth / Math.max(summary.days.length - 1, 1);

    g.selectAll('.day-dot')
      .data(summary.days.filter((d) => d.total > 0))
      .enter()
      .append('circle')
      .attr('class', 'day-dot')
      .attr('cx', (d) => x(d.dateIso) ?? 0)
      .attr('cy', (d) => y(d.attendanceRatePct))
      .attr('r', 4)
      .attr('fill', '#0f766e')
      .attr('stroke', '#ffffff')
      .attr('stroke-width', 1.5);

    g.selectAll('.hover-band')
      .data(summary.days)
      .enter()
      .append('rect')
      .attr('x', (d) => Math.max(0, (x(d.dateIso) ?? 0) - stepW / 2))
      .attr('y', 0)
      .attr('width', stepW)
      .attr('height', innerHeight)
      .attr('fill', 'transparent')
      .style('cursor', 'pointer')
      .on('mouseenter', (_, d) => setHoveredDay(d))
      .on('click', (_, d) => setHoveredDay(d));
  }, [summary]);

  const activeDay =
    hoveredDay ??
    [...summary.days].reverse().find((d) => d.total > 0) ??
    summary.days[summary.days.length - 1];

  return (
    <div
      className="bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 rounded-2xl p-5 shadow-xs space-y-4"
      data-testid="attendance-trends-d3-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-900/40 text-teal-600 dark:text-teal-400 flex items-center justify-center">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
              {b('গত ৩০ দিনের শিক্ষার্থী উপস্থিতির প্রবণতা (D3 চার্ট)', '30-Day Student Attendance Trends (D3)', lang)}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {b(
                `দৈনিক প্রকৃত উপস্থিতি ও স্ক্যান রেকর্ড (${summary.days[0]?.dateIso} থেকে ${summary.days[29]?.dateIso})`,
                `Daily recorded attendance rate (${summary.days[0]?.dateIso} to ${summary.days[29]?.dateIso})`,
                lang
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs tabular-nums">
          <div>
            <span className="text-slate-500 dark:text-slate-400">{b('গড় হার:', 'Avg Rate:', lang)} </span>
            <span className="font-bold text-teal-700 dark:text-teal-300">
              {summary.hasAnyRecords ? `${summary.averageRatePct}%` : '—'}
            </span>
          </div>
          <div>
            <span className="text-slate-500 dark:text-slate-400">{b('কার্যদিবস:', 'Active Days:', lang)} </span>
            <span className="font-bold text-slate-800 dark:text-slate-100">{summary.activeDaysCount}/30</span>
          </div>
        </div>
      </div>

      {!summary.hasAnyRecords ? (
        <div className="border border-dashed border-slate-200 dark:border-slate-700 rounded-xl py-8 px-4 text-center space-y-2">
          <p className="text-xs sm:text-sm font-medium text-slate-600 dark:text-slate-300">
            {b(
              'গত ৩০ দিনে কোনো উপস্থিতির রেকর্ড পাওয়া যায়নি। উপস্থিতি গ্রহণ করলে এখানে D3 ট্রেন্ড চার্ট প্রদর্শিত হবে।',
              'No attendance records found in the last 30 days. Record attendance or scan QR IDs to populate this D3 trend chart.',
              lang
            )}
          </p>
          {onGoToAttendance && (
            <button
              type="button"
              onClick={onGoToAttendance}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
            >
              {b('উপস্থিতি মডিউলে যান', 'Go to Attendance Module', lang)}
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="w-full overflow-x-auto">
            <svg
              ref={svgRef}
              viewBox="0 0 760 240"
              className="w-full min-w-[540px] h-56 select-none"
              role="img"
              aria-label={b('গত ৩০ দিনের উপস্থিতি ট্রেন্ড চার্ট', 'Last 30 days attendance trends chart', lang)}
            />
          </div>
          {activeDay && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 tabular-nums">
              <div className="font-semibold text-slate-800 dark:text-slate-100">
                {activeDay.dateIso} ({activeDay.shortLabel})
              </div>
              <div className="flex flex-wrap items-center gap-4 text-slate-600 dark:text-slate-300">
                <span>
                  {b('উপস্থিত:', 'Present:', lang)}{' '}
                  <strong className="text-emerald-700 dark:text-emerald-400">{activeDay.present}</strong>
                </span>
                <span>
                  {b('বিলম্বে:', 'Late:', lang)}{' '}
                  <strong className="text-amber-700 dark:text-amber-400">{activeDay.late}</strong>
                </span>
                <span>
                  {b('অনুপস্থিত:', 'Absent:', lang)}{' '}
                  <strong className="text-rose-700 dark:text-rose-400">{activeDay.absent}</strong>
                </span>
                <span>
                  {b('হার:', 'Rate:', lang)}{' '}
                  <strong className="text-teal-700 dark:text-teal-300">{activeDay.attendanceRatePct}%</strong>
                </span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
