import bcrypt from 'bcryptjs';
import { dbStore } from './store.ts';

export async function seedIfEmpty(): Promise<void> {
  if (process.env.SEED_DEMO_DATA === 'false') {
    return;
  }

  const existingUsers = await dbStore.count('users');
  if (existingUsers > 0) {
    return;
  }

  console.log('[EcoGuardian Seed] Initializing baseline accounts and explicitly tagged demonstration records...');

  const adminHash = await bcrypt.hash('Admin@123', 10);
  const citizenHash = await bcrypt.hash('Citizen@123', 10);

  const adminUser = await dbStore.insert('users', {
    name: 'Dr. Kavitha Nair',
    email: 'admin@ecoguardian.org',
    passwordHash: adminHash,
    role: 'admin',
    zone: 'Bellandur Watershed',
  });

  const citizenUser = await dbStore.insert('users', {
    name: 'Arjun Menon',
    email: 'citizen@ecoguardian.org',
    passwordHash: citizenHash,
    role: 'citizen',
    zone: 'Hebbal Lake Corridor',
  });

  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  const sampleComplaints = [
    {
      complaintId: 'EG-2026-1001',
      citizenId: citizenUser._id,
      citizenName: 'Arjun Menon',
      title: 'Persistent chemical foam accumulation along Bellandur spillway channel',
      description:
        'Thick white froth and pungent odor observed along the eastern spillway channel after morning discharge. Froth rises over the culvert barrier and blows onto the adjacent service road.',
      category: 'Water Pollution',
      locationName: 'Bellandur Eastern Spillway, Outer Ring Corridor',
      zone: 'Bellandur Watershed',
      coordinates: { lat: 12.9304, lng: 77.6784 },
      imageUrl: '/src/assets/images/field_water_sampling_1793544447501.jpg',
      priority: 'Critical',
      status: 'Action in Progress',
      assignedDepartment: 'Watershed & Hydrology Unit',
      aiAssessment: {
        classifiedCategory: 'Water Pollution',
        confidenceLevel: 'High',
        confidenceScore: 91,
        preliminaryPriority: 'Critical',
        analysisMethod: 'rule_based_fallback',
        suggestedActions: [
          'Collect grab water samples for laboratory pH, Dissolved Oxygen, and surfactant testing',
          'Inspect upstream stormwater outfalls and industrial discharge points',
        ],
        disclaimer:
          'Preliminary classification based on reported surface foaming cues; laboratory chemical analysis required.',
      },
      dataOrigin: 'demonstration',
      createdAt: new Date(now - 95 * dayMs).toISOString(),
    },
    {
      complaintId: 'EG-2026-1002',
      citizenId: citizenUser._id,
      citizenName: 'Arjun Menon',
      title: 'Untreated sewage inflow and dead fish spotted near Bellandur inlet gate',
      description:
        'Discolored dark grey wastewater entering through storm drain #4 near the western inlet gate, accompanied by dead fish along the reed bank.',
      category: 'Water Pollution',
      locationName: 'Bellandur West Inlet Gate 4',
      zone: 'Bellandur Watershed',
      coordinates: { lat: 12.9342, lng: 77.6698 },
      imageUrl: '/src/assets/images/field_water_sampling_1793544447501.jpg',
      priority: 'Critical',
      status: 'Assigned to Department',
      assignedDepartment: 'Watershed & Hydrology Unit',
      aiAssessment: {
        classifiedCategory: 'Water Pollution',
        confidenceLevel: 'High',
        confidenceScore: 89,
        preliminaryPriority: 'Critical',
        analysisMethod: 'rule_based_fallback',
        suggestedActions: [
          'Measure Dissolved Oxygen (DO) and ammonia levels immediately',
          'Divert bypassed sewage inflow to nearest STP interception chamber',
        ],
        disclaimer: 'Preliminary assessment; field dissolved oxygen probe verification required.',
      },
      dataOrigin: 'demonstration',
      createdAt: new Date(now - 68 * dayMs).toISOString(),
    },
    {
      complaintId: 'EG-2026-1003',
      citizenId: citizenUser._id,
      citizenName: 'Arjun Menon',
      title: 'Plastic and mixed industrial packaging waste dumped along wetland buffer',
      description:
        'Large mounds of shredded plastic film, discarded packaging sacks, and construction rubble dumped overnight inside the 30-meter wetland buffer zone.',
      category: 'Waste Pollution',
      locationName: 'Bellandur Bund Service Track',
      zone: 'Bellandur Watershed',
      coordinates: { lat: 12.9288, lng: 77.6745 },
      imageUrl: '',
      priority: 'High',
      status: 'Under Review',
      assignedDepartment: 'Municipal Solid Waste Division',
      aiAssessment: {
        classifiedCategory: 'Waste Pollution',
        confidenceLevel: 'Moderate',
        confidenceScore: 78,
        preliminaryPriority: 'High',
        analysisMethod: 'rule_based_fallback',
        suggestedActions: [
          'Deploy segregated solid-waste clearance vehicle before rainfall washes debris into channel',
          'Install physical bollards along wetland bund access point',
        ],
        disclaimer: 'Preliminary triage suggestion based on reported dumping observation.',
      },
      dataOrigin: 'demonstration',
      createdAt: new Date(now - 44 * dayMs).toISOString(),
    },
    {
      complaintId: 'EG-2026-1004',
      citizenId: citizenUser._id,
      citizenName: 'Arjun Menon',
      title: 'Dense black smoke plume from unauthorized nighttime scrap burning',
      description:
        'Thick black smoke and acrid rubber/wire burning smell rising from vacant plot behind Phase 2 industrial estate between 6 PM and 9 PM.',
      category: 'Air Pollution',
      locationName: 'Peenya Phase II Cross Road 7',
      zone: 'Peenya Industrial Belt',
      coordinates: { lat: 13.0285, lng: 77.5197 },
      imageUrl: '',
      priority: 'Critical',
      status: 'Verified',
      assignedDepartment: 'Air Quality Control Board',
      aiAssessment: {
        classifiedCategory: 'Air Pollution',
        confidenceLevel: 'High',
        confidenceScore: 88,
        preliminaryPriority: 'Critical',
        analysisMethod: 'rule_based_fallback',
        suggestedActions: [
          'Dispatch evening enforcement patrol to halt open cable/scrap combustion',
          'Compare downwind PM2.5 spike logs from Peenya monitoring station',
        ],
        disclaimer: 'Preliminary assessment; ambient particulate concentration requires sensor verification.',
      },
      dataOrigin: 'demonstration',
      createdAt: new Date(now - 36 * dayMs).toISOString(),
    },
    {
      complaintId: 'EG-2026-1005',
      citizenId: citizenUser._id,
      citizenName: 'Arjun Menon',
      title: 'Unfiltered boiler stack soot emission coating nearby residential roofs',
      description:
        'Continuous dark grey soot emission from small foundry chimney causing fine ash deposition on adjacent street trees and balconies.',
      category: 'Air Pollution',
      locationName: 'Peenya 4th Main Industrial Sector',
      zone: 'Peenya Industrial Belt',
      coordinates: { lat: 13.0318, lng: 77.5152 },
      imageUrl: '',
      priority: 'High',
      status: 'Assigned to Department',
      assignedDepartment: 'Air Quality Control Board',
      aiAssessment: {
        classifiedCategory: 'Air Pollution',
        confidenceLevel: 'Moderate',
        confidenceScore: 81,
        preliminaryPriority: 'High',
        analysisMethod: 'rule_based_fallback',
        suggestedActions: [
          'Audit stack scrubber compliance and emission logbooks at facility',
        ],
        disclaimer: 'Preliminary triage output; stack emission audit required.',
      },
      dataOrigin: 'demonstration',
      createdAt: new Date(now - 21 * dayMs).toISOString(),
    },
    {
      complaintId: 'EG-2026-1006',
      citizenId: citizenUser._id,
      citizenName: 'Arjun Menon',
      title: 'Unauthorized felling of four mature rain trees along greenway corridor',
      description:
        'Four healthy mature rain trees cut down early morning without public forestry notice board; Fresh stumps and sawn branches stacked near footpath.',
      category: 'Vegetation Loss',
      locationName: 'Cubbon Park Northern Perimeter Link',
      zone: 'Cubbon Canopy Zone',
      coordinates: { lat: 12.9779, lng: 77.5952 },
      imageUrl: '/src/assets/images/urban_air_canopy_1793544447455.jpg',
      priority: 'High',
      status: 'Resolved',
      assignedDepartment: 'Forestry & Urban Canopy Dept',
      aiAssessment: {
        classifiedCategory: 'Vegetation Loss',
        confidenceLevel: 'High',
        confidenceScore: 86,
        preliminaryPriority: 'High',
        analysisMethod: 'rule_based_fallback',
        suggestedActions: [
          'Verify tree-felling permit registry with Urban Tree Officer',
          'Enforce 1:10 native sapling compensatory planting order',
        ],
        disclaimer: 'Preliminary triage suggestion.',
      },
      dataOrigin: 'demonstration',
      createdAt: new Date(now - 15 * dayMs).toISOString(),
    },
    {
      complaintId: 'EG-2026-1007',
      citizenId: citizenUser._id,
      citizenName: 'Arjun Menon',
      title: 'Severe stormwater culvert blockage and knee-deep road waterlogging',
      description:
        'Primary storm drain grate choked with silt and plastic debris, causing stagnant water accumulation across 150 meters of low-lying arterial junction after moderate rain.',
      category: 'Flooding & Waterlogging',
      locationName: 'Koramangala 4th Block Storm Drain Sluice',
      zone: 'Koramangala Floodplain',
      coordinates: { lat: 12.9352, lng: 77.6245 },
      imageUrl: '',
      priority: 'High',
      status: 'Action in Progress',
      assignedDepartment: 'Stormwater & Flood Response',
      aiAssessment: {
        classifiedCategory: 'Flooding & Waterlogging',
        confidenceLevel: 'High',
        confidenceScore: 87,
        preliminaryPriority: 'High',
        analysisMethod: 'rule_based_fallback',
        suggestedActions: [
          'Clear culvert grate obstruction and deploy suction desilting unit',
          'Monitor downstream Rajakaluve water level gauge',
        ],
        disclaimer: 'Preliminary assessment based on citizen field report.',
      },
      dataOrigin: 'demonstration',
      createdAt: new Date(now - 9 * dayMs).toISOString(),
    },
    {
      complaintId: 'EG-2026-1008',
      citizenId: citizenUser._id,
      citizenName: 'Arjun Menon',
      title: 'Recurring stormwater overflow near Koramangala valley drain curve',
      description:
        'Broken retaining edge and accumulated plastic bottles restricting channel flow, triggering street waterlogging even during brief showers.',
      category: 'Flooding & Waterlogging',
      locationName: 'Koramangala Valley Drain Sector 3',
      zone: 'Koramangala Floodplain',
      coordinates: { lat: 12.9319, lng: 77.6281 },
      imageUrl: '',
      priority: 'Moderate',
      status: 'Under Review',
      assignedDepartment: 'Stormwater & Flood Response',
      aiAssessment: {
        classifiedCategory: 'Flooding & Waterlogging',
        confidenceLevel: 'Moderate',
        confidenceScore: 76,
        preliminaryPriority: 'Moderate',
        analysisMethod: 'rule_based_fallback',
        suggestedActions: [
          'Install trash-trap screen upstream of curve and repair masonry wall',
        ],
        disclaimer: 'Preliminary assessment based on citizen field report.',
      },
      dataOrigin: 'demonstration',
      createdAt: new Date(now - 4 * dayMs).toISOString(),
    },
    {
      complaintId: 'EG-2026-1009',
      citizenId: citizenUser._id,
      citizenName: 'Arjun Menon',
      title: 'Construction debris and plastic waste dumped along Hebbal lake feeder',
      description:
        'Uncollected sacks of commercial waste and broken tiles narrowing the feeder channel bank near Hebbal flyover loop.',
      category: 'Waste Pollution',
      locationName: 'Hebbal Feeder Canal East Bank',
      zone: 'Hebbal Lake Corridor',
      coordinates: { lat: 13.0458, lng: 77.5912 },
      imageUrl: '',
      priority: 'Moderate',
      status: 'Resolved',
      assignedDepartment: 'Municipal Solid Waste Division',
      aiAssessment: {
        classifiedCategory: 'Waste Pollution',
        confidenceLevel: 'Moderate',
        confidenceScore: 79,
        preliminaryPriority: 'Moderate',
        analysisMethod: 'rule_based_fallback',
        suggestedActions: [
          'Clear dumped construction rubble and restore embankment slope',
        ],
        disclaimer: 'Preliminary triage suggestion.',
      },
      dataOrigin: 'demonstration',
      createdAt: new Date(now - 2 * dayMs).toISOString(),
    },
  ];

  for (const item of sampleComplaints) {
    await dbStore.insert('complaints', item);

    await dbStore.insert('complaintStatusHistory', {
      complaintId: item.complaintId,
      previousStatus: '',
      newStatus: 'Report Submitted',
      note: 'Initial baseline complaint logged into EcoGuardian registry.',
      updatedBy: citizenUser._id,
      updatedByName: item.citizenName,
      updatedByRole: 'citizen',
      timestamp: item.createdAt,
    });

    if (item.status !== 'Report Submitted') {
      await dbStore.insert('complaintStatusHistory', {
        complaintId: item.complaintId,
        previousStatus: 'Report Submitted',
        newStatus: item.status,
        note: `Assigned to ${item.assignedDepartment} following preliminary environmental review.`,
        updatedBy: adminUser._id,
        updatedByName: 'Dr. Kavitha Nair',
        updatedByRole: 'admin',
        timestamp: new Date(new Date(item.createdAt).getTime() + dayMs).toISOString(),
      });
    }
  }

  // Seed Environmental Readings across zones (explicitly marked demonstration)
  const sampleReadings = [
    {
      readingId: 'ENV-2026-01',
      stationId: 'STN-BLD-01',
      stationName: 'Bellandur Spillway Hydro-Air Node',
      zone: 'Bellandur Watershed',
      coordinates: { lat: 12.9315, lng: 77.6752 },
      aqi: 142,
      pm25: 64.5,
      waterPh: 6.1,
      dissolvedOxygenMgL: 2.8,
      turbidityNtu: 42,
      rainfallMm: 18,
      wasteLoadTons: 14.2,
      canopyCoverPct: 14,
      recordedBy: adminUser._id,
      dataOrigin: 'demonstration',
      recordedAt: new Date(now - 1 * dayMs).toISOString(),
    },
    {
      readingId: 'ENV-2026-02',
      stationId: 'STN-PNY-02',
      stationName: 'Peenya Industrial Ambient Station',
      zone: 'Peenya Industrial Belt',
      coordinates: { lat: 13.0298, lng: 77.5178 },
      aqi: 178,
      pm25: 89.2,
      waterPh: 6.8,
      dissolvedOxygenMgL: 4.9,
      turbidityNtu: 19,
      rainfallMm: 6,
      wasteLoadTons: 11.5,
      canopyCoverPct: 11,
      recordedBy: adminUser._id,
      dataOrigin: 'demonstration',
      recordedAt: new Date(now - 1 * dayMs).toISOString(),
    },
    {
      readingId: 'ENV-2026-03',
      stationId: 'STN-CBN-03',
      stationName: 'Cubbon Ecological Reference Node',
      zone: 'Cubbon Canopy Zone',
      coordinates: { lat: 12.9763, lng: 77.5929 },
      aqi: 58,
      pm25: 19.4,
      waterPh: 7.2,
      dissolvedOxygenMgL: 7.4,
      turbidityNtu: 4.5,
      rainfallMm: 12,
      wasteLoadTons: 1.8,
      canopyCoverPct: 68,
      recordedBy: adminUser._id,
      dataOrigin: 'demonstration',
      recordedAt: new Date(now - 1 * dayMs).toISOString(),
    },
    {
      readingId: 'ENV-2026-04',
      stationId: 'STN-KRM-04',
      stationName: 'Koramangala Valley Drain Gauge',
      zone: 'Koramangala Floodplain',
      coordinates: { lat: 12.9338, lng: 77.6261 },
      aqi: 104,
      pm25: 41.0,
      waterPh: 6.5,
      dissolvedOxygenMgL: 4.1,
      turbidityNtu: 29,
      rainfallMm: 46,
      wasteLoadTons: 8.9,
      canopyCoverPct: 26,
      recordedBy: adminUser._id,
      dataOrigin: 'demonstration',
      recordedAt: new Date(now - 1 * dayMs).toISOString(),
    },
    {
      readingId: 'ENV-2026-05',
      stationId: 'STN-HBL-05',
      stationName: 'Hebbal Lake Wetland Buoy',
      zone: 'Hebbal Lake Corridor',
      coordinates: { lat: 13.0445, lng: 77.5901 },
      aqi: 86,
      pm25: 31.2,
      waterPh: 7.1,
      dissolvedOxygenMgL: 6.2,
      turbidityNtu: 12,
      rainfallMm: 15,
      wasteLoadTons: 4.4,
      canopyCoverPct: 39,
      recordedBy: adminUser._id,
      dataOrigin: 'demonstration',
      recordedAt: new Date(now - 1 * dayMs).toISOString(),
    },
  ];

  for (const r of sampleReadings) {
    await dbStore.insert('environmentalReadings', r);
  }

  // Seed Active Alerts
  await dbStore.insert('alerts', {
    alertId: 'ALT-2026-01',
    title: 'Dissolved Oxygen Depletion & Foaming Watch — Bellandur Watershed',
    message:
      'Elevated surface foaming and low dissolved oxygen (2.8 mg/L) recorded near Bellandur Eastern Spillway alongside multiple citizen water hazard reports. Avoid direct contact with spillway runoff while hydrological sampling is underway.',
    category: 'Water Pollution',
    severity: 'Warning',
    zone: 'Bellandur Watershed',
    coordinates: { lat: 12.9304, lng: 77.6784 },
    active: true,
    recommendedPrecautions: [
      'Avoid contact with surface froth or untreated channel water along Outer Ring service lanes',
      'Report new industrial outfall discharges with coordinates via the Citizen Reporting Portal',
    ],
    createdBy: adminUser._id,
    createdByName: 'Dr. Kavitha Nair',
    dataOrigin: 'demonstration',
  });

  await dbStore.insert('alerts', {
    alertId: 'ALT-2026-02',
    title: 'Evening Particulate Elevation Advisory — Peenya Industrial Belt',
    message:
      'PM2.5 levels reached 89.2 µg/m³ (AQI 178) coupled with verified open-combustion complaints in Peenya Phase II. Evening enforcement patrols are active.',
    category: 'Air Pollution',
    severity: 'Watch',
    zone: 'Peenya Industrial Belt',
    coordinates: { lat: 13.0285, lng: 77.5197 },
    active: true,
    recommendedPrecautions: [
      'Sensitive individuals should limit prolonged outdoor exertion near Phase II industrial corridors after dusk',
      'Report unauthorized open waste or cable burning immediately',
    ],
    createdBy: adminUser._id,
    createdByName: 'Dr. Kavitha Nair',
    dataOrigin: 'demonstration',
  });

  // Seed Department Tasks
  await dbStore.insert('tasks', {
    taskId: 'TSK-2026-101',
    complaintId: 'EG-2026-1001',
    title: 'Conduct grab-sample water testing & inspect upstream Bellandur outfalls',
    department: 'Watershed & Hydrology Unit',
    priority: 'Critical',
    status: 'In Progress',
    assignedBy: adminUser._id,
    assignedByName: 'Dr. Kavitha Nair',
    dueDate: new Date(now + 2 * dayMs).toISOString().slice(0, 10),
    notes: 'Field crew collecting samples at Gate 4 and Eastern Spillway.',
  });

  await dbStore.insert('tasks', {
    taskId: 'TSK-2026-102',
    complaintId: 'EG-2026-1004',
    title: 'Evening air quality enforcement inspection at Peenya Phase II',
    department: 'Air Quality Control Board',
    priority: 'Critical',
    status: 'Pending',
    assignedBy: adminUser._id,
    assignedByName: 'Dr. Kavitha Nair',
    dueDate: new Date(now + 3 * dayMs).toISOString().slice(0, 10),
    notes: 'Inspect vacant plots behind Cross Road 7 between 18:00 and 21:30.',
  });

  // Seed Citizen Query
  await dbStore.insert('citizenQueries', {
    queryId: 'QRY-2026-01',
    citizenId: citizenUser._id,
    citizenName: 'Arjun Menon',
    citizenEmail: 'citizen@ecoguardian.org',
    complaintId: 'EG-2026-1001',
    subject: 'Timeline for Bellandur spillway foam containment barriers',
    message:
      'Could the Watershed Unit share when temporary mesh wind-barriers and aerators will be restored along the Eastern Spillway service road?',
    adminResponse:
      'Hydrology team completed initial grab sampling yesterday; temporary containment netting repair is scheduled with the civil maintenance crew this week.',
    status: 'Responded',
    respondedByName: 'Dr. Kavitha Nair',
  });

  await ensureScorecardHistoricalSeries();
  console.log('[EcoGuardian Seed] Baseline initialization complete.');
}

