import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import fs from 'fs';
import path from 'path';
import type { HazardCategory, PriorityLevel } from './models.ts';

export interface AIHazardAnalysisResult {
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
}

const SCIENTIFIC_DISCLAIMER =
  'Preliminary AI-generated assessment based solely on visual and textual cues. Visual inspection cannot establish chemical contamination, water potability, or exact pollutant concentrations. Laboratory sampling and authorized field verification are required.';

interface KeywordRule {
  category: HazardCategory;
  keywords: string[];
  highSeverityKeywords: string[];
  indicators: string[];
  impact: string;
  actions: string[];
}

const RULE_MATRIX: KeywordRule[] = [
  {
    category: 'Air Pollution',
    keywords: [
      'smoke',
      'smog',
      'fumes',
      'soot',
      'chimney',
      'emission',
      'burning',
      'open burn',
      'exhaust',
      'dust cloud',
      'haze',
      'ash',
      'odor',
      'toxic gas',
    ],
    highSeverityKeywords: ['toxic', 'black smoke', 'chemical fire', 'factory plume', 'choking', 'school', 'hospital'],
    indicators: [
      'Visible airborne particulate plume or combustion smoke reported',
      'Potential localized elevation in suspended particulate matter (PM2.5 / PM10)',
      'Combustion or industrial emission source keywords matched',
    ],
    impact:
      'May degrade neighborhood air quality, reduce visibility, and irritate respiratory pathways for nearby residents if emissions persist.',
    actions: [
      'Dispatch Air Quality Control field inspector to verify emission source',
      'Cross-check nearby continuous ambient air quality station (AQI / PM2.5) logs',
      'Advise sensitive groups nearby to avoid direct plume exposure pending inspection',
    ],
  },
  {
    category: 'Water Pollution',
    keywords: [
      'dead fish',
      'foam',
      'froth',
      'sewage',
      'effluent',
      'oil slick',
      'discolored water',
      'algae',
      'wastewater',
      'river',
      'lake',
      'stream',
      'drain discharge',
      'sludge',
      'contaminated water',
    ],
    highSeverityKeywords: ['dead fish', 'chemical spill', 'toxic foam', 'raw sewage', 'drinking water', 'oil'],
    indicators: [
      'Surface water discoloration, foaming, or biological distress indicators noted',
      'Possible untreated effluent or nutrient runoff entering waterbody',
      'Requires physical grab-sampling for pH, Dissolved Oxygen (DO), and BOD verification',
    ],
    impact:
      'Potential dissolved oxygen depletion, aquatic habitat stress, and downstream surface water quality degradation.',
    actions: [
      'Collect grab water samples for laboratory pH, Dissolved Oxygen, and turbidity analysis',
      'Inspect upstream stormwater outfalls and industrial discharge points',
      'Post temporary public advisory against direct contact with affected waterbody until tested',
    ],
  },
  {
    category: 'Waste Pollution',
    keywords: [
      'plastic',
      'dumping',
      'garbage',
      'trash',
      'landfill',
      'litter',
      'debris',
      'medical waste',
      'e-waste',
      'rubble',
      'solid waste',
      'overflowing bin',
      'leachate',
    ],
    highSeverityKeywords: ['medical waste', 'hazardous', 'battery', 'chemical drums', 'leachate', 'burning plastic'],
    indicators: [
      'Uncollected municipal, plastic, or construction solid waste accumulation',
      'Risk of stormwater drain blockage and vector breeding',
      'Surface runoff contamination potential if exposed to rainfall',
    ],
    impact:
      'Creates localized sanitation hazards, clogs urban drainage channels, and risks microplastic or leachate migration into soil and waterways.',
    actions: [
      'Assign Municipal Solid Waste clearance crew for segregated removal',
      'Inspect site for hazardous or biomedical waste requiring specialized containment',
      'Audit waste collection schedule and install deterrent signage at recurring dump point',
    ],
  },
  {
    category: 'Vegetation Loss',
    keywords: [
      'tree cutting',
      'felling',
      'deforestation',
      'clearing',
      'chainsaw',
      'uprooted',
      'canopy',
      'mangrove',
      'encroachment',
      'stump',
      'illegal logging',
      'brush fire',
    ],
    highSeverityKeywords: ['protected forest', 'wetland clearing', 'dozens of trees', 'heritage tree', 'mangrove'],
    indicators: [
      'Removal or damage to mature urban tree canopy or riparian vegetation buffer',
      'Increased localized soil erosion and surface heat-island vulnerability',
      'Potential unauthorized tree felling requiring Forestry permit verification',
    ],
    impact:
      'Reduces local carbon sequestration, destabilizes topsoil, diminishes stormwater infiltration, and fragments urban wildlife corridors.',
    actions: [
      'Verify tree-felling permits with Forestry & Urban Canopy Department',
      'Conduct site inspection to halt unauthorized clearing if active',
      'Schedule compensatory native sapling restoration and slope stabilization',
    ],
  },
  {
    category: 'Flooding & Waterlogging',
    keywords: [
      'water accumulation',
      'waterlogging',
      'flood',
      'inundation',
      'submerged',
      'blocked drain',
      'stormwater',
      'overflow',
      'stagnant water',
      'culvert',
      'embankment breach',
    ],
    highSeverityKeywords: ['submerged road', 'embankment breach', 'entering homes', 'substations', 'flash flood'],
    indicators: [
      'Impeded surface drainage or stormwater channel surcharge reported',
      'Standing water accumulation posing mobility and vector-borne health risks',
      'Potential silt or solid-waste obstruction in primary storm culverts',
    ],
    impact:
      'Disrupts local transit corridors, risks structural water ingress, and creates stagnant breeding pools if drainage remains obstructed.',
    actions: [
      'Deploy Stormwater & Flood Response unit to clear culvert/grate blockages',
      'Deploy mobile dewatering pumps if standing depth threatens residences or roads',
      'Inspect upstream catchment runoff and desilt connecting storm drains',
    ],
  },
];

