import { NextResponse } from 'next/server';
import { getDbPool } from '@/lib/server-db';
import { invalidateDirectoryCache } from '@/lib/directory-cache';
import { invalidateStatsCache } from '@/lib/stats-cache';
import { invalidateBeneficiariesCache } from '@/lib/beneficiaries-cache';
import {
  canonicalizeDavSurMunicipality,
  resolveDistrictForMunicipality,
} from '@/lib/beneficiaries-utils';
import { extractExactCoordsFromAddressOrUrl } from '@/lib/plus-code';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { requireAdminSession } from '@/lib/security/admin-auth';
import {
  parseSafeJsonBody,
  sanitizeEnum,
  sanitizeString,
  sanitizeOptionalString,
  sanitizeIsoDate,
  sanitizeNumber,
  handleApiError,
} from '@/lib/security/sanitize';

export const dynamic = 'force-dynamic';

const ALLOWED_FILE_TYPES = [
  'ASSESSMENT_CENTERS',
  'TRAINING_COMPENDIUM',
  'PRACTITIONERS',
  'BENEFICIARIES_BY_BARANGAY',
  'CBTVET_CENTERS',
] as const;

const MAX_IMPORT_ROWS = 3000;

function safeImportDate(raw: unknown, fallback: string | null): string | null {
  if (raw === undefined || raw === null || raw === '') return fallback;
  try {
    return sanitizeIsoDate(String(raw), 'Import date', false) || fallback;
  } catch {
    return fallback;
  }
}

