import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Bot,
  Loader2,
  MessageSquare,
  Send,
  ShieldAlert,
  X,
} from 'lucide-react';
import { getAccessToken } from '../../services/supabaseService';
import { FloodReport, FloodRiskTier, HazardAlert } from '../../types/floodlens';

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
}

interface AiAssistantProps {
  cityName: string;
  cityRiskScore: number;
  cityRiskCategory: FloodRiskTier;
  activeAlerts: HazardAlert[];
  recentReports: FloodReport[];
}

const SUGGESTION_CHIPS = [
  'Is my area safe right now?',
  'What should I do during a flood?',
  'How do I report flooding?',
  'Explain the current alerts',
];

export function AiAssistant({
  cityName,
  cityRiskScore,
  cityRiskCategory,
  activeAlerts,
  recentReports,
}: AiAssistantProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'model',
      text: `Assalam-o-Alaikum. I can help you check flood risk in ${cityName}, explain alerts, or guide you on reporting waterlogging.`,
    },
  ]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isSending, isOpen]);

  const buildCompactContext = () => {
    const compactAlerts = activeAlerts
      .filter((a) => a.status !== 'Resolved' && a.status !== 'Expired')
      .slice(0, 10)
      .map((a) => ({
        id: a.id,
        title: a.title.slice(0, 120),
        city: a.cityName,
        area: a.area.slice(0, 100),
        level: a.level,
        status: a.status ?? 'Active',
        guidance: a.guidance.slice(0, 200),
      }));

    const compactReports = recentReports.slice(0, 10).map((r) => ({
      id: r.id,
      title: r.title.slice(0, 120),
      city: r.cityName,
      neighborhood: r.neighborhood.slice(0, 80),
      severity: r.severity,
      status: r.status,
      estimatedDepthCm: r.estimatedDepthCm,
      remarks: (r.municipalResponse?.municipalRemarks || r.description || '').slice(0, 160),
    }));

    return {
      cityName,
      cityRiskScore,
      cityRiskCategory,
      activeAlerts: compactAlerts,
      recentReports: compactReports,
    };
  };

  const sendMessage = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || isSending) return;
    if (text.length > 1000) {
      setErrorMsg('Please keep your message under 1000 characters.');
      return;
    }

    setErrorMsg(null);
    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text,
    };

    // Exclude the static welcome message and keep at most the last 10 turns
    const history = messages
      .filter((m) => m.id !== 'welcome')
      .slice(-10)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMessage]);
    setInput('');
    setIsSending(true);

    try {
      const token = await getAccessToken();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const response = await fetch('/api/assistant', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: text,
          history,
          context: buildCompactContext(),
        }),
      });

      const data = (await response.json().catch(() => null)) as {
        reply?: string;
        error?: string;
      } | null;

      if (!response.ok || !data?.reply) {
        throw new Error(
          data?.error || 'Could not reach the FloodLens assistant. Please try again.'
        );
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `model-${Date.now()}`,
          role: 'model',
          text: data.reply!,
        },
      ]);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Failed to send message. Please check your connection and try again.'
      );
    } finally {
      setIsSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void sendMessage(input);
    }
  };

    return createPortal(
    <>
      {/* Floating Chat Toggle Button */}
      {!isOpen && (
        <button
          type="button"
                    style={{ position: 'fixed', left: 'auto', right: '1rem' }}
          onClick={() => setIsOpen(true)}
          aria-label="Open AI Flood Assistant"
          className="fixed bottom-24 right-4 z-40 flex items-center gap-2 rounded-full bg-blue-700 px-4 py-3 text-sm font-semibold text-white shadow-lg transition-transform hover:scale-[1.02] hover:bg-blue-800 active:scale-95 lg:bottom-6 lg:right-6"
        >
          <MessageSquare className="h-5 w-5" aria-hidden="true" />
          <span className="hidden sm:inline">AI Flood Assistant</span>
        </button>
      )}

      {/* Mobile Full-Width Bottom Sheet / Desktop 380px Side Panel */}
      {isOpen && (
        <section
          aria-label="AI Flood Assistant"
          className="fixed inset-x-0 bottom-0 z-50 flex h-[84dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-2xl sm:inset-x-auto sm:bottom-6 sm:right-6 sm:h-[580px] sm:max-h-[calc(100vh-3rem)] sm:w-[380px] sm:rounded-2xl"
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-4 py-3 text-white">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600/30 text-cyan-300">
                <Bot className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-display text-sm font-semibold leading-tight">
                  AI Flood Assistant
                </h2>
                <p className="text-[11px] text-slate-300">
                  {cityName} · Risk: {cityRiskCategory} ({cityRiskScore}/100)
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              aria-label="Close AI Flood Assistant"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Emergency Disclaimer Banner */}
          <div className="flex items-center gap-2 border-b border-amber-200 bg-amber-50 px-3.5 py-2 text-[11px] font-medium text-amber-900">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
            <span>AI guidance only. In an emergency call Rescue 1122.</span>
          </div>

          {/* Messages List */}
          <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 px-3.5 py-3">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-xs ${
                      isUser
                        ? 'rounded-br-sm bg-blue-700 text-white'
                        : 'rounded-bl-sm border border-slate-200 bg-white text-slate-800'
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              );
            })}

            {isSending && (
              <div className="flex justify-start">
                <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-500 shadow-xs">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" aria-hidden="true" />
                  <span>Checking local flood context...</span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Error Banner */}
          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 border-t border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-800"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" aria-hidden="true" />
              <span className="flex-1">{errorMsg}</span>
            </div>
          )}

          {/* Suggestion Chips */}
          <div className="flex gap-1.5 overflow-x-auto border-t border-slate-200 bg-white px-3 py-2 no-scrollbar">
            {SUGGESTION_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={isSending}
                onClick={() => void sendMessage(chip)}
                className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-800 disabled:opacity-50"
              >
                {chip}
              </button>
            ))}
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="flex items-end gap-2 border-t border-slate-200 bg-white p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
          >
            <textarea
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isSending}
              maxLength={1000}
              placeholder="Ask about flood risk, safety, or alerts..."
              className="max-h-24 min-h-[40px] flex-1 resize-none rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none disabled:bg-slate-100"
            />
            <button
              type="submit"
              disabled={isSending || !input.trim()}
              aria-label="Send message"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-white transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </form>
        </section>
      )}
    </>,
    document.body
  );
}