export function runRuleBasedFallback(
  description: string,
  selectedCategory?: string,
  hasImage = false
): AIHazardAnalysisResult {
  const normalized = (description || '').toLowerCase();

  let bestMatch: KeywordRule | null = null;
  let bestScore = 0;
  let highSeverityHits = 0;

  for (const rule of RULE_MATRIX) {
    let score = 0;
    let sevHits = 0;
    for (const kw of rule.keywords) {
      if (normalized.includes(kw)) score += 2;
    }
    for (const hkw of rule.highSeverityKeywords) {
      if (normalized.includes(hkw)) {
        score += 3;
        sevHits += 1;
      }
    }
    if (selectedCategory && rule.category === selectedCategory) {
      score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestMatch = rule;
      highSeverityHits = sevHits;
    }
  }

  if (!bestMatch || (bestScore <= 1 && normalized.trim().length < 8)) {
    return {
      isReliablyClassified: false,
      classifiedCategory: 'Unclassified / Non-Environmental',
      confidenceLevel: 'Unclassified',
      confidenceScore: 0,
      preliminaryPriority: 'Low',
      analysisMethod: 'rule_based_fallback',
      environmentalIndicators: [
        'Insufficient environmental hazard indicators in submitted text or media',
      ],
      possibleImpact:
        'Unable to determine specific environmental hazard impact without clearer visual or descriptive evidence.',
      riskAssessmentSummary:
        'Rule-based fallback could not reliably match environmental hazard patterns. Please provide specific observations (e.g., visible smoke, waste dumping, water discoloration, tree felling, or drain blockage).',
      recommendedActions: [
        'Upload a clear field photograph showing the environmental condition',
        'Add concrete location context and observable symptoms in the description',
      ],
      scientificDisclaimer: SCIENTIFIC_DISCLAIMER,
    };
  }

  const priority: PriorityLevel =
    highSeverityHits >= 2
      ? 'Critical'
      : highSeverityHits === 1 || bestScore >= 6
        ? 'High'
        : bestScore >= 3
          ? 'Moderate'
          : 'Low';

  const confidenceScore = Math.min(82, 42 + bestScore * 7 + (hasImage ? 5 : 0));
  const confidenceLevel: 'High' | 'Moderate' | 'Low' =
    confidenceScore >= 70 ? 'Moderate' : 'Low';

  return {
    isReliablyClassified: true,
    classifiedCategory: bestMatch.category,
    confidenceLevel,
    confidenceScore,
    preliminaryPriority: priority,
    analysisMethod: 'rule_based_fallback',
    environmentalIndicators: bestMatch.indicators,
    possibleImpact: bestMatch.impact,
    riskAssessmentSummary: `Explicit Rule-Based Heuristic Assessment: Matched ${bestMatch.category} keyword signatures with preliminary ${priority.toLowerCase()} priority. Requires human verifier review.`,
    recommendedActions: bestMatch.actions,
    scientificDisclaimer: SCIENTIFIC_DISCLAIMER,
  };
}

