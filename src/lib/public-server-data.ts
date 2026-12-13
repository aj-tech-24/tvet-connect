import { queryDb } from '@/lib/server-db';
import {
  getCachedDirectory,
  getCachedDirectoryWithSWR,
  setCachedDirectory,
  invalidateDirectoryCache,
} from '@/lib/directory-cache';
import {
  getCachedStatsWithSWR,
  setCachedStats,
  invalidateStatsCache,
} from '@/lib/stats-cache';
import {
  getCachedBeneficiariesWithSWR,
  setCachedBeneficiaries,
  invalidateBeneficiariesCache,
} from '@/lib/beneficiaries-cache';
import {
  type BeneficiariesDatasetResponse,
  type BarangayBeneficiaryRow,
  type MunicipalityBeneficiarySummary,
  resolveDistrictForMunicipality,
} from '@/lib/beneficiaries-utils';
import type {
  PublicAssessmentCenter,
  PublicPractitioner,
  PublicTrainingProgram,
} from '@/lib/types';
import type {
  DatasetScope,
  PublicCbtvetCenter,
} from '@/lib/directory-data';

export interface DirectoryInitialData {
  centers?: PublicAssessmentCenter[];
  programs?: PublicTrainingProgram[];
  practitioners?: PublicPractitioner[];
  cbtvet?: PublicCbtvetCenter[];
  stats?: any;
}

async function fetchAndCacheAssessmentCenters(cacheKey: string): Promise<PublicAssessmentCenter[]> {
  try {
    const rawRows = await queryDb(`
      SELECT
        accreditation_id,
        institution_id,
        region,
        province,
        assessment_center,
        address,
        telephone,
        center_manager,
        longitude,
        latitude,
        sector,
        qualification_title,
        date_accredited,
        valid_until,
        status_badge
      FROM v_public_assessment_centers
      ORDER BY assessment_center ASC, qualification_title ASC
    `);
    const rows = rawRows.map((r: any) => ({
      ...r,
      accreditation_number: 'Verified',
    })) as PublicAssessmentCenter[];
    setCachedDirectory(cacheKey, rows);
    return rows;
  } catch (err) {
    console.error('[public-server-data] getPublicAssessmentCenters failed:', err);
    return [];
  }
}

export async function getPublicAssessmentCenters(): Promise<PublicAssessmentCenter[]> {
  const cacheKey = 'pub_centers_v2::::';
  const cached = getCachedDirectoryWithSWR<PublicAssessmentCenter[]>(cacheKey);
  if (cached) {
    if (cached.status === 'STALE') {
      fetchAndCacheAssessmentCenters(cacheKey).catch(() => {});
    }
    return cached.data;
  }
  return fetchAndCacheAssessmentCenters(cacheKey);
}

async function fetchAndCacheTrainingPrograms(cacheKey: string): Promise<PublicTrainingProgram[]> {
  try {
    const rawRows = await queryDb(`
      SELECT
        tp.id AS program_id,
        i.id AS institution_id,
        i.region,
        i.province,
        i.congressional_district,
        i.name AS institution_name,
        i.institution_type,
        i.classification AS institution_classification,
        i.address,
        i.longitude,
        i.latitude,
        i.center_manager,
        i.telephone,
        s.name AS sector,
        tp.course_name,
        tp.duration,
        tp.date_issued,
        tp.status
      FROM training_programs tp
      JOIN institutions i ON i.id = tp.institution_id
      JOIN sectors s ON s.id = tp.sector_id
      ORDER BY i.name ASC, tp.course_name ASC
    `);
    const rows = rawRows.map((r: any) => ({
      ...r,
      program_reg_no: 'Verified',
    })) as PublicTrainingProgram[];
    setCachedDirectory(cacheKey, rows);
    return rows;
  } catch (err) {
    console.error('[public-server-data] getPublicTrainingPrograms failed:', err);
    return [];
  }
}

export async function getPublicTrainingPrograms(): Promise<PublicTrainingProgram[]> {
  const cacheKey = 'pub_programs_v4::::';
  const cached = getCachedDirectoryWithSWR<PublicTrainingProgram[]>(cacheKey);
  if (cached) {
    if (cached.status === 'STALE') {
      fetchAndCacheTrainingPrograms(cacheKey).catch(() => {});
    }
    return cached.data;
  }
  return fetchAndCacheTrainingPrograms(cacheKey);
}

