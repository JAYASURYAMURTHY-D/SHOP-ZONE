import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { DefaultAzureCredential } from '@azure/identity';
import { BlobServiceClient, ContainerClient } from '@azure/storage-blob';

export interface BlobStorageStatus {
  configured: boolean;
  connected: boolean;
  containerName: string;
  provider: 'azure_blob' | 'local_uploads';
}

const ALLOWED_MIME_EXTENSIONS: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');

let containerClient: ContainerClient | null = null;
let status: BlobStorageStatus = {
  configured: false,
  connected: false,
  containerName: (process.env.AZURE_BLOB_CONTAINER || 'product-images').trim(),
  provider: 'local_uploads',
};

export async function initBlobStorage(): Promise<BlobStorageStatus> {
  const containerName = (process.env.AZURE_BLOB_CONTAINER || 'product-images').trim() || 'product-images';
  const connStr = (process.env.AZURE_STORAGE_CONNECTION_STRING || '').trim();
  const accountName = (process.env.AZURE_STORAGE_ACCOUNT_NAME || '').trim();

  status = {
    configured: Boolean(connStr || accountName),
    connected: false,
    containerName,
    provider: 'local_uploads',
  };

  if (!connStr && !accountName) {
    if (!fs.existsSync(UPLOADS_DIR)) {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    }
    return { ...status };
  }

  try {
    let serviceClient: BlobServiceClient;
    if (connStr) {
      serviceClient = BlobServiceClient.fromConnectionString(connStr);
    } else {
      const accountUrl = `https://${accountName}.blob.core.windows.net`;
      serviceClient = new BlobServiceClient(accountUrl, new DefaultAzureCredential());
    }

    const client = serviceClient.getContainerClient(containerName);
    const allowPublic = process.env.AZURE_BLOB_PUBLIC_ACCESS === 'true';
    await client.createIfNotExists(allowPublic ? { access: 'blob' } : undefined);

    containerClient = client;
    status.connected = true;
    status.provider = 'azure_blob';
    console.log(`[Azure Blob Storage] Connected to container "${containerName}".`);
  } catch (err) {
    containerClient = null;
    status.connected = false;
    status.provider = 'local_uploads';
    if (!fs.existsSync(UPLOADS_DIR)) {
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    }
    console.warn(
      '[Azure Blob Storage] Connection failed; falling back to local /uploads storage.',
      err instanceof Error ? err.message : ''
    );
  }

  return { ...status };
}

export function getBlobStorageStatus(): BlobStorageStatus {
  return { ...status };
}

export function validateImageUpload(mimetype: string, sizeBytes: number): string | null {
  if (!ALLOWED_MIME_EXTENSIONS[mimetype]) {
    return 'Unsupported image format. Allowed formats: JPEG, PNG, WebP, GIF.';
  }
  if (sizeBytes <= 0 || sizeBytes > 5 * 1024 * 1024) {
    return 'Image file size must be between 1 byte and 5 MB.';
  }
  return null;
}

export async function uploadProductImage(
  buffer: Buffer,
  mimetype: string,
  originalName: string
): Promise<{ imageUrl: string; blobName: string; provider: 'azure_blob' | 'local_uploads' }> {
  const ext = ALLOWED_MIME_EXTENSIONS[mimetype] || '.jpg';
  const safeBase = path
    .basename(originalName, path.extname(originalName))
    .replace(/[^a-zA-Z0-9_-]/g, '-')
    .slice(0, 40) || 'product';
  const blobName = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${safeBase}${ext}`;

  if (containerClient) {
    const blockBlob = containerClient.getBlockBlobClient(blobName);
    await blockBlob.uploadData(buffer, {
      blobHTTPHeaders: {
        blobContentType: mimetype,
        blobCacheControl: 'public, max-age=31536000',
      },
    });

    const imageUrl =
      process.env.AZURE_BLOB_PUBLIC_ACCESS === 'true'
        ? blockBlob.url
        : `/api/media/blob/${encodeURIComponent(blobName)}`;

    return { imageUrl, blobName, provider: 'azure_blob' };
  }

  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
  const resolvedDest = path.resolve(UPLOADS_DIR, blobName);
  if (!resolvedDest.startsWith(UPLOADS_DIR + path.sep)) {
    throw new Error('Invalid destination path');
  }
  await fs.promises.writeFile(resolvedDest, buffer);

  return {
    imageUrl: `/uploads/${encodeURIComponent(blobName)}`,
    blobName,
    provider: 'local_uploads',
  };
}

export async function fetchBlobStream(
  rawBlobName: string
): Promise<{ contentType: string; stream: NodeJS.ReadableStream } | null> {
  const safeName = path.basename(rawBlobName);
  if (!safeName || safeName !== rawBlobName || safeName.includes('..')) {
    return null;
  }

  if (containerClient) {
    const blobClient = containerClient.getBlobClient(safeName);
    const exists = await blobClient.exists();
    if (!exists) return null;
    const download = await blobClient.download();
    if (!download.readableStreamBody) return null;
    return {
      contentType: download.contentType || 'application/octet-stream',
      stream: download.readableStreamBody,
    };
  }

  const localPath = path.resolve(UPLOADS_DIR, safeName);
  if (!localPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(localPath)) {
    return null;
  }
  const ext = path.extname(safeName).toLowerCase();
  const mime =
    ext === '.png'
      ? 'image/png'
      : ext === '.webp'
        ? 'image/webp'
        : ext === '.gif'
          ? 'image/gif'
          : 'image/jpeg';
  return {
    contentType: mime,
    stream: fs.createReadStream(localPath),
  };
}

export function resolveLocalUploadPath(rawFilename: string): string | null {
  const safeName = path.basename(rawFilename);
  if (!safeName || safeName !== rawFilename || safeName.includes('..')) {
    return null;
  }
  const resolved = path.resolve(UPLOADS_DIR, safeName);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep)) {
    return null;
  }
  return fs.existsSync(resolved) ? resolved : null;
}
