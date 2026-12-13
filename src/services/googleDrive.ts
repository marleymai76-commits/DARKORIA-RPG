import type { PlayerProfile } from '../types/game';

export interface GoogleDriveBackupFile {
  id: string;
  name: string;
  sizeBytes: number;
  modifiedTime: string;
  playerName?: string;
  accountLevel?: number;
}

export interface ParsedDriveBackup {
  app: string;
  version: number;
  exportedAt: number;
  profile: Partial<PlayerProfile>;
}

const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';

export class DriveAuthExpiredError extends Error {
  constructor(message = 'Sessão do Google Drive expirada. Conecte novamente.') {
    super(message);
    this.name = 'DriveAuthExpiredError';
  }
}

async function assertDriveResponse(res: Response): Promise<Response> {
  if (res.status === 401 || res.status === 403) {
    throw new DriveAuthExpiredError(
      'Permissão ou sessão do Google Drive expirada. Autorize novamente o acesso.'
    );
  }
  if (!res.ok) {
    let detail = '';
    try {
      const errJson = (await res.json()) as { error?: { message?: string } };
      detail = errJson?.error?.message ?? '';
    } catch {
      detail = await res.text().catch(() => '');
    }
    throw new Error(detail || `Erro na API do Google Drive (HTTP ${res.status}).`);
  }
  return res;
}

function buildBackupFilename(profile: PlayerProfile): string {
  const cleanSlug =
    profile.playerName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 20) || 'cacador';
  const dateStamp = new Date().toISOString().slice(0, 10);
  return `darkoria-save-${cleanSlug}-${dateStamp}.json`;
}

function buildMultipartBody(
  metadata: Record<string, unknown>,
  payloadJson: string
): { boundary: string; body: string } {
  const boundary = `darkoria_drive_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const body =
    `--${boundary}\r\n` +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    'Content-Type: application/json\r\n\r\n' +
    `${payloadJson}\r\n` +
    `--${boundary}--`;
  return { boundary, body };
}

export async function listDarkoriaDriveBackups(
  accessToken: string
): Promise<GoogleDriveBackupFile[]> {
  const query = encodeURIComponent("name contains 'darkoria-save-' and trashed = false");
  const fields = encodeURIComponent('files(id,name,size,modifiedTime,appProperties)');
  const url = `${DRIVE_FILES_API}?q=${query}&orderBy=modifiedTime desc&pageSize=20&fields=${fields}`;

  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
  await assertDriveResponse(res);

  const data = (await res.json()) as {
    files?: Array<{
      id?: string;
      name?: string;
      size?: string;
      modifiedTime?: string;
      appProperties?: Record<string, string>;
    }>;
  };

  return (data.files ?? [])
    .filter((f): f is Required<Pick<typeof f, 'id' | 'name'>> & typeof f => Boolean(f.id && f.name))
    .map((f) => ({
      id: f.id,
      name: f.name,
      sizeBytes: Number(f.size ?? 0) || 0,
      modifiedTime: f.modifiedTime ?? '',
      playerName: f.appProperties?.playerName,
      accountLevel: f.appProperties?.accountLevel
        ? Number(f.appProperties.accountLevel) || undefined
        : undefined,
    }));
}

export async function createDriveBackup(
  accessToken: string,
  profile: PlayerProfile
): Promise<GoogleDriveBackupFile> {
  const fileName = buildBackupFilename(profile);
  const payload = JSON.stringify(
    {
      app: 'DARKORIA',
      version: 1,
      exportedAt: Date.now(),
      profile,
    },
    null,
    2
  );

  const metadata = {
    name: fileName,
    mimeType: 'application/json',
    description: `Backup oficial do perfil ${profile.playerName} (Nv.${profile.accountLevel}) em DARKORIA.`,
    appProperties: {
      darkoriaBackup: 'true',
      playerName: profile.playerName.slice(0, 40),
      accountLevel: String(profile.accountLevel),
    },
  };

  const { boundary, body } = buildMultipartBody(metadata, payload);
  const res = await fetch(
    `${DRIVE_UPLOAD_API}?uploadType=multipart&fields=id,name,size,modifiedTime,appProperties`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    }
  );
  await assertDriveResponse(res);
  const created = (await res.json()) as {
    id: string;
    name: string;
    size?: string;
    modifiedTime?: string;
    appProperties?: Record<string, string>;
  };

  return {
    id: created.id,
    name: created.name,
    sizeBytes: Number(created.size ?? payload.length) || payload.length,
    modifiedTime: created.modifiedTime ?? new Date().toISOString(),
    playerName: created.appProperties?.playerName ?? profile.playerName,
    accountLevel: Number(created.appProperties?.accountLevel ?? profile.accountLevel),
  };
}

export async function overwriteDriveBackup(
  accessToken: string,
  fileId: string,
  profile: PlayerProfile
): Promise<GoogleDriveBackupFile> {
  const payload = JSON.stringify(
    {
      app: 'DARKORIA',
      version: 1,
      exportedAt: Date.now(),
      profile,
    },
    null,
    2
  );

  const metadata = {
    mimeType: 'application/json',
    description: `Backup atualizado de ${profile.playerName} (Nv.${profile.accountLevel}) em DARKORIA.`,
    appProperties: {
      darkoriaBackup: 'true',
      playerName: profile.playerName.slice(0, 40),
      accountLevel: String(profile.accountLevel),
    },
  };

  const { boundary, body } = buildMultipartBody(metadata, payload);
  const res = await fetch(
    `${DRIVE_UPLOAD_API}/${encodeURIComponent(fileId)}?uploadType=multipart&fields=id,name,size,modifiedTime,appProperties`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body,
    }
  );
  await assertDriveResponse(res);
  const updated = (await res.json()) as {
    id: string;
    name: string;
    size?: string;
    modifiedTime?: string;
    appProperties?: Record<string, string>;
  };

  return {
    id: updated.id,
    name: updated.name,
    sizeBytes: Number(updated.size ?? payload.length) || payload.length,
    modifiedTime: updated.modifiedTime ?? new Date().toISOString(),
    playerName: updated.appProperties?.playerName ?? profile.playerName,
    accountLevel: Number(updated.appProperties?.accountLevel ?? profile.accountLevel),
  };
}

export async function downloadDriveBackup(
  accessToken: string,
  fileId: string
): Promise<ParsedDriveBackup> {
  const res = await fetch(
    `${DRIVE_FILES_API}/${encodeURIComponent(fileId)}?alt=media`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );
  await assertDriveResponse(res);
  const parsed = (await res.json()) as Partial<ParsedDriveBackup>;
  if (!parsed || typeof parsed !== 'object' || !parsed.profile || typeof parsed.profile !== 'object') {
    throw new Error('O arquivo selecionado no Google Drive não é um backup válido de DARKORIA.');
  }
  return {
    app: String(parsed.app ?? 'DARKORIA'),
    version: Number(parsed.version ?? 1),
    exportedAt: Number(parsed.exportedAt ?? Date.now()),
    profile: parsed.profile,
  };
}

export async function deleteDriveBackup(accessToken: string, fileId: string): Promise<void> {
  const res = await fetch(`${DRIVE_FILES_API}/${encodeURIComponent(fileId)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });
  await assertDriveResponse(res);
}
