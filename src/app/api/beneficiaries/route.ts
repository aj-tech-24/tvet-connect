import { queryDb } from '@/lib/server-db';
import { timedJsonResponse } from '@/lib/server-timing';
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
import { enforceRateLimit } from '@/lib/security/rate-limit';
import { handleApiError } from '@/lib/security/sanitize';

export const dynamic = 'force-dynamic';

const CACHE_HEADERS = {
  'Cache-Control': 'public, max-age=60, s-maxage=600, stale-while-revalidate=86400',
};

export async function GET(request: Request) {
  const { blocked, headers: rateHeaders } = enforceRateLimit(
    request,
    'publicRead',
    'pub-beneficiaries'
  );
  if (blocked) return blocked;

  const { searchParams } = new URL(request.url);
  const isFresh =
    searchParams.get('fresh') === 'true' ||
    request.headers.get('cache-control') === 'no-cache';

  if (isFresh) {
    invalidateBeneficiariesCache();
  }

  const cached = isFresh ? null : getCachedBeneficiariesWithSWR();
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
      { headers: { ...CACHE_HEADERS, ...rateHeaders } },
      request
    );
  }

  try {
    const dbStart = performance.now();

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

    const dbMs = performance.now() - dbStart;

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
      { headers: { ...CACHE_HEADERS, ...rateHeaders } },
      request
    );
  } catch (error) {
    return handleApiError(error, 'Error fetching beneficiaries analytics');
  }
}
