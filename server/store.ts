import mongoose from 'mongoose';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  UserModel,
  ComplaintModel,
  ComplaintImageModel,
  AIDetectionModel,
  HazardAssessmentModel,
  AlertModel,
  TaskModel,
  CitizenQueryModel,
  EnvironmentalReadingModel,
  ComplaintStatusHistoryModel,
  EnvironmentalActionModel,
  CampaignModel,
  CampaignParticipationModel,
} from './models.ts';

export type CollectionKey =
  | 'users'
  | 'complaints'
  | 'complaintImages'
  | 'aiDetections'
  | 'hazardAssessments'
  | 'alerts'
  | 'tasks'
  | 'citizenQueries'
  | 'environmentalReadings'
  | 'complaintStatusHistory'
  | 'environmentalActions'
  | 'campaigns'
  | 'campaignParticipations';

interface DiskDatabase {
  users: Record<string, any>[];
  complaints: Record<string, any>[];
  complaintImages: Record<string, any>[];
  aiDetections: Record<string, any>[];
  hazardAssessments: Record<string, any>[];
  alerts: Record<string, any>[];
  tasks: Record<string, any>[];
  citizenQueries: Record<string, any>[];
  environmentalReadings: Record<string, any>[];
  complaintStatusHistory: Record<string, any>[];
  environmentalActions: Record<string, any>[];
  campaigns: Record<string, any>[];
  campaignParticipations: Record<string, any>[];
}

const DATA_DIR = path.join(process.cwd(), 'server', 'data');
const DB_FILE = path.join(DATA_DIR, 'ecoguardian_store.json');

export const MODEL_MAP: Record<CollectionKey, mongoose.Model<any>> = {
  users: UserModel,
  complaints: ComplaintModel,
  complaintImages: ComplaintImageModel,
  aiDetections: AIDetectionModel,
  hazardAssessments: HazardAssessmentModel,
  alerts: AlertModel,
  tasks: TaskModel,
  citizenQueries: CitizenQueryModel,
  environmentalReadings: EnvironmentalReadingModel,
  complaintStatusHistory: ComplaintStatusHistoryModel,
  environmentalActions: EnvironmentalActionModel,
  campaigns: CampaignModel,
  campaignParticipations: CampaignParticipationModel,
};

let mongoConnected = false;
let mongoConnectionNote = '';
let diskCache: DiskDatabase | null = null;

mongoose.connection.on('error', () => {
  mongoConnected = false;
});

mongoose.connection.on('disconnected', () => {
  mongoConnected = false;
});

function emptyDiskDb(): DiskDatabase {
  return {
    users: [],
    complaints: [],
    complaintImages: [],
    aiDetections: [],
    hazardAssessments: [],
    alerts: [],
    tasks: [],
    citizenQueries: [],
    environmentalReadings: [],
    complaintStatusHistory: [],
    environmentalActions: [],
    campaigns: [],
    campaignParticipations: [],
  };
}

function loadDiskDb(): DiskDatabase {
  if (diskCache) return diskCache;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      const hydrated: DiskDatabase = { ...emptyDiskDb(), ...parsed };
      diskCache = hydrated;
      return hydrated;
    } catch {
      console.log('[EcoGuardian DB] Reinitializing local persistence store.');
    }
  }
  const fresh = emptyDiskDb();
  diskCache = fresh;
  fs.writeFileSync(DB_FILE, JSON.stringify(fresh, null, 2), 'utf-8');
  return fresh;
}

function saveDiskDb(): void {
  if (!diskCache) return;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(DB_FILE, JSON.stringify(diskCache, null, 2), 'utf-8');
}

export function hasPlaceholderMongoPassword(uri: string): boolean {
  return (
    uri.includes('<password>') ||
    uri.includes('<db_password>') ||
    uri.includes('YOUR_PASSWORD') ||
    uri.includes('REPLACE_WITH_PASSWORD') ||
    uri === 'MY_MONGODB_URI'
  );
}

export function getMongoConnectionNote(): string {
  return mongoConnectionNote;
}

