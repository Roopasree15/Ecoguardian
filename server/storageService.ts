import { v2 as cloudinary } from 'cloudinary';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const UPLOADS_DIR = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function isCloudinaryConfigured(): boolean {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
}

if (isCloudinaryConfigured()) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
}

export interface StoredImageResult {
  url: string;
  publicId: string;
  storageProvider: 'cloudinary' | 'local';
  mimeType: string;
  sizeBytes: number;
  originalFilename: string;
}

export async function storeUploadedImage(
  buffer: Buffer,
  mimeType: string,
  originalFilename: string
): Promise<StoredImageResult> {
  if (isCloudinaryConfigured()) {
    try {
      const dataUri = `data:${mimeType};base64,${buffer.toString('base64')}`;
      const uploaded = await cloudinary.uploader.upload(dataUri, {
        folder: 'ecoguardian_hazards',
        resource_type: 'image',
      });
      return {
        url: uploaded.secure_url,
        publicId: uploaded.public_id,
        storageProvider: 'cloudinary',
        mimeType,
        sizeBytes: buffer.length,
        originalFilename,
      };
    } catch {
      console.log('[EcoGuardian Storage] Cloudinary unavailable; storing uploaded image in /uploads.');
    }
  }

  const ext =
    mimeType === 'image/png'
      ? '.png'
      : mimeType === 'image/webp'
        ? '.webp'
        : '.jpg';
  const uniqueId = `eg_${Date.now()}_${crypto.randomBytes(4).toString('hex')}${ext}`;
  const destPath = path.join(UPLOADS_DIR, uniqueId);
  fs.writeFileSync(destPath, buffer);

  return {
    url: `/uploads/${uniqueId}`,
    publicId: uniqueId,
    storageProvider: 'local',
    mimeType,
    sizeBytes: buffer.length,
    originalFilename,
  };
}