function safeImportCoord(raw: unknown, min: number, max: number): number | null {
  if (raw === undefined || raw === null || raw === '') return null;
  try {
    return sanitizeNumber(raw, { min, max });
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'bulkImport',
    'admin-import'
  );
  if (blocked) return blocked;

  const { actor, unauthorized } = await requireAdminSession();
  if (unauthorized) return unauthorized;

  const pool = getDbPool();
  const client = await pool.connect();

  try {
    const body = await parseSafeJsonBody(request, 8 * 1024 * 1024);
    const fileType = sanitizeEnum(
      body.fileType,
      ALLOWED_FILE_TYPES,
      undefined,
      'Import fileType'
    );
    const rawData = body.data;

    if (!rawData || !Array.isArray(rawData) || rawData.length === 0) {
      return NextResponse.json(
        { success: false, error: 'No readable data rows found to import.' },
        { status: 400, headers: rateHeaders }
      );
    }

    if (rawData.length > MAX_IMPORT_ROWS) {
      return NextResponse.json(
        {
          success: false,
          error: `Batch exceeds maximum of ${MAX_IMPORT_ROWS} rows per import.`,
        },
        { status: 400, headers: rateHeaders }
      );
    }

    const data = rawData.filter((row): row is Record<string, any> => Boolean(row && typeof row === 'object' && !Array.isArray(row)));

    await client.query('BEGIN');
    let importedCount = 0;

    if (fileType === 'BENEFICIARIES_BY_BARANGAY') {
      const importMode = body.importMode === 'upsert' ? 'upsert' : 'replace';
      const replaceExisting = importMode === 'replace' && body.replaceExisting !== false;

      const deduped = new Map<
        string,
        {
          sourceNo: number | null;
          municipality: string;
          district: '1st' | '2nd';
          barangay: string;
          beneficiariesTrained: number;
        }
      >();

      data.forEach((d, idx) => {
        const rawMuni = sanitizeString(d.municipality || '', 120, 'Municipality');
        const barangay = sanitizeString(d.barangay || '', 160, 'Barangay');
        if (!rawMuni || !barangay) return;

        const municipality = canonicalizeDavSurMunicipality(rawMuni);
        const district =
          d.district === '1st' || d.district === '2nd'
            ? d.district
            : resolveDistrictForMunicipality(municipality);

        let count = 0;
        if (d.beneficiaries_trained !== undefined && d.beneficiaries_trained !== null && d.beneficiaries_trained !== '') {
          count = Math.round(
            sanitizeNumber(d.beneficiaries_trained, { min: 0, max: 1000000 })
          );
        }

        const sourceNo =
          d.source_no !== undefined && d.source_no !== null && d.source_no !== ''
            ? Math.round(sanitizeNumber(d.source_no, { min: 0, max: 1000000 }))
            : idx + 1;

        const key = `${municipality.toLowerCase()}::${barangay.toLowerCase()}`;
        deduped.set(key, {
          sourceNo,
          municipality,
          district,
          barangay,
          beneficiariesTrained: count,
        });
      });

      const cleanRows = Array.from(deduped.values());
      if (cleanRows.length === 0) {
        await client.query('ROLLBACK');
        return NextResponse.json(
          { success: false, error: 'No valid barangay beneficiary rows found to import.' },
          { status: 400, headers: rateHeaders }
        );
      }

      if (replaceExisting) {
        await client.query('DELETE FROM barangay_beneficiaries');
      }

      const bRes = await client.query(
        `INSERT INTO barangay_beneficiaries (
          source_no, municipality, congressional_district, barangay, beneficiaries_trained, updated_by, updated_at
        )
        SELECT
          u.source_no, u.municipality, u.district, u.barangay, u.cnt, $6, NOW()
        FROM unnest(
          $1::int[], $2::text[], $3::text[], $4::text[], $5::int[]
        ) AS u(source_no, municipality, district, barangay, cnt)
        ON CONFLICT (municipality, barangay) DO UPDATE SET
          source_no = EXCLUDED.source_no,
          congressional_district = EXCLUDED.congressional_district,
          beneficiaries_trained = EXCLUDED.beneficiaries_trained,
          updated_by = EXCLUDED.updated_by,
          updated_at = NOW()
        RETURNING id`,
        [
          cleanRows.map((r) => r.sourceNo),
          cleanRows.map((r) => r.municipality),
          cleanRows.map((r) => r.district),
          cleanRows.map((r) => r.barangay),
          cleanRows.map((r) => r.beneficiariesTrained),
          actor || 'admin',
        ]
      );
      importedCount = bRes.rowCount || cleanRows.length;

      await client.query(
        `INSERT INTO audit_logs (actor_user_id, action, target_table, metadata)
         VALUES ($1, $2, $3, $4)`,
        [
          actor,
          'BENEFICIARIES_BULK_IMPORT',
          'barangay_beneficiaries',
          JSON.stringify({
            fileType,
            importMode,
            replaceExisting,
            importedCount,
            totalRows: data.length,
          }),
        ]
      );

      await client.query('COMMIT');
      invalidateBeneficiariesCache();
      invalidateStatsCache();

      return NextResponse.json(
        {
          success: true,
          importedCount,
          totalRows: data.length,
        },
        { headers: rateHeaders }
      );
    }

    if (fileType === 'CBTVET_CENTERS') {
      const importMode = body.importMode === 'replace' ? 'replace' : 'upsert';
      const replaceExisting = importMode === 'replace' && body.replaceExisting !== false;

      const deduped = new Map<
        string,
        {
          name: string;
          category: string;
          municipality: string | null;
          address: string;
          contactNumber: string | null;
          focalPerson: string | null;
          mapsUrl: string | null;
          latitude: number | null;
          longitude: number | null;
        }
      >();

      data.forEach((d) => {
        const name = sanitizeString(d.name || '', 200, 'CBTVET Center Name');
        if (!name) return;
        const category = sanitizeString(d.category || 'Municipality', 80, 'Category');
        const address = sanitizeString(d.address || 'Davao del Sur', 400, 'Address');
        const rawMuni = sanitizeOptionalString(d.municipality, 120);
        const municipality = rawMuni ? canonicalizeDavSurMunicipality(rawMuni) : null;
        const contactNumber = sanitizeOptionalString(d.contact_number, 64);
        const focalPerson = sanitizeOptionalString(d.focal_person, 160);
        const rawMaps = sanitizeOptionalString(d.maps_url, 500);
        const mapsUrl = rawMaps && /^https?:\/\//i.test(rawMaps) ? rawMaps : null;
        const explicitLat = safeImportCoord(d.latitude, 4, 21.5);
        const explicitLng = safeImportCoord(d.longitude, 116, 127.5);
        const decoded =
          explicitLat === null || explicitLng === null
            ? extractExactCoordsFromAddressOrUrl(address, municipality, mapsUrl)
            : null;

        deduped.set(name.toLowerCase(), {
          name,
          category,
          municipality,
          address,
          contactNumber,
          focalPerson,
          mapsUrl,
          latitude: explicitLat ?? decoded?.latitude ?? null,
          longitude: explicitLng ?? decoded?.longitude ?? null,
        });
      });

      const cleanRows = Array.from(deduped.values());
      if (cleanRows.length === 0) {
        await client.query('ROLLBACK');
        return NextResponse.json(
          { success: false, error: 'No valid CBTVET center rows found to import.' },
          { status: 400, headers: rateHeaders }
        );
      }

      if (replaceExisting) {
        await client.query('DELETE FROM cbtvet_centers');
      }

      const cRes = await client.query(
        `INSERT INTO cbtvet_centers (
           name, category, municipality, address, contact_number, focal_person, maps_url, latitude, longitude, updated_by, updated_at
         )
         SELECT
           u.name, u.category, u.municipality, u.address, u.contact_number, u.focal_person, u.maps_url, u.latitude, u.longitude, $10, NOW()
         FROM unnest(
           $1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::numeric[], $9::numeric[]
         ) AS u(name, category, municipality, address, contact_number, focal_person, maps_url, latitude, longitude)
         ON CONFLICT (name) DO UPDATE SET
           category = EXCLUDED.category,
           municipality = EXCLUDED.municipality,
           address = EXCLUDED.address,
           contact_number = EXCLUDED.contact_number,
           focal_person = EXCLUDED.focal_person,
           maps_url = COALESCE(EXCLUDED.maps_url, cbtvet_centers.maps_url),
           latitude = COALESCE(EXCLUDED.latitude, cbtvet_centers.latitude),
           longitude = COALESCE(EXCLUDED.longitude, cbtvet_centers.longitude),
           updated_by = EXCLUDED.updated_by,
           updated_at = NOW()
         RETURNING id`,
        [
          cleanRows.map((r) => r.name),
          cleanRows.map((r) => r.category),
          cleanRows.map((r) => r.municipality),
          cleanRows.map((r) => r.address),
          cleanRows.map((r) => r.contactNumber),
          cleanRows.map((r) => r.focalPerson),
          cleanRows.map((r) => r.mapsUrl),
          cleanRows.map((r) => r.latitude),
          cleanRows.map((r) => r.longitude),
          actor || 'admin',
        ]
      );
      importedCount = cRes.rowCount || cleanRows.length;

      await client.query(
        `INSERT INTO audit_logs (actor_user_id, action, target_table, metadata)
         VALUES ($1, $2, $3, $4)`,
        [
          actor,
          'CBTVET_BULK_IMPORT',
          'cbtvet_centers',
          JSON.stringify({
            fileType,
            importMode,
            replaceExisting,
            importedCount,
            totalRows: data.length,
          }),
        ]
      );

      await client.query('COMMIT');
      invalidateDirectoryCache();

      return NextResponse.json(
        {
          success: true,
          importedCount,
          totalRows: data.length,
        },
        { headers: rateHeaders }
      );
    }

    // 1. Sector resolution
    const uniqueSectorNames = Array.from(
      new Set(
        data
          .map((d) => sanitizeString(d.sector || 'General TVET', 160, 'Sector'))
          .filter(Boolean)
      )
    );

    const sectorMap = new Map<string, string>();
    if (uniqueSectorNames.length > 0) {
      const secUpsert = await client.query(
        `INSERT INTO sectors (name)
         SELECT unnest($1::text[])
         ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
         RETURNING id, LOWER(name) AS key`,
        [uniqueSectorNames]
      );
      secUpsert.rows.forEach((r) => sectorMap.set(r.key, r.id));

      const secFetch = await client.query(
        `SELECT id, LOWER(name) AS key FROM sectors WHERE LOWER(name) = ANY($1)`,
        [uniqueSectorNames.map((s) => s.toLowerCase())]
      );
      secFetch.rows.forEach((r) => sectorMap.set(r.key, r.id));
    }

    const defaultSectorId = sectorMap.values().next().value;

    // 2. Qualification resolution
    const qualPairs: { sectorId: string; title: string; key: string }[] = [];
    const qualMap = new Map<string, string>();

    data.forEach((d) => {
      const sName = sanitizeString(d.sector || 'General TVET', 160).toLowerCase();
      const sId = sectorMap.get(sName) || defaultSectorId;
      const qTitle = sanitizeString(
        d.qualification_title || d.course_name || 'Standard TVET Qualification',
        250
      );
      const key = `${sId}_${qTitle.toLowerCase()}`;
      if (sId && qTitle && !qualPairs.some((p) => p.key === key)) {
        qualPairs.push({ sectorId: sId, title: qTitle, key });
      }
    });

    if (qualPairs.length > 0) {
      const sIds = qualPairs.map((p) => p.sectorId);
      const qTitles = qualPairs.map((p) => p.title);

      const qUpsert = await client.query(
        `INSERT INTO qualifications (sector_id, title)
         SELECT u.sec_id, u.ttl
         FROM unnest($1::uuid[], $2::text[]) AS u(sec_id, ttl)
         ON CONFLICT (sector_id, title) DO UPDATE SET title = EXCLUDED.title
         RETURNING id, sector_id, LOWER(title) AS title_key`,
        [sIds, qTitles]
      );
      qUpsert.rows.forEach((r) => qualMap.set(`${r.sector_id}_${r.title_key}`, r.id));

      const qFetch = await client.query(
        `SELECT id, sector_id, LOWER(title) AS title_key FROM qualifications
         WHERE sector_id = ANY($1)`,
        [Array.from(new Set(sIds))]
      );
      qFetch.rows.forEach((r) => qualMap.set(`${r.sector_id}_${r.title_key}`, r.id));
    }

    const todayIso = new Date().toISOString().split('T')[0];
    const threeYearsIso = new Date(Date.now() + 3 * 365 * 86400000)
      .toISOString()
      .split('T')[0];

    // 3. Module-specific parameterized bulk upserts
    if (fileType === 'ASSESSMENT_CENTERS') {
      const instNames: string[] = [];
      const instAddresses: string[] = [];
      const instRegions: string[] = [];
      const instProvinces: string[] = [];
      const instTels: (string | null)[] = [];
      const instManagers: (string | null)[] = [];
      const instLons: (number | null)[] = [];
      const instLats: (number | null)[] = [];
      const instReviews: boolean[] = [];

      const seenInst = new Set<string>();

      data.forEach((d) => {
        const name = sanitizeString(d.name, 250);
        if (!name || seenInst.has(name.toLowerCase())) return;
        seenInst.add(name.toLowerCase());

        instNames.push(name);
        instAddresses.push(sanitizeString(d.address || 'Davao del Sur', 400));
        instRegions.push(sanitizeString(d.region || 'Region XI - Davao', 120));
        instProvinces.push(sanitizeString(d.province || 'Davao del Sur', 120));
        instTels.push(sanitizeOptionalString(d.telephone, 64));
        instManagers.push(sanitizeOptionalString(d.center_manager, 160));
        instLons.push(safeImportCoord(d.longitude, -180, 180));
        instLats.push(safeImportCoord(d.latitude, -90, 90));
        instReviews.push(Boolean(d.geocoord_needs_review));
      });

      const instMap = new Map<string, string>();

      if (instNames.length > 0) {
        const instUpsert = await client.query(
          `INSERT INTO institutions (
            name, address, region, province, telephone, center_manager, longitude, latitude, geocoord_needs_review, is_assessment_center
          )
          SELECT 
            u.name, u.address, u.region, u.province, u.telephone, u.center_manager, u.longitude, u.latitude, u.geocoord_needs_review, TRUE
          FROM unnest(
            $1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::numeric[], $8::numeric[], $9::boolean[]
          ) AS u(name, address, region, province, telephone, center_manager, longitude, latitude, geocoord_needs_review)
          ON CONFLICT (name, address) DO UPDATE SET
            is_assessment_center = TRUE,
            telephone = COALESCE(EXCLUDED.telephone, institutions.telephone),
            center_manager = COALESCE(EXCLUDED.center_manager, institutions.center_manager),
            longitude = COALESCE(EXCLUDED.longitude, institutions.longitude),
            latitude = COALESCE(EXCLUDED.latitude, institutions.latitude),
            geocoord_needs_review = COALESCE(EXCLUDED.geocoord_needs_review, institutions.geocoord_needs_review)
          RETURNING id, LOWER(name) AS name_key`,
          [
            instNames,
            instAddresses,
            instRegions,
            instProvinces,
            instTels,
            instManagers,
            instLons,
            instLats,
            instReviews,
          ]
        );
        instUpsert.rows.forEach((r) => instMap.set(r.name_key, r.id));

        const existingInst = await client.query(
          `SELECT id, LOWER(name) AS name_key FROM institutions WHERE LOWER(name) = ANY($1)`,
          [instNames.map((n) => n.toLowerCase())]
        );
        existingInst.rows.forEach((r) => instMap.set(r.name_key, r.id));
      }

      const accredInstIds: string[] = [];
      const accredQualIds: string[] = [];
      const accredNumbers: string[] = [];
      const accredDates: string[] = [];
      const accredValids: string[] = [];

      data.forEach((d, idx) => {
        const nameKey = sanitizeString(d.name, 250).toLowerCase();
        const instId = instMap.get(nameKey);
        const sName = sanitizeString(d.sector || 'General TVET', 160).toLowerCase();
        const sId = sectorMap.get(sName) || defaultSectorId;
        const qTitle = sanitizeString(
          d.qualification_title || 'Standard TVET Qualification',
          250
        ).toLowerCase();
        const qualId = qualMap.get(`${sId}_${qTitle}`) || qualMap.values().next().value;

        if (instId && qualId) {
          accredInstIds.push(instId);
          accredQualIds.push(qualId);
          accredNumbers.push(
            sanitizeString(d.accreditation_number || `AC-${Date.now()}-${idx}`, 120)
          );
          accredDates.push(safeImportDate(d.date_accredited, todayIso)!);
          accredValids.push(safeImportDate(d.valid_until, threeYearsIso)!);
        }
      });

      if (accredInstIds.length > 0) {
        const accRes = await client.query(
          `INSERT INTO assessment_center_accreditations (
            institution_id, qualification_id, accreditation_number, date_accredited, valid_until
          )
          SELECT 
            u.inst_id, u.qual_id, u.accred_no, u.dt_accred::date, u.dt_valid::date
          FROM unnest(
            $1::uuid[], $2::uuid[], $3::text[], $4::text[], $5::text[]
          ) AS u(inst_id, qual_id, accred_no, dt_accred, dt_valid)
          ON CONFLICT (accreditation_number) DO UPDATE SET
            institution_id = EXCLUDED.institution_id,
            qualification_id = EXCLUDED.qualification_id,
            date_accredited = EXCLUDED.date_accredited,
            valid_until = EXCLUDED.valid_until
          RETURNING id`,
          [accredInstIds, accredQualIds, accredNumbers, accredDates, accredValids]
        );
        importedCount = accRes.rowCount || accredInstIds.length;
      }
    } else if (fileType === 'TRAINING_COMPENDIUM') {
      const instNames: string[] = [];
      const instAddresses: string[] = [];
      const instRegions: string[] = [];
      const instProvinces: string[] = [];
      const instDistricts: string[] = [];
      const instTypes: string[] = [];
      const instClasses: string[] = [];
      const instTels: (string | null)[] = [];

      const seenInst = new Set<string>();

      data.forEach((d) => {
        const name = sanitizeString(
          d.institution_name || 'Davao del Sur TVET Provider',
          250
        );
        if (!name || seenInst.has(name.toLowerCase())) return;
        seenInst.add(name.toLowerCase());

        instNames.push(name);
        instAddresses.push(sanitizeString(d.address || 'Davao del Sur', 400));
        instRegions.push(sanitizeString(d.region || 'Region XI - Davao', 120));
        instProvinces.push(sanitizeString(d.province || 'Davao del Sur', 120));
        instDistricts.push(sanitizeString(d.congressional_district || 'I', 64));
        instTypes.push(sanitizeString(d.institution_type || 'Private', 64));
        instClasses.push(sanitizeString(d.classification || 'TVIs', 64));
        instTels.push(sanitizeOptionalString(d.telephone, 64));
      });

      const instMap = new Map<string, string>();

      if (instNames.length > 0) {
        const instUpsert = await client.query(
          `INSERT INTO institutions (
            name, address, region, province, congressional_district, institution_type, classification, telephone, is_training_center
          )
          SELECT 
            u.name, u.address, u.region, u.province, u.district, u.itype, u.iclass, u.telephone, TRUE
          FROM unnest(
            $1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::text[]
          ) AS u(name, address, region, province, district, itype, iclass, telephone)
          ON CONFLICT (name, address) DO UPDATE SET
            is_training_center = TRUE,
            congressional_district = COALESCE(EXCLUDED.congressional_district, institutions.congressional_district),
            institution_type = COALESCE(EXCLUDED.institution_type, institutions.institution_type),
            classification = COALESCE(EXCLUDED.classification, institutions.classification),
            telephone = COALESCE(EXCLUDED.telephone, institutions.telephone)
          RETURNING id, LOWER(name) AS name_key`,
          [
            instNames,
            instAddresses,
            instRegions,
            instProvinces,
            instDistricts,
            instTypes,
            instClasses,
            instTels,
          ]
        );
        instUpsert.rows.forEach((r) => instMap.set(r.name_key, r.id));

        const existingInst = await client.query(
          `SELECT id, LOWER(name) AS name_key FROM institutions WHERE LOWER(name) = ANY($1)`,
          [instNames.map((n) => n.toLowerCase())]
        );
        existingInst.rows.forEach((r) => instMap.set(r.name_key, r.id));
      }

      const progInstIds: string[] = [];
      const progSectorIds: string[] = [];
      const progCourses: string[] = [];
      const progDurations: string[] = [];
      const progRegNos: string[] = [];
      const progDates: (string | null)[] = [];
      const progStatuses: string[] = [];

      data.forEach((d, idx) => {
        const nameKey = sanitizeString(
          d.institution_name || 'Davao del Sur TVET Provider',
          250
        ).toLowerCase();
        const instId = instMap.get(nameKey) || instMap.values().next().value;
        const sName = sanitizeString(d.sector || 'General TVET', 160).toLowerCase();
        const sId = sectorMap.get(sName) || defaultSectorId;

        if (instId && sId) {
          progInstIds.push(instId);
          progSectorIds.push(sId);
          progCourses.push(sanitizeString(d.course_name || 'TVET Course', 250));
          progDurations.push(
            sanitizeString(d.duration || 'Hours specified in WTR', 120)
          );
          progRegNos.push(
            sanitizeString(d.program_reg_no || `WTR-${Date.now()}-${idx}`, 120)
          );
          progDates.push(safeImportDate(d.date_issued, null));
          progStatuses.push(sanitizeString(d.status || 'WTR', 64));
        }
      });

      if (progInstIds.length > 0) {
        const pRes = await client.query(
          `INSERT INTO training_programs (
            institution_id, sector_id, course_name, duration, program_reg_no, date_issued, status
          )
          SELECT 
            u.inst_id, u.sec_id, u.course, u.dur, u.reg_no, NULLIF(u.dt_issued, '')::date, u.status
          FROM unnest(
            $1::uuid[], $2::uuid[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[]
          ) AS u(inst_id, sec_id, course, dur, reg_no, dt_issued, status)
          RETURNING id`,
          [
            progInstIds,
            progSectorIds,
            progCourses,
            progDurations,
            progRegNos,
            progDates,
            progStatuses,
          ]
        );
        importedCount = pRes.rowCount || progInstIds.length;
      }
    } else if (fileType === 'PRACTITIONERS') {
      const pracNames: string[] = [];
      const pracAddresses: (string | null)[] = [];
      const pracSexes: (string | null)[] = [];
      const pracDobs: (string | null)[] = [];
      const pracEducs: (string | null)[] = [];
      const pracDesigs: string[] = [];
      const pracComps: (string | null)[] = [];
      const pracAssessors: boolean[] = [];
      const pracTrainers: boolean[] = [];

      const seenPrac = new Set<string>();

      data.forEach((d) => {
        const name = sanitizeString(d.full_name, 200);
        if (!name || seenPrac.has(name.toLowerCase())) return;
        seenPrac.add(name.toLowerCase());

        pracNames.push(name);
        pracAddresses.push(sanitizeOptionalString(d.home_address, 400));
        pracSexes.push(d.sex === 'Male' || d.sex === 'Female' ? d.sex : null);
        pracDobs.push(safeImportDate(d.date_of_birth, null));
        pracEducs.push(sanitizeOptionalString(d.educational_attainment, 160));
        pracDesigs.push(
          sanitizeString(
            d.present_designation || 'Accredited Competency Assessor',
            160
          )
        );
        pracComps.push(sanitizeOptionalString(d.company_name, 250));
        pracAssessors.push(Boolean(d.is_assessor !== false));
        pracTrainers.push(Boolean(d.is_trainer));
      });

      const pracMap = new Map<string, string>();

      if (pracNames.length > 0) {
        const existingPrac = await client.query(
          `SELECT id, LOWER(full_name) AS name_key FROM practitioners WHERE LOWER(full_name) = ANY($1)`,
          [pracNames.map((n) => n.toLowerCase())]
        );
        existingPrac.rows.forEach((r) => pracMap.set(r.name_key, r.id));

        const newPracIndices = pracNames
          .map((n, i) => (!pracMap.has(n.toLowerCase()) ? i : -1))
          .filter((i) => i !== -1);
        if (newPracIndices.length > 0) {
          const insertPrac = await client.query(
            `INSERT INTO practitioners (
              full_name, home_address, sex, date_of_birth, educational_attainment,
              present_designation, company_name, is_assessor, is_trainer
            )
            SELECT 
              u.name, u.address, u.sex, NULLIF(u.dob, '')::date, u.educ, u.desig, u.company, u.is_assessor, u.is_trainer
            FROM unnest(
              $1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::boolean[], $9::boolean[]
            ) AS u(name, address, sex, dob, educ, desig, company, is_assessor, is_trainer)
            RETURNING id, LOWER(full_name) AS name_key`,
            [
              newPracIndices.map((i) => pracNames[i]),
              newPracIndices.map((i) => pracAddresses[i]),
              newPracIndices.map((i) => pracSexes[i]),
              newPracIndices.map((i) => pracDobs[i]),
              newPracIndices.map((i) => pracEducs[i]),
              newPracIndices.map((i) => pracDesigs[i]),
              newPracIndices.map((i) => pracComps[i]),
              newPracIndices.map((i) => pracAssessors[i]),
              newPracIndices.map((i) => pracTrainers[i]),
            ]
          );
          insertPrac.rows.forEach((r) => pracMap.set(r.name_key, r.id));
        }
      }

      const pAccredPracIds: string[] = [];
      const pAccredQualIds: string[] = [];
      const pAccredNos: string[] = [];
      const pAccredDates: string[] = [];
      const pAccredValids: string[] = [];

      data.forEach((d, idx) => {
        const nameKey = sanitizeString(d.full_name, 200).toLowerCase();
        const pracId = pracMap.get(nameKey);
        const sName = sanitizeString(d.sector || 'General TVET', 160).toLowerCase();
        const sId = sectorMap.get(sName) || defaultSectorId;
        const qTitle = sanitizeString(
          d.qualification_title || 'TVET Competency',
          250
        ).toLowerCase();
        const qualId = qualMap.get(`${sId}_${qTitle}`) || qualMap.values().next().value;

        if (pracId && qualId) {
          pAccredPracIds.push(pracId);
          pAccredQualIds.push(qualId);
          pAccredNos.push(
            sanitizeString(d.accreditation_number || `CA-${Date.now()}-${idx}`, 120)
          );
          pAccredDates.push(safeImportDate(d.date_accredited, todayIso)!);
          pAccredValids.push(safeImportDate(d.valid_until, threeYearsIso)!);
        }
      });

      if (pAccredPracIds.length > 0) {
        const paRes = await client.query(
          `INSERT INTO practitioner_accreditations (
            practitioner_id, qualification_id, accreditation_number, date_accredited, valid_until
          )
          SELECT 
            u.prac_id, u.qual_id, u.accred_no, u.dt_accred::date, u.dt_valid::date
          FROM unnest(
            $1::uuid[], $2::uuid[], $3::text[], $4::text[], $5::text[]
          ) AS u(prac_id, qual_id, accred_no, dt_accred, dt_valid)
          ON CONFLICT (accreditation_number) DO UPDATE SET
            practitioner_id = EXCLUDED.practitioner_id,
            qualification_id = EXCLUDED.qualification_id,
            date_accredited = EXCLUDED.date_accredited,
            valid_until = EXCLUDED.valid_until
          RETURNING id`,
          [pAccredPracIds, pAccredQualIds, pAccredNos, pAccredDates, pAccredValids]
        );
        importedCount = paRes.rowCount || pAccredPracIds.length;
      }
    }

    await client.query(
      `INSERT INTO audit_logs (actor_user_id, action, target_table, metadata)
       VALUES ($1, $2, $3, $4)`,
      [
        actor,
        'TMIS_BULK_IMPORT',
        fileType.toLowerCase(),
        JSON.stringify({ fileType, importedCount, totalRows: data.length }),
      ]
    );

    await client.query('COMMIT');
    invalidateDirectoryCache();
    invalidateStatsCache();

    return NextResponse.json(
      {
        success: true,
        importedCount,
        totalRows: data.length,
      },
      { headers: rateHeaders }
    );
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    return handleApiError(error, 'Fatal bulk import error');
  } finally {
    client.release();
  }
}
