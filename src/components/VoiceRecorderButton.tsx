import React, { useEffect, useRef, useState } from 'react';
import { Mic, Square, Loader2 } from 'lucide-react';
import { apiRequest, fileToBase64 } from '../api';

interface VoiceRecorderButtonProps {
  onTranscribed: (transcript: string) => void;
  onError?: (message: string) => void;
  label?: string;
  compact?: boolean;
}

function getPreferredAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) {
        return mime;
      }
    } catch {
      // Ignore unsupported mime check errors
    }
  }
  return '';
}

function getBrowserSpeechRecognitionCtor(): any {
  if (typeof window === 'undefined') return null;
  return (
    (window as any).SpeechRecognition ||
    (window as any).webkitSpeechRecognition ||
    null
  );
}

export const VoiceRecorderButton: React.FC<VoiceRecorderButtonProps> = ({
  onTranscribed,
  onError,
  label = 'Dictate via Mic',
  compact = false,
}) => {
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [inputLevelPct, setInputLevelPct] = useState(0);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const peakRmsRef = useRef<number>(0);

  const speechRecRef = useRef<any>(null);
  const browserFinalTranscriptRef = useRef<string>('');
  const browserInterimTranscriptRef = useRef<string>('');

  const cleanupAudioResources = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (speechRecRef.current) {
      try {
        speechRecRef.current.onresult = null;
        speechRecRef.current.onerror = null;
        speechRecRef.current.stop();
      } catch {
        // Ignore already-stopped recognition instance
      }
      speechRecRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setInputLevelPct(0);
  };

  useEffect(() => {
    return () => {
      cleanupAudioResources();
    };
  }, []);

  const startParallelBrowserSpeechCapture = () => {
    browserFinalTranscriptRef.current = '';
    browserInterimTranscriptRef.current = '';
    const SpeechRecCtor = getBrowserSpeechRecognitionCtor();
    if (!SpeechRecCtor) return;

    try {
      const rec = new SpeechRecCtor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = navigator.language || 'en-US';
      rec.onresult = (event: any) => {
        let finalStr = '';
        let interimStr = '';
        for (let i = 0; i < event.results.length; i++) {
          const piece = event.results[i]?.[0]?.transcript || '';
          if (event.results[i].isFinal) {
            finalStr += `${piece} `;
          } else {
            interimStr += piece;
          }
        }
        if (finalStr.trim()) {
          browserFinalTranscriptRef.current = finalStr.trim();
        }
        browserInterimTranscriptRef.current = interimStr.trim();
      };
      rec.onerror = () => {
        // Silently ignore browser speech errors; server-side Gemini transcription is primary
      };
      rec.start();
      speechRecRef.current = rec;
    } catch {
      speechRecRef.current = null;
    }
  };

  const attachAudioLevelMonitor = (stream: MediaStream) => {
    peakRmsRef.current = 0;
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) {
      // Assume signal present when Web Audio API is unavailable
      peakRmsRef.current = 0.05;
      return;
    }

    try {
      const ctx: AudioContext = new AudioCtx();
      audioCtxRef.current = ctx;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);

      const dataArray = new Float32Array(analyser.fftSize);
      const sampleLoop = () => {
        if (!audioCtxRef.current) return;
        analyser.getFloatTimeDomainData(dataArray);
        let sumSquares = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sumSquares += dataArray[i] * dataArray[i];
        }
        const rms = Math.sqrt(sumSquares / dataArray.length);
        if (rms > peakRmsRef.current) {
          peakRmsRef.current = rms;
        }
        const normalizedPct = Math.min(100, Math.round(rms * 380));
        setInputLevelPct(normalizedPct);
        rafRef.current = window.requestAnimationFrame(sampleLoop);
      };
      rafRef.current = window.requestAnimationFrame(sampleLoop);
    } catch {
      peakRmsRef.current = 0.05;
    }
  };

  const startRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      onError?.('Microphone audio capture is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;
      chunksRef.current = [];

      attachAudioLevelMonitor(stream);
      startParallelBrowserSpeechCapture();

      const mimeType = getPreferredAudioMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const recordedMime = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: recordedMime });
        const observedPeakRms = peakRmsRef.current;
        const browserFallbackText = (
          browserFinalTranscriptRef.current ||
          browserInterimTranscriptRef.current ||
          ''
        ).trim();

        cleanupAudioResources();
        setRecording(false);

        if (blob.size < 256) {
          if (browserFallbackText) {
            onTranscribed(browserFallbackText);
            return;
          }
          onError?.('Recording was too short. Hold recording for at least 1–2 seconds while speaking.');
          return;
        }

        // If hardware/OS mic produced near-zero signal AND browser speech also heard nothing
        if (observedPeakRms < 0.0015 && !browserFallbackText) {
          onError?.(
            'Your microphone sent zero audio signal (muted input). Check that the right microphone is selected and unmuted in your browser/OS settings.'
          );
          return;
        }

        setTranscribing(true);
        try {
          const base64Audio = await fileToBase64(blob);
          const result = await apiRequest<{ transcript: string; modelUsed: string }>(
            '/api/ai/transcribe',
            {
              method: 'POST',
              body: JSON.stringify({
                audioBase64: base64Audio,
                mimeType: recordedMime,
              }),
            }
          );

          const serverTranscript = (result.transcript || '').trim();
          if (serverTranscript) {
            onTranscribed(serverTranscript);
          } else if (browserFallbackText) {
            onTranscribed(browserFallbackText);
          } else {
            onError?.(
              'No clear speech was detected in the recording. Please speak clearly near your microphone and click Stop when finished.'
            );
          }
        } catch (err: any) {
          if (browserFallbackText) {
            onTranscribed(browserFallbackText);
          } else {
            onError?.(err.message || 'Voice transcription could not be completed.');
          }
        } finally {
          setTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      // Flush audio chunks every 250ms so brief recordings always contain complete Opus frames
      recorder.start(250);
      setSeconds(0);
      setRecording(true);
      timerRef.current = window.setInterval(() => {
        setSeconds((prev) => prev + 1);
      }, 1000);
    } catch {
      cleanupAudioResources();
      setRecording(false);
      onError?.(
        'Microphone permission was denied or no microphone device was found. Allow microphone access in your browser address bar and retry.'
      );
    }
  };

  const stopRecording = () => {
    const activeRecorder = mediaRecorderRef.current;
    if (activeRecorder && activeRecorder.state !== 'inactive') {
      // Allow a brief 140ms tail buffer so the final spoken word is captured cleanly
      window.setTimeout(() => {
        try {
          if (activeRecorder.state === 'recording') {
            activeRecorder.requestData();
          }
          if (activeRecorder.state !== 'inactive') {
            activeRecorder.stop();
          }
        } catch {
          cleanupAudioResources();
          setRecording(false);
        }
      }, 140);
    } else {
      cleanupAudioResources();
      setRecording(false);
    }
  };

  const formattedTime = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

  if (transcribing) {
    return (
      <button
        type="button"
        disabled
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg whitespace-nowrap shrink-0 opacity-80"
      >
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
        <span>{compact ? 'Transcribing...' : 'Transcribing Audio...'}</span>
      </button>
    );
  }

  if (recording) {
    return (
      <div className="inline-flex items-center gap-2">
        <button
          type="button"
          onClick={stopRecording}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-red-900 bg-red-50 border border-red-300 rounded-lg hover:bg-red-100 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Square className="w-3 h-3 fill-current" />
          <span className="font-mono tabular-nums">Stop ({formattedTime})</span>
        </button>

        {!compact && (
          <div
            className="inline-flex items-center gap-1.5 text-[11px] text-stone-600"
            title="Live microphone input level"
          >
            <div className="w-14 h-1.5 bg-stone-200 rounded-sm overflow-hidden">
              <div
                className="h-full bg-emerald-700 transition-transform duration-100 origin-left"
                style={{ transform: `scaleX(${Math.max(0.06, inputLevelPct / 100)})` }}
              />
            </div>
            <span className="font-mono tabular-nums">
              {inputLevelPct > 3 ? 'Listening' : 'Speak now'}
            </span>
          </div>
        )}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={startRecording}
      title="Record spoken question or observation via microphone"
      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-stone-800 bg-stone-100 border border-stone-300 rounded-lg hover:bg-stone-200 whitespace-nowrap shrink-0 cursor-pointer"
    >
      <Mic className="w-3.5 h-3.5 text-emerald-800" />
      <span>{compact ? 'Voice Input' : label}</span>
    </button>
  );
};
