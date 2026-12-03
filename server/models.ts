import mongoose, { Schema } from 'mongoose';

export type UserRole = 'citizen' | 'admin';

export type HazardCategory =
  | 'Air Pollution'
  | 'Water Pollution'
  | 'Waste Pollution'
  | 'Vegetation Loss'
  | 'Flooding & Waterlogging';

export type PriorityLevel = 'Low' | 'Moderate' | 'High' | 'Critical';

export type ComplaintStatus =
  | 'Report Submitted'
  | 'Under Review'
  | 'Verified'
  | 'Assigned to Department'
  | 'Action in Progress'
  | 'Resolved'
  | 'Rejected';

export type DataOrigin =
  | 'citizen_reported'
  | 'sensor_reading'
  | 'field_observation'
  | 'demonstration';

// 1. Users Collection
const UserSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['citizen', 'admin'], default: 'citizen', index: true },
    zone: { type: String, default: 'Central Watershed', trim: true },
  },
  { timestamps: true }
);

// 2. Complaints Collection
const ComplaintSchema = new Schema(
  {
    complaintId: { type: String, required: true, unique: true },
    citizenId: { type: String, required: true, index: true },
    citizenName: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, required: true, trim: true, maxlength: 3000 },
    category: {
      type: String,
      enum: [
        'Air Pollution',
        'Water Pollution',
        'Waste Pollution',
        'Vegetation Loss',
        'Flooding & Waterlogging',
      ],
      required: true,
      index: true,
    },
    locationName: { type: String, required: true, trim: true },
    zone: { type: String, required: true, trim: true, index: true },
    coordinates: {
      lat: { type: Number, required: true, min: -90, max: 90 },
      lng: { type: Number, required: true, min: -180, max: 180 },
    },
    imageUrl: { type: String, default: '' },
    priority: {
      type: String,
      enum: ['Low', 'Moderate', 'High', 'Critical'],
      default: 'Moderate',
      index: true,
    },
    status: {
      type: String,
      enum: [
        'Report Submitted',
        'Under Review',
        'Verified',
        'Assigned to Department',
        'Action in Progress',
        'Resolved',
        'Rejected',
      ],
      default: 'Report Submitted',
      index: true,
    },
    assignedDepartment: { type: String, default: 'Unassigned' },
    aiAssessment: {
      classifiedCategory: { type: String, default: '' },
      confidenceLevel: { type: String, default: '' },
      confidenceScore: { type: Number, default: 0 },
      preliminaryPriority: { type: String, default: '' },
      analysisMethod: { type: String, default: '' },
      suggestedActions: [{ type: String }],
      disclaimer: { type: String, default: '' },
    },
    verificationNotes: { type: String, default: '' },
    statusUpdateRequested: { type: Boolean, default: false },
    statusUpdateRequestedAt: { type: Date },
    dataOrigin: {
      type: String,
      enum: ['citizen_reported', 'demonstration'],
      default: 'citizen_reported',
      index: true,
    },
  },
  { timestamps: true }
);
ComplaintSchema.index({ 'coordinates.lat': 1, 'coordinates.lng': 1 });
ComplaintSchema.index({ createdAt: -1 });

// 3. ComplaintImages Collection
const ComplaintImageSchema = new Schema(
  {
    complaintId: { type: String, index: true },
    url: { type: String, required: true },
    publicId: { type: String, default: '' },
    storageProvider: { type: String, enum: ['cloudinary', 'local', 'asset'], default: 'local' },
    originalFilename: { type: String, default: '' },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true },
    uploadedBy: { type: String, default: 'anonymous', index: true },
  },
  { timestamps: true }
);

// 4. AIDetections Collection
const AIDetectionSchema = new Schema(
  {
    detectionId: { type: String, required: true, unique: true },
    userId: { type: String, default: 'guest', index: true },
    complaintId: { type: String, default: '', index: true },
    sourceType: { type: String, enum: ['complaint_step2', 'standalone_lab'], required: true },
    imageUrl: { type: String, default: '' },
    inputDescription: { type: String, default: '' },
    analysisMethod: { type: String, enum: ['gemini_ai', 'rule_based_fallback'], required: true },
    isReliablyClassified: { type: Boolean, default: true },
    classifiedCategory: { type: String, required: true },
    confidenceLevel: { type: String, enum: ['High', 'Moderate', 'Low', 'Unclassified'], required: true },
    confidenceScore: { type: Number, min: 0, max: 100, default: 0 },
    preliminaryPriority: { type: String, enum: ['Low', 'Moderate', 'High', 'Critical'], default: 'Moderate' },
    environmentalIndicators: [{ type: String }],
    possibleImpact: { type: String, default: '' },
    riskAssessmentSummary: { type: String, default: '' },
    recommendedActions: [{ type: String }],
    scientificDisclaimer: { type: String, required: true },
  },
  { timestamps: true }
);
AIDetectionSchema.index({ createdAt: -1 });

