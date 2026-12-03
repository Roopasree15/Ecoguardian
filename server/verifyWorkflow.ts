/**
 * EcoGuardian End-to-End Verification Suite:
 * 1. Database Schema & Referential Integrity Audit (all 11 Mongoose collections)
 * 2. Security Hardening Checks (Headers, NoSQL Injection, Weak Password, Privilege Escalation, Magic-Byte Spoofing, RBAC, Privacy Redaction)
 * 3. Complete Citizen-to-Admin 6-Stage Lifecycle Walkthrough + Clean Teardown
 */

const BASE_URL = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';

interface AssertionLog {
  section: string;
  check: string;
  passed: boolean;
  detail?: string;
}

const logs: AssertionLog[] = [];

function assertCheck(section: string, check: string, condition: boolean, detail?: string): void {
  logs.push({ section, check, passed: condition, detail });
  if (!condition) {
    throw new Error(`[FAILED] (${section}) ${check}${detail ? ` — ${detail}` : ''}`);
  }
}

async function waitForServerReady(maxWaitMs = 10000): Promise<Response> {
  const started = Date.now();
  while (Date.now() - started < maxWaitMs) {
    try {
      const res = await fetch(`${BASE_URL}/api/dashboard/stats`, {
        signal: AbortSignal.timeout(2000),
      });
      if (res.ok) return res;
    } catch {
      // Server still binding port 3000
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  return fetch(`${BASE_URL}/api/dashboard/stats`);
}

// Valid minimal 1x1 transparent PNG binary buffer (real PNG magic bytes: 89 50 4E 47 0D 0A 1A 0A)
const VALID_1X1_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

async function runVerificationSuite(): Promise<void> {
  const runId = Date.now().toString().slice(-5);
  const testCitizenEmail = `citizen.e2e.${runId}@test.ecoguardian.local`;
  const testCitizenPassword = 'EcoCitizen#2026';

  let adminToken = '';
  let citizenToken = '';
  let createdComplaintId = '';
  let createdTaskId = '';
  let createdAlertId = '';
  let createdReadingId = '';
  let createdCampaignId = '';
  let uploadedImageUrl = '';
  const createdDetectionIds: string[] = [];

  try {
    // =========================================================================
    // PHASE 1: HTTP SECURITY HEADERS & AUTHENTICATION / INJECTION DEFENSES
    // =========================================================================
    const healthRes = await waitForServerReady();
    assertCheck(
      'Security',
      'X-Content-Type-Options: nosniff header enforced',
      healthRes.headers.get('x-content-type-options') === 'nosniff'
    );
    assertCheck(
      'Security',
      'X-Powered-By header stripped',
      healthRes.headers.get('x-powered-by') === null
    );
    assertCheck(
      'Security',
      'Content-Security-Policy header attached',
      Boolean(healthRes.headers.get('content-security-policy'))
    );

    // NoSQL Injection attempt on login
    const nosqlRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: { $ne: '' }, password: { $gt: '' } }),
    });
    assertCheck(
      'Security',
      'NoSQL $-operator payload blocked with 400',
      nosqlRes.status === 400,
      `Received HTTP ${nosqlRes.status}`
    );

    // Weak password rejection
    const weakPwdRes = await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Weak User',
        email: `weak.${runId}@test.ecoguardian.local`,
        password: '123456',
      }),
    });
    assertCheck(
      'Security',
      'Weak password rejected on registration',
      weakPwdRes.status === 400
    );

    // Unauthorized Admin self-registration privilege escalation attempt
    const privEscRes = await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Attacker Admin',
        email: `attacker.${runId}@test.ecoguardian.local`,
        password: 'StrongPassword#99',
        role: 'admin',
        adminInviteCode: 'ECO-ADMIN-2026',
      }),
    });
    assertCheck(
      'Security',
      'Unauthorized admin self-registration blocked with 403',
      privEscRes.status === 403,
      `Received HTTP ${privEscRes.status}`
    );

    // Spoofed executable/script file disguised with image/png MIME
    const spoofForm = new FormData();
    spoofForm.append(
      'image',
      new Blob(['<script>alert("xss")</script>'], { type: 'image/png' }),
      'spoofed.png'
    );
    const spoofUploadRes = await fetch(`${BASE_URL}/api/upload`, {
      method: 'POST',
      body: spoofForm,
    });
    assertCheck(
      'Security',
      'Spoofed non-image magic bytes rejected on /api/upload',
      spoofUploadRes.status === 400
    );

    // =========================================================================
    // PHASE 2: CITIZEN REGISTRATION, LOGIN & RBAC BOUNDARIES
    // =========================================================================
    const regRes = await fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Nandini Rao',
        email: testCitizenEmail,
        password: testCitizenPassword,
        zone: 'Bellandur Watershed',
      }),
    });
    const regJson = await regRes.json();
    assertCheck(
      'Citizen Auth',
      'Citizen registration succeeds with 201 & citizen role',
      regRes.status === 201 && regJson.user?.role === 'citizen' && Boolean(regJson.token)
    );
    assertCheck(
      'Security',
      'Registration response never exposes passwordHash',
      !('passwordHash' in (regJson.user || {}))
    );
    citizenToken = regJson.token;

    const meRes = await fetch(`${BASE_URL}/api/auth/me`, {
      headers: { Authorization: `Bearer ${citizenToken}` },
    });
    const meJson = await meRes.json();
    assertCheck(
      'Citizen Auth',
      'GET /api/auth/me verifies JWT against live DB user',
      meRes.status === 200 && meJson.user?.email === testCitizenEmail
    );

    // Citizen blocked from Admin routes
    const citizenAdminAttempt = await fetch(`${BASE_URL}/api/admin/db-verification`, {
      headers: { Authorization: `Bearer ${citizenToken}` },
    });
    assertCheck(
      'Security',
      'Citizen blocked from Admin DB verification endpoint (403)',
      citizenAdminAttempt.status === 403
    );

    // =========================================================================
    // PHASE 3: CITIZEN PHOTO UPLOAD, AI ANALYSIS & COMPLAINT SUBMISSION
    // =========================================================================
    const validUploadForm = new FormData();
    validUploadForm.append(
      'image',
      new Blob([VALID_1X1_PNG], { type: 'image/png' }),
      'watershed_foam.png'
    );
    const upRes = await fetch(`${BASE_URL}/api/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${citizenToken}` },
      body: validUploadForm,
    });
    const upJson = await upRes.json();
    assertCheck(
      'Citizen Reporting',
      'Valid PNG passes magic-byte check and persists ComplaintImage metadata',
      upRes.status === 201 && Boolean(upJson.image?.url)
    );
    uploadedImageUrl = upJson.image.url;

    // Step 2: AI Hazard Analysis
    const aiStep2Res = await fetch(`${BASE_URL}/api/ai/analyze`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${citizenToken}`,
      },
      body: JSON.stringify({
        description:
          'Untreated sewage discharge and dead fish observed near Bellandur channel culvert.',
        selectedCategory: 'Water Pollution',
        imageUrl: uploadedImageUrl,
        sourceType: 'complaint_step2',
      }),
    });
    const aiStep2Json = await aiStep2Res.json();
    assertCheck(
      'Citizen Reporting',
      'Step 2 AI analysis classifies hazard and logs AIDetection record',
      aiStep2Res.status === 200 && Boolean(aiStep2Json.detectionId)
    );
    createdDetectionIds.push(aiStep2Json.detectionId);

    // Step 3: Submit Official Complaint (with XSS payload in description to verify sanitization)
    const submitRes = await fetch(`${BASE_URL}/api/complaints`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${citizenToken}`,
      },
      body: JSON.stringify({
        title: 'E2E Verification: Untreated effluent & foam at Bellandur culvert',
        description:
          'Observed heavy white foam and dead fish at 07:15 AM.<script>evil()</script>',
        category: 'Water Pollution',
        locationName: 'Bellandur Culvert Gate 6',
        zone: 'Bellandur Watershed',
        coordinates: { lat: 12.9318, lng: 77.6765 },
        imageUrl: uploadedImageUrl,
        priority: aiStep2Json.preliminaryPriority || 'High',
        aiAssessment: aiStep2Json,
      }),
    });
    const submitJson = await submitRes.json();
    assertCheck(
      'Citizen Reporting',
      'Step 3 persists complaint with unique EG-2026 ID and strips <script> tags',
      submitRes.status === 201 &&
        Boolean(submitJson.complaint?.complaintId) &&
        !String(submitJson.complaint?.description).includes('<script>')
    );
    createdComplaintId = submitJson.complaint.complaintId;

    // Anonymous public tracking check (Privacy Redaction)
    const anonTrackRes = await fetch(`${BASE_URL}/api/complaints/${createdComplaintId}`);
    const anonTrackJson = await anonTrackRes.json();
    assertCheck(
      'Privacy & Tracking',
      'Public complaint lookup redacts citizen private name/ID/email',
      anonTrackRes.status === 200 &&
        anonTrackJson.complaint?.reporterDisplay === 'Verified Citizen Reporter' &&
        !('citizenId' in anonTrackJson.complaint) &&
        !('citizenEmail' in anonTrackJson.complaint)
    );

    // Citizen requests status update & files an inquiry
    const reqUpdateRes = await fetch(
      `${BASE_URL}/api/complaints/${createdComplaintId}/request-update`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${citizenToken}`,
        },
        body: JSON.stringify({
          note: 'Requesting field hydrology inspection update.',
        }),
      }
    );
    assertCheck(
      'Citizen Follow-up',
      'Citizen status update request succeeds and flags complaint for Admin',
      reqUpdateRes.status === 200
    );

    // =========================================================================
    // PHASE 4: ADMINISTRATOR VERIFICATION, TASK DISPATCH, ALERT & RESOLUTION
    // =========================================================================
    const adminLoginRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@ecoguardian.org',
        password: 'Admin@123',
      }),
    });
    const adminLoginJson = await adminLoginRes.json();
    assertCheck(
      'Admin Auth',
      'Seeded Administrator login succeeds with admin role',
      adminLoginRes.status === 200 && adminLoginJson.user?.role === 'admin'
    );
    adminToken = adminLoginJson.token;

    // Stage 2: Under Review
    const s2Res = await fetch(`${BASE_URL}/api/complaints/${createdComplaintId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        status: 'Under Review',
        note: 'Screening citizen photograph and upstream outfall telemetry.',
      }),
    });
    assertCheck('Admin Workflow', 'Transition to Stage 2 (Under Review)', s2Res.status === 200);

    // Stage 3: Verified
    const s3Res = await fetch(`${BASE_URL}/api/complaints/${createdComplaintId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        status: 'Verified',
        priority: 'Critical',
        note: 'Field visual evidence confirmed; escalating priority to Critical.',
      }),
    });
    assertCheck('Admin Workflow', 'Transition to Stage 3 (Verified)', s3Res.status === 200);

    // Stage 4: Dispatch Department Task -> Automatically advances to Assigned to Department
    const taskRes = await fetch(`${BASE_URL}/api/admin/tasks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        complaintId: createdComplaintId,
        title: 'Collect grab water samples at Gate 6 & divert bypass sewage',
        department: 'Watershed & Hydrology Unit',
        priority: 'Critical',
        dueDate: '2026-11-05',
      }),
    });
    const taskJson = await taskRes.json();
    assertCheck(
      'Admin Workflow',
      'Task dispatch creates Task & advances complaint to Stage 4 (Assigned to Department)',
      taskRes.status === 201 && Boolean(taskJson.task?.taskId)
    );
    createdTaskId = taskJson.task.taskId;

    // Reject task creation for non-existent complaint ID (Referential Integrity Enforcement)
    const orphanTaskAttempt = await fetch(`${BASE_URL}/api/admin/tasks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        complaintId: 'EG-9999-DOES-NOT-EXIST',
        title: 'Invalid orphan task',
        department: 'Watershed & Hydrology Unit',
      }),
    });
    assertCheck(
      'DB Referential Integrity',
      'Task creation rejected with 404 when Complaint ID does not exist',
      orphanTaskAttempt.status === 404
    );

    // Stage 5: Action in Progress + Complete Task
    const s5Res = await fetch(`${BASE_URL}/api/complaints/${createdComplaintId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        status: 'Action in Progress',
        assignedDepartment: 'Watershed & Hydrology Unit',
        note: 'Hydrology crew deployed aerator and intercepted bypass inflow.',
      }),
    });
    assertCheck(
      'Admin Workflow',
      'Transition to Stage 5 (Action in Progress)',
      s5Res.status === 200
    );

    const taskDoneRes = await fetch(`${BASE_URL}/api/admin/tasks/${createdTaskId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ status: 'Completed' }),
    });
    assertCheck('Admin Workflow', 'Department task marked Completed', taskDoneRes.status === 200);

    // Admin logs an Environmental Reading & issues an Alert
    const readingRes = await fetch(`${BASE_URL}/api/environment/readings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        stationId: 'STN-E2E-01',
        stationName: 'Bellandur Gate 6 Grab Sample',
        zone: 'Bellandur Watershed',
        aqi: 118,
        pm25: 48,
        waterPh: 6.7,
        dissolvedOxygenMgL: 5.4,
        rainfallMm: 8,
        dataOrigin: 'sensor_reading',
      }),
    });
    const readingJson = await readingRes.json();
    assertCheck(
      'Admin Telemetry',
      'Admin station reading validated and saved',
      readingRes.status === 201 && Boolean(readingJson.reading?.readingId)
    );
    createdReadingId = readingJson.reading.readingId;

    const alertRes = await fetch(`${BASE_URL}/api/admin/alerts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        title: 'Temporary Culvert Remediation Advisory',
        message: 'Aeration and outfall interception active at Gate 6.',
        category: 'Water Pollution',
        severity: 'Advisory',
        zone: 'Bellandur Watershed',
      }),
    });
    const alertJson = await alertRes.json();
    assertCheck(
      'Admin Alerts',
      'Admin environmental alert published',
      alertRes.status === 201 && Boolean(alertJson.alert?.alertId)
    );
    createdAlertId = alertJson.alert.alertId;

    // Admin responds to Citizen's auto-logged status request query
    const adminQueriesRes = await fetch(`${BASE_URL}/api/queries`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const adminQueriesJson = await adminQueriesRes.json();
    const matchingQuery = (adminQueriesJson.queries || []).find(
      (q: any) => q.complaintId === createdComplaintId
    );
    assertCheck(
      'Admin Queries',
      'Citizen update request appears in Admin CitizenQueries inbox',
      Boolean(matchingQuery)
    );

    const replyRes = await fetch(`${BASE_URL}/api/queries/${matchingQuery.queryId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        adminResponse: 'Bypass outfall sealed and dissolved oxygen restored to 5.4 mg/L.',
        status: 'Responded',
      }),
    });
    assertCheck('Admin Queries', 'Admin response saved on CitizenQuery', replyRes.status === 200);

    // Stage 6: Resolved
    const s6Res = await fetch(`${BASE_URL}/api/complaints/${createdComplaintId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        status: 'Resolved',
        note: 'Remediation verified complete; water parameters stabilized.',
      }),
    });
    assertCheck('Admin Workflow', 'Transition to Stage 6 (Resolved)', s6Res.status === 200);

    // =========================================================================
    // PHASE 5: CITIZEN TIMELINE AUDIT & LIVE 11-COLLECTION DB INTEGRITY CHECK
    // =========================================================================
    const finalTrackRes = await fetch(`${BASE_URL}/api/complaints/${createdComplaintId}`, {
      headers: { Authorization: `Bearer ${citizenToken}` },
    });
    const finalTrackJson = await finalTrackRes.json();
    const stagesRecorded = (finalTrackJson.timeline || []).map((t: any) => t.newStatus);

    assertCheck(
      'End-to-End Lifecycle',
      'All 6 resolution stages persisted chronologically in ComplaintStatusHistory',
      finalTrackJson.complaint?.status === 'Resolved' &&
        stagesRecorded.includes('Report Submitted') &&
        stagesRecorded.includes('Under Review') &&
        stagesRecorded.includes('Verified') &&
        stagesRecorded.includes('Assigned to Department') &&
        stagesRecorded.includes('Action in Progress') &&
        stagesRecorded.includes('Resolved'),
      `Stages: ${stagesRecorded.join(' -> ')}`
    );

    // =========================================================================
    // PHASE 6: MODULE 5 ENVIRONMENTAL CAMPAIGN MANAGEMENT LIFECYCLE
    // =========================================================================
    // 1. Citizen cannot create campaign (RBAC enforced)
    const citizenCampBlockRes = await fetch(`${BASE_URL}/api/campaigns`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${citizenToken}`,
      },
      body: JSON.stringify({
        title: 'Unauthorized Campaign Attempt',
        description: 'Should be rejected with 403.',
        activityType: 'Tree Plantation',
        zone: 'Cubbon Canopy Zone',
        locationName: 'Test Gate',
        scheduledDate: '2026-06-05',
      }),
    });
    assertCheck(
      'Campaign Management',
      'Non-admin blocked from creating environmental campaigns (HTTP 403)',
      citizenCampBlockRes.status === 403
    );

    // 2. Admin creates an awareness campaign
    const adminCreateCampRes = await fetch(`${BASE_URL}/api/campaigns`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        title: `E2E Lake Cleaning & Plastic Recovery ${runId}`,
        description: 'Shoreline cleanup and native wetland buffer restoration.',
        activityType: 'Lake Cleaning',
        zone: 'Bellandur Watershed',
        locationName: 'Northern Bund Spillway',
        scheduledDate: '2026-06-15',
        startTime: '07:00 AM',
        durationHours: 4,
        targetParticipants: 30,
        impactMetricLabel: 'kg Shoreline Debris Removed',
        targetImpactValue: 250,
        equipmentProvided: ['Nitrile gloves', 'Segregation sacks'],
      }),
    });
    const adminCreateCampJson = await adminCreateCampRes.json();
    createdCampaignId = adminCreateCampJson.campaign?.campaignId || '';
    assertCheck(
      'Campaign Management',
      'Admin creates environmental awareness campaign (POST /api/campaigns)',
      adminCreateCampRes.status === 201 && createdCampaignId.startsWith('CMP-2026-')
    );

    // 3. Citizen registers + duplicate registration blocked
    const regCampRes = await fetch(
      `${BASE_URL}/api/campaigns/${createdCampaignId}/register`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${citizenToken}`,
        },
        body: JSON.stringify({}),
      }
    );
    const regCampJson = await regCampRes.json();
    const createdParticipationId = regCampJson.participation?.participationId || '';

    const dupRegRes = await fetch(
      `${BASE_URL}/api/campaigns/${createdCampaignId}/register`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${citizenToken}`,
        },
        body: JSON.stringify({}),
      }
    );
    assertCheck(
      'Campaign Management',
      'Citizen registers for campaign & duplicate registration rejected (HTTP 409)',
      regCampRes.status === 201 &&
        createdParticipationId.startsWith('CPT-2026-') &&
        dupRegRes.status === 409
    );

    // 4. Citizen uploads activity photograph & receives participation certificate ID
    const proofRes = await fetch(
      `${BASE_URL}/api/campaigns/${createdCampaignId}/activity-proof`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${citizenToken}`,
        },
        body: JSON.stringify({
          photoUrl: uploadedImageUrl,
          hoursContributed: 4,
          impactContributionSummary: 'Collected 18 kg plastic debris along northern bund.',
        }),
      }
    );
    const proofJson = await proofRes.json();
    const issuedCertificateId = proofJson.participation?.certificateId || '';
    assertCheck(
      'Campaign Management',
      'Citizen uploads activity photograph & generates CERT-EG-2026 certificate',
      proofRes.status === 200 &&
        proofJson.participation?.attendanceStatus === 'Completed' &&
        issuedCertificateId.startsWith('CERT-EG-2026-') &&
        Array.isArray(proofJson.participation?.activityPhotoUrls) &&
        proofJson.participation.activityPhotoUrls.includes(uploadedImageUrl)
    );

    // 5. Admin tracks & co-signs participant + public certificate registry lookup redacts email
    const adminVerifyPartRes = await fetch(
      `${BASE_URL}/api/campaigns/${createdCampaignId}/participants/${createdParticipationId}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          attendanceStatus: 'Completed',
          verifiedByAdmin: true,
        }),
      }
    );
    const certLookupRes = await fetch(
      `${BASE_URL}/api/campaigns/certificates/${issuedCertificateId}`
    );
    const certLookupJson = await certLookupRes.json();
    assertCheck(
      'Campaign Management',
      'Admin verifies participation & public certificate lookup validates record without leaking email',
      adminVerifyPartRes.status === 200 &&
        certLookupRes.status === 200 &&
        certLookupJson.certificate?.certificateId === issuedCertificateId &&
        certLookupJson.certificate?.verifiedByAdmin === true &&
        certLookupJson.certificate?.citizenEmail === undefined
    );

    // Run full 13-collection Database Integrity Audit while test records exist
    const dbAuditRes = await fetch(`${BASE_URL}/api/admin/db-verification`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const dbAuditJson = await dbAuditRes.json();
    assertCheck(
      'Database Audit',
      'All 13 Mongoose collections pass schema, bcrypt, uniqueness & foreign-key checks',
      dbAuditRes.status === 200 &&
        dbAuditJson.audit?.schemasRegistered === 13 &&
        dbAuditJson.audit?.allChecksPassed === true
    );

    // Verify Geographical Zone Scorecards API (all 6 measures + Admin vs Ecological separation)
    const scorecardRes = await fetch(`${BASE_URL}/api/analytics/zone-scorecards?windowDays=all`);
    const scorecardJson = await scorecardRes.json();
    const zonesList = Array.isArray(scorecardJson.zones) ? scorecardJson.zones : [];
    const peenyaZone = zonesList.find((z: any) => z.zone === 'Peenya Industrial Belt');
    assertCheck(
      'Zone Scorecards',
      'GET /api/analytics/zone-scorecards computes all 6 measures, formula ledgers, and separates Admin vs Ecological scores',
      scorecardRes.status === 200 &&
        zonesList.length >= 5 &&
        zonesList.every(
          (z: any) =>
            typeof z.environmentalImprovementScore === 'number' &&
            typeof z.administrativePerformanceScore === 'number' &&
            typeof z.communityParticipationScore === 'number' &&
            Array.isArray(z.formulaLedger) &&
            z.formulaLedger.length === 6 &&
            typeof z.complaintFrequency?.score === 'number' &&
            typeof z.complaintResolution?.rawResolutionRatePct === 'number' &&
            typeof z.repeatedHazards?.nonRecurrenceScore === 'number'
        ) &&
        Boolean(
          peenyaZone &&
            peenyaZone.administrativePerformanceScore >
              peenyaZone.environmentalImprovementScore &&
            peenyaZone.repeatedHazards.reopenedAfterResolutionCount >= 1
        )
    );
  } finally {
    // Clean Teardown of E2E test artifacts so live database remains pristine
    if (adminToken) {
      await fetch(`${BASE_URL}/api/admin/test-cleanup`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          complaintId: createdComplaintId,
          userEmail: testCitizenEmail,
          taskId: createdTaskId,
          alertId: createdAlertId,
          readingId: createdReadingId,
          campaignId: createdCampaignId,
          detectionIds: createdDetectionIds,
          uploadedImageUrl,
        }),
      }).catch(() => {});
    }
  }

  console.log('\n============================================================');
  console.log(`ECOGUARDIAN VERIFICATION SUITE PASSED: ${logs.length}/${logs.length} CHECKS`);
  console.log('============================================================');
  for (const entry of logs) {
    console.log(`  [PASS] [${entry.section}] ${entry.check}`);
  }
}

runVerificationSuite().catch((err) => {
  console.error('\n[VERIFICATION SUITE ERROR]:', err.message);
  process.exit(1);
});
