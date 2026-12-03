export type PageRoute =
  | 'home'
  | 'about'
  | 'portal'
  | 'login'
  | 'report'
  | 'ai-detection'
  | 'map'
  | 'dashboard'
  | 'risk-analysis'
  | 'zone-scorecard'
  | 'campaigns'
  | 'alerts'
  | 'track'
  | 'admin'
  | 'assistant';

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

export interface AuthUser {
  userId: string;
  name: string;
  email: string;
  role: 'citizen' | 'admin';
  zone: string;
}

export interface AIAnalysisResult {
  detectionId?: string;
  isReliablyClassified: boolean;
  classifiedCategory: HazardCategory | 'Unclassified / Non-Environmental';
  confidenceLevel: 'High' | 'Moderate' | 'Low' | 'Unclassified';
  confidenceScore: number;
  preliminaryPriority: PriorityLevel;
  analysisMethod: 'gemini_ai' | 'rule_based_fallback';
  environmentalIndicators: string[];
  possibleImpact: string;
  riskAssessmentSummary: string;
  recommendedActions: string[];
  scientificDisclaimer: string;
  imageUrl?: string;
  inputDescription?: string;
  createdAt?: string;
}

export interface ComplaintRecord {
  complaintId: string;
  title: string;
  description: string;
  category: HazardCategory;
  locationName: string;
  zone: string;
  coordinates: {
    lat: number;
    lng: number;
  };
  imageUrl?: string;
  priority: PriorityLevel;
  status: ComplaintStatus;
  assignedDepartment: string;
  aiAssessment?: {
    classifiedCategory: string;
    confidenceLevel: string;
    confidenceScore: number;
    preliminaryPriority: string;
    analysisMethod: string;
    suggestedActions: string[];
    disclaimer: string;
  };
  verificationNotes?: string;
  statusUpdateRequested?: boolean;
  dataOrigin: 'citizen_reported' | 'demonstration';
  reporterDisplay?: string;
  citizenName?: string;
  isOwnComplaint?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface TimelineEvent {
  previousStatus: string;
  newStatus: string;
  note: string;
  updatedByRole: string;
  updatedByName: string;
  timestamp: string;
}

export interface HotspotCluster {
  hotspotId: string;
  zone: string;
  center: { lat: number; lng: number };
  radiusMeters: number;
  complaintCount: number;
  unresolvedCount: number;
  dominantCategory: string;
  severityLevel: 'Moderate' | 'High' | 'Critical';
  complaintIds: string[];
  categoryBreakdown: Record<string, number>;
}

export interface ZoneRiskSummary {
  zone: string;
  riskScore: number;
  riskBand: string;
  complaintComponent: number;
  hotspotComponent: number;
  readingComponent: number;
  totalComplaints: number;
  unresolvedComplaints: number;
  criticalOrHighCount: number;
  latestAqi: number | null;
  latestWaterPh: number | null;
  latestDoMgL: number | null;
  dominantHazard: string;
}

export interface AlertItem {
  alertId: string;
  title: string;
  message: string;
  category: string;
  severity: 'Advisory' | 'Watch' | 'Warning' | 'Emergency';
  zone: string;
  coordinates: { lat: number; lng: number };
  active: boolean;
  recommendedPrecautions: string[];
  createdByName: string;
  dataOrigin: string;
  createdAt: string;
}

export interface DepartmentTask {
  taskId: string;
  complaintId: string;
  title: string;
  department: string;
  priority: PriorityLevel;
  status: 'Pending' | 'In Progress' | 'Completed';
  assignedByName: string;
  dueDate: string;
  notes: string;
  createdAt: string;
}

export interface CitizenQueryItem {
  queryId: string;
  citizenName: string;
  citizenEmail: string;
  complaintId?: string;
  subject: string;
  message: string;
  adminResponse?: string;
  status: 'Open' | 'Responded' | 'Closed';
  respondedByName?: string;
  createdAt: string;
}

export interface EnvironmentalReading {
  readingId: string;
  stationId: string;
  stationName: string;
  zone: string;
  coordinates: { lat: number; lng: number };
  aqi: number;
  pm25: number;
  waterPh: number;
  dissolvedOxygenMgL: number;
  turbidityNtu: number;
  rainfallMm: number;
  wasteLoadTons: number;
  canopyCoverPct: number;
  dataOrigin: 'sensor_reading' | 'field_observation' | 'demonstration';
  recordedAt: string;
}

export const HAZARD_CATEGORIES: HazardCategory[] = [
  'Air Pollution',
  'Water Pollution',
  'Waste Pollution',
  'Vegetation Loss',
  'Flooding & Waterlogging',
];

export const MONITORED_ZONES: string[] = [
  'Bellandur Watershed',
  'Peenya Industrial Belt',
  'Cubbon Canopy Zone',
  'Koramangala Floodplain',
  'Hebbal Lake Corridor',
];

export const DEPARTMENTS: string[] = [
  'Air Quality Control Board',
  'Watershed & Hydrology Unit',
  'Municipal Solid Waste Division',
  'Forestry & Urban Canopy Dept',
  'Stormwater & Flood Response',
];

export interface MapsGroundingPlace {
  title: string;
  uri: string;
  reviewSnippets: string[];
}

export interface MapsGroundingResult {
  answer: string;
  places: MapsGroundingPlace[];
  modelUsed: string;
  coordinatesUsed: { latitude: number; longitude: number } | null;
}

export type ChatRolePersona =
  | 'citizen_guide'
  | 'environmental_scientist'
  | 'municipal_planner';

export type ChatTaskComplexity = 'fast' | 'general' | 'complex';

export interface ChatMessageItem {
  id: string;
  role: 'user' | 'model';
  text: string;
  timestamp: string;
  modelUsed?: string;
  places?: MapsGroundingPlace[];
}

export type ScorecardWindow = '30' | '90' | 'all';

export type DivergenceQuadrant =
  | 'True Ecological Recovery'
  | 'Admin Closure Without Ecological Gain'
  | 'Ecological Resilience / Admin Lag'
  | 'Priority Field & Governance Deficit';

export interface RepeatedHazardSite {
  siteId: string;
  zone: string;
  locationLabel: string;
  center: { lat: number; lng: number };
  radiusMeters: number;
  complaintCount: number;
  resolvedCount: number;
  unresolvedCount: number;
  reopenedAfterResolution: boolean;
  dominantCategory: string;
  complaintIds: string[];
  firstReportedAt: string;
  latestReportedAt: string;
}

export interface FormulaAuditEntry {
  id: string;
  metricName: string;
  dimension: 'Environmental Outcome' | 'Administrative Execution' | 'Community Participation';
  baseWeight: string;
  effectiveWeight: string;
  symbolicFormula: string;
  liveSubstitution: string;
  score: number | null;
  availabilityNote?: string;
}

export interface ZoneScorecardItem {
  zone: string;
  windowLabel: string;
  environmentalImprovementScore: number;
  administrativePerformanceScore: number;
  communityParticipationScore: number;
  divergenceGap: number;
  quadrant: DivergenceQuadrant;
  verdictSummary: string;
  complaintFrequency: {
    totalComplaints: number;
    openComplaints: number;
    highOrCriticalCount: number;
    recentHalfCount: number;
    priorHalfCount: number;
    ratePer30Days: number;
    trendDirection: 'Declining (Improving)' | 'Stable' | 'Rising (Worsening)';
    volumeScore: number;
    trajectoryScore: number;
    score: number;
    formulaSubstitution: string;
  };
  complaintResolution: {
    resolvedCount: number;
    totalComplaints: number;
    rawResolutionRatePct: number;
    stageWeightedProgressPct: number;
    dispatchedCount: number;
    dispatchRatePct: number;
    tasksTotal: number;
    tasksCompleted: number;
    taskExecutionScore: number;
    queriesTotal: number;
    queriesResponded: number;
    pendingUpdateRequests: number;
    queryResponseScore: number;
    medianResolutionHours: number | null;
    score: number;
    formulaSubstitution: string;
  };
  repeatedHazards: {
    clusterRadiusMeters: number;
    repeatedSiteCount: number;
    repeatedComplaintCount: number;
    reopenedAfterResolutionCount: number;
    recurrenceSharePct: number;
    nonRecurrenceScore: number;
    sites: RepeatedHazardSite[];
    formulaSubstitution: string;
  };
  airQualityTrend: {
    available: boolean;
    readingCount: number;
    trendStatus: 'multi_point_trend' | 'single_snapshot' | 'unavailable';
    stationNames: string[];
    earliestAqi: number | null;
    latestAqi: number | null;
    aqiDelta: number | null;
    aqiImprovementPct: number | null;
    olsSlopePerReading: number | null;
    earliestPm25: number | null;
    latestPm25: number | null;
    direction: 'Improving' | 'Stable' | 'Worsening' | 'Single Reading' | 'No Station';
    ambientStateScore: number | null;
    trendDirectionScore: number | null;
    score: number | null;
    series: Array<{
      readingId: string;
      stationId: string;
      stationName: string;
      recordedAt: string;
      aqi: number;
      pm25: number;
      dataOrigin: string;
    }>;
    formulaSubstitution: string;
  };
  waterQualityTrend: {
    available: boolean;
    readingCount: number;
    trendStatus: 'multi_point_trend' | 'single_snapshot' | 'unavailable';
    stationNames: string[];
    earliestWqi: number | null;
    latestWqi: number | null;
    wqiDelta: number | null;
    olsSlopePerReading: number | null;
    latestPh: number | null;
    latestDoMgL: number | null;
    latestTurbidityNtu: number | null;
    direction: 'Improving' | 'Stable' | 'Worsening' | 'Single Reading' | 'No Station';
    waterStateScore: number | null;
    trendDirectionScore: number | null;
    score: number | null;
    series: Array<{
      readingId: string;
      stationId: string;
      stationName: string;
      recordedAt: string;
      waterPh: number;
      dissolvedOxygenMgL: number;
      turbidityNtu: number;
      wqi: number;
      dataOrigin: string;
    }>;
    formulaSubstitution: string;
  };
  communityParticipation: {
    uniqueReporterCount: number;
    citizenReportedCount: number;
    demonstrationCount: number;
    evidenceBackedCount: number;
    evidenceRatePct: number;
    followUpCount: number;
    categoriesMonitored: number;
    subscores: {
      activeReporters: number;
      evidenceCompleteness: number;
      civicFollowUp: number;
      hazardCoverage: number;
    };
    score: number;
    formulaSubstitution: string;
  };
  effectiveEnvironmentalWeights: {
    complaintFrequency: number;
    nonRecurrence: number;
    airQualityTrend: number;
    waterQualityTrend: number;
    renormalizedNote: string;
  };
  formulaLedger: FormulaAuditEntry[];
}

export interface ZoneScorecardResponse {
  generatedAt: string;
  windowDays: ScorecardWindow;
  windowLabel: string;
  zones: ZoneScorecardItem[];
  citywideSummary: {
    monitoredZoneCount: number;
    avgEnvironmentalImprovementScore: number;
    avgAdministrativePerformanceScore: number;
    avgCommunityParticipationScore: number;
    totalComplaintsInWindow: number;
    overallResolutionRatePct: number;
    totalRepeatedSites: number;
    totalPostResolutionRecurrences: number;
    quadrantCounts: Record<DivergenceQuadrant, number>;
  };
  methodologyNotes: {
    separationPrinciple: string;
    repeatClusterRule: string;
    missingSensorPolicy: string;
  };
}

export type CampaignActivityType =
  | 'Tree Plantation'
  | 'Lake Cleaning'
  | 'Plastic Reduction'
  | 'Water Conservation';

export const CAMPAIGN_ACTIVITY_TYPES: CampaignActivityType[] = [
  'Tree Plantation',
  'Lake Cleaning',
  'Plastic Reduction',
  'Water Conservation',
];

export type CampaignStatus = 'Upcoming' | 'Ongoing' | 'Completed' | 'Cancelled';

export type ParticipationStatus = 'Registered' | 'Checked In' | 'Completed';

export interface CampaignActivityPhoto {
  participationId: string;
  citizenDisplayName: string;
  photoUrl: string;
  summary: string;
  verifiedByAdmin: boolean;
  submittedAt?: string;
}

export interface CampaignParticipationItem {
  participationId: string;
  campaignId: string;
  citizenId?: string;
  citizenName: string;
  citizenEmail?: string;
  zone: string;
  attendanceStatus: ParticipationStatus;
  hoursContributed: number;
  impactContributionSummary: string;
  activityPhotoUrls: string[];
  photoSubmittedAt?: string | null;
  verifiedByAdmin: boolean;
  verifiedByName?: string;
  verifiedAt?: string | null;
  certificateId: string;
  certificateIssuedAt?: string | null;
  createdAt?: string;
  campaignTitle?: string;
  activityType?: string;
  scheduledDate?: string;
  startTime?: string;
  locationName?: string;
  organizerName?: string;
  durationHours?: number;
}

export interface CampaignItem {
  campaignId: string;
  title: string;
  description: string;
  activityType: CampaignActivityType;
  zone: string;
  locationName: string;
  coordinates: { lat: number; lng: number };
  scheduledDate: string;
  startTime: string;
  durationHours: number;
  targetParticipants: number;
  impactMetricLabel: string;
  targetImpactValue: number;
  recordedImpactValue: number;
  coverImageUrl?: string;
  equipmentProvided: string[];
  status: CampaignStatus;
  organizerName: string;
  dataOrigin: string;
  registeredCount: number;
  checkedInCount: number;
  completedCount: number;
  volunteerHours: number;
  activityPhotos: CampaignActivityPhoto[];
  myParticipation: CampaignParticipationItem | null;
  participants?: CampaignParticipationItem[];
  createdAt?: string;
}

export interface CampaignSummaryStats {
  totalCampaigns: number;
  activeOrUpcomingCampaigns: number;
  totalRegistrations: number;
  completedParticipations: number;
  totalVolunteerHours: number;
  totalActivityPhotos: number;
  certificatesIssued: number;
}

export interface CampaignCertificateInfo {
  certificateId: string;
  participationId: string;
  participantName: string;
  campaignId: string;
  campaignTitle: string;
  activityType: string;
  zone: string;
  locationName: string;
  scheduledDate: string;
  hoursContributed: number;
  impactContributionSummary?: string;
  verifiedByAdmin: boolean;
  verifiedByName: string;
  organizerName: string;
  issuedAt?: string | null;
}



