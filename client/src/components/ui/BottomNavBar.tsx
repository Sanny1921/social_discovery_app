import React from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import { Text } from './AppText';
import { useRouter, usePathname } from 'expo-router';
import { Compass, Heart, MessageSquare, User } from 'lucide-react-native';
import { Colors } from '../../constants/theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function BottomNavBar() {
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();

  const navItems = [
    {
      name: 'Explore',
      route: '/explore',
      icon: Compass,
    },
    {
      name: 'Matches',
      route: '/talk-now',
      icon: Heart,
    },
    {
      name: 'Chats',
      route: '/chats',
      icon: MessageSquare,
    },
    {
      name: 'Profile',
      route: '/profile',
      icon: User,
    },
  ];

  return (
    <View style={[styles.container, { paddingBottom: Math.max(12, insets.bottom) }]}>
      {navItems.map((item) => {
        const Icon = item.icon;
        // Check if the current route matches the tab route
        const isActive = (pathname || '').startsWith(item.route);

        return (
          <Pressable
            key={item.route}
            onPress={() => router.replace(item.route as any)}
            style={styles.navButton}
          >
            <View style={[styles.activeDot, !isActive && { opacity: 0 }]} />
            <Icon
              size={22}
              color={isActive ? Colors.pink : Colors.textMuted}
              strokeWidth={isActive ? 2.5 : 2}
            />
            <Text style={[styles.navText, isActive ? styles.activeNavText : styles.inactiveNavText]}>
              {item.name}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    backgroundColor: Colors.white,
    borderTopWidth: 0,
    paddingTop: 8,
    justifyContent: 'space-around',
    alignItems: 'center',
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 100,
  },
  navButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: 56,
  },
  activeDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: Colors.pink,
    marginBottom: 3,
  },
  navText: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  activeNavText: {
    color: Colors.pink,
  },
  inactiveNavText: {
    color: Colors.textMuted,
  },
});