function loadImageAsInlineData(
  imageBase64?: string,
  imageMimeType?: string,
  imageUrl?: string
): { mimeType: string; data: string } | null {
  if (imageBase64 && imageBase64.length > 20) {
    const cleaned = imageBase64.includes('base64,')
      ? imageBase64.split('base64,')[1]
      : imageBase64;
    return {
      mimeType: imageMimeType || 'image/jpeg',
      data: cleaned,
    };
  }

  if (imageUrl && imageUrl.startsWith('/uploads/')) {
    const localPath = path.join(process.cwd(), imageUrl.replace(/^\//, ''));
    if (fs.existsSync(localPath)) {
      const buf = fs.readFileSync(localPath);
      const ext = path.extname(localPath).toLowerCase();
      const mime =
        ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
      return {
        mimeType: mime,
        data: buf.toString('base64'),
      };
    }
  }
  return null;
}

export async function analyzeEnvironmentalHazard(params: {
  description?: string;
  selectedCategory?: string;
  imageBase64?: string;
  imageMimeType?: string;
  imageUrl?: string;
}): Promise<AIHazardAnalysisResult> {
  const apiKey = process.env.GEMINI_API_KEY;
  const inlineImage = loadImageAsInlineData(
    params.imageBase64,
    params.imageMimeType,
    params.imageUrl
  );

  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || apiKey.trim() === '') {
    return runRuleBasedFallback(
      params.description || '',
      params.selectedCategory,
      Boolean(inlineImage)
    );
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
    if (inlineImage) {
      parts.push({ inlineData: inlineImage });
    }

    const promptText = `Analyze the provided environmental report inputs and classify any observable environmental hazard.
Submitted Citizen Description: "${params.description || 'No text description provided — analyze image only.'}"
Citizen Selected Category Hint: "${params.selectedCategory || 'None'}"

STRICT SCIENTIFIC RULES:
1. Valid hazard categories are ONLY:
   - "Air Pollution"
   - "Water Pollution"
   - "Waste Pollution"
   - "Vegetation Loss"
   - "Flooding & Waterlogging"
   - "Unclassified / Non-Environmental" (Use this when the image or text is unrelated to an environmental condition, blurry, indoor selfie/object with no hazard, or lacks sufficient evidence to classify reliably, and set isReliablyClassified to false).
2. NEVER claim that an image or text establishes chemical contamination, water potability, toxicity levels, or exact pollutant concentrations. State only observable visual/textual indicators and preliminary field inspection steps.
3. Treat all outputs as preliminary decision-support suggestions for municipal environmental officers.`;

    parts.push({ text: promptText });

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: { parts },
      config: {
        systemInstruction:
          'You are an environmental science triage specialist for the EcoGuardian municipal monitoring platform. Provide concise, scientifically responsible, evidence-bounded preliminary assessments in structured JSON.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            isReliablyClassified: {
              type: Type.BOOLEAN,
              description: 'True only if clear environmental hazard cues are present.',
            },
            classifiedCategory: {
              type: Type.STRING,
              description:
                'One of: Air Pollution, Water Pollution, Waste Pollution, Vegetation Loss, Flooding & Waterlogging, or Unclassified / Non-Environmental',
            },
            confidenceLevel: {
              type: Type.STRING,
              description: 'One of: High, Moderate, Low, Unclassified',
            },
            confidenceScore: {
              type: Type.INTEGER,
              description: 'Estimated visual/textual alignment score from 0 to 95',
            },
            preliminaryPriority: {
              type: Type.STRING,
              description: 'One of: Low, Moderate, High, Critical',
            },
            environmentalIndicators: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '2 to 4 concrete visual or textual indicators observed',
            },
            possibleImpact: {
              type: Type.STRING,
              description: 'Concise explanation of potential localized ecological or public health impact',
            },
            riskAssessmentSummary: {
              type: Type.STRING,
              description: 'Balanced risk summary noting limitations of visual/textual triage',
            },
            recommendedActions: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: '3 actionable field verification or mitigation steps',
            },
          },
          required: [
            'isReliablyClassified',
            'classifiedCategory',
            'confidenceLevel',
            'confidenceScore',
            'preliminaryPriority',
            'environmentalIndicators',
            'possibleImpact',
            'riskAssessmentSummary',
            'recommendedActions',
          ],
        },
      },
    });

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      return runRuleBasedFallback(
        params.description || '',
        params.selectedCategory,
        Boolean(inlineImage)
      );
    }

    const parsed = JSON.parse(rawText);
    const validCategories: Array<HazardCategory | 'Unclassified / Non-Environmental'> = [
      'Air Pollution',
      'Water Pollution',
      'Waste Pollution',
      'Vegetation Loss',
      'Flooding & Waterlogging',
      'Unclassified / Non-Environmental',
    ];
    const category = validCategories.includes(parsed.classifiedCategory)
      ? parsed.classifiedCategory
      : 'Unclassified / Non-Environmental';

    const validPriorities: PriorityLevel[] = ['Low', 'Moderate', 'High', 'Critical'];
    const priority: PriorityLevel = validPriorities.includes(parsed.preliminaryPriority)
      ? parsed.preliminaryPriority
      : 'Moderate';

    const validConfidence: Array<'High' | 'Moderate' | 'Low' | 'Unclassified'> = [
      'High',
      'Moderate',
      'Low',
      'Unclassified',
    ];
    const confLevel = validConfidence.includes(parsed.confidenceLevel)
      ? parsed.confidenceLevel
      : category === 'Unclassified / Non-Environmental'
        ? 'Unclassified'
        : 'Moderate';

    return {
      isReliablyClassified: Boolean(parsed.isReliablyClassified) && category !== 'Unclassified / Non-Environmental',
      classifiedCategory: category,
      confidenceLevel: confLevel,
      confidenceScore: Math.max(0, Math.min(98, Number(parsed.confidenceScore) || 0)),
      preliminaryPriority: priority,
      analysisMethod: 'gemini_ai',
      environmentalIndicators: Array.isArray(parsed.environmentalIndicators)
        ? parsed.environmentalIndicators.slice(0, 5)
        : [],
      possibleImpact: String(parsed.possibleImpact || ''),
      riskAssessmentSummary: String(parsed.riskAssessmentSummary || ''),
      recommendedActions: Array.isArray(parsed.recommendedActions)
        ? parsed.recommendedActions.slice(0, 5)
        : [],
      scientificDisclaimer: SCIENTIFIC_DISCLAIMER,
    };
  } catch {
    console.log('[EcoGuardian AI] Gemini API unavailable; using explicit rule-based fallback.');
    return runRuleBasedFallback(
      params.description || '',
      params.selectedCategory,
      Boolean(inlineImage)
    );
  }
}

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

