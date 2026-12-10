import * as XLSX from 'xlsx';
import {
  canonicalizeDavSurMunicipality,
  resolveDistrictForMunicipality,
} from '@/lib/beneficiaries-utils';
import { extractExactCoordsFromAddressOrUrl } from '@/lib/plus-code';

export type TmisImportFileType =
  | 'ASSESSMENT_CENTERS'
  | 'TRAINING_COMPENDIUM'
  | 'PRACTITIONERS'
  | 'BENEFICIARIES_BY_BARANGAY'
  | 'CBTVET_CENTERS';

export interface ParseResult {
  fileType: TmisImportFileType | 'UNKNOWN';
  sheetNames: string[];
  selectedSheet: string;
  totalRows: number;
  validRows: number;
  anomaliesFixed: number;
  swappedCoordsCount: number;
  outOfBoundsCoordsCount: number;
  trainersDetectedCount: number;
  assessorsDetectedCount: number;
  data: any[];
  warnings: string[];
}

export function sanitizeCoordinates(lonInput: any, latInput: any): { longitude?: number; latitude?: number; swapped: boolean; needsReview: boolean } {
  let lon = typeof lonInput === 'number' ? lonInput : parseFloat(String(lonInput || '').replace(/[^\d.-]/g, ''));
  let lat = typeof latInput === 'number' ? latInput : parseFloat(String(latInput || '').replace(/[^\d.-]/g, ''));

  let swapped = false;
  let needsReview = false;

  if (isNaN(lon)) lon = undefined as any;
  if (isNaN(lat)) lat = undefined as any;

  // Case 1: Swapped Lat & Long
  // Philippines bounding box: Lat 4.0 - 21.5, Long 116.0 - 127.5
  if (lon !== undefined && lat !== undefined) {
    if (lon >= 4.0 && lon <= 21.5 && lat >= 116.0 && lat <= 127.5) {
      const temp = lon;
      lon = lat;
      lat = temp;
      swapped = true;
    }
  }

  // Case 2: Out of bounds (e.g. 12560309684.0)
  if (lon !== undefined && (lon < 116.0 || lon > 127.5)) {
    lon = undefined;
    needsReview = true;
  }
  if (lat !== undefined && (lat < 4.0 || lat > 21.5)) {
    lat = undefined;
    needsReview = true;
  }

  return { longitude: lon, latitude: lat, swapped, needsReview };
}

export function classifyPractitionerRole(designation: string = ''): { isTrainer: boolean; isAssessor: boolean } {
  const trainerRegex = /(trainer|trainor|trainior|instructor|instructio|teacher|professor|prof\.|facilitator|tvi|faculty)/i;
  const isTrainer = trainerRegex.test(designation);
  return {
    isTrainer,
    isAssessor: true
  };
}

export function parseDateToISO(val: any): string | null {
  if (!val) return null;
  if (val instanceof Date && !isNaN(val.getTime())) {
    return val.toISOString().split('T')[0];
  }
  if (typeof val === 'number' && val > 20000 && val < 60000) {
    const d = XLSX.SSF.parse_date_code(val);
    if (d) {
      const month = String(d.m).padStart(2, '0');
      const day = String(d.d).padStart(2, '0');
      return `${d.y}-${month}-${day}`;
    }
  }
  const str = String(val).trim();
  if (!str || str.toLowerCase() === 'n/a' || str.toLowerCase() === 'null') return null;

  const parsed = new Date(str);
  if (!isNaN(parsed.getTime()) && parsed.getFullYear() > 1900 && parsed.getFullYear() < 2100) {
    return parsed.toISOString().split('T')[0];
  }
  return null;
}

