const { Client } = require('pg');
const fs = require('fs');
const path = require('path');

try {
  const envContent = fs.readFileSync(path.resolve(__dirname, '../.env'), 'utf8');
  envContent.split('\n').forEach(line => {
    const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
    if (match) {
      let key = match[1];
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

const client = new Client({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function seed() {
  await client.connect();
  console.log('Connected to DB for seeding.');

  try {
    // 1. Insert Sectors
    console.log('Seeding Sectors...');
    const sectorsData = [
      'Tourism (Hotel and Restaurant)',
      'Agriculture, Forestry and Fishery',
      'Automotive and Land Transportation',
      'Construction',
      'Electrical and Electronics',
      'Information and Communication Technology (ICT)',
      'Human Health / Health Care',
      'Metals and Engineering',
      'Social, Community Development and Other Services'
    ];

    const sectorMap = {};
    for (const name of sectorsData) {
      const res = await client.query(
        `INSERT INTO sectors (name) VALUES ($1) ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name RETURNING id, name`,
        [name]
      );
      sectorMap[name] = res.rows[0].id;
    }

    // 2. Insert Qualifications
    console.log('Seeding Qualifications...');
    const qualificationsData = [
      { sector: 'Tourism (Hotel and Restaurant)', title: 'Cookery NC II' },
      { sector: 'Tourism (Hotel and Restaurant)', title: 'Bread and Pastry Production NC II' },
      { sector: 'Tourism (Hotel and Restaurant)', title: 'Food and Beverage Services NC II' },
      { sector: 'Tourism (Hotel and Restaurant)', title: 'Housekeeping NC II' },
      { sector: 'Tourism (Hotel and Restaurant)', title: 'Bartending NC II' },
      { sector: 'Agriculture, Forestry and Fishery', title: 'Agricultural Crops Production NC II' },
      { sector: 'Agriculture, Forestry and Fishery', title: 'Organic Agriculture Production NC II' },
      { sector: 'Agriculture, Forestry and Fishery', title: 'Animal Production (Poultry-Chicken) NC II' },
      { sector: 'Automotive and Land Transportation', title: 'Driving NC II' },
      { sector: 'Automotive and Land Transportation', title: 'Automotive Servicing NC I' },
      { sector: 'Automotive and Land Transportation', title: 'Automotive Servicing NC II' },
      { sector: 'Construction', title: 'Tile Setting NC II' },
      { sector: 'Construction', title: 'Carpentry NC II' },
      { sector: 'Construction', title: 'Masonry NC II' },
      { sector: 'Electrical and Electronics', title: 'Electrical Installation and Maintenance NC II' },
      { sector: 'Electrical and Electronics', title: 'Electronic Products Assembly and Servicing NC II' },
      { sector: 'Information and Communication Technology (ICT)', title: 'Computer Systems Servicing NC II' },
      { sector: 'Information and Communication Technology (ICT)', title: 'Visual Graphic Design NC III' },
      { sector: 'Human Health / Health Care', title: 'Caregiving NC II' },
      { sector: 'Human Health / Health Care', title: 'Emergency Medical Services NC II' },
      { sector: 'Metals and Engineering', title: 'Shielded Metal Arc Welding (SMAW) NC I' },
      { sector: 'Metals and Engineering', title: 'Shielded Metal Arc Welding (SMAW) NC II' },
      { sector: 'Metals and Engineering', title: 'Gas Metal Arc Welding (GMAW) NC II' },
      { sector: 'Social, Community Development and Other Services', title: 'Bookkeeping NC III' }
    ];

    const qualMap = {};
    for (const q of qualificationsData) {
      const sectorId = sectorMap[q.sector];
      const res = await client.query(
        `INSERT INTO qualifications (sector_id, title) VALUES ($1, $2) ON CONFLICT (sector_id, title) DO UPDATE SET title = EXCLUDED.title RETURNING id, title`,
        [sectorId, q.title]
      );
      qualMap[q.title] = res.rows[0].id;
    }

    // 3. Insert Institutions
    console.log('Seeding Institutions...');
    const institutionsData = [
      {
        name: 'Provincial Training Center - Davao del Sur (PTC-Digos)',
        region: 'Region XI - Davao',
        province: 'Davao del Sur',
        congressional_district: 'I',
        institution_type: 'Public',
        classification: 'TTI (PTC)',
        address: 'Tres de Mayo, Digos City, Davao del Sur',
        telephone: '(082) 553-2947 / 0917-882-1201',
        center_manager: 'Engr. Remegio G. Mercado',
        longitude: 125.352410,
        latitude: 6.748390,
        is_training_center: true,
        is_assessment_center: true
      },
      {
        name: 'CASUGA Integrated School of Agriculture and Technology, Inc.',
        region: 'Region XI - Davao',
        province: 'Davao del Sur',
        congressional_district: 'II',
        institution_type: 'Private',
        classification: 'TVIs',
        address: 'Poblacion Uno, Bansalan, Davao del Sur',
        telephone: '0919-456-7890',
        center_manager: 'Dr. Maria Victoria Casuga',
        // Swapped in data; trigger should automatically fix to long: 125.321450, lat: 7.102970
        longitude: 7.102970,
        latitude: 125.321450,
        is_training_center: true,
        is_assessment_center: true
      },
      {
        name: 'Agro-Industrial Foundation College of the Philippines (Digos Campus)',
        region: 'Region XI - Davao',
        province: 'Davao del Sur',
        congressional_district: 'I',
        institution_type: 'Private',
        classification: 'HEIs',
        address: 'Rizal Avenue, Digos City, Davao del Sur',
        telephone: '(082) 553-2411',
        center_manager: 'Dean Rodrigo V. Alcantara',
        longitude: 125.357820,
        latitude: 6.755430,
        is_training_center: true,
        is_assessment_center: true
      },
      {
        name: 'Davao del Sur State College - Main Campus',
        region: 'Region XI - Davao',
        province: 'Davao del Sur',
        congressional_district: 'I',
        institution_type: 'Public',
        classification: 'HEIs',
        address: 'Matti, Digos City, Davao del Sur',
        telephone: '(082) 272-0240',
        center_manager: 'Dr. Augie E. Fuentes',
        longitude: 125.329800,
        latitude: 6.772500,
        is_training_center: true,
        is_assessment_center: true
      },
      {
        name: 'Cor Jesu College Technical Training Center',
        region: 'Region XI - Davao',
        province: 'Davao del Sur',
        congressional_district: 'I',
        institution_type: 'Private',
        classification: 'HEIs',
        address: 'Sacred Heart Avenue, Digos City, Davao del Sur',
        telephone: '(082) 553-2433',
        center_manager: 'Bro. Noelvictor Deloria',
        longitude: 125.356200,
        latitude: 6.754100,
        is_training_center: true,
        is_assessment_center: true
      },
      {
        name: 'Sta. Cruz Polytechnic Skills Training Center',
        region: 'Region XI - Davao',
        province: 'Davao del Sur',
        congressional_district: 'I',
        institution_type: 'Public',
        classification: 'LGU',
        address: 'Zone 3, Santa Cruz, Davao del Sur',
        telephone: '0928-112-4455',
        center_manager: 'Hon. Jaime G. Lopez',
        longitude: 125.412300,
        latitude: 6.834500,
        is_training_center: true,
        is_assessment_center: true
      },
      {
        name: 'Padada TVET Institute of Technology',
        region: 'Region XI - Davao',
        province: 'Davao del Sur',
        congressional_district: 'II',
        institution_type: 'Private',
        classification: 'TVIs',
        address: 'National Highway, Northern Paligue, Padada, Davao del Sur',
        telephone: '0939-556-8877',
        center_manager: 'Atty. Carmelo B. Diaz',
        longitude: 125.334100,
        latitude: 6.643200,
        is_training_center: true,
        is_assessment_center: true
      },
      {
        name: 'Matanao Municipal Skills & Livelihood Center',
        region: 'Region XI - Davao',
        province: 'Davao del Sur',
        congressional_district: 'II',
        institution_type: 'Public',
        classification: 'LGU',
        address: 'Poblacion, Matanao, Davao del Sur',
        telephone: '0917-334-9021',
        center_manager: 'Engr. Nelson Tan',
        longitude: 125.234500,
        latitude: 6.698900,
        is_training_center: true,
        is_assessment_center: false
      },
      {
        name: 'Hagonoy Agro-Industrial Skills Academy',
        region: 'Region XI - Davao',
        province: 'Davao del Sur',
        congressional_district: 'I',
        institution_type: 'Private',
        classification: 'TVIs',
        address: 'Guihing, Hagonoy, Davao del Sur',
        telephone: '0918-223-4411',
        center_manager: 'Mrs. Cynthia S. Ramos',
        longitude: 125.378900,
        latitude: 6.685400,
        is_training_center: true,
        is_assessment_center: true
      },
      {
        name: 'Malalag Coastal Fishery & Marine Technical Center',
        region: 'Region XI - Davao',
        province: 'Davao del Sur',
        congressional_district: 'II',
        institution_type: 'Public',
        classification: 'LGU',
        address: 'Poblacion, Malalag, Davao del Sur',
        telephone: '0920-998-1122',
        center_manager: 'Capt. Eduardo Salcedo',
        longitude: 125.398700,
        latitude: 6.592100,
        is_training_center: true,
        is_assessment_center: true
      },
      {
        name: 'Kiblawan Highland Agricultural Skills Institute',
        region: 'Region XI - Davao',
        province: 'Davao del Sur',
        congressional_district: 'II',
        institution_type: 'Public',
        classification: 'TVIs',
        address: 'Poblacion, Kiblawan, Davao del Sur',
        telephone: '0945-887-2233',
        center_manager: 'Pastor Jonathan Real',
        longitude: 125.256700,
        latitude: 6.531200,
        is_training_center: true,
        is_assessment_center: false
      },
      {
        name: 'Sulop Vocational & Technical Training Center',
        region: 'Region XI - Davao',
        province: 'Davao del Sur',
        congressional_district: 'II',
        institution_type: 'Public',
        classification: 'LGU',
        address: 'Poblacion, Sulop, Davao del Sur',
        telephone: '0912-445-6677',
        center_manager: 'Mr. Vicente C. Perez',
        longitude: 125.345600,
        latitude: 6.612300,
        is_training_center: true,
        is_assessment_center: true
      },
      {
        name: 'Digos City Technical Vocational Academy',
        region: 'Region XI - Davao',
        province: 'Davao del Sur',
        congressional_district: 'I',
        institution_type: 'Private',
        classification: 'TVIs',
        address: 'Lapu-Lapu Superhighway, Digos City, Davao del Sur',
        telephone: '(082) 553-1129',
        center_manager: 'Dr. Arthur M. Guingona',
        longitude: 125.351200,
        latitude: 6.758900,
        is_training_center: true,
        is_assessment_center: true
      },
      {
        name: 'Southern Mindanao Computer & Driving Institute',
        region: 'Region XI - Davao',
        province: 'Davao del Sur',
        congressional_district: 'I',
        institution_type: 'Private',
        classification: 'Enterprise/Company',
        address: 'Estrada St., Digos City, Davao del Sur',
        telephone: '0917-701-4452',
        center_manager: 'Mr. Ramon B. Valderrama',
        longitude: 125.354100,
        latitude: 6.751100,
        is_training_center: true,
        is_assessment_center: true
      },
      {
        name: 'Regional Training Center - Davao (Korea-Philippines Voc-Tech)',
        region: 'Region XI - Davao',
        province: 'Davao del Sur',
        congressional_district: 'III',
        institution_type: 'Public',
        classification: 'TTI (RTC)',
        address: 'Buhisan, Tibungco, Davao City / Davao del Sur Corridor',
        telephone: '(082) 238-0007',
        center_manager: 'Engr. Constantino B. Pan',
        longitude: 125.612300,
        latitude: 7.189200,
        is_training_center: true,
        is_assessment_center: true
      }
    ];

    const instMap = {};
    for (const inst of institutionsData) {
      const res = await client.query(
        `INSERT INTO institutions (
          name, region, province, congressional_district, institution_type, classification,
          address, telephone, center_manager, longitude, latitude, is_training_center, is_assessment_center
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
        ON CONFLICT (name, address) DO UPDATE SET
          center_manager = EXCLUDED.center_manager,
          telephone = EXCLUDED.telephone,
          longitude = EXCLUDED.longitude,
          latitude = EXCLUDED.latitude,
          is_training_center = EXCLUDED.is_training_center,
          is_assessment_center = EXCLUDED.is_assessment_center
        RETURNING id, name`,
        [
          inst.name, inst.region, inst.province, inst.congressional_district, inst.institution_type,
          inst.classification, inst.address, inst.telephone, inst.center_manager,
          inst.longitude, inst.latitude, inst.is_training_center, inst.is_assessment_center
        ]
      );
      instMap[inst.name] = res.rows[0].id;
    }

    // 4. Insert Assessment Center Accreditations
    console.log('Seeding Assessment Center Accreditations...');
    const acAccredsData = [
      {
        inst: 'Provincial Training Center - Davao del Sur (PTC-Digos)',
        qual: 'Shielded Metal Arc Welding (SMAW) NC II',
        accred_no: 'AC-SMA0211242401',
        date_accredited: '2024-01-15',
        valid_until: '2027-01-15'
      },
      {
        inst: 'Provincial Training Center - Davao del Sur (PTC-Digos)',
        qual: 'Electrical Installation and Maintenance NC II',
        accred_no: 'AC-EIM0211242402',
        date_accredited: '2023-06-10',
        valid_until: '2026-06-10'
      },
      {
        inst: 'Provincial Training Center - Davao del Sur (PTC-Digos)',
        qual: 'Automotive Servicing NC II',
        accred_no: 'AC-AUT0211242403',
        date_accredited: '2023-11-20',
        valid_until: '2026-11-20'
      },
      {
        inst: 'CASUGA Integrated School of Agriculture and Technology, Inc.',
        qual: 'Organic Agriculture Production NC II',
        accred_no: 'AC-OAP0211242404',
        date_accredited: '2023-08-01',
        valid_until: '2026-08-01'
      },
      {
        inst: 'CASUGA Integrated School of Agriculture and Technology, Inc.',
        qual: 'Agricultural Crops Production NC II',
        accred_no: 'AC-ACP0211242405',
        date_accredited: '2023-12-10',
        valid_until: '2026-12-10'
      },
      {
        inst: 'Agro-Industrial Foundation College of the Philippines (Digos Campus)',
        qual: 'Cookery NC II',
        accred_no: 'AC-CKR0211242406',
        date_accredited: '2024-03-05',
        valid_until: '2027-03-05'
      },
      {
        inst: 'Agro-Industrial Foundation College of the Philippines (Digos Campus)',
        qual: 'Bread and Pastry Production NC II',
        accred_no: 'AC-BPP0211242407',
        date_accredited: '2023-02-14',
        valid_until: '2026-02-14'
      },
      {
        inst: 'Cor Jesu College Technical Training Center',
        qual: 'Computer Systems Servicing NC II',
        accred_no: 'AC-CSS0211242408',
        date_accredited: '2023-09-01',
        valid_until: '2026-09-01'
      },
      {
        inst: 'Cor Jesu College Technical Training Center',
        qual: 'Bookkeeping NC III',
        accred_no: 'AC-BKK0211242409',
        date_accredited: '2021-05-12',
        valid_until: '2024-05-12' // Expired
      },
      {
        inst: 'Davao del Sur State College - Main Campus',
        qual: 'Agricultural Crops Production NC II',
        accred_no: 'AC-ACP0211242410',
        date_accredited: '2024-02-20',
        valid_until: '2027-02-20'
      },
      {
        inst: 'Davao del Sur State College - Main Campus',
        qual: 'Food and Beverage Services NC II',
        accred_no: 'AC-FBS0211242411',
        date_accredited: '2023-10-15',
        valid_until: '2026-10-15'
      },
      {
        inst: 'Sta. Cruz Polytechnic Skills Training Center',
        qual: 'Shielded Metal Arc Welding (SMAW) NC I',
        accred_no: 'AC-SM10211242412',
        date_accredited: '2024-04-10',
        valid_until: '2027-04-10'
      },
      {
        inst: 'Padada TVET Institute of Technology',
        qual: 'Driving NC II',
        accred_no: 'AC-DRV0211242413',
        date_accredited: '2023-07-22',
        valid_until: '2026-07-22'
      },
      {
        inst: 'Southern Mindanao Computer & Driving Institute',
        qual: 'Driving NC II',
        accred_no: 'AC-DRV0211242414',
        date_accredited: '2023-12-05',
        valid_until: '2026-12-05'
      },
      {
        inst: 'Regional Training Center - Davao (Korea-Philippines Voc-Tech)',
        qual: 'Gas Metal Arc Welding (GMAW) NC II',
        accred_no: 'AC-GMW0211242415',
        date_accredited: '2024-01-10',
        valid_until: '2027-01-10'
      },
      {
        inst: 'Regional Training Center - Davao (Korea-Philippines Voc-Tech)',
        qual: 'Electronic Products Assembly and Servicing NC II',
        accred_no: 'AC-EPA0211242416',
        date_accredited: '2024-05-18',
        valid_until: '2027-05-18'
      }
    ];

    for (const ac of acAccredsData) {
      const instId = instMap[ac.inst];
      const qualId = qualMap[ac.qual];
      if (instId && qualId) {
        await client.query(
          `INSERT INTO assessment_center_accreditations (
            institution_id, qualification_id, accreditation_number, date_accredited, valid_until
          ) VALUES ($1, $2, $3, $4, $5)
          ON CONFLICT (accreditation_number) DO UPDATE SET
            date_accredited = EXCLUDED.date_accredited,
            valid_until = EXCLUDED.valid_until`,
          [instId, qualId, ac.accred_no, ac.date_accredited, ac.valid_until]
        );
      }
    }

    // 5. Insert Training Programs (Compendium)
    console.log('Seeding Training Programs...');
    const programsData = [
      {
        inst: 'Provincial Training Center - Davao del Sur (PTC-Digos)',
        sector: 'Metals and Engineering',
        course: 'Shielded Metal Arc Welding (SMAW) NC II',
        duration: '268 Hours',
        program_reg_no: 'WTR-2023-XI-0012',
        date_issued: '2023-01-10',
        status: 'WTR'
      },
      {
        inst: 'Provincial Training Center - Davao del Sur (PTC-Digos)',
        sector: 'Electrical and Electronics',
        course: 'Electrical Installation and Maintenance NC II',
        duration: '196 Hours',
        program_reg_no: 'WTR-2023-XI-0013',
        date_issued: '2023-01-12',
        status: 'WTR'
      },
      {
        inst: 'Provincial Training Center - Davao del Sur (PTC-Digos)',
        sector: 'Automotive and Land Transportation',
        course: 'Automotive Servicing NC II',
        duration: '676 Hours',
        program_reg_no: 'WTR-2022-XI-0045',
        date_issued: '2022-04-15',
        status: 'WTR'
      },
      {
        inst: 'CASUGA Integrated School of Agriculture and Technology, Inc.',
        sector: 'Agriculture, Forestry and Fishery',
        course: 'Organic Agriculture Production NC II',
        duration: '232 Hours',
        program_reg_no: 'WTR-2023-XI-0099',
        date_issued: '2023-03-20',
        status: 'WTR'
      },
      {
        inst: 'CASUGA Integrated School of Agriculture and Technology, Inc.',
        sector: 'Agriculture, Forestry and Fishery',
        course: 'Agricultural Crops Production NC II',
        duration: '336 Hours',
        program_reg_no: 'WTR-2022-XI-0188',
        date_issued: '2022-08-11',
        status: 'WTR'
      },
      {
        inst: 'Agro-Industrial Foundation College of the Philippines (Digos Campus)',
        sector: 'Tourism (Hotel and Restaurant)',
        course: 'Cookery NC II',
        duration: '316 Hours',
        program_reg_no: 'WTR-2023-XI-0210',
        date_issued: '2023-05-02',
        status: 'WTR'
      },
      {
        inst: 'Agro-Industrial Foundation College of the Philippines (Digos Campus)',
        sector: 'Tourism (Hotel and Restaurant)',
        course: 'Bread and Pastry Production NC II',
        duration: '141 Hours',
        program_reg_no: 'WTR-2023-XI-0211',
        date_issued: '2023-05-02',
        status: 'WTR'
      },
      {
        inst: 'Davao del Sur State College - Main Campus',
        sector: 'Tourism (Hotel and Restaurant)',
        course: 'Food and Beverage Services NC II',
        duration: '356 Hours',
        program_reg_no: 'WTR-2023-XI-0312',
        date_issued: '2023-06-18',
        status: 'WTR'
      },
      {
        inst: 'Cor Jesu College Technical Training Center',
        sector: 'Information and Communication Technology (ICT)',
        course: 'Computer Systems Servicing NC II',
        duration: '280 Hours',
        program_reg_no: 'WTR-2022-XI-0401',
        date_issued: '2022-09-01',
        status: 'WTR'
      },
      {
        inst: 'Cor Jesu College Technical Training Center',
        sector: 'Social, Community Development and Other Services',
        course: 'Bookkeeping NC III',
        duration: '292 Hours',
        program_reg_no: 'RTP-2024-XI-0087',
        date_issued: '2024-02-14',
        status: 'Recognized TVET Program (RTP)'
      },
      {
        inst: 'Padada TVET Institute of Technology',
        sector: 'Automotive and Land Transportation',
        course: 'Driving NC II',
        duration: '118 Hours',
        program_reg_no: 'WTR-2023-XI-0512',
        date_issued: '2023-04-25',
        status: 'WTR'
      },
      {
        inst: 'Hagonoy Agro-Industrial Skills Academy',
        sector: 'Agriculture, Forestry and Fishery',
        course: 'Animal Production (Poultry-Chicken) NC II',
        duration: '260 Hours',
        program_reg_no: 'WTR-2023-XI-0610',
        date_issued: '2023-07-15',
        status: 'WTR'
      },
      {
        inst: 'Malalag Coastal Fishery & Marine Technical Center',
        sector: 'Agriculture, Forestry and Fishery',
        course: 'Organic Agriculture Production NC II',
        duration: '232 Hours',
        program_reg_no: 'RTP-2024-XI-0120',
        date_issued: '2024-03-10',
        status: 'Recognized TVET Program (RTP)'
      },
      {
        inst: 'Regional Training Center - Davao (Korea-Philippines Voc-Tech)',
        sector: 'Metals and Engineering',
        course: 'Gas Metal Arc Welding (GMAW) NC II',
        duration: '268 Hours',
        program_reg_no: 'WTR-2023-XI-0777',
        date_issued: '2023-08-20',
        status: 'WTR'
      }
    ];

    for (const prog of programsData) {
      const instId = instMap[prog.inst];
      const sectorId = sectorMap[prog.sector];
      if (instId && sectorId) {
        await client.query(
          `INSERT INTO training_programs (
            institution_id, sector_id, course_name, duration, program_reg_no, date_issued, status
          ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [instId, sectorId, prog.course, prog.duration, prog.program_reg_no, prog.date_issued, prog.status]
        );
      }
    }

    // 6. Insert Practitioners (Assessors and Trainers) with Protected PII
    console.log('Seeding Practitioners & Accreditations (Strict RA 10173 PII Vault)...');
    const practitionersData = [
      {
        full_name: 'Dela Cruz, Juan Paolo Santos',
        home_address: 'Purok Mangga, Brgy. San Jose, Digos City, Davao del Sur',
        sex: 'Male',
        date_of_birth: '1984-06-15',
        educational_attainment: 'BS Mechanical Engineering',
        present_designation: 'Senior TVET Trainer / Lead Assessor',
        company_name: 'Provincial Training Center - Davao del Sur',
        qual: 'Shielded Metal Arc Welding (SMAW) NC II',
        accred_no: 'CA-SMA02112422001',
        date_accredited: '2023-01-20',
        valid_until: '2026-01-20'
      },
      {
        full_name: 'Santos-Magno, Marites Elena',
        home_address: 'Poblacion Dos, Bansalan, Davao del Sur',
        sex: 'Female',
        date_of_birth: '1990-11-23',
        educational_attainment: 'BS Agriculture (Agronomy)',
        present_designation: 'Agriculture Instructor & Farm Manager',
        company_name: 'CASUGA Integrated School of Agriculture',
        qual: 'Organic Agriculture Production NC II',
        accred_no: 'CA-OAP02112422002',
        date_accredited: '2023-04-15',
        valid_until: '2026-04-15'
      },
      {
        full_name: 'Reyes, Christopher Daniel',
        home_address: 'Zone 1, Sta. Cruz, Davao del Sur',
        sex: 'Male',
        date_of_birth: '1979-03-30',
        educational_attainment: 'BS Hotel and Restaurant Management',
        present_designation: 'Executive Chef & Assessor',
        company_name: 'Agro-Industrial Foundation College',
        qual: 'Cookery NC II',
        accred_no: 'CA-CKR02112422003',
        date_accredited: '2024-02-10',
        valid_until: '2027-02-10'
      },
      {
        full_name: 'Bautista, Maria Lourdes G.',
        home_address: 'Rizal Avenue, Digos City, Davao del Sur',
        sex: 'Female',
        date_of_birth: '1988-09-12',
        educational_attainment: 'BS Information Technology, MSCS',
        present_designation: 'IT Department Head & Trainer',
        company_name: 'Cor Jesu College',
        qual: 'Computer Systems Servicing NC II',
        accred_no: 'CA-CSS02112422004',
        date_accredited: '2023-08-01',
        valid_until: '2026-08-01'
      },
      {
        full_name: 'Villanueva, Arnel Ramos',
        home_address: 'Northern Paligue, Padada, Davao del Sur',
        sex: 'Male',
        date_of_birth: '1981-12-05',
        educational_attainment: 'BS Automotive Technology',
        present_designation: 'Fleet Technical Instructor',
        company_name: 'Padada TVET Institute of Technology',
        qual: 'Driving NC II',
        accred_no: 'CA-DRV02112422005',
        date_accredited: '2021-11-10',
        valid_until: '2024-11-10'
      },
      {
        full_name: 'Tan, Jocelyn Lim',
        home_address: 'Brgy. Tres de Mayo, Digos City, Davao del Sur',
        sex: 'Female',
        date_of_birth: '1993-04-18',
        educational_attainment: 'BS Accountancy, CPA',
        present_designation: 'Bookkeeping Facilitator & Assessor',
        company_name: 'Cor Jesu College',
        qual: 'Bookkeeping NC III',
        accred_no: 'CA-BKK02112422006',
        date_accredited: '2024-01-05',
        valid_until: '2027-01-05'
      },
      {
        full_name: 'Alvarez, Reynaldo Gomez',
        home_address: 'Guihing, Hagonoy, Davao del Sur',
        sex: 'Male',
        date_of_birth: '1975-07-25',
        educational_attainment: 'BS Electrical Engineering, REE',
        present_designation: 'Master Electrician & Assessor',
        company_name: 'Provincial Training Center - Davao del Sur',
        qual: 'Electrical Installation and Maintenance NC II',
        accred_no: 'CA-EIM02112422007',
        date_accredited: '2022-09-18',
        valid_until: '2025-09-18'
      },
      {
        full_name: 'Fernandez, Grace Joy Pascual',
        home_address: 'Poblacion, Malalag, Davao del Sur',
        sex: 'Female',
        date_of_birth: '1991-01-08',
        educational_attainment: 'BS Food Technology',
        present_designation: 'Pastry Chef & Technical Trainor',
        company_name: 'Agro-Industrial Foundation College',
        qual: 'Bread and Pastry Production NC II',
        accred_no: 'CA-BPP02112422008',
        date_accredited: '2023-05-14',
        valid_until: '2026-05-14'
      },
      {
        full_name: 'Mercado, Rodrigo Kenneth',
        home_address: 'Matti, Digos City, Davao del Sur',
        sex: 'Male',
        date_of_birth: '1986-10-02',
        educational_attainment: 'BS Agriculture (Horticulture)',
        present_designation: 'Farm School Trainer & Competency Assessor',
        company_name: 'Davao del Sur State College',
        qual: 'Agricultural Crops Production NC II',
        accred_no: 'CA-ACP02112422009',
        date_accredited: '2023-03-11',
        valid_until: '2026-03-11'
      },
      {
        full_name: 'Geronimo, Liezl Mae',
        home_address: 'Zone 3, Santa Cruz, Davao del Sur',
        sex: 'Female',
        date_of_birth: '1995-08-20',
        educational_attainment: 'BS Nursing, RN',
        present_designation: 'Healthcare Trainer',
        company_name: 'Sta. Cruz Polytechnic Skills Training Center',
        qual: 'Caregiving NC II',
        accred_no: 'CA-CGV02112422010',
        date_accredited: '2024-04-01',
        valid_until: '2027-04-01'
      }
    ];

    for (const p of practitionersData) {
      const pRes = await client.query(
        `INSERT INTO practitioners (
          full_name, home_address, sex, date_of_birth, educational_attainment,
          present_designation, company_name
        ) VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING id`,
        [p.full_name, p.home_address, p.sex, p.date_of_birth, p.educational_attainment, p.present_designation, p.company_name]
      );
      const pracId = pRes.rows[0].id;
      const qualId = qualMap[p.qual];

      if (qualId) {
        await client.query(
          `INSERT INTO practitioner_accreditations (
            practitioner_id, qualification_id, accreditation_number, date_accredited, valid_until
          ) VALUES ($1, $2, $3, $4, $5)
          ON CONFLICT (accreditation_number) DO UPDATE SET
            date_accredited = EXCLUDED.date_accredited,
            valid_until = EXCLUDED.valid_until`,
          [pracId, qualId, p.accred_no, p.date_accredited, p.valid_until]
        );
      }
    }

    // 7. Audit Log Seed
    await client.query(
      `INSERT INTO audit_logs (actor_user_id, action, target_table, metadata)
       VALUES ($1, $2, $3, $4)`,
      [
        'system_init',
        'SYSTEM_SEED_INITIALIZATION',
        'institutions,practitioners,qualifications',
        JSON.stringify({ note: 'Seeded initial master TVET Davao del Sur compendium and GIS registry', timestamp: new Date().toISOString() })
      ]
    );

    console.log('Seeding completed successfully!');
  } catch (err) {
    console.error('Error during seeding:', err);
  } finally {
    await client.end();
  }
}

seed();
