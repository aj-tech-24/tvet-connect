const OLC_ALPHABET = '23456789CFGHJMPQRVWX';

const MUNICIPALITY_REF_COORDS: Record<string, [number, number]> = {
  'Digos City': [6.7497, 125.3572],
  Bansalan: [6.7858, 125.2142],
  'Sta. Cruz': [6.8358, 125.4126],
  Matanao: [6.6942, 125.2492],
  Hagonoy: [6.6872, 125.3108],
  Malalag: [6.5936, 125.4014],
  Sulop: [6.5978, 125.3442],
  Kiblawan: [6.5658, 125.2486],
  Magsaysay: [6.7647, 125.1844],
};

const DEFAULT_DAVSUR_REF: [number, number] = [6.72, 125.32];

function decodeFullOlc(fullCode: string): [number, number] | null {
  const clean = fullCode.replace(/\+/g, '').toUpperCase();
  if (clean.length < 8) return null;

  let lat = 0;
  let lng = 0;
  let latRes = 20;
  let lngRes = 20;

  for (let i = 0; i < Math.min(clean.length, 10); i += 2) {
    const latIdx = OLC_ALPHABET.indexOf(clean[i]);
    const lngIdx = OLC_ALPHABET.indexOf(clean[i + 1]);
    if (latIdx < 0 || lngIdx < 0) return null;
    lat += latIdx * latRes;
    lng += lngIdx * lngRes;
    latRes /= 20;
    lngRes /= 20;
  }

  // Center of the decoded grid cell
  const centerLat = lat - 90 + latRes * 10;
  const centerLng = lng - 180 + lngRes * 10;
  return [Number(centerLat.toFixed(6)), Number(centerLng.toFixed(6))];
}

/**
 * Extracts and decodes an Open Location Code (Google Plus Code) from an address string
 * (e.g., "P659+R3F, Matanao, Davao del Sur" or "HCR2+C76, Municipal Hall, Malalag").
 * Also supports extracting `@lat,lng` from Google Maps URLs if present.
 */
export function extractExactCoordsFromAddressOrUrl(
  address?: string | null,
  municipality?: string | null,
  mapsUrl?: string | null
): { latitude: number; longitude: number } | null {
  // 1. Check explicit @lat,lng in mapsUrl if provided
  if (mapsUrl) {
    const atMatch = mapsUrl.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
    if (atMatch) {
      const lat = parseFloat(atMatch[1]);
      const lng = parseFloat(atMatch[2]);
      if (lat >= 4 && lat <= 21.5 && lng >= 116 && lng <= 127.5) {
        return { latitude: lat, longitude: lng };
      }
    }
  }

  if (!address) return null;

  // 2. Match full 8+ char Plus Code (e.g. 6QR7P659+R3F)
  const fullMatch = address.match(/\b([23456789CFGHJMPQRVWX]{4,8}\+[23456789CFGHJMPQRVWX]{2,4})\b/i);
  if (!fullMatch) return null;

  const code = fullMatch[1].toUpperCase();
  const plusIndex = code.indexOf('+');

  if (plusIndex >= 8) {
    const decoded = decodeFullOlc(code);
    return decoded ? { latitude: decoded[0], longitude: decoded[1] } : null;
  }

  // Short Plus Code (4 chars before '+'): recover using municipality or Davao del Sur reference
  if (plusIndex === 4) {
    const [refLat, refLng] =
      (municipality && MUNICIPALITY_REF_COORDS[municipality]) || DEFAULT_DAVSUR_REF;

    let latVal = Math.floor((refLat + 90) * 8000);
    let lngVal = Math.floor((refLng + 180) * 8000);
    const digits: [string, string][] = [];
    for (let i = 0; i < 5; i++) {
      digits.unshift([OLC_ALPHABET[latVal % 20], OLC_ALPHABET[lngVal % 20]]);
      latVal = Math.floor(latVal / 20);
      lngVal = Math.floor(lngVal / 20);
    }

    const cLatIdx = OLC_ALPHABET.indexOf(digits[1][0]);
    const cLngIdx = OLC_ALPHABET.indexOf(digits[1][1]);

    let best: { latitude: number; longitude: number } | null = null;
    let bestDist = Infinity;

    for (let dLat = -1; dLat <= 1; dLat++) {
      for (let dLng = -1; dLng <= 1; dLng++) {
        const latChar = OLC_ALPHABET[cLatIdx + dLat];
        const lngChar = OLC_ALPHABET[cLngIdx + dLng];
        if (!latChar || !lngChar) continue;
        const prefix = `${digits[0][0]}${digits[0][1]}${latChar}${lngChar}`;
        const decoded = decodeFullOlc(`${prefix}${code}`);
        if (!decoded) continue;
        const dist = Math.hypot(decoded[0] - refLat, decoded[1] - refLng);
        if (dist < bestDist) {
          bestDist = dist;
          best = { latitude: decoded[0], longitude: decoded[1] };
        }
      }
    }

    return best;
  }

  return null;
}
