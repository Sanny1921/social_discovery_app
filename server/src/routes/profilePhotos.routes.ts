import { Router, Request, Response } from 'express';
import multer from 'multer';
import sharp from 'sharp';
import { authMiddleware, AuthenticatedRequest } from '../middleware/auth.js';
import { readProfilePhoto, replaceProfilePhotos } from '../db/profilePhotos.js';
import { isProfilePhotoRef } from '../db/profilePhotoRefs.js';

const router = Router();
const maxFiles = 4;
const maxFileBytes = 5 * 1024 * 1024;
const maxRequestBytes = maxFiles * maxFileBytes + 16 * 1024;
const maxPixels = 24_000_000;
const maxConcurrentUploads = 2;
const uploading = new Set<string>();
const receiveImages = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxFileBytes, files: maxFiles, fields: 1, fieldSize: 8_192, parts: maxFiles + 2, headerPairs: 20 },
}).array('images', maxFiles);

function receive(req: Request, res: Response) {
  return new Promise<void>((resolve, reject) => receiveImages(req, res, (err: unknown) => err ? reject(err) : resolve()));
}

type ManifestEntry = { upload: number } | { retain: string };
function parseManifest(raw: unknown, fileCount: number): ManifestEntry[] {
  if (typeof raw !== 'string') throw new Error('Upload manifest is required.');
  const list: unknown = JSON.parse(raw);
  if (!Array.isArray(list) || list.length < 1 || list.length > maxFiles) throw new Error('Choose between 1 and 4 profile photos.');
  const used = new Set<number>();
  const kept = new Set<string>();
  const entries = list.map((item: unknown): ManifestEntry => {
    if (!item || typeof item !== 'object' || Object.keys(item).length !== 1) throw new Error('Invalid photo selection.');
    if ('retain' in item && isProfilePhotoRef(item.retain) && !kept.has(item.retain)) {
      kept.add(item.retain);
      return { retain: item.retain };
    }
    if ('upload' in item && typeof item.upload === 'number' && Number.isInteger(item.upload) && item.upload >= 0 && item.upload < fileCount && !used.has(item.upload)) {
      used.add(item.upload);
      return { upload: item.upload };
    }
    throw new Error('Invalid photo selection.');
  });
  if (used.size !== fileCount) throw new Error('Unexpected image attachment.');
  return entries;
}

async function normalizeImage(file: Express.Multer.File): Promise<Buffer> {
  const image = sharp(file.buffer, { limitInputPixels: maxPixels, failOn: 'warning', sequentialRead: true });
  const info = await image.metadata();
  const mime = info.format === 'jpeg' ? 'image/jpeg' : info.format === 'png' ? 'image/png' : info.format === 'webp' ? 'image/webp' : '';
  const supplied = file.mimetype.toLowerCase();
  if (!mime || (supplied !== mime && supplied !== 'application/octet-stream') || !info.width || !info.height ||
      info.width * info.height > maxPixels || (info.pages ?? 1) !== 1) {
    throw new Error('Choose a JPEG, PNG, or WebP photo up to 24 megapixels.');
  }
  // Fully decode and normalize before accepting; sharp drops EXIF (including GPS).
  const jpeg = await image.autoOrient().resize(1440, 1440, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
  if (!jpeg.length || jpeg.length > maxFileBytes) throw new Error('The processed photo is too large.');
  return jpeg;
}

router.put('/', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.user!.id;
  if (!req.is('multipart/form-data')) {
    return res.status(415).json({ success: false, message: 'Send photos as a multipart upload.' });
  }
  const contentLength = Number(req.headers['content-length']);
  if (Number.isFinite(contentLength) && contentLength > maxRequestBytes) {
    return res.status(413).json({ success: false, message: 'Photo upload is too large. Use images under 5 MB each.' });
  }
  if (uploading.has(userId) || uploading.size >= maxConcurrentUploads) {
    return res.status(429).json({ success: false, message: 'Another photo upload is in progress. Try again shortly.' });
  }

  uploading.add(userId);
  let released = false;
  let bytesReceived = 0;
  const release = () => {
    if (released) return;
    released = true;
    uploading.delete(userId);
  };
  const count = (chunk: Buffer) => {
    bytesReceived += chunk.length;
    if (bytesReceived <= maxRequestBytes || res.headersSent) return;
    res.set('Connection', 'close').status(413).json({ success: false, message: 'Photo upload is too large.' });
    res.once('finish', () => req.destroy());
  };
  req.on('data', count);
  req.once('aborted', release);
  try {
    try {
      await receive(req, res);
    } catch (error) {
      if (req.aborted || res.headersSent) return;
      const tooLarge = error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE';
      return res.status(tooLarge ? 413 : 400).json({
        success: false, message: tooLarge ? 'Each photo must be under 5 MB.' : 'The photo upload was not valid.',
      });
    }

    const files = (req.files as Express.Multer.File[] | undefined) ?? [];
    let manifest: ManifestEntry[];
    try {
      manifest = parseManifest(req.body?.manifest, files.length);
    } catch (error) {
      return res.status(400).json({ success: false, message: error instanceof SyntaxError ? 'Invalid photo selection.' : (error as Error).message });
    }
    const entries: ({ retain: string } | { jpeg: Buffer })[] = [];
    try {
      for (const entry of manifest) {
        entries.push('retain' in entry ? entry : { jpeg: await normalizeImage(files[entry.upload]) });
      }
    } catch {
      return res.status(422).json({ success: false, message: 'A photo was invalid. Use a JPEG, PNG, or WebP image up to 24 megapixels.' });
    }

    if (req.aborted || res.headersSent) return;
    try {
      const data = replaceProfilePhotos(userId, entries);
      return res.json({ success: true, data });
    } catch (error) {
      if ((error as { status?: number }).status === 409) {
        return res.status(409).json({ success: false, message: (error as Error).message });
      }
      console.error('[ProfilePhotos] Storage update failed');
      return res.status(500).json({ success: false, message: 'Photos could not be saved. Please retry.' });
    }
  } finally {
    req.off('data', count);
    req.off('aborted', release);
    release();
  }
});

router.get('/:id/content', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
  const id = req.params.id;
  if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/i.test(id)) return res.sendStatus(404);
  const bytes = readProfilePhoto(req.user!.id, id);
  if (!bytes) return res.sendStatus(404);
  res.set({
    'Cache-Control': 'private, no-store, max-age=0',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'Content-Type': 'image/jpeg',
  });
  return res.end(Buffer.from(bytes));
});

export default router;
