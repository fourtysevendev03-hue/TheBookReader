import type { BookRecord, CloudProgressPayload } from '../types/book';

const FOLDER_NAME = 'TheBookReader';
const PROGRESS_FILENAME = 'TheBookReader_Progress.json';

export class DriveAuthError extends Error {
  constructor(message = 'Sesi Google Drive berakhir. Silakan masuk kembali.') {
    super(message);
    this.name = 'DriveAuthError';
  }
}

export interface DriveFileSummary {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
}

async function driveFetch(url: string, accessToken: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.headers || {}),
    },
  });
  if (res.status === 401) {
    throw new DriveAuthError();
  }
  return res;
}

export async function ensureAppFolder(accessToken: string): Promise<string> {
  const query = encodeURIComponent(
    `name='${FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`
  );
  const searchRes = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)&pageSize=5`,
    accessToken
  );
  if (!searchRes.ok) {
    throw new Error('Gagal memeriksa folder TheBookReader di Google Drive.');
  }
  const searchData = await searchRes.json();
  if (Array.isArray(searchData.files) && searchData.files.length > 0) {
    return String(searchData.files[0].id);
  }

  const createRes = await driveFetch('https://www.googleapis.com/drive/v3/files', accessToken, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });
  if (!createRes.ok) {
    throw new Error('Gagal membuat folder TheBookReader di Google Drive.');
  }
  const created = await createRes.json();
  return String(created.id);
}

export async function listDriveAppFiles(accessToken: string): Promise<DriveFileSummary[]> {
  const folderId = await ensureAppFolder(accessToken);
  const query = encodeURIComponent(`'${folderId}' in parents and trashed=false`);
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,mimeType,size,modifiedTime)&orderBy=modifiedTime+desc&pageSize=100`,
    accessToken
  );
  if (!res.ok) {
    throw new Error('Gagal memuat daftar file dari Google Drive.');
  }
  const data = await res.json();
  return Array.isArray(data.files) ? (data.files as DriveFileSummary[]) : [];
}

export async function findProgressFileId(accessToken: string, folderId: string): Promise<string | null> {
  const query = encodeURIComponent(
    `name='${PROGRESS_FILENAME}' and '${folderId}' in parents and trashed=false`
  );
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,modifiedTime)&pageSize=5`,
    accessToken
  );
  if (!res.ok) {
    throw new Error('Gagal mencari file progres di Google Drive.');
  }
  const data = await res.json();
  if (Array.isArray(data.files) && data.files.length > 0) {
    return String(data.files[0].id);
  }
  return null;
}

export async function saveProgressToDrive(
  accessToken: string,
  books: BookRecord[],
  collections: string[]
): Promise<{ fileId: string; updatedAt: string }> {
  const folderId = await ensureAppFolder(accessToken);
  const existingId = await findProgressFileId(accessToken, folderId);
  const updatedAt = new Date().toISOString();

  const payload: CloudProgressPayload = {
    version: 1,
    updatedAt,
    collections,
    books: books.map((b) => ({
      id: b.id,
      title: b.title,
      author: b.author,
      collection: b.collection,
      totalPages: b.totalPages,
      currentPage: b.currentPage,
      lastReadAt: b.lastReadAt,
      addedAt: b.addedAt,
      fileSize: b.fileSize,
      bookmarks: b.bookmarks,
      driveFileId: b.driveFileId,
      source: b.source,
      sourceId: b.sourceId,
      isFavorite: b.isFavorite,
    })),
  };

  const jsonContent = JSON.stringify(payload, null, 2);

  if (existingId) {
    const patchRes = await driveFetch(
      `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingId)}?uploadType=media`,
      accessToken,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: jsonContent,
      }
    );
    if (!patchRes.ok) {
      throw new Error('Gagal memperbarui progres membaca di Google Drive.');
    }
    return { fileId: existingId, updatedAt };
  }

  const boundary = 'tbr_boundary_' + Date.now();
  const metadata = {
    name: PROGRESS_FILENAME,
    parents: [folderId],
    mimeType: 'application/json',
  };

  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json\r\n\r\n` +
    `${jsonContent}\r\n` +
    `--${boundary}--`;

  const uploadRes = await driveFetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',
    accessToken,
    {
      method: 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body,
    }
  );
  if (!uploadRes.ok) {
    throw new Error('Gagal membuat file progres di Google Drive.');
  }
  const created = await uploadRes.json();
  return { fileId: String(created.id), updatedAt };
}

export async function loadProgressFromDrive(
  accessToken: string
): Promise<CloudProgressPayload | null> {
  const folderId = await ensureAppFolder(accessToken);
  const existingId = await findProgressFileId(accessToken, folderId);
  if (!existingId) return null;

  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(existingId)}?alt=media`,
    accessToken
  );
  if (!res.ok) {
    throw new Error('Gagal membaca data progres dari Google Drive.');
  }
  const data = (await res.json()) as CloudProgressPayload;
  if (!data || !Array.isArray(data.books)) return null;
  return data;
}

export async function uploadPdfToDrive(
  accessToken: string,
  book: BookRecord,
  pdfBuffer: ArrayBuffer
): Promise<string> {
  const folderId = await ensureAppFolder(accessToken);
  const safeName = `${book.title.replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || 'buku'}.pdf`;

  const metadata = {
    name: safeName,
    parents: [folderId],
    mimeType: 'application/pdf',
    description: `${book.title} — ${book.author} (${book.collection})`,
  };

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', new Blob([pdfBuffer], { type: 'application/pdf' }), safeName);

  const res = await driveFetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id',
    accessToken,
    {
      method: 'POST',
      body: form,
    }
  );
  if (!res.ok) {
    throw new Error('Gagal mencadangkan file PDF ke Google Drive.');
  }
  const data = await res.json();
  return String(data.id);
}

export async function downloadPdfFromDrive(
  accessToken: string,
  driveFileId: string
): Promise<ArrayBuffer> {
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}?alt=media`,
    accessToken
  );
  if (!res.ok) {
    throw new Error('Gagal mengunduh file PDF dari Google Drive.');
  }
  return res.arrayBuffer();
}

export async function deleteDriveFile(accessToken: string, fileId: string): Promise<void> {
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    accessToken,
    { method: 'DELETE' }
  );
  if (!res.ok && res.status !== 204) {
    throw new Error('Gagal menghapus file dari Google Drive.');
  }
}