// 5. HazardAssessments Collection
const HazardAssessmentSchema = new Schema(
  {
    assessmentId: { type: String, required: true, unique: true },
    complaintId: { type: String, required: true, index: true },
    zone: { type: String, required: true, index: true },
    category: { type: String, required: true, index: true },
    severityScore: { type: Number, required: true, min: 0, max: 100 },
    recurrenceCount: { type: Number, default: 1 },
    verifiedByAdmin: { type: String, default: '' },
    assessmentNotes: { type: String, default: '' },
  },
  { timestamps: true }
);

// 6. Alerts Collection
const AlertSchema = new Schema(
  {
    alertId: { type: String, required: true, unique: true },
    title: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    category: { type: String, required: true, index: true },
    severity: {
      type: String,
      enum: ['Advisory', 'Watch', 'Warning', 'Emergency'],
      default: 'Warning',
      index: true,
    },
    zone: { type: String, required: true, index: true },
    coordinates: {
      lat: { type: Number, default: 12.9716 },
      lng: { type: Number, default: 77.5946 },
    },
    active: { type: Boolean, default: true, index: true },
    recommendedPrecautions: [{ type: String }],
    createdBy: { type: String, required: true },
    createdByName: { type: String, default: 'Environmental Command' },
    dataOrigin: { type: String, enum: ['citizen_reported', 'demonstration', 'admin_issued'], default: 'admin_issued' },
  },
  { timestamps: true }
);
AlertSchema.index({ createdAt: -1 });

// 7. Tasks Collection
const TaskSchema = new Schema(
  {
    taskId: { type: String, required: true, unique: true },
    complaintId: { type: String, required: true, index: true },
    title: { type: String, required: true, trim: true },
    department: { type: String, required: true, index: true },
    priority: { type: String, enum: ['Low', 'Moderate', 'High', 'Critical'], default: 'High', index: true },
    status: { type: String, enum: ['Pending', 'In Progress', 'Completed'], default: 'Pending', index: true },
    assignedBy: { type: String, required: true },
    assignedByName: { type: String, default: 'Administrator' },
    dueDate: { type: String, default: '' },
    notes: { type: String, default: '' },
  },
  { timestamps: true }
);

// 8. CitizenQueries Collection
const CitizenQuerySchema = new Schema(
  {
    queryId: { type: String, required: true, unique: true },
    citizenId: { type: String, default: 'guest', index: true },
    citizenName: { type: String, required: true, trim: true },
    citizenEmail: { type: String, required: true, trim: true },
    complaintId: { type: String, default: '', index: true },
    subject: { type: String, required: true, trim: true },
    message: { type: String, required: true, trim: true },
    adminResponse: { type: String, default: '' },
    status: { type: String, enum: ['Open', 'Responded', 'Closed'], default: 'Open', index: true },
    respondedByName: { type: String, default: '' },
  },
  { timestamps: true }
);
CitizenQuerySchema.index({ createdAt: -1 });

// 9. EnvironmentalReadings Collection
const EnvironmentalReadingSchema = new Schema(
  {
    readingId: { type: String, required: true, unique: true },
    stationId: { type: String, required: true, index: true },
    stationName: { type: String, required: true },
    zone: { type: String, required: true, index: true },
    coordinates: {
      lat: { type: Number, required: true },
      lng: { type: Number, required: true },
    },
    aqi: { type: Number, required: true, min: 0, max: 500 },
    pm25: { type: Number, required: true, min: 0 },
    waterPh: { type: Number, required: true, min: 0, max: 14 },
    dissolvedOxygenMgL: { type: Number, required: true, min: 0 },
    turbidityNtu: { type: Number, default: 5 },
    rainfallMm: { type: Number, default: 0 },
    wasteLoadTons: { type: Number, default: 0 },
    canopyCoverPct: { type: Number, default: 25 },
    recordedBy: { type: String, default: 'system' },
    dataOrigin: {
      type: String,
      enum: ['sensor_reading', 'field_observation', 'demonstration'],
      default: 'field_observation',
    },
    recordedAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true }
);

// 10. ComplaintStatusHistory Collection
const ComplaintStatusHistorySchema = new Schema(
  {
    complaintId: { type: String, required: true, index: true },
    previousStatus: { type: String, default: '' },
    newStatus: { type: String, required: true },
    note: { type: String, default: '' },
    updatedBy: { type: String, required: true },
    updatedByName: { type: String, required: true },
    updatedByRole: { type: String, enum: ['citizen', 'admin', 'system'], default: 'system' },
    timestamp: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true }
);

// 11. EnvironmentalActions Collection
const EnvironmentalActionSchema = new Schema(
  {
    actionId: { type: String, required: true, unique: true },
    complaintId: { type: String, required: true, index: true },
    taskId: { type: String, default: '', index: true },
    department: { type: String, required: true },
    actionType: { type: String, required: true },
    summary: { type: String, required: true },
    loggedBy: { type: String, required: true },
    loggedByName: { type: String, default: 'Administrator' },
    loggedAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true }
);

export type CampaignActivityType =
  | 'Tree Plantation'
  | 'Lake Cleaning'
  | 'Plastic Reduction'
  | 'Water Conservation';

