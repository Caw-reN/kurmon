import fs from 'node:fs';
import { google } from 'googleapis';

export function assertSharedDriveFolder(metadata) {
  if (metadata?.mimeType !== 'application/vnd.google-apps.folder' || !metadata.driveId) {
    throw new Error('Folder Google Drive harus berada di Shared Drive. Service account tidak memiliki kuota untuk upload ke My Drive.');
  }
  if (metadata.capabilities?.canAddChildren === false) {
    throw new Error('Service account belum memiliki izin menambah file pada folder Shared Drive.');
  }
}

export async function getSharedDriveBackupTarget(credentials, folderId) {
  if (!folderId) throw new Error('Folder Shared Drive untuk backup belum dikonfigurasi.');
  const auth = new google.auth.GoogleAuth({
    credentials,
    scopes: ['https://www.googleapis.com/auth/drive']
  });
  const drive = google.drive({ version: 'v3', auth });
  const metadata = await drive.files.get({
    fileId: folderId,
    fields: 'mimeType,driveId,capabilities/canAddChildren',
    supportsAllDrives: true
  });
  assertSharedDriveFolder(metadata.data);
  return { drive, folderId, driveId: metadata.data.driveId };
}

export async function uploadBackupToSharedDrive({ drive, folderId, filePath, fileName, mimeType = 'application/gzip', description, uploadType }) {
  const response = await drive.files.create({
    requestBody: { name: fileName, parents: [folderId], ...(description ? { description } : {}) },
    media: { mimeType, body: fs.createReadStream(filePath) },
    fields: 'id,size',
    supportsAllDrives: true,
    ...(uploadType ? { uploadType } : {})
  });
  return response.data;
}