/**
 * Idempotently ensures multi-period ambient air & water station time-series and
 * chronic site-recurrence baseline records exist so Geographical Zone Scorecards
 * can compute real OLS trends and post-resolution recurrence diagnostics.
 */
export async function ensureScorecardHistoricalSeries(): Promise<void> {
  if (process.env.SEED_DEMO_DATA === 'false') {
    return;
  }

  const alreadySeeded = await dbStore.findOne('environmentalReadings', {
    readingId: 'ENV-2026-H01',
  });
  if (alreadySeeded) {
    return;
  }

  const adminUser = await dbStore.findOne('users', { email: 'admin@ecoguardian.org' });
  const citizenUser = await dbStore.findOne('users', { email: 'citizen@ecoguardian.org' });
  if (!adminUser || !citizenUser) {
    return;
  }

  let secondCitizen = await dbStore.findOne('users', {
    email: 'meera.citizen@ecoguardian.org',
  });
  if (!secondCitizen) {
    const citizenHash = await bcrypt.hash('Citizen@123', 10);
    secondCitizen = await dbStore.insert('users', {
      name: 'Meera Krishnan',
      email: 'meera.citizen@ecoguardian.org',
      passwordHash: citizenHash,
      role: 'citizen',
      zone: 'Peenya Industrial Belt',
    });
  }

  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  const historicalReadings = [
    // Bellandur Watershed (STN-BLD-01): Worsening hypoxia & foaming trajectory
    {
      readingId: 'ENV-2026-H01',
      stationId: 'STN-BLD-01',
      stationName: 'Bellandur Spillway Hydro-Air Node',
      zone: 'Bellandur Watershed',
      coordinates: { lat: 12.9315, lng: 77.6752 },
      aqi: 118,
      pm25: 49.2,
      waterPh: 6.5,
      dissolvedOxygenMgL: 4.2,
      turbidityNtu: 24,
      rainfallMm: 10,
      wasteLoadTons: 10.5,
      canopyCoverPct: 15,
      recordedBy: adminUser._id,
      dataOrigin: 'demonstration',
      recordedAt: new Date(now - 75 * dayMs).toISOString(),
    },
    {
      readingId: 'ENV-2026-H02',
      stationId: 'STN-BLD-01',
      stationName: 'Bellandur Spillway Hydro-Air Node',
      zone: 'Bellandur Watershed',
      coordinates: { lat: 12.9315, lng: 77.6752 },
      aqi: 127,
      pm25: 55.0,
      waterPh: 6.4,
      dissolvedOxygenMgL: 3.7,
      turbidityNtu: 30,
      rainfallMm: 14,
      wasteLoadTons: 12.1,
      canopyCoverPct: 14,
      recordedBy: adminUser._id,
      dataOrigin: 'demonstration',
      recordedAt: new Date(now - 45 * dayMs).toISOString(),
    },
    {
      readingId: 'ENV-2026-H03',
      stationId: 'STN-BLD-01',
      stationName: 'Bellandur Spillway Hydro-Air Node',
      zone: 'Bellandur Watershed',
      coordinates: { lat: 12.9315, lng: 77.6752 },
      aqi: 135,
      pm25: 60.4,
      waterPh: 6.2,
      dissolvedOxygenMgL: 3.2,
      turbidityNtu: 36,
      rainfallMm: 16,
      wasteLoadTons: 13.4,
      canopyCoverPct: 14,
      recordedBy: adminUser._id,
      dataOrigin: 'demonstration',
      recordedAt: new Date(now - 20 * dayMs).toISOString(),
    },

    // Peenya Industrial Belt (STN-PNY-02): Worsening industrial particulate trajectory despite enforcement closures
    {
      readingId: 'ENV-2026-H04',
      stationId: 'STN-PNY-02',
      stationName: 'Peenya Industrial Ambient Station',
      zone: 'Peenya Industrial Belt',
      coordinates: { lat: 13.0298, lng: 77.5178 },
      aqi: 146,
      pm25: 66.4,
      waterPh: 6.9,
      dissolvedOxygenMgL: 5.2,
      turbidityNtu: 16,
      rainfallMm: 4,
      wasteLoadTons: 9.8,
      canopyCoverPct: 11,
      recordedBy: adminUser._id,
      dataOrigin: 'demonstration',
      recordedAt: new Date(now - 75 * dayMs).toISOString(),
    },
    {
      readingId: 'ENV-2026-H05',
      stationId: 'STN-PNY-02',
      stationName: 'Peenya Industrial Ambient Station',
      zone: 'Peenya Industrial Belt',
      coordinates: { lat: 13.0298, lng: 77.5178 },
      aqi: 158,
      pm25: 74.1,
      waterPh: 6.9,
      dissolvedOxygenMgL: 5.0,
      turbidityNtu: 17,
      rainfallMm: 5,
      wasteLoadTons: 10.4,
      canopyCoverPct: 11,
      recordedBy: adminUser._id,
      dataOrigin: 'demonstration',
      recordedAt: new Date(now - 45 * dayMs).toISOString(),
    },
    {
      readingId: 'ENV-2026-H06',
      stationId: 'STN-PNY-02',
      stationName: 'Peenya Industrial Ambient Station',
      zone: 'Peenya Industrial Belt',
      coordinates: { lat: 13.0298, lng: 77.5178 },
      aqi: 169,
      pm25: 82.5,
      waterPh: 6.8,
      dissolvedOxygenMgL: 5.0,
      turbidityNtu: 18,
      rainfallMm: 6,
      wasteLoadTons: 11.0,
      canopyCoverPct: 11,
      recordedBy: adminUser._id,
      dataOrigin: 'demonstration',
      recordedAt: new Date(now - 20 * dayMs).toISOString(),
    },

    // Cubbon Canopy Zone (STN-CBN-03): Improving urban forest air & water trajectory
    {
      readingId: 'ENV-2026-H07',
      stationId: 'STN-CBN-03',
      stationName: 'Cubbon Ecological Reference Node',
      zone: 'Cubbon Canopy Zone',
      coordinates: { lat: 12.9763, lng: 77.5929 },
      aqi: 74,
      pm25: 27.5,
      waterPh: 7.1,
      dissolvedOxygenMgL: 6.8,
      turbidityNtu: 8.2,
      rainfallMm: 8,
      wasteLoadTons: 2.3,
      canopyCoverPct: 67,
      recordedBy: adminUser._id,
      dataOrigin: 'demonstration',
      recordedAt: new Date(now - 75 * dayMs).toISOString(),
    },
    {
      readingId: 'ENV-2026-H08',
      stationId: 'STN-CBN-03',
      stationName: 'Cubbon Ecological Reference Node',
      zone: 'Cubbon Canopy Zone',
      coordinates: { lat: 12.9763, lng: 77.5929 },
      aqi: 68,
      pm25: 24.1,
      waterPh: 7.1,
      dissolvedOxygenMgL: 7.0,
      turbidityNtu: 6.8,
      rainfallMm: 10,
      wasteLoadTons: 2.1,
      canopyCoverPct: 67,
      recordedBy: adminUser._id,
      dataOrigin: 'demonstration',
      recordedAt: new Date(now - 45 * dayMs).toISOString(),
    },
    {
      readingId: 'ENV-2026-H09',
      stationId: 'STN-CBN-03',
      stationName: 'Cubbon Ecological Reference Node',
      zone: 'Cubbon Canopy Zone',
      coordinates: { lat: 12.9763, lng: 77.5929 },
      aqi: 62,
      pm25: 21.3,
      waterPh: 7.2,
      dissolvedOxygenMgL: 7.2,
      turbidityNtu: 5.4,
      rainfallMm: 11,
      wasteLoadTons: 1.9,
      canopyCoverPct: 68,
      recordedBy: adminUser._id,
      dataOrigin: 'demonstration',
      recordedAt: new Date(now - 20 * dayMs).toISOString(),
    },

    // Koramangala Floodplain (STN-KRM-04): Gradual stormwater turbidity & DO stress
    {
      readingId: 'ENV-2026-H10',
      stationId: 'STN-KRM-04',
      stationName: 'Koramangala Valley Drain Gauge',
      zone: 'Koramangala Floodplain',
      coordinates: { lat: 12.9338, lng: 77.6261 },
      aqi: 108,
      pm25: 43.2,
      waterPh: 6.7,
      dissolvedOxygenMgL: 4.8,
      turbidityNtu: 18,
      rainfallMm: 22,
      wasteLoadTons: 7.4,
      canopyCoverPct: 26,
      recordedBy: adminUser._id,
      dataOrigin: 'demonstration',
      recordedAt: new Date(now - 75 * dayMs).toISOString(),
    },
    {
      readingId: 'ENV-2026-H11',
      stationId: 'STN-KRM-04',
      stationName: 'Koramangala Valley Drain Gauge',
      zone: 'Koramangala Floodplain',
      coordinates: { lat: 12.9338, lng: 77.6261 },
      aqi: 107,
      pm25: 42.6,
      waterPh: 6.6,
      dissolvedOxygenMgL: 4.6,
      turbidityNtu: 22,
      rainfallMm: 31,
      wasteLoadTons: 8.1,
      canopyCoverPct: 26,
      recordedBy: adminUser._id,
      dataOrigin: 'demonstration',
      recordedAt: new Date(now - 45 * dayMs).toISOString(),
    },
    {
      readingId: 'ENV-2026-H12',
      stationId: 'STN-KRM-04',
      stationName: 'Koramangala Valley Drain Gauge',
      zone: 'Koramangala Floodplain',
      coordinates: { lat: 12.9338, lng: 77.6261 },
      aqi: 105,
      pm25: 41.8,
      waterPh: 6.6,
      dissolvedOxygenMgL: 4.3,
      turbidityNtu: 26,
      rainfallMm: 39,
      wasteLoadTons: 8.5,
      canopyCoverPct: 26,
      recordedBy: adminUser._id,
      dataOrigin: 'demonstration',
      recordedAt: new Date(now - 20 * dayMs).toISOString(),
    },

    // Hebbal Lake Corridor (STN-HBL-05): Measurable wetland restoration improvement
    {
      readingId: 'ENV-2026-H13',
      stationId: 'STN-HBL-05',
      stationName: 'Hebbal Lake Wetland Buoy',
      zone: 'Hebbal Lake Corridor',
      coordinates: { lat: 13.0445, lng: 77.5901 },
      aqi: 102,
      pm25: 39.4,
      waterPh: 6.9,
      dissolvedOxygenMgL: 5.1,
      turbidityNtu: 22,
      rainfallMm: 11,
      wasteLoadTons: 6.8,
      canopyCoverPct: 37,
      recordedBy: adminUser._id,
      dataOrigin: 'demonstration',
      recordedAt: new Date(now - 75 * dayMs).toISOString(),
    },
    {
      readingId: 'ENV-2026-H14',
      stationId: 'STN-HBL-05',
      stationName: 'Hebbal Lake Wetland Buoy',
      zone: 'Hebbal Lake Corridor',
      coordinates: { lat: 13.0445, lng: 77.5901 },
      aqi: 96,
      pm25: 36.0,
      waterPh: 7.0,
      dissolvedOxygenMgL: 5.5,
      turbidityNtu: 18,
      rainfallMm: 12,
      wasteLoadTons: 5.9,
      canopyCoverPct: 38,
      recordedBy: adminUser._id,
      dataOrigin: 'demonstration',
      recordedAt: new Date(now - 45 * dayMs).toISOString(),
    },
    {
      readingId: 'ENV-2026-H15',
      stationId: 'STN-HBL-05',
      stationName: 'Hebbal Lake Wetland Buoy',
      zone: 'Hebbal Lake Corridor',
      coordinates: { lat: 13.0445, lng: 77.5901 },
      aqi: 91,
      pm25: 33.5,
      waterPh: 7.0,
      dissolvedOxygenMgL: 5.9,
      turbidityNtu: 15,
      rainfallMm: 14,
      wasteLoadTons: 5.0,
      canopyCoverPct: 39,
      recordedBy: adminUser._id,
      dataOrigin: 'demonstration',
      recordedAt: new Date(now - 20 * dayMs).toISOString(),
    },
  ];

  for (const r of historicalReadings) {
    await dbStore.insert('environmentalReadings', r);
  }

  // Seed 2 prior resolved complaints at chronic locations so post-resolution site recurrence is auditable
  const priorPeenya = await dbStore.findOne('complaints', { complaintId: 'EG-2026-1010' });
  if (!priorPeenya) {
    const createdAtPeenya = new Date(now - 64 * dayMs).toISOString();
    const resolvedAtPeenya = new Date(now - 56 * dayMs).toISOString();
    await dbStore.insert('complaints', {
      complaintId: 'EG-2026-1010',
      citizenId: secondCitizen._id,
      citizenName: 'Meera Krishnan',
      title: 'Evening open cable insulation burning behind Phase II Cross Road 7',
      description:
        'Pungent dark smoke plume from informal scrap plot behind Cross Road 7; cleared temporarily during patrol but plot remains unfenced.',
      category: 'Air Pollution',
      locationName: 'Peenya Phase II Cross Road 7',
      zone: 'Peenya Industrial Belt',
      coordinates: { lat: 13.0287, lng: 77.5195 },
      imageUrl: '',
      priority: 'High',
      status: 'Resolved',
      assignedDepartment: 'Air Quality Control Board',
      aiAssessment: {
        classifiedCategory: 'Air Pollution',
        confidenceLevel: 'High',
        confidenceScore: 86,
        preliminaryPriority: 'High',
        analysisMethod: 'rule_based_fallback',
        suggestedActions: ['Issue municipal cessation notice and clear residual scrap'],
        disclaimer: 'Preliminary triage suggestion.',
      },
      dataOrigin: 'demonstration',
      createdAt: createdAtPeenya,
      updatedAt: resolvedAtPeenya,
    });

    await dbStore.insert('complaintStatusHistory', {
      complaintId: 'EG-2026-1010',
      previousStatus: '',
      newStatus: 'Report Submitted',
      note: 'Citizen air hazard report submitted.',
      updatedBy: secondCitizen._id,
      updatedByName: 'Meera Krishnan',
      updatedByRole: 'citizen',
      timestamp: createdAtPeenya,
    });

    await dbStore.insert('complaintStatusHistory', {
      complaintId: 'EG-2026-1010',
      previousStatus: 'Report Submitted',
      newStatus: 'Resolved',
      note: 'Enforcement patrol extinguished surface burn and issued warning ticket.',
      updatedBy: adminUser._id,
      updatedByName: 'Dr. Kavitha Nair',
      updatedByRole: 'admin',
      timestamp: resolvedAtPeenya,
    });

    const existingTask103 = await dbStore.findOne('tasks', { taskId: 'TSK-2026-103' });
    if (!existingTask103) {
      await dbStore.insert('tasks', {
        taskId: 'TSK-2026-103',
        complaintId: 'EG-2026-1010',
        title: 'Clear scrap-burning residue at Peenya Cross Road 7',
        department: 'Air Quality Control Board',
        priority: 'High',
        status: 'Completed',
        assignedBy: adminUser._id,
        assignedByName: 'Dr. Kavitha Nair',
        dueDate: resolvedAtPeenya.slice(0, 10),
        notes: 'Initial surface clearance completed; recurring night burning later reported in EG-2026-1004.',
      });
    }
  }

  const priorBellandur = await dbStore.findOne('complaints', { complaintId: 'EG-2026-1011' });
  if (!priorBellandur) {
    const createdAtBld = new Date(now - 112 * dayMs).toISOString();
    const resolvedAtBld = new Date(now - 103 * dayMs).toISOString();
    await dbStore.insert('complaints', {
      complaintId: 'EG-2026-1011',
      citizenId: secondCitizen._id,
      citizenName: 'Meera Krishnan',
      title: 'Surfactant froth overflow onto Bellandur Eastern Spillway service lane',
      description:
        'Heavy white foam spilling across culvert parapet onto Outer Ring service road following upstream discharge.',
      category: 'Water Pollution',
      locationName: 'Bellandur Eastern Spillway, Outer Ring Corridor',
      zone: 'Bellandur Watershed',
      coordinates: { lat: 12.9306, lng: 77.6782 },
      imageUrl: '/src/assets/images/field_water_sampling_1793544447501.jpg',
      priority: 'High',
      status: 'Resolved',
      assignedDepartment: 'Watershed & Hydrology Unit',
      aiAssessment: {
        classifiedCategory: 'Water Pollution',
        confidenceLevel: 'High',
        confidenceScore: 89,
        preliminaryPriority: 'High',
        analysisMethod: 'rule_based_fallback',
        suggestedActions: ['Flush spillway apron and inspect upstream outfall'],
        disclaimer: 'Preliminary triage suggestion.',
      },
      dataOrigin: 'demonstration',
      createdAt: createdAtBld,
      updatedAt: resolvedAtBld,
    });

    await dbStore.insert('complaintStatusHistory', {
      complaintId: 'EG-2026-1011',
      previousStatus: '',
      newStatus: 'Report Submitted',
      note: 'Initial spillway foaming observation logged.',
      updatedBy: secondCitizen._id,
      updatedByName: 'Meera Krishnan',
      updatedByRole: 'citizen',
      timestamp: createdAtBld,
    });

    await dbStore.insert('complaintStatusHistory', {
      complaintId: 'EG-2026-1011',
      previousStatus: 'Report Submitted',
      newStatus: 'Resolved',
      note: 'Temporary water-jet defoaming performed; ticket closed prior to upstream diversion.',
      updatedBy: adminUser._id,
      updatedByName: 'Dr. Kavitha Nair',
      updatedByRole: 'admin',
      timestamp: resolvedAtBld,
    });
  }

  await ensureCampaignBaselineData();
  console.log('[EcoGuardian Seed] Scorecard historical telemetry & recurrence series verified.');
}

