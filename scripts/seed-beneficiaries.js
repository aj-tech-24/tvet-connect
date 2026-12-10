const { Client } = require('pg');
const fs = require('fs');
const path = require('path');

try {
  const envContent = fs.readFileSync(path.resolve(__dirname, '../.env'), 'utf8');
  envContent.split('\n').forEach((line) => {
    const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
    if (match) {
      const key = match[1];
      let value = match[2] || '';
      if (value.startsWith('"') && value.endsWith('"')) {
        value = value.slice(1, -1);
      }
      process.env[key] = value;
    }
  });
} catch (e) {
  console.log('No .env file found or error reading .env:', e.message);
}

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('Missing DATABASE_URL in environment');
  process.exit(1);
}

const DISTRICT_BY_MUNI = {
  'Digos City': '1st',
  Bansalan: '1st',
  Hagonoy: '1st',
  Magsaysay: '1st',
  Matanao: '1st',
  'Sta. Cruz': '1st',
  Kiblawan: '2nd',
  Malalag: '2nd',
  Padada: '2nd',
  Sulop: '2nd',
};

// Initial 232-barangay dataset from Consolidated Excel sheet
const SEED_ROWS = [
  [1, 'Digos City', 'Aplaya', 364],
  [2, 'Digos City', 'Balabag', 9],
  [3, 'Digos City', 'Binaton', 33],
  [4, 'Digos City', 'Cogon', 267],
  [5, 'Digos City', 'Colorado', 34],
  [6, 'Digos City', 'Dawis', 163],
  [7, 'Digos City', 'Dulangan', 60],
  [8, 'Digos City', 'Goma', 36],
  [9, 'Digos City', 'Igpit', 82],
  [10, 'Digos City', 'Kapatagan', 70],
  [11, 'Digos City', 'Kiagot', 69],
  [12, 'Digos City', 'Lungag', 8],
  [13, 'Digos City', 'Mahayahay', 0],
  [14, 'Digos City', 'Matti', 85],
  [15, 'Digos City', 'Ruparan', 109],
  [16, 'Digos City', 'San Agustin', 98],
  [17, 'Digos City', 'San Jose', 190],
  [18, 'Digos City', 'San Miguel', 230],
  [19, 'Digos City', 'San Roque', 27],
  [20, 'Digos City', 'Sinawilan', 107],
  [21, 'Digos City', 'Soong', 39],
  [22, 'Digos City', 'Tiguman', 78],
  [23, 'Digos City', 'Tres de Mayo', 344],
  [24, 'Digos City', 'Zone 1', 261],
  [25, 'Digos City', 'Zone 2', 173],
  [26, 'Digos City', 'Zone 3', 238],
  [27, 'Bansalan', 'Alegre', 20],
  [28, 'Bansalan', 'Alta Vista', 0],
  [29, 'Bansalan', 'Anonang', 20],
  [30, 'Bansalan', 'Bitaug', 4],
  [31, 'Bansalan', 'Bonifacio', 56],
  [32, 'Bansalan', 'Buenavista', 25],
  [33, 'Bansalan', 'Darapuay', 6],
  [34, 'Bansalan', 'Dolo', 35],
  [35, 'Bansalan', 'Eman', 55],
  [36, 'Bansalan', 'Kinuskusan', 8],
  [37, 'Bansalan', 'Libertad', 34],
  [38, 'Bansalan', 'Linawan', 15],
  [39, 'Bansalan', 'Mabuhay', 38],
  [40, 'Bansalan', 'Mabunga', 19],
  [41, 'Bansalan', 'Managa', 240],
  [42, 'Bansalan', 'Marber', 50],
  [43, 'Bansalan', 'New Clarin', 57],
  [44, 'Bansalan', 'Poblacion', 874],
  [45, 'Bansalan', 'Poblacion Dos', 102],
  [46, 'Bansalan', 'Rizal', 85],
  [47, 'Bansalan', 'Santo Niño', 19],
  [48, 'Bansalan', 'Sibayan', 12],
  [49, 'Bansalan', 'Tinongtongan', 6],
  [50, 'Bansalan', 'Tubod', 36],
  [51, 'Bansalan', 'Union', 42],
  [52, 'Hagonoy', 'Balutakay', 74],
  [53, 'Hagonoy', 'Clib', 3],
  [54, 'Hagonoy', 'Guihing', 399],
  [55, 'Hagonoy', 'Guihing Aplaya', 6],
  [56, 'Hagonoy', 'Hagonoy Crossing', 32],
  [57, 'Hagonoy', 'Kibuaya', 53],
  [58, 'Hagonoy', 'La Union', 17],
  [59, 'Hagonoy', 'Lanuro', 22],
  [60, 'Hagonoy', 'Lapulabao', 26],
  [61, 'Hagonoy', 'Leling', 39],
  [62, 'Hagonoy', 'Mahayahay', 45],
  [63, 'Hagonoy', 'Malabang Damsite', 13],
  [64, 'Hagonoy', 'Maliit Digos', 1],
  [65, 'Hagonoy', 'New Quezon', 0],
  [66, 'Hagonoy', 'Paligue', 228],
  [67, 'Hagonoy', 'Poblacion', 9],
  [68, 'Hagonoy', 'Sacub', 39],
  [69, 'Hagonoy', 'San Guillermo', 3],
  [70, 'Hagonoy', 'San Isidro', 120],
  [71, 'Hagonoy', 'Sinayawan', 86],
  [72, 'Hagonoy', 'Tologan', 138],
  [73, 'Kiblawan', 'Abnate', 0],
  [74, 'Kiblawan', 'Bagong Negros', 3],
  [75, 'Kiblawan', 'Bagong Silang', 2],
  [76, 'Kiblawan', 'Bagumbayan', 83],
  [77, 'Kiblawan', 'Balasiao', 17],
  [78, 'Kiblawan', 'Bonifacio', 56],
  [79, 'Kiblawan', 'Bulol-Salo', 0],
  [80, 'Kiblawan', 'Bunot', 0],
  [81, 'Kiblawan', 'Cogon-Bacaca', 3],
  [82, 'Kiblawan', 'Dapok', 6],
  [83, 'Kiblawan', 'Ihan', 24],
  [84, 'Kiblawan', 'Kibongbong', 4],
  [85, 'Kiblawan', 'Kimlawis', 5],
  [86, 'Kiblawan', 'Kisulan', 11],
  [87, 'Kiblawan', 'Lati-an', 9],
  [88, 'Kiblawan', 'Manual', 14],
  [89, 'Kiblawan', 'Maraga-a', 13],
  [90, 'Kiblawan', 'Molopolo', 1],
  [91, 'Kiblawan', 'New Sibonga', 19],
  [92, 'Kiblawan', 'Panaglib', 0],
  [93, 'Kiblawan', 'Pasig', 8],
  [94, 'Kiblawan', 'Poblacion', 0],
  [95, 'Kiblawan', 'Pocaleel', 7],
  [96, 'Kiblawan', 'San Isidro', 120],
  [97, 'Kiblawan', 'San Jose', 190],
  [98, 'Kiblawan', 'San Pedro', 18],
  [99, 'Kiblawan', 'Santo Niño', 19],
  [100, 'Kiblawan', 'Tacub', 0],
  [101, 'Kiblawan', 'Tacul', 22],
  [102, 'Kiblawan', 'Waterfall', 16],
  [103, 'Magsaysay', 'Bacungan', 31],
  [104, 'Magsaysay', 'Balnate', 26],
  [105, 'Magsaysay', 'Barayong', 67],
  [106, 'Magsaysay', 'Blocon', 10],
  [107, 'Magsaysay', 'Dalawinon', 15],
  [108, 'Magsaysay', 'Dalumay', 9],
  [109, 'Magsaysay', 'Glamang', 2],
  [110, 'Magsaysay', 'Kanapulo', 11],
  [111, 'Magsaysay', 'Kasuga', 15],
  [112, 'Magsaysay', 'Lower Bala', 18],
  [113, 'Magsaysay', 'Mabini', 48],
  [114, 'Magsaysay', 'Maibo', 6],
  [115, 'Magsaysay', 'Malawanit', 4],
  [116, 'Magsaysay', 'Malongon', 6],
  [117, 'Magsaysay', 'New Ilocos', 21],
  [118, 'Magsaysay', 'New Opon', 7],
  [119, 'Magsaysay', 'Poblacion', 2],
  [120, 'Magsaysay', 'San Isidro', 120],
  [121, 'Magsaysay', 'San Miguel', 230],
  [122, 'Magsaysay', 'Tacul', 22],
  [123, 'Magsaysay', 'Tagaytay', 8],
  [124, 'Magsaysay', 'Upper Bala', 12],
  [125, 'Malalag', 'Bagumbayan', 83],
  [126, 'Malalag', 'Baybay', 134],
  [127, 'Malalag', 'Bolton', 25],
  [128, 'Malalag', 'Bulacan', 139],
  [129, 'Malalag', 'Caputian', 39],
  [130, 'Malalag', 'Ibo', 25],
  [131, 'Malalag', 'Kiblagon', 56],
  [132, 'Malalag', 'Lapu-Lapu', 7],
  [133, 'Malalag', 'Mabini', 48],
  [134, 'Malalag', 'New Baclayon', 114],
  [135, 'Malalag', 'Pitu', 23],
  [136, 'Malalag', 'Poblacion', 0],
  [137, 'Malalag', 'Rizal', 85],
  [138, 'Malalag', 'San Isidro', 120],
  [139, 'Malalag', 'Tagansule', 56],
  [140, 'Matanao', 'Asbang', 0],
  [141, 'Matanao', 'Asinan', 1],
  [142, 'Matanao', 'Bagumbayan', 83],
  [143, 'Matanao', 'Bangkal', 16],
  [144, 'Matanao', 'Buas', 0],
  [145, 'Matanao', 'Buri', 32],
  [146, 'Matanao', 'Cabligan', 14],
  [147, 'Matanao', 'Camanchiles', 35],
  [148, 'Matanao', 'Ceboza', 7],
  [149, 'Matanao', 'Colonsabak', 2],
  [150, 'Matanao', 'Dongan-Pekong', 3],
  [151, 'Matanao', 'Kabasagan', 2],
  [152, 'Matanao', 'Kapok', 0],
  [153, 'Matanao', 'Kauswagan', 9],
  [154, 'Matanao', 'Kibao', 3],
  [155, 'Matanao', 'La Suerte', 5],
  [156, 'Matanao', 'Langa-an', 60],
  [157, 'Matanao', 'Lower Marber', 1],
  [158, 'Matanao', 'Manga', 87],
  [159, 'Matanao', 'New Katipunan', 35],
  [160, 'Matanao', 'New Murcia', 76],
  [161, 'Matanao', 'New Visayas', 15],
  [162, 'Matanao', 'Poblacion', 1],
  [163, 'Matanao', 'Saboy', 5],
  [164, 'Matanao', 'San Jose', 190],
  [165, 'Matanao', 'San Miguel', 230],
  [166, 'Matanao', 'San Vicente', 10],
  [167, 'Matanao', 'Saub', 0],
  [168, 'Matanao', 'Sinaragan', 14],
  [169, 'Matanao', 'Sinawilan', 107],
  [170, 'Matanao', 'Tamlangon', 27],
  [171, 'Matanao', 'Tibongbong', 9],
  [172, 'Matanao', 'Towak', 18],
  [173, 'Padada', 'Almendras', 122],
  [174, 'Padada', 'Don Sergio Osmeña, Sr.', 51],
  [175, 'Padada', 'Harada Butai', 102],
  [176, 'Padada', 'Lower Katipunan', 16],
  [177, 'Padada', 'Lower Limonzo', 55],
  [178, 'Padada', 'Lower Malinao', 15],
  [179, 'Padada', 'N C Ordaneza District', 38],
  [180, 'Padada', 'Northern Paligue', 76],
  [181, 'Padada', 'Palili', 73],
  [182, 'Padada', 'Piape', 107],
  [183, 'Padada', 'Punta Piape', 64],
  [184, 'Padada', 'Quirino District', 79],
  [185, 'Padada', 'San Isidro', 120],
  [186, 'Padada', 'Southern Paligue', 60],
  [187, 'Padada', 'Tulogan', 50],
  [188, 'Padada', 'Upper Limonzo', 95],
  [189, 'Padada', 'Upper Malinao', 46],
  [190, 'Sulop', 'Balasinon', 20],
  [191, 'Sulop', 'Buguis', 4],
  [192, 'Sulop', 'Carre', 7],
  [193, 'Sulop', 'Clib', 3],
  [194, 'Sulop', 'Harada Butai', 102],
  [195, 'Sulop', 'Katipunan', 78],
  [196, 'Sulop', 'Kiblagon', 56],
  [197, 'Sulop', 'Labon', 4],
  [198, 'Sulop', 'Laperas', 2],
  [199, 'Sulop', 'Lapla', 8],
  [200, 'Sulop', 'Litos', 13],
  [201, 'Sulop', 'Luparan', 23],
  [202, 'Sulop', 'Mckinley', 13],
  [203, 'Sulop', 'New Cebu', 7],
  [204, 'Sulop', 'Osmeña', 57],
  [205, 'Sulop', 'Palili', 73],
  [206, 'Sulop', 'Parame', 0],
  [207, 'Sulop', 'Poblacion', 0],
  [208, 'Sulop', 'Roxas', 5],
  [209, 'Sulop', 'Solongvale', 13],
  [210, 'Sulop', 'Tagolilong', 4],
  [211, 'Sulop', 'Tala-o', 19],
  [212, 'Sulop', 'Talas', 35],
  [213, 'Sulop', 'Tanwalang', 8],
  [214, 'Sulop', 'Waterfall', 16],
  [215, 'Sta. Cruz', 'Astorga', 34],
  [216, 'Sta. Cruz', 'Bato', 70],
  [217, 'Sta. Cruz', 'Coronon', 38],
  [218, 'Sta. Cruz', 'Darong', 5],
  [219, 'Sta. Cruz', 'Inawayan', 5],
  [220, 'Sta. Cruz', 'Jose Rizal', 1],
  [221, 'Sta. Cruz', 'Matutungan', 3],
  [222, 'Sta. Cruz', 'Melilia', 5],
  [223, 'Sta. Cruz', 'Saliducon', 3],
  [224, 'Sta. Cruz', 'Sibulan', 13],
  [225, 'Sta. Cruz', 'Sinoron', 23],
  [226, 'Sta. Cruz', 'Tagabuli', 13],
  [227, 'Sta. Cruz', 'Tibolo', 162],
  [228, 'Sta. Cruz', 'Tuban', 48],
  [229, 'Sta. Cruz', 'Zone I', 35],
  [230, 'Sta. Cruz', 'Zone II', 69],
  [231, 'Sta. Cruz', 'Zone III', 49],
  [232, 'Sta. Cruz', 'Zone IV', 13],
];