async function fetchAndCachePractitioners(cacheKey: string): Promise<PublicPractitioner[]> {
  try {
    const rawRows = await queryDb(`
      SELECT
        accreditation_id,
        practitioner_id,
        region,
        province,
        name,
        present_designation,
        company_name,
        is_assessor,
        is_trainer,
        role_type,
        sector,
        qualification_title,
        date_accredited,
        valid_until,
        status_badge
      FROM v_public_assessors_trainers
      ORDER BY name ASC, qualification_title ASC
    `);
    const rows = rawRows.map((r: any) => ({
      ...r,
      accreditation_number: 'Verified',
    })) as PublicPractitioner[];
    setCachedDirectory(cacheKey, rows);
    return rows;
  } catch (err) {
    console.error('[public-server-data] getPublicPractitioners failed:', err);
    return [];
  }
}

export async function getPublicPractitioners(): Promise<PublicPractitioner[]> {
  const cacheKey = 'pub_practitioners_v2::::';
  const cached = getCachedDirectoryWithSWR<PublicPractitioner[]>(cacheKey);
  if (cached) {
    if (cached.status === 'STALE') {
      fetchAndCachePractitioners(cacheKey).catch(() => {});
    }
    return cached.data;
  }
  return fetchAndCachePractitioners(cacheKey);
}

export async function getPublicCbtvetCenters(fresh = false): Promise<PublicCbtvetCenter[]> {
  if (fresh) {
    invalidateDirectoryCache();
  }
  const cacheKey = 'pub_cbtvet_v1:::';
  const cached = fresh ? null : getCachedDirectory<{ success: boolean; data: PublicCbtvetCenter[] }>(cacheKey);
  if (cached && Array.isArray(cached.data)) {
    return cached.data;
  }

  try {
    const rows = (await queryDb(`
      SELECT
        id,
        name,
        category,
        municipality,
        address,
        contact_number,
        focal_person,
        maps_url,
        latitude,
        longitude,
        updated_at
      FROM cbtvet_centers
      ORDER BY name ASC
    `)) as PublicCbtvetCenter[];

    setCachedDirectory(cacheKey, { success: true, data: rows });
    return rows;
  } catch (err) {
    console.error('[public-server-data] getPublicCbtvetCenters failed:', err);
    return [];
  }
}

