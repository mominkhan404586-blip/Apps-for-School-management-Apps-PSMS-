import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Globe,
  Loader2,
  MapPin,
  Search,
  X,
} from 'lucide-react';
import type {
  AddressAreaMode,
  AddressSelection,
  BdLocationDatabase,
  BdPostcodeRecord,
  Language,
  LocationNode,
} from '../types';
import {
  formatFullBdAddress,
  getActiveDivisions,
  getCityCorporationsByDistrict,
  getDistrictsByDivision,
  getMetroThanasByCityCorp,
  getPaurashavasByUpazilaOrDistrict,
  getPostcodesForSelection,
  getUnionsByUpazila,
  getUpazilasByDistrict,
  getVillagesByParent,
  getWardsByUrbanParent,
  resolveCanonicalId,
  searchLocationNodes,
} from '../utils/bdLocationEngine';

export interface CascadingLocationSelectorProps {
  value: AddressSelection;
  onChange: (next: AddressSelection) => void;
  locationDb: BdLocationDatabase;
  postcodes?: BdPostcodeRecord[];
  lang: Language;
  isLoading?: boolean;
  loadError?: string | null;
  allowManualFallback?: boolean;
  allowAreaModeSwitch?: boolean;
  disabled?: boolean;
  compact?: boolean;
  labelPrefix?: string;
}

interface ComboboxOption {
  id: string;
  labelBn: string;
  labelEn: string;
  code?: string;
  unverified?: boolean;
}

interface SearchableLocationComboboxProps {
  id: string;
  label: string;
  placeholder: string;
  selectedId: string;
  selectedFallbackName?: string;
  options: ComboboxOption[];
  lang: Language;
  disabled?: boolean;
  isLoading?: boolean;
  emptyMessage: string;
  onSelect: (option: ComboboxOption | null) => void;
  required?: boolean;
  compact?: boolean;
}

