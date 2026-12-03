import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  LocateFixed,
  Sparkles,
  Upload,
  AlertCircle,
  ArrowRight,
  ArrowLeft,
  MapPin,
  ExternalLink,
  Loader2,
} from 'lucide-react';
import { apiRequest, fileToBase64, uploadPhotograph } from '../api';
import type { PageCommonProps } from '../api';
import { HAZARD_CATEGORIES } from '../types';
import type {
  AIAnalysisResult,
  ComplaintRecord,
  HazardCategory,
  MapsGroundingResult,
} from '../types';
import { VoiceRecorderButton } from '../components/VoiceRecorderButton';

interface KeywordHint {
  trigger: string;
  suggestedCategory: HazardCategory;
  explanation: string;
}

const LIVE_KEYWORD_RULES: Array<{
  phrases: string[];
  label: string;
  category: HazardCategory;
  explanation: string;
}> = [
  {
    phrases: ['smoke', 'smog', 'fumes', 'soot', 'chimney', 'open burn', 'burning', 'ash', 'exhaust'],
    label: 'Smoke / Emission cues',
    category: 'Air Pollution',
    explanation: 'Possible Air Pollution — combustion or airborne particulate indicator detected.',
  },
  {
    phrases: ['plastic', 'dumping', 'garbage', 'trash', 'litter', 'medical waste', 'debris', 'rubble', 'landfill'],
    label: 'Solid waste / Dumping cues',
    category: 'Waste Pollution',
    explanation: 'Waste Pollution — solid or plastic waste accumulation indicator detected.',
  },
  {
    phrases: ['dead fish', 'foam', 'froth', 'sewage', 'effluent', 'oil slick', 'discolored water', 'algae', 'wastewater'],
    label: 'Aquatic distress / Effluent cues',
    category: 'Water Pollution',
    explanation: 'Possible Water Pollution — surface water quality or biological distress indicator detected.',
  },
  {
    phrases: ['tree cutting', 'felling', 'chainsaw', 'deforestation', 'stump', 'clearing', 'uprooted', 'canopy', 'mangrove'],
    label: 'Canopy / Felling cues',
    category: 'Vegetation Loss',
    explanation: 'Vegetation Loss — tree removal or habitat disturbance indicator detected.',
  },
  {
    phrases: ['water accumulation', 'waterlogging', 'flood', 'submerged', 'blocked drain', 'inundation', 'stagnant water', 'culvert'],
    label: 'Drainage / Inundation cues',
    category: 'Flooding & Waterlogging',
    explanation: 'Waterlogging — surface drainage obstruction or flooding indicator detected.',
  },
];

