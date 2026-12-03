import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import {
  connectDatabase,
  dbStore,
  generateUniqueRecordId,
  runDatabaseIntegrityAudit,
} from './store.ts';
import {
  ensureCampaignBaselineData,
  ensureScorecardHistoricalSeries,
  seedIfEmpty,
} from './seed.ts';
import { verifyConnectivityAndModels } from './modelVerifier.ts';
import {
  analyzeEnvironmentalHazard,
  queryGoogleMapsGrounding,
  runMultiTurnEcoChat,
  transcribeAudioWithGemini,
} from './aiService.ts';
import type { ChatRolePersona, ChatTaskComplexity } from './aiService.ts';
import { storeUploadedImage } from './storageService.ts';
import {
  computeHotspots,
  computeZoneRiskMatrix,
  generatePlainLanguageBriefing,
} from './analytics.ts';
import { computeGeographicalZoneScorecards } from './zoneScorecard.ts';
import type { ScorecardWindow } from './zoneScorecard.ts';
import {
  createRateLimiter,
  validatePasswordStrength,
  verifyAdminRegistrationCode,
  verifyImageMagicBytes,
} from './security.ts';

export interface AuthPayload {
  userId: string;
  name: string;
  email: string;
  role: 'citizen' | 'admin';
  zone: string;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthPayload;
}

const JWT_ISSUER = 'ecoguardian-api';

function getJwtSecret(): string {
  return process.env.JWT_SECRET || 'ecoguardian_dev_jwt_secret_key_2026';
}

function signSessionToken(payload: AuthPayload): string {
  return jwt.sign(payload, getJwtSecret(), {
    algorithm: 'HS256',
    issuer: JWT_ISSUER,
    expiresIn: '7d',
  });
}

const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 35,
  message: 'Too many authentication attempts from this IP. Please retry in 15 minutes.',
});

const mutationLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  maxRequests: 60,
  message: 'Write rate limit exceeded. Please wait briefly before submitting additional records.',
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPEG, PNG, and WebP environmental photographs are accepted.'));
    }
  },
});

async function resolveVerifiedUser(req: Request): Promise<AuthPayload | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  try {
    const decoded = jwt.verify(token, getJwtSecret(), {
      algorithms: ['HS256'],
      issuer: JWT_ISSUER,
    }) as AuthPayload;

    // Live database verification prevents deleted accounts or stale role claims
    const dbUser = await dbStore.findOne('users', { _id: decoded.userId });
    if (!dbUser) return null;

    return {
      userId: String(dbUser._id),
      name: dbUser.name,
      email: dbUser.email,
      role: dbUser.role,
      zone: dbUser.zone,
    };
  } catch {
    return null;
  }
}

export async function authenticate(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const payload = await resolveVerifiedUser(req);
  if (!payload) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  req.user = payload;
  next();
}

export async function optionalAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const payload = await resolveVerifiedUser(req);
  if (payload) req.user = payload;
  next();
}

export function requireAdmin(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.user || req.user.role !== 'admin') {
    res.status(403).json({
      error: 'Administrator authorization required for this action.',
    });
    return;
  }
  next();
}

const VALID_CATEGORIES = [
  'Air Pollution',
  'Water Pollution',
  'Waste Pollution',
  'Vegetation Loss',
  'Flooding & Waterlogging',
];

const VALID_PRIORITIES = ['Low', 'Moderate', 'High', 'Critical'];

const VALID_STATUSES = [
  'Report Submitted',
  'Under Review',
  'Verified',
  'Assigned to Department',
  'Action in Progress',
  'Resolved',
  'Rejected',
];

/**
 * Strips private citizen identifiers when returning complaints to public/other-citizen endpoints.
 */
function sanitizePublicComplaint(c: Record<string, any>, viewer?: AuthPayload) {
  const isOwnerOrAdmin =
    viewer && (viewer.role === 'admin' || viewer.userId === String(c.citizenId));
  return {
    complaintId: c.complaintId,
    title: c.title,
    description: c.description,
    category: c.category,
    locationName: c.locationName,
    zone: c.zone,
    coordinates: c.coordinates,
    imageUrl: c.imageUrl,
    priority: c.priority,
    status: c.status,
    assignedDepartment: c.assignedDepartment,
    aiAssessment: c.aiAssessment,
    verificationNotes: c.verificationNotes,
    statusUpdateRequested: c.statusUpdateRequested,
    dataOrigin: c.dataOrigin,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    reporterDisplay: isOwnerOrAdmin ? c.citizenName : 'Verified Citizen Reporter',
    isOwnComplaint: Boolean(viewer && viewer.userId === String(c.citizenId)),
  };
}