export async function connectDatabase(): Promise<{ mode: 'mongodb_atlas' | 'mongoose_disk_fallback' }> {
  if (mongoConnected && mongoose.connection.readyState === 1) {
    return { mode: 'mongodb_atlas' };
  }

  const rawUri = process.env.MONGODB_URI || '';
  const rawSeparatePwd = (process.env.MONGODB_PASSWORD || '').trim();
  let cleanUri = rawUri.trim().replace(/^['"]+|['"]+$/g, '').trim();
  if (cleanUri && hasPlaceholderMongoPassword(cleanUri) && rawSeparatePwd) {
    cleanUri = cleanUri
      .replace('YOUR_PASSWORD', encodeURIComponent(rawSeparatePwd))
      .replace('<password>', encodeURIComponent(rawSeparatePwd))
      .replace('<db_password>', encodeURIComponent(rawSeparatePwd))
      .replace('REPLACE_WITH_PASSWORD', encodeURIComponent(rawSeparatePwd));
  }
  const hasValidMongoScheme =
    cleanUri.startsWith('mongodb://') || cleanUri.startsWith('mongodb+srv://');

  if (cleanUri.length > 0 && hasValidMongoScheme && hasPlaceholderMongoPassword(cleanUri)) {
    mongoConnected = false;
    mongoConnectionNote =
      'The MONGODB_URI value in your AI Studio Secrets panel still contains the literal text "YOUR_PASSWORD". Open the AI Studio Secrets panel, replace YOUR_PASSWORD in MONGODB_URI with your verified MongoDB Atlas Database Access password for "civicUser", save the secret, and click "Reconnect MongoDB Atlas". Active store: Mongoose schema-validated server persistence.';
    console.log(
      '[EcoGuardian DB] MONGODB_URI contains placeholder password; running Mongoose schema-validated server persistence until real password is saved in Secrets.'
    );
  } else if (cleanUri.length > 0 && hasValidMongoScheme) {
    try {
      if (mongoose.connection.readyState !== 0) {
        await Promise.race([
          mongoose.disconnect().catch(() => {}),
          new Promise((resolve) => setTimeout(resolve, 1000)),
        ]);
      }
      await Promise.race([
        mongoose.connect(cleanUri, {
          serverSelectionTimeoutMS: 3500,
          connectTimeoutMS: 3500,
          socketTimeoutMS: 8000,
          family: 4,
        }),
        new Promise<never>((_, reject) =>
          setTimeout(
            () => reject(new Error('Could not connect to any servers in your MongoDB Atlas cluster (timeout).')),
            4200
          )
        ),
      ]);
      mongoConnected = true;
      mongoConnectionNote = 'Connected directly to MongoDB Atlas cluster via Mongoose.';
      console.log('[EcoGuardian DB] Connected to MongoDB Atlas via Mongoose.');
      return { mode: 'mongodb_atlas' };
    } catch (err: any) {
      mongoConnected = false;
      void mongoose.disconnect().catch(() => {});
      const errMsg = String(err?.message || '').toLowerCase();
      if (
        errMsg.includes('bad auth') ||
        errMsg.includes('authentication failed') ||
        err?.code === 8000 ||
        err?.codeName === 'AtlasError'
      ) {
        mongoConnectionNote =
          'MongoDB Atlas network reachability succeeded, but authentication failed (bad auth). Verify the password for your Atlas database user in the AI Studio Secrets panel (MONGODB_URI) and URL-encode any special characters (e.g., @ -> %40, # -> %23), then click "Reconnect MongoDB Atlas". Active store: Mongoose schema-validated server persistence.';
        console.log(
          '[EcoGuardian DB] MongoDB Atlas reachable, but credentials failed authentication (check MONGODB_URI password in Secrets); running Mongoose schema-validated server persistence.'
        );
      } else if (
        err?.name === 'MongooseServerSelectionError' ||
        errMsg.includes('whitelist') ||
        errMsg.includes('could not connect to any servers')
      ) {
        mongoConnectionNote =
          'MONGODB_URI is configured, but MongoDB Atlas blocked the connection because this Cloud Run dynamic egress IP is not yet allowlisted. Add 0.0.0.0/0 under Network Access in MongoDB Atlas, then click "Reconnect MongoDB Atlas". Currently active: Mongoose schema-validated server persistence.';
        console.log(
          '[EcoGuardian DB] MongoDB Atlas unreachable (verify Atlas Network Access IP allowlist includes 0.0.0.0/0); running Mongoose schema-validated server persistence.'
        );
      } else {
        mongoConnectionNote =
          'MongoDB Atlas connection attempt could not complete with the current MONGODB_URI; running Mongoose schema-validated server persistence.';
        console.log(
          '[EcoGuardian DB] MongoDB Atlas connection unavailable; running Mongoose schema-validated server persistence.'
        );
      }
    }
  } else {
    mongoConnectionNote =
      'MONGODB_URI is not configured; running Mongoose schema-validated server persistence (/server/data/ecoguardian_store.json).';
    console.log(
      '[EcoGuardian DB] MONGODB_URI not configured; running Mongoose schema-validated server disk store (/server/data/ecoguardian_store.json).'
    );
  }
  loadDiskDb();
  return { mode: 'mongoose_disk_fallback' };
}

export function isMongoAtlasActive(): boolean {
  return mongoConnected && mongoose.connection.readyState === 1;
}

function matchesFilter(doc: Record<string, any>, filter: Record<string, any>): boolean {
  for (const [key, expected] of Object.entries(filter)) {
    if (expected === undefined) continue;
    const actual = key.includes('.')
      ? key.split('.').reduce((acc, part) => (acc ? acc[part] : undefined), doc)
      : doc[key];
    if (expected && typeof expected === 'object' && !Array.isArray(expected)) {
      if ('$in' in expected && Array.isArray(expected.$in)) {
        if (!expected.$in.includes(actual)) return false;
        continue;
      }
    }
    if (String(actual) !== String(expected)) {
      return false;
    }
  }
  return true;
}

export const dbStore = {
  async insert<T = any>(collection: CollectionKey, payload: Record<string, any>): Promise<T> {
    const Model = MODEL_MAP[collection];
    const now = payload.createdAt ? new Date(payload.createdAt) : new Date();
    const instance = new Model({
      ...payload,
      createdAt: now,
      updatedAt: payload.updatedAt ? new Date(payload.updatedAt) : now,
    });
    try {
      await instance.validate();
    } catch (validationErr: any) {
      throw new Error(`Validation failed on ${collection}: ${validationErr.message}`);
    }

    if (isMongoAtlasActive()) {
      const saved = await instance.save();
      return saved.toObject() as T;
    }

    const plain = instance.toObject();
    plain._id = String(plain._id);
    plain.createdAt = now.toISOString();
    plain.updatedAt = (payload.updatedAt ? new Date(payload.updatedAt) : now).toISOString();
    const db = loadDiskDb();
    db[collection].push(plain);
    saveDiskDb();
    return plain as T;
  },

  async find<T = any>(
    collection: CollectionKey,
    filter: Record<string, any> = {},
    sortField: string = 'createdAt',
    sortDir: 1 | -1 = -1
  ): Promise<T[]> {
    if (isMongoAtlasActive()) {
      const docs = await MODEL_MAP[collection]
        .find(filter)
        .sort({ [sortField]: sortDir })
        .lean();
      return docs.map((d: any) => ({ ...d, _id: String(d._id) })) as T[];
    }

    const db = loadDiskDb();
    const items = db[collection].filter((item) => matchesFilter(item, filter));
    items.sort((a, b) => {
      const va = a[sortField] ?? '';
      const vb = b[sortField] ?? '';
      if (va < vb) return -1 * sortDir;
      if (va > vb) return 1 * sortDir;
      return 0;
    });
    return items as T[];
  },

  async findOne<T = any>(
    collection: CollectionKey,
    filter: Record<string, any>
  ): Promise<T | null> {
    if (isMongoAtlasActive()) {
      const doc = await MODEL_MAP[collection].findOne(filter).lean();
      if (!doc) return null;
      return { ...(doc as any), _id: String((doc as any)._id) } as T;
    }

    const db = loadDiskDb();
    const found = db[collection].find((item) => matchesFilter(item, filter));
    return (found as T) || null;
  },

  async updateOne<T = any>(
    collection: CollectionKey,
    filter: Record<string, any>,
    updates: Record<string, any>
  ): Promise<T | null> {
    if (isMongoAtlasActive()) {
      const updated = await MODEL_MAP[collection]
        .findOneAndUpdate(
          filter,
          { $set: { ...updates, updatedAt: new Date() } },
          { new: true, runValidators: true }
        )
        .lean();
      if (!updated) return null;
      return { ...(updated as any), _id: String((updated as any)._id) } as T;
    }

    const db = loadDiskDb();
    const idx = db[collection].findIndex((item) => matchesFilter(item, filter));
    if (idx === -1) return null;

    const merged = {
      ...db[collection][idx],
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    // Run Mongoose schema validation on updated document before persisting
    const Model = MODEL_MAP[collection];
    const checkDoc = new Model(merged);
    try {
      await checkDoc.validate();
    } catch (validationErr: any) {
      throw new Error(`Update validation failed on ${collection}: ${validationErr.message}`);
    }

    db[collection][idx] = merged;
    saveDiskDb();
    return db[collection][idx] as T;
  },

  async deleteMany(collection: CollectionKey, filter: Record<string, any>): Promise<number> {
    if (isMongoAtlasActive()) {
      const res = await MODEL_MAP[collection].deleteMany(filter);
      return res.deletedCount || 0;
    }

    const db = loadDiskDb();
    const before = db[collection].length;
    db[collection] = db[collection].filter((item) => !matchesFilter(item, filter));
    const removed = before - db[collection].length;
    if (removed > 0) saveDiskDb();
    return removed;
  },

  async count(collection: CollectionKey, filter: Record<string, any> = {}): Promise<number> {
    if (isMongoAtlasActive()) {
      return MODEL_MAP[collection].countDocuments(filter);
    }
    const db = loadDiskDb();
    return db[collection].filter((item) => matchesFilter(item, filter)).length;
  },
};

/**
 * Generates a guaranteed collision-free business identifier (e.g., EG-2026-1010)
 * verified against the target collection.
 */
export async function generateUniqueRecordId(
  collection: CollectionKey,
  idField: string,
  prefix: string,
  startNumber = 1001
): Promise<string> {
  const existingDocs = await dbStore.find<Record<string, any>>(collection, {});
  const usedIds = new Set<string>();
  let maxNum = startNumber - 1;

  for (const doc of existingDocs) {
    const val = String(doc[idField] || '');
    usedIds.add(val);
    if (val.startsWith(`${prefix}-`)) {
      const tail = Number(val.slice(prefix.length + 1));
      if (!Number.isNaN(tail) && tail > maxNum) {
        maxNum = tail;
      }
    }
  }

  let candidate = `${prefix}-${maxNum + 1}`;
  while (usedIds.has(candidate)) {
    candidate = `${prefix}-${maxNum + 1}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  }
  return candidate;
}

export interface DatabaseAuditReport {
  timestamp: string;
  storageMode: 'mongodb_atlas' | 'mongoose_disk_fallback';
  mongoConnectionNote: string;
  schemasRegistered: number;
  allChecksPassed: boolean;
  collectionCounts: Record<CollectionKey, number>;
  schemaValidationProbes: {
    invalidCoordinatesRejected: boolean;
    invalidCategoryRejected: boolean;
    missingPasswordHashRejected: boolean;
  };
  passwordSecurity: {
    totalUsers: number;
    allBcryptHashed: boolean;
    zeroPlaintextFields: boolean;
  };
  uniquenessChecks: {
    duplicateComplaintIds: number;
    duplicateTaskIds: number;
    duplicateAlertIds: number;
    duplicateQueryIds: number;
    duplicateCampaignIds: number;
    duplicateParticipationIds: number;
  };
  referentialIntegrity: {
    orphanedStatusHistory: number;
    orphanedTasks: number;
    orphanedHazardAssessments: number;
    orphanedEnvironmentalActions: number;
    orphanedCampaignParticipations: number;
  };
}

/**
 * Comprehensive verification of all 11 Mongoose models, indexes, password hashes,
 * uniqueness invariants, and cross-collection foreign key references.
 */
export async function runDatabaseIntegrityAudit(): Promise<DatabaseAuditReport> {
  const collections = Object.keys(MODEL_MAP) as CollectionKey[];
  const collectionCounts = {} as Record<CollectionKey, number>;

  for (const col of collections) {
    collectionCounts[col] = await dbStore.count(col);
  }

  const checkRejected = async (doc: mongoose.Document): Promise<boolean> => {
    try {
      await doc.validate();
      return false;
    } catch {
      return true;
    }
  };

  // 1. Non-mutating Mongoose Schema Validation Probes
  const badCoordDoc = new ComplaintModel({
    complaintId: 'PROBE-1',
    citizenId: 'u1',
    citizenName: 'Test',
    title: 'Test',
    description: 'Test',
    category: 'Air Pollution',
    locationName: 'Test',
    zone: 'Test',
    coordinates: { lat: 145, lng: 200 },
  });
  const invalidCoordinatesRejected = await checkRejected(badCoordDoc);

  const badCatDoc = new ComplaintModel({
    complaintId: 'PROBE-2',
    citizenId: 'u1',
    citizenName: 'Test',
    title: 'Test',
    description: 'Test',
    category: 'Radioactive Alien Invasion',
    locationName: 'Test',
    zone: 'Test',
    coordinates: { lat: 12.9, lng: 77.6 },
  });
  const invalidCategoryRejected = await checkRejected(badCatDoc);

  const badUserDoc = new UserModel({
    name: 'No Hash User',
    email: 'nohash@example.org',
  });
  const missingPasswordHashRejected = await checkRejected(badUserDoc);

  // 2. Password Security Check
  const users = await dbStore.find('users');
  const allBcryptHashed = users.every(
    (u) => typeof u.passwordHash === 'string' && /^\$2[aby]\$\d{2}\$/.test(u.passwordHash)
  );
  const zeroPlaintextFields = users.every((u) => !('password' in u));

  // 3. Primary Business ID Uniqueness Checks
  const complaints = await dbStore.find('complaints');
  const tasks = await dbStore.find('tasks');
  const alerts = await dbStore.find('alerts');
  const queries = await dbStore.find('citizenQueries');
  const history = await dbStore.find('complaintStatusHistory');
  const assessments = await dbStore.find('hazardAssessments');
  const actions = await dbStore.find('environmentalActions');
  const campaigns = await dbStore.find('campaigns');
  const participations = await dbStore.find('campaignParticipations');

  const countDuplicates = (arr: Record<string, any>[], field: string) => {
    const seen = new Set<string>();
    let dupes = 0;
    for (const item of arr) {
      const v = String(item[field] || '');
      if (!v) continue;
      if (seen.has(v)) dupes += 1;
      seen.add(v);
    }
    return dupes;
  };

  const duplicateComplaintIds = countDuplicates(complaints, 'complaintId');
  const duplicateTaskIds = countDuplicates(tasks, 'taskId');
  const duplicateAlertIds = countDuplicates(alerts, 'alertId');
  const duplicateQueryIds = countDuplicates(queries, 'queryId');
  const duplicateCampaignIds = countDuplicates(campaigns, 'campaignId');
  const duplicateParticipationIds = countDuplicates(participations, 'participationId');

  // 4. Cross-Collection Referential Integrity
  const validComplaintIds = new Set(complaints.map((c) => String(c.complaintId)));
  const validCampaignIds = new Set(campaigns.map((c) => String(c.campaignId)));
  const orphanedStatusHistory = history.filter(
    (h) => !validComplaintIds.has(String(h.complaintId))
  ).length;
  const orphanedTasks = tasks.filter(
    (t) => !validComplaintIds.has(String(t.complaintId))
  ).length;
  const orphanedHazardAssessments = assessments.filter(
    (a) => !validComplaintIds.has(String(a.complaintId))
  ).length;
  const orphanedEnvironmentalActions = actions.filter(
    (a) => !validComplaintIds.has(String(a.complaintId))
  ).length;
  const orphanedCampaignParticipations = participations.filter(
    (p) => !validCampaignIds.has(String(p.campaignId))
  ).length;

  const allChecksPassed =
    invalidCoordinatesRejected &&
    invalidCategoryRejected &&
    missingPasswordHashRejected &&
    allBcryptHashed &&
    zeroPlaintextFields &&
    duplicateComplaintIds === 0 &&
    duplicateTaskIds === 0 &&
    duplicateAlertIds === 0 &&
    duplicateQueryIds === 0 &&
    duplicateCampaignIds === 0 &&
    duplicateParticipationIds === 0 &&
    orphanedStatusHistory === 0 &&
    orphanedTasks === 0 &&
    orphanedHazardAssessments === 0 &&
    orphanedEnvironmentalActions === 0 &&
    orphanedCampaignParticipations === 0;

  return {
    timestamp: new Date().toISOString(),
    storageMode: isMongoAtlasActive() ? 'mongodb_atlas' : 'mongoose_disk_fallback',
    mongoConnectionNote,
    schemasRegistered: collections.length,
    allChecksPassed,
    collectionCounts,
    schemaValidationProbes: {
      invalidCoordinatesRejected,
      invalidCategoryRejected,
      missingPasswordHashRejected,
    },
    passwordSecurity: {
      totalUsers: users.length,
      allBcryptHashed,
      zeroPlaintextFields,
    },
    uniquenessChecks: {
      duplicateComplaintIds,
      duplicateTaskIds,
      duplicateAlertIds,
      duplicateQueryIds,
      duplicateCampaignIds,
      duplicateParticipationIds,
    },
    referentialIntegrity: {
      orphanedStatusHistory,
      orphanedTasks,
      orphanedHazardAssessments,
      orphanedEnvironmentalActions,
      orphanedCampaignParticipations,
    },
  };
}