export const ReportPage: React.FC<PageCommonProps> = ({ user, onNavigate }) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Step 1 inputs
  const [reporterName, setReporterName] = useState(user?.name || '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<HazardCategory>('Water Pollution');
  const [locationName, setLocationName] = useState('');
  const [lat, setLat] = useState('12.9312');
  const [lng, setLng] = useState('77.6761');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [uploadedImageUrl, setUploadedImageUrl] = useState('');
  const [gpsStatus, setGpsStatus] = useState('');

  // Step 1 Google Maps Grounding lookup state
  const [mapsLoading, setMapsLoading] = useState(false);
  const [mapsLookup, setMapsLookup] = useState<MapsGroundingResult | null>(null);

  // Step 2 AI state
  const [analyzing, setAnalyzing] = useState(false);
  const [aiResult, setAiResult] = useState<AIAnalysisResult | null>(null);

  // Step 3 Submission state
  const [submitting, setSubmitting] = useState(false);
  const [submittedComplaint, setSubmittedComplaint] = useState<ComplaintRecord | null>(null);
  const [error, setError] = useState('');

  // Live Keyword Detection Panel (deterministic, real-time)
  const detectedKeywords = useMemo<KeywordHint[]>(() => {
    const text = `${title} ${description}`.toLowerCase();
    if (!text.trim()) return [];
    const matches: KeywordHint[] = [];
    for (const rule of LIVE_KEYWORD_RULES) {
      const matchedWord = rule.phrases.find((p) => text.includes(p));
      if (matchedWord) {
        matches.push({
          trigger: matchedWord,
          suggestedCategory: rule.category,
          explanation: rule.explanation,
        });
      }
    }
    return matches;
  }, [title, description]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError('');
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError('Image exceeds the 5 MB maximum file size limit.');
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/jpg'].includes(file.type)) {
      setError('Only JPEG, PNG, and WebP photographs are supported.');
      return;
    }
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleCaptureGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Geolocation is not supported by this browser.');
      return;
    }
    setGpsStatus('Acquiring GPS coordinates...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(5));
        setLng(pos.coords.longitude.toFixed(5));
        setGpsStatus('GPS coordinates captured from device.');
      },
      () => {
        setGpsStatus('Unable to read device GPS; using default coordinates.');
      },
      { enableHighAccuracy: true, timeout: 7000 }
    );
  };

  const handleVerifyNearbyMaps = async () => {
    setError('');
    const numLat = Number(lat);
    const numLng = Number(lng);
    if (
      Number.isNaN(numLat) ||
      Number.isNaN(numLng) ||
      numLat < -90 ||
      numLat > 90 ||
      numLng < -180 ||
      numLng > 180
    ) {
      setError('Enter valid GPS latitude and longitude coordinates before verifying nearby landmarks.');
      return;
    }

    setMapsLoading(true);
    try {
      const hint = locationName.trim() ? ` near "${locationName.trim()}"` : '';
      const res = await apiRequest<MapsGroundingResult>('/api/ai/maps-grounding', {
        method: 'POST',
        body: JSON.stringify({
          query: `Identify accurate nearby street landmarks, lakes, canals, parks, or municipal civic/environmental offices${hint} around coordinates ${numLat}, ${numLng} in Bengaluru to help pinpoint an environmental hazard report.`,
          latitude: numLat,
          longitude: numLng,
        }),
      });
      setMapsLookup(res);
    } catch (err: any) {
      setError(err.message || 'Google Maps landmark lookup could not be completed.');
    } finally {
      setMapsLoading(false);
    }
  };

  const proceedToStep2 = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!title.trim() || !description.trim() || !locationName.trim()) {
      setError('Please enter the complaint title, description, and street/landmark location.');
      return;
    }
    const numLat = Number(lat);
    const numLng = Number(lng);
    if (Number.isNaN(numLat) || Number.isNaN(numLng) || numLat < -90 || numLat > 90 || numLng < -180 || numLng > 180) {
      setError('Please enter valid latitude (-90 to 90) and longitude (-180 to 180) coordinates.');
      return;
    }

    setAnalyzing(true);
    try {
      let serverUrl = uploadedImageUrl;
      let base64Data: string | undefined;

      if (selectedFile) {
        if (!serverUrl) {
          const uploaded = await uploadPhotograph(selectedFile);
          serverUrl = uploaded.url;
          setUploadedImageUrl(serverUrl);
        }
        base64Data = await fileToBase64(selectedFile);
      }

      const analysis = await apiRequest<AIAnalysisResult>('/api/ai/analyze', {
        method: 'POST',
        body: JSON.stringify({
          description: `${title}. ${description}`,
          selectedCategory: category,
          imageBase64: base64Data,
          imageMimeType: selectedFile?.type,
          imageUrl: serverUrl,
          sourceType: 'complaint_step2',
        }),
      });

      setAiResult(analysis);
      setStep(2);
    } catch (err: any) {
      setError(err.message || 'Preliminary AI analysis failed.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleFinalSubmit = async () => {
    setError('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{ complaint: ComplaintRecord }>('/api/complaints', {
        method: 'POST',
        body: JSON.stringify({
          reporterName: user?.name || reporterName || 'Citizen Reporter',
          title,
          description,
          category,
          locationName,
          coordinates: {
            lat: Number(lat),
            lng: Number(lng),
          },
          imageUrl: uploadedImageUrl,
          priority: aiResult?.preliminaryPriority || 'Moderate',
          aiAssessment: aiResult,
        }),
      });

      setSubmittedComplaint(res.complaint);
      setStep(3);
    } catch (err: any) {
      setError(err.message || 'Complaint submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1240px] mx-auto px-6 py-10 space-y-8">
      {/* Header & 3-Step Indicator */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-stone-200">
        <div>
          <div className="text-xs font-medium text-emerald-800">
            Citizen Environmental Reporting · 3-Step Triage Workflow
          </div>
          <h1 className="text-3xl font-bold font-display text-stone-950 mt-1">
            Report an Environmental Hazard
          </h1>
        </div>

        <div className="flex items-center gap-3 text-xs font-medium">
          <div
            className={`px-3.5 py-2 rounded-lg border ${
              step === 1
                ? 'bg-emerald-900 text-white border-emerald-900'
                : 'bg-white text-stone-700 border-stone-200'
            }`}
          >
            01. Describe Issue
          </div>
          <div
            className={`px-3.5 py-2 rounded-lg border ${
              step === 2
                ? 'bg-emerald-900 text-white border-emerald-900'
                : 'bg-white text-stone-700 border-stone-200'
            }`}
          >
            02. AI Hazard Triage
          </div>
          <div
            className={`px-3.5 py-2 rounded-lg border ${
              step === 3
                ? 'bg-emerald-900 text-white border-emerald-900'
                : 'bg-white text-stone-700 border-stone-200'
            }`}
          >
            03. Registry Confirmation
          </div>
        </div>
      </div>

      {error && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-center gap-2.5 text-sm text-red-800">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* STEP 1: DESCRIBE ISSUE + LIVE KEYWORD DETECTION PANEL */}
      {step === 1 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <form
            onSubmit={proceedToStep2}
            className="lg:col-span-8 bg-white border border-stone-200 rounded-2xl p-7 space-y-5"
          >
            {!user && (
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                  Reporter Name (Optional)
                </label>
                <input
                  type="text"
                  value={reporterName}
                  onChange={(e) => setReporterName(e.target.value)}
                  placeholder="e.g., Rohan Deshmukh"
                  className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                Complaint Title *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Dense black smoke from open plastic waste burning near canal"
                className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label className="block text-xs font-semibold text-stone-700">
                  Detailed Environmental Observation *
                </label>
                <VoiceRecorderButton
                  label="Dictate Observation"
                  onTranscribed={(transcript) => {
                    setError('');
                    setDescription((prev) =>
                      prev.trim() ? `${prev.trim()} ${transcript}` : transcript
                    );
                  }}
                  onError={(msg) => setError(msg)}
                />
              </div>
              <textarea
                rows={4}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe observable symptoms (or click Dictate Observation to speak via microphone)..."
                className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                Hazard Category *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as HazardCategory)}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
              >
                {HAZARD_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                Street Address / Landmark Location *
              </label>
              <input
                type="text"
                required
                value={locationName}
                onChange={(e) => setLocationName(e.target.value)}
                placeholder="e.g., Near Eastern Spillway Culvert #2, Outer Ring Service Road"
                className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                  Latitude (GPS) *
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  value={lat}
                  onChange={(e) => setLat(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                  Longitude (GPS) *
                </label>
                <input
                  type="number"
                  step="any"
                  required
                  value={lng}
                  onChange={(e) => setLng(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
                />
              </div>
              <button
                type="button"
                onClick={handleCaptureGps}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LocateFixed className="w-4 h-4" />
                <span>Use Current GPS</span>
              </button>
            </div>
            {gpsStatus && <p className="text-xs text-stone-500">{gpsStatus}</p>}

            {/* Google Maps Grounding Landmark & Civic Facility Lookup */}
            <div className="p-4 bg-stone-50 border border-stone-200 rounded-xl space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div>
                  <div className="text-xs font-semibold text-stone-900">
                    Google Maps Landmark & Civic Facility Verification
                  </div>
                  <p className="text-[11px] text-stone-600">
                    Verify nearby street landmarks, water bodies, and municipal offices at these
                    coordinates using live Google Maps data.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleVerifyNearbyMaps}
                  disabled={mapsLoading}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-stone-800 bg-white border border-stone-300 rounded-lg hover:bg-stone-100 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {mapsLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-800" />
                  ) : (
                    <MapPin className="w-3.5 h-3.5 text-emerald-800" />
                  )}
                  <span>{mapsLoading ? 'Checking Maps...' : 'Verify Nearby Landmarks'}</span>
                </button>
              </div>

              {mapsLookup && (
                <div className="pt-2 border-t border-stone-200 space-y-2.5 text-xs">
                  <p className="text-stone-700 leading-relaxed whitespace-pre-wrap">
                    {mapsLookup.answer}
                  </p>

                  {mapsLookup.places.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-mono font-semibold text-emerald-900">
                        Verified Google Maps Places (Click to inspect or apply as landmark):
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {mapsLookup.places.map((p, idx) => (
                          <div
                            key={`${p.uri}-${idx}`}
                            className="p-2.5 bg-white border border-stone-200 rounded-lg flex flex-col justify-between gap-1.5"
                          >
                            <div className="space-y-1">
                              <a
                                href={p.uri}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-semibold text-emerald-900 hover:text-emerald-700 underline"
                              >
                                <span>{p.title}</span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                              {p.reviewSnippets.map((snip, sIdx) => (
                                <p key={sIdx} className="text-[11px] text-stone-500">
                                  &ldquo;{snip}&rdquo;
                                </p>
                              ))}
                            </div>
                            <button
                              type="button"
                              onClick={() => setLocationName(p.title)}
                              className="self-start text-[11px] font-semibold text-stone-700 hover:text-emerald-900 underline cursor-pointer"
                            >
                              Use as Landmark Name
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Environmental Photograph Upload */}
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                Environmental Photograph (JPEG, PNG, WebP · Max 5 MB)
              </label>
              <label className="flex flex-col items-center justify-center border border-dashed border-stone-300 rounded-xl p-6 bg-stone-50/60 hover:bg-stone-100/60 transition-colors cursor-pointer">
                <Upload className="w-6 h-6 text-stone-500 mb-2" />
                <span className="text-xs font-medium text-stone-700">
                  {selectedFile
                    ? `${selectedFile.name} (${(selectedFile.size / 1024).toFixed(0)} KB)`
                    : 'Click to upload field photograph for AI visual inspection'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileSelect}
                  className="hidden"
                />
              </label>

              {previewUrl && (
                <div className="mt-3 relative rounded-xl overflow-hidden border border-stone-200 max-h-56">
                  <img
                    src={previewUrl}
                    alt="Uploaded environmental preview"
                    className="w-full h-52 object-cover"
                  />
                </div>
              )}
            </div>

            <div className="pt-3 flex items-center justify-end">
              <button
                type="submit"
                disabled={analyzing}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>
                  {analyzing ? 'Running Step 2 AI Hazard Analysis...' : 'Continue to AI Analysis'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>

          {/* Live Keyword Detection Side Panel */}
          <aside className="lg:col-span-4 bg-white border border-stone-200 rounded-2xl p-6 space-y-5">
            <div>
              <div className="text-xs font-mono text-emerald-800">Live Triage Assistant</div>
              <h2 className="text-base font-bold font-display text-stone-950 mt-0.5">
                Keyword Hazard Detection
              </h2>
              <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                Deterministic linguistic scanner watches your description in real time for known
                environmental hazard indicators.
              </p>
            </div>

            {detectedKeywords.length === 0 ? (
              <div className="p-4 bg-stone-50 border border-stone-200 rounded-xl space-y-2 text-xs text-stone-600">
                <div className="font-medium text-stone-800">
                  Start typing your observation...
                </div>
                <p>Examples of recognized field cues:</p>
                <ul className="space-y-1 text-stone-500">
                  <li>· &ldquo;Smoke&rdquo; → Possible Air Pollution</li>
                  <li>· &ldquo;Plastic dumping&rdquo; → Waste Pollution</li>
                  <li>· &ldquo;Dead fish&rdquo; → Possible Water Pollution</li>
                  <li>· &ldquo;Tree cutting&rdquo; → Vegetation Loss</li>
                  <li>· &ldquo;Water accumulation&rdquo; → Waterlogging</li>
                </ul>
              </div>
            ) : (
              <div className="space-y-3">
                {detectedKeywords.map((kw, i) => (
                  <div
                    key={`${kw.suggestedCategory}-${i}`}
                    className="p-4 bg-emerald-50/60 border border-emerald-200 rounded-xl space-y-2"
                  >
                    <div className="text-xs text-emerald-900 font-medium">
                      Matched cue: &ldquo;{kw.trigger}&rdquo;
                    </div>
                    <p className="text-xs text-stone-700 leading-relaxed">{kw.explanation}</p>
                    {category !== kw.suggestedCategory && (
                      <button
                        type="button"
                        onClick={() => setCategory(kw.suggestedCategory)}
                        className="text-xs font-semibold text-emerald-800 underline cursor-pointer"
                      >
                        Apply category: {kw.suggestedCategory}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="pt-4 border-t border-stone-200 text-xs text-stone-500 leading-relaxed">
              <strong>Note:</strong> Keyword and AI classifications serve as preliminary category
              suggestions—not verified chemical or physical measurements.
            </div>
          </aside>
        </div>
      )}

      {/* STEP 2: AI-ASSISTED ANALYSIS REVIEW */}
      {step === 2 && aiResult && (
        <div className="bg-white border border-stone-200 rounded-2xl p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-stone-200">
            <div>
              <div className="text-xs font-medium text-emerald-800">
                Step 02 · Preliminary Environmental Triage Output
              </div>
              <h2 className="text-2xl font-bold font-display text-stone-950 mt-1">
                Review AI-Assisted Hazard Classification
              </h2>
            </div>
            <div className="text-xs text-stone-600 font-mono">
              Engine:{' '}
              {aiResult.analysisMethod === 'gemini_ai'
                ? 'Google Gemini Multimodal API'
                : 'Explicit Rule-Based Heuristic Fallback'}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="p-5 bg-stone-50 border border-stone-200 rounded-xl space-y-1">
              <div className="text-xs text-stone-500">Suggested Hazard Category</div>
              <div className="text-lg font-bold font-display text-stone-950">
                {aiResult.classifiedCategory}
              </div>
              {aiResult.isReliablyClassified &&
                aiResult.classifiedCategory !== 'Unclassified / Non-Environmental' &&
                aiResult.classifiedCategory !== category && (
                  <button
                    type="button"
                    onClick={() => setCategory(aiResult.classifiedCategory as HazardCategory)}
                    className="text-xs font-semibold text-emerald-800 underline pt-1 cursor-pointer"
                  >
                    Switch my selected category ({category}) to {aiResult.classifiedCategory}
                  </button>
                )}
            </div>

            <div className="p-5 bg-stone-50 border border-stone-200 rounded-xl space-y-1">
              <div className="text-xs text-stone-500">Alignment Confidence</div>
              <div className="text-lg font-bold font-mono tabular-nums text-stone-950">
                {aiResult.confidenceLevel} ({aiResult.confidenceScore}%)
              </div>
              <div className="text-xs text-stone-500">Visual & textual symptom alignment</div>
            </div>

            <div className="p-5 bg-stone-50 border border-stone-200 rounded-xl space-y-1">
              <div className="text-xs text-stone-500">Preliminary Priority Estimate</div>
              <div className="text-lg font-bold text-amber-800">
                {aiResult.preliminaryPriority} Priority
              </div>
              <div className="text-xs text-stone-500">Subject to officer verification</div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-stone-900">
                Observed Indicators & Risk Summary
              </h3>
              <p className="text-sm text-stone-600 leading-relaxed">
                {aiResult.riskAssessmentSummary}
              </p>
              <ul className="space-y-1.5 pt-2 text-xs text-stone-700">
                {aiResult.environmentalIndicators.map((ind, idx) => (
                  <li key={idx}>· {ind}</li>
                ))}
              </ul>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-stone-900">
                Recommended Next Steps
              </h3>
              <ul className="space-y-2 text-xs text-stone-700">
                {aiResult.recommendedActions.map((act, idx) => (
                  <li key={idx} className="p-2.5 bg-stone-50 border border-stone-200 rounded-lg">
                    {idx + 1}. {act}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="p-4 bg-amber-50/70 border border-amber-200 rounded-xl text-xs text-amber-950 leading-relaxed">
            <strong>Scientific Disclaimer:</strong> {aiResult.scientificDisclaimer}
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-stone-700 bg-stone-100 rounded-lg hover:bg-stone-200 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Edit Step 1 Details</span>
            </button>

            <div className="flex items-center gap-3">
              <span className="text-xs text-stone-600">
                Submitting under category: <strong>{category}</strong>
              </span>
              <button
                type="button"
                onClick={handleFinalSubmit}
                disabled={submitting}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60 cursor-pointer"
              >
                <span>{submitting ? 'Saving to Registry...' : 'Submit Official Complaint'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STEP 3: CONFIRMATION & TRACKING */}
      {step === 3 && submittedComplaint && (
        <div className="bg-white border border-stone-200 rounded-2xl p-8 max-w-2xl mx-auto space-y-6">
          <div className="flex items-center gap-3 text-emerald-800">
            <CheckCircle2 className="w-7 h-7 shrink-0" />
            <div>
              <div className="text-xs font-medium">Complaint Persisted in Database</div>
              <h2 className="text-2xl font-bold font-display text-stone-950">
                Environmental Report Registered
              </h2>
            </div>
          </div>

          <div className="p-5 bg-stone-50 border border-stone-200 rounded-xl space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-stone-500">Unique Complaint ID</span>
              <span className="font-mono font-bold text-base text-emerald-900">
                {submittedComplaint.complaintId}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-stone-500">Hazard Category</span>
              <span className="font-medium text-stone-900">{submittedComplaint.category}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-stone-500">Preliminary Priority</span>
              <span className="font-medium text-stone-900">{submittedComplaint.priority}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-stone-500">Location</span>
              <span className="font-medium text-stone-900 text-right">
                {submittedComplaint.locationName}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-stone-500">Coordinates</span>
              <span className="font-mono text-xs text-stone-700">
                {submittedComplaint.coordinates.lat}, {submittedComplaint.coordinates.lng}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('track', submittedComplaint.complaintId)}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 cursor-pointer"
            >
              Track Complaint & Download PDF
            </button>
            <button
              type="button"
              onClick={() => onNavigate('map')}
              className="px-5 py-2.5 text-sm font-medium text-stone-800 bg-stone-100 rounded-lg hover:bg-stone-200 cursor-pointer"
            >
              View on Hazard Map
            </button>
            <button
              type="button"
              onClick={() => {
                setTitle('');
                setDescription('');
                setLocationName('');
                setSelectedFile(null);
                setPreviewUrl('');
                setUploadedImageUrl('');
                setAiResult(null);
                setSubmittedComplaint(null);
                setStep(1);
              }}
              className="px-4 py-2.5 text-sm font-medium text-stone-600 hover:text-stone-900 cursor-pointer"
            >
              Submit Another Report
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