const SearchableLocationCombobox: React.FC<SearchableLocationComboboxProps> = ({
  id,
  label,
  placeholder,
  selectedId,
  selectedFallbackName,
  options,
  lang,
  disabled,
  isLoading,
  emptyMessage,
  onSelect,
  required,
  compact,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const selectedOption = useMemo(
    () =>
      options.find(
        (opt) =>
          opt.id === selectedId ||
          (selectedId && resolveCanonicalId(opt.id) === resolveCanonicalId(selectedId))
      ) || null,
    [options, selectedId]
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.labelBn.toLowerCase().includes(q) ||
        opt.labelEn.toLowerCase().includes(q) ||
        (opt.code && opt.code.toLowerCase().includes(q))
    );
  }, [options, query]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (ev: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      setQuery('');
    }
  }, [open]);

  const displayLabel = selectedOption
    ? lang === 'bn'
      ? `${selectedOption.labelBn}${selectedOption.labelEn && selectedOption.labelEn !== selectedOption.labelBn ? ` (${selectedOption.labelEn})` : ''}`
      : `${selectedOption.labelEn}${selectedOption.labelBn && selectedOption.labelBn !== selectedOption.labelEn ? ` (${selectedOption.labelBn})` : ''}`
    : selectedFallbackName || '';

  return (
    <div ref={containerRef} className="relative">
      <label
        htmlFor={id}
        className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300"
      >
        <span>
          {label}
          {required ? <span className="ml-0.5 text-rose-500">*</span> : null}
        </span>
        {options.length > 0 && (
          <span className="text-[11px] font-normal tabular-nums text-slate-400">
            {options.length}
          </span>
        )}
      </label>

      <div className="relative flex items-center">
        <button
          id={id}
          type="button"
          disabled={disabled}
          onClick={() => !disabled && setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-haspopup="listbox"
          className={`flex w-full items-center justify-between gap-2 rounded-lg border text-left text-sm transition-colors ${
            compact ? 'px-2.5 py-1.5' : 'px-3 py-2'
          } ${
            disabled
              ? 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-500'
              : open
                ? 'border-sky-500 bg-white text-slate-900 ring-2 ring-sky-500/20 dark:border-sky-400 dark:bg-slate-900 dark:text-slate-100'
                : 'border-slate-300 bg-white text-slate-900 hover:border-slate-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-slate-600'
          }`}
        >
          <span className={`truncate ${!displayLabel ? 'text-slate-400 dark:text-slate-500' : ''}`}>
            {displayLabel || placeholder}
          </span>
          <span className="flex shrink-0 items-center gap-1">
            {isLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-500" />}
            {(selectedId || selectedFallbackName) && !disabled && (
              <span
                role="button"
                tabIndex={-1}
                aria-label="Clear selection"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(null);
                  setOpen(false);
                }}
                className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </span>
            )}
            <ChevronDown
              className={`h-4 w-4 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
            />
          </span>
        </button>
      </div>

      {open && !disabled && (
        <div
          role="listbox"
          className="absolute left-0 right-0 z-50 mt-1 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900"
        >
          <div className="border-b border-slate-100 p-2 dark:border-slate-800">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={lang === 'bn' ? 'বাংলা / English / কোড খুঁজুন...' : 'Search Bangla / English / Code...'}
                className="w-full rounded-md border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-2 top-2 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="max-h-56 overflow-y-auto py-1">
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                {emptyMessage}
              </div>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected =
                  opt.id === selectedId || opt.id === resolveCanonicalId(selectedId);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onSelect(opt);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors ${
                      isSelected
                        ? 'bg-sky-50 font-semibold text-sky-800 dark:bg-sky-900/40 dark:text-sky-200'
                        : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">
                        {lang === 'bn' ? opt.labelBn : opt.labelEn}
                      </div>
                      {(lang === 'bn' ? opt.labelEn : opt.labelBn) && (
                        <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {lang === 'bn' ? opt.labelEn : opt.labelBn}
                        </div>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {opt.unverified && (
                        <span className="border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-300">
                          {lang === 'bn' ? 'অযাচাইকৃত' : 'Unverified'}
                        </span>
                      )}
                      {opt.code && (
                        <span className="font-mono text-[10px] tabular-nums text-slate-400">
                          {opt.code}
                        </span>
                      )}
                      {isSelected && <Check className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};

function toOptions(nodes: LocationNode[]): ComboboxOption[] {
  return nodes.map((n) => ({
    id: n.id,
    labelBn: n.nameBn,
    labelEn: n.nameEn,
    code: n.officialCode || n.postcode,
    unverified: n.verificationStatus === 'unverified',
  }));
}

export const CascadingLocationSelector: React.FC<CascadingLocationSelectorProps> = ({
  value,
  onChange,
  locationDb,
  postcodes = [],
  lang,
  isLoading,
  loadError,
  allowManualFallback = true,
  allowAreaModeSwitch = true,
  disabled,
  compact,
  labelPrefix,
}) => {
  const uidPrefix = useMemo(() => `bdloc-${Math.random().toString(36).slice(2, 7)}`, []);
  const areaMode: AddressAreaMode = value.areaMode || 'rural';
  const isManual = value.addressSource === 'MANUAL';

  const canonDivId = resolveCanonicalId(value.divisionId);
  const canonDistId = resolveCanonicalId(value.districtId);
  const canonUpzId = resolveCanonicalId(value.upazilaId);
  const canonUniId = resolveCanonicalId(value.unionId);

  const divisionNodes = useMemo(() => getActiveDivisions(locationDb, lang), [locationDb, lang]);
  const districtNodes = useMemo(
    () => (canonDivId ? getDistrictsByDivision(locationDb, canonDivId, lang) : []),
    [locationDb, canonDivId, lang]
  );
  const upazilaNodes = useMemo(
    () => (canonDistId ? getUpazilasByDistrict(locationDb, canonDistId, lang) : []),
    [locationDb, canonDistId, lang]
  );
  const cityCorpNodes = useMemo(
    () => (canonDistId ? getCityCorporationsByDistrict(locationDb, canonDistId, lang) : []),
    [locationDb, canonDistId, lang]
  );
  const metroThanaNodes = useMemo(
    () =>
      value.cityCorporationId
        ? getMetroThanasByCityCorp(locationDb, value.cityCorporationId, lang)
        : [],
    [locationDb, value.cityCorporationId, lang]
  );
  const paurashavaNodes = useMemo(
    () =>
      canonDistId
        ? getPaurashavasByUpazilaOrDistrict(locationDb, canonUpzId, canonDistId, lang)
        : [],
    [locationDb, canonUpzId, canonDistId, lang]
  );
  const unionNodes = useMemo(() => {
    if (areaMode === 'city_corporation') {
      return [];
    }
    return canonUpzId ? getUnionsByUpazila(locationDb, canonUpzId, lang) : [];
  }, [locationDb, canonUpzId, areaMode, lang]);

  const wardNodes = useMemo(() => {
    if (areaMode === 'city_corporation') {
      const parent = value.metroThanaId || value.cityCorporationId || '';
      return parent ? getWardsByUrbanParent(locationDb, parent, lang) : [];
    }
    if (areaMode === 'paurashava') {
      return value.paurashavaId ? getWardsByUrbanParent(locationDb, value.paurashavaId, lang) : [];
    }
    return [];
  }, [locationDb, areaMode, value.metroThanaId, value.cityCorporationId, value.paurashavaId, lang]);

  const villageParentId = useMemo(() => {
    if (areaMode === 'city_corporation') {
      return value.wardId || value.metroThanaId || value.cityCorporationId || '';
    }
    if (areaMode === 'paurashava') {
      return value.wardId || value.paurashavaId || canonUniId || '';
    }
    return canonUniId || '';
  }, [areaMode, value.wardId, value.metroThanaId, value.cityCorporationId, value.paurashavaId, canonUniId]);

  const villageNodes = useMemo(() => {
    if (!villageParentId) return [];
    const exact = getVillagesByParent(locationDb, villageParentId, lang);
    if (exact.length > 0 || !canonUpzId || areaMode !== 'rural') return exact;
    return searchLocationNodes(
      locationDb.villages.filter((v) => v.upazilaId === canonUpzId),
      '',
      lang
    );
  }, [locationDb, villageParentId, canonUpzId, areaMode, lang]);

  const suggestedPostcodes = useMemo(
    () =>
      getPostcodesForSelection(postcodes, {
        districtId: canonDistId,
        upazilaId: canonUpzId,
        cityId: value.cityCorporationId || value.paurashavaId || value.metroThanaId,
      }),
    [postcodes, canonDistId, canonUpzId, value.cityCorporationId, value.paurashavaId, value.metroThanaId]
  );

  const emitChange = (partial: Partial<AddressSelection>) => {
    const next: AddressSelection = {
      ...value,
      ...partial,
    };
    next.fullAddress = formatFullBdAddress(next, lang);
    onChange(next);
  };

  const resetBelowDivision = {
    districtId: '',
    districtName: '',
    upazilaId: '',
    upazilaName: '',
    cityCorporationId: '',
    cityCorporationName: '',
    metroThanaId: '',
    metroThanaName: '',
    paurashavaId: '',
    paurashavaName: '',
    unionId: '',
    unionName: '',
    wardId: '',
    wardName: '',
    villageId: '',
    villageName: '',
    postcode: '',
  };

  const resetBelowDistrict = {
    upazilaId: '',
    upazilaName: '',
    cityCorporationId: '',
    cityCorporationName: '',
    metroThanaId: '',
    metroThanaName: '',
    paurashavaId: '',
    paurashavaName: '',
    unionId: '',
    unionName: '',
    wardId: '',
    wardName: '',
    villageId: '',
    villageName: '',
    postcode: '',
  };

  const resetBelowUpazila = {
    paurashavaId: '',
    paurashavaName: '',
    unionId: '',
    unionName: '',
    wardId: '',
    wardName: '',
    villageId: '',
    villageName: '',
    postcode: '',
  };

  const prefixText = labelPrefix ? `${labelPrefix} — ` : '';

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-700/80 dark:bg-slate-800/40">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2 dark:border-slate-700/80">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
          <Globe className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
          <span>
            {prefixText}
            {lang === 'bn' ? 'বাংলাদেশ (Bangladesh)' : 'Bangladesh (বাংলাদেশ)'}
          </span>
          {isLoading && (
            <span className="inline-flex items-center gap-1 text-[11px] font-normal text-sky-600 dark:text-sky-400">
              <Loader2 className="h-3 w-3 animate-spin" />
              {lang === 'bn' ? 'লোড হচ্ছে...' : 'Loading...'}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {allowAreaModeSwitch && !isManual && (
            <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
              {(
                [
                  { id: 'rural', bn: 'গ্রাম / ইউনিয়ন', en: 'Rural / Union' },
                  { id: 'paurashava', bn: 'পৌরসভা', en: 'Municipality' },
                  { id: 'city_corporation', bn: 'সিটি কর্পোরেশন', en: 'City Corp' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  disabled={disabled}
                  onClick={() =>
                    emitChange({
                      areaMode: m.id,
                      ...resetBelowDistrict,
                    })
                  }
                  className={`whitespace-nowrap rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                    areaMode === m.id
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  {lang === 'bn' ? m.bn : m.en}
                </button>
              ))}
            </div>
          )}

          {allowManualFallback && (
            <button
              type="button"
              disabled={disabled}
              onClick={() =>
                emitChange({
                  addressSource: isManual ? 'AUTOMATIC' : 'MANUAL',
                })
              }
              className={`whitespace-nowrap rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                isManual
                  ? 'border-amber-500 bg-amber-50 text-amber-800 dark:border-amber-600 dark:bg-amber-950/50 dark:text-amber-300'
                  : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              {isManual
                ? lang === 'bn'
                  ? 'অটোমেটিক তালিকা ব্যবহার করুন'
                  : 'Use Official Dropdowns'
                : lang === 'bn'
                  ? 'ম্যানুয়াল ঠিকানা (Fallback)'
                  : 'Manual Fallback'}
            </button>
          )}
        </div>
      </div>

      {loadError && (
        <div className="flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-300">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {isManual ? (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {lang === 'bn' ? 'বিভাগ (Division) *' : 'Division *'}
            </label>
            <input
              type="text"
              disabled={disabled}
              value={value.divisionName}
              onChange={(e) => emitChange({ divisionName: e.target.value })}
              placeholder={lang === 'bn' ? 'যেমন: ঢাকা' : 'e.g., Dhaka'}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {lang === 'bn' ? 'জেলা (District) *' : 'District *'}
            </label>
            <input
              type="text"
              disabled={disabled}
              value={value.districtName}
              onChange={(e) => emitChange({ districtName: e.target.value })}
              placeholder={lang === 'bn' ? 'যেমন: গাজীপুর' : 'e.g., Gazipur'}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {lang === 'bn' ? 'উপজেলা / সিটি কর্পোরেশন *' : 'Upazila / City Corp *'}
            </label>
            <input
              type="text"
              disabled={disabled}
              value={value.upazilaName || value.cityCorporationName || ''}
              onChange={(e) => emitChange({ upazilaName: e.target.value })}
              placeholder={lang === 'bn' ? 'যেমন: সাভার' : 'e.g., Savar'}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {lang === 'bn' ? 'ইউনিয়ন / পৌরসভা / ওয়ার্ড' : 'Union / Ward'}
            </label>
            <input
              type="text"
              disabled={disabled}
              value={value.unionName || value.wardName || ''}
              onChange={(e) => emitChange({ unionName: e.target.value })}
              placeholder={lang === 'bn' ? 'ইউনিয়ন বা ওয়ার্ড' : 'Union or Ward'}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {lang === 'bn' ? 'গ্রাম / মহল্লা / বাড়ি ও রোড নম্বর' : 'Village / House & Road Details'}
            </label>
            <input
              type="text"
              disabled={disabled}
              value={value.villageName}
              onChange={(e) => emitChange({ villageName: e.target.value })}
              placeholder={lang === 'bn' ? 'গ্রাম বা মহল্লার নাম লিখুন' : 'Enter village, mahalla, or street'}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            <SearchableLocationCombobox
              id={`${uidPrefix}-division`}
              label={lang === 'bn' ? 'বিভাগ (Division)' : 'Division'}
              placeholder={lang === 'bn' ? 'বিভাগ নির্বাচন করুন' : 'Select Division'}
              selectedId={canonDivId}
              selectedFallbackName={value.divisionName}
              options={toOptions(divisionNodes)}
              lang={lang}
              disabled={disabled}
              isLoading={isLoading}
              emptyMessage={lang === 'bn' ? 'কোনো বিভাগ পাওয়া যায়নি' : 'No divisions found'}
              required
              compact={compact}
              onSelect={(opt) =>
                emitChange({
                  divisionId: opt?.id || '',
                  divisionName: opt ? (lang === 'bn' ? opt.labelBn : opt.labelEn) : '',
                  ...resetBelowDivision,
                })
              }
            />

            <SearchableLocationCombobox
              id={`${uidPrefix}-district`}
              label={lang === 'bn' ? 'জেলা (District)' : 'District'}
              placeholder={
                canonDivId
                  ? lang === 'bn'
                    ? 'জেলা নির্বাচন করুন'
                    : 'Select District'
                  : lang === 'bn'
                    ? 'আগে বিভাগ নির্বাচন করুন'
                    : 'Select Division first'
              }
              selectedId={canonDistId}
              selectedFallbackName={value.districtName}
              options={toOptions(districtNodes)}
              lang={lang}
              disabled={disabled || !canonDivId}
              emptyMessage={lang === 'bn' ? 'কোনো জেলা পাওয়া যায়নি' : 'No districts available'}
              required
              compact={compact}
              onSelect={(opt) =>
                emitChange({
                  districtId: opt?.id || '',
                  districtName: opt ? (lang === 'bn' ? opt.labelBn : opt.labelEn) : '',
                  ...resetBelowDistrict,
                })
              }
            />

            {areaMode === 'city_corporation' ? (
              <>
                <SearchableLocationCombobox
                  id={`${uidPrefix}-citycorp`}
                  label={lang === 'bn' ? 'সিটি কর্পোরেশন (City Corp)' : 'City Corporation'}
                  placeholder={
                    !canonDistId
                      ? lang === 'bn'
                        ? 'আগে জেলা নির্বাচন করুন'
                        : 'Select District first'
                      : cityCorpNodes.length === 0
                        ? lang === 'bn'
                          ? 'এই জেলায় সিটি কর্পোরেশন নেই'
                          : 'No City Corp in this District'
                        : lang === 'bn'
                          ? 'সিটি কর্পোরেশন নির্বাচন করুন'
                          : 'Select City Corporation'
                  }
                  selectedId={value.cityCorporationId || ''}
                  selectedFallbackName={value.cityCorporationName}
                  options={toOptions(cityCorpNodes)}
                  lang={lang}
                  disabled={disabled || !canonDistId}
                  emptyMessage={
                    lang === 'bn'
                      ? 'এই জেলায় সিটি কর্পোরেশন নেই — গ্রাম/পৌরসভা নির্বাচন করুন'
                      : 'No City Corp here — switch to Rural or Municipality'
                  }
                  required
                  compact={compact}
                  onSelect={(opt) =>
                    emitChange({
                      cityCorporationId: opt?.id || '',
                      cityCorporationName: opt ? (lang === 'bn' ? opt.labelBn : opt.labelEn) : '',
                      metroThanaId: '',
                      metroThanaName: '',
                      wardId: '',
                      wardName: '',
                      villageId: '',
                      villageName: '',
                    })
                  }
                />

                <SearchableLocationCombobox
                  id={`${uidPrefix}-thana`}
                  label={lang === 'bn' ? 'মেট্রোপলিটন থানা (Metro Thana)' : 'Metropolitan Thana'}
                  placeholder={lang === 'bn' ? 'থানা নির্বাচন করুন' : 'Select Metro Thana'}
                  selectedId={value.metroThanaId || ''}
                  selectedFallbackName={value.metroThanaName}
                  options={toOptions(metroThanaNodes)}
                  lang={lang}
                  disabled={disabled || !value.cityCorporationId}
                  emptyMessage={lang === 'bn' ? 'থানা তালিকা পাওয়া যায়নি' : 'No metro thanas found'}
                  compact={compact}
                  onSelect={(opt) =>
                    emitChange({
                      metroThanaId: opt?.id || '',
                      metroThanaName: opt ? (lang === 'bn' ? opt.labelBn : opt.labelEn) : '',
                      wardId: '',
                      wardName: '',
                      villageId: '',
                      villageName: '',
                    })
                  }
                />

                <SearchableLocationCombobox
                  id={`${uidPrefix}-ward`}
                  label={lang === 'bn' ? 'ওয়ার্ড (Ward)' : 'Ward'}
                  placeholder={lang === 'bn' ? 'ওয়ার্ড নির্বাচন করুন' : 'Select Ward'}
                  selectedId={value.wardId || ''}
                  selectedFallbackName={value.wardName}
                  options={toOptions(wardNodes)}
                  lang={lang}
                  disabled={disabled || !value.cityCorporationId}
                  emptyMessage={lang === 'bn' ? 'এই এলাকায় ওয়ার্ড তথ্য নেই' : 'No ward records here'}
                  compact={compact}
                  onSelect={(opt) =>
                    emitChange({
                      wardId: opt?.id || '',
                      wardName: opt ? (lang === 'bn' ? opt.labelBn : opt.labelEn) : '',
                      villageId: '',
                      villageName: '',
                    })
                  }
                />
              </>
            ) : (
              <>
                <SearchableLocationCombobox
                  id={`${uidPrefix}-upazila`}
                  label={lang === 'bn' ? 'উপজেলা (Upazila)' : 'Upazila'}
                  placeholder={
                    canonDistId
                      ? lang === 'bn'
                        ? 'উপজেলা নির্বাচন করুন'
                        : 'Select Upazila'
                      : lang === 'bn'
                        ? 'আগে জেলা নির্বাচন করুন'
                        : 'Select District first'
                  }
                  selectedId={canonUpzId}
                  selectedFallbackName={value.upazilaName}
                  options={toOptions(upazilaNodes)}
                  lang={lang}
                  disabled={disabled || !canonDistId}
                  emptyMessage={lang === 'bn' ? 'কোনো উপজেলা পাওয়া যায়নি' : 'No upazilas available'}
                  required
                  compact={compact}
                  onSelect={(opt) =>
                    emitChange({
                      upazilaId: opt?.id || '',
                      upazilaName: opt ? (lang === 'bn' ? opt.labelBn : opt.labelEn) : '',
                      ...resetBelowUpazila,
                    })
                  }
                />

                {areaMode === 'paurashava' ? (
                  <>
                    <SearchableLocationCombobox
                      id={`${uidPrefix}-paurashava`}
                      label={lang === 'bn' ? 'পৌরসভা (Paurashava)' : 'Municipality (Paurashava)'}
                      placeholder={lang === 'bn' ? 'পৌরসভা নির্বাচন করুন' : 'Select Paurashava'}
                      selectedId={value.paurashavaId || ''}
                      selectedFallbackName={value.paurashavaName}
                      options={toOptions(paurashavaNodes)}
                      lang={lang}
                      disabled={disabled || !canonDistId}
                      emptyMessage={
                        lang === 'bn' ? 'এই উপজেলায় কোনো পৌরসভা নেই' : 'No Paurashava in this Upazila'
                      }
                      compact={compact}
                      onSelect={(opt) =>
                        emitChange({
                          paurashavaId: opt?.id || '',
                          paurashavaName: opt ? (lang === 'bn' ? opt.labelBn : opt.labelEn) : '',
                          wardId: '',
                          wardName: '',
                          villageId: '',
                          villageName: '',
                        })
                      }
                    />
                    <SearchableLocationCombobox
                      id={`${uidPrefix}-pau-ward`}
                      label={lang === 'bn' ? 'পৌর ওয়ার্ড (Ward)' : 'Municipal Ward'}
                      placeholder={lang === 'bn' ? 'ওয়ার্ড নির্বাচন করুন' : 'Select Ward'}
                      selectedId={value.wardId || ''}
                      selectedFallbackName={value.wardName}
                      options={toOptions(wardNodes)}
                      lang={lang}
                      disabled={disabled || !value.paurashavaId}
                      emptyMessage={
                        lang === 'bn' ? 'এই পৌরসভায় ওয়ার্ড রেকর্ড নেই' : 'No wards listed for this Paurashava'
                      }
                      compact={compact}
                      onSelect={(opt) =>
                        emitChange({
                          wardId: opt?.id || '',
                          wardName: opt ? (lang === 'bn' ? opt.labelBn : opt.labelEn) : '',
                          villageId: '',
                          villageName: '',
                        })
                      }
                    />
                  </>
                ) : (
                  <SearchableLocationCombobox
                    id={`${uidPrefix}-union`}
                    label={lang === 'bn' ? 'ইউনিয়ন (Union Parishad)' : 'Union Parishad'}
                    placeholder={
                      canonUpzId
                        ? lang === 'bn'
                          ? 'ইউনিয়ন নির্বাচন করুন'
                          : 'Select Union'
                        : lang === 'bn'
                          ? 'আগে উপজেলা নির্বাচন করুন'
                          : 'Select Upazila first'
                    }
                    selectedId={canonUniId}
                    selectedFallbackName={value.unionName}
                    options={toOptions(unionNodes)}
                    lang={lang}
                    disabled={disabled || !canonUpzId}
                    emptyMessage={lang === 'bn' ? 'এই উপজেলায় কোনো ইউনিয়ন নেই' : 'No unions found'}
                    compact={compact}
                    onSelect={(opt) =>
                      emitChange({
                        unionId: opt?.id || '',
                        unionName: opt ? (lang === 'bn' ? opt.labelBn : opt.labelEn) : '',
                        villageId: '',
                        villageName: '',
                      })
                    }
                  />
                )}
              </>
            )}

            <SearchableLocationCombobox
              id={`${uidPrefix}-village`}
              label={
                areaMode === 'rural'
                  ? lang === 'bn'
                    ? 'গ্রাম / এলাকা (Village)'
                    : 'Village / Locality'
                  : lang === 'bn'
                    ? 'মহল্লা / এলাকা (Area)'
                    : 'Neighborhood / Area'
              }
              placeholder={
                !villageParentId
                  ? lang === 'bn'
                    ? 'আগে ইউনিয়ন / ওয়ার্ড নির্বাচন করুন'
                    : 'Select Union / Ward first'
                  : villageNodes.length === 0
                    ? lang === 'bn'
                      ? 'তালিকায় গ্রাম নেই — নিচে লিখুন'
                      : 'No rows in dataset — type below'
                    : lang === 'bn'
                      ? 'গ্রাম / এলাকা নির্বাচন করুন'
                      : 'Select Village / Area'
              }
              selectedId={value.villageId || ''}
              selectedFallbackName={value.villageName}
              options={toOptions(villageNodes)}
              lang={lang}
              disabled={disabled || !villageParentId}
              emptyMessage={
                lang === 'bn'
                  ? 'এই ইউনিয়নে ওপেন-ডেটায় গ্রাম নেই — নিচের বক্সে গ্রামের নাম লিখুন'
                  : 'No open-data villages for this union — type village below'
              }
              compact={compact}
              onSelect={(opt) =>
                emitChange({
                  villageId: opt?.id || '',
                  villageName: opt ? (lang === 'bn' ? opt.labelBn : opt.labelEn) : '',
                })
              }
            />

            <div>
              <label
                htmlFor={`${uidPrefix}-custom-village`}
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                {lang === 'bn' ? 'নির্দিষ্ট গ্রাম / বাড়ি / রোড (ঐচ্ছিক)' : 'Specific Village / House / Road'}
              </label>
              <input
                id={`${uidPrefix}-custom-village`}
                type="text"
                disabled={disabled}
                value={value.villageId ? '' : value.villageName}
                onChange={(e) =>
                  emitChange({
                    villageId: '',
                    villageName: e.target.value,
                  })
                }
                placeholder={
                  value.villageId
                    ? value.villageName
                    : lang === 'bn'
                      ? 'তালিকায় না থাকলে গ্রাম বা রোড লিখুন'
                      : 'Type village/road if not in list'
                }
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <div className="flex items-center gap-2">
              <label
                htmlFor={`${uidPrefix}-postcode`}
                className="text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                {lang === 'bn' ? 'পোস্টকোড:' : 'Postcode:'}
              </label>
              <input
                id={`${uidPrefix}-postcode`}
                type="text"
                maxLength={10}
                disabled={disabled}
                value={value.postcode || ''}
                onChange={(e) => emitChange({ postcode: e.target.value })}
                placeholder="1000"
                className="w-24 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs tabular-nums text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>

            {suggestedPostcodes.length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                {suggestedPostcodes.slice(0, 5).map((pc) => (
                  <button
                    key={pc.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => emitChange({ postcode: pc.postcode })}
                    className={`rounded border px-1.5 py-0.5 font-mono text-[11px] tabular-nums transition-colors ${
                      value.postcode === pc.postcode
                        ? 'border-sky-600 bg-sky-600 text-white'
                        : 'border-slate-300 bg-white text-slate-600 hover:border-sky-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                    }`}
                    title={pc.post_office}
                  >
                    {pc.postcode} · {pc.post_office}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {(value.fullAddress || formatFullBdAddress(value, lang)) && (
        <div className="flex items-start gap-2 rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-200">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
          <span className="leading-relaxed">
            <strong className="font-semibold">
              {lang === 'bn' ? 'পূর্ণ ঠিকানা: ' : 'Full Address: '}
            </strong>
            {value.fullAddress || formatFullBdAddress(value, lang)}
          </span>
        </div>
      )}
    </div>
  );
};
