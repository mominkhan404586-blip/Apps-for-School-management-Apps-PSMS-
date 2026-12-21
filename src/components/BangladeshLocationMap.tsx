import React, { useEffect, useMemo, useState } from 'react';
import * as d3 from 'd3';
import {
  ChevronRight,
  Compass,
  Loader2,
  MapPin,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { BdLocationDatabase, Language, LocationNode } from '../types';

interface GeoFeatureProperties {
  id: string;
  parent_id?: string;
  division_id?: string;
  district_id?: string;
  location_type?: string;
  official_code?: string;
  name_en: string;
  name_bn?: string;
  area_sqkm?: number;
}

type GeoFeature = GeoJSON.Feature<GeoJSON.Geometry, GeoFeatureProperties>;
type GeoCollection = GeoJSON.FeatureCollection<GeoJSON.Geometry, GeoFeatureProperties>;

type MapDrillLevel = 'division' | 'district' | 'upazila' | 'union';

export interface BangladeshLocationMapProps {
  locationDb: BdLocationDatabase;
  lang: Language;
  selectedDivisionId?: string;
  selectedDistrictId?: string;
  selectedUpazilaId?: string;
  selectedUnionId?: string;
  onSelectNode?: (node: LocationNode, level: 'division' | 'district' | 'upazila' | 'city_corporation' | 'union' | 'village') => void;
  height?: number;
}

const geoCache: Partial<Record<'divisions' | 'districts' | 'upazilas', GeoCollection>> = {};

async function loadGeoLevel(level: 'divisions' | 'districts' | 'upazilas'): Promise<GeoCollection | null> {
  if (geoCache[level]) return geoCache[level]!;
  try {
    const base = import.meta.env.BASE_URL || '/';
    const res = await fetch(`${base.endsWith('/') ? base : `${base}/`}data/bd-locations/geo/${level}.geojson`);
    if (!res.ok) return null;
    const data = (await res.json()) as GeoCollection;
    geoCache[level] = data;
    return data;
  } catch {
    return null;
  }
}

export const BangladeshLocationMap: React.FC<BangladeshLocationMapProps> = ({
  locationDb,
  lang,
  selectedDivisionId,
  selectedDistrictId,
  selectedUpazilaId,
  selectedUnionId,
  onSelectNode,
  height = 460,
}) => {
  const [divisionsGeo, setDivisionsGeo] = useState<GeoCollection | null>(geoCache.divisions ?? null);
  const [districtsGeo, setDistrictsGeo] = useState<GeoCollection | null>(geoCache.districts ?? null);
  const [upazilasGeo, setUpazilasGeo] = useState<GeoCollection | null>(geoCache.upazilas ?? null);
  const [loadingGeo, setLoadingGeo] = useState(false);

  const [drillDivisionId, setDrillDivisionId] = useState<string>(selectedDivisionId || '');
  const [drillDistrictId, setDrillDistrictId] = useState<string>(selectedDistrictId || '');
  const [drillUpazilaId, setDrillUpazilaId] = useState<string>(selectedUpazilaId || '');
  const [drillUnionId, setDrillUnionId] = useState<string>(selectedUnionId || '');
  const [zoomScale, setZoomScale] = useState<number>(1);
  const [hoveredFeature, setHoveredFeature] = useState<{
    id: string;
    nameBn: string;
    nameEn: string;
    code?: string;
    areaSqkm?: number;
    kind: string;
    x: number;
    y: number;
  } | null>(null);

  useEffect(() => {
    if (selectedDivisionId !== undefined) setDrillDivisionId(selectedDivisionId);
  }, [selectedDivisionId]);

  useEffect(() => {
    if (selectedDistrictId !== undefined) setDrillDistrictId(selectedDistrictId);
  }, [selectedDistrictId]);

  useEffect(() => {
    if (selectedUpazilaId !== undefined) setDrillUpazilaId(selectedUpazilaId);
  }, [selectedUpazilaId]);

  useEffect(() => {
    if (selectedUnionId !== undefined) setDrillUnionId(selectedUnionId);
  }, [selectedUnionId]);

  useEffect(() => {
    let active = true;
    const init = async () => {
      setLoadingGeo(true);
      const [divs, dists, upzs] = await Promise.all([
        loadGeoLevel('divisions'),
        loadGeoLevel('districts'),
        loadGeoLevel('upazilas'),
      ]);
      if (!active) return;
      if (divs) setDivisionsGeo(divs);
      if (dists) setDistrictsGeo(dists);
      if (upzs) setUpazilasGeo(upzs);
      setLoadingGeo(false);
    };
    void init();
    return () => {
      active = false;
    };
  }, []);

  const currentLevel: MapDrillLevel = useMemo(() => {
    if (drillUpazilaId) return 'union';
    if (drillDistrictId) return 'upazila';
    if (drillDivisionId) return 'district';
    return 'division';
  }, [drillDivisionId, drillDistrictId, drillUpazilaId]);

  const activeFeatures: GeoFeature[] = useMemo(() => {
    if (currentLevel === 'division') {
      return divisionsGeo?.features ?? [];
    }
    if (currentLevel === 'district') {
      return (districtsGeo?.features ?? []).filter(
        (f) => f.properties.division_id === drillDivisionId || f.properties.parent_id === drillDivisionId
      );
    }
    if (currentLevel === 'upazila') {
      return (upazilasGeo?.features ?? []).filter(
        (f) => f.properties.district_id === drillDistrictId || f.properties.parent_id === drillDistrictId
      );
    }
    const targetUpz = (upazilasGeo?.features ?? []).filter((f) => f.properties.id === drillUpazilaId);
    if (targetUpz.length > 0) return targetUpz;
    return (upazilasGeo?.features ?? []).filter((f) => f.properties.district_id === drillDistrictId);
  }, [currentLevel, divisionsGeo, districtsGeo, upazilasGeo, drillDivisionId, drillDistrictId, drillUpazilaId]);

  const width = 560;
  const svgHeight = height;

  const { projection, pathGenerator } = useMemo(() => {
    const fc: GeoCollection = {
      type: 'FeatureCollection',
      features: activeFeatures.length > 0 ? activeFeatures : divisionsGeo?.features ?? [],
    };
    const proj = d3.geoMercator();
    if (fc.features.length > 0) {
      proj.fitExtent(
        [
          [22, 22],
          [width - 22, svgHeight - 22],
        ],
        fc
      );
    } else {
      proj.center([90.35, 23.68]).scale(4200).translate([width / 2, svgHeight / 2]);
    }
    return { projection: proj, pathGenerator: d3.geoPath().projection(proj) };
  }, [activeFeatures, divisionsGeo, width, svgHeight]);

  const activeDivision = useMemo(
    () => locationDb.divisions.find((d) => d.id === drillDivisionId),
    [locationDb.divisions, drillDivisionId]
  );
  const activeDistrict = useMemo(
    () => locationDb.districts.find((d) => d.id === drillDistrictId),
    [locationDb.districts, drillDistrictId]
  );
  const activeUpazila = useMemo(
    () =>
      locationDb.upazilas.find((u) => u.id === drillUpazilaId) ||
      locationDb.cities.find((c) => c.id === drillUpazilaId),
    [locationDb.upazilas, locationDb.cities, drillUpazilaId]
  );

  const unionMarkers = useMemo(() => {
    if (!drillUpazilaId) return [];
    const childUnions = locationDb.unions.filter(
      (u) => (u.parentId === drillUpazilaId || u.upazilaId === drillUpazilaId) && typeof u.lat === 'number' && typeof u.lon === 'number'
    );
    const childCities = locationDb.cities.filter(
      (c) => (c.parentId === drillUpazilaId || c.upazilaId === drillUpazilaId) && typeof c.lat === 'number' && typeof c.lon === 'number'
    );
    return [...childCities, ...childUnions];
  }, [locationDb.unions, locationDb.cities, drillUpazilaId]);

  const villageMarkers = useMemo(() => {
    if (!drillUnionId) return [];
    return locationDb.villages
      .filter(
        (v) =>
          (v.parentId === drillUnionId || v.unionId === drillUnionId || v.wardId === drillUnionId) &&
          typeof v.lat === 'number' &&
          typeof v.lon === 'number'
      )
      .slice(0, 80);
  }, [locationDb.villages, drillUnionId]);

  const handleFeatureClick = (feat: GeoFeature) => {
    const props = feat.properties;
    if (currentLevel === 'division') {
      setDrillDivisionId(props.id);
      setDrillDistrictId('');
      setDrillUpazilaId('');
      setDrillUnionId('');
      setZoomScale(1);
      const node = locationDb.divisions.find((d) => d.id === props.id);
      if (node && onSelectNode) onSelectNode(node, 'division');
      return;
    }
    if (currentLevel === 'district') {
      setDrillDistrictId(props.id);
      setDrillUpazilaId('');
      setDrillUnionId('');
      setZoomScale(1);
      const node = locationDb.districts.find((d) => d.id === props.id);
      if (node && onSelectNode) onSelectNode(node, 'district');
      return;
    }
    if (currentLevel === 'upazila') {
      setDrillUpazilaId(props.id);
      setDrillUnionId('');
      setZoomScale(1);
      const isCityCorp = props.location_type === 'city_corporation';
      const node = isCityCorp
        ? locationDb.cities.find((c) => c.id === props.id)
        : locationDb.upazilas.find((u) => u.id === props.id);
      if (node && onSelectNode) onSelectNode(node, isCityCorp ? 'city_corporation' : 'upazila');
    }
  };

  const resetToNational = () => {
    setDrillDivisionId('');
    setDrillDistrictId('');
    setDrillUpazilaId('');
    setDrillUnionId('');
    setZoomScale(1);
  };

  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-700/80 dark:bg-slate-900">
      {/* Header & Breadcrumbs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/80 px-3.5 py-2.5 dark:border-slate-700/80 dark:bg-slate-800/60">
        <div className="flex flex-wrap items-center gap-1 text-xs">
          <button
            type="button"
            onClick={resetToNational}
            className={`inline-flex items-center gap-1 rounded px-2 py-1 font-semibold transition-colors ${
              currentLevel === 'division'
                ? 'bg-sky-600 text-white'
                : 'text-slate-700 hover:bg-slate-200/70 dark:text-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <Compass className="h-3.5 w-3.5" />
            {lang === 'bn' ? 'বাংলাদেশ (৮ বিভাগ)' : 'Bangladesh (8 Divisions)'}
          </button>

          {activeDivision && (
            <>
              <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
              <button
                type="button"
                onClick={() => {
                  setDrillDistrictId('');
                  setDrillUpazilaId('');
                  setDrillUnionId('');
                  setZoomScale(1);
                }}
                className={`rounded px-2 py-1 font-medium transition-colors ${
                  currentLevel === 'district'
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-700 hover:bg-slate-200/70 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {lang === 'bn' ? activeDivision.nameBn : activeDivision.nameEn}
              </button>
            </>
          )}

          {activeDistrict && (
            <>
              <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
              <button
                type="button"
                onClick={() => {
                  setDrillUpazilaId('');
                  setDrillUnionId('');
                  setZoomScale(1);
                }}
                className={`rounded px-2 py-1 font-medium transition-colors ${
                  currentLevel === 'upazila'
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-700 hover:bg-slate-200/70 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {lang === 'bn' ? activeDistrict.nameBn : activeDistrict.nameEn}
              </button>
            </>
          )}

          {activeUpazila && (
            <>
              <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
              <span className="rounded bg-emerald-600 px-2 py-1 font-medium text-white">
                {lang === 'bn' ? activeUpazila.nameBn : activeUpazila.nameEn}
              </span>
            </>
          )}
        </div>

        {/* Zoom Controls */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setZoomScale((z) => Math.min(3, Number((z + 0.35).toFixed(2))))}
            title={lang === 'bn' ? 'জুম ইন' : 'Zoom in'}
            className="rounded border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoomScale((z) => Math.max(1, Number((z - 0.35).toFixed(2))))}
            title={lang === 'bn' ? 'জুম আউট' : 'Zoom out'}
            className="rounded border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={resetToNational}
            title={lang === 'bn' ? 'মূল মানচিত্রে ফিরুন' : 'Reset to Bangladesh'}
            className="rounded border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* SVG Map Canvas + Side List */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        <div className="relative flex items-center justify-center overflow-hidden bg-slate-50/70 dark:bg-slate-950/60 lg:col-span-8">
          {loadingGeo && activeFeatures.length === 0 ? (
            <div className="flex h-72 items-center gap-2 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-sky-500" />
              {lang === 'bn' ? 'মানচিত্রের সীমানা লোড হচ্ছে...' : 'Loading official COD-AB boundaries...'}
            </div>
          ) : (
            <svg
              viewBox={`0 0 ${width} ${svgHeight}`}
              className="h-auto w-full select-none"
              style={{ maxHeight: `${height}px` }}
              onMouseLeave={() => setHoveredFeature(null)}
            >
              <g
                transform={`translate(${(width * (1 - zoomScale)) / 2}, ${(svgHeight * (1 - zoomScale)) / 2}) scale(${zoomScale})`}
              >
                {activeFeatures.map((feat, idx) => {
                  const d = pathGenerator(feat) || '';
                  const centroid = pathGenerator.centroid(feat);
                  const isCityCorp = feat.properties.location_type === 'city_corporation';
                  const isHovered = hoveredFeature?.id === feat.properties.id;
                  const fillPalette = isCityCorp
                    ? isHovered
                      ? '#0ea5e9'
                      : '#0284c7'
                    : isHovered
                      ? '#10b981'
                      : idx % 2 === 0
                        ? '#e2f2ee'
                        : '#d4ece5';

                  return (
                    <g
                      key={feat.properties.id}
                      onClick={() => handleFeatureClick(feat)}
                      onMouseMove={(ev) => {
                        const rect = (ev.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
                        setHoveredFeature({
                          id: feat.properties.id,
                          nameBn: feat.properties.name_bn || feat.properties.name_en,
                          nameEn: feat.properties.name_en,
                          code: feat.properties.official_code,
                          areaSqkm: feat.properties.area_sqkm,
                          kind:
                            currentLevel === 'division'
                              ? lang === 'bn'
                                ? 'বিভাগ'
                                : 'Division'
                              : currentLevel === 'district'
                                ? lang === 'bn'
                                  ? 'জেলা'
                                  : 'District'
                                : isCityCorp
                                  ? lang === 'bn'
                                    ? 'সিটি কর্পোরেশন'
                                    : 'City Corporation'
                                  : lang === 'bn'
                                    ? 'উপজেলা'
                                    : 'Upazila',
                          x: ev.clientX - rect.left,
                          y: ev.clientY - rect.top,
                        });
                      }}
                      className="cursor-pointer transition-colors"
                    >
                      <path
                        d={d}
                        fill={fillPalette}
                        stroke={isHovered ? '#065f46' : '#334155'}
                        strokeWidth={isHovered ? 1.4 / zoomScale : 0.7 / zoomScale}
                      />
                      {currentLevel !== 'union' &&
                        Number.isFinite(centroid[0]) &&
                        Number.isFinite(centroid[1]) &&
                        (activeFeatures.length <= 16 || isHovered) && (
                          <text
                            x={centroid[0]}
                            y={centroid[1]}
                            textAnchor="middle"
                            fontSize={Math.max(8, 10 / zoomScale)}
                            fontWeight={600}
                            fill="#0f172a"
                            pointerEvents="none"
                          >
                            {lang === 'bn'
                              ? feat.properties.name_bn || feat.properties.name_en
                              : feat.properties.name_en}
                          </text>
                        )}
                    </g>
                  );
                })}

                {/* Union & City Markers inside selected Upazila/CityCorp */}
                {currentLevel === 'union' &&
                  unionMarkers.map((u) => {
                    const pt = projection([u.lon!, u.lat!]);
                    if (!pt) return null;
                    const isSelectedUnion = drillUnionId === u.id;
                    return (
                      <g
                        key={u.id}
                        onClick={() => {
                          setDrillUnionId(u.id);
                          onSelectNode?.(u, 'union');
                        }}
                        className="cursor-pointer"
                      >
                        <circle
                          cx={pt[0]}
                          cy={pt[1]}
                          r={isSelectedUnion ? 5.5 / zoomScale : 3.8 / zoomScale}
                          fill={isSelectedUnion ? '#e11d48' : '#0284c7'}
                          stroke="#ffffff"
                          strokeWidth={1 / zoomScale}
                        />
                        {(isSelectedUnion || unionMarkers.length <= 18) && (
                          <text
                            x={pt[0]}
                            y={pt[1] - 6 / zoomScale}
                            textAnchor="middle"
                            fontSize={Math.max(7.5, 9 / zoomScale)}
                            fill="#0f172a"
                            fontWeight={isSelectedUnion ? 700 : 500}
                            pointerEvents="none"
                          >
                            {lang === 'bn' ? u.nameBn : u.nameEn}
                          </text>
                        )}
                      </g>
                    );
                  })}

                {/* Village Markers inside selected Union */}
                {currentLevel === 'union' &&
                  villageMarkers.map((v) => {
                    const pt = projection([v.lon!, v.lat!]);
                    if (!pt) return null;
                    return (
                      <g
                        key={v.id}
                        onClick={() => onSelectNode?.(v, 'village')}
                        className="cursor-pointer"
                      >
                        <circle
                          cx={pt[0]}
                          cy={pt[1]}
                          r={2.5 / zoomScale}
                          fill="#f59e0b"
                          stroke="#78350f"
                          strokeWidth={0.6 / zoomScale}
                        />
                      </g>
                    );
                  })}
              </g>
            </svg>
          )}

          {hoveredFeature && (
            <div
              className="pointer-events-none absolute z-20 rounded-md border border-slate-200 bg-white/95 px-2.5 py-1.5 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-900/95"
              style={{
                left: Math.min(hoveredFeature.x + 12, 340),
                top: Math.max(8, hoveredFeature.y - 42),
              }}
            >
              <div className="font-semibold text-slate-900 dark:text-white">
                {hoveredFeature.nameBn} · {hoveredFeature.nameEn}
              </div>
              <div className="mt-0.5 flex items-center gap-2 font-mono text-[10px] tabular-nums text-slate-500">
                <span>{hoveredFeature.kind}</span>
                {hoveredFeature.code && <span>{hoveredFeature.code}</span>}
                {hoveredFeature.areaSqkm ? <span>{hoveredFeature.areaSqkm} km²</span> : null}
              </div>
            </div>
          )}
        </div>

        {/* Drill-down Child List */}
        <div className="border-t border-slate-200 bg-white p-3 dark:border-slate-700/80 dark:bg-slate-900 lg:col-span-4 lg:border-l lg:border-t-0">
          <div className="mb-2 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
            <span>
              {currentLevel === 'division' && (lang === 'bn' ? '৮টি বিভাগ' : '8 Divisions')}
              {currentLevel === 'district' && (lang === 'bn' ? 'জেলার তালিকা' : 'Districts')}
              {currentLevel === 'upazila' && (lang === 'bn' ? 'উপজেলা ও সিটি কর্পোরেশন' : 'Upazilas & City Corps')}
              {currentLevel === 'union' &&
                (drillUnionId
                  ? lang === 'bn'
                    ? `গ্রাম / এলাকা (${villageMarkers.length})`
                    : `Villages / Areas (${villageMarkers.length})`
                  : lang === 'bn'
                    ? `ইউনিয়ন / শহর (${unionMarkers.length})`
                    : `Unions / Urban (${unionMarkers.length})`)}
            </span>
            {drillUnionId && (
              <button
                type="button"
                onClick={() => setDrillUnionId('')}
                className="text-[11px] font-medium text-sky-600 hover:underline dark:text-sky-400"
              >
                {lang === 'bn' ? 'সব ইউনিয়ন' : 'All Unions'}
              </button>
            )}
          </div>

          <div className="max-h-96 space-y-1 overflow-y-auto pr-1">
            {currentLevel === 'union' && drillUnionId ? (
              villageMarkers.length === 0 ? (
                <div className="rounded border border-slate-200 bg-slate-50 p-3 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                  {lang === 'bn'
                    ? 'এই ইউনিয়নের জন্য ওপেন-ডেটায় স্থানাঙ্কযুক্ত গ্রাম পাওয়া যায়নি।'
                    : 'No geo-coded villages in open dataset for this Union.'}
                </div>
              ) : (
                villageMarkers.map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => onSelectNode?.(v, 'village')}
                    className="flex w-full items-center justify-between rounded-md border border-slate-200 px-2.5 py-1.5 text-left text-xs hover:border-sky-400 hover:bg-sky-50/60 dark:border-slate-800 dark:hover:bg-slate-800"
                  >
                    <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                      {lang === 'bn' ? v.nameBn : v.nameEn}
                    </span>
                    <MapPin className="h-3 w-3 shrink-0 text-amber-500" />
                  </button>
                ))
              )
            ) : currentLevel === 'union' ? (
              unionMarkers.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => {
                    setDrillUnionId(u.id);
                    onSelectNode?.(u, 'union');
                  }}
                  className="flex w-full items-center justify-between rounded-md border border-slate-200 px-2.5 py-1.5 text-left text-xs hover:border-sky-400 hover:bg-sky-50/60 dark:border-slate-800 dark:hover:bg-slate-800"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium text-slate-800 dark:text-slate-200">
                      {lang === 'bn' ? u.nameBn : u.nameEn}
                    </div>
                    <div className="truncate text-[10px] text-slate-400">{u.officialCode}</div>
                  </div>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                </button>
              ))
            ) : (
              activeFeatures.map((feat) => (
                <button
                  key={feat.properties.id}
                  type="button"
                  onClick={() => handleFeatureClick(feat)}
                  className="flex w-full items-center justify-between rounded-md border border-slate-200 px-2.5 py-1.5 text-left text-xs hover:border-sky-400 hover:bg-sky-50/60 dark:border-slate-800 dark:hover:bg-slate-800"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium text-slate-800 dark:text-slate-200">
                      {lang === 'bn'
                        ? feat.properties.name_bn || feat.properties.name_en
                        : feat.properties.name_en}
                    </div>
                    <div className="truncate text-[10px] font-mono text-slate-400">
                      {feat.properties.official_code}
                    </div>
                  </div>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
