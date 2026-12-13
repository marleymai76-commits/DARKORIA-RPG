import React, { useState } from 'react';
import { MessageSquare, Send, X } from 'lucide-react';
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
        className="pointer-events-auto min-h-[36px] px-2.5 py-1 rounded-lg bg-[#0d1019]/90 border border-amber-500/40 text-amber-200 text-[11px] font-semibold flex items-center gap-1.5 shadow-lg cursor-pointer"
        aria-label="Abrir chat"
      >
        <MessageSquare className="w-3.5 h-3.5" />
        <span>Chat</span>
      </button>
    );
  }

  return (
    <div className="pointer-events-auto w-[250px] sm:w-[290px] rounded-xl border border-amber-500/40 bg-[#0b0e17]/95 text-zinc-100 shadow-2xl overflow-hidden flex flex-col">
      {/* Header Tabs */}
      <div className="flex items-center justify-between gap-1 px-1.5 py-1 border-b border-zinc-800 bg-[#131724]">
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
          className="p-1 text-zinc-400 hover:text-zinc-100 cursor-pointer"
          aria-label="Recolher chat"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Messages */}
      <div className="h-[112px] overflow-y-auto px-2 py-1.5 flex flex-col gap-1 text-[11px]">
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

      {/* Input */}
      <form onSubmit={handleSubmit} className="flex items-center gap-1 p-1.5 border-t border-zinc-800 bg-[#111420]">
        <input
          type="text"
          value={draft}
          maxLength={180}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Enviar mensagem..."
          className="flex-1 min-w-0 bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-[11px] text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-amber-400"
        />
        <button
          type="submit"
          className="p-1.5 rounded bg-amber-600 hover:bg-amber-500 text-white cursor-pointer"
          aria-label="Enviar"
        >
          <Send className="w-3 h-3" />
        </button>
      </form>
    </div>
  );
};
