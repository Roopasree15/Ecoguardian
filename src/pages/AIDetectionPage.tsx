import React, { useEffect, useState } from 'react';
import { Upload, Sparkles, AlertTriangle, History, ArrowRight } from 'lucide-react';
import { apiRequest, fileToBase64, uploadPhotograph } from '../api';
import type { PageCommonProps } from '../api';
import type { AIAnalysisResult } from '../types';
import { VoiceRecorderButton } from '../components/VoiceRecorderButton';

type ResultTab = 'classification' | 'indicators' | 'risk' | 'actions';

export const AIDetectionPage: React.FC<PageCommonProps> = ({ onNavigate }) => {
  const [dragActive, setDragActive] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [analyzing, setAnalyzing] = useState(false);

  const [result, setResult] = useState<AIAnalysisResult | null>(null);
  const [activeTab, setActiveTab] = useState<ResultTab>('classification');
  const [history, setHistory] = useState<AIAnalysisResult[]>([]);

  const loadHistory = () => {
    apiRequest<{ detections: AIAnalysisResult[] }>('/api/ai/history')
      .then((res) => setHistory(res.detections || []))
      .catch(() => {});
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const validateAndSetFile = (selected: File | undefined) => {
    setError('');
    if (!selected) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/jpg'].includes(selected.type)) {
      setError('Invalid file format. Please upload a JPEG, PNG, or WebP photograph.');
      return;
    }
    if (selected.size > 5 * 1024 * 1024) {
      setError(
        `File size (${(selected.size / (1024 * 1024)).toFixed(2)} MB) exceeds the 5.00 MB maximum limit.`
      );
      return;
    }
    setFile(selected);
    setPreviewUrl(URL.createObjectURL(selected));
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    validateAndSetFile(e.dataTransfer.files?.[0]);
  };

  const runImageAnalysis = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!file && !notes.trim()) {
      setError('Please upload an environmental photograph (or enter field observations) first.');
      return;
    }

    setAnalyzing(true);
    try {
      let storedUrl = '';
      let base64 = '';
      if (file) {
        const uploaded = await uploadPhotograph(file);
        storedUrl = uploaded.url;
        base64 = await fileToBase64(file);
      }

      const analysis = await apiRequest<AIAnalysisResult>('/api/ai/analyze', {
        method: 'POST',
        body: JSON.stringify({
          description: notes,
          imageBase64: base64 || undefined,
          imageMimeType: file?.type,
          imageUrl: storedUrl,
          sourceType: 'standalone_lab',
        }),
      });

      setResult(analysis);
      setActiveTab('classification');
      loadHistory();
    } catch (err: any) {
      setError(err.message || 'Environmental image analysis could not be completed.');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-10 space-y-10">
      <div className="border-b border-stone-200 pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-emerald-800">
            AI Environmental Vision & Triage Laboratory
          </div>
          <h1 className="text-3xl font-bold font-display text-stone-950 mt-1">
            Environmental Photograph Hazard Analysis
          </h1>
          <p className="text-sm text-stone-600 mt-1 max-w-2xl">
            Inspect field photographs for visible signs of air plumes, surface water distress,
            solid waste dumping, canopy clearing, or stormwater flooding.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('report')}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <span>File Official Hazard Complaint</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Upload & Preview Column */}
        <form
          onSubmit={runImageAnalysis}
          className="lg:col-span-5 bg-white border border-stone-200 rounded-2xl p-7 space-y-5"
        >
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors ${
              dragActive
                ? 'border-emerald-700 bg-emerald-50/50'
                : 'border-stone-300 bg-stone-50/70 hover:bg-stone-100/60'
            }`}
          >
            <Upload className="w-8 h-8 text-emerald-800 mx-auto mb-3" />
            <div className="text-sm font-semibold text-stone-900">
              Drag and drop an environmental photograph here
            </div>
            <p className="text-xs text-stone-500 mt-1">
              JPEG, PNG, or WebP · Validated up to 5.0 MB
            </p>
            <label className="mt-4 inline-block px-4 py-2 text-xs font-semibold text-stone-800 bg-white border border-stone-300 rounded-lg hover:bg-stone-50 cursor-pointer">
              Browse Image File
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => validateAndSetFile(e.target.files?.[0])}
                className="hidden"
              />
            </label>
          </div>

          {error && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
              {error}
            </div>
          )}

          {previewUrl && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-stone-500">
                <span className="truncate max-w-[240px] font-medium text-stone-700">
                  {file?.name || 'Selected Photograph'}
                </span>
                {file && (
                  <span className="font-mono tabular-nums">
                    {(file.size / 1024).toFixed(1)} KB
                  </span>
                )}
              </div>
              <div className="rounded-xl overflow-hidden border border-stone-200">
                <img
                  src={previewUrl}
                  alt="Environmental analysis preview"
                  className="w-full h-56 object-cover"
                />
              </div>
            </div>
          )}

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label className="block text-xs font-semibold text-stone-700">
                Optional Field Context Notes
              </label>
              <VoiceRecorderButton
                compact
                onTranscribed={(transcript) => {
                  setError('');
                  setNotes((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
                }}
                onError={(msg) => setError(msg)}
              />
            </div>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Add optional context (or click Voice Input to dictate odor, time of day, nearby drain or chimney)..."
              className="w-full px-3.5 py-2.5 text-sm border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
            />
          </div>

          <button
            type="submit"
            disabled={analyzing}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-60 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>{analyzing ? 'Analyzing Environmental Imagery...' : 'Analyze Photograph'}</span>
          </button>

          <p className="text-xs text-stone-500 leading-relaxed">
            Optical analysis identifies visual symptoms only. It never claims to measure chemical
            concentrations, toxicity, or drinking-water potability.
          </p>
        </form>

        {/* 4-Tab Analysis Output Column */}
        <div className="lg:col-span-7 space-y-6">
          {!result ? (
            <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center space-y-3">
              <div className="text-base font-semibold text-stone-900">
                Upload an environmental photograph to view structured triage results
              </div>
              <p className="text-xs text-stone-500 max-w-md mx-auto leading-relaxed">
                Results are organized across Classification, Environmental Indicators, Risk
                Assessment, and Recommended Action Plan tabs, and saved to the detection history
                log.
              </p>
            </div>
          ) : (
            <div className="bg-white border border-stone-200 rounded-2xl p-7 space-y-6">
              {!result.isReliablyClassified && (
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3 text-xs text-amber-950">
                  <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="font-semibold">
                      Image Could Not Be Reliably Classified as an Environmental Hazard
                    </div>
                    <p className="leading-relaxed">
                      The uploaded image or text did not exhibit clear visual environmental hazard
                      markers. Please upload an unobstructed field photograph of the affected site.
                    </p>
                  </div>
                </div>
              )}

              {/* 4 Interactive Result Tabs */}
              <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-100 rounded-lg">
                {(
                  [
                    { id: 'classification', label: '1. Classification' },
                    { id: 'indicators', label: '2. Environmental Indicators' },
                    { id: 'risk', label: '3. Risk Assessment' },
                    { id: 'actions', label: '4. Recommended Action Plan' },
                  ] as Array<{ id: ResultTab; label: string }>
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activeTab === tab.id
                        ? 'bg-white text-emerald-950 shadow-xs'
                        : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {activeTab === 'classification' && (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="p-4 bg-stone-50 border border-stone-200 rounded-xl">
                      <div className="text-xs text-stone-500">Hazard Classification</div>
                      <div className="mt-1 text-base font-bold font-display text-stone-950">
                        {result.classifiedCategory}
                      </div>
                    </div>
                    <div className="p-4 bg-stone-50 border border-stone-200 rounded-xl">
                      <div className="text-xs text-stone-500">Confidence Alignment</div>
                      <div className="mt-1 text-base font-bold font-mono tabular-nums text-stone-950">
                        {result.confidenceLevel} ({result.confidenceScore}%)
                      </div>
                    </div>
                    <div className="p-4 bg-stone-50 border border-stone-200 rounded-xl">
                      <div className="text-xs text-stone-500">Analysis Method</div>
                      <div className="mt-1 text-sm font-semibold text-emerald-900">
                        {result.analysisMethod === 'gemini_ai'
                          ? 'Gemini Multimodal Vision'
                          : 'Rule-Based Fallback'}
                      </div>
                    </div>
                  </div>
                  <p className="text-sm text-stone-700 leading-relaxed">
                    <strong>Possible Environmental Impact:</strong> {result.possibleImpact}
                  </p>
                </div>
              )}

              {activeTab === 'indicators' && (
                <div className="space-y-4">
                  <h3 className="text-sm font-semibold text-stone-900">
                    Observable Visual & Textual Cues
                  </h3>
                  <ul className="space-y-2 text-sm text-stone-700">
                    {result.environmentalIndicators.map((ind, idx) => (
                      <li
                        key={idx}
                        className="p-3 bg-stone-50 border border-stone-200 rounded-lg"
                      >
                        {ind}
                      </li>
                    ))}
                  </ul>
                  <p className="text-xs text-stone-500 leading-relaxed">
                    Visual indicators cannot determine dissolved chemical toxins, bacterial load,
                    water potability, or exact µg/m³ pollutant concentrations without physical
                    instrumentation.
                  </p>
                </div>
              )}

              {activeTab === 'risk' && (
                <div className="space-y-4">
                  <div className="flex items-center gap-3 text-sm">
                    <span className="text-stone-500">Estimated Triage Priority:</span>
                    <strong className="text-amber-800">{result.preliminaryPriority}</strong>
                  </div>
                  <p className="text-sm text-stone-700 leading-relaxed">
                    {result.riskAssessmentSummary}
                  </p>
                  <p className="text-sm text-stone-600 leading-relaxed">
                    {result.possibleImpact}
                  </p>
                </div>
              )}

              {activeTab === 'actions' && (
                <div className="space-y-3">
                  <h3 className="text-sm font-semibold text-stone-900">
                    Recommended Field Verification & Mitigation Steps
                  </h3>
                  <ol className="space-y-2 text-sm text-stone-700">
                    {result.recommendedActions.map((act, idx) => (
                      <li
                        key={idx}
                        className="p-3 bg-stone-50 border border-stone-200 rounded-lg"
                      >
                        <span className="font-mono font-semibold text-emerald-800 mr-2">
                          0{idx + 1}.
                        </span>
                        {act}
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              <div className="pt-4 border-t border-stone-200 text-xs text-stone-500">
                {result.scientificDisclaimer}
              </div>
            </div>
          )}

          {/* MongoDB Detection History */}
          <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History className="w-4 h-4 text-emerald-800" />
                <h2 className="text-base font-bold font-display text-stone-950">
                  Recent AI Detection History (Database Log)
                </h2>
              </div>
              <span className="text-xs font-mono tabular-nums text-stone-500">
                {history.length} records
              </span>
            </div>

            {history.length === 0 ? (
              <p className="text-xs text-stone-500">
                No standalone image detections recorded yet. Upload an image above to create your
                first record.
              </p>
            ) : (
              <div className="divide-y divide-stone-200 max-h-72 overflow-y-auto">
                {history.map((item, idx) => (
                  <button
                    key={item.detectionId || idx}
                    type="button"
                    onClick={() => {
                      setResult(item);
                      setActiveTab('classification');
                    }}
                    className="w-full text-left py-3 px-2 hover:bg-stone-50 transition-colors flex items-center justify-between gap-4 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-stone-900 truncate">
                        {item.classifiedCategory} · {item.preliminaryPriority} Priority
                      </div>
                      <div className="text-xs text-stone-500 truncate">
                        {item.detectionId} ·{' '}
                        {item.analysisMethod === 'gemini_ai' ? 'Gemini AI' : 'Rule Fallback'} ·{' '}
                        {item.createdAt ? new Date(item.createdAt).toLocaleString() : ''}
                      </div>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-emerald-800 shrink-0">
                      {item.confidenceScore}%
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
