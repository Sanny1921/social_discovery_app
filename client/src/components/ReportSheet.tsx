import React, { useState } from 'react';
import { View, StyleSheet, Modal, TouchableOpacity, ScrollView, Platform } from 'react-native';
import { Text, TextInput } from './ui/AppText';
import Button from './ui/Button';
import { Colors } from '../constants/theme';
import { REPORT_REASONS, submitReport, type ReportReason } from '../services/reports';

interface Props {
  visible: boolean;
  onClose: () => void;
  targetUserId: string;
  targetName?: string;
  messageId?: string;
  messagePreview?: string;
}

/**
 * One report sheet for both entry points: report a person, or report one
 * message. It posts to /api/reports and shows the outcome in place.
 */
export default function ReportSheet({ visible, onClose, targetUserId, targetName, messageId, messagePreview }: Props) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const reset = () => { setReason(null); setDetails(''); setError(''); setBusy(false); setSent(false); };
  const close = () => { reset(); onClose(); };

  const send = async () => {
    if (!reason || busy) return;
    setBusy(true);
    setError('');
    try {
      await submitReport({ targetUserId, reason, details: details.trim() || undefined, messageId });
      setSent(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The report could not be sent.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal transparent animationType="fade" visible={visible} onRequestClose={close}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {sent ? (
              <View>
                <Text accessibilityRole="header" style={styles.title}>Report sent</Text>
                <Text style={styles.subtitle}>
                  Thanks. We have the {messageId ? 'message' : 'profile'} and your reason, and we will review it.
                  You can block this person too if you do not want to hear from them again.
                </Text>
                <Button title="Done" onPress={close} />
              </View>
            ) : (
              <View>
                <Text accessibilityRole="header" style={styles.title}>
                  Report {targetName ? targetName : 'this person'}
                </Text>
                <Text style={styles.subtitle}>
                  {messageId
                    ? 'This message and the reason you pick go to our review queue.'
                    : 'The reason you pick goes to our review queue with this profile.'}
                </Text>
                {messageId && messagePreview ? (
                  <Text style={styles.preview} numberOfLines={3}>&quot;{messagePreview}&quot;</Text>
                ) : null}

                <Text style={styles.label}>What happened?</Text>
                {REPORT_REASONS.map((option) => (
                  <TouchableOpacity
                    key={option.id}
                    onPress={() => setReason(option.id)}
                    activeOpacity={0.8}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: reason === option.id }}
                    style={[styles.reasonRow, reason === option.id && styles.reasonRowActive]}
                  >
                    <View style={[styles.radio, reason === option.id && styles.radioOn]} />
                    <Text style={[styles.reasonText, reason === option.id && styles.reasonTextActive]}>{option.label}</Text>
                  </TouchableOpacity>
                ))}

                <Text style={styles.label}>Anything else? (optional)</Text>
                <TextInput
                  value={details}
                  onChangeText={setDetails}
                  placeholder="Add details that help us review this"
                  placeholderTextColor="#C9A9B8"
                  style={styles.detailsInput}
                  multiline
                  maxLength={1000}
                />
                {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
                <Button title={busy ? 'Sending...' : 'Send report'} onPress={send} disabled={!reason || busy} />
                <TouchableOpacity onPress={close} style={styles.cancel} disabled={busy}>
                  <Text style={styles.cancelText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1, backgroundColor: 'rgba(36,16,24,0.45)', alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 18, paddingVertical: Platform.OS === 'ios' ? 48 : 24,
  },
  card: { width: '100%', maxWidth: 520, maxHeight: '92%', backgroundColor: '#FFFFFF', borderRadius: 22, padding: 20 },
  title: { fontSize: 20, fontWeight: '800', color: Colors.text, marginBottom: 6 },
  subtitle: { fontSize: 14, lineHeight: 20, color: Colors.textSecondary, marginBottom: 12 },
  preview: { fontSize: 14, fontStyle: 'italic', color: '#4B3440', backgroundColor: '#FFF1F5', borderRadius: 10, padding: 10, marginBottom: 12 },
  label: { fontSize: 13, fontWeight: '700', color: Colors.textMuted, marginTop: 8, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.4 },
  reasonRow: {
    flexDirection: 'row', alignItems: 'center', paddingVertical: 11, paddingHorizontal: 12, borderRadius: 12,
    borderWidth: 1.5, borderColor: '#F3D7E1', marginBottom: 8, backgroundColor: '#FFFDFD',
  },
  reasonRowActive: { borderColor: Colors.pink, backgroundColor: '#FFF1F5' },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: '#D8B9C7', marginRight: 10 },
  radioOn: { borderColor: Colors.pink, backgroundColor: Colors.pink },
  reasonText: { fontSize: 14, color: '#4B3440', flex: 1 },
  reasonTextActive: { color: Colors.text, fontWeight: '700' },
  detailsInput: {
    minHeight: 74, borderWidth: 1.5, borderColor: '#F3D7E1', borderRadius: 12, paddingHorizontal: 12,
    paddingTop: 10, paddingBottom: 10, fontSize: 14, color: Colors.text, textAlignVertical: 'top',
  },
  error: { color: '#9D174D', marginTop: 10 },
  cancel: { alignItems: 'center', paddingVertical: 14 },
  cancelText: { color: Colors.textSecondary, fontWeight: '600' },
});
