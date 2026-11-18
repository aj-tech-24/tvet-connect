import { queryDb } from '@/lib/server-db';
import { timedJsonResponse } from '@/lib/server-timing';
import { getCachedStatsWithSWR, setCachedStats, invalidateStatsCache } from '@/lib/stats-cache';
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { handleApiError } from '@/lib/security/sanitize';

export const dynamic = 'force-dynamic';

const STATS_CACHE_HEADERS = {
  'Cache-Control': 'public, max-age=60, s-maxage=600, stale-while-revalidate=86400',
};

export async function GET(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(request, 'publicRead', 'pub-stats');
  if (blocked) return blocked;

  const { searchParams } = new URL(request.url);
  const isFresh = searchParams.get('fresh') === 'true' || request.headers.get('cache-control') === 'no-cache';

  if (isFresh) {
    invalidateStatsCache();
  }

  // Serve from hot/stale memory cache if valid and fresh was not requested
  const cached = isFresh ? null : getCachedStatsWithSWR();
  if (cached && cached.status === 'HIT') {
    return timedJsonResponse(
      {
        success: true,
        data: cached.data,
      },
      {
        auth_ms: 0,
        db_ms: 0,
        cache_status: 'HIT',
      },
      { headers: { ...STATS_CACHE_HEADERS, ...rateHeaders } },
      request
    );
  }

  try {
    const dbStart = performance.now();

    // Consolidated CTE Query: Replaces 7 sequential scalar queries with 1 fast CTE
    const combinedScalarsSql = `
      WITH inst_agg AS (
        SELECT
          COUNT(*) AS total_institutions,
          COALESCE(
            NULLIF(
              (
                SELECT COUNT(DISTINCT LOWER(REGEXP_REPLACE(TRIM(i2.name), '\s+', ' ', 'g')))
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
                SELECT COUNT(DISTINCT LOWER(REGEXP_REPLACE(TRIM(i3.name), '\s+', ' ', 'g')))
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

    // Run consolidated query + 6 distribution queries in parallel (7 total queries, well within pool max: 15)
    const [
      scalarResults,
      classStats,
      districtStats,
      municipalityStats,
      sectorStats,
      expiryForecast,
      acHealth,
      pracHealth
    ] = await Promise.all([
      queryDb(combinedScalarsSql),

      // Institution Classifications
      queryDb(`
        SELECT
          COALESCE(NULLIF(classification, ''), 'TVI') AS classification,
          COUNT(*) AS count
        FROM institutions
        WHERE is_training_center = TRUE
        GROUP BY classification
        ORDER BY count DESC
      `),

      // Congressional District Distribution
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

      // Municipality Coverage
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

      // Top Sectors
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

      // Expiry Timeline Forecast (next 12 months)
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

      // Assessment Center Health
      queryDb(`
        SELECT
          status_badge,
          COUNT(*) AS count
        FROM v_public_assessment_centers
        GROUP BY status_badge
      `),

      // Practitioner Health
      queryDb(`
        SELECT
          status_badge,
          COUNT(*) AS count
        FROM v_public_assessors_trainers
        GROUP BY status_badge
      `)
    ]);

    const dbMs = performance.now() - dbStart;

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
        practitioners: pracHealth
      }
    };

    setCachedStats(resultData);

    return timedJsonResponse(
      {
        success: true,
        data: resultData,
      },
      {
        auth_ms: 0,
        db_ms: dbMs,
        cache_status: 'MISS',
      },
      { headers: { ...STATS_CACHE_HEADERS, ...rateHeaders } },
      request
    );
  } catch (error) {
    return handleApiError(error, 'Error fetching stats');
  }
}
