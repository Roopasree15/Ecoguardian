import React, { useEffect, useRef, useState } from 'react';
import {
  Send,
  Trash2,
  MapPin,
  LocateFixed,
  ExternalLink,
  MessageSquare,
  X,
  Maximize2,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { apiRequest } from '../api';
import type { NavigateFn } from '../api';
import type {
  AuthUser,
  ChatMessageItem,
  ChatRolePersona,
  ChatTaskComplexity,
  MapsGroundingPlace,
} from '../types';
import { VoiceRecorderButton } from '../components/VoiceRecorderButton';

export interface SharedAdvisorProps {
  user: AuthUser | null;
  onNavigate: NavigateFn;
  messages: ChatMessageItem[];
  setMessages: React.Dispatch<React.SetStateAction<ChatMessageItem[]>>;
  persona: ChatRolePersona;
  setPersona: React.Dispatch<React.SetStateAction<ChatRolePersona>>;
  complexity: ChatTaskComplexity;
  setComplexity: React.Dispatch<React.SetStateAction<ChatTaskComplexity>>;
  enableMapsGrounding: boolean;
  setEnableMapsGrounding: React.Dispatch<React.SetStateAction<boolean>>;
  coords: { latitude: number; longitude: number } | null;
  setCoords: React.Dispatch<React.SetStateAction<{ latitude: number; longitude: number } | null>>;
}

const PERSONA_OPTIONS: Array<{
  id: ChatRolePersona;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    id: 'citizen_guide',
    label: 'Citizen Environmental Guide',
    shortLabel: 'Citizen Guide',
    description:
      'Helps residents recognize observable hazard symptoms, stay safe around suspected sites, file reports with clear landmarks, and track municipal progress.',
  },
  {
    id: 'environmental_scientist',
    label: 'Environmental Science Analyst',
    shortLabel: 'Science Analyst',
    description:
      'Explains AQI, PM2.5, dissolved oxygen, pH, eutrophication, urban hydrology, and spatial hotspot clusters with scientific precision and explicit uncertainty bounds.',
  },
  {
    id: 'municipal_planner',
    label: 'Municipal Response Planner',
    shortLabel: 'Response Planner',
    description:
      'Supports environmental officers in prioritizing verified complaints, coordinating watershed/waste/air departments, and drafting public advisories.',
  },
];

const COMPLEXITY_OPTIONS: Array<{
  id: ChatTaskComplexity;
  label: string;
  shortLabel: string;
  modelHint: string;
}> = [
  {
    id: 'fast',
    label: 'Fast Response',
    shortLabel: 'Fast',
    modelHint: 'Gemini 3.1 Flash-Lite · Low-latency Q&A',
  },
  {
    id: 'general',
    label: 'Balanced Analysis',
    shortLabel: 'Balanced',
    modelHint: 'Gemini 3.8 Flash · Standard multimodal & Maps',
  },
  {
    id: 'complex',
    label: 'Deep Reasoning',
    shortLabel: 'Deep Reasoning',
    modelHint: 'High-reasoning multi-factor environmental synthesis',
  },
];

const STARTER_PROMPTS: Array<{
  label: string;
  prompt: string;
  suggestMaps?: boolean;
}> = [
  {
    label: 'Summarize active hotspots & alerts',
    prompt:
      'Summarize the active environmental hotspots and public alerts currently registered in EcoGuardian and explain what precautions residents should take.',
  },
  {
    label: 'How to report foam or fish distress',
    prompt:
      'I noticed white foam and dead fish near a storm drain entering the lake. What details and photographs should I include in my EcoGuardian report, and what safety steps apply?',
  },
  {
    label: 'Find nearby recycling & civic offices',
    prompt:
      'Where are the nearest municipal solid waste management offices, recycling drop-off centers, or pollution control facilities near Bellandur and Koramangala in Bengaluru?',
    suggestMaps: true,
  },
  {
    label: 'Explain AQI, pH & Dissolved Oxygen',
    prompt:
      'Explain how EcoGuardian combines station AQI, water pH, Dissolved Oxygen (mg/L), and spatial complaint clustering into the 0–100 Zone Risk Score.',
  },
];

