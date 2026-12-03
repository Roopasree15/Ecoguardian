import mongoose from 'mongoose';
import fs from 'fs';
import path from 'path';
import {
  MODEL_MAP,
  connectDatabase,
  dbStore,
  getMongoConnectionNote,
  hasPlaceholderMongoPassword,
  isMongoAtlasActive,
} from './store.ts';
import type { CollectionKey } from './store.ts';

export type ExpectedSchemaType = 'String' | 'Number' | 'Boolean' | 'Date' | 'Array';

export interface ExpectedFieldSpec {
  path: string;
  type: ExpectedSchemaType;
  required?: boolean;
  enumValues?: string[];
}

export interface ExpectedIndexSpec {
  keys: Record<string, 1 | -1>;
  unique?: boolean;
}

export interface CollectionStructureSpec {
  collectionKey: CollectionKey;
  modelName: string;
  mongoCollectionName: string;
  timestampsRequired: boolean;
  fields: ExpectedFieldSpec[];
  indexes: ExpectedIndexSpec[];
}

export interface ConnectivityDiagnostic {
  checkedAt: string;
  uriConfigured: boolean;
  uriSchemeValid: boolean;
  redactedTarget: string;
  activeMode: 'mongodb_atlas' | 'mongoose_disk_fallback';
  readyState: number;
  readyStateLabel: string;
  atlasPingOk: boolean | null;
  connectionLatencyMs: number;
  fallbackStoreAccessible: boolean;
  fallbackStorePath: string;
  diagnosticMessage: string;
}

export interface ModelVerificationItem {
  collectionKey: CollectionKey;
  modelRegistered: boolean;
  modelName: string;
  mongoCollectionName: string;
  expectedFieldCount: number;
  verifiedFieldCount: number;
  missingFields: string[];
  typeMismatches: string[];
  requiredMismatches: string[];
  enumMismatches: string[];
  timestampsVerified: boolean;
  expectedIndexCount: number;
  declaredIndexCount: number;
  missingIndexes: string[];
  uniqueConstraintIssues: string[];
  duplicateIndexes: string[];
  remoteAtlasIndexIssues: string[];
  storedDocumentCount: number;
  invalidStoredDocuments: string[];
  passed: boolean;
}

export interface FullModelVerificationReport {
  generatedAt: string;
  connectivity: ConnectivityDiagnostic;
  summary: {
    totalModelsExpected: number;
    totalModelsVerified: number;
    totalFieldsChecked: number;
    totalMissingFields: number;
    totalFieldConstraintIssues: number;
    totalIndexesChecked: number;
    totalIndexIssues: number;
    totalInvalidStoredDocuments: number;
    allModelsValid: boolean;
  };
  models: ModelVerificationItem[];
}

const HAZARD_CATEGORY_ENUM = [
  'Air Pollution',
  'Water Pollution',
  'Waste Pollution',
  'Vegetation Loss',
  'Flooding & Waterlogging',
];

const PRIORITY_ENUM = ['Low', 'Moderate', 'High', 'Critical'];

const COMPLAINT_STATUS_ENUM = [
  'Report Submitted',
  'Under Review',
  'Verified',
  'Assigned to Department',
  'Action in Progress',
  'Resolved',
  'Rejected',
];