async function run() {
  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
  });

  try {
    await client.connect();
    console.log('Connected to database for barangay_beneficiaries seed...');

    const sourceNos = SEED_ROWS.map((r) => r[0]);
    const municipalities = SEED_ROWS.map((r) => r[1]);
    const districts = SEED_ROWS.map((r) => DISTRICT_BY_MUNI[r[1]] || '1st');
    const barangays = SEED_ROWS.map((r) => r[2]);
    const counts = SEED_ROWS.map((r) => r[3]);

    await client.query('BEGIN');
    const res = await client.query(
      `INSERT INTO barangay_beneficiaries (
         source_no, municipality, congressional_district, barangay, beneficiaries_trained, updated_by, updated_at
       )
       SELECT
         u.source_no, u.municipality, u.district, u.barangay, u.cnt, 'seed-script', NOW()
       FROM unnest($1::int[], $2::text[], $3::text[], $4::text[], $5::int[])
         AS u(source_no, municipality, district, barangay, cnt)
       ON CONFLICT (municipality, barangay) DO UPDATE SET
         source_no = EXCLUDED.source_no,
         congressional_district = EXCLUDED.congressional_district,
         beneficiaries_trained = EXCLUDED.beneficiaries_trained,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()
       RETURNING id`,
      [sourceNos, municipalities, districts, barangays, counts]
    );
    await client.query('COMMIT');
    console.log(`Seeded ${res.rowCount} barangay_beneficiaries rows successfully!`);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Seed failed:', err.message);
    process.exit(1);
  } finally {
    await client.end();
  }
}

run();