function PlacesGroundingBlock({ places }: { places?: MapsGroundingPlace[] }) {
  if (!places || places.length === 0) return null;

  return (
    <div className="mt-3 pt-3 border-t border-stone-200/80 space-y-2">
      <div className="text-[11px] font-mono font-semibold text-emerald-900 flex items-center gap-1.5">
        <MapPin className="w-3.5 h-3.5 shrink-0" />
        <span>Google Maps Grounded Sources ({places.length})</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {places.map((place, idx) => (
          <div
            key={`${place.uri}-${idx}`}
            className="p-2.5 bg-white border border-stone-200 rounded-lg space-y-1"
          >
            <a
              href={place.uri}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-900 hover:text-emerald-700 underline break-words"
            >
              <span>{place.title}</span>
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
            {place.reviewSnippets && place.reviewSnippets.length > 0 && (
              <div className="space-y-1 pt-0.5">
                {place.reviewSnippets.map((snippet, sIdx) => (
                  <p key={sIdx} className="text-[11px] text-stone-600 leading-snug">
                    &ldquo;{snippet}&rdquo;
                  </p>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export const EcoAdvisorPage: React.FC<SharedAdvisorProps> = ({
  onNavigate,
  messages,
  setMessages,
  persona,
  setPersona,
  complexity,
  setComplexity,
  enableMapsGrounding,
  setEnableMapsGrounding,
  coords,
  setCoords,
}) => {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [gpsNote, setGpsNote] = useState('');
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const activePersonaMeta =
    PERSONA_OPTIONS.find((p) => p.id === persona) || PERSONA_OPTIONS[0];

  const attachDeviceLocation = () => {
    if (!navigator.geolocation) {
      setGpsNote('Geolocation is not supported in this browser; defaulting to Bengaluru watershed center.');
      setCoords({ latitude: 12.9716, longitude: 77.5946 });
      return;
    }
    setGpsNote('Acquiring GPS coordinates for Maps grounding...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = {
          latitude: Number(pos.coords.latitude.toFixed(5)),
          longitude: Number(pos.coords.longitude.toFixed(5)),
        };
        setCoords(next);
        setEnableMapsGrounding(true);
        setGpsNote(`Anchored to ${next.latitude}, ${next.longitude}`);
      },
      () => {
        setCoords({ latitude: 12.9716, longitude: 77.5946 });
        setEnableMapsGrounding(true);
        setGpsNote('Using default monitored watershed coordinates (12.9716, 77.5946).');
      },
      { enableHighAccuracy: true, timeout: 6000 }
    );
  };

  const sendMessage = async (textOverride?: string, forceMaps?: boolean) => {
    const trimmed = (textOverride !== undefined ? textOverride : input).trim();
    if (!trimmed || sending) return;

    setError('');
    const useMaps = forceMaps !== undefined ? forceMaps : enableMapsGrounding;
    if (forceMaps) {
      setEnableMapsGrounding(true);
    }

    const userMsg: ChatMessageItem = {
      id: `usr-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toISOString(),
    };

    const updatedHistory = [...messages, userMsg];
    setMessages(updatedHistory);
    if (textOverride === undefined) {
      setInput('');
    }
    setSending(true);

    try {
      const activeCoords = coords || { latitude: 12.9716, longitude: 77.5946 };
      const res = await apiRequest<{
        reply: string;
        modelUsed: string;
        personaUsed: ChatRolePersona;
        places: MapsGroundingPlace[];
      }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          messages: updatedHistory.map((m) => ({ role: m.role, text: m.text })),
          persona,
          complexity,
          enableMapsGrounding: useMaps,
          latitude: activeCoords.latitude,
          longitude: activeCoords.longitude,
        }),
      });

      const modelMsg: ChatMessageItem = {
        id: `mdl-${Date.now()}`,
        role: 'model',
        text: res.reply,
        timestamp: new Date().toISOString(),
        modelUsed: res.modelUsed,
        places: res.places || [],
      };
      setMessages((prev) => [...prev, modelMsg]);
    } catch (err: any) {
      setError(err.message || 'Could not reach EcoGuardian AI Advisor.');
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessage();
  };

  return (
    <div className="max-w-[1360px] mx-auto px-6 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-stone-200">
        <div>
          <div className="text-xs font-medium text-emerald-800">
            Conversational Environmental Intelligence · Multi-Turn Context & Google Maps Grounding
          </div>
          <h1 className="text-3xl font-bold font-display text-stone-950 mt-1">
            EcoGuardian AI Environmental Advisor
          </h1>
          <p className="text-sm text-stone-600 mt-1 max-w-2xl">
            Ask multi-turn questions about active watershed hazards, reporting best practices,
            environmental sensor metrics, or nearby civic facilities with voice input and live
            Google Maps grounding.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('report')}
            className="px-4 py-2 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            File Hazard Report
          </button>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setMessages([]);
                setError('');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-stone-700 bg-white border border-stone-300 rounded-lg hover:bg-stone-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Thread</span>
            </button>
          )}
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Controls Sidebar */}
        <aside className="lg:col-span-4 space-y-5">
          {/* Role Persona Selector */}
          <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-3.5">
            <div>
              <div className="text-xs font-mono text-emerald-800">System Instruction Role</div>
              <h2 className="text-sm font-bold font-display text-stone-950 mt-0.5">
                Advisor Persona
              </h2>
            </div>

            <div className="space-y-2">
              {PERSONA_OPTIONS.map((opt) => {
                const active = persona === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPersona(opt.id)}
                    className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                      active
                        ? 'bg-emerald-950 text-white border-emerald-950'
                        : 'bg-stone-50 text-stone-800 border-stone-200 hover:bg-stone-100'
                    }`}
                  >
                    <div className="text-xs font-semibold">{opt.label}</div>
                    <p
                      className={`text-[11px] mt-1 leading-relaxed ${
                        active ? 'text-emerald-100/90' : 'text-stone-600'
                      }`}
                    >
                      {opt.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Model Tier / Reasoning Selector */}
          <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-3.5">
            <div>
              <div className="text-xs font-mono text-emerald-800">Gemini Model Routing</div>
              <h2 className="text-sm font-bold font-display text-stone-950 mt-0.5">
                Response Depth & Speed
              </h2>
            </div>

            <div className="space-y-2">
              {COMPLEXITY_OPTIONS.map((opt) => {
                const active = complexity === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setComplexity(opt.id)}
                    disabled={enableMapsGrounding}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl border transition-colors cursor-pointer disabled:opacity-60 ${
                      active
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                        : 'bg-white border-stone-200 text-stone-700 hover:bg-stone-50'
                    }`}
                  >
                    <div className="text-xs font-semibold">{opt.label}</div>
                    <div className="text-[11px] font-mono text-stone-500 mt-0.5">
                      {opt.modelHint}
                    </div>
                  </button>
                );
              })}
              {enableMapsGrounding && (
                <p className="text-[11px] text-stone-500">
                  When Google Maps Grounding is enabled, queries automatically route through{' '}
                  <span className="font-mono">gemini-3.8-flash</span> with the live Maps tool.
                </p>
              )}
            </div>
          </div>

          {/* Google Maps Grounding Panel */}
          <div className="bg-white border border-stone-200 rounded-2xl p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-mono text-emerald-800">Live Place Data</div>
                <h2 className="text-sm font-bold font-display text-stone-950 mt-0.5">
                  Google Maps Grounding
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setEnableMapsGrounding((v) => !v)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-lg border whitespace-nowrap shrink-0 cursor-pointer ${
                  enableMapsGrounding
                    ? 'bg-emerald-800 text-white border-emerald-800'
                    : 'bg-stone-100 text-stone-700 border-stone-300 hover:bg-stone-200'
                }`}
              >
                {enableMapsGrounding ? 'Enabled' : 'Off'}
              </button>
            </div>

            <p className="text-xs text-stone-600 leading-relaxed">
              Grounds answers in up-to-date Google Maps places, landmarks, recycling centers,
              hospitals, and civic offices, returning verified map links.
            </p>

            <button
              type="button"
              onClick={attachDeviceLocation}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LocateFixed className="w-3.5 h-3.5" />
              <span>
                {coords
                  ? `GPS Active (${coords.latitude}, ${coords.longitude})`
                  : 'Attach Current GPS Location'}
              </span>
            </button>

            {gpsNote && <p className="text-[11px] text-stone-500">{gpsNote}</p>}
          </div>
        </aside>

        {/* Right Scrollable Multi-Turn Conversation Thread */}
        <section className="lg:col-span-8 bg-white border border-stone-200 rounded-2xl flex flex-col h-[680px] overflow-hidden">
          {/* Active Context Bar */}
          <div className="px-5 py-3.5 bg-stone-50 border-b border-stone-200 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="text-stone-700">
              Active Role: <strong className="text-stone-950">{activePersonaMeta.label}</strong>
            </div>
            <div className="font-mono text-stone-500">
              {enableMapsGrounding
                ? 'Maps Grounding Active (gemini-3.8-flash)'
                : `Mode: ${complexity.toUpperCase()}`}
            </div>
          </div>

          {/* Messages Scroll Area */}
          <div className="flex-1 overflow-y-auto p-6 space-y-4">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col justify-center max-w-xl mx-auto space-y-5 py-6">
                <div className="space-y-1.5 text-center">
                  <div className="text-xs font-mono text-emerald-800">
                    Connected to Live MongoDB Registry Context
                  </div>
                  <h2 className="text-xl font-bold font-display text-stone-950">
                    How can EcoAdvisor help with your watershed or hazard inquiry?
                  </h2>
                  <p className="text-xs text-stone-600 leading-relaxed">
                    Type a question below, dictate with your microphone using Gemini audio
                    transcription, or choose a starter prompt. Conversation history is preserved as
                    you navigate across EcoGuardian.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {STARTER_PROMPTS.map((item, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => sendMessage(item.prompt, item.suggestMaps)}
                      className="text-left p-3.5 bg-stone-50 hover:bg-emerald-50/60 border border-stone-200 hover:border-emerald-300 rounded-xl transition-colors space-y-1 cursor-pointer"
                    >
                      <div className="text-xs font-semibold text-stone-900">{item.label}</div>
                      <p className="text-[11px] text-stone-600 line-clamp-2 leading-relaxed">
                        {item.prompt}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => {
                const isUser = msg.role === 'user';
                return (
                  <div
                    key={msg.id}
                    className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3.5 text-sm space-y-2 ${
                        isUser
                          ? 'bg-emerald-900 text-white'
                          : 'bg-stone-50 border border-stone-200 text-stone-900'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-4 text-[11px]">
                        <span
                          className={`font-semibold ${
                            isUser ? 'text-emerald-100' : 'text-emerald-900'
                          }`}
                        >
                          {isUser ? 'You' : activePersonaMeta.shortLabel}
                        </span>
                        {msg.modelUsed && (
                          <span className="font-mono text-stone-500">{msg.modelUsed}</span>
                        )}
                      </div>

                      <div className="whitespace-pre-wrap leading-relaxed text-[13px]">
                        {msg.text}
                      </div>

                      {!isUser && <PlacesGroundingBlock places={msg.places} />}
                    </div>
                  </div>
                );
              })
            )}

            {sending && (
              <div className="flex justify-start">
                <div className="bg-stone-50 border border-stone-200 rounded-2xl px-4 py-3 text-xs text-stone-600 inline-flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-800" />
                  <span>Synthesizing environmental response...</span>
                </div>
              </div>
            )}

            <div ref={threadEndRef} />
          </div>

          {error && (
            <div className="mx-5 mb-3 p-3 bg-red-50 border border-red-200 rounded-xl flex items-center gap-2 text-xs text-red-800">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Composer with Voice Transcription + Multi-Turn Input */}
          <form
            onSubmit={handleSubmit}
            className="p-4 bg-white border-t border-stone-200 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <VoiceRecorderButton
                label="Speak Question"
                onTranscribed={(transcript) => {
                  setError('');
                  setInput((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
                }}
                onError={(msg) => setError(msg)}
              />

              <span className="text-[11px] text-stone-500">
                Preliminary AI guidance · Verify hazards via official field inspection
              </span>
            </div>

            <div className="flex items-end gap-2.5">
              <textarea
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
                placeholder="Ask about watershed hazards, AQI/water metrics, nearby waste centers, or reporting steps..."
                className="flex-1 px-3.5 py-2.5 text-sm border border-stone-300 rounded-xl focus:outline-none focus:border-emerald-700 resize-none"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="inline-flex items-center gap-1.5 px-5 py-3 text-sm font-semibold text-white bg-emerald-800 rounded-xl hover:bg-emerald-900 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>Send</span>
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
};

/**
 * Compact Floating Launcher + Slide-Over Multi-Turn Chat Drawer
 * Available on non-advisor pages while respecting <=15% sticky height discipline.
 */
export const EcoAdvisorDrawer: React.FC<
  SharedAdvisorProps & {
    open: boolean;
    setOpen: React.Dispatch<React.SetStateAction<boolean>>;
  }
> = ({
  onNavigate,
  messages,
  setMessages,
  persona,
  setPersona,
  complexity,
  setComplexity,
  enableMapsGrounding,
  setEnableMapsGrounding,
  coords,
  open,
  setOpen,
}) => {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, sending, open]);

  const sendQuickMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending) return;

    setError('');
    const userMsg: ChatMessageItem = {
      id: `usr-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toISOString(),
    };
    const updatedHistory = [...messages, userMsg];
    setMessages(updatedHistory);
    setInput('');
    setSending(true);

    try {
      const activeCoords = coords || { latitude: 12.9716, longitude: 77.5946 };
      const res = await apiRequest<{
        reply: string;
        modelUsed: string;
        personaUsed: ChatRolePersona;
        places: MapsGroundingPlace[];
      }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          messages: updatedHistory.map((m) => ({ role: m.role, text: m.text })),
          persona,
          complexity,
          enableMapsGrounding,
          latitude: activeCoords.latitude,
          longitude: activeCoords.longitude,
        }),
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `mdl-${Date.now()}`,
          role: 'model',
          text: res.reply,
          timestamp: new Date().toISOString(),
          modelUsed: res.modelUsed,
          places: res.places || [],
        },
      ]);
    } catch (err: any) {
      setError(err.message || 'EcoAdvisor request failed.');
    } finally {
      setSending(false);
    }
  };

  if (!open) {
    return (
      <div className="fixed bottom-5 right-5 z-40">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-emerald-900 border border-emerald-950 rounded-xl shadow-md hover:bg-emerald-950 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <MessageSquare className="w-4 h-4" />
          <span>Ask EcoAdvisor</span>
        </button>
      </div>
    );
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 w-[calc(100vw-2rem)] sm:w-[420px] h-[540px] max-h-[82vh] bg-white border border-stone-300 rounded-2xl shadow-xl flex flex-col overflow-hidden">
      {/* Drawer Header */}
      <div className="px-4 py-3 bg-emerald-950 text-white flex items-center justify-between gap-2">
        <div>
          <div className="text-xs font-bold font-display">EcoGuardian AI Advisor</div>
          <div className="text-[11px] text-emerald-200">
            Multi-turn chat · Voice & Maps Grounding
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            title="Open Full Workspace"
            onClick={() => {
              setOpen(false);
              onNavigate('assistant');
            }}
            className="p-1.5 text-emerald-100 hover:text-white hover:bg-emerald-900 rounded-lg cursor-pointer"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Close EcoAdvisor Drawer"
            onClick={() => setOpen(false)}
            className="p-1.5 text-emerald-100 hover:text-white hover:bg-emerald-900 rounded-lg cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Compact Controls Strip */}
      <div className="px-3.5 py-2 bg-stone-50 border-b border-stone-200 flex items-center justify-between gap-2 text-xs">
        <select
          value={persona}
          onChange={(e) => setPersona(e.target.value as ChatRolePersona)}
          aria-label="Advisor Role"
          className="px-2 py-1 text-xs bg-white border border-stone-300 rounded-md text-stone-800"
        >
          {PERSONA_OPTIONS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.shortLabel}
            </option>
          ))}
        </select>

        <select
          value={complexity}
          onChange={(e) => setComplexity(e.target.value as ChatTaskComplexity)}
          disabled={enableMapsGrounding}
          aria-label="Model Speed"
          className="px-2 py-1 text-xs bg-white border border-stone-300 rounded-md text-stone-800 disabled:opacity-50"
        >
          {COMPLEXITY_OPTIONS.map((c) => (
            <option key={c.id} value={c.id}>
              {c.shortLabel}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => setEnableMapsGrounding((v) => !v)}
          className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border whitespace-nowrap shrink-0 cursor-pointer ${
            enableMapsGrounding
              ? 'bg-emerald-800 text-white border-emerald-800'
              : 'bg-white text-stone-700 border-stone-300'
          }`}
        >
          Maps: {enableMapsGrounding ? 'On' : 'Off'}
        </button>
      </div>

      {/* Scrollable Messages */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
        {messages.length === 0 ? (
          <div className="text-xs text-stone-600 space-y-2.5 pt-2">
            <p className="leading-relaxed">
              Ask about active environmental alerts, hazard reporting tips, or toggle{' '}
              <strong>Maps: On</strong> to locate nearby recycling or civic offices.
            </p>
            <div className="space-y-1.5">
              {STARTER_PROMPTS.slice(0, 2).map((s, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setInput(s.prompt)}
                  className="w-full text-left p-2.5 bg-stone-50 hover:bg-emerald-50/70 border border-stone-200 rounded-lg text-xs text-stone-800 cursor-pointer"
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[88%] rounded-xl px-3 py-2.5 text-xs space-y-1.5 ${
                  m.role === 'user'
                    ? 'bg-emerald-900 text-white'
                    : 'bg-stone-50 border border-stone-200 text-stone-900'
                }`}
              >
                <div className="whitespace-pre-wrap leading-relaxed">{m.text}</div>
                {m.role === 'model' && <PlacesGroundingBlock places={m.places} />}
              </div>
            </div>
          ))
        )}

        {sending && (
          <div className="text-xs text-stone-500 inline-flex items-center gap-1.5">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-800" />
            <span>Thinking...</span>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {error && (
        <div className="px-3.5 py-2 bg-red-50 border-t border-red-200 text-[11px] text-red-800">
          {error}
        </div>
      )}

      {/* Drawer Composer */}
      <form
        onSubmit={sendQuickMessage}
        className="p-3 bg-white border-t border-stone-200 space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <VoiceRecorderButton
            compact
            onTranscribed={(transcript) => {
              setError('');
              setInput((prev) => (prev.trim() ? `${prev.trim()} ${transcript}` : transcript));
            }}
            onError={(msg) => setError(msg)}
          />
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => setMessages([])}
              className="text-[11px] text-stone-500 hover:text-stone-800 underline cursor-pointer"
            >
              Reset chat
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Message EcoAdvisor..."
            className="flex-1 px-3 py-2 text-xs border border-stone-300 rounded-lg focus:outline-none focus:border-emerald-700"
          />
          <button
            type="submit"
            disabled={sending || !input.trim()}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-800 rounded-lg hover:bg-emerald-900 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Send
          </button>
        </div>
      </form>
    </div>
  );
};