export const EXPECTED_COLLECTION_SPECS: CollectionStructureSpec[] = [
  {
    collectionKey: 'users',
    modelName: 'User',
    mongoCollectionName: 'users',
    timestampsRequired: true,
    fields: [
      { path: 'name', type: 'String', required: true },
      { path: 'email', type: 'String', required: true },
      { path: 'passwordHash', type: 'String', required: true },
      { path: 'role', type: 'String', enumValues: ['citizen', 'admin'] },
      { path: 'zone', type: 'String' },
    ],
    indexes: [
      { keys: { email: 1 }, unique: true },
      { keys: { role: 1 } },
    ],
  },
  {
    collectionKey: 'complaints',
    modelName: 'Complaint',
    mongoCollectionName: 'complaints',
    timestampsRequired: true,
    fields: [
      { path: 'complaintId', type: 'String', required: true },
      { path: 'citizenId', type: 'String', required: true },
      { path: 'citizenName', type: 'String', required: true },
      { path: 'title', type: 'String', required: true },
      { path: 'description', type: 'String', required: true },
      { path: 'category', type: 'String', required: true, enumValues: HAZARD_CATEGORY_ENUM },
      { path: 'locationName', type: 'String', required: true },
      { path: 'zone', type: 'String', required: true },
      { path: 'coordinates.lat', type: 'Number', required: true },
      { path: 'coordinates.lng', type: 'Number', required: true },
      { path: 'imageUrl', type: 'String' },
      { path: 'priority', type: 'String', enumValues: PRIORITY_ENUM },
      { path: 'status', type: 'String', enumValues: COMPLAINT_STATUS_ENUM },
      { path: 'assignedDepartment', type: 'String' },
      { path: 'aiAssessment.classifiedCategory', type: 'String' },
      { path: 'aiAssessment.confidenceLevel', type: 'String' },
      { path: 'aiAssessment.confidenceScore', type: 'Number' },
      { path: 'aiAssessment.preliminaryPriority', type: 'String' },
      { path: 'aiAssessment.analysisMethod', type: 'String' },
      { path: 'aiAssessment.suggestedActions', type: 'Array' },
      { path: 'aiAssessment.disclaimer', type: 'String' },
      { path: 'verificationNotes', type: 'String' },
      { path: 'statusUpdateRequested', type: 'Boolean' },
      { path: 'statusUpdateRequestedAt', type: 'Date' },
      { path: 'dataOrigin', type: 'String', enumValues: ['citizen_reported', 'demonstration'] },
    ],
    indexes: [
      { keys: { complaintId: 1 }, unique: true },
      { keys: { citizenId: 1 } },
      { keys: { category: 1 } },
      { keys: { zone: 1 } },
      { keys: { priority: 1 } },
      { keys: { status: 1 } },
      { keys: { dataOrigin: 1 } },
      { keys: { 'coordinates.lat': 1, 'coordinates.lng': 1 } },
      { keys: { createdAt: -1 } },
    ],
  },
  {
    collectionKey: 'complaintImages',
    modelName: 'ComplaintImage',
    mongoCollectionName: 'complaintimages',
    timestampsRequired: true,
    fields: [
      { path: 'complaintId', type: 'String' },
      { path: 'url', type: 'String', required: true },
      { path: 'publicId', type: 'String' },
      { path: 'storageProvider', type: 'String', enumValues: ['cloudinary', 'local', 'asset'] },
      { path: 'originalFilename', type: 'String' },
      { path: 'mimeType', type: 'String', required: true },
      { path: 'sizeBytes', type: 'Number', required: true },
      { path: 'uploadedBy', type: 'String' },
    ],
    indexes: [
      { keys: { complaintId: 1 } },
      { keys: { uploadedBy: 1 } },
    ],
  },
  {
    collectionKey: 'aiDetections',
    modelName: 'AIDetection',
    mongoCollectionName: 'aidetections',
    timestampsRequired: true,
    fields: [
      { path: 'detectionId', type: 'String', required: true },
      { path: 'userId', type: 'String' },
      { path: 'complaintId', type: 'String' },
      { path: 'sourceType', type: 'String', required: true, enumValues: ['complaint_step2', 'standalone_lab'] },
      { path: 'imageUrl', type: 'String' },
      { path: 'inputDescription', type: 'String' },
      { path: 'analysisMethod', type: 'String', required: true, enumValues: ['gemini_ai', 'rule_based_fallback'] },
      { path: 'isReliablyClassified', type: 'Boolean' },
      { path: 'classifiedCategory', type: 'String', required: true },
      { path: 'confidenceLevel', type: 'String', required: true, enumValues: ['High', 'Moderate', 'Low', 'Unclassified'] },
      { path: 'confidenceScore', type: 'Number' },
      { path: 'preliminaryPriority', type: 'String', enumValues: PRIORITY_ENUM },
      { path: 'environmentalIndicators', type: 'Array' },
      { path: 'possibleImpact', type: 'String' },
      { path: 'riskAssessmentSummary', type: 'String' },
      { path: 'recommendedActions', type: 'Array' },
      { path: 'scientificDisclaimer', type: 'String', required: true },
    ],
    indexes: [
      { keys: { detectionId: 1 }, unique: true },
      { keys: { userId: 1 } },
      { keys: { complaintId: 1 } },
      { keys: { createdAt: -1 } },
    ],
  },
  {
    collectionKey: 'hazardAssessments',
    modelName: 'HazardAssessment',
    mongoCollectionName: 'hazardassessments',
    timestampsRequired: true,
    fields: [
      { path: 'assessmentId', type: 'String', required: true },
      { path: 'complaintId', type: 'String', required: true },
      { path: 'zone', type: 'String', required: true },
      { path: 'category', type: 'String', required: true },
      { path: 'severityScore', type: 'Number', required: true },
      { path: 'recurrenceCount', type: 'Number' },
      { path: 'verifiedByAdmin', type: 'String' },
      { path: 'assessmentNotes', type: 'String' },
    ],
    indexes: [
      { keys: { assessmentId: 1 }, unique: true },
      { keys: { complaintId: 1 } },
      { keys: { zone: 1 } },
      { keys: { category: 1 } },
    ],
  },
  {
    collectionKey: 'alerts',
    modelName: 'Alert',
    mongoCollectionName: 'alerts',
    timestampsRequired: true,
    fields: [
      { path: 'alertId', type: 'String', required: true },
      { path: 'title', type: 'String', required: true },
      { path: 'message', type: 'String', required: true },
      { path: 'category', type: 'String', required: true },
      { path: 'severity', type: 'String', enumValues: ['Advisory', 'Watch', 'Warning', 'Emergency'] },
      { path: 'zone', type: 'String', required: true },
      { path: 'coordinates.lat', type: 'Number' },
      { path: 'coordinates.lng', type: 'Number' },
      { path: 'active', type: 'Boolean' },
      { path: 'recommendedPrecautions', type: 'Array' },
      { path: 'createdBy', type: 'String', required: true },
      { path: 'createdByName', type: 'String' },
      { path: 'dataOrigin', type: 'String', enumValues: ['citizen_reported', 'demonstration', 'admin_issued'] },
    ],
    indexes: [
      { keys: { alertId: 1 }, unique: true },
      { keys: { category: 1 } },
      { keys: { severity: 1 } },
      { keys: { zone: 1 } },
      { keys: { active: 1 } },
      { keys: { createdAt: -1 } },
    ],
  },
  {
    collectionKey: 'tasks',
    modelName: 'Task',
    mongoCollectionName: 'tasks',
    timestampsRequired: true,
    fields: [
      { path: 'taskId', type: 'String', required: true },
      { path: 'complaintId', type: 'String', required: true },
      { path: 'title', type: 'String', required: true },
      { path: 'department', type: 'String', required: true },
      { path: 'priority', type: 'String', enumValues: PRIORITY_ENUM },
      { path: 'status', type: 'String', enumValues: ['Pending', 'In Progress', 'Completed'] },
      { path: 'assignedBy', type: 'String', required: true },
      { path: 'assignedByName', type: 'String' },
      { path: 'dueDate', type: 'String' },
      { path: 'notes', type: 'String' },
    ],
    indexes: [
      { keys: { taskId: 1 }, unique: true },
      { keys: { complaintId: 1 } },
      { keys: { department: 1 } },
      { keys: { priority: 1 } },
      { keys: { status: 1 } },
    ],
  },
  {
    collectionKey: 'citizenQueries',
    modelName: 'CitizenQuery',
    mongoCollectionName: 'citizenqueries',
    timestampsRequired: true,
    fields: [
      { path: 'queryId', type: 'String', required: true },
      { path: 'citizenId', type: 'String' },
      { path: 'citizenName', type: 'String', required: true },
      { path: 'citizenEmail', type: 'String', required: true },
      { path: 'complaintId', type: 'String' },
      { path: 'subject', type: 'String', required: true },
      { path: 'message', type: 'String', required: true },
      { path: 'adminResponse', type: 'String' },
      { path: 'status', type: 'String', enumValues: ['Open', 'Responded', 'Closed'] },
      { path: 'respondedByName', type: 'String' },
    ],
    indexes: [
      { keys: { queryId: 1 }, unique: true },
      { keys: { citizenId: 1 } },
      { keys: { complaintId: 1 } },
      { keys: { status: 1 } },
      { keys: { createdAt: -1 } },
    ],
  },
  {
    collectionKey: 'environmentalReadings',
    modelName: 'EnvironmentalReading',
    mongoCollectionName: 'environmentalreadings',
    timestampsRequired: true,
    fields: [
      { path: 'readingId', type: 'String', required: true },
      { path: 'stationId', type: 'String', required: true },
      { path: 'stationName', type: 'String', required: true },
      { path: 'zone', type: 'String', required: true },
      { path: 'coordinates.lat', type: 'Number', required: true },
      { path: 'coordinates.lng', type: 'Number', required: true },
      { path: 'aqi', type: 'Number', required: true },
      { path: 'pm25', type: 'Number', required: true },
      { path: 'waterPh', type: 'Number', required: true },
      { path: 'dissolvedOxygenMgL', type: 'Number', required: true },
      { path: 'turbidityNtu', type: 'Number' },
      { path: 'rainfallMm', type: 'Number' },
      { path: 'wasteLoadTons', type: 'Number' },
      { path: 'canopyCoverPct', type: 'Number' },
      { path: 'recordedBy', type: 'String' },
      { path: 'dataOrigin', type: 'String', enumValues: ['sensor_reading', 'field_observation', 'demonstration'] },
      { path: 'recordedAt', type: 'Date' },
    ],
    indexes: [
      { keys: { readingId: 1 }, unique: true },
      { keys: { stationId: 1 } },
      { keys: { zone: 1 } },
      { keys: { recordedAt: 1 } },
    ],
  },
  {
    collectionKey: 'complaintStatusHistory',
    modelName: 'ComplaintStatusHistory',
    mongoCollectionName: 'complaintstatushistories',
    timestampsRequired: true,
    fields: [
      { path: 'complaintId', type: 'String', required: true },
      { path: 'previousStatus', type: 'String' },
      { path: 'newStatus', type: 'String', required: true },
      { path: 'note', type: 'String' },
      { path: 'updatedBy', type: 'String', required: true },
      { path: 'updatedByName', type: 'String', required: true },
      { path: 'updatedByRole', type: 'String', enumValues: ['citizen', 'admin', 'system'] },
      { path: 'timestamp', type: 'Date' },
    ],
    indexes: [
      { keys: { complaintId: 1 } },
      { keys: { timestamp: 1 } },
    ],
  },
  {
    collectionKey: 'environmentalActions',
    modelName: 'EnvironmentalAction',
    mongoCollectionName: 'environmentalactions',
    timestampsRequired: true,
    fields: [
      { path: 'actionId', type: 'String', required: true },
      { path: 'complaintId', type: 'String', required: true },
      { path: 'taskId', type: 'String' },
      { path: 'department', type: 'String', required: true },
      { path: 'actionType', type: 'String', required: true },
      { path: 'summary', type: 'String', required: true },
      { path: 'loggedBy', type: 'String', required: true },
      { path: 'loggedByName', type: 'String' },
      { path: 'loggedAt', type: 'Date' },
    ],
    indexes: [
      { keys: { actionId: 1 }, unique: true },
      { keys: { complaintId: 1 } },
      { keys: { taskId: 1 } },
      { keys: { loggedAt: 1 } },
    ],
  },
  {
    collectionKey: 'campaigns',
    modelName: 'Campaign',
    mongoCollectionName: 'campaigns',
    timestampsRequired: true,
    fields: [
      { path: 'campaignId', type: 'String', required: true },
      { path: 'title', type: 'String', required: true },
      { path: 'description', type: 'String', required: true },
      {
        path: 'activityType',
        type: 'String',
        required: true,
        enumValues: [
          'Tree Plantation',
          'Lake Cleaning',
          'Plastic Reduction',
          'Water Conservation',
        ],
      },
      { path: 'zone', type: 'String', required: true },
      { path: 'locationName', type: 'String', required: true },
      { path: 'coordinates.lat', type: 'Number' },
      { path: 'coordinates.lng', type: 'Number' },
      { path: 'scheduledDate', type: 'String', required: true },
      { path: 'startTime', type: 'String' },
      { path: 'durationHours', type: 'Number' },
      { path: 'targetParticipants', type: 'Number' },
      { path: 'impactMetricLabel', type: 'String' },
      { path: 'targetImpactValue', type: 'Number' },
      { path: 'recordedImpactValue', type: 'Number' },
      { path: 'coverImageUrl', type: 'String' },
      { path: 'equipmentProvided', type: 'Array' },
      {
        path: 'status',
        type: 'String',
        enumValues: ['Upcoming', 'Ongoing', 'Completed', 'Cancelled'],
      },
      { path: 'organizerName', type: 'String' },
      { path: 'createdBy', type: 'String', required: true },
      {
        path: 'dataOrigin',
        type: 'String',
        enumValues: ['admin_created', 'demonstration'],
      },
    ],
    indexes: [
      { keys: { campaignId: 1 }, unique: true },
      { keys: { activityType: 1 } },
      { keys: { zone: 1 } },
      { keys: { scheduledDate: 1 } },
      { keys: { status: 1 } },
      { keys: { dataOrigin: 1 } },
      { keys: { createdAt: -1 } },
    ],
  },
  {
    collectionKey: 'campaignParticipations',
    modelName: 'CampaignParticipation',
    mongoCollectionName: 'campaignparticipations',
    timestampsRequired: true,
    fields: [
      { path: 'participationId', type: 'String', required: true },
      { path: 'campaignId', type: 'String', required: true },
      { path: 'citizenId', type: 'String', required: true },
      { path: 'citizenName', type: 'String', required: true },
      { path: 'citizenEmail', type: 'String', required: true },
      { path: 'zone', type: 'String', required: true },
      {
        path: 'attendanceStatus',
        type: 'String',
        enumValues: ['Registered', 'Checked In', 'Completed'],
      },
      { path: 'hoursContributed', type: 'Number' },
      { path: 'impactContributionSummary', type: 'String' },
      { path: 'activityPhotoUrls', type: 'Array' },
      { path: 'photoSubmittedAt', type: 'Date' },
      { path: 'verifiedByAdmin', type: 'Boolean' },
      { path: 'verifiedByName', type: 'String' },
      { path: 'verifiedAt', type: 'Date' },
      { path: 'certificateId', type: 'String' },
      { path: 'certificateIssuedAt', type: 'Date' },
    ],
    indexes: [
      { keys: { participationId: 1 }, unique: true },
      { keys: { campaignId: 1 } },
      { keys: { citizenId: 1 } },
      { keys: { zone: 1 } },
      { keys: { attendanceStatus: 1 } },
      { keys: { verifiedByAdmin: 1 } },
      { keys: { certificateId: 1 } },
      { keys: { campaignId: 1, citizenId: 1 }, unique: true },
      { keys: { createdAt: -1 } },
    ],
  },
];