/**
 * Idempotently seeds baseline environmental awareness campaigns across all 4 required
 * activity types (Tree Plantation, Lake Cleaning, Plastic Reduction, Water Conservation)
 * plus verified volunteer participation records with issued certificates.
 */
export async function ensureCampaignBaselineData(): Promise<void> {
  if (process.env.SEED_DEMO_DATA === 'false') {
    return;
  }

  const existingCampaign = await dbStore.findOne('campaigns', {
    campaignId: 'CMP-2026-101',
  });
  if (existingCampaign) {
    return;
  }

  const adminUser = await dbStore.findOne('users', { email: 'admin@ecoguardian.org' });
  const citizenUser = await dbStore.findOne('users', { email: 'citizen@ecoguardian.org' });
  const secondCitizen = await dbStore.findOne('users', {
    email: 'meera.citizen@ecoguardian.org',
  });
  if (!adminUser || !citizenUser) {
    return;
  }

  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  const baselineCampaigns = [
    {
      campaignId: 'CMP-2026-101',
      title: 'Cubbon Perimeter Native Rain-Tree & Pongamia Plantation Drive',
      description:
        'Restoring urban canopy loss along the northern greenway link through community pit-mulching, native sapling plantation, and 90-day tree-guard installation supervised by forestry officers.',
      activityType: 'Tree Plantation',
      zone: 'Cubbon Canopy Zone',
      locationName: 'Cubbon Park Northern Perimeter Link Gate 2',
      coordinates: { lat: 12.9779, lng: 77.5952 },
      scheduledDate: new Date(now - 6 * dayMs).toISOString().slice(0, 10),
      startTime: '07:00 AM',
      durationHours: 4,
      targetParticipants: 45,
      impactMetricLabel: 'Native Saplings Planted',
      targetImpactValue: 120,
      recordedImpactValue: 128,
      coverImageUrl: '/src/assets/images/urban_air_canopy_1793544447455.jpg',
      equipmentProvided: [
        'Native Pongamia & Rain-Tree saplings',
        'Organic compost & cocopeat mulch',
        'Bamboo tree guards & work gloves',
      ],
      status: 'Completed',
      organizerName: 'Forestry & Urban Canopy Dept · Dr. Kavitha Nair',
      createdBy: String(adminUser._id),
      dataOrigin: 'demonstration',
    },
    {
      campaignId: 'CMP-2026-102',
      title: 'Hebbal Feeder Canal Shoreline & Reed-Bed Desilting Clean-Up',
      description:
        'Community shoreline cleanup removing entangled macro-plastics, thermocol floats, and construction debris along the eastern wetland bank to protect bird-nesting reed beds.',
      activityType: 'Lake Cleaning',
      zone: 'Hebbal Lake Corridor',
      locationName: 'Hebbal Feeder Canal East Bank Boardwalk',
      coordinates: { lat: 13.0458, lng: 77.5912 },
      scheduledDate: new Date(now + 3 * dayMs).toISOString().slice(0, 10),
      startTime: '07:30 AM',
      durationHours: 3.5,
      targetParticipants: 60,
      impactMetricLabel: 'kg Shoreline Debris Removed',
      targetImpactValue: 450,
      recordedImpactValue: 185,
      coverImageUrl: '/src/assets/images/field_water_sampling_1793544447501.jpg',
      equipmentProvided: [
        'Heavy-duty nitrile safety gloves',
        'Long-reach litter pickers',
        'Color-coded dry/wet waste sacks',
      ],
      status: 'Ongoing',
      organizerName: 'Watershed & Hydrology Unit · EcoGuardian Stewardship',
      createdBy: String(adminUser._id),
      dataOrigin: 'demonstration',
    },
    {
      campaignId: 'CMP-2026-103',
      title: 'Bellandur Wetland Buffer Zero Single-Use Plastic Audit & Intercept',
      description:
        'Segregating discarded packaging film along the 30-meter wetland bund and distributing reusable cloth-bag kits to surrounding market vendors to curb storm-drain plastic entry.',
      activityType: 'Plastic Reduction',
      zone: 'Bellandur Watershed',
      locationName: 'Bellandur Bund Service Track Assembly Point',
      coordinates: { lat: 12.9288, lng: 77.6745 },
      scheduledDate: new Date(now + 9 * dayMs).toISOString().slice(0, 10),
      startTime: '08:00 AM',
      durationHours: 3,
      targetParticipants: 50,
      impactMetricLabel: 'kg Plastic Film Diverted',
      targetImpactValue: 300,
      recordedImpactValue: 0,
      coverImageUrl: '/src/assets/images/hero_ecosystem_monitoring_1793544446749.jpg',
      equipmentProvided: [
        'Recyclable baling sacks & spring scales',
        'Vendor cloth-bag transition kits',
        'Protective masks & gloves',
      ],
      status: 'Upcoming',
      organizerName: 'Municipal Solid Waste Division · EcoGuardian Outreach',
      createdBy: String(adminUser._id),
      dataOrigin: 'demonstration',
    },
    {
      campaignId: 'CMP-2026-104',
      title: 'Koramangala Rainwater Recharge Pit & Household Aerator Drive',
      description:
        'Hands-on neighborhood drive desilting roadside percolation wells before monsoon peaks and demonstrating low-flow tap aerator retrofits for apartment associations.',
      activityType: 'Water Conservation',
      zone: 'Koramangala Floodplain',
      locationName: 'Koramangala 4th Block Community Park Pavilion',
      coordinates: { lat: 12.9352, lng: 77.6245 },
      scheduledDate: new Date(now + 14 * dayMs).toISOString().slice(0, 10),
      startTime: '08:30 AM',
      durationHours: 3,
      targetParticipants: 35,
      impactMetricLabel: 'Recharge Pits & Fixtures Audited',
      targetImpactValue: 45,
      recordedImpactValue: 0,
      coverImageUrl: '/src/assets/images/field_water_sampling_1793544447501.jpg',
      equipmentProvided: [
        'Filter gravel & nylon silt-screens',
        'Tap flow-rate measurement beakers',
        'Water-audit field checklists',
      ],
      status: 'Upcoming',
      organizerName: 'Stormwater & Water Conservation Cell',
      createdBy: String(adminUser._id),
      dataOrigin: 'demonstration',
    },
  ];

  for (const camp of baselineCampaigns) {
    await dbStore.insert('campaigns', camp);
  }

  // Seed verified completed participation + certificate for Arjun Menon on CMP-2026-101
  const completedTs = new Date(now - 5 * dayMs).toISOString();
  await dbStore.insert('campaignParticipations', {
    participationId: 'CPT-2026-1001',
    campaignId: 'CMP-2026-101',
    citizenId: String(citizenUser._id),
    citizenName: citizenUser.name,
    citizenEmail: citizenUser.email,
    zone: 'Cubbon Canopy Zone',
    attendanceStatus: 'Completed',
    hoursContributed: 4,
    impactContributionSummary:
      'Planted 6 native Pongamia pinnata saplings along northern perimeter pit #14–#19, applied cocopeat mulch, and installed protective bamboo tree guards.',
    activityPhotoUrls: ['/src/assets/images/urban_air_canopy_1793544447455.jpg'],
    photoSubmittedAt: completedTs,
    verifiedByAdmin: true,
    verifiedByName: 'Dr. Kavitha Nair',
    verifiedAt: completedTs,
    certificateId: 'CERT-EG-2026-1001',
    certificateIssuedAt: completedTs,
  });

  // Seed active ongoing participation on CMP-2026-102 for Meera Krishnan (if present)
  if (secondCitizen) {
    const ongoingTs = new Date(now - 1 * dayMs).toISOString();
    await dbStore.insert('campaignParticipations', {
      participationId: 'CPT-2026-1002',
      campaignId: 'CMP-2026-102',
      citizenId: String(secondCitizen._id),
      citizenName: secondCitizen.name,
      citizenEmail: secondCitizen.email,
      zone: 'Hebbal Lake Corridor',
      attendanceStatus: 'Completed',
      hoursContributed: 3.5,
      impactContributionSummary:
        'Cleared 4 sacks of entangled plastic bottles and styrofoam debris from reed-bed sector B2.',
      activityPhotoUrls: ['/src/assets/images/field_water_sampling_1793544447501.jpg'],
      photoSubmittedAt: ongoingTs,
      verifiedByAdmin: true,
      verifiedByName: 'Dr. Kavitha Nair',
      verifiedAt: ongoingTs,
      certificateId: 'CERT-EG-2026-1002',
      certificateIssuedAt: ongoingTs,
    });
  }

  console.log('[EcoGuardian Seed] Environmental campaigns & participation records initialized.');
}