export function createApiRouter(): express.Router {
  const router = express.Router();

  // ==========================================
  // 1. AUTHENTICATION ENDPOINTS
  // ==========================================
  router.post('/auth/register', authLimiter, async (req: Request, res: Response) => {
    try {
      const { name, email, password, zone, role, adminInviteCode } = req.body || {};
      if (!name || !email || !password || typeof email !== 'string' || typeof password !== 'string') {
        res.status(400).json({ error: 'Full name, email, and password are required.' });
        return;
      }
      const normalizedEmail = email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
        res.status(400).json({ error: 'Please provide a valid email address.' });
        return;
      }

      const pwdError = validatePasswordStrength(password);
      if (pwdError) {
        res.status(400).json({ error: pwdError });
        return;
      }

      // Prevent unauthorized privilege escalation
      let assignedRole: 'citizen' | 'admin' = 'citizen';
      if (role === 'admin') {
        if (!verifyAdminRegistrationCode(adminInviteCode)) {
          res.status(403).json({
            error:
              'Administrator self-registration requires a valid server-configured ADMIN_REGISTRATION_CODE.',
          });
          return;
        }
        assignedRole = 'admin';
      }

      const existing = await dbStore.findOne('users', { email: normalizedEmail });
      if (existing) {
        res.status(409).json({ error: 'An account with this email is already registered.' });
        return;
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const created = await dbStore.insert('users', {
        name: String(name).trim().slice(0, 120),
        email: normalizedEmail,
        passwordHash,
        role: assignedRole,
        zone: String(zone || 'Bellandur Watershed').trim().slice(0, 100),
      });

      const payload: AuthPayload = {
        userId: String(created._id),
        name: created.name,
        email: created.email,
        role: created.role,
        zone: created.zone,
      };
      const token = signSessionToken(payload);

      res.status(201).json({ token, user: payload });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Registration failed.' });
    }
  });

  router.post('/auth/login', authLimiter, async (req: Request, res: Response) => {
    try {
      const { email, password } = req.body || {};
      if (typeof email !== 'string' || typeof password !== 'string' || !email || !password) {
        res.status(400).json({ error: 'Valid email and password strings are required.' });
        return;
      }
      const normalizedEmail = email.trim().toLowerCase();
      const user = await dbStore.findOne('users', { email: normalizedEmail });
      if (!user) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      const valid = await bcrypt.compare(password, user.passwordHash);
      if (!valid) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      const payload: AuthPayload = {
        userId: String(user._id),
        name: user.name,
        email: user.email,
        role: user.role,
        zone: user.zone,
      };
      const token = signSessionToken(payload);

      res.json({ token, user: payload });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Login failed.' });
    }
  });

  router.get('/auth/me', authenticate, async (req: AuthenticatedRequest, res: Response) => {
    res.json({ user: req.user });
  });

  // ==========================================
  // 2. IMAGE UPLOAD ENDPOINT (Magic-Byte Verified)
  // ==========================================
  router.post(
    '/upload',
    mutationLimiter,
    optionalAuth,
    (req: Request, res: Response, next: NextFunction) => {
      upload.single('image')(req, res, (err: any) => {
        if (err) {
          res.status(400).json({ error: err.message || 'Image upload validation failed.' });
          return;
        }
        next();
      });
    },
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        if (!req.file) {
          res.status(400).json({ error: 'No image file provided.' });
          return;
        }

        const magicCheck = verifyImageMagicBytes(req.file.buffer);
        if (!magicCheck.valid || !magicCheck.detectedMime) {
          res.status(400).json({
            error:
              'Rejected corrupted or spoofed file: binary signature is not a valid JPEG, PNG, or WebP photograph.',
          });
          return;
        }

        const stored = await storeUploadedImage(
          req.file.buffer,
          magicCheck.detectedMime,
          req.file.originalname
        );

        const imageDoc = await dbStore.insert('complaintImages', {
          complaintId: String(req.body?.complaintId || ''),
          url: stored.url,
          publicId: stored.publicId,
          storageProvider: stored.storageProvider,
          originalFilename: stored.originalFilename.slice(0, 180),
          mimeType: stored.mimeType,
          sizeBytes: stored.sizeBytes,
          uploadedBy: req.user?.userId || 'citizen_guest',
        });

        res.status(201).json({
          image: {
            id: imageDoc._id,
            url: stored.url,
            storageProvider: stored.storageProvider,
            sizeBytes: stored.sizeBytes,
            mimeType: stored.mimeType,
          },
        });
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to store image.' });
      }
    }
  );

  // ==========================================
  // 3. AI HAZARD ANALYSIS & HISTORY ENDPOINTS
  // ==========================================
  router.post(
    '/ai/analyze',
    mutationLimiter,
    optionalAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const {
          description,
          selectedCategory,
          imageBase64,
          imageMimeType,
          imageUrl,
          sourceType,
        } = req.body || {};

        if (!description && !imageBase64 && !imageUrl) {
          res.status(400).json({
            error: 'Please provide an environmental photograph or hazard description to analyze.',
          });
          return;
        }

        const analysis = await analyzeEnvironmentalHazard({
          description: typeof description === 'string' ? description.slice(0, 2500) : '',
          selectedCategory,
          imageBase64,
          imageMimeType,
          imageUrl,
        });

        const detectionId = await generateUniqueRecordId(
          'aiDetections',
          'detectionId',
          'AID-2026',
          101
        );
        const savedDetection = await dbStore.insert('aiDetections', {
          detectionId,
          userId: req.user?.userId || 'guest',
          sourceType: sourceType === 'complaint_step2' ? 'complaint_step2' : 'standalone_lab',
          imageUrl: String(imageUrl || ''),
          inputDescription: String(description || '').slice(0, 600),
          analysisMethod: analysis.analysisMethod,
          isReliablyClassified: analysis.isReliablyClassified,
          classifiedCategory: analysis.classifiedCategory,
          confidenceLevel: analysis.confidenceLevel,
          confidenceScore: analysis.confidenceScore,
          preliminaryPriority: analysis.preliminaryPriority,
          environmentalIndicators: analysis.environmentalIndicators,
          possibleImpact: analysis.possibleImpact,
          riskAssessmentSummary: analysis.riskAssessmentSummary,
          recommendedActions: analysis.recommendedActions,
          scientificDisclaimer: analysis.scientificDisclaimer,
        });

        res.json({
          detectionId: savedDetection.detectionId,
          ...analysis,
          createdAt: savedDetection.createdAt,
        });
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'AI hazard analysis failed.' });
      }
    }
  );

  router.get('/ai/history', optionalAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const all = await dbStore.find('aiDetections', {}, 'createdAt', -1);
      const filtered =
        req.user?.role === 'admin'
          ? all.slice(0, 30)
          : all
              .filter(
                (d) =>
                  (req.user && d.userId === req.user.userId) ||
                  d.sourceType === 'standalone_lab'
              )
              .slice(0, 20)
              .map(({ userId: _uid, ...rest }) => rest);
      res.json({ detections: filtered });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Could not load AI detection history.' });
    }
  });

  // Google Maps Grounding Endpoint (gemini-3.8-flash + googleMaps tool)
  router.post(
    '/ai/maps-grounding',
    mutationLimiter,
    optionalAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const { query, latitude, longitude } = req.body || {};
        const cleanQuery = typeof query === 'string' ? query.trim().slice(0, 800) : '';
        if (!cleanQuery) {
          res.status(400).json({ error: 'Please provide a geographic or environmental facility query.' });
          return;
        }

        const lat = latitude !== undefined && latitude !== null && latitude !== '' ? Number(latitude) : undefined;
        const lng = longitude !== undefined && longitude !== null && longitude !== '' ? Number(longitude) : undefined;

        const result = await queryGoogleMapsGrounding({
          query: cleanQuery,
          latitude: lat,
          longitude: lng,
        });

        res.json(result);
      } catch (err: any) {
        res.status(502).json({
          error: err.message || 'Google Maps grounding request could not be completed.',
        });
      }
    }
  );

  // Microphone Audio Transcription Endpoint (gemini-3.5-transcribe)
  router.post(
    '/ai/transcribe',
    mutationLimiter,
    optionalAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const { audioBase64, mimeType } = req.body || {};
        if (typeof audioBase64 !== 'string' || audioBase64.trim().length < 32) {
          res.status(400).json({ error: 'Valid recorded audio data is required for transcription.' });
          return;
        }
        if (audioBase64.length > 9_500_000) {
          res.status(400).json({ error: 'Audio recording exceeds the maximum size limit (~7 MB).' });
          return;
        }

        const result = await transcribeAudioWithGemini({
          audioBase64,
          mimeType: typeof mimeType === 'string' ? mimeType : 'audio/webm',
        });

        res.json(result);
      } catch (err: any) {
        res.status(502).json({
          error: err.message || 'Audio transcription failed.',
        });
      }
    }
  );

  // Multi-Turn Gemini Environmental Chatbot Endpoint
  router.post(
    '/ai/chat',
    mutationLimiter,
    optionalAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const {
          messages,
          persona,
          complexity,
          enableMapsGrounding,
          latitude,
          longitude,
        } = req.body || {};

        if (!Array.isArray(messages) || messages.length === 0) {
          res.status(400).json({ error: 'Conversation message history is required.' });
          return;
        }

        const validPersonas: ChatRolePersona[] = [
          'citizen_guide',
          'environmental_scientist',
          'municipal_planner',
        ];
        const chosenPersona: ChatRolePersona = validPersonas.includes(persona)
          ? persona
          : 'citizen_guide';

        const validComplexities: ChatTaskComplexity[] = ['fast', 'general', 'complex'];
        const chosenComplexity: ChatTaskComplexity = validComplexities.includes(complexity)
          ? complexity
          : 'general';

        // Build concise live platform summary from MongoDB so the chatbot knows active registry state
        const [allComplaints, activeAlerts] = await Promise.all([
          dbStore.find('complaints', {}, 'createdAt', -1),
          dbStore.find('alerts', { active: true }, 'createdAt', -1),
        ]);
        const hotspots = computeHotspots(allComplaints as any);
        const unresolvedCount = allComplaints.filter((c: any) => c.status !== 'Resolved').length;
        const liveContextSummary = [
          `- Total registered environmental complaints: ${allComplaints.length} (${unresolvedCount} unresolved)`,
          `- Active public environmental alerts: ${activeAlerts.length}${
            activeAlerts.length > 0
              ? ` (Latest: "${activeAlerts[0].title}" in ${activeAlerts[0].zone}, severity ${activeAlerts[0].severity})`
              : ''
          }`,
          `- Recurring spatial hotspots (<=2.2 km cluster): ${hotspots.length}${
            hotspots.length > 0
              ? ` (${hotspots.map((h) => `${h.zone}: ${h.complaintCount} reports, dominant ${h.dominantCategory}`).join('; ')})`
              : ''
          }`,
        ].join('\n');

        const lat = latitude !== undefined && latitude !== null && latitude !== '' ? Number(latitude) : undefined;
        const lng = longitude !== undefined && longitude !== null && longitude !== '' ? Number(longitude) : undefined;

        const chatResult = await runMultiTurnEcoChat({
          messages: messages.map((m: any) => ({
            role: m?.role === 'model' ? 'model' : 'user',
            text: String(m?.text || '').slice(0, 3000),
          })),
          persona: chosenPersona,
          complexity: chosenComplexity,
          enableMapsGrounding: Boolean(enableMapsGrounding),
          latitude: lat,
          longitude: lng,
          liveContextSummary,
        });

        res.json(chatResult);
      } catch (err: any) {
        res.status(502).json({
          error: err.message || 'EcoGuardian AI Advisor could not process your message.',
        });
      }
    }
  );

  // ==========================================
  // 4. COMPLAINTS ENDPOINTS
  // ==========================================
  router.post(
    '/complaints',
    mutationLimiter,
    optionalAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const {
          title,
          description,
          category,
          locationName,
          zone,
          coordinates,
          imageUrl,
          priority,
          aiAssessment,
          reporterName,
        } = req.body || {};

        if (!title || !description || !category || !locationName) {
          res.status(400).json({
            error: 'Title, description, hazard category, and location name are required.',
          });
          return;
        }
        if (!VALID_CATEGORIES.includes(category)) {
          res.status(400).json({ error: `Invalid hazard category: ${category}` });
          return;
        }

        const lat = Number(coordinates?.lat);
        const lng = Number(coordinates?.lng);
        if (
          Number.isNaN(lat) ||
          Number.isNaN(lng) ||
          lat < -90 ||
          lat > 90 ||
          lng < -180 ||
          lng > 180
        ) {
          res.status(400).json({
            error: 'Valid GPS latitude (-90..90) and longitude (-180..180) coordinates are required.',
          });
          return;
        }

        const complaintId = await generateUniqueRecordId(
          'complaints',
          'complaintId',
          'EG-2026',
          1001
        );
        const citizenId = req.user?.userId || 'citizen_portal_submission';
        const citizenName =
          req.user?.name || String(reporterName || 'Citizen Reporter').trim().slice(0, 120);

        const resolvedPriority = VALID_PRIORITIES.includes(priority)
          ? priority
          : VALID_PRIORITIES.includes(aiAssessment?.preliminaryPriority)
            ? aiAssessment.preliminaryPriority
            : 'Moderate';

        const zoneCenters: Array<{ name: string; keyword: string; lat: number; lng: number }> = [
          { name: 'Bellandur Watershed', keyword: 'bellandur', lat: 12.9312, lng: 77.6761 },
          { name: 'Peenya Industrial Belt', keyword: 'peenya', lat: 13.0294, lng: 77.5184 },
          { name: 'Cubbon Canopy Zone', keyword: 'cubbon', lat: 12.9768, lng: 77.5936 },
          { name: 'Koramangala Floodplain', keyword: 'koramangala', lat: 12.9344, lng: 77.6254 },
          { name: 'Hebbal Lake Corridor', keyword: 'hebbal', lat: 13.0451, lng: 77.5908 },
        ];
        const inferZone = (): string => {
          if (typeof zone === 'string' && zone.trim()) {
            return zone.trim().slice(0, 100);
          }
          const lowerLoc = String(locationName || '').toLowerCase();
          const matchedByKeyword = zoneCenters.find((z) => lowerLoc.includes(z.keyword));
          if (matchedByKeyword) return matchedByKeyword.name;

          let nearest = zoneCenters[0];
          let minSqDist = Infinity;
          for (const z of zoneCenters) {
            const dLat = lat - z.lat;
            const dLng = lng - z.lng;
            const sqDist = dLat * dLat + dLng * dLng;
            if (sqDist < minSqDist) {
              minSqDist = sqDist;
              nearest = z;
            }
          }
          return nearest.name;
        };

        const created = await dbStore.insert('complaints', {
          complaintId,
          citizenId,
          citizenName,
          title: String(title).trim().slice(0, 200),
          description: String(description).trim().slice(0, 3000),
          category,
          locationName: String(locationName).trim().slice(0, 200),
          zone: inferZone(),
          coordinates: { lat, lng },
          imageUrl: String(imageUrl || ''),
          priority: resolvedPriority,
          status: 'Report Submitted',
          assignedDepartment: 'Unassigned',
          aiAssessment: aiAssessment
            ? {
                classifiedCategory: aiAssessment.classifiedCategory || category,
                confidenceLevel: aiAssessment.confidenceLevel || 'Moderate',
                confidenceScore: Number(aiAssessment.confidenceScore || 0),
                preliminaryPriority: aiAssessment.preliminaryPriority || resolvedPriority,
                analysisMethod: aiAssessment.analysisMethod || 'rule_based_fallback',
                suggestedActions: Array.isArray(aiAssessment.recommendedActions)
                  ? aiAssessment.recommendedActions
                  : Array.isArray(aiAssessment.suggestedActions)
                    ? aiAssessment.suggestedActions
                    : [],
                disclaimer: aiAssessment.scientificDisclaimer || aiAssessment.disclaimer || '',
              }
            : undefined,
          dataOrigin: 'citizen_reported',
        });

        // Maintain cross-collection relational links
        if (imageUrl) {
          await dbStore.updateOne(
            'complaintImages',
            { url: String(imageUrl) },
            { complaintId: created.complaintId }
          );
        }
        if (aiAssessment?.detectionId) {
          await dbStore.updateOne(
            'aiDetections',
            { detectionId: String(aiAssessment.detectionId) },
            { complaintId: created.complaintId }
          );
        }

        await dbStore.insert('complaintStatusHistory', {
          complaintId: created.complaintId,
          previousStatus: '',
          newStatus: 'Report Submitted',
          note: 'Environmental hazard report submitted via Citizen Portal.',
          updatedBy: citizenId,
          updatedByName: citizenName,
          updatedByRole: req.user?.role || 'citizen',
          timestamp: created.createdAt,
        });

        const assessmentId = await generateUniqueRecordId(
          'hazardAssessments',
          'assessmentId',
          'HZA-2026',
          101
        );
        const priorityScoreMap: Record<string, number> = {
          Low: 25,
          Moderate: 50,
          High: 75,
          Critical: 92,
        };
        await dbStore.insert('hazardAssessments', {
          assessmentId,
          complaintId: created.complaintId,
          zone: created.zone,
          category: created.category,
          severityScore: priorityScoreMap[resolvedPriority] || 50,
          recurrenceCount: 1,
          assessmentNotes: 'Initial automated triage logged on complaint registration.',
        });

        res.status(201).json({
          message: 'Environmental hazard complaint registered.',
          complaint: sanitizePublicComplaint(created, req.user),
        });
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Could not submit complaint.' });
      }
    }
  );

  router.get('/complaints', optionalAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { category, zone, status, mine, q } = req.query;
      let list = await dbStore.find('complaints', {}, 'createdAt', -1);

      if (mine === 'true') {
        if (!req.user) {
          res.status(401).json({ error: 'Authentication required to filter personal reports.' });
          return;
        }
        list = list.filter((c) => String(c.citizenId) === req.user!.userId);
      }
      if (category && category !== 'All') {
        list = list.filter((c) => c.category === category);
      }
      if (zone && zone !== 'All') {
        list = list.filter((c) => c.zone === zone);
      }
      if (status && status !== 'All') {
        list = list.filter((c) => c.status === status);
      }
      if (q && String(q).trim() !== '') {
        const needle = String(q).trim().toLowerCase();
        list = list.filter(
          (c) =>
            String(c.complaintId).toLowerCase().includes(needle) ||
            String(c.title).toLowerCase().includes(needle) ||
            String(c.locationName).toLowerCase().includes(needle) ||
            String(c.zone).toLowerCase().includes(needle)
        );
      }

      res.json({
        complaints: list.map((c) => sanitizePublicComplaint(c, req.user)),
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to fetch complaints.' });
    }
  });

  router.get('/complaints/:id', optionalAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const rawId = String(req.params.id).trim().toUpperCase();
      const all = await dbStore.find('complaints', {}, 'createdAt', -1);
      const complaint = all.find(
        (c) => String(c.complaintId).toUpperCase() === rawId || String(c._id) === req.params.id
      );
      if (!complaint) {
        res.status(404).json({ error: `Complaint ${req.params.id} was not found.` });
        return;
      }

      const history = await dbStore.find(
        'complaintStatusHistory',
        { complaintId: complaint.complaintId },
        'timestamp',
        1
      );

      const similarInZone = all
        .filter(
          (c) =>
            c.complaintId !== complaint.complaintId &&
            c.zone === complaint.zone &&
            c.status !== 'Rejected'
        )
        .slice(0, 4)
        .map((c) => ({
          complaintId: c.complaintId,
          title: c.title,
          category: c.category,
          locationName: c.locationName,
          priority: c.priority,
          status: c.status,
          createdAt: c.createdAt,
          dataOrigin: c.dataOrigin,
        }));

      const actions = await dbStore.find(
        'environmentalActions',
        { complaintId: complaint.complaintId },
        'loggedAt',
        -1
      );

      res.json({
        complaint: sanitizePublicComplaint(complaint, req.user),
        timeline: history.map((h) => ({
          previousStatus: h.previousStatus,
          newStatus: h.newStatus,
          note: h.note,
          updatedByRole: h.updatedByRole,
          updatedByName: h.updatedByRole === 'admin' ? h.updatedByName : 'Citizen Portal',
          timestamp: h.timestamp,
        })),
        similarComplaints: similarInZone,
        environmentalActions: actions,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Error retrieving complaint details.' });
    }
  });

  router.post(
    '/complaints/:id/request-update',
    mutationLimiter,
    optionalAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const rawId = String(req.params.id).trim().toUpperCase();
        const complaint = await dbStore.findOne('complaints', { complaintId: rawId });
        if (!complaint) {
          res.status(404).json({ error: 'Complaint not found.' });
          return;
        }
        if (complaint.status === 'Resolved' || complaint.status === 'Rejected') {
          res.status(400).json({
            error: `Complaint ${rawId} is already marked ${complaint.status}.`,
          });
          return;
        }

        const updated = await dbStore.updateOne(
          'complaints',
          { complaintId: rawId },
          {
            statusUpdateRequested: true,
            statusUpdateRequestedAt: new Date().toISOString(),
          }
        );

        const queryId = await generateUniqueRecordId(
          'citizenQueries',
          'queryId',
          'QRY-2026',
          10
        );
        await dbStore.insert('citizenQueries', {
          queryId,
          citizenId: req.user?.userId || 'citizen',
          citizenName: req.user?.name || 'Citizen Reporter',
          citizenEmail: req.user?.email || 'portal-followup@ecoguardian.org',
          complaintId: rawId,
          subject: `Status Update Request for ${rawId}`,
          message:
            String(req.body?.note || '').trim().slice(0, 1000) ||
            `Citizen requested an official status review on complaint ${rawId} (${complaint.title}).`,
          status: 'Open',
        });

        res.json({
          message: `Status update request logged for ${rawId}. Administrators have been notified.`,
          complaint: sanitizePublicComplaint(updated || complaint, req.user),
        });
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Could not request status update.' });
      }
    }
  );

  router.patch(
    '/complaints/:id/status',
    authenticate,
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const rawId = String(req.params.id).trim().toUpperCase();
        const { status, priority, assignedDepartment, note } = req.body || {};
        const existing = await dbStore.findOne('complaints', { complaintId: rawId });
        if (!existing) {
          res.status(404).json({ error: 'Complaint not found.' });
          return;
        }

        if (status && !VALID_STATUSES.includes(status)) {
          res.status(400).json({ error: `Invalid complaint status: ${status}` });
          return;
        }
        if (priority && !VALID_PRIORITIES.includes(priority)) {
          res.status(400).json({ error: `Invalid priority level: ${priority}` });
          return;
        }

        const updates: Record<string, any> = {
          statusUpdateRequested: false,
        };
        if (status) updates.status = status;
        if (priority) updates.priority = priority;
        if (assignedDepartment) updates.assignedDepartment = assignedDepartment;
        if (note !== undefined) updates.verificationNotes = String(note).slice(0, 1000);

        const updated = await dbStore.updateOne(
          'complaints',
          { complaintId: rawId },
          updates
        );

        if (status && status !== existing.status) {
          await dbStore.insert('complaintStatusHistory', {
            complaintId: rawId,
            previousStatus: existing.status,
            newStatus: status,
            note:
              String(note || '').trim().slice(0, 800) ||
              `Status updated to ${status} by administrator ${req.user!.name}.`,
            updatedBy: req.user!.userId,
            updatedByName: req.user!.name,
            updatedByRole: 'admin',
            timestamp: new Date().toISOString(),
          });
        }

        // Update HazardAssessment verification record when verified by Admin
        if (status === 'Verified') {
          const existingAssessment = await dbStore.findOne('hazardAssessments', {
            complaintId: rawId,
          });
          if (existingAssessment) {
            await dbStore.updateOne(
              'hazardAssessments',
              { assessmentId: existingAssessment.assessmentId },
              {
                verifiedByAdmin: req.user!.userId,
                assessmentNotes:
                  String(note || '').trim() || `Verified by ${req.user!.name}.`,
              }
            );
          } else {
            const assessmentId = await generateUniqueRecordId(
              'hazardAssessments',
              'assessmentId',
              'HZA-2026',
              101
            );
            await dbStore.insert('hazardAssessments', {
              assessmentId,
              complaintId: rawId,
              zone: existing.zone,
              category: existing.category,
              severityScore: 75,
              recurrenceCount: 1,
              verifiedByAdmin: req.user!.userId,
              assessmentNotes: String(note || '').trim() || `Verified by ${req.user!.name}.`,
            });
          }
        }

        if (assignedDepartment || status === 'Action in Progress' || status === 'Resolved') {
          const actionId = await generateUniqueRecordId(
            'environmentalActions',
            'actionId',
            'ACT-2026',
            101
          );
          await dbStore.insert('environmentalActions', {
            actionId,
            complaintId: rawId,
            department:
              assignedDepartment || existing.assignedDepartment || 'Environmental Command',
            actionType: status || 'Administrative Update',
            summary:
              String(note || '').trim().slice(0, 800) ||
              `Updated complaint ${rawId} status to ${status || existing.status}.`,
            loggedBy: req.user!.userId,
            loggedByName: req.user!.name,
            loggedAt: new Date().toISOString(),
          });
        }

        res.json({
          message: 'Complaint status updated and recorded in timeline.',
          complaint: updated,
        });
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Status update failed.' });
      }
    }
  );

  // ==========================================
  // 5. MAP & HOTSPOT ENDPOINTS
  // ==========================================
  router.get('/map/hazards', optionalAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { category, zone, q } = req.query;
      let complaints = await dbStore.find('complaints', {}, 'createdAt', -1);
      complaints = complaints.filter((c) => c.status !== 'Rejected');

      if (category && category !== 'All') {
        complaints = complaints.filter((c) => c.category === category);
      }
      if (zone && zone !== 'All') {
        complaints = complaints.filter((c) => c.zone === zone);
      }
      if (q && String(q).trim() !== '') {
        const needle = String(q).trim().toLowerCase();
        complaints = complaints.filter(
          (c) =>
            String(c.title).toLowerCase().includes(needle) ||
            String(c.complaintId).toLowerCase().includes(needle) ||
            String(c.locationName).toLowerCase().includes(needle) ||
            String(c.zone).toLowerCase().includes(needle)
        );
      }

      const hotspots = computeHotspots(complaints);
      const readings = await dbStore.find('environmentalReadings', {}, 'recordedAt', -1);

      res.json({
        hazards: complaints.map((c) => sanitizePublicComplaint(c, req.user)),
        hotspots,
        stations: readings,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load geospatial hazards.' });
    }
  });

  router.get('/hotspots', async (_req: Request, res: Response) => {
    try {
      const complaints = await dbStore.find('complaints', {}, 'createdAt', -1);
      const hotspots = computeHotspots(complaints);
      res.json({ hotspots });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to compute hotspots.' });
    }
  });

  // ==========================================
  // 6. DASHBOARD & INTELLIGENCE ENDPOINTS
  // ==========================================
  router.get('/dashboard/stats', async (req: Request, res: Response) => {
    try {
      const selectedZone = String(req.query.zone || 'All');
      const allComplaints = await dbStore.find('complaints', {}, 'createdAt', -1);
      const allReadings = await dbStore.find('environmentalReadings', {}, 'recordedAt', -1);

      const availableZones = Array.from(
        new Set([
          ...allComplaints.map((c) => c.zone).filter(Boolean),
          ...allReadings.map((r) => r.zone).filter(Boolean),
        ])
      ).sort();

      const filteredComplaints =
        selectedZone !== 'All'
          ? allComplaints.filter((c) => c.zone === selectedZone)
          : allComplaints;
      const filteredReadings =
        selectedZone !== 'All'
          ? allReadings.filter((r) => r.zone === selectedZone)
          : allReadings;

      const active = filteredComplaints.filter((c) => c.status !== 'Rejected');
      const resolved = active.filter((c) => c.status === 'Resolved').length;
      const pending = active.length - resolved;
      const highPriority = active.filter(
        (c) => c.priority === 'Critical' || c.priority === 'High'
      ).length;

      const byCategory = {
        'Air Pollution': active.filter((c) => c.category === 'Air Pollution').length,
        'Water Pollution': active.filter((c) => c.category === 'Water Pollution').length,
        'Waste Pollution': active.filter((c) => c.category === 'Waste Pollution').length,
        'Flooding & Waterlogging': active.filter((c) => c.category === 'Flooding & Waterlogging')
          .length,
        'Vegetation Loss': active.filter((c) => c.category === 'Vegetation Loss').length,
      };

      const bySeverity = {
        Critical: active.filter((c) => c.priority === 'Critical').length,
        High: active.filter((c) => c.priority === 'High').length,
        Moderate: active.filter((c) => c.priority === 'Moderate').length,
        Low: active.filter((c) => c.priority === 'Low').length,
      };

      const byStatus = {
        'Report Submitted': active.filter((c) => c.status === 'Report Submitted').length,
        'Under Review': active.filter((c) => c.status === 'Under Review').length,
        Verified: active.filter((c) => c.status === 'Verified').length,
        'Assigned to Department': active.filter((c) => c.status === 'Assigned to Department')
          .length,
        'Action in Progress': active.filter((c) => c.status === 'Action in Progress').length,
        Resolved: resolved,
      };

      const allHotspots = computeHotspots(filteredComplaints);
      const zoneRiskMatrix = computeZoneRiskMatrix(
        filteredComplaints,
        filteredReadings,
        allHotspots
      );

      const overallRiskScore =
        zoneRiskMatrix.length > 0
          ? Math.round(
              zoneRiskMatrix.reduce((sum, z) => sum + z.riskScore, 0) / zoneRiskMatrix.length
            )
          : 0;

      const briefing = generatePlainLanguageBriefing(
        filteredComplaints,
        zoneRiskMatrix,
        allHotspots,
        selectedZone
      );

      const dataOriginBreakdown = {
        citizenReported: active.filter((c) => c.dataOrigin === 'citizen_reported').length,
        demonstrationBaseline: active.filter((c) => c.dataOrigin === 'demonstration').length,
      };

      res.json({
        selectedZone,
        availableZones,
        totals: {
          total: active.length,
          pending,
          resolved,
          highPriority,
          air: byCategory['Air Pollution'],
          water: byCategory['Water Pollution'],
          waste: byCategory['Waste Pollution'],
          flooding: byCategory['Flooding & Waterlogging'],
          vegetation: byCategory['Vegetation Loss'],
        },
        byCategory,
        bySeverity,
        byStatus,
        overallRiskScore,
        riskFormulaDocumentation: {
          maxScore: 100,
          components: [
            'Unresolved Complaint Severity Weight (0–40 pts): Weighted sum (Low=1, Moderate=2.5, High=5, Critical=8) normalized against 18-pt zone saturation ceiling.',
            'Spatial Hotspot Recurrence Density (0–25 pts): 7 pts per clustered incident within a 2.2 km radius (capped at 25).',
            'Environmental Sensor Deviation Index (0–35 pts): Derived from station AQI (>50), Dissolved Oxygen (<5 mg/L), pH outside [6.5–8.5], rainfall (>30 mm), and waste load.',
          ],
        },
        zoneRiskMatrix,
        hotspots: allHotspots,
        briefing,
        dataOriginBreakdown,
        readings: filteredReadings,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to compute dashboard statistics.' });
    }
  });

  router.get('/dashboard/trends', async (req: Request, res: Response) => {
    try {
      const selectedZone = String(req.query.zone || 'All');
      const allComplaints = await dbStore.find('complaints', {}, 'createdAt', 1);
      const filtered =
        selectedZone !== 'All'
          ? allComplaints.filter((c) => c.zone === selectedZone && c.status !== 'Rejected')
          : allComplaints.filter((c) => c.status !== 'Rejected');

      const monthBuckets: Record<
        string,
        { total: number; resolved: number; air: number; water: number; waste: number; other: number }
      > = {};

      for (const c of filtered) {
        const dt = new Date(c.createdAt || Date.now());
        const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
        if (!monthBuckets[key]) {
          monthBuckets[key] = { total: 0, resolved: 0, air: 0, water: 0, waste: 0, other: 0 };
        }
        monthBuckets[key].total += 1;
        if (c.status === 'Resolved') monthBuckets[key].resolved += 1;
        if (c.category === 'Air Pollution') monthBuckets[key].air += 1;
        else if (c.category === 'Water Pollution') monthBuckets[key].water += 1;
        else if (c.category === 'Waste Pollution') monthBuckets[key].waste += 1;
        else monthBuckets[key].other += 1;
      }

      const sortedMonths = Object.keys(monthBuckets).sort();
      const monthlySeries = sortedMonths.map((m) => ({
        month: m,
        ...monthBuckets[m],
      }));

      let experimentalForecast: {
        available: boolean;
        reason?: string;
        nextPeriodLabel?: string;
        projectedComplaints?: number;
        methodologyNote?: string;
      } = {
        available: false,
        reason:
          'At least 3 distinct calendar months of historical complaint records are required before computing an experimental statistical trend projection.',
      };

      if (monthlySeries.length >= 3) {
        const y = monthlySeries.map((item) => item.total);
        const n = y.length;
        const xMean = (n - 1) / 2;
        const yMean = y.reduce((a, b) => a + b, 0) / n;
        let num = 0;
        let den = 0;
        for (let i = 0; i < n; i++) {
          num += (i - xMean) * (y[i] - yMean);
          den += (i - xMean) ** 2;
        }
        const slope = den === 0 ? 0 : num / den;
        const intercept = yMean - slope * xMean;
        const projected = Math.max(0, Math.round((intercept + slope * n) * 10) / 10);

        experimentalForecast = {
          available: true,
          nextPeriodLabel: 'Next 30-Day Window (Experimental OLS Estimate)',
          projectedComplaints: projected,
          methodologyNote:
            'Experimental Ordinary Least Squares (OLS) linear extrapolation across recorded monthly complaint counts. Not a scientifically validated meteorological or pollutant model.',
        };
      }

      res.json({
        monthlySeries,
        experimentalForecast,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to compute monthly trends.' });
    }
  });

  router.get('/analytics/zone-scorecards', async (req: Request, res: Response) => {
    try {
      const rawWindow = String(req.query.windowDays || 'all').toLowerCase();
      const windowDays: ScorecardWindow =
        rawWindow === '30' || rawWindow === '90' ? rawWindow : 'all';

      const [
        complaints,
        readings,
        tasks,
        queries,
        statusHistory,
        campaignParticipations,
      ] = await Promise.all([
        dbStore.find('complaints', {}, 'createdAt', 1),
        dbStore.find('environmentalReadings', {}, 'recordedAt', 1),
        dbStore.find('tasks', {}, 'createdAt', -1),
        dbStore.find('citizenQueries', {}, 'createdAt', -1),
        dbStore.find('complaintStatusHistory', {}, 'timestamp', 1),
        dbStore.find('campaignParticipations', {}, 'createdAt', -1),
      ]);

      const scorecardPayload = computeGeographicalZoneScorecards({
        complaints,
        readings,
        tasks,
        queries,
        statusHistory,
        campaignParticipations,
        windowDays,
      });

      res.json(scorecardPayload);
    } catch (err: any) {
      res
        .status(500)
        .json({ error: err.message || 'Failed to compute geographical zone scorecards.' });
    }
  });

  // ==========================================
  // 7. ADMINISTRATION & DB VERIFICATION ENDPOINTS
  // ==========================================
  router.get(
    '/admin/db-verification',
    authenticate,
    requireAdmin,
    async (_req: AuthenticatedRequest, res: Response) => {
      try {
        const [audit, modelVerification] = await Promise.all([
          runDatabaseIntegrityAudit(),
          verifyConnectivityAndModels({ skipReconnectIfInitialized: true }),
        ]);
        res.json({
          audit,
          modelVerification,
          securityPosture: {
            jwtAlgorithm: 'HS256 + Live DB Role Verification',
            passwordHashing: 'bcryptjs (cost factor 10)',
            nosqlSanitization: 'Active ($-operator & prototype key blocking)',
            xssSanitization: 'Active (script/event handler stripping + CSP)',
            uploadVerification: 'Magic-byte binary header verification (JPEG/PNG/WebP, ≤5 MB)',
            rateLimiting: 'Sliding-window IP rate limiters on auth & mutation routes',
          },
        });
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Database integrity audit failed.' });
      }
    }
  );

  router.get(
    '/admin/model-verification',
    authenticate,
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const probeLive = String(req.query.probe || '') === 'true';
        const report = await verifyConnectivityAndModels({
          skipReconnectIfInitialized: !probeLive,
        });
        res.json(report);
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Mongoose model verification failed.' });
      }
    }
  );

  router.post(
    '/admin/db-reconnect',
    authenticate,
    requireAdmin,
    async (_req: AuthenticatedRequest, res: Response) => {
      try {
        const connection = await connectDatabase();
        await seedIfEmpty();
        await ensureScorecardHistoricalSeries();
        await ensureCampaignBaselineData();
        const [audit, modelVerification] = await Promise.all([
          runDatabaseIntegrityAudit(),
          verifyConnectivityAndModels({ skipReconnectIfInitialized: true }),
        ]);
        res.json({
          mode: connection.mode,
          audit,
          modelVerification,
          securityPosture: {
            jwtAlgorithm: 'HS256 + Live DB Role Verification',
            passwordHashing: 'bcryptjs (cost factor 10)',
            nosqlSanitization: 'Active ($-operator & prototype key blocking)',
            xssSanitization: 'Active (script/event handler stripping + CSP)',
            uploadVerification: 'Magic-byte binary header verification (JPEG/PNG/WebP, ≤5 MB)',
            rateLimiting: 'Sliding-window IP rate limiters on auth & mutation routes',
          },
        });
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Database reconnection attempt failed.' });
      }
    }
  );

  router.get(
    '/admin/complaints',
    authenticate,
    requireAdmin,
    async (_req: AuthenticatedRequest, res: Response) => {
      try {
        const complaints = await dbStore.find('complaints', {}, 'createdAt', -1);
        res.json({ complaints });
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to load admin complaint registry.' });
      }
    }
  );

  router.get(
    '/admin/tasks',
    authenticate,
    requireAdmin,
    async (_req: AuthenticatedRequest, res: Response) => {
      try {
        const tasks = await dbStore.find('tasks', {}, 'createdAt', -1);
        res.json({ tasks });
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to load departmental tasks.' });
      }
    }
  );

  router.post(
    '/admin/tasks',
    authenticate,
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const { complaintId, title, department, priority, dueDate, notes } = req.body || {};
        if (!complaintId || !title || !department) {
          res.status(400).json({
            error: 'Complaint ID, task title, and responsible department are required.',
          });
          return;
        }

        const normalizedCid = String(complaintId).trim().toUpperCase();
        const existingComplaint = await dbStore.findOne('complaints', {
          complaintId: normalizedCid,
        });
        if (!existingComplaint) {
          res.status(404).json({
            error: `Cannot assign task: Complaint ${normalizedCid} does not exist in the registry.`,
          });
          return;
        }

        const taskId = await generateUniqueRecordId('tasks', 'taskId', 'TSK-2026', 101);
        const created = await dbStore.insert('tasks', {
          taskId,
          complaintId: normalizedCid,
          title: String(title).trim().slice(0, 240),
          department,
          priority: VALID_PRIORITIES.includes(priority) ? priority : 'High',
          status: 'Pending',
          assignedBy: req.user!.userId,
          assignedByName: req.user!.name,
          dueDate: dueDate || '',
          notes: String(notes || '').slice(0, 800),
        });

        if (existingComplaint.status !== 'Resolved') {
          await dbStore.updateOne(
            'complaints',
            { complaintId: existingComplaint.complaintId },
            {
              assignedDepartment: department,
              status: 'Assigned to Department',
              priority: VALID_PRIORITIES.includes(priority)
                ? priority
                : existingComplaint.priority,
            }
          );
          await dbStore.insert('complaintStatusHistory', {
            complaintId: existingComplaint.complaintId,
            previousStatus: existingComplaint.status,
            newStatus: 'Assigned to Department',
            note: `Task ${taskId} assigned to ${department}: ${title}`,
            updatedBy: req.user!.userId,
            updatedByName: req.user!.name,
            updatedByRole: 'admin',
            timestamp: new Date().toISOString(),
          });
        }

        const actionId = await generateUniqueRecordId(
          'environmentalActions',
          'actionId',
          'ACT-2026',
          101
        );
        await dbStore.insert('environmentalActions', {
          actionId,
          complaintId: normalizedCid,
          taskId,
          department,
          actionType: 'Task Dispatched',
          summary: `Assigned ${taskId} (${title}) to ${department}.`,
          loggedBy: req.user!.userId,
          loggedByName: req.user!.name,
          loggedAt: new Date().toISOString(),
        });

        res.status(201).json({ task: created });
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to create departmental task.' });
      }
    }
  );

  router.patch(
    '/admin/tasks/:taskId',
    authenticate,
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const { status, notes } = req.body || {};
        if (status && !['Pending', 'In Progress', 'Completed'].includes(status)) {
          res.status(400).json({ error: `Invalid task status: ${status}` });
          return;
        }
        const updated = await dbStore.updateOne(
          'tasks',
          { taskId: req.params.taskId },
          { ...(status ? { status } : {}), ...(notes !== undefined ? { notes } : {}) }
        );
        if (!updated) {
          res.status(404).json({ error: 'Task not found.' });
          return;
        }
        res.json({ task: updated });
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to update task.' });
      }
    }
  );

  router.get('/admin/alerts', async (_req: Request, res: Response) => {
    try {
      const alerts = await dbStore.find('alerts', {}, 'createdAt', -1);
      res.json({ alerts });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to fetch environmental alerts.' });
    }
  });

  router.post(
    '/admin/alerts',
    authenticate,
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const {
          title,
          message,
          category,
          severity,
          zone,
          coordinates,
          recommendedPrecautions,
        } = req.body || {};

        if (!title || !message || !category || !zone) {
          res.status(400).json({
            error: 'Alert title, public advisory message, hazard category, and zone are required.',
          });
          return;
        }

        const alertId = await generateUniqueRecordId('alerts', 'alertId', 'ALT-2026', 10);
        const created = await dbStore.insert('alerts', {
          alertId,
          title: String(title).trim().slice(0, 200),
          message: String(message).trim().slice(0, 2000),
          category,
          severity: ['Advisory', 'Watch', 'Warning', 'Emergency'].includes(severity)
            ? severity
            : 'Warning',
          zone: String(zone).trim(),
          coordinates: coordinates || { lat: 12.9716, lng: 77.5946 },
          active: true,
          recommendedPrecautions: Array.isArray(recommendedPrecautions)
            ? recommendedPrecautions
            : String(recommendedPrecautions || '')
                .split('\n')
                .map((s) => s.trim())
                .filter(Boolean),
          createdBy: req.user!.userId,
          createdByName: req.user!.name,
          dataOrigin: 'admin_issued',
        });

        res.status(201).json({ alert: created });
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to issue environmental alert.' });
      }
    }
  );

  router.patch(
    '/admin/alerts/:alertId',
    authenticate,
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const { active } = req.body || {};
        const updated = await dbStore.updateOne(
          'alerts',
          { alertId: req.params.alertId },
          { active: Boolean(active) }
        );
        if (!updated) {
          res.status(404).json({ error: 'Alert not found.' });
          return;
        }
        res.json({ alert: updated });
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to update alert status.' });
      }
    }
  );

  // ==========================================
  // 8. CITIZEN QUERIES ENDPOINTS
  // ==========================================
  router.post(
    '/queries',
    mutationLimiter,
    optionalAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const { citizenName, citizenEmail, complaintId, subject, message } = req.body || {};
        const resolvedName = req.user?.name || String(citizenName || '').trim();
        const resolvedEmail = req.user?.email || String(citizenEmail || '').trim().toLowerCase();
        if (!resolvedName || !resolvedEmail || !subject || !message) {
          res.status(400).json({
            error: 'Name, email, subject, and query message are required.',
          });
          return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resolvedEmail)) {
          res.status(400).json({ error: 'Please provide a valid email address.' });
          return;
        }

        const queryId = await generateUniqueRecordId(
          'citizenQueries',
          'queryId',
          'QRY-2026',
          10
        );
        const created = await dbStore.insert('citizenQueries', {
          queryId,
          citizenId: req.user?.userId || 'guest',
          citizenName: resolvedName.slice(0, 120),
          citizenEmail: resolvedEmail,
          complaintId: String(complaintId || '').trim().toUpperCase(),
          subject: String(subject).trim().slice(0, 200),
          message: String(message).trim().slice(0, 2000),
          status: 'Open',
        });

        res.status(201).json({ query: created });
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to submit citizen query.' });
      }
    }
  );

  router.get('/queries', authenticate, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const all = await dbStore.find('citizenQueries', {}, 'createdAt', -1);
      const queries =
        req.user!.role === 'admin'
          ? all
          : all.filter(
              (q) =>
                q.citizenId === req.user!.userId || q.citizenEmail === req.user!.email
            );
      res.json({ queries });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to retrieve queries.' });
    }
  });

  router.patch(
    '/queries/:queryId',
    authenticate,
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const { adminResponse, status } = req.body || {};
        if (!adminResponse || !String(adminResponse).trim()) {
          res.status(400).json({ error: 'An official response message is required.' });
          return;
        }
        const updated = await dbStore.updateOne(
          'citizenQueries',
          { queryId: req.params.queryId },
          {
            adminResponse: String(adminResponse).trim().slice(0, 2000),
            status: ['Open', 'Responded', 'Closed'].includes(status) ? status : 'Responded',
            respondedByName: req.user!.name,
          }
        );
        if (!updated) {
          res.status(404).json({ error: 'Citizen query not found.' });
          return;
        }
        res.json({ query: updated });
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to respond to citizen query.' });
      }
    }
  );

  // ==========================================
  // 9. ENVIRONMENTAL READINGS ENDPOINTS
  // ==========================================
  router.get('/environment/readings', async (req: Request, res: Response) => {
    try {
      const { zone } = req.query;
      let readings = await dbStore.find('environmentalReadings', {}, 'recordedAt', -1);
      if (zone && zone !== 'All') {
        readings = readings.filter((r) => r.zone === zone);
      }
      res.json({ readings });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to fetch environmental readings.' });
    }
  });

  router.post(
    '/environment/readings',
    authenticate,
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const {
          stationId,
          stationName,
          zone,
          coordinates,
          aqi,
          pm25,
          waterPh,
          dissolvedOxygenMgL,
          turbidityNtu,
          rainfallMm,
          wasteLoadTons,
          canopyCoverPct,
          dataOrigin,
        } = req.body || {};

        if (!stationId || !stationName || !zone) {
          res.status(400).json({
            error: 'Station ID, station name, and zone are required.',
          });
          return;
        }

        const numAqi = Number(aqi ?? 50);
        const numPh = Number(waterPh ?? 7.0);
        if (Number.isNaN(numAqi) || numAqi < 0 || numAqi > 500) {
          res.status(400).json({ error: 'AQI must be between 0 and 500.' });
          return;
        }
        if (Number.isNaN(numPh) || numPh < 0 || numPh > 14) {
          res.status(400).json({ error: 'Water pH must be between 0 and 14.' });
          return;
        }

        const readingId = await generateUniqueRecordId(
          'environmentalReadings',
          'readingId',
          'ENV-2026',
          10
        );
        const created = await dbStore.insert('environmentalReadings', {
          readingId,
          stationId: String(stationId).trim().slice(0, 40),
          stationName: String(stationName).trim().slice(0, 140),
          zone: String(zone).trim(),
          coordinates: {
            lat: Number(coordinates?.lat ?? 12.9716),
            lng: Number(coordinates?.lng ?? 77.5946),
          },
          aqi: numAqi,
          pm25: Math.max(0, Number(pm25 ?? 18)),
          waterPh: numPh,
          dissolvedOxygenMgL: Math.max(0, Number(dissolvedOxygenMgL ?? 6.5)),
          turbidityNtu: Math.max(0, Number(turbidityNtu ?? 5)),
          rainfallMm: Math.max(0, Number(rainfallMm ?? 0)),
          wasteLoadTons: Math.max(0, Number(wasteLoadTons ?? 0)),
          canopyCoverPct: Math.min(100, Math.max(0, Number(canopyCoverPct ?? 25))),
          recordedBy: req.user!.userId,
          dataOrigin: dataOrigin === 'sensor_reading' ? 'sensor_reading' : 'field_observation',
          recordedAt: new Date().toISOString(),
        });

        res.status(201).json({ reading: created });
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to record environmental reading.' });
      }
    }
  );

  // ==========================================
  // 10. MODULE 5: ENVIRONMENTAL CAMPAIGN MANAGEMENT ENDPOINTS
  // ==========================================
  const VALID_CAMPAIGN_TYPES = [
    'Tree Plantation',
    'Lake Cleaning',
    'Plastic Reduction',
    'Water Conservation',
  ];
  const VALID_CAMPAIGN_STATUSES = ['Upcoming', 'Ongoing', 'Completed', 'Cancelled'];
  const VALID_ATTENDANCE_STATUSES = ['Registered', 'Checked In', 'Completed'];

  function sanitizePublicParticipation(p: Record<string, any>) {
    return {
      participationId: p.participationId,
      campaignId: p.campaignId,
      citizenDisplayName: p.citizenName,
      zone: p.zone,
      attendanceStatus: p.attendanceStatus,
      hoursContributed: p.hoursContributed,
      impactContributionSummary: p.impactContributionSummary,
      activityPhotoUrls: Array.isArray(p.activityPhotoUrls) ? p.activityPhotoUrls : [],
      photoSubmittedAt: p.photoSubmittedAt,
      verifiedByAdmin: Boolean(p.verifiedByAdmin),
      verifiedByName: p.verifiedByName || '',
      certificateId: p.certificateId || '',
      certificateIssuedAt: p.certificateIssuedAt || null,
      createdAt: p.createdAt,
    };
  }

  router.get('/campaigns', optionalAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { activityType, zone, status, q } = req.query;
      const [allCampaigns, allParticipations] = await Promise.all([
        dbStore.find('campaigns', {}, 'scheduledDate', 1),
        dbStore.find('campaignParticipations', {}, 'createdAt', -1),
      ]);

      let filtered = allCampaigns;
      if (activityType && activityType !== 'All') {
        filtered = filtered.filter((c) => c.activityType === activityType);
      }
      if (zone && zone !== 'All') {
        filtered = filtered.filter((c) => c.zone === zone);
      }
      if (status && status !== 'All') {
        filtered = filtered.filter((c) => c.status === status);
      }
      if (q && String(q).trim() !== '') {
        const needle = String(q).trim().toLowerCase();
        filtered = filtered.filter(
          (c) =>
            String(c.title).toLowerCase().includes(needle) ||
            String(c.campaignId).toLowerCase().includes(needle) ||
            String(c.locationName).toLowerCase().includes(needle) ||
            String(c.zone).toLowerCase().includes(needle)
        );
      }

      const partByCampaign = new Map<string, Record<string, any>[]>();
      for (const p of allParticipations) {
        const cid = String(p.campaignId || '');
        const list = partByCampaign.get(cid) || [];
        list.push(p);
        partByCampaign.set(cid, list);
      }

      const enriched = filtered.map((c) => {
        const parts = partByCampaign.get(String(c.campaignId)) || [];
        const registeredCount = parts.length;
        const checkedInCount = parts.filter(
          (p) => p.attendanceStatus === 'Checked In' || p.attendanceStatus === 'Completed'
        ).length;
        const completedCount = parts.filter(
          (p) => p.attendanceStatus === 'Completed'
        ).length;
        const volunteerHours =
          Math.round(
            parts.reduce((acc, p) => acc + Number(p.hoursContributed || 0), 0) * 10
          ) / 10;

        const activityPhotos = parts.flatMap((p) =>
          (Array.isArray(p.activityPhotoUrls) ? p.activityPhotoUrls : []).map(
            (url: string) => ({
              participationId: p.participationId,
              citizenDisplayName: p.citizenName,
              photoUrl: url,
              summary: p.impactContributionSummary || '',
              verifiedByAdmin: Boolean(p.verifiedByAdmin),
              submittedAt: p.photoSubmittedAt || p.updatedAt || p.createdAt,
            })
          )
        );

        const myParticipation = req.user
          ? parts.find((p) => String(p.citizenId) === req.user!.userId) || null
          : null;

        return {
          ...c,
          registeredCount,
          checkedInCount,
          completedCount,
          volunteerHours,
          activityPhotos,
          myParticipation,
          ...(req.user?.role === 'admin' ? { participants: parts } : {}),
        };
      });

      const totalPhotos = allParticipations.reduce(
        (sum, p) =>
          sum + (Array.isArray(p.activityPhotoUrls) ? p.activityPhotoUrls.length : 0),
        0
      );
      const certificatesIssued = allParticipations.filter((p) =>
        Boolean(p.certificateId)
      ).length;
      const totalVolunteerHours =
        Math.round(
          allParticipations.reduce(
            (sum, p) => sum + Number(p.hoursContributed || 0),
            0
          ) * 10
        ) / 10;

      res.json({
        campaigns: enriched,
        summary: {
          totalCampaigns: allCampaigns.length,
          activeOrUpcomingCampaigns: allCampaigns.filter(
            (c) => c.status === 'Upcoming' || c.status === 'Ongoing'
          ).length,
          totalRegistrations: allParticipations.length,
          completedParticipations: allParticipations.filter(
            (p) => p.attendanceStatus === 'Completed'
          ).length,
          totalVolunteerHours,
          totalActivityPhotos: totalPhotos,
          certificatesIssued,
        },
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Failed to load environmental campaigns.' });
    }
  });

  router.get(
    '/campaigns/my-participations',
    authenticate,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const [allCampaigns, allParticipations] = await Promise.all([
          dbStore.find('campaigns', {}, 'scheduledDate', -1),
          dbStore.find('campaignParticipations', {}, 'createdAt', -1),
        ]);
        const campMap = new Map<string, Record<string, any>>();
        for (const c of allCampaigns) campMap.set(String(c.campaignId), c);

        const mine =
          req.user!.role === 'admin'
            ? allParticipations
            : allParticipations.filter((p) => String(p.citizenId) === req.user!.userId);

        const enriched = mine.map((p) => {
          const camp = campMap.get(String(p.campaignId));
          return {
            ...p,
            campaignTitle: camp?.title || p.campaignId,
            activityType: camp?.activityType || 'Environmental Stewardship',
            scheduledDate: camp?.scheduledDate || '',
            startTime: camp?.startTime || '',
            locationName: camp?.locationName || p.zone,
            organizerName: camp?.organizerName || 'EcoGuardian Municipal Stewardship',
            durationHours: camp?.durationHours || 3,
          };
        });

        res.json({ participations: enriched });
      } catch (err: any) {
        res
          .status(500)
          .json({ error: err.message || 'Failed to load campaign participation records.' });
      }
    }
  );

  router.get(
    '/campaigns/certificates/:certificateId',
    optionalAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const certId = String(req.params.certificateId || '').trim().toUpperCase();
        const participation = await dbStore.findOne('campaignParticipations', {
          certificateId: certId,
        });
        if (!participation) {
          res.status(404).json({
            error: `Certificate ${certId} was not found in the EcoGuardian Stewardship Registry.`,
          });
          return;
        }

        const campaign = await dbStore.findOne('campaigns', {
          campaignId: participation.campaignId,
        });

        res.json({
          certificate: {
            certificateId: participation.certificateId,
            participationId: participation.participationId,
            participantName: participation.citizenName,
            campaignId: participation.campaignId,
            campaignTitle: campaign?.title || participation.campaignId,
            activityType: campaign?.activityType || 'Environmental Stewardship',
            zone: participation.zone,
            locationName: campaign?.locationName || participation.zone,
            scheduledDate: campaign?.scheduledDate || '',
            hoursContributed: participation.hoursContributed,
            impactContributionSummary: participation.impactContributionSummary,
            verifiedByAdmin: Boolean(participation.verifiedByAdmin),
            verifiedByName:
              participation.verifiedByName ||
              campaign?.organizerName ||
              'EcoGuardian Municipal Stewardship',
            organizerName:
              campaign?.organizerName || 'EcoGuardian Municipal Stewardship',
            issuedAt: participation.certificateIssuedAt || participation.updatedAt,
          },
        });
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Certificate verification failed.' });
      }
    }
  );

  router.get(
    '/campaigns/:campaignId',
    optionalAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const cid = String(req.params.campaignId || '').trim().toUpperCase();
        const campaign = await dbStore.findOne('campaigns', { campaignId: cid });
        if (!campaign) {
          res.status(404).json({ error: `Campaign ${cid} not found.` });
          return;
        }
        const parts = await dbStore.find(
          'campaignParticipations',
          { campaignId: cid },
          'createdAt',
          -1
        );
        const myParticipation = req.user
          ? parts.find((p) => String(p.citizenId) === req.user!.userId) || null
          : null;

        res.json({
          campaign,
          registeredCount: parts.length,
          completedCount: parts.filter((p) => p.attendanceStatus === 'Completed').length,
          publicParticipants: parts.map(sanitizePublicParticipation),
          participants: req.user?.role === 'admin' ? parts : undefined,
          myParticipation,
        });
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to load campaign details.' });
      }
    }
  );

  router.post(
    '/campaigns',
    mutationLimiter,
    authenticate,
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const {
          title,
          description,
          activityType,
          zone,
          locationName,
          coordinates,
          scheduledDate,
          startTime,
          durationHours,
          targetParticipants,
          impactMetricLabel,
          targetImpactValue,
          coverImageUrl,
          equipmentProvided,
          status,
        } = req.body || {};

        if (!title || !description || !activityType || !zone || !locationName || !scheduledDate) {
          res.status(400).json({
            error:
              'Campaign title, description, activity type, zone, meeting location, and scheduled date are required.',
          });
          return;
        }

        if (!VALID_CAMPAIGN_TYPES.includes(activityType)) {
          res.status(400).json({
            error: `Activity type must be one of: ${VALID_CAMPAIGN_TYPES.join(', ')}.`,
          });
          return;
        }

        const campaignId = await generateUniqueRecordId(
          'campaigns',
          'campaignId',
          'CMP-2026',
          105
        );

        const defaultMetricByType: Record<string, string> = {
          'Tree Plantation': 'Native Saplings Planted',
          'Lake Cleaning': 'kg Shoreline Debris Removed',
          'Plastic Reduction': 'kg Plastic Diverted',
          'Water Conservation': 'Recharge Pits & Fixtures Audited',
        };

        const parsedEquipment = Array.isArray(equipmentProvided)
          ? equipmentProvided.map((s) => String(s).trim()).filter(Boolean)
          : String(equipmentProvided || '')
              .split(/\n|,/)
              .map((s) => s.trim())
              .filter(Boolean);

        const created = await dbStore.insert('campaigns', {
          campaignId,
          title: String(title).trim().slice(0, 200),
          description: String(description).trim().slice(0, 3000),
          activityType,
          zone: String(zone).trim(),
          locationName: String(locationName).trim().slice(0, 240),
          coordinates: {
            lat: Number(coordinates?.lat ?? 12.9716),
            lng: Number(coordinates?.lng ?? 77.5946),
          },
          scheduledDate: String(scheduledDate).trim().slice(0, 20),
          startTime: String(startTime || '07:30 AM').trim().slice(0, 30),
          durationHours: Math.min(24, Math.max(0.5, Number(durationHours || 3))),
          targetParticipants: Math.max(1, Math.round(Number(targetParticipants || 40))),
          impactMetricLabel:
            String(impactMetricLabel || '').trim() ||
            defaultMetricByType[activityType] ||
            'Units Completed',
          targetImpactValue: Math.max(0, Number(targetImpactValue ?? 100)),
          recordedImpactValue: 0,
          coverImageUrl: String(coverImageUrl || '').trim(),
          equipmentProvided: parsedEquipment,
          status: VALID_CAMPAIGN_STATUSES.includes(status) ? status : 'Upcoming',
          organizerName: `${req.user!.name} · EcoGuardian Stewardship`,
          createdBy: req.user!.userId,
          dataOrigin: 'admin_created',
        });

        res.status(201).json({ campaign: created });
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to create campaign.' });
      }
    }
  );

  router.patch(
    '/campaigns/:campaignId',
    mutationLimiter,
    authenticate,
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const cid = String(req.params.campaignId || '').trim().toUpperCase();
        const { status, recordedImpactValue, targetParticipants } = req.body || {};

        const updates: Record<string, any> = {};
        if (status !== undefined) {
          if (!VALID_CAMPAIGN_STATUSES.includes(status)) {
            res.status(400).json({ error: `Invalid campaign status: ${status}` });
            return;
          }
          updates.status = status;
        }
        if (recordedImpactValue !== undefined) {
          updates.recordedImpactValue = Math.max(0, Number(recordedImpactValue));
        }
        if (targetParticipants !== undefined) {
          updates.targetParticipants = Math.max(1, Math.round(Number(targetParticipants)));
        }

        const updated = await dbStore.updateOne('campaigns', { campaignId: cid }, updates);
        if (!updated) {
          res.status(404).json({ error: `Campaign ${cid} not found.` });
          return;
        }
        res.json({ campaign: updated });
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Failed to update campaign.' });
      }
    }
  );

  router.post(
    '/campaigns/:campaignId/register',
    mutationLimiter,
    authenticate,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const cid = String(req.params.campaignId || '').trim().toUpperCase();
        const campaign = await dbStore.findOne('campaigns', { campaignId: cid });
        if (!campaign) {
          res.status(404).json({ error: `Campaign ${cid} does not exist.` });
          return;
        }
        if (campaign.status === 'Cancelled') {
          res.status(400).json({ error: 'Registration is closed for cancelled campaigns.' });
          return;
        }

        const existing = await dbStore.findOne('campaignParticipations', {
          campaignId: cid,
          citizenId: req.user!.userId,
        });
        if (existing) {
          res.status(409).json({
            error: 'You are already registered for this environmental campaign.',
            participation: existing,
          });
          return;
        }

        const currentCount = await dbStore.count('campaignParticipations', {
          campaignId: cid,
        });
        if (currentCount >= Number(campaign.targetParticipants || 40)) {
          res.status(400).json({
            error: 'This campaign has reached its maximum volunteer capacity.',
          });
          return;
        }

        const participationId = await generateUniqueRecordId(
          'campaignParticipations',
          'participationId',
          'CPT-2026',
          1003
        );

        const created = await dbStore.insert('campaignParticipations', {
          participationId,
          campaignId: cid,
          citizenId: req.user!.userId,
          citizenName: req.user!.name,
          citizenEmail: req.user!.email,
          zone: campaign.zone,
          attendanceStatus: 'Registered',
          hoursContributed: 0,
          impactContributionSummary: '',
          activityPhotoUrls: [],
          verifiedByAdmin: false,
          verifiedByName: '',
          certificateId: '',
        });

        res.status(201).json({ participation: created });
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Campaign registration failed.' });
      }
    }
  );

  router.post(
    '/campaigns/:campaignId/activity-proof',
    mutationLimiter,
    authenticate,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const cid = String(req.params.campaignId || '').trim().toUpperCase();
        const campaign = await dbStore.findOne('campaigns', { campaignId: cid });
        if (!campaign) {
          res.status(404).json({ error: `Campaign ${cid} not found.` });
          return;
        }

        const existing = await dbStore.findOne('campaignParticipations', {
          campaignId: cid,
          citizenId: req.user!.userId,
        });
        if (!existing) {
          res.status(404).json({
            error: 'Please register for this campaign before uploading activity photographs.',
          });
          return;
        }

        const { photoUrl, photoUrls, hoursContributed, impactContributionSummary } =
          req.body || {};

        const incomingUrls: string[] = [];
        if (typeof photoUrl === 'string' && photoUrl.trim()) {
          incomingUrls.push(photoUrl.trim());
        }
        if (Array.isArray(photoUrls)) {
          for (const u of photoUrls) {
            if (typeof u === 'string' && u.trim()) incomingUrls.push(u.trim());
          }
        }

        const validUrls = incomingUrls.filter(
          (u) =>
            u.startsWith('/uploads/') ||
            u.startsWith('/src/assets/') ||
            u.startsWith('https://')
        );

        const mergedPhotos = Array.from(
          new Set([
            ...(Array.isArray(existing.activityPhotoUrls)
              ? existing.activityPhotoUrls
              : []),
            ...validUrls,
          ])
        );

        if (mergedPhotos.length === 0) {
          res.status(400).json({
            error: 'Please upload at least one valid campaign activity photograph.',
          });
          return;
        }

        const resolvedHours =
          hoursContributed !== undefined && Number(hoursContributed) > 0
            ? Math.min(48, Math.max(0.5, Number(hoursContributed)))
            : Number(existing.hoursContributed) > 0
              ? Number(existing.hoursContributed)
              : Number(campaign.durationHours || 3);

        const nowIso = new Date().toISOString();
        let certificateId = String(existing.certificateId || '');
        let certificateIssuedAt = existing.certificateIssuedAt || null;
        if (!certificateId) {
          certificateId = await generateUniqueRecordId(
            'campaignParticipations',
            'certificateId',
            'CERT-EG-2026',
            1003
          );
          certificateIssuedAt = nowIso;
        }

        const updated = await dbStore.updateOne(
          'campaignParticipations',
          { participationId: existing.participationId },
          {
            activityPhotoUrls: mergedPhotos,
            photoSubmittedAt: nowIso,
            attendanceStatus: 'Completed',
            hoursContributed: resolvedHours,
            impactContributionSummary:
              impactContributionSummary !== undefined
                ? String(impactContributionSummary).trim().slice(0, 1500)
                : existing.impactContributionSummary,
            certificateId,
            certificateIssuedAt,
          }
        );

        res.json({ participation: updated });
      } catch (err: any) {
        res.status(500).json({
          error: err.message || 'Failed to save campaign activity photograph.',
        });
      }
    }
  );

  router.patch(
    '/campaigns/:campaignId/participants/:participationId',
    mutationLimiter,
    authenticate,
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const cid = String(req.params.campaignId || '').trim().toUpperCase();
        const pid = String(req.params.participationId || '').trim().toUpperCase();

        const existing = await dbStore.findOne('campaignParticipations', {
          campaignId: cid,
          participationId: pid,
        });
        if (!existing) {
          res.status(404).json({ error: `Participation record ${pid} not found.` });
          return;
        }

        const campaign = await dbStore.findOne('campaigns', { campaignId: cid });
        const { attendanceStatus, hoursContributed, verifiedByAdmin } = req.body || {};

        const updates: Record<string, any> = {};
        if (attendanceStatus !== undefined) {
          if (!VALID_ATTENDANCE_STATUSES.includes(attendanceStatus)) {
            res
              .status(400)
              .json({ error: `Invalid attendance status: ${attendanceStatus}` });
            return;
          }
          updates.attendanceStatus = attendanceStatus;
        }

        if (hoursContributed !== undefined) {
          updates.hoursContributed = Math.min(48, Math.max(0, Number(hoursContributed)));
        } else if (
          updates.attendanceStatus === 'Completed' &&
          Number(existing.hoursContributed || 0) === 0
        ) {
          updates.hoursContributed = Number(campaign?.durationHours || 3);
        }

        const nowIso = new Date().toISOString();
        if (verifiedByAdmin !== undefined) {
          updates.verifiedByAdmin = Boolean(verifiedByAdmin);
          if (verifiedByAdmin) {
            updates.verifiedByName = req.user!.name;
            updates.verifiedAt = nowIso;
          }
        }

        const willBeCompletedOrVerified =
          (updates.attendanceStatus || existing.attendanceStatus) === 'Completed' ||
          Boolean(updates.verifiedByAdmin ?? existing.verifiedByAdmin);

        if (willBeCompletedOrVerified && !existing.certificateId) {
          updates.certificateId = await generateUniqueRecordId(
            'campaignParticipations',
            'certificateId',
            'CERT-EG-2026',
            1003
          );
          updates.certificateIssuedAt = nowIso;
        }

        const updated = await dbStore.updateOne(
          'campaignParticipations',
          { participationId: pid },
          updates
        );

        res.json({ participation: updated });
      } catch (err: any) {
        res
          .status(500)
          .json({ error: err.message || 'Failed to update participant tracking record.' });
      }
    }
  );

  // ==========================================
  // 11. ADMIN E2E WORKFLOW TEST TEARDOWN ROUTE
  // ==========================================
  router.post(
    '/admin/test-cleanup',
    authenticate,
    requireAdmin,
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const {
          complaintId,
          userEmail,
          taskId,
          alertId,
          readingId,
          campaignId,
          detectionIds,
          uploadedImageUrl,
        } = req.body || {};

        if (complaintId) {
          await dbStore.deleteMany('complaints', { complaintId });
          await dbStore.deleteMany('complaintStatusHistory', { complaintId });
          await dbStore.deleteMany('hazardAssessments', { complaintId });
          await dbStore.deleteMany('environmentalActions', { complaintId });
          await dbStore.deleteMany('citizenQueries', { complaintId });
          await dbStore.deleteMany('complaintImages', { complaintId });
        }
        if (campaignId) {
          await dbStore.deleteMany('campaigns', { campaignId });
          await dbStore.deleteMany('campaignParticipations', { campaignId });
        }
        if (taskId) {
          await dbStore.deleteMany('tasks', { taskId });
        }
        if (alertId) {
          await dbStore.deleteMany('alerts', { alertId });
        }
        if (readingId) {
          await dbStore.deleteMany('environmentalReadings', { readingId });
        }
        if (Array.isArray(detectionIds)) {
          for (const did of detectionIds) {
            await dbStore.deleteMany('aiDetections', { detectionId: did });
          }
        }
        if (userEmail && String(userEmail).endsWith('@test.ecoguardian.local')) {
          await dbStore.deleteMany('users', { email: String(userEmail).toLowerCase() });
          await dbStore.deleteMany('citizenQueries', {
            citizenEmail: String(userEmail).toLowerCase(),
          });
          await dbStore.deleteMany('campaignParticipations', {
            citizenEmail: String(userEmail).toLowerCase(),
          });
        }
        if (uploadedImageUrl && String(uploadedImageUrl).startsWith('/uploads/eg_')) {
          await dbStore.deleteMany('complaintImages', { url: uploadedImageUrl });
          const localFile = path.join(process.cwd(), String(uploadedImageUrl).replace(/^\//, ''));
          if (fs.existsSync(localFile)) {
            fs.unlinkSync(localFile);
          }
        }

        res.json({ cleaned: true });
      } catch (err: any) {
        res.status(500).json({ error: err.message || 'Cleanup failed.' });
      }
    }
  );

  return router;
}