function serializeIndexKey(keys: Record<string, any>): string {
  return JSON.stringify(
    Object.entries(keys).reduce<Record<string, number>>((acc, [k, v]) => {
      acc[k] = Number(v);
      return acc;
    }, {})
  );
}

function redactMongoUri(rawUri: string): string {
  const clean = rawUri.trim().replace(/^['"]+|['"]+$/g, '').trim();
  if (!clean || clean === 'MY_MONGODB_URI') return '(not configured)';
  try {
    const match = clean.match(/^(mongodb(?:\+srv)?:\/\/)(?:[^@]+@)?([^/?]+)(\/[^?]*)?/i);
    if (match) {
      return `${match[1]}***:***@${match[2]}${match[3] || ''}`;
    }
  } catch {
    // ignore malformed URI preview errors
  }
  return '(configured — credentials redacted)';
}

function readyStateToLabel(state: number): string {
  switch (state) {
    case 0:
      return 'disconnected (0)';
    case 1:
      return 'connected (1)';
    case 2:
      return 'connecting (2)';
    case 3:
      return 'disconnecting (3)';
    default:
      return `unknown (${state})`;
  }
}

export async function verifyConnectivityAndModels(options?: {
  syncAtlasIndexes?: boolean;
  skipReconnectIfInitialized?: boolean;
}): Promise<FullModelVerificationReport> {
  const rawUri = process.env.MONGODB_URI || '';
  const cleanUri = rawUri.trim().replace(/^['"]+|['"]+$/g, '').trim();
  const placeholderDetected = hasPlaceholderMongoPassword(cleanUri);
  const uriConfigured = cleanUri.length > 0 && cleanUri !== 'MY_MONGODB_URI';
  const uriSchemeValid =
    cleanUri.startsWith('mongodb://') || cleanUri.startsWith('mongodb+srv://');

  const startedAt = Date.now();
  const connectionResult = options?.skipReconnectIfInitialized
    ? { mode: isMongoAtlasActive() ? ('mongodb_atlas' as const) : ('mongoose_disk_fallback' as const) }
    : await connectDatabase();
  const connectionLatencyMs = Date.now() - startedAt;

  let atlasPingOk: boolean | null = null;
  if (isMongoAtlasActive() && mongoose.connection.db) {
    try {
      const pingResult = await mongoose.connection.db.admin().ping();
      atlasPingOk = Boolean(pingResult?.ok === 1);
    } catch {
      atlasPingOk = false;
    }
  }

  const fallbackStorePath = path.join(process.cwd(), 'server', 'data', 'ecoguardian_store.json');
  let fallbackStoreAccessible = false;
  try {
    const dir = path.dirname(fallbackStorePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (fs.existsSync(fallbackStorePath)) {
      JSON.parse(fs.readFileSync(fallbackStorePath, 'utf-8'));
    }
    fallbackStoreAccessible = true;
  } catch {
    fallbackStoreAccessible = false;
  }

  const readyState = mongoose.connection.readyState;
  const storeNote = getMongoConnectionNote();
  let diagnosticMessage = storeNote;
  if (connectionResult.mode === 'mongodb_atlas' && atlasPingOk) {
    diagnosticMessage = 'Connected directly to MongoDB Atlas and verified wire-protocol ping.';
  } else if (!diagnosticMessage) {
    if (uriConfigured && !uriSchemeValid) {
      diagnosticMessage =
        'MONGODB_URI is set but lacks a valid mongodb:// or mongodb+srv:// scheme; active store: Mongoose schema-validated server persistence.';
    } else if (uriConfigured && placeholderDetected) {
      diagnosticMessage =
        'MONGODB_URI contains a placeholder password ("YOUR_PASSWORD" / "<password>"); replace it in AI Studio Secrets with your actual Atlas user password.';
    } else {
      diagnosticMessage =
        'MONGODB_URI is not configured; active store: Mongoose schema-validated server persistence.';
    }
  }

  const connectivity: ConnectivityDiagnostic = {
    checkedAt: new Date().toISOString(),
    uriConfigured,
    uriSchemeValid: uriConfigured ? uriSchemeValid : false,
    redactedTarget: redactMongoUri(rawUri),
    activeMode: connectionResult.mode,
    readyState,
    readyStateLabel: readyStateToLabel(readyState),
    atlasPingOk,
    connectionLatencyMs,
    fallbackStoreAccessible,
    fallbackStorePath: '/server/data/ecoguardian_store.json',
    diagnosticMessage,
  };

  const modelReports: ModelVerificationItem[] = [];
  let totalFieldsChecked = 0;
  let totalMissingFields = 0;
  let totalFieldConstraintIssues = 0;
  let totalIndexesChecked = 0;
  let totalIndexIssues = 0;
  let totalInvalidStoredDocuments = 0;

  for (const spec of EXPECTED_COLLECTION_SPECS) {
    const model = MODEL_MAP[spec.collectionKey];
    const missingFields: string[] = [];
    const typeMismatches: string[] = [];
    const requiredMismatches: string[] = [];
    const enumMismatches: string[] = [];
    const missingIndexes: string[] = [];
    const uniqueConstraintIssues: string[] = [];
    const duplicateIndexes: string[] = [];
    const remoteAtlasIndexIssues: string[] = [];
    const invalidStoredDocuments: string[] = [];

    if (!model) {
      modelReports.push({
        collectionKey: spec.collectionKey,
        modelRegistered: false,
        modelName: spec.modelName,
        mongoCollectionName: spec.mongoCollectionName,
        expectedFieldCount: spec.fields.length,
        verifiedFieldCount: 0,
        missingFields: spec.fields.map((f) => f.path),
        typeMismatches: [],
        requiredMismatches: [],
        enumMismatches: [],
        timestampsVerified: false,
        expectedIndexCount: spec.indexes.length,
        declaredIndexCount: 0,
        missingIndexes: spec.indexes.map((ix) => serializeIndexKey(ix.keys)),
        uniqueConstraintIssues: [],
        duplicateIndexes: [],
        remoteAtlasIndexIssues: [],
        storedDocumentCount: 0,
        invalidStoredDocuments: [],
        passed: false,
      });
      totalFieldsChecked += spec.fields.length;
      totalMissingFields += spec.fields.length;
      totalIndexesChecked += spec.indexes.length;
      totalIndexIssues += spec.indexes.length;
      continue;
    }

    const schema = model.schema;
    let verifiedFieldCount = 0;

    // 1. Verify expected fields, types, required flags, and enum values
    for (const fieldSpec of spec.fields) {
      totalFieldsChecked += 1;
      const schemaType: any = schema.path(fieldSpec.path);
      if (!schemaType) {
        missingFields.push(fieldSpec.path);
        continue;
      }

      const actualInstance = String(schemaType.instance || '');
      if (actualInstance !== fieldSpec.type) {
        typeMismatches.push(
          `${fieldSpec.path}: expected type "${fieldSpec.type}", found "${actualInstance}"`
        );
      }

      const isActuallyRequired = Boolean(schemaType.isRequired);
      if (fieldSpec.required && !isActuallyRequired) {
        requiredMismatches.push(`${fieldSpec.path}: expected required=true, found required=false`);
      }

      if (fieldSpec.enumValues && fieldSpec.enumValues.length > 0) {
        const declaredEnums: string[] = Array.isArray(schemaType.enumValues)
          ? schemaType.enumValues
          : Array.isArray(schemaType.options?.enum)
            ? schemaType.options.enum
            : [];
        const missingEnums = fieldSpec.enumValues.filter((ev) => !declaredEnums.includes(ev));
        if (missingEnums.length > 0) {
          enumMismatches.push(
            `${fieldSpec.path}: missing enum values [${missingEnums.join(', ')}]`
          );
        }
      }

      verifiedFieldCount += 1;
    }

    // 2. Verify timestamps (createdAt, updatedAt)
    const hasCreatedAt = Boolean(schema.path('createdAt'));
    const hasUpdatedAt = Boolean(schema.path('updatedAt'));
    const timestampsVerified = !spec.timestampsRequired || (hasCreatedAt && hasUpdatedAt);
    if (spec.timestampsRequired && !timestampsVerified) {
      missingFields.push(
        ...(!hasCreatedAt ? ['createdAt'] : []),
        ...(!hasUpdatedAt ? ['updatedAt'] : [])
      );
    }

    // 3. Verify declared Mongoose indexes & detect duplicate index declarations
    const declaredIndexes = schema.indexes();
    const seenIndexKeys = new Map<string, Array<Record<string, any>>>();
    for (const [keyObj, idxOpts] of declaredIndexes) {
      const serialized = serializeIndexKey(keyObj);
      const list = seenIndexKeys.get(serialized) || [];
      list.push(idxOpts || {});
      seenIndexKeys.set(serialized, list);
    }

    for (const [serialized, optsList] of seenIndexKeys.entries()) {
      if (optsList.length > 1) {
        duplicateIndexes.push(
          `Duplicate index declaration on ${serialized} (${optsList.length} declarations)`
        );
      }
    }

    for (const expectedIdx of spec.indexes) {
      totalIndexesChecked += 1;
      const targetKey = serializeIndexKey(expectedIdx.keys);
      const matchingOpts = seenIndexKeys.get(targetKey);
      if (!matchingOpts || matchingOpts.length === 0) {
        missingIndexes.push(targetKey);
        continue;
      }
      if (expectedIdx.unique) {
        const hasUnique = matchingOpts.some((opt) => Boolean(opt.unique));
        if (!hasUnique) {
          uniqueConstraintIssues.push(
            `Index ${targetKey} exists on ${spec.modelName} but is missing { unique: true }`
          );
        }
      }
    }

    // 4. Live MongoDB Atlas index check (when connected directly to MongoDB Atlas)
    if (isMongoAtlasActive()) {
      try {
        if (options?.syncAtlasIndexes) {
          await model.syncIndexes();
        } else {
          await model.createIndexes();
        }
        const liveIndexes = await model.listIndexes();
        const liveKeyMap = new Map<string, any>();
        for (const liveIdx of liveIndexes) {
          if (liveIdx.key) {
            liveKeyMap.set(serializeIndexKey(liveIdx.key), liveIdx);
          }
        }
        for (const expectedIdx of spec.indexes) {
          const targetKey = serializeIndexKey(expectedIdx.keys);
          const liveMatch = liveKeyMap.get(targetKey);
          if (!liveMatch) {
            remoteAtlasIndexIssues.push(`Missing live MongoDB index ${targetKey}`);
          } else if (expectedIdx.unique && !liveMatch.unique) {
            remoteAtlasIndexIssues.push(
              `Live MongoDB index ${targetKey} lacks unique constraint`
            );
          }
        }
      } catch (err: any) {
        remoteAtlasIndexIssues.push(
          `Could not list live indexes on ${spec.mongoCollectionName}: ${String(err?.message || 'unknown error')}`
        );
      }
    }

    // 5. Validate existing persisted documents against Mongoose schema rules
    const docs = await dbStore.find(spec.collectionKey);
    for (const rawDoc of docs) {
      const hydrated = new model(rawDoc);
      try {
        await hydrated.validate();
      } catch (validationErr: any) {
        const docIdentifier =
          rawDoc.complaintId ||
          rawDoc.detectionId ||
          rawDoc.taskId ||
          rawDoc.alertId ||
          rawDoc.queryId ||
          rawDoc.readingId ||
          rawDoc.assessmentId ||
          rawDoc.actionId ||
          rawDoc.campaignId ||
          rawDoc.participationId ||
          rawDoc.email ||
          rawDoc._id ||
          'unknown-doc';
        invalidStoredDocuments.push(`${docIdentifier}: ${validationErr.message}`);
      }
    }

    const modelNameMatches =
      model.modelName === spec.modelName &&
      model.collection.collectionName === spec.mongoCollectionName;
    if (!modelNameMatches) {
      typeMismatches.push(
        `Collection/model naming mismatch: expected ${spec.modelName} (${spec.mongoCollectionName}), found ${model.modelName} (${model.collection.collectionName})`
      );
    }

    const fieldConstraintIssueCount =
      typeMismatches.length + requiredMismatches.length + enumMismatches.length;
    const indexIssueCount =
      missingIndexes.length +
      uniqueConstraintIssues.length +
      duplicateIndexes.length +
      remoteAtlasIndexIssues.length;

    totalMissingFields += missingFields.length;
    totalFieldConstraintIssues += fieldConstraintIssueCount;
    totalIndexIssues += indexIssueCount;
    totalInvalidStoredDocuments += invalidStoredDocuments.length;

    const passed =
      missingFields.length === 0 &&
      fieldConstraintIssueCount === 0 &&
      timestampsVerified &&
      indexIssueCount === 0 &&
      invalidStoredDocuments.length === 0;

    modelReports.push({
      collectionKey: spec.collectionKey,
      modelRegistered: true,
      modelName: model.modelName,
      mongoCollectionName: model.collection.collectionName,
      expectedFieldCount: spec.fields.length,
      verifiedFieldCount,
      missingFields,
      typeMismatches,
      requiredMismatches,
      enumMismatches,
      timestampsVerified,
      expectedIndexCount: spec.indexes.length,
      declaredIndexCount: declaredIndexes.length,
      missingIndexes,
      uniqueConstraintIssues,
      duplicateIndexes,
      remoteAtlasIndexIssues,
      storedDocumentCount: docs.length,
      invalidStoredDocuments,
      passed,
    });
  }

  const totalModelsVerified = modelReports.filter((m) => m.passed).length;
  const allModelsValid =
    totalModelsVerified === EXPECTED_COLLECTION_SPECS.length &&
    (connectivity.activeMode === 'mongodb_atlas'
      ? connectivity.atlasPingOk === true
      : connectivity.fallbackStoreAccessible);

  return {
    generatedAt: new Date().toISOString(),
    connectivity,
    summary: {
      totalModelsExpected: EXPECTED_COLLECTION_SPECS.length,
      totalModelsVerified,
      totalFieldsChecked,
      totalMissingFields,
      totalFieldConstraintIssues,
      totalIndexesChecked,
      totalIndexIssues,
      totalInvalidStoredDocuments,
      allModelsValid,
    },
    models: modelReports,
  };
}
