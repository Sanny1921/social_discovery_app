import React from 'react';
import { View, Image, StyleSheet, ViewStyle } from 'react-native';
import ProfileImage from './ProfileImage';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, Gradients } from '../../constants/theme';

interface AvatarProps {
  source?: string;
  uri?: string;
  size?: number;
  showOnlineStatus?: boolean;
  online?: boolean;
  border?: boolean;
  borderColor?: string;
  style?: ViewStyle;
}

export default function Avatar({
  source,
  uri,
  size = 50,
  showOnlineStatus = false,
  online = false,
  border = false,
  borderColor = Colors.pink,
  style,
}: AvatarProps) {
  const containerStyle = {
    width: size,
    height: size,
    borderRadius: size / 2,
  };

  const imageStyle = {
    width: size,
    height: size,
    borderRadius: size / 2,
    borderWidth: border ? 2 : 0,
    borderColor: border ? borderColor : 'transparent',
  };

  const badgeSize = Math.max(10, size * 0.22);
  const badgeStyle = {
    width: badgeSize,
    height: badgeSize,
    borderRadius: badgeSize / 2,
    bottom: 0,
    right: 0,
    backgroundColor: online ? Colors.success : Colors.textMuted,
  };

  const avatarUri = uri || source;
  // Support remote HTTP, local file://, content://, data: and local path URIs
  const isUriString =
    typeof avatarUri === 'string' &&
    (avatarUri.startsWith('http') ||
      avatarUri.startsWith('file') ||
      avatarUri.startsWith('content') ||
      avatarUri.startsWith('data:') ||
      avatarUri.startsWith('blob:') ||
      avatarUri.startsWith('/') ||
      avatarUri.includes('/'));

  const hasImage = isUriString || typeof avatarUri === 'number';
  const imageSource = isUriString ? { uri: avatarUri } : (avatarUri as any);

  return (
    <View style={[styles.container, containerStyle, style]}>
      {isUriString ? (
        <ProfileImage uri={avatarUri} style={imageStyle} resizeMode="cover" />
      ) : hasImage ? (
        <Image
          source={imageSource}
          style={imageStyle}
          resizeMode="cover"
        />
      ) : (
        <LinearGradient
          colors={Gradients.avatar}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[imageStyle, { overflow: 'hidden' }]}
        />
      )}
      {showOnlineStatus && <View style={[styles.badge, badgeStyle]} />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    borderWidth: 1.5,
    borderColor: Colors.white,
  },
});