export type CampaignStatus = 'Upcoming' | 'Ongoing' | 'Completed' | 'Cancelled';

export type ParticipationStatus = 'Registered' | 'Checked In' | 'Completed';

// 12. Campaigns Collection (Module 5: Environmental Campaign Management)
const CampaignSchema = new Schema(
  {
    campaignId: { type: String, required: true, unique: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, required: true, trim: true, maxlength: 3000 },
    activityType: {
      type: String,
      enum: [
        'Tree Plantation',
        'Lake Cleaning',
        'Plastic Reduction',
        'Water Conservation',
      ],
      required: true,
      index: true,
    },
    zone: { type: String, required: true, trim: true, index: true },
    locationName: { type: String, required: true, trim: true, maxlength: 240 },
    coordinates: {
      lat: { type: Number, default: 12.9716, min: -90, max: 90 },
      lng: { type: Number, default: 77.5946, min: -180, max: 180 },
    },
    scheduledDate: { type: String, required: true, index: true },
    startTime: { type: String, default: '07:30 AM' },
    durationHours: { type: Number, default: 3, min: 0.5, max: 24 },
    targetParticipants: { type: Number, default: 40, min: 1 },
    impactMetricLabel: { type: String, default: 'Units Completed' },
    targetImpactValue: { type: Number, default: 100, min: 0 },
    recordedImpactValue: { type: Number, default: 0, min: 0 },
    coverImageUrl: { type: String, default: '' },
    equipmentProvided: [{ type: String }],
    status: {
      type: String,
      enum: ['Upcoming', 'Ongoing', 'Completed', 'Cancelled'],
      default: 'Upcoming',
      index: true,
    },
    organizerName: { type: String, default: 'EcoGuardian Municipal Stewardship' },
    createdBy: { type: String, required: true },
    dataOrigin: {
      type: String,
      enum: ['admin_created', 'demonstration'],
      default: 'admin_created',
      index: true,
    },
  },
  { timestamps: true }
);
CampaignSchema.index({ createdAt: -1 });

// 13. CampaignParticipations Collection
const CampaignParticipationSchema = new Schema(
  {
    participationId: { type: String, required: true, unique: true },
    campaignId: { type: String, required: true, index: true },
    citizenId: { type: String, required: true, index: true },
    citizenName: { type: String, required: true, trim: true, maxlength: 140 },
    citizenEmail: { type: String, required: true, lowercase: true, trim: true },
    zone: { type: String, required: true, trim: true, index: true },
    attendanceStatus: {
      type: String,
      enum: ['Registered', 'Checked In', 'Completed'],
      default: 'Registered',
      index: true,
    },
    hoursContributed: { type: Number, default: 0, min: 0, max: 48 },
    impactContributionSummary: { type: String, default: '', maxlength: 1500 },
    activityPhotoUrls: [{ type: String }],
    photoSubmittedAt: { type: Date },
    verifiedByAdmin: { type: Boolean, default: false, index: true },
    verifiedByName: { type: String, default: '' },
    verifiedAt: { type: Date },
    certificateId: { type: String, default: '', index: true },
    certificateIssuedAt: { type: Date },
  },
  { timestamps: true }
);
CampaignParticipationSchema.index({ campaignId: 1, citizenId: 1 }, { unique: true });
CampaignParticipationSchema.index({ createdAt: -1 });

export const UserModel = mongoose.models.User || mongoose.model('User', UserSchema);
export const ComplaintModel = mongoose.models.Complaint || mongoose.model('Complaint', ComplaintSchema);
export const ComplaintImageModel =
  mongoose.models.ComplaintImage || mongoose.model('ComplaintImage', ComplaintImageSchema);
export const AIDetectionModel =
  mongoose.models.AIDetection || mongoose.model('AIDetection', AIDetectionSchema);
export const HazardAssessmentModel =
  mongoose.models.HazardAssessment || mongoose.model('HazardAssessment', HazardAssessmentSchema);
export const AlertModel = mongoose.models.Alert || mongoose.model('Alert', AlertSchema);
export const TaskModel = mongoose.models.Task || mongoose.model('Task', TaskSchema);
export const CitizenQueryModel =
  mongoose.models.CitizenQuery || mongoose.model('CitizenQuery', CitizenQuerySchema);
export const EnvironmentalReadingModel =
  mongoose.models.EnvironmentalReading ||
  mongoose.model('EnvironmentalReading', EnvironmentalReadingSchema);
export const ComplaintStatusHistoryModel =
  mongoose.models.ComplaintStatusHistory ||
  mongoose.model('ComplaintStatusHistory', ComplaintStatusHistorySchema);
export const EnvironmentalActionModel =
  mongoose.models.EnvironmentalAction ||
  mongoose.model('EnvironmentalAction', EnvironmentalActionSchema);
export const CampaignModel =
  mongoose.models.Campaign || mongoose.model('Campaign', CampaignSchema);
export const CampaignParticipationModel =
  mongoose.models.CampaignParticipation ||
  mongoose.model('CampaignParticipation', CampaignParticipationSchema);

