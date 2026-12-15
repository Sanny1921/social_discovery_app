import { Platform } from 'react-native';
import type { ImagePickerAsset } from 'expo-image-picker';
import { getApiBaseUrl } from '../config/api';
import { getAccessToken } from '../utils/storage';

export type ProfilePhotoInput = string | ImagePickerAsset;
const maxFileBytes = 5 * 1024 * 1024;
const managedPhoto = /^\/api\/profile\/photos\/[a-f0-9-]{36}\/content$/i;

export const isManagedProfilePhoto = (uri: string) => managedPhoto.test(uri);
export const profilePhotoPreview = (photo: ProfilePhotoInput) => typeof photo === 'string' ? photo : photo.uri;
export const manageablePhotoUrl = (uri: string) => {
  const api = getApiBaseUrl();
  return api && isManagedProfilePhoto(uri) ? api.replace(/\/api\/?$/, '') + uri : '';
};

export async function uploadProfilePhotos(photos: ProfilePhotoInput[], progress?: (fraction: number) => void): Promise<string[]> {
  const token = await getAccessToken();
  const api = getApiBaseUrl();
  if (!token) throw new Error('Sign in to update your photos.');
  if (!api) throw new Error('The photo service is unavailable.');
  const form = new FormData();
  const manifest: ({ retain: string } | { upload: number })[] = [];
  let upload = 0;
  for (const photo of photos) {
    if (typeof photo === 'string') {
      manifest.push({ retain: photo });
      continue;
    }
    if (photo.fileSize && photo.fileSize > maxFileBytes) throw new Error('Each photo must be under 5 MB.');
    const filename = photo.fileName || `photo-${upload + 1}.jpg`;
    if (Platform.OS === 'web') {
      const file = photo.file || await (await fetch(photo.uri)).blob();
      if (file.size > maxFileBytes) throw new Error('Each photo must be under 5 MB.');
      form.append('images', file, filename);
    } else {
      // React Native FormData accepts a typed device-URI file part, and reads
      // the bytes when the request is sent. The URI never becomes a saved URL.
      form.append('images', { uri: photo.uri, name: filename, type: photo.mimeType || 'application/octet-stream' } as unknown as Blob);
    }
    manifest.push({ upload: upload++ });
  }
  form.append('manifest', JSON.stringify(manifest));

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', `${api}/profile/photos`);
    xhr.timeout = 60_000;
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) progress?.(Math.min(1, event.loaded / event.total));
    };
    xhr.onerror = () => reject(new Error('Photos could not be uploaded. Check your connection and retry.'));
    xhr.ontimeout = () => reject(new Error('The photo upload timed out. Please retry.'));
    xhr.onabort = () => reject(new Error('Photo upload was cancelled.'));
    xhr.onload = () => {
      try {
        const body = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300 && body.success === true && Array.isArray(body.data)) {
          progress?.(1);
          resolve(body.data);
        } else {
          reject(new Error(body.message || 'Photos could not be saved. Please retry.'));
        }
      } catch {
        reject(new Error('Could not read the photo upload response. Please retry.'));
      }
    };
    xhr.send(form);
  });
}
