import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  Download,
  FileJson,
  HardDrive,
  Loader2,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { audioEngine } from '../services/audio';
import {
  clearDriveAccessToken,
  connectGoogleDrive,
  getDriveAccessToken,
} from '../services/firebase';
import {
  createDriveBackup,
  deleteDriveBackup,
  downloadDriveBackup,
  DriveAuthExpiredError,
  GoogleDriveBackupFile,
  listDarkoriaDriveBackups,
  overwriteDriveBackup,
} from '../services/googleDrive';
import type { PlayerProfile } from '../types/game';

interface GoogleDriveBackupModalProps {
  open: boolean;
  profile: PlayerProfile;
  onRestoreBackup: (profileData: Partial<PlayerProfile>) => void;
  onClose: () => void;
}

type PendingConfirmation =
  | { kind: 'overwrite'; file: GoogleDriveBackupFile }
  | { kind: 'restore'; file: GoogleDriveBackupFile }
  | { kind: 'delete'; file: GoogleDriveBackupFile };

function formatFileSize(bytes: number): string {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function formatDateTime(iso: string): string {
  if (!iso) return 'Agora';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function GoogleLogoSvg() {
  return (
    <svg className="w-[18px] h-[18px] shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 10.2v3.9h5.4c-.24 1.25-.96 2.31-2.04 3.02l3.3 2.56c1.92-1.77 3.04-4.38 3.04-7.48 0-.72-.06-1.41-.19-2.07H12Z"
      />
      <path
        fill="#34A853"
        d="M12 22c2.75 0 5.06-.91 6.74-2.46l-3.3-2.56c-.91.61-2.08.98-3.44.98-2.64 0-4.88-1.78-5.68-4.18l-3.41 2.63C4.58 19.72 8.02 22 12 22Z"
      />
      <path
        fill="#FBBC05"
        d="M6.32 13.78A5.99 5.99 0 0 1 6 12c0-.62.11-1.22.32-1.78L2.91 7.59A9.97 9.97 0 0 0 2 12c0 1.61.39 3.13 1.07 4.41l3.25-2.63Z"
      />
      <path
        fill="#4285F4"
        d="M12 6.04c1.5 0 2.84.52 3.9 1.53l2.92-2.92C17.05 2.99 14.74 2 12 2 8.02 2 4.58 4.28 2.91 7.59l3.41 2.63C7.12 7.82 9.36 6.04 12 6.04Z"
      />
    </svg>
  );
}

export function GoogleDriveBackupModal({
  open,
  profile,
  onRestoreBackup,
  onClose,
}: GoogleDriveBackupModalProps) {
  const [token, setToken] = useState<string | null>(() => getDriveAccessToken());
  const [files, setFiles] = useState<GoogleDriveBackupFile[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmation | null>(null);

  const loadFiles = async (activeToken: string) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const list = await listDarkoriaDriveBackups(activeToken);
      setFiles(list);
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        clearDriveAccessToken();
        setToken(null);
      }
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao listar backups no Google Drive.');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    const current = getDriveAccessToken();
    setToken(current);
    setNotice(null);
    setErrorMsg(null);
    setPendingConfirm(null);
    if (current) {
      void loadFiles(current);
    }
  }, [open]);

  if (!open) return null;

  const handleAuthorizeDrive = async () => {
    audioEngine.playUiClick();
    setBusy(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const { accessToken } = await connectGoogleDrive();
      setToken(accessToken);
      const list = await listDarkoriaDriveBackups(accessToken);
      setFiles(list);
      setNotice('Google Drive conectado com sucesso nesta sessão.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Não foi possível autorizar o acesso ao Google Drive.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCreateNewBackup = async () => {
    if (!token) return;
    audioEngine.playUiClick();
    setBusy(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const created = await createDriveBackup(token, profile);
      setFiles((prev) => [created, ...prev]);
      setNotice(`Backup "${created.name}" enviado para o seu Google Drive!`);
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        clearDriveAccessToken();
        setToken(null);
      }
      setErrorMsg(err instanceof Error ? err.message : 'Falha ao enviar backup para o Google Drive.');
    } finally {
      setBusy(false);
    }
  };

  const handleExecuteConfirmedAction = async () => {
    if (!token || !pendingConfirm) return;
    audioEngine.playUiClick();
    const action = pendingConfirm;
    setPendingConfirm(null);
    setBusy(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      if (action.kind === 'overwrite') {
        const updated = await overwriteDriveBackup(token, action.file.id, profile);
        setFiles((prev) =>
          [updated, ...prev.filter((f) => f.id !== action.file.id)]
        );
        setNotice(`Backup "${updated.name}" atualizado no Google Drive.`);
      } else if (action.kind === 'restore') {
        const parsed = await downloadDriveBackup(token, action.file.id);
        onRestoreBackup(parsed.profile);
        setNotice(
          `Progresso restaurado a partir de "${action.file.name}"!`
        );
      } else if (action.kind === 'delete') {
        await deleteDriveBackup(token, action.file.id);
        setFiles((prev) => prev.filter((f) => f.id !== action.file.id));
        setNotice(`Arquivo "${action.file.name}" removido do Google Drive.`);
      }
    } catch (err) {
      if (err instanceof DriveAuthExpiredError) {
        clearDriveAccessToken();
        setToken(null);
      }
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao executar operação no Google Drive.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/88 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Backup no Google Drive"
    >
      <div className="animate-darkoria-modal-in darkoria-modal-card darkoria-panel relative w-full max-w-xl rounded-2xl border border-amber-400/50 p-5 sm:p-6 shadow-[0_24px_65px_rgba(0,0,0,0.9)] space-y-4 my-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-sky-300">
              <HardDrive className="w-4 h-4 text-sky-400 shrink-0" />
              <span>Google Drive · Backup de Progresso</span>
            </div>
            <h2 className="font-display text-xl font-bold text-amber-100 mt-0.5">
              Backups em Nuvem Pessoal
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              audioEngine.playUiClick();
              onClose();
            }}
            className="w-9 h-9 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
            aria-label="Fechar Backup Google Drive"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed">
          Exporte um arquivo JSON completo do seu perfil de Darkoria (heróis, dragões, campanha,
          inventário e moedas) diretamente para o seu Google Drive ou restaure um backup salvo.
        </p>

        {errorMsg && (
          <div className="rounded-xl border border-red-400/50 bg-red-950/65 px-3.5 py-2.5 text-xs text-red-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {notice && (
          <div className="rounded-xl border border-emerald-400/50 bg-emerald-950/65 px-3.5 py-2.5 text-xs text-emerald-200 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>{notice}</span>
          </div>
        )}

        {!token ? (
          <div className="rounded-xl border border-purple-500/30 bg-[#0D0A18] p-5 text-center space-y-4">
            <p className="text-xs text-slate-300">
              Conecte sua conta Google com permissão de acesso ao Drive para criar, listar ou
              restaurar seus backups.
            </p>
            <div className="flex justify-center">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleAuthorizeDrive()}
                className="inline-flex items-center justify-center gap-3 min-h-[42px] px-4 rounded-md bg-white hover:bg-slate-100 text-[#1F1F1F] border border-[#747775] font-sans text-sm font-medium shadow-sm transition-colors cursor-pointer disabled:opacity-60"
              >
                {busy ? (
                  <Loader2 className="w-[18px] h-[18px] animate-spin text-[#1F1F1F]" />
                ) : (
                  <GoogleLogoSvg />
                )}
                <span>{busy ? 'Autorizando Google Drive...' : 'Conectar Google Drive'}</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Explicit Confirmation Dialog Banner before mutating/deleting/restoring */}
            {pendingConfirm && (
              <div className="rounded-xl border border-amber-400/75 bg-[#23180A]/95 p-4 space-y-3">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                  <div className="text-xs text-amber-100 space-y-1">
                    <div className="font-display font-bold text-sm text-amber-200">
                      {pendingConfirm.kind === 'delete'
                        ? 'Confirmar Exclusão no Google Drive'
                        : pendingConfirm.kind === 'overwrite'
                          ? 'Confirmar Sobrescrita no Google Drive'
                          : 'Confirmar Restauração de Save'}
                    </div>
                    <p className="text-slate-200 leading-relaxed">
                      {pendingConfirm.kind === 'delete'
                        ? `Deseja excluir permanentemente o arquivo "${pendingConfirm.file.name}" do seu Google Drive?`
                        : pendingConfirm.kind === 'overwrite'
                          ? `Deseja sobrescrever "${pendingConfirm.file.name}" no Google Drive com o seu progresso atual (${profile.playerName} · Nv.${profile.accountLevel})?`
                          : `Deseja restaurar o save "${pendingConfirm.file.name}"? O progresso local atual neste dispositivo será substituído pelo backup.`}
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingConfirm(null)}
                    className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-slate-200 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleExecuteConfirmedAction()}
                    className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                      pendingConfirm.kind === 'delete'
                        ? 'bg-red-600 hover:bg-red-500 text-white'
                        : 'bg-amber-500 hover:bg-amber-400 text-[#0B0812]'
                    }`}
                  >
                    {pendingConfirm.kind === 'delete'
                      ? 'Confirmar Exclusão'
                      : pendingConfirm.kind === 'overwrite'
                        ? 'Confirmar Sobrescrita'
                        : 'Confirmar Restauração'}
                  </button>
                </div>
              </div>
            )}

            {/* Primary Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCreateNewBackup()}
                className="min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:brightness-110 text-[#0B0812] font-display font-bold text-xs tracking-wider flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {busy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CloudUpload className="w-4 h-4" />
                )}
                <span>SALVAR NOVO BACKUP NO DRIVE</span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => void loadFiles(token)}
                className="min-h-[40px] px-3 rounded-xl bg-[#1A152B] hover:bg-[#241D3B] border border-purple-500/35 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                <span>Atualizar Lista</span>
              </button>
            </div>

            {/* Saved Backups List */}
            <div className="rounded-xl border border-white/10 bg-[#0D0A18] divide-y divide-white/10 max-h-64 overflow-y-auto">
              {files.length === 0 ? (
                <div className="p-5 text-center text-xs text-slate-400">
                  {busy
                    ? 'Consultando backups no Google Drive...'
                    : 'Nenhum backup de DARKORIA encontrado ainda no seu Google Drive.'}
                </div>
              ) : (
                files.map((file) => (
                  <div
                    key={file.id}
                    className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <FileJson className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-100 truncate">
                          {file.name}
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {file.playerName ? `${file.playerName} · ` : ''}
                          {file.accountLevel ? `Nv.${file.accountLevel} · ` : ''}
                          {formatFileSize(file.sizeBytes)} · {formatDateTime(file.modifiedTime)}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          setPendingConfirm({ kind: 'restore', file })
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/45 text-sky-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        title="Restaurar este backup para o dispositivo"
                      >
                        <Download className="w-3 h-3" />
                        <span>Restaurar</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          setPendingConfirm({ kind: 'overwrite', file })
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/45 text-amber-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        title="Atualizar este arquivo com seu progresso atual"
                      >
                        <CloudUpload className="w-3 h-3" />
                        <span>Atualizar</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          setPendingConfirm({ kind: 'delete', file })
                        }
                        className="p-1.5 rounded-lg bg-red-950/60 hover:bg-red-900/75 border border-red-500/35 text-red-200 cursor-pointer disabled:opacity-50"
                        aria-label={`Excluir ${file.name}`}
                        title="Excluir backup do Google Drive"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
