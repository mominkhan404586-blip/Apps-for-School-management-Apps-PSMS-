import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { BdLocationDatabase } from '../types';
import {
  applyLocationOverrides,
  exportLocationNodesCsv,
  formatFullBdAddress,
  getActiveDivisions,
  getCityCorporationsByDistrict,
  getDistrictsByDivision,
  getMetroThanasByCityCorp,
  getPaurashavasByUpazilaOrDistrict,
  getUnionsByUpazila,
  getUpazilasByDistrict,
  getVillagesByParent,
  getWardsByUrbanParent,
  hydrateAddressSelectionFromRecord,
  matchesLocationFilter,
  normalizePipelineLocationRecord,
  resolveAddressSelectionToCanonical,
  runClientLocationAudit,
  searchLocationNodes,
  type RawPipelineLocationRecord,
} from './bdLocationEngine';
import {
  chunkArray,
  createLocationBackupPayload,
  normalizeFirestoreSafeLocationId,
} from './firebaseLocationSync';
import { validateAddressHierarchy } from './schoolConfigAndAddress';

function loadOfficialDbFromPublic(): BdLocationDatabase {
  const dir = path.resolve(process.cwd(), 'public/data/bd-locations');
  const readList = (file: string) =>
    (JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')) as RawPipelineLocationRecord[]).map(
      normalizePipelineLocationRecord
    );
  return {
    divisions: readList('divisions.json'),
    districts: readList('districts.json'),
    upazilas: readList('upazilas.json'),
    unions: readList('unions.json'),
    cities: readList('cities.json'),
    wards: readList('wards.json'),
    villages: readList('villages.json'),
  };
}

test('Official Bangladesh location dataset satisfies BBS 2024 8 Divisions, 64 Districts, 495 Upazilas, and 12 City Corporations', () => {
  const db = loadOfficialDbFromPublic();
  const audit = runClientLocationAudit(db);

  assert.equal(audit.counts.divisions, 8);
  assert.equal(audit.counts.districts, 64);
  const verifiedUpazilas = db.upazilas.filter((u) => u.verificationStatus === 'verified').length;
  assert.equal(verifiedUpazilas, 495);
  assert.ok(audit.counts.upazilas >= 495);
  assert.equal(audit.counts.cityCorporations, 12);
  assert.equal(audit.counts.paurashavas, 308);
  assert.ok(audit.counts.metroThanas >= 50);
  assert.equal(audit.counts.wards, 290);
  assert.ok(audit.counts.unions >= 4538);
  assert.ok(audit.counts.villages >= 5000);

  // Zero integrity flaws
  assert.equal(audit.duplicateIds.length, 0);
  assert.equal(audit.duplicateOfficialCodes.length, 0);
  assert.equal(audit.orphanParents.length, 0);
  assert.equal(audit.encodingIssues.length, 0);
});

test('Cascading queries isolate children strictly by parent_id and separate Upazilas from Metro Thanas', () => {
  const db = loadOfficialDbFromPublic();
  const divisions = getActiveDivisions(db, 'en');
  assert.equal(divisions.length, 8);

  const dhakaDiv = divisions.find((d) => d.officialCode === 'BD30');
  assert.ok(dhakaDiv);

  const dhakaDistricts = getDistrictsByDivision(db, dhakaDiv.id, 'en');
  assert.equal(dhakaDistricts.length, 13);

  const dhakaDistrict = dhakaDistricts.find((d) => d.officialCode === 'BD3026');
  assert.ok(dhakaDistrict);

  // Dhaka district has 5 rural/administrative upazilas (Dhamrai, Dohar, Keraniganj, Nawabganj, Savar)
  const dhakaUpazilas = getUpazilasByDistrict(db, dhakaDistrict.id, 'en');
  assert.equal(dhakaUpazilas.length, 5);
  assert.equal(dhakaUpazilas.some((u) => /Thana/i.test(u.nameEn)), false);

  // Dhaka City Corporations & Metro Thanas stay in urban collection
  const dhakaCityCorps = getCityCorporationsByDistrict(db, dhakaDistrict.id, 'en');
  assert.equal(dhakaCityCorps.length, 2); // Dhaka North & Dhaka South
  const dncc = dhakaCityCorps.find((c) => c.nameEn.includes('North'));
  assert.ok(dncc);
  const dnccThanas = getMetroThanasByCityCorp(db, dncc.id, 'en');
  assert.ok(dnccThanas.length > 0);
  const adaborThana = dnccThanas.find((t) => t.nameEn.includes('Adabor'));
  assert.ok(adaborThana);
  const adaborWards = getWardsByUrbanParent(db, adaborThana.id, 'en');
  assert.ok(adaborWards.length > 0);

  // Rural Savar -> Unions -> Villages + Savar Paurashava
  const savar = dhakaUpazilas.find((u) => u.nameEn === 'Savar');
  assert.ok(savar);
  const savarUnions = getUnionsByUpazila(db, savar.id, 'en');
  assert.ok(savarUnions.length >= 10);
  const savarPaurashavas = getPaurashavasByUpazilaOrDistrict(db, savar.id, dhakaDistrict.id, 'en');
  assert.ok(savarPaurashavas.some((p) => p.nameEn.includes('Savar')));

  const unionWithVillages = savarUnions.find((u) => getVillagesByParent(db, u.id, 'en').length > 0);
  assert.ok(unionWithVillages);
});