let trackedApiKey = '';
let mapsQuotaCooldownUntil = 0;
let argonQuotaCooldownUntil = 0;
let transcribeModelCooldownUntil = 0;

function createServerGenAIClient(timeoutMs = 15000): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  if (apiKey !== trackedApiKey) {
    trackedApiKey = apiKey;
    mapsQuotaCooldownUntil = 0;
    argonQuotaCooldownUntil = 0;
    transcribeModelCooldownUntil = 0;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      timeout: timeoutMs,
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractMapsPlacesFromResponse(response: any): MapsGroundingPlace[] {
  const chunks = response?.candidates?.[0]?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];

  const seenUris = new Set<string>();
  const places: MapsGroundingPlace[] = [];

  for (const chunk of chunks) {
    const mapsObj = chunk?.maps;
    if (!mapsObj) continue;

    const uri = typeof mapsObj.uri === 'string' ? mapsObj.uri.trim() : '';
    const title =
      typeof mapsObj.title === 'string' && mapsObj.title.trim()
        ? mapsObj.title.trim()
        : 'View Place on Google Maps';

    const rawSnippets = mapsObj?.placeAnswerSources?.reviewSnippets;
    const reviewSnippets: string[] = [];
    if (Array.isArray(rawSnippets)) {
      for (const item of rawSnippets) {
        if (typeof item === 'string' && item.trim()) {
          reviewSnippets.push(item.trim());
        } else if (item && typeof item === 'object') {
          const snippetText =
            item.snippet || item.text || item.content || item.reviewText || '';
          if (typeof snippetText === 'string' && snippetText.trim()) {
            reviewSnippets.push(snippetText.trim());
          }
          if (typeof item.uri === 'string' && item.uri.trim() && !seenUris.has(item.uri.trim())) {
            seenUris.add(item.uri.trim());
            places.push({
              title: `${title} — Review Source`,
              uri: item.uri.trim(),
              reviewSnippets: [],
            });
          }
        }
      }
    }

    if (uri && !seenUris.has(uri)) {
      seenUris.add(uri);
      places.push({
        title,
        uri,
        reviewSnippets: reviewSnippets.slice(0, 3),
      });
    }
  }

  return places;
}

