import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare, Mic, Send, Square, X } from 'lucide-react';
import {
  appendDictation,
  dictationSupported,
  startDictation,
  type DictationSession,
} from '../services/freeVoice';
import { WorldChatMessage } from '../services/multiplayer';

interface FloatingWorldChatProps {
  currentCoordsLabel: string;
  localChat: WorldChatMessage[];
  globalChat: WorldChatMessage[];
  guildChat: WorldChatMessage[];
  onSend: (channel: 'local' | 'global' | 'guild', text: string) => void;
}

export const FloatingWorldChat: React.FC<FloatingWorldChatProps> = ({
  currentCoordsLabel,
  localChat,
  globalChat,
  guildChat,
  onSend,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [tab, setTab] = useState<'local' | 'global' | 'guild'>('local');
  const [draft, setDraft] = useState('');
  const [listening, setListening] = useState(false);
  const [dictationNote, setDictationNote] = useState<string | null>(null);
  const dictationRef = useRef<DictationSession | null>(null);
  const canDictate = dictationSupported();

  useEffect(
    () => () => {
      dictationRef.current?.stop();
    },
    []
  );

  const toggleDictation = () => {
    if (listening) {
      dictationRef.current?.stop();
      return;
    }
    setDictationNote('Ouvindo… fale e confira o texto antes de enviar.');
    const session = startDictation({
      onText: (text) => setDraft((prev) => appendDictation(prev, text)),
      onEnd: () => {
        setListening(false);
        dictationRef.current = null;
      },
      onError: (message) => setDictationNote(message),
    });
    if (session) {
      dictationRef.current = session;
      setListening(true);
    } else {
      setDictationNote('Ditado não disponível neste navegador. Você pode digitar.');
    }
  };

  const messages = tab === 'local' ? localChat : tab === 'guild' ? guildChat : globalChat;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean) return;
    onSend(tab, clean);
    setDraft('');
  };

  if (!expanded) {
    return (
      <button
        type="button"
        onClick={() => setExpanded(true)}
        onPointerDown={(e) => e.stopPropagation()}
        className="pointer-events-auto min-w-11 h-11 px-3 rounded-full bg-[#0d1019]/90 border border-amber-500/50 text-amber-200 flex items-center justify-center gap-1.5 shadow-lg cursor-pointer active:scale-95 transition-transform"
        aria-label="Abrir chat"
        title="Chat"
      >
        <MessageSquare className="w-5 h-5" />
        <span className="text-xs font-semibold leading-none">Chat</span>
      </button>
    );
  }

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="pointer-events-auto w-[250px] sm:w-[290px] max-w-[calc(100vw-24px)] max-h-[calc(100dvh-24px)] rounded-xl border border-amber-500/40 bg-[#0b0e17]/95 text-zinc-100 shadow-2xl overflow-hidden flex flex-col"
    >
      {/* Header Tabs */}
      <div className="shrink-0 flex items-center justify-between gap-1 px-1.5 py-1 border-b border-zinc-800 bg-[#131724]">
        <div className="flex items-center gap-0.5">
          {([
            { id: 'local', label: `Local ${currentCoordsLabel}` },
            { id: 'global', label: 'Global' },
            { id: 'guild', label: 'Guilda' },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-2 py-1 rounded text-[10px] font-semibold transition cursor-pointer ${
                tab === t.id
                  ? 'bg-amber-500/25 text-amber-200 border border-amber-400/50'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setExpanded(false)}
          className="shrink-0 min-w-8 min-h-8 flex items-center justify-center text-zinc-400 hover:text-zinc-100 cursor-pointer"
          aria-label="Recolher chat"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Messages */}
      <div className="h-[112px] min-h-0 overflow-y-auto px-2 py-1.5 flex flex-col gap-1 text-[11px]">
        {messages.length === 0 ? (
          <div className="text-zinc-500 text-[10px] text-center my-auto">
            Nenhuma mensagem em {tab === 'local' ? 'Local' : tab === 'guild' ? 'Guilda' : 'Global'}.
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className="leading-snug break-words">
              <span className="font-semibold text-amber-300">
                {m.guildTag ? `[${m.guildTag}] ` : ''}
                {m.senderName}:
              </span>{' '}
              <span className="text-zinc-200">{m.text}</span>
            </div>
          ))
        )}
      </div>

      {dictationNote && (
        <div className="shrink-0 px-2 py-1 text-[10px] leading-snug text-amber-200 bg-[#171321] border-t border-zinc-800">
          {dictationNote}
        </div>
      )}

      {/* Input */}
      <form onSubmit={handleSubmit} className="shrink-0 flex items-center gap-1 p-1.5 border-t border-zinc-800 bg-[#111420]">
        <input
          type="text"
          value={draft}
          maxLength={180}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Enviar mensagem..."
          className="flex-1 min-w-0 bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-[11px] text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-amber-400"
        />
        {canDictate && (
          <button
            type="button"
            onClick={toggleDictation}
            aria-pressed={listening}
            className={`min-w-11 min-h-11 rounded flex items-center justify-center cursor-pointer ${
              listening
                ? 'bg-red-600 text-white'
                : 'bg-zinc-800 border border-zinc-700 text-amber-200'
            }`}
            aria-label={listening ? 'Parar ditado' : 'Ditar mensagem por voz'}
            title={listening ? 'Parar' : 'Falar para escrever'}
          >
            {listening ? <Square className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>
        )}
        <button
          type="submit"
          className="min-w-11 min-h-11 rounded bg-amber-600 hover:bg-amber-500 text-white cursor-pointer flex items-center justify-center"
          aria-label="Enviar"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
};