export async function getPublicStats(fresh = false): Promise<any> {
  if (fresh) {
    invalidateStatsCache();
  }

  const cached = fresh ? null : getCachedStatsWithSWR();
  if (cached && cached.status === 'HIT') {
    return cached.data;
  }

  try {
    const combinedScalarsSql = `
      WITH inst_agg AS (
        SELECT
          COUNT(*) AS total_institutions,
          COALESCE(
            NULLIF(
              (
                SELECT COUNT(DISTINCT LOWER(REGEXP_REPLACE(TRIM(i2.name), '\\s+', ' ', 'g')))
                FROM assessment_center_accreditations aca2
                JOIN institutions i2 ON i2.id = aca2.institution_id
              ),
              0
            ),
            COUNT(*) FILTER (WHERE is_assessment_center = TRUE)
          ) AS total_assessment_centers,
          COALESCE(
            NULLIF(
              (
                SELECT COUNT(DISTINCT LOWER(REGEXP_REPLACE(TRIM(i3.name), '\\s+', ' ', 'g')))
                FROM training_programs tp3
                JOIN institutions i3 ON i3.id = tp3.institution_id
              ),
              0
            ),
            COUNT(*) FILTER (WHERE is_training_center = TRUE)
          ) AS total_training_centers,
          COUNT(*) FILTER (WHERE is_training_center = TRUE AND is_assessment_center = TRUE) AS total_dual_centers
        FROM institutions
      ),
      prog_agg AS (
        SELECT 
          COUNT(*) AS total_programs,
          COUNT(*) FILTER (WHERE status = 'WTR' OR status ILIKE '%WTR%') AS wtr_programs,
          COUNT(*) FILTER (WHERE status = 'RTP' OR status ILIKE '%RTP%') AS rtp_programs
        FROM training_programs
      ),
      prog_type_agg AS (
        SELECT
          COUNT(*) FILTER (WHERE i.institution_type ILIKE '%public%') AS public_programs,
          COUNT(*) FILTER (WHERE i.institution_type ILIKE '%private%' OR i.institution_type IS NULL OR i.institution_type = '') AS private_programs
        FROM training_programs tp
        JOIN institutions i ON i.id = tp.institution_id
      ),
      aca_agg AS (
        SELECT 
          COUNT(*) AS total_accreditations,
          COUNT(*) FILTER (WHERE valid_until >= CURRENT_DATE + INTERVAL '60 days') AS active_accreditations,
          COUNT(*) FILTER (WHERE valid_until >= CURRENT_DATE AND valid_until < CURRENT_DATE + INTERVAL '60 days') AS expiring_soon_accreditations,
          COUNT(*) FILTER (WHERE valid_until < CURRENT_DATE) AS expired_accreditations
        FROM assessment_center_accreditations
      ),
      prac_agg AS (
        SELECT
          COUNT(*) AS total_practitioners,
          COUNT(*) FILTER (WHERE is_assessor = TRUE) AS total_assessors,
          COUNT(*) FILTER (WHERE is_trainer = TRUE) AS total_trainers
        FROM practitioners
      ),
      prac_accred_agg AS (
        SELECT
          COUNT(*) AS total_accreditations,
          COUNT(*) FILTER (WHERE valid_until >= CURRENT_DATE + INTERVAL '60 days') AS active_accreditations,
          COUNT(*) FILTER (WHERE valid_until >= CURRENT_DATE AND valid_until < CURRENT_DATE + INTERVAL '60 days') AS expiring_soon_accreditations,
          COUNT(*) FILTER (WHERE valid_until < CURRENT_DATE) AS expired_accreditations
        FROM practitioner_accreditations
      )
      SELECT 
        row_to_json(inst_agg.*) AS inst,
        row_to_json(prog_agg.*) AS prog,
        row_to_json(prog_type_agg.*) AS prog_type,
        row_to_json(aca_agg.*) AS aca,
        row_to_json(prac_agg.*) AS prac,
        row_to_json(prac_accred_agg.*) AS prac_accred
      FROM inst_agg, prog_agg, prog_type_agg, aca_agg, prac_agg, prac_accred_agg;
    `;

    const [
      scalarResults,
      classStats,
      districtStats,
      municipalityStats,
      sectorStats,
      expiryForecast,
      acHealth,
      pracHealth,
    ] = await Promise.all([
      queryDb(combinedScalarsSql),
      queryDb(`
        SELECT
          COALESCE(NULLIF(classification, ''), 'TVI') AS classification,
          COUNT(*) AS count
        FROM institutions
        WHERE is_training_center = TRUE
        GROUP BY classification
        ORDER BY count DESC
      `),
      queryDb(`
        SELECT
          COALESCE(NULLIF(congressional_district, ''), 'Unassigned') AS district,
          COUNT(DISTINCT id) AS institution_count,
          COUNT(DISTINCT id) FILTER (WHERE is_assessment_center = TRUE) AS assessment_centers,
          COUNT(DISTINCT id) FILTER (WHERE is_training_center = TRUE) AS training_centers
        FROM institutions
        GROUP BY congressional_district
        ORDER BY district ASC
      `),
      queryDb(`
        SELECT
          m.name AS municipality,
          COUNT(DISTINCT i.id) AS institution_count,
          COUNT(DISTINCT i.id) FILTER (WHERE i.is_assessment_center = TRUE) AS assessment_centers,
          COUNT(DISTINCT i.id) FILTER (WHERE i.is_training_center = TRUE) AS training_centers
        FROM (
          VALUES 
            ('Digos City'), ('Bansalan'), ('Santa Cruz'), ('Padada'), 
            ('Matanao'), ('Hagonoy'), ('Malalag'), ('Sulop'), ('Kiblawan')
        ) AS m(name)
        LEFT JOIN institutions i ON i.address ILIKE '%' || m.name || '%'
        GROUP BY m.name
        ORDER BY institution_count DESC, m.name ASC
      `),
      queryDb(`
        SELECT
          s.name AS sector,
          COUNT(DISTINCT tp.id) AS program_count,
          COUNT(DISTINCT aca.id) AS assessment_accreditation_count,
          COUNT(DISTINCT pa.id) AS practitioner_count
        FROM sectors s
        LEFT JOIN training_programs tp ON tp.sector_id = s.id
        LEFT JOIN qualifications q ON q.sector_id = s.id
        LEFT JOIN assessment_center_accreditations aca ON aca.qualification_id = q.id
        LEFT JOIN practitioner_accreditations pa ON pa.qualification_id = q.id
        GROUP BY s.id, s.name
        HAVING (COUNT(DISTINCT tp.id) + COUNT(DISTINCT aca.id) + COUNT(DISTINCT pa.id)) > 0
        ORDER BY (COUNT(DISTINCT tp.id) + COUNT(DISTINCT aca.id) + COUNT(DISTINCT pa.id)) DESC
        LIMIT 10
      `),
      queryDb(`
        SELECT
          TO_CHAR(valid_until, 'YYYY-MM') AS month_key,
          TO_CHAR(valid_until, 'Mon YYYY') AS month_label,
          COUNT(*) FILTER (WHERE source = 'ac') AS ac_count,
          COUNT(*) FILTER (WHERE source = 'practitioner') AS practitioner_count,
          COUNT(*) AS total_count
        FROM (
          SELECT valid_until, 'ac' AS source 
          FROM assessment_center_accreditations 
          WHERE valid_until >= CURRENT_DATE AND valid_until <= CURRENT_DATE + INTERVAL '12 months'
          UNION ALL
          SELECT valid_until, 'practitioner' AS source 
          FROM practitioner_accreditations 
          WHERE valid_until >= CURRENT_DATE AND valid_until <= CURRENT_DATE + INTERVAL '12 months'
        ) combined
        GROUP BY month_key, month_label
        ORDER BY month_key ASC
      `),
      queryDb(`
        SELECT
          status_badge,
          COUNT(*) AS count
        FROM v_public_assessment_centers
        GROUP BY status_badge
      `),
      queryDb(`
        SELECT
          status_badge,
          COUNT(*) AS count
        FROM v_public_assessors_trainers
        GROUP BY status_badge
      `),
    ]);

    const row = scalarResults[0] || {};
    const inst = row.inst || {};
    const prog = row.prog || {};
    const progType = row.prog_type || {};
    const aca = row.aca || {};
    const prac = row.prac || {};
    const pracAccred = row.prac_accred || {};

    const resultData = {
      totals: {
        institutions: parseInt(inst.total_institutions || '0', 10),
        assessmentCenters: parseInt(inst.total_assessment_centers || '0', 10),
        trainingCenters: parseInt(inst.total_training_centers || '0', 10),
        dualCenters: parseInt(inst.total_dual_centers || '0', 10),
        assessmentQualifications: parseInt(aca.total_accreditations || '0', 10),
        assessmentActive: parseInt(aca.active_accreditations || '0', 10),
        assessmentExpiringSoon: parseInt(aca.expiring_soon_accreditations || '0', 10),
        registeredPrograms: parseInt(prog.total_programs || '0', 10),
        wtrPrograms: parseInt(prog.wtr_programs || '0', 10),
        rtpPrograms: parseInt(prog.rtp_programs || '0', 10),
        publicPrograms: parseInt(progType.public_programs || '0', 10),
        privatePrograms: parseInt(progType.private_programs || '0', 10),
        practitioners: parseInt(prac.total_practitioners || '0', 10),
        assessors: parseInt(prac.total_assessors || '0', 10),
        trainers: parseInt(prac.total_trainers || '0', 10),
        practitionerAccreditations: parseInt(pracAccred.total_accreditations || '0', 10),
        practitionerActive: parseInt(pracAccred.active_accreditations || '0', 10),
        practitionerExpiringSoon: parseInt(pracAccred.expiring_soon_accreditations || '0', 10),
      },
      classifications: classStats,
      districtDistribution: districtStats,
      municipalityDistribution: municipalityStats,
      sectorDistribution: sectorStats,
      expiryForecast,
      accreditationHealth: {
        assessmentCenters: acHealth,
        practitioners: pracHealth,
      },
    };

    setCachedStats(resultData);
    return resultData;
  } catch (err) {
    console.error('[public-server-data] getPublicStats failed:', err);
    return null;
  }
}

