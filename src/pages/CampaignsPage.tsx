import React, { useCallback, useEffect, useState } from 'react';
import { jsPDF } from 'jspdf';
import {
  Award,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  MapPin,
  Plus,
  Search,
  Upload,
  Users,
} from 'lucide-react';
import { apiRequest, uploadPhotograph } from '../api';
import type { PageCommonProps } from '../api';
import { SafeImage } from '../components/Layout';
import {
  CAMPAIGN_ACTIVITY_TYPES,
  MONITORED_ZONES,
} from '../types';
import type {
  CampaignActivityType,
  CampaignCertificateInfo,
  CampaignItem,
  CampaignParticipationItem,
  CampaignStatus,
  CampaignSummaryStats,
  ParticipationStatus,
} from '../types';

const ACTIVITY_METRIC_DEFAULTS: Record<
  CampaignActivityType,
  { metricLabel: string; targetValue: number; equipment: string }
> = {
  'Tree Plantation': {
    metricLabel: 'Native Saplings Planted',
    targetValue: 150,
    equipment: 'Native saplings, Mulch & compost, Digging spades, Reusable watering cans',
  },
  'Lake Cleaning': {
    metricLabel: 'kg Shoreline Debris Removed',
    targetValue: 350,
    equipment: 'Heavy-duty nitrile gloves, Segregation sacks, Grabber tongs, Weighing scale',
  },
  'Plastic Reduction': {
    metricLabel: 'kg Single-Use Plastic Diverted',
    targetValue: 120,
    equipment: 'Dry-waste sorting bins, Cloth bag distribution kits, Audit clipboards',
  },
  'Water Conservation': {
    metricLabel: 'Recharge Pits & Fixtures Audited',
    targetValue: 40,
    equipment: 'Percolation test kits, Silt-trap brushes, Flow-rate gauges, Safety vests',
  },
};

const ZONE_DEFAULT_COORDS: Record<string, { lat: number; lng: number }> = {
  'Bellandur Watershed': { lat: 12.9304, lng: 77.6784 },
  'Peenya Industrial Belt': { lat: 13.0285, lng: 77.5197 },
  'Cubbon Canopy Zone': { lat: 12.9763, lng: 77.5929 },
  'Koramangala Floodplain': { lat: 12.9352, lng: 77.6245 },
  'Hebbal Lake Corridor': { lat: 13.0458, lng: 77.5892 },
};

