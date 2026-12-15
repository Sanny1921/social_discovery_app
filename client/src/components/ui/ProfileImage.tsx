import React, { useEffect, useState } from 'react';
import { Image, ImageProps, Platform } from 'react-native';
import { Image as ExpoImage, type ImageProps as ExpoImageProps } from 'expo-image';
import { isManagedProfilePhoto, manageablePhotoUrl } from '../../services/profilePhotos';
import { getAccessToken } from '../../utils/storage';

type Props = Omit<ImageProps, 'source'> & { uri: string };

export default function ProfileImage({ uri, resizeMode, ...props }: Props) {
  const managed = isManagedProfilePhoto(uri);
  const [privateSource, setPrivateSource] = useState<{ reference: string; uri: string; headers?: Record<string, string> } | null>(null);
  useEffect(() => {
    if (!managed) return;
    let active = true;
    let blobUrl: string | undefined;
    const controller = new AbortController();
    void (async () => {
      const token = await getAccessToken();
      const url = manageablePhotoUrl(uri);
      if (!active || !url || !token) return;
      const headers = { Authorization: `Bearer ${token}` };
      if (Platform.OS === 'web') {
        const response = await fetch(url, { headers, signal: controller.signal, cache: 'no-store' });
        if (!response.ok || !active) return;
        const blob = await response.blob();
        if (!active) return;
        blobUrl = URL.createObjectURL(blob);
        setPrivateSource({ reference: uri, uri: blobUrl });
      } else {
        setPrivateSource({ reference: uri, uri: url, headers });
      }
    })().catch(() => { /* expired session, lost connectivity, or unavailable photo */ });
    return () => {
      active = false;
      controller.abort();
      if (blobUrl) URL.revokeObjectURL(blobUrl);
    };
  }, [uri, managed]);

  if (!managed) return <Image {...props} resizeMode={resizeMode} source={{ uri }} />;
  const current = privateSource?.reference === uri ? privateSource : null;
  if (Platform.OS === 'web') return <Image {...props} resizeMode={resizeMode} source={current ? { uri: current.uri } : undefined} />;
  return (
    <ExpoImage
      style={props.style as ExpoImageProps['style']}
      accessibilityLabel={props.accessibilityLabel}
      source={current ? { uri: current.uri, headers: current.headers } : null}
      cachePolicy="none"
      contentFit={resizeMode === 'contain' ? 'contain' : 'cover'}
    />
  );
}
