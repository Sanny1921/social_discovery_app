import React from 'react';
import { View, ScrollView, StyleSheet, TouchableOpacity, Platform, StatusBar } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { Text } from './ui/AppText';
import { Colors } from '../constants/theme';
import { safeBack, useSafeHardwareBack } from '../utils/navigation';
import type { LegalSection } from '../content/legal';

interface Props {
  title: string;
  updated: string;
  sections: LegalSection[];
  contactEmail: string;
}

/** Shared renderer for the Terms and the Privacy Policy screens. */
export default function LegalDocument({ title, updated, sections, contactEmail }: Props) {
  const router = useRouter();
  useSafeHardwareBack(router, '/settings');
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFF1F5" />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => safeBack(router, '/settings')} style={styles.backBtn} activeOpacity={0.7}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <ArrowLeft size={22} color="#2A1020" strokeWidth={2.2} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>{title}</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text accessibilityRole="header" style={styles.title}>{title}</Text>
        <Text style={styles.updated}>Last updated {updated}</Text>
        {sections.map((section) => (
          <View key={section.heading} style={styles.section}>
            <Text style={styles.heading}>{section.heading}</Text>
            {section.paragraphs.map((paragraph, index) => (
              <Text key={index} style={styles.paragraph}>{paragraph}</Text>
            ))}
          </View>
        ))}
        <Text style={styles.contact}>Questions: {contactEmail}</Text>
        <View style={{ height: Platform.OS === 'ios' ? 40 : 24 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFF1F5' },
  header: {
    height: 56, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: '#F7C6D8',
  },
  backBtn: {
    width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#F7C6D8',
  },
  headerTitle: { fontSize: 17, fontWeight: '800', color: Colors.text, flex: 1, textAlign: 'center' },
  content: { paddingHorizontal: 20, paddingTop: 20 },
  title: { fontSize: 24, fontWeight: '800', color: Colors.text, marginBottom: 4 },
  updated: { fontSize: 13, color: Colors.textSecondary, marginBottom: 18 },
  section: { marginBottom: 18 },
  heading: { fontSize: 15, fontWeight: '800', color: Colors.text, marginBottom: 6 },
  paragraph: { fontSize: 14, lineHeight: 21, color: '#4B3440', marginBottom: 8 },
  contact: { fontSize: 13, color: Colors.textSecondary, marginTop: 6 },
});