function generateParticipationCertificatePdf(cert: {
  certificateId: string;
  participantName: string;
  campaignTitle: string;
  campaignId: string;
  activityType: string;
  zone: string;
  locationName: string;
  scheduledDate: string;
  hoursContributed: number;
  impactContributionSummary?: string;
  verifiedByAdmin?: boolean;
  verifiedByName?: string;
  organizerName?: string;
  issuedAt?: string | null;
}) {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  // Crisp paper background & double emerald architectural border
  doc.setFillColor(252, 252, 250);
  doc.rect(0, 0, pageWidth, pageHeight, 'F');

  doc.setDrawColor(6, 78, 59);
  doc.setLineWidth(2.5);
  doc.rect(28, 28, pageWidth - 56, pageHeight - 56);

  doc.setDrawColor(167, 243, 208);
  doc.setLineWidth(1);
  doc.rect(36, 36, pageWidth - 72, pageHeight - 72);

  // Header authority bar
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(6, 95, 70);
  doc.text(
    'ECOGUARDIAN MUNICIPAL ENVIRONMENTAL STEWARDSHIP REGISTRY',
    pageWidth / 2,
    78,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(87, 83, 78);
  doc.text(
    `Activity Stream: ${cert.activityType}  ·  Geographical Zone: ${cert.zone}`,
    pageWidth / 2,
    96,
    { align: 'center' }
  );

  // Certificate main title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(28);
  doc.setTextColor(12, 10, 9);
  doc.text('Certificate of Environmental Participation', pageWidth / 2, 145, {
    align: 'center',
  });

  doc.setDrawColor(214, 211, 209);
  doc.setLineWidth(0.8);
  doc.line(pageWidth / 2 - 170, 160, pageWidth / 2 + 170, 160);

  // Recipient introduction
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.setTextColor(87, 83, 78);
  doc.text(
    'This official municipal record certifies that',
    pageWidth / 2,
    192,
    { align: 'center' }
  );

  // Participant Name
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(26);
  doc.setTextColor(6, 78, 59);
  doc.text(cert.participantName || 'Registered Citizen Volunteer', pageWidth / 2, 230, {
    align: 'center',
  });

  // Participation statement
  const hoursText = Number(cert.hoursContributed || 0).toFixed(1);
  const bodyStatement = `actively participated in "${cert.campaignTitle}" (${cert.campaignId}), contributing ${hoursText} verified volunteer hours toward ${cert.activityType.toLowerCase()} stewardship at ${cert.locationName}, ${cert.zone}.`;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.setTextColor(41, 37, 36);
  const wrappedBody = doc.splitTextToSize(bodyStatement, pageWidth - 200);
  doc.text(wrappedBody, pageWidth / 2, 268, { align: 'center' });

  // Recorded Field Contribution Box
  let nextY = 268 + wrappedBody.length * 17 + 16;
  if (cert.impactContributionSummary && cert.impactContributionSummary.trim()) {
    doc.setFillColor(245, 245, 244);
    doc.setDrawColor(231, 229, 228);
    doc.roundedRect(96, nextY, pageWidth - 192, 54, 6, 6, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(87, 83, 78);
    doc.text('Recorded Field Contribution:', 112, nextY + 18);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(28, 25, 23);
    const wrappedImpact = doc.splitTextToSize(
      cert.impactContributionSummary.trim(),
      pageWidth - 224
    );
    doc.text(wrappedImpact.slice(0, 2), 112, nextY + 34);
  }

  // Footer Metadata & Signatures
  const footerY = pageHeight - 108;
  doc.setDrawColor(214, 211, 209);
  doc.setLineWidth(0.75);
  doc.line(72, footerY - 14, pageWidth - 72, footerY - 14);

  // Left: Registry Certificate ID & Campaign Date
  doc.setFont('courier', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(12, 10, 9);
  doc.text(`Certificate ID: ${cert.certificateId}`, 72, footerY + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(87, 83, 78);
  const issuedDateStr = cert.issuedAt
    ? new Date(cert.issuedAt).toISOString().slice(0, 10)
    : cert.scheduledDate || new Date().toISOString().slice(0, 10);
  doc.text(
    `Campaign Date: ${cert.scheduledDate || '2026'}  ·  Issued: ${issuedDateStr}`,
    72,
    footerY + 23
  );
  doc.text(
    cert.verifiedByAdmin
      ? 'Verification Status: Administratively Co-Signed & Verified'
      : 'Verification Status: Activity Photograph Logged in Registry',
    72,
    footerY + 39
  );

  // Right: Authorized Signatory
  const sigX = pageWidth - 72;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(6, 78, 59);
  doc.text(
    cert.verifiedByName || cert.organizerName || 'EcoGuardian Municipal Stewardship',
    sigX,
    footerY + 6,
    { align: 'right' }
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(87, 83, 78);
  doc.text('Authorized Environmental Stewardship Officer', sigX, footerY + 23, {
    align: 'right',
  });
  doc.text('EcoGuardian Civic Environmental Registry', sigX, footerY + 39, {
    align: 'right',
  });

  doc.save(`EcoGuardian_Certificate_${cert.certificateId}.pdf`);
}

export const CampaignsPage: React.FC<PageCommonProps> = ({ user, onNavigate }) => {
  const [campaigns, setCampaigns] = useState<CampaignItem[]>([]);
  const [summary, setSummary] = useState<CampaignSummaryStats>({
    totalCampaigns: 0,
    activeOrUpcomingCampaigns: 0,
    totalRegistrations: 0,
    completedParticipations: 0,
    totalVolunteerHours: 0,
    totalActivityPhotos: 0,
    certificatesIssued: 0,
  });
  const [myParticipations, setMyParticipations] = useState<CampaignParticipationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(
    null
  );

  // Filter controls
  const [activityFilter, setActivityFilter] = useState<'All' | CampaignActivityType>('All');
  const [zoneFilter, setZoneFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Admin Create Campaign Panel state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [creatingCampaign, setCreatingCampaign] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newActivityType, setNewActivityType] =
    useState<CampaignActivityType>('Tree Plantation');
  const [newZone, setNewZone] = useState<string>(MONITORED_ZONES[0]);
  const [newLocationName, setNewLocationName] = useState('');
  const [newScheduledDate, setNewScheduledDate] = useState('2026-05-16');
  const [newStartTime, setNewStartTime] = useState('07:30 AM');
  const [newDurationHours, setNewDurationHours] = useState('3.5');
  const [newTargetParticipants, setNewTargetParticipants] = useState('50');
  const [newMetricLabel, setNewMetricLabel] = useState(
    ACTIVITY_METRIC_DEFAULTS['Tree Plantation'].metricLabel
  );
  const [newTargetImpact, setNewTargetImpact] = useState(
    String(ACTIVITY_METRIC_DEFAULTS['Tree Plantation'].targetValue)
  );
  const [newEquipment, setNewEquipment] = useState(
    ACTIVITY_METRIC_DEFAULTS['Tree Plantation'].equipment
  );
  const [newDescription, setNewDescription] = useState('');
  const [newCoverUrl, setNewCoverUrl] = useState('');
  const [uploadingCover, setUploadingCover] = useState(false);

  // Citizen Activity Photograph Upload drawer per campaign
  const [activeUploadCampaignId, setActiveUploadCampaignId] = useState<string | null>(null);
  const [proofPhotoUrl, setProofPhotoUrl] = useState<string>('');
  const [uploadingProofPhoto, setUploadingProofPhoto] = useState(false);
  const [proofHours, setProofHours] = useState<string>('3.5');
  const [proofSummary, setProofSummary] = useState<string>('');
  const [submittingProof, setSubmittingProof] = useState(false);
  const [registeringId, setRegisteringId] = useState<string | null>(null);

  // Admin Roster & Impact Controls per campaign
  const [expandedRosterCampaignId, setExpandedRosterCampaignId] = useState<string | null>(null);
  const [impactDrafts, setImpactDrafts] = useState<Record<string, string>>({});
  const [updatingParticipantId, setUpdatingParticipantId] = useState<string | null>(null);

  // Public Certificate Verification Lookup
  const [certLookupInput, setCertLookupInput] = useState('CERT-EG-2026-1001');
  const [verifiedCert, setVerifiedCert] = useState<CampaignCertificateInfo | null>(null);
  const [certLookupError, setCertLookupError] = useState('');
  const [verifyingCert, setVerifyingCert] = useState(false);

  const loadCampaignWorkspace = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (activityFilter !== 'All') params.set('activityType', activityFilter);
      if (zoneFilter !== 'All') params.set('zone', zoneFilter);
      if (statusFilter !== 'All') params.set('status', statusFilter);
      if (searchQuery.trim()) params.set('q', searchQuery.trim());

      const queryString = params.toString();
      const res = await apiRequest<{
        campaigns: CampaignItem[];
        summary: CampaignSummaryStats;
      }>(`/api/campaigns${queryString ? `?${queryString}` : ''}`);

      const loadedCampaigns = res.campaigns || [];
      setCampaigns(loadedCampaigns);
      if (res.summary) setSummary(res.summary);

      const initialImpactMap: Record<string, string> = {};
      for (const c of loadedCampaigns) {
        initialImpactMap[c.campaignId] = String(c.recordedImpactValue ?? 0);
      }
      setImpactDrafts(initialImpactMap);

      if (user) {
        const myRes = await apiRequest<{ participations: CampaignParticipationItem[] }>(
          '/api/campaigns/my-participations'
        );
        setMyParticipations(myRes.participations || []);
      } else {
        setMyParticipations([]);
      }
    } catch (err: any) {
      setFeedback({
        tone: 'error',
        text: err.message || 'Unable to load environmental campaigns.',
      });
    } finally {
      setLoading(false);
    }
  }, [activityFilter, zoneFilter, statusFilter, searchQuery, user]);

  useEffect(() => {
    loadCampaignWorkspace();
  }, [loadCampaignWorkspace]);

  const handleActivityPresetChange = (nextType: CampaignActivityType) => {
    setNewActivityType(nextType);
    const defaults = ACTIVITY_METRIC_DEFAULTS[nextType];
    setNewMetricLabel(defaults.metricLabel);
    setNewTargetImpact(String(defaults.targetValue));
    setNewEquipment(defaults.equipment);
  };

  const handleCoverFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setFeedback({
        tone: 'error',
        text: 'Campaign cover photograph must be 5 MB or smaller (JPEG, PNG, or WebP).',
      });
      return;
    }
    setUploadingCover(true);
    setFeedback(null);
    try {
      const uploaded = await uploadPhotograph(file);
      setNewCoverUrl(uploaded.url);
      setFeedback({
        tone: 'success',
        text: 'Campaign cover photograph verified and uploaded.',
      });
    } catch (err: any) {
      setFeedback({
        tone: 'error',
        text: err.message || 'Cover photograph upload failed.',
      });
    } finally {
      setUploadingCover(false);
    }
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingCampaign(true);
    setFeedback(null);
    try {
      const coords = ZONE_DEFAULT_COORDS[newZone] || { lat: 12.9716, lng: 77.5946 };
      const res = await apiRequest<{ campaign: CampaignItem }>('/api/campaigns', {
        method: 'POST',
        body: JSON.stringify({
          title: newTitle,
          description: newDescription,
          activityType: newActivityType,
          zone: newZone,
          locationName: newLocationName,
          coordinates: coords,
          scheduledDate: newScheduledDate,
          startTime: newStartTime,
          durationHours: Number(newDurationHours) || 3,
          targetParticipants: Number(newTargetParticipants) || 40,
          impactMetricLabel: newMetricLabel,
          targetImpactValue: Number(newTargetImpact) || 100,
          equipmentProvided: newEquipment,
          coverImageUrl: newCoverUrl,
          status: 'Upcoming',
        }),
      });

      setNewTitle('');
      setNewLocationName('');
      setNewDescription('');
      setNewCoverUrl('');
      setShowCreateForm(false);
      setFeedback({
        tone: 'success',
        text: `Published environmental campaign ${res.campaign.campaignId} (${res.campaign.title}).`,
      });
      await loadCampaignWorkspace();
    } catch (err: any) {
      setFeedback({
        tone: 'error',
        text: err.message || 'Failed to publish environmental campaign.',
      });
    } finally {
      setCreatingCampaign(false);
    }
  };

  const handleRegisterForCampaign = async (campaign: CampaignItem) => {
    if (!user) {
      onNavigate('login');
      return;
    }
    setRegisteringId(campaign.campaignId);
    setFeedback(null);
    try {
      const res = await apiRequest<{ participation: CampaignParticipationItem }>(
        `/api/campaigns/${campaign.campaignId}/register`,
        { method: 'POST', body: JSON.stringify({}) }
      );
      setFeedback({
        tone: 'success',
        text: `Registered for ${campaign.title} (Participation ID: ${res.participation.participationId}). Upload an activity photograph after fieldwork to generate your certificate.`,
      });
      setActiveUploadCampaignId(campaign.campaignId);
      setProofHours(String(campaign.durationHours || 3));
      await loadCampaignWorkspace();
    } catch (err: any) {
      setFeedback({
        tone: 'error',
        text: err.message || 'Could not register for campaign.',
      });
    } finally {
      setRegisteringId(null);
    }
  };

  const handleProofFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setFeedback({
        tone: 'error',
        text: 'Activity photograph must be 5 MB or smaller (JPEG, PNG, or WebP).',
      });
      return;
    }
    setUploadingProofPhoto(true);
    setFeedback(null);
    try {
      const uploaded = await uploadPhotograph(file);
      setProofPhotoUrl(uploaded.url);
    } catch (err: any) {
      setFeedback({
        tone: 'error',
        text: err.message || 'Activity photograph upload failed.',
      });
    } finally {
      setUploadingProofPhoto(false);
    }
  };

  const handleSubmitActivityProof = async (e: React.FormEvent, campaign: CampaignItem) => {
    e.preventDefault();
    if (!proofPhotoUrl) {
      setFeedback({
        tone: 'error',
        text: 'Please select and upload an activity photograph before submitting.',
      });
      return;
    }
    setSubmittingProof(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ participation: CampaignParticipationItem }>(
        `/api/campaigns/${campaign.campaignId}/activity-proof`,
        {
          method: 'POST',
          body: JSON.stringify({
            photoUrl: proofPhotoUrl,
            hoursContributed: Number(proofHours) || campaign.durationHours || 3,
            impactContributionSummary: proofSummary,
          }),
        }
      );
      setProofPhotoUrl('');
      setProofSummary('');
      setActiveUploadCampaignId(null);
      setFeedback({
        tone: 'success',
        text: `Activity photograph logged and Participation Certificate ${res.participation.certificateId} issued.`,
      });
      await loadCampaignWorkspace();
    } catch (err: any) {
      setFeedback({
        tone: 'error',
        text: err.message || 'Could not submit activity proof.',
      });
    } finally {
      setSubmittingProof(false);
    }
  };

  const handleAdminUpdateCampaign = async (
    campaignId: string,
    updates: { status?: CampaignStatus; recordedImpactValue?: number }
  ) => {
    setFeedback(null);
    try {
      await apiRequest(`/api/campaigns/${campaignId}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
      setFeedback({
        tone: 'success',
        text: `Updated campaign ${campaignId} operational record.`,
      });
      await loadCampaignWorkspace();
    } catch (err: any) {
      setFeedback({
        tone: 'error',
        text: err.message || 'Failed to update campaign.',
      });
    }
  };

  const handleAdminUpdateParticipant = async (
    campaignId: string,
    participationId: string,
    updates: {
      attendanceStatus?: ParticipationStatus;
      verifiedByAdmin?: boolean;
      hoursContributed?: number;
    }
  ) => {
    setUpdatingParticipantId(participationId);
    setFeedback(null);
    try {
      const res = await apiRequest<{ participation: CampaignParticipationItem }>(
        `/api/campaigns/${campaignId}/participants/${participationId}`,
        {
          method: 'PATCH',
          body: JSON.stringify(updates),
        }
      );
      setFeedback({
        tone: 'success',
        text: res.participation.certificateId
          ? `Updated ${res.participation.citizenName} (${res.participation.attendanceStatus}) · Certificate ${res.participation.certificateId} active.`
          : `Updated ${res.participation.citizenName} attendance to ${res.participation.attendanceStatus}.`,
      });
      await loadCampaignWorkspace();
    } catch (err: any) {
      setFeedback({
        tone: 'error',
        text: err.message || 'Failed to update participant record.',
      });
    } finally {
      setUpdatingParticipantId(null);
    }
  };

  const handleVerifyCertificateId = async (overrideId?: string) => {
    const targetId = (overrideId ?? certLookupInput).trim().toUpperCase();
    if (!targetId) return;
    setVerifyingCert(true);
    setCertLookupError('');
    try {
      const res = await apiRequest<{ certificate: CampaignCertificateInfo }>(
        `/api/campaigns/certificates/${encodeURIComponent(targetId)}`
      );
      setVerifiedCert(res.certificate);
    } catch (err: any) {
      setVerifiedCert(null);
      setCertLookupError(err.message || 'Certificate ID not found in registry.');
    } finally {
      setVerifyingCert(false);
    }
  };

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-10 space-y-10">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-stone-200">
        <div className="space-y-2 max-w-3xl">
          <div className="text-xs font-medium text-emerald-800">
            Module 5 · Civic Environmental Stewardship & Volunteer Registry
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold font-display text-stone-950 tracking-tight text-balance">
            Environmental Campaign Management
          </h1>
          <p className="text-sm sm:text-base text-stone-600 leading-relaxed">
            Coordinate municipal and community stewardship drives across tree plantation, lake
            cleaning, plastic reduction, and water conservation. Citizens register for field
            drives, upload verified activity photographs, and download official participation
            certificates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {user?.role === 'admin' ? (
            <button
              type="button"
              onClick={() => setShowCreateForm((v) => !v)}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{showCreateForm ? 'Close Campaign Form' : 'Create Awareness Campaign'}</span>
            </button>
          ) : !user ? (
            <button
              type="button"
              onClick={() => onNavigate('login')}
              className="px-4 py-2.5 text-sm font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In to Register & Earn Certificates
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => onNavigate('zone-scorecard')}
            className="px-4 py-2.5 text-sm font-medium text-stone-800 bg-white border border-stone-300 rounded-lg hover:bg-stone-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            View Zone Participation Scorecards
          </button>
        </div>
      </div>

      {/* Summary KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <div className="text-xs text-stone-500">Total Campaigns</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-stone-950 mt-1">
            {summary.totalCampaigns}
          </div>
          <div className="text-xs text-stone-500 mt-1">4 activity streams</div>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <div className="text-xs text-stone-500">Active & Upcoming</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-800 mt-1">
            {summary.activeOrUpcomingCampaigns}
          </div>
          <div className="text-xs text-stone-500 mt-1">Open for registration</div>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <div className="text-xs text-stone-500">Registered Citizens</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-stone-950 mt-1">
            {summary.totalRegistrations}
          </div>
          <div className="text-xs text-stone-500 mt-1 tabular-nums">
            {summary.completedParticipations} completed fieldwork
          </div>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <div className="text-xs text-stone-500">Volunteer Hours</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-stone-950 mt-1">
            {summary.totalVolunteerHours.toFixed(1)}
          </div>
          <div className="text-xs text-stone-500 mt-1">Logged stewardship hrs</div>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <div className="text-xs text-stone-500">Activity Photographs</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-stone-950 mt-1">
            {summary.totalActivityPhotos}
          </div>
          <div className="text-xs text-stone-500 mt-1">Field-verified uploads</div>
        </div>

        <div className="bg-white border border-stone-200 rounded-xl p-4">
          <div className="text-xs text-stone-500">Certificates Issued</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-emerald-800 mt-1">
            {summary.certificatesIssued}
          </div>
          <div className="text-xs text-stone-500 mt-1">Registry verifiable</div>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-4 rounded-xl border text-sm flex items-center justify-between gap-4 ${
            feedback.tone === 'error'
              ? 'bg-red-50 border-red-200 text-red-900'
              : 'bg-emerald-50 border-emerald-200 text-emerald-950'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs font-semibold underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Administrator Campaign Creation Panel */}
      {user?.role === 'admin' && showCreateForm && (
        <section className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="border-b border-stone-200 pb-4">
            <h2 className="text-xl font-bold font-display text-stone-950">
              Publish New Environmental Awareness Campaign
            </h2>
            <p className="text-xs text-stone-600 mt-1">
              Configure activity category, target ecological zone, volunteer capacity, measurable
              stewardship target, and field equipment list.
            </p>
          </div>

          <form onSubmit={handleCreateCampaign} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-6">
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                  Campaign Title
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g., Monsoon Native Sapling Corridor Drive"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                  Activity Stream
                </label>
                <select
                  value={newActivityType}
                  onChange={(e) =>
                    handleActivityPresetChange(e.target.value as CampaignActivityType)
                  }
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
                >
                  {CAMPAIGN_ACTIVITY_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {type}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                  Geographical Zone
                </label>
                <select
                  value={newZone}
                  onChange={(e) => setNewZone(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
                >
                  {MONITORED_ZONES.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                  Meeting Point / Field Location
                </label>
                <input
                  type="text"
                  required
                  value={newLocationName}
                  onChange={(e) => setNewLocationName(e.target.value)}
                  placeholder="e.g., Northern Bund Gate, Sector 3"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                  Scheduled Date
                </label>
                <input
                  type="date"
                  required
                  value={newScheduledDate}
                  onChange={(e) => setNewScheduledDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                  Start Time & Duration (hrs)
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={newStartTime}
                    onChange={(e) => setNewStartTime(e.target.value)}
                    placeholder="07:30 AM"
                    className="w-full px-3 py-2.5 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
                  />
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    max="24"
                    value={newDurationHours}
                    onChange={(e) => setNewDurationHours(e.target.value)}
                    className="w-full px-3 py-2.5 text-sm font-mono tabular-nums bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
                  />
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                  Volunteer Capacity
                </label>
                <input
                  type="number"
                  min="5"
                  max="2000"
                  required
                  value={newTargetParticipants}
                  onChange={(e) => setNewTargetParticipants(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                  Impact Metric Unit
                </label>
                <input
                  type="text"
                  required
                  value={newMetricLabel}
                  onChange={(e) => setNewMetricLabel(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                  Target Impact Quantity
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={newTargetImpact}
                  onChange={(e) => setNewTargetImpact(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                  Campaign Objectives & Field Protocol
                </label>
                <textarea
                  rows={3}
                  required
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Describe the ecological objective, citizen tasks, safety briefing, and how output will be measured..."
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Equipment Provided (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={newEquipment}
                    onChange={(e) => setNewEquipment(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Optional Cover Photograph (JPEG / PNG / WebP, ≤ 5 MB)
                  </label>
                  <div className="flex items-center gap-3">
                    <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-stone-800 bg-stone-100 border border-stone-300 rounded-lg hover:bg-stone-200 cursor-pointer whitespace-nowrap shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingCover ? 'Uploading...' : 'Upload Cover Photo'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleCoverFileSelect}
                        className="hidden"
                      />
                    </label>
                    {newCoverUrl && (
                      <span className="text-xs text-emerald-800 font-mono truncate">
                        Uploaded: {newCoverUrl}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2 border-t border-stone-200">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="px-4 py-2 text-xs font-medium text-stone-700 bg-stone-100 rounded-lg hover:bg-stone-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingCampaign || uploadingCover}
                className="px-5 py-2.5 text-xs font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60 cursor-pointer"
              >
                {creatingCampaign ? 'Publishing Campaign...' : 'Publish Campaign to Registry'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Interactive Filter Toolbar */}
      <div className="bg-white border border-stone-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          {/* Segmented Activity Stream Selector */}
          <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-100 rounded-lg">
            {(['All', ...CAMPAIGN_ACTIVITY_TYPES] as const).map((type) => {
              const active = activityFilter === type;
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => setActivityFilter(type)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white text-emerald-950 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {type === 'All' ? 'All Activities' : type}
                </button>
              );
            })}
          </div>

          {/* Search, Zone & Status Controls */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, location, ID..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
              />
            </div>

            <select
              aria-label="Filter by Zone"
              value={zoneFilter}
              onChange={(e) => setZoneFilter(e.target.value)}
              className="px-3 py-1.5 text-xs bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
            >
              <option value="All">All Zones</option>
              {MONITORED_ZONES.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by Status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 text-xs bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
            >
              <option value="All">All Statuses</option>
              <option value="Upcoming">Upcoming</option>
              <option value="Ongoing">Ongoing</option>
              <option value="Completed">Completed</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>
        </div>
      </div>

      {/* Campaign List */}
      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="bg-white border border-stone-200 rounded-2xl p-6 h-80 animate-pulse space-y-4"
            >
              <div className="h-4 bg-stone-200 rounded w-1/2" />
              <div className="h-6 bg-stone-200 rounded w-3/4" />
              <div className="h-28 bg-stone-100 rounded-xl" />
              <div className="h-10 bg-stone-200 rounded-lg" />
            </div>
          ))}
        </div>
      ) : campaigns.length === 0 ? (
        <div className="bg-white border border-stone-200 rounded-2xl p-12 text-center space-y-3">
          <div className="text-base font-semibold text-stone-900">
            No environmental campaigns match the active filter criteria.
          </div>
          <p className="text-xs text-stone-600 max-w-md mx-auto">
            Reset the activity, zone, or status filters to view scheduled tree plantation, lake
            cleaning, plastic reduction, and water conservation drives.
          </p>
          <button
            type="button"
            onClick={() => {
              setActivityFilter('All');
              setZoneFilter('All');
              setStatusFilter('All');
              setSearchQuery('');
            }}
            className="px-4 py-2 text-xs font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {campaigns.map((camp) => {
            const capacityPct = Math.min(
              100,
              Math.round(
                ((camp.registeredCount || 0) / Math.max(1, camp.targetParticipants || 40)) * 100
              )
            );
            const impactPct =
              camp.targetImpactValue > 0
                ? Math.min(
                    100,
                    Math.round((camp.recordedImpactValue / camp.targetImpactValue) * 100)
                  )
                : 0;
            const myPart = camp.myParticipation;
            const isUploadOpen = activeUploadCampaignId === camp.campaignId;
            const isRosterOpen = expandedRosterCampaignId === camp.campaignId;

            return (
              <article
                key={camp.campaignId}
                className="bg-white border border-stone-200 rounded-2xl overflow-hidden flex flex-col"
              >
                {/* Visual Banner */}
                <div className="relative h-48 w-full bg-stone-900 overflow-hidden">
                  <SafeImage
                    src={camp.coverImageUrl}
                    alt={camp.title}
                    fallbackLabel={`${camp.activityType} · ${camp.zone}`}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                  <div className="absolute bottom-3 left-5 right-5 flex items-end justify-between gap-4 text-white">
                    <div className="text-xs font-medium text-stone-200">
                      <span className="font-mono tabular-nums">{camp.campaignId}</span>
                      <span aria-hidden="true"> · </span>
                      <span>{camp.activityType}</span>
                      <span aria-hidden="true"> · </span>
                      <span
                        className={
                          camp.status === 'Ongoing' || camp.status === 'Upcoming'
                            ? 'text-emerald-300 font-semibold'
                            : 'text-stone-300'
                        }
                      >
                        {camp.status}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Card Body */}
                <div className="p-6 space-y-5 flex-1 flex flex-col">
                  <div>
                    <h2 className="text-xl font-bold font-display text-stone-950 leading-snug">
                      {camp.title}
                    </h2>
                    <p className="text-sm text-stone-600 mt-2 leading-relaxed">
                      {camp.description}
                    </p>
                  </div>

                  {/* Clean Metadata Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-stone-100 text-xs text-stone-700">
                    <div className="flex items-start gap-2">
                      <MapPin className="w-4 h-4 text-emerald-800 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-semibold text-stone-900">{camp.zone}</div>
                        <div className="text-stone-600">{camp.locationName}</div>
                      </div>
                    </div>

                    <div className="flex items-start gap-2">
                      <Calendar className="w-4 h-4 text-emerald-800 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-semibold font-mono tabular-nums text-stone-900">
                          {camp.scheduledDate} · {camp.startTime}
                        </div>
                        <div className="text-stone-600 tabular-nums">
                          Duration: {camp.durationHours} hrs · {camp.organizerName}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Participation & Measurable Impact Progress */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-stone-100">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-stone-600">Volunteer Participation</span>
                        <span className="font-mono tabular-nums font-semibold text-stone-900">
                          {camp.registeredCount} / {camp.targetParticipants}
                        </span>
                      </div>
                      <div className="h-1.5 bg-stone-100 rounded-sm overflow-hidden">
                        <div
                          className="h-full bg-emerald-700"
                          style={{ width: `${capacityPct}%` }}
                        />
                      </div>
                      <div className="text-[11px] text-stone-500 font-mono tabular-nums">
                        {camp.completedCount} completed · {camp.volunteerHours.toFixed(1)} hrs
                        logged
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-stone-600 truncate pr-2">
                          {camp.impactMetricLabel}
                        </span>
                        <span className="font-mono tabular-nums font-semibold text-stone-900 shrink-0">
                          {camp.recordedImpactValue} / {camp.targetImpactValue}
                        </span>
                      </div>
                      <div className="h-1.5 bg-stone-100 rounded-sm overflow-hidden">
                        <div
                          className="h-full bg-amber-600"
                          style={{ width: `${impactPct}%` }}
                        />
                      </div>
                      <div className="text-[11px] text-stone-500 font-mono tabular-nums">
                        {impactPct}% of target outcome recorded
                      </div>
                    </div>
                  </div>

                  {/* Equipment Provided */}
                  {Array.isArray(camp.equipmentProvided) &&
                    camp.equipmentProvided.length > 0 && (
                      <div className="text-xs text-stone-600 pt-2 border-t border-stone-100">
                        <span className="font-semibold text-stone-800">Field Kit Provided: </span>
                        <span>{camp.equipmentProvided.join(' · ')}</span>
                      </div>
                    )}

                  {/* Activity Photograph Gallery */}
                  {camp.activityPhotos && camp.activityPhotos.length > 0 && (
                    <div className="pt-3 border-t border-stone-100 space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-stone-900">
                          Field Activity Photographs ({camp.activityPhotos.length})
                        </span>
                        <span className="text-stone-500">Citizen & officer verified media</span>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        {camp.activityPhotos.slice(0, 3).map((photo, pIdx) => (
                          <div
                            key={`${photo.participationId}-${pIdx}`}
                            className="border border-stone-200 rounded-lg overflow-hidden bg-stone-50"
                          >
                            <div className="h-24 w-full overflow-hidden">
                              <SafeImage
                                src={photo.photoUrl}
                                alt={`Activity by ${photo.citizenDisplayName}`}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="p-2 space-y-0.5">
                              <div className="text-[11px] font-semibold text-stone-900 truncate">
                                {photo.citizenDisplayName}
                              </div>
                              <div className="text-[10px] text-stone-500 truncate">
                                {photo.verifiedByAdmin
                                  ? 'Verified by Admin'
                                  : 'Submitted proof'}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Citizen Registration, Photo Upload & Certificate Action Area */}
                  <div className="pt-4 mt-auto border-t border-stone-200 space-y-3">
                    {myPart ? (
                      <div className="bg-stone-50 border border-stone-200 rounded-xl p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="text-stone-700">
                            <span className="font-semibold text-emerald-900">
                              Your Status: {myPart.attendanceStatus}
                            </span>
                            <span aria-hidden="true"> · </span>
                            <span className="font-mono tabular-nums">
                              {myPart.participationId}
                            </span>
                            <span aria-hidden="true"> · </span>
                            <span className="font-mono tabular-nums">
                              {Number(myPart.hoursContributed || 0).toFixed(1)} hrs
                            </span>
                          </div>
                          {myPart.verifiedByAdmin && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Admin Co-Signed</span>
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              if (isUploadOpen) {
                                setActiveUploadCampaignId(null);
                              } else {
                                setActiveUploadCampaignId(camp.campaignId);
                                setProofHours(
                                  String(
                                    myPart.hoursContributed > 0
                                      ? myPart.hoursContributed
                                      : camp.durationHours || 3
                                  )
                                );
                                setProofSummary(myPart.impactContributionSummary || '');
                              }
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-stone-900 bg-white border border-stone-300 rounded-lg hover:bg-stone-100 whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <Camera className="w-3.5 h-3.5 text-emerald-800" />
                            <span>
                              {myPart.activityPhotoUrls?.length
                                ? 'Add Another Activity Photo'
                                : 'Upload Activity Photograph'}
                            </span>
                          </button>

                          {myPart.certificateId && (
                            <button
                              type="button"
                              onClick={() =>
                                generateParticipationCertificatePdf({
                                  certificateId: myPart.certificateId,
                                  participantName: myPart.citizenName || user?.name || 'Citizen',
                                  campaignTitle: camp.title,
                                  campaignId: camp.campaignId,
                                  activityType: camp.activityType,
                                  zone: camp.zone,
                                  locationName: camp.locationName,
                                  scheduledDate: camp.scheduledDate,
                                  hoursContributed:
                                    myPart.hoursContributed || camp.durationHours || 3,
                                  impactContributionSummary: myPart.impactContributionSummary,
                                  verifiedByAdmin: myPart.verifiedByAdmin,
                                  verifiedByName: myPart.verifiedByName,
                                  organizerName: camp.organizerName,
                                  issuedAt: myPart.certificateIssuedAt,
                                })
                              }
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>
                                Download Certificate ({myPart.certificateId})
                              </span>
                            </button>
                          )}
                        </div>

                        {/* Inline Activity Photograph Upload Form */}
                        {isUploadOpen && (
                          <form
                            onSubmit={(e) => handleSubmitActivityProof(e, camp)}
                            className="pt-3 border-t border-stone-200 space-y-3"
                          >
                            <div className="text-xs font-semibold text-stone-900">
                              Submit Field Activity Photograph & Issue Certificate
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              <div>
                                <label className="block text-[11px] font-medium text-stone-600 mb-1">
                                  Field Photograph (JPEG/PNG/WebP ≤ 5 MB)
                                </label>
                                <label className="inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold text-stone-800 bg-white border border-stone-300 rounded-lg hover:bg-stone-100 cursor-pointer w-full justify-center">
                                  <Upload className="w-3.5 h-3.5 text-emerald-800" />
                                  <span>
                                    {uploadingProofPhoto
                                      ? 'Verifying Binary...'
                                      : proofPhotoUrl
                                        ? 'Replace Uploaded Photo'
                                        : 'Choose Photograph'}
                                  </span>
                                  <input
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp"
                                    onChange={handleProofFileSelect}
                                    className="hidden"
                                  />
                                </label>
                              </div>

                              <div>
                                <label className="block text-[11px] font-medium text-stone-600 mb-1">
                                  Hours Contributed
                                </label>
                                <input
                                  type="number"
                                  step="0.5"
                                  min="0.5"
                                  max="48"
                                  required
                                  value={proofHours}
                                  onChange={(e) => setProofHours(e.target.value)}
                                  className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
                                />
                              </div>
                            </div>

                            {proofPhotoUrl && (
                              <div className="flex items-center gap-3 p-2 bg-white border border-stone-200 rounded-lg">
                                <img
                                  src={proofPhotoUrl}
                                  alt="Uploaded preview"
                                  referrerPolicy="no-referrer"
                                  className="w-14 h-14 object-cover rounded"
                                />
                                <div className="text-xs text-emerald-800 font-medium">
                                  Photograph verified and ready for registry submission.
                                </div>
                              </div>
                            )}

                            <div>
                              <label className="block text-[11px] font-medium text-stone-600 mb-1">
                                Field Contribution Summary (printed on certificate)
                              </label>
                              <input
                                type="text"
                                value={proofSummary}
                                onChange={(e) => setProofSummary(e.target.value)}
                                placeholder={`e.g., Planted 12 native saplings and mulched pit rings at ${camp.locationName}`}
                                className="w-full px-3 py-2 text-xs bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
                              />
                            </div>

                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setActiveUploadCampaignId(null)}
                                className="px-3 py-1.5 text-xs text-stone-600 hover:text-stone-900 cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                disabled={submittingProof || uploadingProofPhoto}
                                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60 cursor-pointer"
                              >
                                {submittingProof
                                  ? 'Saving & Issuing Certificate...'
                                  : 'Save Photo & Generate Certificate'}
                              </button>
                            </div>
                          </form>
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="text-xs text-stone-600">
                          {camp.status === 'Cancelled'
                            ? 'Registration closed (campaign cancelled).'
                            : camp.registeredCount >= camp.targetParticipants
                              ? 'Volunteer capacity reached for this drive.'
                              : 'Open to citizen volunteers · Certificate issued on completion'}
                        </div>
                        <button
                          type="button"
                          disabled={
                            camp.status === 'Cancelled' ||
                            camp.registeredCount >= camp.targetParticipants ||
                            registeringId === camp.campaignId
                          }
                          onClick={() => handleRegisterForCampaign(camp)}
                          className="px-4 py-2 text-xs font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {registeringId === camp.campaignId
                            ? 'Registering...'
                            : user
                              ? 'Register for Campaign'
                              : 'Sign In to Register'}
                        </button>
                      </div>
                    )}

                    {/* Administrator Campaign Controls & Participant Tracking */}
                    {user?.role === 'admin' && (
                      <div className="pt-3 border-t border-stone-200 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs font-semibold text-stone-900">
                            Admin Stewardship Controls
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedRosterCampaignId(
                                isRosterOpen ? null : camp.campaignId
                              )
                            }
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
                          >
                            <Users className="w-3.5 h-3.5" />
                            <span>
                              {isRosterOpen
                                ? 'Hide Participant Roster'
                                : `Track Participants (${camp.participants?.length || 0})`}
                            </span>
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div className="flex items-center gap-2">
                            <label className="text-[11px] text-stone-600 whitespace-nowrap">
                              Status:
                            </label>
                            <select
                              value={camp.status}
                              onChange={(e) =>
                                handleAdminUpdateCampaign(camp.campaignId, {
                                  status: e.target.value as CampaignStatus,
                                })
                              }
                              className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-stone-300 rounded-lg"
                            >
                              <option value="Upcoming">Upcoming</option>
                              <option value="Ongoing">Ongoing</option>
                              <option value="Completed">Completed</option>
                              <option value="Cancelled">Cancelled</option>
                            </select>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              min="0"
                              value={impactDrafts[camp.campaignId] ?? camp.recordedImpactValue}
                              onChange={(e) =>
                                setImpactDrafts((prev) => ({
                                  ...prev,
                                  [camp.campaignId]: e.target.value,
                                }))
                              }
                              className="w-24 px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-stone-300 rounded-lg"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                handleAdminUpdateCampaign(camp.campaignId, {
                                  recordedImpactValue: Number(
                                    impactDrafts[camp.campaignId] ?? camp.recordedImpactValue
                                  ),
                                })
                              }
                              className="px-3 py-1.5 text-xs font-semibold text-stone-800 bg-stone-100 border border-stone-300 rounded-lg hover:bg-stone-200 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Save Impact
                            </button>
                          </div>
                        </div>

                        {/* Expandable Admin Participant Roster Table */}
                        {isRosterOpen && (
                          <div className="border border-stone-200 rounded-xl overflow-hidden bg-stone-50">
                            {!camp.participants || camp.participants.length === 0 ? (
                              <div className="p-4 text-xs text-stone-500 text-center">
                                No citizens registered for this campaign yet.
                              </div>
                            ) : (
                              <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse text-xs">
                                  <thead>
                                    <tr className="border-b border-stone-200 bg-stone-100 text-stone-600">
                                      <th className="py-2 px-3 font-semibold">Participant</th>
                                      <th className="py-2 px-3 font-semibold">Stage</th>
                                      <th className="py-2 px-3 font-semibold text-right">Hrs</th>
                                      <th className="py-2 px-3 font-semibold text-right">
                                        Photos
                                      </th>
                                      <th className="py-2 px-3 font-semibold text-right">
                                        Actions
                                      </th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-stone-200 bg-white">
                                    {camp.participants.map((p) => (
                                      <tr key={p.participationId} className="hover:bg-stone-50">
                                        <td className="py-2.5 px-3">
                                          <div className="font-semibold text-stone-900">
                                            {p.citizenName}
                                          </div>
                                          <div className="text-[11px] text-stone-500 font-mono tabular-nums">
                                            {p.certificateId || p.participationId}
                                          </div>
                                        </td>
                                        <td className="py-2.5 px-3">
                                          <select
                                            disabled={updatingParticipantId === p.participationId}
                                            value={p.attendanceStatus}
                                            onChange={(e) =>
                                              handleAdminUpdateParticipant(
                                                camp.campaignId,
                                                p.participationId,
                                                {
                                                  attendanceStatus: e.target
                                                    .value as ParticipationStatus,
                                                }
                                              )
                                            }
                                            className="px-2 py-1 text-xs bg-white border border-stone-300 rounded"
                                          >
                                            <option value="Registered">Registered</option>
                                            <option value="Checked In">Checked In</option>
                                            <option value="Completed">Completed</option>
                                          </select>
                                        </td>
                                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                          {Number(p.hoursContributed || 0).toFixed(1)}
                                        </td>
                                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                          {p.activityPhotoUrls?.length || 0}
                                        </td>
                                        <td className="py-2.5 px-3 text-right">
                                          <div className="inline-flex items-center gap-1.5">
                                            {!p.verifiedByAdmin ? (
                                              <button
                                                type="button"
                                                disabled={
                                                  updatingParticipantId === p.participationId
                                                }
                                                onClick={() =>
                                                  handleAdminUpdateParticipant(
                                                    camp.campaignId,
                                                    p.participationId,
                                                    {
                                                      attendanceStatus: 'Completed',
                                                      verifiedByAdmin: true,
                                                    }
                                                  )
                                                }
                                                className="px-2.5 py-1 text-[11px] font-semibold text-white bg-emerald-800 rounded hover:bg-emerald-900 whitespace-nowrap cursor-pointer"
                                              >
                                                Verify & Certify
                                              </button>
                                            ) : (
                                              <span className="text-[11px] font-semibold text-emerald-800">
                                                Verified
                                              </span>
                                            )}

                                            {p.certificateId && (
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  generateParticipationCertificatePdf({
                                                    certificateId: p.certificateId,
                                                    participantName: p.citizenName,
                                                    campaignTitle: camp.title,
                                                    campaignId: camp.campaignId,
                                                    activityType: camp.activityType,
                                                    zone: camp.zone,
                                                    locationName: camp.locationName,
                                                    scheduledDate: camp.scheduledDate,
                                                    hoursContributed:
                                                      p.hoursContributed ||
                                                      camp.durationHours ||
                                                      3,
                                                    impactContributionSummary:
                                                      p.impactContributionSummary,
                                                    verifiedByAdmin: p.verifiedByAdmin,
                                                    verifiedByName: p.verifiedByName,
                                                    organizerName: camp.organizerName,
                                                    issuedAt: p.certificateIssuedAt,
                                                  })
                                                }
                                                className="px-2 py-1 text-[11px] font-medium text-stone-800 bg-stone-100 border border-stone-300 rounded hover:bg-stone-200 whitespace-nowrap cursor-pointer"
                                              >
                                                PDF
                                              </button>
                                            )}
                                          </div>
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Participation Ledger & Public Certificate Verification Section */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-4 border-t border-stone-200">
        {/* Left: Citizen / Officer Participation & Certificates Table */}
        <section className="lg:col-span-7 bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold font-display text-stone-950">
                {user?.role === 'admin'
                  ? 'All Recorded Stewardship Participations'
                  : 'Your Campaign Participations & Certificates'}
              </h2>
              <p className="text-xs text-stone-600 mt-0.5">
                Track volunteer attendance, uploaded field photographs, and downloadable PDF
                certificates.
              </p>
            </div>
            <Award className="w-5 h-5 text-emerald-800 shrink-0" />
          </div>

          {!user ? (
            <div className="p-6 bg-stone-50 border border-stone-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="text-xs text-stone-600">
                Sign in with your citizen account to view your personal participation history and
                download earned stewardship certificates.
              </div>
              <button
                type="button"
                onClick={() => onNavigate('login')}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign In
              </button>
            </div>
          ) : myParticipations.length === 0 ? (
            <div className="p-6 bg-stone-50 border border-stone-200 rounded-xl text-xs text-stone-600">
              You have not registered for an environmental campaign yet. Select any active drive
              above and click <strong>Register for Campaign</strong> to begin.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-stone-200 text-stone-500">
                    <th className="py-2.5 pr-3 font-semibold">Campaign</th>
                    <th className="py-2.5 px-3 font-semibold">Status</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Hours</th>
                    <th className="py-2.5 pl-3 font-semibold text-right">Certificate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {myParticipations.map((item) => (
                    <tr key={item.participationId} className="hover:bg-stone-50">
                      <td className="py-3 pr-3">
                        <div className="font-semibold text-stone-900">
                          {item.campaignTitle || item.campaignId}
                        </div>
                        <div className="text-[11px] text-stone-500">
                          {item.activityType} · {item.zone}
                          {user.role === 'admin' ? ` · ${item.citizenName}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <span className="font-medium text-stone-800">
                          {item.attendanceStatus}
                        </span>
                        {item.verifiedByAdmin && (
                          <span className="block text-[11px] text-emerald-800">
                            Co-signed by Admin
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-stone-800">
                        {Number(item.hoursContributed || 0).toFixed(1)}
                      </td>
                      <td className="py-3 pl-3 text-right">
                        {item.certificateId ? (
                          <button
                            type="button"
                            onClick={() =>
                              generateParticipationCertificatePdf({
                                certificateId: item.certificateId,
                                participantName: item.citizenName || user.name,
                                campaignTitle: item.campaignTitle || item.campaignId,
                                campaignId: item.campaignId,
                                activityType:
                                  item.activityType || 'Environmental Stewardship',
                                zone: item.zone,
                                locationName: item.locationName || item.zone,
                                scheduledDate: item.scheduledDate || '',
                                hoursContributed:
                                  item.hoursContributed || item.durationHours || 3,
                                impactContributionSummary: item.impactContributionSummary,
                                verifiedByAdmin: item.verifiedByAdmin,
                                verifiedByName: item.verifiedByName,
                                organizerName: item.organizerName,
                                issuedAt: item.certificateIssuedAt,
                              })
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 whitespace-nowrap cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
                            <span className="font-mono tabular-nums">{item.certificateId}</span>
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] text-stone-500">
                            <Clock className="w-3 h-3" />
                            <span>Upload photo to issue</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Right: Public Certificate Registry Verification */}
        <section className="lg:col-span-5 bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
          <div>
            <h2 className="text-lg font-bold font-display text-stone-950">
              Verify Participation Certificate
            </h2>
            <p className="text-xs text-stone-600 mt-0.5">
              Validate any EcoGuardian stewardship certificate ID against the municipal registry.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={certLookupInput}
              onChange={(e) => setCertLookupInput(e.target.value)}
              placeholder="e.g., CERT-EG-2026-1001"
              className="flex-1 px-3.5 py-2 text-xs font-mono uppercase bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
            />
            <button
              type="button"
              disabled={verifyingCert}
              onClick={() => handleVerifyCertificateId()}
              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {verifyingCert ? 'Checking...' : 'Verify ID'}
            </button>
          </div>

          <div className="flex items-center gap-2 text-[11px] text-stone-500">
            <span>Sample registry IDs:</span>
            <button
              type="button"
              onClick={() => {
                setCertLookupInput('CERT-EG-2026-1001');
                handleVerifyCertificateId('CERT-EG-2026-1001');
              }}
              className="font-mono underline text-emerald-800 cursor-pointer"
            >
              CERT-EG-2026-1001
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => {
                setCertLookupInput('CERT-EG-2026-1002');
                handleVerifyCertificateId('CERT-EG-2026-1002');
              }}
              className="font-mono underline text-emerald-800 cursor-pointer"
            >
              CERT-EG-2026-1002
            </button>
          </div>

          {certLookupError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
              {certLookupError}
            </div>
          )}

          {verifiedCert && (
            <div className="p-4 bg-stone-50 border border-stone-200 rounded-xl space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-stone-200">
                <span className="font-mono font-bold text-emerald-900 tabular-nums">
                  {verifiedCert.certificateId}
                </span>
                <span className="font-semibold text-emerald-800">
                  {verifiedCert.verifiedByAdmin
                    ? 'Authentic · Admin Co-Signed'
                    : 'Authentic · Field Logged'}
                </span>
              </div>
              <div className="space-y-1 text-stone-700">
                <div>
                  <span className="text-stone-500">Volunteer: </span>
                  <strong className="text-stone-950">{verifiedCert.participantName}</strong>
                </div>
                <div>
                  <span className="text-stone-500">Campaign: </span>
                  <span className="font-medium text-stone-900">
                    {verifiedCert.campaignTitle} ({verifiedCert.activityType})
                  </span>
                </div>
                <div>
                  <span className="text-stone-500">Zone & Hours: </span>
                  <span className="font-mono tabular-nums">
                    {verifiedCert.zone} · {Number(verifiedCert.hoursContributed || 0).toFixed(1)}{' '}
                    hrs
                  </span>
                </div>
                {verifiedCert.impactContributionSummary && (
                  <div className="text-stone-600 pt-1">
                    “{verifiedCert.impactContributionSummary}”
                  </div>
                )}
              </div>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => generateParticipationCertificatePdf(verifiedCert)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Official Certificate PDF</span>
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