export async function getPublicBeneficiaries(
  fresh = false
): Promise<BeneficiariesDatasetResponse | null> {
  if (fresh) {
    invalidateBeneficiariesCache();
  }

  const cached = fresh ? null : getCachedBeneficiariesWithSWR();
  if (cached && cached.status === 'HIT') {
    return cached.data;
  }

  try {
    const rows = await queryDb<{
      source_no: number | null;
      municipality: string;
      congressional_district: string;
      barangay: string;
      beneficiaries_trained: number;
      updated_at: string;
    }>(`
      SELECT
        source_no,
        municipality,
        congressional_district,
        barangay,
        beneficiaries_trained,
        updated_at
      FROM barangay_beneficiaries
      ORDER BY beneficiaries_trained DESC, municipality ASC, barangay ASC
    `);

    let totalBeneficiaries = 0;
    let barangaysReached = 0;
    let lastUpdatedAt: string | null = null;

    const muniAccumulator = new Map<
      string,
      {
        municipality: string;
        district: '1st' | '2nd';
        totalBeneficiaries: number;
        barangayCount: number;
        reachedCount: number;
        zeroCount: number;
        topBarangay: string;
        topBarangayCount: number;
      }
    >();

    const districtAccumulator: Record<
      '1st' | '2nd',
      { totalBeneficiaries: number; barangayCount: number; reachedCount: number }
    > = {
      '1st': { totalBeneficiaries: 0, barangayCount: 0, reachedCount: 0 },
      '2nd': { totalBeneficiaries: 0, barangayCount: 0, reachedCount: 0 },
    };

    const barangays: BarangayBeneficiaryRow[] = [];

    for (const r of rows) {
      const count = Number(r.beneficiaries_trained || 0);
      const district: '1st' | '2nd' =
        r.congressional_district === '2nd'
          ? '2nd'
          : r.congressional_district === '1st'
            ? '1st'
            : resolveDistrictForMunicipality(r.municipality);

      totalBeneficiaries += count;
      if (count > 0) barangaysReached += 1;

      if (r.updated_at && (!lastUpdatedAt || r.updated_at > lastUpdatedAt)) {
        lastUpdatedAt = r.updated_at;
      }

      barangays.push({
        sourceNo: r.source_no,
        municipality: r.municipality,
        district,
        barangay: r.barangay,
        beneficiariesTrained: count,
      });

      districtAccumulator[district].totalBeneficiaries += count;
      districtAccumulator[district].barangayCount += 1;
      if (count > 0) districtAccumulator[district].reachedCount += 1;

      const existing = muniAccumulator.get(r.municipality);
      if (!existing) {
        muniAccumulator.set(r.municipality, {
          municipality: r.municipality,
          district,
          totalBeneficiaries: count,
          barangayCount: 1,
          reachedCount: count > 0 ? 1 : 0,
          zeroCount: count === 0 ? 1 : 0,
          topBarangay: r.barangay,
          topBarangayCount: count,
        });
      } else {
        existing.totalBeneficiaries += count;
        existing.barangayCount += 1;
        if (count > 0) existing.reachedCount += 1;
        else existing.zeroCount += 1;
        if (count > existing.topBarangayCount) {
          existing.topBarangay = r.barangay;
          existing.topBarangayCount = count;
        }
      }
    }

    const byMunicipality: MunicipalityBeneficiarySummary[] = Array.from(
      muniAccumulator.values()
    )
      .map((m) => ({
        ...m,
        avgPerBarangay:
          m.barangayCount > 0
            ? Math.round((m.totalBeneficiaries / m.barangayCount) * 10) / 10
            : 0,
      }))
      .sort((a, b) => b.totalBeneficiaries - a.totalBeneficiaries);

    const totalBarangays = barangays.length;
    const barangaysZero = Math.max(0, totalBarangays - barangaysReached);
    const coveragePercent =
      totalBarangays > 0
        ? Math.round((barangaysReached / totalBarangays) * 1000) / 10
        : 0;

    const topMuni = byMunicipality[0];

    const resultData: BeneficiariesDatasetResponse = {
      summary: {
        totalBeneficiaries,
        totalBarangays,
        barangaysReached,
        barangaysZero,
        coveragePercent,
        lguCount: byMunicipality.length,
        topMunicipality: topMuni?.municipality || '',
        topMunicipalityCount: topMuni?.totalBeneficiaries || 0,
        lastUpdatedAt,
      },
      byDistrict: [
        {
          district: '1st',
          label: '1st Congressional District',
          ...districtAccumulator['1st'],
        },
        {
          district: '2nd',
          label: '2nd Congressional District',
          ...districtAccumulator['2nd'],
        },
      ],
      byMunicipality,
      barangays,
    };

    setCachedBeneficiaries(resultData);
    return resultData;
  } catch (err) {
    console.error('[public-server-data] getPublicBeneficiaries failed:', err);
    return null;
  }
}

export async function getDirectoryInitialData(
  scope: DatasetScope = 'all'
): Promise<DirectoryInitialData> {
  const needCenters = scope === 'all' || scope === 'assessment';
  const needPrograms = scope === 'all' || scope === 'training';
  const needPractitioners = scope === 'all' || scope === 'assessor';
  const needCbtvet = scope === 'all' || scope === 'cbtvet';
  const needStats = scope === 'all';

  const [centers, programs, practitioners, cbtvet, stats] = await Promise.all([
    needCenters ? getPublicAssessmentCenters() : Promise.resolve(undefined),
    needPrograms ? getPublicTrainingPrograms() : Promise.resolve(undefined),
    needPractitioners ? getPublicPractitioners() : Promise.resolve(undefined),
    needCbtvet ? getPublicCbtvetCenters() : Promise.resolve(undefined),
    needStats ? getPublicStats() : Promise.resolve(undefined),
  ]);

  return { centers, programs, practitioners, cbtvet, stats };
}