test('Bilingual search, Urban/Rural validation, legacy bridging, and CSV export work reliably', () => {
  const db = loadOfficialDbFromPublic();

  const bnSearch = searchLocationNodes(db.districts, 'ময়মনসিংহ', 'bn');
  assert.ok(bnSearch.some((d) => d.officialCode === 'BD4561'));

  const enSearch = searchLocationNodes(db.upazilas, 'Boalkhali', 'en');
  assert.ok(enSearch.some((u) => u.nameEn === 'Boalkhali'));

  // Resolve legacy Dhaka Savar selection to canonical BBS P-code IDs
  const resolved = resolveAddressSelectionToCanonical(
    {
      addressSource: 'AUTOMATIC',
      divisionId: 'div-dhk',
      districtId: 'dist-dhk',
      upazilaId: 'upz-savar',
      unionId: '',
      villageId: '',
      divisionName: 'ঢাকা',
      districtName: 'ঢাকা',
      upazilaName: 'সাভার',
      unionName: '',
      villageName: '',
      fullAddress: '',
    },
    db
  );
  assert.equal(resolved.divisionId, 'div-bd30');
  assert.equal(resolved.districtId, 'dist-bd3026');
  assert.equal(resolved.upazilaId, 'upz-bd30260072');

  const validCanonical = validateAddressHierarchy(resolved, db);
  assert.equal(validCanonical.valid, true);

  // Reject cross-district tampering
  const tampered = validateAddressHierarchy(
    {
      ...resolved,
      districtId: 'dist-bd2015', // Chattogram inside Dhaka division
    },
    db
  );
  assert.equal(tampered.valid, false);

  // Format urban address cleanly
  const formattedUrban = formatFullBdAddress(
    {
      addressSource: 'AUTOMATIC',
      areaMode: 'city_corporation',
      divisionId: 'div-bd30',
      districtId: 'dist-bd3026',
      upazilaId: '',
      unionId: '',
      villageId: '',
      cityCorporationId: 'city-cc-bd30262500',
      cityCorporationName: 'ঢাকা উত্তর সিটি কর্পোরেশন',
      metroThanaId: 'city-thana-bd30260002',
      metroThanaName: 'Adabor Thana',
      wardId: 'ward-bd30260243',
      wardName: 'Adabor - Ward No-43',
      postcode: '1207',
      divisionName: 'ঢাকা',
      districtName: 'ঢাকা',
      upazilaName: '',
      unionName: '',
      villageName: 'শেখেরটেক',
      fullAddress: '',
    },
    'bn'
  );
  assert.ok(formattedUrban.includes('ঢাকা উত্তর সিটি কর্পোরেশন'));
  assert.ok(formattedUrban.includes('পোস্টকোড: 1207'));

  const csv = exportLocationNodesCsv(db.divisions);
  assert.ok(csv.includes('BD10'));
  assert.ok(csv.includes('বরিশাল'));
});

test('Hydration, bilingual filter matching, overrides, and Firestore chunk/backup helpers work accurately', () => {
  const db = loadOfficialDbFromPublic();

  const hydrated = hydrateAddressSelectionFromRecord(db, {
    addressSource: 'AUTOMATIC',
    divisionId: 'div-dhk',
    districtName: 'Dhaka',
    upazilaName: 'সাভার',
  });
  assert.equal(hydrated.divisionId, 'div-bd30');
  assert.equal(hydrated.districtId, 'dist-bd3026');
  assert.equal(hydrated.upazilaId, 'upz-bd30260072');

  // Matches canonical ID filter against Bangla name or legacy ID stored on older school records
  assert.equal(matchesLocationFilter('div-bd30', 'ঢাকা', undefined, db.divisions), true);
  assert.equal(matchesLocationFilter('div-bd30', 'Dhaka', 'div-dhk', db.divisions), true);
  assert.equal(matchesLocationFilter('div-bd20', 'ঢাকা', 'div-dhk', db.divisions), false);

  // Override merging adds exceptional node and toggles active flag safely
  const overridden = applyLocationOverrides(db, [
    {
      level: 'villages',
      action: 'upsert',
      updatedAt: '2026-12-09T00:00:00.000Z',
      updatedBy: 'Super Admin',
      node: {
        id: 'vil-custom-test-1',
        parentId: 'uni-bd302600720010',
        nameBn: 'বিশেষ পরীক্ষামূলক গ্রাম',
        nameEn: 'Special Test Village',
        isActive: true,
        verificationStatus: 'unverified',
      },
    },
  ]);
  assert.ok(overridden.villages.some((v) => v.id === 'vil-custom-test-1'));

  // Firestore chunking, doc ID normalization, and JSON backup payload
  const batches = chunkArray(Array.from({ length: 850 }, (_, i) => i), 400);
  assert.equal(batches.length, 3);
  assert.equal(batches[2].length, 50);
  assert.equal(normalizeFirestoreSafeLocationId('bad/id:with spaces'), 'bad-id-with-spaces');

  const backup = createLocationBackupPayload(db, null);
  assert.equal(backup.counts.divisions, 8);
  assert.ok(backup.counts.upazilas >= 495);
  assert.equal(
    db.upazilas.filter((u) => u.verificationStatus === 'verified').length,
    495
  );
});

