import { useState } from 'react';
import { Bell, Bug, Clapperboard, Copy, Cpu, Music, RotateCcw, Sliders, Timer, Volume2, VolumeX, X } from 'lucide-react';
import { buildBugReportText } from '../services/freeVoice';
import { MATCH_DURATION_OPTIONS } from '../data/maps';
import { resolveNotificationPrefs } from '../data/tipsAndEvents';
import { audioEngine } from '../services/audio';
import { isTelemetryOptedOut, setTelemetryOptOut } from '../services/telemetry';
import { GameSettings } from '../types/game';
import { PaintedMenuBanner } from './PaintedMenuBanner';

interface SettingsModalProps {
  settings: GameSettings;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onResetSave: () => void;
  onReplayIntro?: () => void;
  onClose: () => void;
}

export function SettingsModal({
  settings,
  onUpdateSettings,
  onResetSave,
  onReplayIntro,
  onClose,
}: SettingsModalProps) {
  const [confirmReset, setConfirmReset] = useState(false);
  const [telemetryOptedOut, setTelemetryOptedOutState] = useState<boolean>(() =>
    isTelemetryOptedOut()
  );
  const [bugDescription, setBugDescription] = useState('');
  const [bugNote, setBugNote] = useState<string | null>(null);

  const copyBugReport = async () => {
    const text = buildBugReportText({
      description: bugDescription,
      screenLabel: 'Configurações',
      userAgent: navigator.userAgent,
      viewport: `${window.innerWidth}x${window.innerHeight}`,
    });
    try {
      await navigator.clipboard.writeText(text);
      setBugNote('Relato copiado. Cole onde for enviar para a equipe.');
    } catch {
      setBugNote('Não consegui copiar aqui. Tire uma foto da tela e conte o erro.');
    }
  };

  const applyGraphicsPreset = (preset: 'auto' | 'high' | 'balanced' | 'mobile_eco') => {
    audioEngine.playUiClick();
    if (preset === 'auto') {
      onUpdateSettings({
        performanceMode: 'auto',
        targetFps: 60,
        resolutionScale: 1.0,
        shadowsEnabled: false,
        bloomEnabled: true,
      });
    } else if (preset === 'high') {
      onUpdateSettings({
        performanceMode: 'high',
        targetFps: 60,
        // Gama alta (ex.: S25 Ultra): escala máxima já no preset,
        // sem apagar a escolha de 150% do dono ao trocar de preset.
        resolutionScale: 1.5,
        shadowsEnabled: true,
        bloomEnabled: true,
      });
    } else if (preset === 'balanced') {
      onUpdateSettings({
        performanceMode: 'balanced',
        targetFps: 60,
        resolutionScale: 1.0,
        shadowsEnabled: false,
        bloomEnabled: true,
      });
    } else {
      onUpdateSettings({
        performanceMode: 'mobile_eco',
        targetFps: 30,
        resolutionScale: 0.75,
        shadowsEnabled: false,
        bloomEnabled: false,
      });
    }
  };

  return (
    <div className="fixed inset-0 z-[75] bg-black/88 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
      <div className="animate-darkoria-modal-in darkoria-modal-card w-full max-w-xl my-auto rounded-2xl bg-[#131020] border border-purple-500/35 p-5 sm:p-6 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Sliders className="w-5 h-5 text-amber-400" />
            <h2 className="font-display text-xl font-bold text-amber-100">
              Configurações
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              onClose();
            }}
            className="min-w-[38px] min-h-[38px] rounded-lg bg-[#1D1730] text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
            aria-label="Fechar configurações"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="py-5 space-y-5 text-sm">
          <PaintedMenuBanner image="/assets/images/lobby_lunara.webp" title="Configurações" subtitle="Áudio, gráficos e conforto no seu celular" accentColor="#A78BFA" />
          {/* Audio Section */}
          <div className="rounded-xl bg-[#0D0B16] border border-purple-500/20 p-4 space-y-4">
            <div className="text-xs font-display font-bold uppercase tracking-wider text-amber-300">
              Áudio & Trilha Sonora Dinâmica
            </div>

            {/* BGM toggle & volume */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-medium text-slate-200 flex items-center gap-2">
                  <Music
                    className={`w-4 h-4 ${
                      settings.bgmEnabled ? 'text-purple-400' : 'text-slate-500'
                    }`}
                  />
                  Trilha Sonora (Regiões & Chefes)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    onUpdateSettings({ bgmEnabled: !settings.bgmEnabled });
                  }}
                  className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                    settings.bgmEnabled
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-700 text-slate-300'
                  }`}
                >
                  {settings.bgmEnabled ? 'Ativada' : 'Mudo'}
                </button>
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.bgmVolume}
                  disabled={!settings.bgmEnabled}
                  onChange={(e) =>
                    onUpdateSettings({ bgmVolume: Number(e.target.value) })
                  }
                  className="w-full accent-purple-400 cursor-pointer disabled:opacity-40"
                  aria-label="Volume da trilha sonora"
                />
                <span className="font-mono-num text-xs text-slate-300 w-9 text-right">
                  {Math.round(settings.bgmVolume * 100)}%
                </span>
              </div>
            </div>

            {/* SFX toggle & volume */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-medium text-slate-200 flex items-center gap-2">
                  {settings.sfxEnabled ? (
                    <Volume2 className="w-4 h-4 text-amber-400" />
                  ) : (
                    <VolumeX className="w-4 h-4 text-slate-500" />
                  )}
                  Efeitos Sonoros (Heróis & Dragões)
                </span>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ sfxEnabled: !settings.sfxEnabled })}
                  className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                    settings.sfxEnabled
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-700 text-slate-300'
                  }`}
                >
                  {settings.sfxEnabled ? 'Ativado' : 'Mudo'}
                </button>
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={settings.sfxVolume}
                  disabled={!settings.sfxEnabled}
                  onChange={(e) =>
                    onUpdateSettings({ sfxVolume: Number(e.target.value) })
                  }
                  className="w-full accent-amber-400 cursor-pointer disabled:opacity-40"
                  aria-label="Volume dos efeitos sonoros"
                />
                <span className="font-mono-num text-xs text-slate-300 w-9 text-right">
                  {Math.round(settings.sfxVolume * 100)}%
                </span>
              </div>
            </div>
          </div>

          {/* Android & 3D Graphics Optimization Panel */}
          <div className="rounded-xl bg-[#0D0B16] border border-purple-500/20 p-4 space-y-4">
            <div className="flex items-center gap-2 text-xs font-display font-bold uppercase tracking-wider text-amber-300">
              <Cpu className="w-3.5 h-3.5 text-amber-400" />
              Otimização Android & Gráficos 3D (30–60 FPS)
            </div>

            {/* Quick Quality Presets */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <div className="font-medium text-slate-200">Gráficos (Qualidade 3D)</div>
                <div className="text-xs text-slate-400">
                  Auto deteta o GPU/RAM Android e reduz escala/VFX automaticamente se o FPS cair abaixo de 45 FPS
                </div>
              </div>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#08060F] border border-purple-500/25 shrink-0">
                <button
                  type="button"
                  onClick={() => applyGraphicsPreset('auto')}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    settings.performanceMode === 'auto'
                      ? 'bg-amber-500 text-[#0B0812]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Auto
                </button>
                <button
                  type="button"
                  onClick={() => applyGraphicsPreset('mobile_eco')}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    settings.performanceMode === 'mobile_eco'
                      ? 'bg-amber-500 text-[#0B0812]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Baixo
                </button>
                <button
                  type="button"
                  onClick={() => applyGraphicsPreset('balanced')}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    settings.performanceMode === 'balanced'
                      ? 'bg-amber-500 text-[#0B0812]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Médio
                </button>
                <button
                  type="button"
                  onClick={() => applyGraphicsPreset('high')}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    settings.performanceMode === 'high'
                      ? 'bg-amber-500 text-[#0B0812]'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Alto
                </button>
              </div>
            </div>

            {/* Target FPS Cap */}
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="font-medium text-slate-200">Meta de Quadros (FPS)</div>
                <div className="text-xs text-slate-400">
                  30 FPS reduz aquecimento e bateria em celulares Android
                </div>
              </div>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#08060F] border border-purple-500/25 shrink-0">
                {([30, 60] as const).map((fps) => (
                  <button
                    key={fps}
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick();
                      onUpdateSettings({ targetFps: fps });
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                      settings.targetFps === fps
                        ? 'bg-amber-500 text-[#0B0812]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {fps} FPS
                  </button>
                ))}
              </div>
            </div>

            {/* Resolution Scale */}
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="font-medium text-slate-200">Escala de Renderização 3D</div>
                <div className="text-xs text-slate-400">
                  75% acelera GPUs móveis; 150% é o mais nítido e o mais pesado (celular forte)
                </div>
              </div>
              <div className="flex flex-wrap justify-end items-center gap-1 p-1 rounded-lg bg-[#08060F] border border-purple-500/25 shrink-0">
                {([0.75, 1.0, 1.25, 1.5] as const).map((scale) => (
                  <button
                    key={scale}
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick();
                      onUpdateSettings({ resolutionScale: scale });
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                      settings.resolutionScale === scale
                        ? 'bg-amber-500 text-[#0B0812]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {Math.round(scale * 100)}%
                  </button>
                ))}
              </div>
            </div>

            {/* Granular Graphics & Visual Toggles */}
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  onUpdateSettings({ shadowsEnabled: !settings.shadowsEnabled });
                }}
                className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold cursor-pointer ${
                  settings.shadowsEnabled
                    ? 'bg-[#1E1733] border-amber-400/60 text-amber-100'
                    : 'bg-[#090710] border-white/10 text-slate-400'
                }`}
              >
                Sombras 3D: {settings.shadowsEnabled ? 'Sim' : 'Não'}
              </button>

              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  onUpdateSettings({ bloomEnabled: !settings.bloomEnabled });
                }}
                className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold cursor-pointer ${
                  settings.bloomEnabled
                    ? 'bg-[#1E1733] border-amber-400/60 text-amber-100'
                    : 'bg-[#090710] border-white/10 text-slate-400'
                }`}
              >
                Bloom HDR: {settings.bloomEnabled ? 'Sim' : 'Não'}
              </button>

              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({ showDamageNumbers: !settings.showDamageNumbers })
                }
                className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold cursor-pointer ${
                  settings.showDamageNumbers
                    ? 'bg-[#1E1733] border-amber-400/60 text-amber-100'
                    : 'bg-[#090710] border-white/10 text-slate-400'
                }`}
              >
                Números de Dano: {settings.showDamageNumbers ? 'Sim' : 'Não'}
              </button>

              <button
                type="button"
                onClick={() => onUpdateSettings({ screenShake: !settings.screenShake })}
                className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold cursor-pointer ${
                  settings.screenShake
                    ? 'bg-[#1E1733] border-amber-400/60 text-amber-100'
                    : 'bg-[#090710] border-white/10 text-slate-400'
                }`}
              >
                Tremor de Impacto: {settings.screenShake ? 'Sim' : 'Não'}
              </button>

              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  onUpdateSettings({ showFpsCounter: !settings.showFpsCounter });
                }}
                className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold cursor-pointer ${
                  settings.showFpsCounter
                    ? 'bg-[#1E1733] border-emerald-400/60 text-emerald-100'
                    : 'bg-[#090710] border-white/10 text-slate-400'
                }`}
              >
                Exibir FPS na Arena: {settings.showFpsCounter ? 'Sim' : 'Não'}
              </button>

              <button
                type="button"
                onClick={() => {
                  audioEngine.playUiClick();
                  onUpdateSettings({ autoLevelUp: !settings.autoLevelUp });
                }}
                className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold cursor-pointer ${
                  settings.autoLevelUp
                    ? 'bg-[#1E1733] border-amber-400/65 text-amber-100'
                    : 'bg-[#090710] border-white/10 text-slate-400'
                }`}
              >
                Auto-Melhoria: {settings.autoLevelUp ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>

          {/* Joystick Mode */}
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="font-medium text-slate-200">Modo do Joystick Virtual</div>
              <div className="text-xs text-slate-400">
                Dinâmico acompanha o toque na metade esquerda da tela
              </div>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0B0914] border border-purple-500/25 shrink-0">
              <button
                type="button"
                onClick={() => onUpdateSettings({ joystickMode: 'dynamic' })}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                  settings.joystickMode === 'dynamic'
                    ? 'bg-amber-500 text-[#0B0812]'
                    : 'text-slate-300'
                }`}
              >
                Dinâmico
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ joystickMode: 'fixed' })}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                  settings.joystickMode === 'fixed'
                    ? 'bg-amber-500 text-[#0B0812]'
                    : 'text-slate-300'
                }`}
              >
                Fixo
              </button>
            </div>
          </div>

          {/* Mobile Controls Configuration (Duas Mãos / Uma Mão) */}
          <div className="rounded-xl border border-amber-500/25 bg-[#0C0916]/90 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="font-semibold text-amber-200 text-sm">Controles Mobile</div>
                <div className="text-[11px] text-slate-400">
                  Preferências salvas individualmente para esta conta
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({
                    controlMode: 'two_hand',
                    controlSensitivity: 1.0,
                    hudButtonScale: 1.0,
                    hudOpacity: 0.92,
                    swapControlSides: false,
                    actionClusterOffsetX: 0,
                    actionClusterOffsetY: 0,
                    mountClusterOffsetX: 0,
                    mountClusterOffsetY: 0,
                    autoGlideEnabled: true,
                  })
                }
                className="px-2 py-1 rounded-lg border border-white/10 bg-[#141024] text-[10px] font-semibold text-slate-300 hover:text-amber-200 cursor-pointer"
              >
                Resetar
              </button>
            </div>

            {/* Modo: Duas Mãos vs Uma Mão */}
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-slate-200">Esquema de Controle</div>
                <div className="text-[11px] text-slate-400">
                  Duas Mãos: movimento à esq. + mira/ataque à dir.
                </div>
              </div>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#080610] border border-purple-500/25 shrink-0">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ controlMode: 'two_hand' })}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                    (settings.controlMode ?? 'two_hand') === 'two_hand'
                      ? 'bg-amber-500 text-[#0B0812]'
                      : 'text-slate-300'
                  }`}
                >
                  Duas Mãos
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ controlMode: 'one_hand' })}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                    settings.controlMode === 'one_hand'
                      ? 'bg-amber-500 text-[#0B0812]'
                      : 'text-slate-300'
                  }`}
                >
                  Uma Mão
                </button>
              </div>
            </div>

            {/* Sensibilidade dos Controles */}
            <label className="block space-y-1">
              <div className="flex justify-between text-xs text-slate-300">
                <span>Sensibilidade dos Controles</span>
                <span className="font-mono-num text-amber-300">
                  {Math.round((settings.controlSensitivity ?? 1.0) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.6}
                max={1.6}
                step={0.05}
                value={settings.controlSensitivity ?? 1.0}
                onChange={(e) =>
                  onUpdateSettings({ controlSensitivity: Number(e.target.value) })
                }
                className="w-full accent-amber-400"
              />
            </label>

            {/* Tamanho dos Botões */}
            <label className="block space-y-1">
              <div className="flex justify-between text-xs text-slate-300">
                <span>Tamanho dos Botões</span>
                <span className="font-mono-num text-amber-300">
                  {Math.round((settings.hudButtonScale ?? 1.0) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.75}
                max={1.25}
                step={0.05}
                value={settings.hudButtonScale ?? 1.0}
                onChange={(e) =>
                  onUpdateSettings({ hudButtonScale: Number(e.target.value) })
                }
                className="w-full accent-amber-400"
              />
            </label>

            {/* Opacidade do HUD */}
            <label className="block space-y-1">
              <div className="flex justify-between text-xs text-slate-300">
                <span>Opacidade dos Controles</span>
                <span className="font-mono-num text-amber-300">
                  {Math.round((settings.hudOpacity ?? 0.92) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.45}
                max={1.0}
                step={0.05}
                value={settings.hudOpacity ?? 0.92}
                onChange={(e) =>
                  onUpdateSettings({ hudOpacity: Number(e.target.value) })
                }
                className="w-full accent-amber-400"
              />
            </label>

            {/* Inversão do lado */}
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-slate-200">Inverter Lado dos Controles</div>
                <div className="text-[11px] text-slate-400">
                  Troca joystick e botões entre esquerda e direita
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({ swapControlSides: !settings.swapControlSides })
                }
                className={`min-h-[34px] px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                  settings.swapControlSides
                    ? 'bg-amber-500/20 border-amber-400/70 text-amber-200'
                    : 'bg-[#080610] border-white/10 text-slate-400'
                }`}
              >
                {settings.swapControlSides ? 'Invertido' : 'Padrão'}
              </button>
            </div>

            {/* Posição personalizada X / Y */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>Ajuste Horizontal</span>
                  <span className="font-mono-num text-amber-200">
                    {settings.actionClusterOffsetX ?? 0}px
                  </span>
                </div>
                <input
                  type="range"
                  min={-80}
                  max={80}
                  step={4}
                  value={settings.actionClusterOffsetX ?? 0}
                  onChange={(e) =>
                    onUpdateSettings({ actionClusterOffsetX: Number(e.target.value) })
                  }
                  className="w-full accent-purple-400"
                />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>Ajuste Vertical</span>
                  <span className="font-mono-num text-amber-200">
                    {settings.actionClusterOffsetY ?? 0}px
                  </span>
                </div>
                <input
                  type="range"
                  min={-60}
                  max={60}
                  step={4}
                  value={settings.actionClusterOffsetY ?? 0}
                  onChange={(e) =>
                    onUpdateSettings({ actionClusterOffsetY: Number(e.target.value) })
                  }
                  className="w-full accent-purple-400"
                />
              </label>
            </div>

            {/* Controles de Montaria e Voo Dracônico */}
            <div className="pt-2 border-t border-white/10 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-medium text-amber-200">
                    Planagem Automática em Voo (Dragão Adulto+)
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Planar suavemente quando soltar o comando de subir durante o voo
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ autoGlideEnabled: !(settings.autoGlideEnabled ?? true) })
                  }
                  className={`min-h-[34px] px-3 rounded-lg border text-xs font-semibold cursor-pointer ${
                    (settings.autoGlideEnabled ?? true)
                      ? 'bg-amber-500/20 border-amber-400/70 text-amber-200'
                      : 'bg-[#080610] border-white/10 text-slate-400'
                  }`}
                >
                  {(settings.autoGlideEnabled ?? true) ? 'Ativada' : 'Manual'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px] text-slate-400">
                    <span>Botões Montaria (X)</span>
                    <span className="font-mono-num text-amber-200">
                      {settings.mountClusterOffsetX ?? 0}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-80}
                    max={80}
                    step={4}
                    value={settings.mountClusterOffsetX ?? 0}
                    onChange={(e) =>
                      onUpdateSettings({ mountClusterOffsetX: Number(e.target.value) })
                    }
                    className="w-full accent-amber-400"
                  />
                </label>
                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px] text-slate-400">
                    <span>Botões Montaria (Y)</span>
                    <span className="font-mono-num text-amber-200">
                      {settings.mountClusterOffsetY ?? 0}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-60}
                    max={60}
                    step={4}
                    value={settings.mountClusterOffsetY ?? 0}
                    onChange={(e) =>
                      onUpdateSettings({ mountClusterOffsetY: Number(e.target.value) })
                    }
                    className="w-full accent-amber-400"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Match Duration (Hunt) */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <div className="font-medium text-slate-200 flex items-center gap-1.5">
                <Timer className="w-4 h-4 text-amber-400" />
                <span>Duração da Partida (Caçada)</span>
              </div>
              <div className="text-xs text-slate-400">
                Padrão de 10 min (600s); fases da Campanha usam sempre 10 min
              </div>
            </div>
            <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#0B0914] border border-purple-500/25 shrink-0">
              {MATCH_DURATION_OPTIONS.map((opt) => {
                const selected = settings.matchDurationSec === opt.seconds;
                return (
                  <button
                    key={opt.seconds}
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick();
                      onUpdateSettings({ matchDurationSec: opt.seconds });
                    }}
                    className={`px-2 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap ${
                      selected
                        ? 'bg-amber-500 text-[#0B0812]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {Math.round(opt.seconds / 60)} min
                  </button>
                );
              })}
            </div>
          </div>

          {/* Notifications: Tips & Events */}
          {(() => {
            const notif = resolveNotificationPrefs(settings);
            return (
              <div className="rounded-xl bg-[#0D0B16] border border-purple-500/20 p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-display font-bold uppercase tracking-wider text-amber-300">
                  <Bell className="w-3.5 h-3.5 text-amber-400" />
                  Notificações (Dicas &amp; Eventos)
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="font-medium text-slate-200">Interruptor Geral</div>
                    <div className="text-xs text-slate-400">
                      Ativar ou silenciar todos os avisos de dicas e eventos
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playUiClick();
                      onUpdateSettings({
                        tipsAndEventsEnabled: !notif.tipsAndEventsEnabled,
                      });
                    }}
                    className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer shrink-0 ${
                      notif.tipsAndEventsEnabled
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-700 text-slate-300'
                    }`}
                  >
                    {notif.tipsAndEventsEnabled ? 'Ligado' : 'Desligado'}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="font-medium text-slate-200">Dicas de Gameplay</div>
                    <div className="text-xs text-slate-400">
                      Exploração dos 49 mapas (7×7), dragões, combate e recursos
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!notif.tipsAndEventsEnabled}
                    onClick={() => {
                      audioEngine.playUiClick();
                      onUpdateSettings({ showTips: !notif.showTips });
                    }}
                    className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer shrink-0 disabled:opacity-40 ${
                      notif.tipsAndEventsEnabled && notif.showTips
                        ? 'bg-sky-600 text-white'
                        : 'bg-slate-700 text-slate-300'
                    }`}
                  >
                    {notif.showTips ? 'Visível' : 'Silenciado'}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="font-medium text-slate-200">Avisos de Eventos</div>
                    <div className="text-xs text-slate-400">
                      Fendas, chefes mundiais, incubação concluída e temporada
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!notif.tipsAndEventsEnabled}
                    onClick={() => {
                      audioEngine.playUiClick();
                      onUpdateSettings({ showEvents: !notif.showEvents });
                    }}
                    className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer shrink-0 disabled:opacity-40 ${
                      notif.tipsAndEventsEnabled && notif.showEvents
                        ? 'bg-amber-600 text-white'
                        : 'bg-slate-700 text-slate-300'
                    }`}
                  >
                    {notif.showEvents ? 'Visível' : 'Silenciado'}
                  </button>
                </div>
              </div>
            );
          })()}

          {/* Abertura cinematográfica */}
          {onReplayIntro && (
            <div className="rounded-xl bg-[#0D0B16] border border-amber-500/25 p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 font-medium text-slate-200">
                    <Clapperboard className="w-4 h-4 text-amber-300" />
                    Abertura de Darkoria
                  </div>
                  <div className="text-xs text-slate-400">
                    Reveja a história do início: os reinos, os dragões e Azrak.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    audioEngine.playUiClick();
                    onReplayIntro();
                  }}
                  className="min-h-[44px] shrink-0 rounded-lg bg-amber-600 px-4 text-xs font-bold text-white cursor-pointer"
                >
                  Rever abertura
                </button>
              </div>
            </div>
          )}

          {/* Controls Summary */}
          <div className="rounded-xl bg-[#0D0B16] border border-white/10 p-3.5 text-xs text-slate-300 space-y-1.5">
            <div className="font-semibold text-amber-200">Controles ARPG (Mobile & PC)</div>
            <div>
              · <span className="text-slate-100 font-medium">Mobile:</span> Joystick virtual na
              esquerda + Botão de Ataque, Esquiva, 4 Habilidades e Comando Dracônico na direita.
            </div>
            <div>
              · <span className="text-slate-100 font-medium">Movimento & Combate PC:</span> WASD ou
              Setas · <span className="text-amber-200">J</span> Ataque Manual ·{' '}
              <span className="text-amber-200">Shift / K</span> Esquiva Tática.
            </div>
            <div>
              · <span className="text-slate-100 font-medium">Habilidades & Dragão:</span>{' '}
              <span className="text-amber-200">1–4</span> ou{' '}
              <span className="text-amber-200">Q / E / F / R</span> (Suprema) ·{' '}
              <span className="text-amber-200">V</span> Vínculo Dracônico.
            </div>
            <div>
              · <span className="text-slate-100 font-medium">Montaria & Voo (Adulto+):</span>{' '}
              <span className="text-amber-200">C</span> Montar/Desmontar ·{' '}
              <span className="text-amber-200">Espaço</span> Decolar/Subir ·{' '}
              <span className="text-amber-200">Z</span> Descer ·{' '}
              <span className="text-amber-200">H</span> Pousar ·{' '}
              <span className="text-amber-200">Shift</span> Acelerar ·{' '}
              <span className="text-amber-200">X</span> Hab. Montaria.
            </div>
            <div>
              · <span className="text-slate-100 font-medium">Exploração:</span>{' '}
              <span className="text-amber-200">G</span> Interagir (NPC / Portal) ·{' '}
              <span className="text-amber-200">M</span> Mapa Tático ·{' '}
              <span className="text-amber-200">Esc / P</span> Pausar.
            </div>
          </div>

          {/* Relatar erro — leve, sem vídeo pesado nem envio escondido */}
          <div className="rounded-xl bg-[#0D0B16] border border-amber-500/25 p-4 space-y-3">
            <div className="flex items-center gap-2 font-medium text-slate-200">
              <Bug className="w-4 h-4 text-amber-300" />
              Relatar erro
            </div>
            <p className="text-xs text-slate-400">
              Conte o que aconteceu. O botão copia um relato pronto com horário
              e aparelho — nada é enviado sozinho. Se der, grave a tela com o
              gravador do celular e envie o vídeo junto.
            </p>
            <textarea
              value={bugDescription}
              onChange={(e) => setBugDescription(e.target.value.slice(0, 500))}
              rows={3}
              placeholder="Ex.: travei ao montar no dragão na masmorra…"
              className="w-full rounded-lg bg-black/40 border border-white/15 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-400"
            />
            <button
              type="button"
              onClick={() => {
                audioEngine.playUiClick();
                void copyBugReport();
              }}
              className="min-h-[44px] px-4 rounded-lg bg-amber-600 text-xs font-bold text-white flex items-center gap-2 cursor-pointer"
            >
              <Copy className="w-4 h-4" />
              Copiar relato do erro
            </button>
            {bugNote && <p className="text-xs text-amber-200">{bugNote}</p>}
          </div>

          {/* Privacidade / telemetria (opt-out) */}
          <div className="rounded-xl bg-[#0D0B16] border border-purple-500/20 p-4 space-y-3">
            <div className="text-xs font-display font-bold uppercase tracking-wider text-amber-300">
              Privacidade
            </div>
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="font-medium text-slate-200">
                  Estatísticas anônimas e relatórios de erro
                </div>
                <div className="text-xs text-slate-400">
                  Apenas eventos mínimos (abertura do jogo e erros), sem nome, e-mail ou
                  identificação. Desligado enquanto o servidor de estatísticas não estiver
                  configurado; você pode desativar aqui a qualquer momento.
                </div>
              </div>
              <button
                type="button"
                aria-pressed={!telemetryOptedOut}
                onClick={() => {
                  audioEngine.playUiClick();
                  const next = !telemetryOptedOut;
                  setTelemetryOptOut(next);
                  setTelemetryOptedOutState(next);
                }}
                className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer shrink-0 ${
                  telemetryOptedOut
                    ? 'bg-slate-700 text-slate-300'
                    : 'bg-emerald-600 text-white'
                }`}
              >
                {telemetryOptedOut ? 'Desativado' : 'Ativado'}
              </button>
            </div>
          </div>

          {/* Reset Save Data with inline confirmation */}
          <div className="pt-3 border-t border-white/10">
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="text-xs text-red-300 hover:text-red-200 flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reiniciar progresso salvo localmente</span>
              </button>
            ) : (
              <div className="rounded-xl bg-red-950/50 border border-red-500/40 p-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-red-200">
                  Apagar moedas, heróis e histórico locais?
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="px-3 py-1.5 rounded-lg bg-[#1F1A2E] text-xs text-slate-200 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onResetSave();
                      setConfirmReset(false);
                      onClose();
                    }}
                    className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-bold text-white cursor-pointer"
                  >
                    Confirmar Reset
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