export function parseTMISWorkbook(buffer: ArrayBuffer, manualFileType?: TmisImportFileType): ParseResult {
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheetNames = workbook.SheetNames;

  // Prefer explicit 'CBTVET Center' / 'Consolidated' sheet or the first visible sheet (avoiding hidden formula sheets like 'SUMMARY')
  const sheetMeta = workbook.Workbook?.Sheets || [];
  const cbtvetSheet = sheetNames.find((s) => /cbtvet/i.test(s.trim()));
  const consolidatedSheet = sheetNames.find((s) => s.trim().toLowerCase() === 'consolidated');
  const firstVisibleSheet = sheetNames.find((_, idx) => !sheetMeta[idx]?.Hidden);
  const selectedSheetName =
    (manualFileType === 'CBTVET_CENTERS' && cbtvetSheet) ||
    (manualFileType === 'BENEFICIARIES_BY_BARANGAY' && consolidatedSheet) ||
    cbtvetSheet ||
    consolidatedSheet ||
    firstVisibleSheet ||
    sheetNames[0];
  const worksheet = workbook.Sheets[selectedSheetName];

  // Convert to 2D array
  const raw2D: any[][] = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });

  const warnings: string[] = [];
  let anomaliesFixed = 0;
  let swappedCoordsCount = 0;
  let outOfBoundsCoordsCount = 0;
  let trainersDetectedCount = 0;
  let assessorsDetectedCount = 0;

  if (!raw2D || raw2D.length === 0) {
    return {
      fileType: 'UNKNOWN',
      sheetNames,
      selectedSheet: selectedSheetName,
      totalRows: 0,
      validRows: 0,
      anomaliesFixed: 0,
      swappedCoordsCount: 0,
      outOfBoundsCoordsCount: 0,
      trainersDetectedCount: 0,
      assessorsDetectedCount: 0,
      data: [],
      warnings: ['Spreadsheet is completely empty.']
    };
  }

  // Scan first 25 rows to find the actual table header
  let headerRowIndex = 0;
  let maxKeywordScore = 0;

  const headerKeywords = [
    'ASSESSMENT', 'ACCREDITATION', 'QUALIFICATION', 'COURSE', 'PROGRAM', 
    'ASSESSOR', 'TRAINER', 'INSTITUTION', 'ADDRESS', 'REGION', 'PROVINCE', 
    'SECTOR', 'DURATION', 'NAME', 'LONGITUDE', 'LATITUDE', 'DATE', 'CENTER', 'STATUS',
    'MUNICIPALITY', 'BARANGAY', 'BENEFICIARIES', 'TRAINED',
    'CBTVET', 'FOCAL', 'CATEGORY', 'CONTACT'
  ];

  for (let r = 0; r < Math.min(25, raw2D.length); r++) {
    const rowStr = (raw2D[r] || []).map(cell => String(cell).toUpperCase()).join(' ');
    let score = 0;
    headerKeywords.forEach(kw => {
      if (rowStr.includes(kw)) score++;
    });
    if (score > maxKeywordScore) {
      maxKeywordScore = score;
      headerRowIndex = r;
    }
  }

  // Extract normalized header names
  const headerRow = raw2D[headerRowIndex] || [];
  const normalizedHeaders = headerRow.map((cell: any) => {
    return String(cell || '')
      .trim()
      .toUpperCase()
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/[^A-Z0-9]/g, '_')
      .replace(/_+/g, '_');
  });

  const allHeaderStr = normalizedHeaders.join(' ');

  // Determine file type
  let fileType: ParseResult['fileType'] = manualFileType || 'UNKNOWN';
  if (fileType === 'UNKNOWN') {
    const hasCbtvetHeaders =
      allHeaderStr.includes('CBTVET') ||
      (allHeaderStr.includes('FOCAL') && allHeaderStr.includes('CATEGORY'));
    const hasBeneficiaryHeaders =
      allHeaderStr.includes('BARANGAY') &&
      (allHeaderStr.includes('BENEFICIARIES') ||
        allHeaderStr.includes('TRAINED') ||
        allHeaderStr.includes('MUNICIPALITY'));
    const hasPractitionerHeaders = allHeaderStr.includes('ASSESSOR') || allHeaderStr.includes('DESIGNATION') || allHeaderStr.includes('BIRTH') || allHeaderStr.includes('TRAINER');
    const hasAssessmentHeaders = allHeaderStr.includes('ASSESSMENT') || allHeaderStr.includes('LONGITUDE') || allHeaderStr.includes('LATITUDE') || allHeaderStr.includes('AC_NO');
    const hasCompendiumHeaders = allHeaderStr.includes('COURSE') || allHeaderStr.includes('PROGRAM_REG') || allHeaderStr.includes('WTR') || allHeaderStr.includes('DURATION') || allHeaderStr.includes('COMPENDIUM');

    if (hasCbtvetHeaders) {
      fileType = 'CBTVET_CENTERS';
    } else if (hasBeneficiaryHeaders) {
      fileType = 'BENEFICIARIES_BY_BARANGAY';
    } else if (hasPractitionerHeaders) {
      fileType = 'PRACTITIONERS';
    } else if (hasAssessmentHeaders) {
      fileType = 'ASSESSMENT_CENTERS';
    } else if (hasCompendiumHeaders) {
      fileType = 'TRAINING_COMPENDIUM';
    } else {
      fileType = 'ASSESSMENT_CENTERS';
    }
  }

  const cleanData: any[] = [];
  const dataRows = raw2D.slice(headerRowIndex + 1);

  // Helper to find value from row by candidate key substrings
  const getField = (rowObj: Record<string, any>, candidates: string[]): any => {
    for (const cand of candidates) {
      for (const key of Object.keys(rowObj)) {
        if (key.includes(cand)) {
          const val = rowObj[key];
          if (val !== undefined && val !== null && String(val).trim() !== '') {
            return val;
          }
        }
      }
    }
    return '';
  };

  dataRows.forEach((row, rowIdx) => {
    if (!row || row.length === 0) return;
    const isBlank = row.every((c: any) => !c || String(c).trim() === '');
    if (isBlank) return;

    // Build row object mapped by normalized headers
    const rowObj: Record<string, any> = {};
    normalizedHeaders.forEach((h: string, colIdx: number) => {
      if (h) {
        rowObj[h] = row[colIdx];
      }
    });

    if (fileType === 'ASSESSMENT_CENTERS') {
      let centerName = getField(rowObj, ['ASSESSMENT_CENTER', 'CENTER_NAME', 'NAME_OF', 'INSTITUTION', 'CENTER', 'NAME', 'ACCREDITED']);
      // Fallback: if header didn't catch it, check first text column that isn't a region/province
      if (!centerName) {
        for (let c = 0; c < Math.min(row.length, 5); c++) {
          const val = String(row[c] || '').trim();
          if (val && val.length > 4 && !val.includes('Region') && !val.includes('Davao')) {
            centerName = val;
            break;
          }
        }
      }
      if (!centerName) return;

      const address = getField(rowObj, ['ADDRESS', 'LOCATION', 'STREET', 'MUNICIPALITY']) || 'Davao del Sur';

      const rawLon = getField(rowObj, ['LONGITUDE', 'LONG', 'LON', 'LNG', 'X', 'GEO_LONG']);
      const rawLat = getField(rowObj, ['LATITUDE', 'LAT', 'Y', 'GEO_LAT']);
      const coordResult = sanitizeCoordinates(rawLon, rawLat);

      if (coordResult.swapped) {
        swappedCoordsCount++;
        anomaliesFixed++;
        warnings.push(`Row ${rowIdx + headerRowIndex + 2} (${centerName}): Reversed Longitude/Latitude automatically swapped.`);
      }
      if (coordResult.needsReview) {
        outOfBoundsCoordsCount++;
        anomaliesFixed++;
      }

      const rawDateAccred = getField(rowObj, ['DATE_ACCREDITED', 'ACCREDITED_DATE', 'ACCREDITED', 'DATE_ISSUED', 'ISSUED', 'DATE_START']);
      const rawValidUntil = getField(rowObj, ['VALID_UNTIL', 'VALIDITY', 'EXPIRY', 'EXPIRATION', 'DATE_END']);

      const dateAccredited = parseDateToISO(rawDateAccred) || new Date().toISOString().split('T')[0];
      const validUntil = parseDateToISO(rawValidUntil) || new Date(Date.now() + 3 * 365 * 86400000).toISOString().split('T')[0];

      cleanData.push({
        name: String(centerName).trim(),
        region: String(getField(rowObj, ['REGION']) || 'Region XI - Davao').trim(),
        province: String(getField(rowObj, ['PROVINCE']) || 'Davao del Sur').trim(),
        address: String(address).trim(),
        telephone: String(getField(rowObj, ['TELEPHONE', 'TEL_NO', 'TEL', 'PHONE', 'CONTACT', 'MOBILE'])).trim() || null,
        center_manager: String(getField(rowObj, ['CENTER_MANAGER', 'MANAGER', 'FOCAL_PERSON', 'HEAD', 'ADMINISTRATOR', 'CONTACT_PERSON'])).trim() || null,
        sector: String(getField(rowObj, ['SECTOR', 'INDUSTRY', 'TRADE']) || 'General TVET').trim(),
        qualification_title: String(getField(rowObj, ['QUALIFICATION', 'TITLE', 'COURSE', 'PROGRAM', 'TRADE_AREA']) || 'Standard TVET Qualification').trim(),
        accreditation_number: String(getField(rowObj, ['ACCREDITATION_NUMBER', 'ACCREDITATION_NO', 'AC_NO', 'CONTROL_NO', 'CERTIFICATE_NO', 'ACCREDITATION']) || `AC-DAVSUR-${Date.now()}-${rowIdx}`).trim(),
        date_accredited: dateAccredited,
        valid_until: validUntil,
        longitude: coordResult.longitude || null,
        latitude: coordResult.latitude || null,
        geocoord_needs_review: coordResult.needsReview
      });
    } else if (fileType === 'TRAINING_COMPENDIUM') {
      let instName = getField(rowObj, ['INSTITUTION', 'TVI', 'NAME_OF_TVI', 'SCHOOL', 'CENTER', 'NAME', 'COLLEGE']);
      let courseName = getField(rowObj, ['COURSE', 'PROGRAM', 'REGISTERED_PROGRAM', 'QUALIFICATION', 'TITLE', 'TRADE']);

      if (!instName) {
        for (let c = 0; c < Math.min(row.length, 5); c++) {
          const val = String(row[c] || '').trim();
          if (val && val.length > 4 && !val.includes('Region') && !val.includes('Davao')) {
            instName = val;
            break;
          }
        }
      }
      if (!courseName && row.length > 2) {
        for (let c = 1; c < Math.min(row.length, 7); c++) {
          const val = String(row[c] || '').trim();
          if (val && (val.includes('NC') || val.includes('Course') || val.length > 6)) {
            courseName = val;
            break;
          }
        }
      }
      if (!instName && !courseName) return;

      const rawIssued = getField(rowObj, ['DATE_ISSUED', 'ISSUED_DATE', 'DATE', 'DATE_APPROVED']);
      const dateIssued = parseDateToISO(rawIssued);

      const statusRaw = String(getField(rowObj, ['STATUS', 'WTR', 'TYPE_OF_PROGRAM', 'PROGRAM_TYPE']) || 'WTR').toUpperCase();
      const status = statusRaw.includes('RTP') || statusRaw.includes('RECOGNIZED') ? 'Recognized TVET Program (RTP)' : 'WTR';

      cleanData.push({
        institution_name: String(instName || 'Davao del Sur TVET Provider').trim(),
        region: String(getField(rowObj, ['REGION']) || 'Region XI - Davao').trim(),
        province: String(getField(rowObj, ['PROVINCE']) || 'Davao del Sur').trim(),
        congressional_district: String(getField(rowObj, ['DISTRICT', 'CONGRESSIONAL', 'CONG_DIST']) || 'I').replace(/[^I|V|0-9]/g, '') || 'I',
        institution_type: String(getField(rowObj, ['TYPE', 'INSTITUTION_TYPE']) || 'Private').trim(),
        classification: String(getField(rowObj, ['CLASSIFICATION', 'CLASS']) || 'TVIs').trim(),
        address: String(getField(rowObj, ['ADDRESS', 'LOCATION', 'STREET']) || 'Davao del Sur').trim(),
        telephone: String(getField(rowObj, ['TELEPHONE', 'TEL_NO', 'PHONE', 'CONTACT'])).trim() || null,
        sector: String(getField(rowObj, ['SECTOR', 'INDUSTRY']) || 'General TVET').trim(),
        course_name: String(courseName || 'TVET Registered Program').trim(),
        duration: String(getField(rowObj, ['DURATION', 'HOURS', 'NOMINAL']) || 'Hours specified in WTR').trim(),
        program_reg_no: String(getField(rowObj, ['PROGRAM_REG_NO', 'REGISTRATION_NUMBER', 'REG_NO', 'COPR', 'CONTROL_NO']) || `WTR-${Date.now()}-${rowIdx}`).trim(),
        date_issued: dateIssued,
        status
      });
    } else if (fileType === 'PRACTITIONERS') {
      let fullName = getField(rowObj, ['ASSESSOR_NAME', 'TRAINER_NAME', 'NAME_OF', 'FULL_NAME', 'NAME', 'PRACTITIONER']);
      if (!fullName) {
        for (let c = 0; c < Math.min(row.length, 5); c++) {
          const val = String(row[c] || '').trim();
          if (val && val.includes(',') && val.length > 5) {
            fullName = val;
            break;
          }
        }
      }
      if (!fullName) return;

      const designation = String(getField(rowObj, ['DESIGNATION', 'PRESENT_DESIGNATION', 'POSITION', 'ROLE', 'OCCUPATION']) || '').trim();
      const roles = classifyPractitionerRole(designation);

      if (roles.isTrainer) trainersDetectedCount++;
      assessorsDetectedCount++;

      const rawDob = getField(rowObj, ['DATE_OF_BIRTH', 'BIRTHDATE', 'DOB', 'BIRTH']);
      const dateOfBirth = parseDateToISO(rawDob);

      let sexRaw = String(getField(rowObj, ['SEX', 'GENDER']) || '').toUpperCase().trim();
      let sex: 'Male' | 'Female' | 'Other' | null = null;
      if (sexRaw.startsWith('M')) sex = 'Male';
      else if (sexRaw.startsWith('F')) sex = 'Female';
      else if (sexRaw) sex = 'Other';

      const rawDateAccred = getField(rowObj, ['DATE_ACCREDITED', 'ACCREDITED_DATE', 'ACCREDITED', 'ISSUED']);
      const rawValidUntil = getField(rowObj, ['VALID_UNTIL', 'VALIDITY', 'EXPIRY', 'EXPIRATION']);

      const dateAccredited = parseDateToISO(rawDateAccred) || new Date().toISOString().split('T')[0];
      const validUntil = parseDateToISO(rawValidUntil) || new Date(Date.now() + 3 * 365 * 86400000).toISOString().split('T')[0];

      cleanData.push({
        full_name: String(fullName).trim(),
        region: String(getField(rowObj, ['REGION']) || 'Region XI - Davao').trim(),
        province: String(getField(rowObj, ['PROVINCE']) || 'Davao del Sur').trim(),
        home_address: String(getField(rowObj, ['HOME_ADDRESS', 'RESIDENTIAL_ADDRESS', 'ADDRESS']) || '').trim() || null,
        sex,
        date_of_birth: dateOfBirth,
        educational_attainment: String(getField(rowObj, ['EDUCATIONAL_ATTAINMENT', 'EDUCATION', 'HIGHEST_EDUCATIONAL']) || '').trim() || null,
        present_designation: designation || 'Accredited Competency Assessor',
        company_name: String(getField(rowObj, ['COMPANY_NAME', 'COMPANY', 'INSTITUTION', 'EMPLOYER', 'AGENCY', 'AFFILIATION']) || '').trim() || null,
        is_assessor: roles.isAssessor,
        is_trainer: roles.isTrainer,
        sector: String(getField(rowObj, ['SECTOR', 'INDUSTRY']) || 'General TVET').trim(),
        qualification_title: String(getField(rowObj, ['QUALIFICATION', 'TITLE', 'COURSE']) || 'TVET Competency').trim(),
        accreditation_number: String(getField(rowObj, ['ACCREDITATION_NUMBER', 'ACCREDITATION_NO', 'CA_NO', 'CERTIFICATE_NO', 'CONTROL_NO']) || `CA-${Date.now()}-${rowIdx}`).trim(),
        date_accredited: dateAccredited,
        valid_until: validUntil
      });
    } else if (fileType === 'BENEFICIARIES_BY_BARANGAY') {
      const rawMuni = String(
        getField(rowObj, ['MUNICIPALITY_CITY', 'MUNICIPALITY', 'CITY_MUNICIPALITY', 'LGU', 'CITY'])
      ).trim();
      const rawBarangay = String(
        getField(rowObj, ['BARANGAY', 'BRGY', 'NAME_OF_BARANGAY', 'NAME_OF_BARANGGAY'])
      ).trim();

      // Skip subtotal/total footer rows or empty identifiers
      if (
        !rawMuni ||
        !rawBarangay ||
        /^(total|grand\s*total|subtotal)/i.test(rawMuni) ||
        /^(total|grand\s*total|subtotal)/i.test(rawBarangay)
      ) {
        return;
      }

      const municipality = canonicalizeDavSurMunicipality(rawMuni);
      const district = resolveDistrictForMunicipality(municipality);

      const rawCountVal = getField(rowObj, [
        'BENEFICIARIES_TRAINED',
        'BENEFICIARIES',
        'TRAINED',
        'TOTAL',
        'COUNT',
      ]);
      let beneficiariesTrained = 0;
      if (rawCountVal !== '' && rawCountVal !== null && rawCountVal !== undefined) {
        const numeric =
          typeof rawCountVal === 'number'
            ? rawCountVal
            : parseFloat(String(rawCountVal).replace(/[^\d.-]/g, ''));
        if (!isNaN(numeric) && numeric >= 0) {
          beneficiariesTrained = Math.round(numeric);
        } else {
          anomaliesFixed++;
          warnings.push(
            `Row ${rowIdx + headerRowIndex + 2} (${municipality} - ${rawBarangay}): Non-numeric beneficiaries value "${rawCountVal}" coerced to 0.`
          );
        }
      }

      const rawNo = getField(rowObj, ['NO_', 'NO', 'ROW', 'ID']);
      const parsedNo =
        rawNo !== '' && !isNaN(Number(rawNo)) ? Math.round(Number(rawNo)) : rowIdx + 1;

      const existingIdx = cleanData.findIndex(
        (item) =>
          item.municipality.toLowerCase() === municipality.toLowerCase() &&
          item.barangay.toLowerCase() === rawBarangay.toLowerCase()
      );
      const entry = {
        source_no: parsedNo,
        municipality,
        district,
        barangay: rawBarangay,
        beneficiaries_trained: beneficiariesTrained,
      };
      if (existingIdx >= 0) {
        anomaliesFixed++;
        warnings.push(
          `Row ${rowIdx + headerRowIndex + 2} (${municipality} - ${rawBarangay}): Duplicate barangay row merged.`
        );
        cleanData[existingIdx] = entry;
      } else {
        cleanData.push(entry);
      }
    } else if (fileType === 'CBTVET_CENTERS') {
      const centerName = String(
        getField(rowObj, ['CBTVET_CENTERS', 'CBTVET_CENTER', 'CBTVET', 'CENTER_NAME', 'NAME'])
      ).trim();
      if (!centerName || /^(total|grand\s*total)/i.test(centerName)) return;

      const category = String(getField(rowObj, ['CATEGORY', 'TYPE']) || 'Municipality').trim();
      const address = String(getField(rowObj, ['ADDRESS', 'LOCATION']) || 'Davao del Sur').trim();
      const focalPerson = String(getField(rowObj, ['FOCAL_PERSON', 'FOCAL', 'COORDINATOR', 'HEAD']) || '').trim() || null;

      let rawContact = String(
        getField(rowObj, ['CONTACT_NUMBER', 'CONTACT_NO', 'CONTACT', 'PHONE', 'MOBILE']) || ''
      ).trim();
      // Normalize 10-digit PH mobile numbers missing leading 0 (e.g. 9392862111 -> 09392862111)
      if (/^9\d{9}$/.test(rawContact)) {
        rawContact = `0${rawContact}`;
        anomaliesFixed++;
        warnings.push(
          `Row ${rowIdx + headerRowIndex + 2} (${centerName}): Prepended leading 0 to 10-digit mobile number.`
        );
      }

      // Extract hyperlink on the Address cell if present in the worksheet
      const addressColIdx = normalizedHeaders.findIndex((h: string) =>
        h.includes('ADDRESS') || h.includes('LOCATION')
      );
      let mapsUrl: string | null = null;
      if (addressColIdx >= 0) {
        const cellAddress = XLSX.utils.encode_cell({
          r: headerRowIndex + 1 + rowIdx,
          c: addressColIdx,
        });
        const target = worksheet[cellAddress]?.l?.Target;
        if (target && /^https?:\/\//i.test(String(target))) {
          mapsUrl = String(target).trim();
        }
      }

      // Infer canonical municipality from address or center name
      const haystack = `${centerName} ${address}`;
      const knownLgus = [
        'Digos City',
        'Digos',
        'Bansalan',
        'Hagonoy',
        'Kiblawan',
        'Magsaysay',
        'Malalag',
        'Matanao',
        'Padada',
        'Santa Cruz',
        'Sta. Cruz',
        'Sta Cruz',
        'Sulop',
      ];
      let municipality: string | null = null;
      for (const candidate of knownLgus) {
        if (new RegExp(`\\b${candidate.replace('.', '\\.')}\\b`, 'i').test(haystack)) {
          municipality = canonicalizeDavSurMunicipality(candidate);
          break;
        }
      }

      const rawLon = getField(rowObj, ['LONGITUDE', 'LONG', 'LON', 'LNG']);
      const rawLat = getField(rowObj, ['LATITUDE', 'LAT']);
      const coordResult = sanitizeCoordinates(rawLon, rawLat);
      const decodedCoords =
        coordResult.latitude === undefined || coordResult.longitude === undefined
          ? extractExactCoordsFromAddressOrUrl(address, municipality, mapsUrl)
          : null;

      cleanData.push({
        name: centerName,
        category,
        municipality,
        address,
        contact_number: rawContact || null,
        focal_person: focalPerson,
        maps_url: mapsUrl,
        latitude: coordResult.latitude ?? decodedCoords?.latitude ?? null,
        longitude: coordResult.longitude ?? decodedCoords?.longitude ?? null,
      });
    }
  });

  return {
    fileType,
    sheetNames,
    selectedSheet: selectedSheetName,
    totalRows: dataRows.length,
    validRows: cleanData.length,
    anomaliesFixed,
    swappedCoordsCount,
    outOfBoundsCoordsCount,
    trainersDetectedCount,
    assessorsDetectedCount,
    data: cleanData,
    warnings
  };
}