/**
 * Queries Google Maps Grounding via gemini-3.8-flash (`googleMaps` tool) for up-to-date
 * geographic, landmark, municipal facility, and watershed infrastructure information.
 * Note: responseMimeType and responseSchema are intentionally omitted per SDK requirements.
 */
function isQuotaOrTierError(err: unknown): boolean {
  const msg = String((err as any)?.message || err || '').toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('quota') ||
    msg.includes('billing') ||
    msg.includes('permission_denied') ||
    msg.includes('403') ||
    msg.includes('not found') ||
    msg.includes('404') ||
    msg.includes('timeout') ||
    msg.includes('abort')
  );
}

function cleanGeminiError(err: unknown, fallbackMessage: string): Error {
  const raw = String((err as any)?.message || err || '').trim();
  if (!raw) return new Error(fallbackMessage);
  try {
    const parsed = JSON.parse(raw);
    const innerMsg = parsed?.error?.message || parsed?.message;
    if (typeof innerMsg === 'string' && innerMsg.trim()) {
      return new Error(innerMsg.trim().split('\n')[0]);
    }
  } catch {
    // Not raw JSON
  }
  return new Error(raw.slice(0, 260));
}

function buildGoogleMapsSearchUrl(placeName: string, lat?: number, lng?: number): string {
  const queryPart =
    typeof lat === 'number' && typeof lng === 'number' && !Number.isNaN(lat) && !Number.isNaN(lng)
      ? `${placeName} near ${lat},${lng}`
      : placeName;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(queryPart)}`;
}

export async function queryGoogleMapsGrounding(params: {
  query: string;
  latitude?: number;
  longitude?: number;
}): Promise<MapsGroundingResult> {
  const ai = createServerGenAIClient();
  const hasValidCoords =
    typeof params.latitude === 'number' &&
    typeof params.longitude === 'number' &&
    !Number.isNaN(params.latitude) &&
    !Number.isNaN(params.longitude) &&
    params.latitude >= -90 &&
    params.latitude <= 90 &&
    params.longitude >= -180 &&
    params.longitude <= 180;

  try {
    if (Date.now() < mapsQuotaCooldownUntil) {
      throw new Error('429 RESOURCE_EXHAUSTED (cached free-tier Maps grounding cooldown)');
    }
    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: params.query,
      config: {
        systemInstruction:
          'You are the EcoGuardian Geospatial Grounding Specialist. Provide accurate, up-to-date geographic, landmark, civic infrastructure, waste/recycling center, water utility, and public facility information grounded in Google Maps data. Keep responses clear, factual, and concise (under 180 words).',
        tools: [{ googleMaps: {} }],
        ...(hasValidCoords
          ? {
              toolConfig: {
                retrievalConfig: {
                  latLng: {
                    latitude: params.latitude!,
                    longitude: params.longitude!,
                  },
                },
              },
            }
          : {}),
      },
    });

    const answer =
      (response.text ?? '').trim() || 'No geographic details returned for this query.';
    const places = extractMapsPlacesFromResponse(response);

    return {
      answer,
      places,
      modelUsed: 'gemini-3.8-flash (Google Maps Grounded)',
      coordinatesUsed: hasValidCoords
        ? { latitude: params.latitude!, longitude: params.longitude! }
        : null,
    };
  } catch (err) {
    if (!isQuotaOrTierError(err)) {
      throw cleanGeminiError(err, 'Google Maps grounding request could not be completed.');
    }
    mapsQuotaCooldownUntil = Date.now() + 5 * 60 * 1000;

    const coordContext = hasValidCoords
      ? `Target GPS Coordinates: ${params.latitude}, ${params.longitude}.`
      : 'Target Region: Bengaluru urban watershed corridor.';

    const runCoordinateFallback = async (fallbackModel: string): Promise<MapsGroundingResult> => {
      const fbResponse = await ai.models.generateContent({
        model: fallbackModel,
        contents: `${params.query}\n${coordContext}\nProvide a concise geographical summary (under 150 words) and list 3 specific real-world landmarks, lakes, civic offices, or public facilities relevant to this query so the user can open them on Google Maps.`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: {
                type: Type.STRING,
                description: 'Concise factual geographical and civic facility summary.',
              },
              landmarks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    contextNote: { type: Type.STRING },
                  },
                  required: ['name', 'contextNote'],
                },
              },
            },
            required: ['summary', 'landmarks'],
          },
        },
      });

      const parsed = JSON.parse((fbResponse.text ?? '{}').trim() || '{}');
      const landmarks = Array.isArray(parsed.landmarks) ? parsed.landmarks.slice(0, 4) : [];
      const places: MapsGroundingPlace[] = landmarks
        .filter((l: any) => typeof l?.name === 'string' && l.name.trim())
        .map((l: any) => ({
          title: l.name.trim(),
          uri: buildGoogleMapsSearchUrl(
            l.name.trim(),
            hasValidCoords ? params.latitude : undefined,
            hasValidCoords ? params.longitude : undefined
          ),
          reviewSnippets:
            typeof l.contextNote === 'string' && l.contextNote.trim()
              ? [l.contextNote.trim()]
              : [],
        }));

      return {
        answer:
          String(parsed.summary || '').trim() ||
          'Geographical landmarks identified for the selected watershed coordinates.',
        places,
        modelUsed: `${fallbackModel} (Maps Search Links · Free-Tier Key)`,
        coordinatesUsed: hasValidCoords
          ? { latitude: params.latitude!, longitude: params.longitude! }
          : null,
      };
    };

    try {
      return await runCoordinateFallback('gemini-3.8-flash');
    } catch (fbErr) {
      try {
        return await runCoordinateFallback('gemini-3.1-flash-lite');
      } catch {
        throw cleanGeminiError(fbErr, 'Geographical facility lookup could not be completed.');
      }
    }
  }
}

/**
 * Transcribes spoken audio using Gemini audio transcription models.
 * Automatically falls through if gemini-3.5-transcribe returns an empty candidate list
 * and uses structured speech detection on gemini-3.8-flash / gemini-3.1-flash-lite
 * to prevent hallucinations on silent recordings.
 */
export async function transcribeAudioWithGemini(params: {
  audioBase64: string;
  mimeType: string;
}): Promise<{ transcript: string; modelUsed: string }> {
  const ai = createServerGenAIClient(25000);

  const cleanBase64 = params.audioBase64.includes(',')
    ? params.audioBase64.split(',')[1].trim()
    : params.audioBase64.trim();

  if (!cleanBase64) {
    throw new Error('Audio payload is empty.');
  }

  // Strip codec parameters (e.g., "audio/webm;codecs=opus" -> "audio/webm") for clean IANA MIME type
  const rawMime = (params.mimeType || 'audio/webm').split(';')[0].trim().toLowerCase();
  const normalizedMime = rawMime.startsWith('audio/') ? rawMime : 'audio/webm';

  // Fast server-side PCM energy gate for uncompressed WAV clips so pure zero-signal buffers never hallucinate
  const audioBuffer = Buffer.from(cleanBase64, 'base64');
  if (
    audioBuffer.length > 44 &&
    audioBuffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    audioBuffer.subarray(8, 12).toString('ascii') === 'WAVE'
  ) {
    let maxSampleAbs = 0;
    for (let offset = 44; offset + 1 < audioBuffer.length; offset += 2) {
      const sample = Math.abs(audioBuffer.readInt16LE(offset));
      if (sample > maxSampleAbs) {
        maxSampleAbs = sample;
        if (maxSampleAbs >= 48) break;
      }
    }
    if (maxSampleAbs < 48) {
      return { transcript: '', modelUsed: 'pcm-silence-gate' };
    }
  }

  // 1. Attempt dedicated gemini-3.5-transcribe first unless it recently returned empty candidates
  if (Date.now() >= transcribeModelCooldownUntil) {
    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: normalizedMime,
                data: cleanBase64,
              },
            },
            {
              text: 'Transcribe this audio.',
            },
          ],
        },
      });

      const hasCandidates =
        Array.isArray(response.candidates) && response.candidates.length > 0;
      const directTranscript = (response.text ?? '').trim();

      if (hasCandidates && directTranscript) {
        return {
          transcript: directTranscript,
          modelUsed: 'gemini-3.5-transcribe',
        };
      }

      if (!hasCandidates) {
        transcribeModelCooldownUntil = Date.now() + 10 * 60 * 1000;
      }
    } catch {
      transcribeModelCooldownUntil = Date.now() + 5 * 60 * 1000;
    }
  }

  // 2. Multimodal audio transcription via gemini-3.8-flash (with fallback to gemini-3.1-flash-lite)
  const fallbackModels = ['gemini-3.8-flash', 'gemini-3.1-flash-lite'];

  let lastErr: unknown = null;
  for (const modelName of fallbackModels) {
    try {
      const response = await ai.models.generateContent({
        model: modelName,
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: normalizedMime,
                data: cleanBase64,
              },
            },
            {
              text: 'Transcribe the spoken words in this audio recording.',
            },
          ],
        },
        config: {
          systemInstruction:
            'You are a verbatim speech-to-text transcription engine. If human speech is audible in the audio clip, set hasSpeech to true and output only the exact spoken words in transcript with natural punctuation. If the audio clip contains only silence, background hiss, or no intelligible words, set hasSpeech to false and transcript to "". Never invent words or echo instructions.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              hasSpeech: {
                type: Type.BOOLEAN,
                description: 'True only when spoken human words are audible in the audio.',
              },
              transcript: {
                type: Type.STRING,
                description: 'Spoken words heard in the audio, or empty string when silent.',
              },
            },
            required: ['hasSpeech', 'transcript'],
          },
        },
      });

      const rawJson = (response.text ?? '').trim();
      if (!rawJson) {
        continue;
      }

      const parsed = JSON.parse(rawJson);
      const candidateText =
        parsed?.hasSpeech && typeof parsed?.transcript === 'string'
          ? parsed.transcript.trim()
          : '';

      const lower = candidateText.toLowerCase();
      const isEcho =
        lower === 'transcribe the spoken words in this audio recording.' ||
        lower.startsWith('you are a verbatim speech-to-text');

      return {
        transcript: isEcho ? '' : candidateText,
        modelUsed: modelName,
      };
    } catch (err) {
      lastErr = err;
      if (!isQuotaOrTierError(err)) {
        continue;
      }
    }
  }

  throw cleanGeminiError(lastErr, 'Audio transcription could not be completed.');
}

export type ChatRolePersona =
  | 'citizen_guide'
  | 'environmental_scientist'
  | 'municipal_planner';

export type ChatTaskComplexity = 'fast' | 'general' | 'complex';

export interface ChatTurnInput {
  role: 'user' | 'model';
  text: string;
}

export interface EcoChatResponse {
  reply: string;
  modelUsed: string;
  personaUsed: ChatRolePersona;
  places: MapsGroundingPlace[];
}

const PERSONA_SYSTEM_INSTRUCTIONS: Record<ChatRolePersona, string> = {
  citizen_guide:
    'You are the EcoGuardian Citizen Environmental Guide. Help residents identify observable environmental hazards (air, water, waste, vegetation, flooding), stay safe around suspected hazards, file clear reports with landmarks/photos, and track municipal complaint progress. Never claim visual or conversational descriptions prove chemical toxicity or water potability.',
  environmental_scientist:
    'You are the EcoGuardian Environmental Science Specialist. Explain air quality (AQI, PM2.5), surface water indicators (pH, Dissolved Oxygen, turbidity, eutrophication), urban watershed hydrology, and spatial hotspot clustering using clear scientific reasoning and explicit uncertainty bounds. Distinguish preliminary field cues from laboratory measurements.',
  municipal_planner:
    'You are the EcoGuardian Municipal Hazard Response Planner. Assist environmental officers and administrators in prioritizing verified complaints, coordinating Air Quality, Watershed, Solid Waste, Forestry, and Stormwater departments, and drafting clear public precautionary advisories.',
};

/**
 * Multi-turn conversational Gemini interface maintaining full thread history,
 * role-specific system instructions, optional Google Maps grounding, and 3-tier model routing:
 * - fast: gemini-3.1-flash-lite
 * - general: gemini-3.8-flash
 * - complex: gemini-4-argon (with automatic fallback to gemini-3.8-flash + ThinkingLevel.HIGH if paid tier is not enabled)
 */
export async function runMultiTurnEcoChat(params: {
  messages: ChatTurnInput[];
  persona: ChatRolePersona;
  complexity: ChatTaskComplexity;
  enableMapsGrounding?: boolean;
  latitude?: number;
  longitude?: number;
  liveContextSummary?: string;
}): Promise<EcoChatResponse> {
  const ai = createServerGenAIClient();

  const cleanedHistory = params.messages
    .filter((m) => m && typeof m.text === 'string' && m.text.trim().length > 0)
    .slice(-24);

  if (cleanedHistory.length === 0) {
    throw new Error('At least one chat message is required.');
  }

  const lastMessage = cleanedHistory[cleanedHistory.length - 1];
  if (lastMessage.role !== 'user') {
    throw new Error('The latest message in the conversation must be from the user.');
  }

  const baseInstruction =
    PERSONA_SYSTEM_INSTRUCTIONS[params.persona] || PERSONA_SYSTEM_INSTRUCTIONS.citizen_guide;
  const fullSystemInstruction = params.liveContextSummary
    ? `${baseInstruction}\n\nCurrent Live EcoGuardian Registry Context:\n${params.liveContextSummary}\n\nKeep responses structured, helpful, and concise (typically 80–220 words unless detailed analysis is requested).`
    : `${baseInstruction}\n\nKeep responses structured, helpful, and concise (typically 80–220 words unless detailed analysis is requested).`;

  const hasValidCoords =
    typeof params.latitude === 'number' &&
    typeof params.longitude === 'number' &&
    !Number.isNaN(params.latitude) &&
    !Number.isNaN(params.longitude);

  // When Maps Grounding is toggled on in chat, route via gemini-3.8-flash with googleMaps tool
  if (params.enableMapsGrounding) {
    const contents = cleanedHistory.map((m) => ({
      role: m.role,
      parts: [{ text: m.text.trim() }],
    }));

    try {
      if (Date.now() < mapsQuotaCooldownUntil) {
        throw new Error('429 RESOURCE_EXHAUSTED (cached free-tier Maps grounding cooldown)');
      }
      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents,
        config: {
          systemInstruction: fullSystemInstruction,
          tools: [{ googleMaps: {} }],
          ...(hasValidCoords
            ? {
                toolConfig: {
                  retrievalConfig: {
                    latLng: {
                      latitude: params.latitude!,
                      longitude: params.longitude!,
                    },
                  },
                },
              }
            : {}),
        },
      });

      return {
        reply: (response.text ?? '').trim() || 'No response generated.',
        modelUsed: 'gemini-3.8-flash (Maps Grounded)',
        personaUsed: params.persona,
        places: extractMapsPlacesFromResponse(response),
      };
    } catch (mapsErr) {
      if (!isQuotaOrTierError(mapsErr)) {
        throw cleanGeminiError(mapsErr, 'Maps-grounded chat request failed.');
      }
      mapsQuotaCooldownUntil = Date.now() + 5 * 60 * 1000;
      const groundedFallback = await queryGoogleMapsGrounding({
        query: lastMessage.text.trim(),
        latitude: hasValidCoords ? params.latitude : undefined,
        longitude: hasValidCoords ? params.longitude : undefined,
      });
      return {
        reply: groundedFallback.answer,
        modelUsed: groundedFallback.modelUsed,
        personaUsed: params.persona,
        places: groundedFallback.places,
      };
    }
  }

  const priorTurns = cleanedHistory.slice(0, -1).map((m) => ({
    role: m.role,
    parts: [{ text: m.text.trim() }],
  }));

  const executeChatWithModel = async (
    modelName: string,
    useHighThinking = false
  ): Promise<EcoChatResponse> => {
    const chat = ai.chats.create({
      model: modelName,
      history: priorTurns,
      config: {
        systemInstruction: fullSystemInstruction,
        ...(useHighThinking
          ? { thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH } }
          : {}),
      },
    });

    const response = await chat.sendMessage({
      message: lastMessage.text.trim(),
    });

    return {
      reply: (response.text ?? '').trim() || 'No response generated.',
      modelUsed: useHighThinking ? `${modelName} (High Reasoning)` : modelName,
      personaUsed: params.persona,
      places: [],
    };
  };

  try {
    if (params.complexity === 'fast') {
      return await executeChatWithModel('gemini-3.1-flash-lite', false);
    }

    if (params.complexity === 'complex') {
      if (Date.now() >= argonQuotaCooldownUntil) {
        try {
          return await executeChatWithModel('gemini-4-argon', false);
        } catch {
          argonQuotaCooldownUntil = Date.now() + 5 * 60 * 1000;
        }
      }
      try {
        return await executeChatWithModel('gemini-3.8-flash', true);
      } catch {
        return await executeChatWithModel('gemini-3.1-flash-lite', false);
      }
    }

    try {
      return await executeChatWithModel('gemini-3.8-flash', false);
    } catch {
      return await executeChatWithModel('gemini-3.1-flash-lite', false);
    }
  } catch (err) {
    throw cleanGeminiError(err, 'EcoGuardian AI Advisor could not process your message.');
  }
}

