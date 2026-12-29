import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import RNFS from 'react-native-fs';
import Pdf from 'react-native-pdf';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AlertCircle, Lock } from 'lucide-react-native';
import { RootStackParamList } from '../navigation/types';
import { useTheme } from '../theme/useTheme';
import { normalizeFsPath } from '../utils/tempCache';

type Props = NativeStackScreenProps<RootStackParamList, 'PdfViewer'>;

function toFileUri(pathOrUri: string): string {
  if (pathOrUri.startsWith('file://') || pathOrUri.startsWith('content://')) {
    return pathOrUri;
  }
  return `file://${pathOrUri}`;
}

/**
 * Offline PDF Viewer Screen (Screen 5 of 7):
 * Renders PDFs locally via react-native-pdf with pinch-to-zoom, page counter,
 * and an ephemeral in-memory Password Prompt Modal for encrypted PDFs
 * (password is never persisted and cleared on unmount).
 */
export function PdfViewerScreen({ route, navigation }: Props) {
  const theme = useTheme();
  const fileUri = toFileUri(route.params.filePath);
  const lowerPath = route.params.filePath.toLowerCase();
  const isTextFile = lowerPath.endsWith('.txt');
  const isImageFile =
    lowerPath.endsWith('.jpg') || lowerPath.endsWith('.jpeg') || lowerPath.endsWith('.png');

  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [password, setPassword] = useState('');
  const [draftPassword, setDraftPassword] = useState('');
  const [passwordModalVisible, setPasswordModalVisible] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [viewerError, setViewerError] = useState<string | null>(null);
  const [textContent, setTextContent] = useState<string | null>(null);

  useEffect(() => {
    if (!isTextFile) {
      return;
    }
    let active = true;
    RNFS.readFile(normalizeFsPath(route.params.filePath), 'utf8')
      .then((content) => {
        if (active) {
          setTextContent(content);
          setViewerError(null);
        }
      })
      .catch(() => {
        if (active) {
          setViewerError('Could not read text output file.');
        }
      });
    return () => {
      active = false;
    };
  }, [isTextFile, route.params.filePath]);

  // Security 4.3: Wipe volatile password state immediately on screen unmount
  useEffect(() => {
    return () => {
      setPassword('');
      setDraftPassword('');
    };
  }, []);

  const handlePdfError = (rawError: object) => {
    const message =
      rawError instanceof Error
        ? rawError.message.toLowerCase()
        : JSON.stringify(rawError).toLowerCase();

    if (
      message.includes('password') ||
      message.includes('encrypt') ||
      message.includes('locked')
    ) {
      setPasswordError(
        password ? 'Incorrect password. Please try again.' : null,
      );
      setPasswordModalVisible(true);
      return;
    }

    setViewerError('Corrupted PDF file.');
  };

  const handleUnlock = () => {
    if (!draftPassword) {
      setPasswordError('Enter the PDF password.');
      return;
    }
    setPasswordError(null);
    setPassword(draftPassword);
    setDraftPassword('');
    setPasswordModalVisible(false);
  };

  return (
    <SafeAreaView
      edges={['bottom']}
      style={[styles.safeArea, { backgroundColor: theme.background }]}
    >
      {viewerError ? (
        <View style={styles.errorContainer}>
          <View
            style={[
              styles.errorCard,
              { backgroundColor: theme.dangerTint, borderColor: theme.danger },
            ]}
          >
            <AlertCircle size={26} color={theme.danger} />
            <Text style={[styles.errorTitle, { color: theme.textPrimary }]}>
              {viewerError}
            </Text>
            <Pressable
              onPress={() => navigation.goBack()}
              style={[styles.backBtn, { backgroundColor: theme.primary }]}
            >
              <Text style={styles.backBtnText}>Go Back</Text>
            </Pressable>
          </View>
        </View>
      ) : isTextFile ? (
        <ScrollView
          contentContainerStyle={styles.textScrollContent}
          showsVerticalScrollIndicator
        >
          <View
            style={[
              styles.textCard,
              { backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
            ]}
          >
            <Text style={[styles.textHint, { color: theme.textSecondary }]}>
              Extracted Text (Tap and hold to select &amp; copy)
            </Text>
            <Text selectable style={[styles.textBody, { color: theme.textPrimary }]}>
              {textContent ?? 'Loading extracted text...'}
            </Text>
          </View>
        </ScrollView>
      ) : isImageFile ? (
        <View style={styles.viewerWrap}>
          <Image
            source={{ uri: fileUri }}
            resizeMode="contain"
            onError={() => setViewerError('Could not load exported image.')}
            style={styles.imageView}
          />
        </View>
      ) : (
        <View style={styles.viewerWrap}>
          <Pdf
            key={password ? 'unlocked' : 'initial'}
            source={{ uri: fileUri, cache: false }}
            password={password}
            minScale={1.0}
            maxScale={4.0}
            enableDoubleTapZoom
            enablePaging={false}
            spacing={8}
            trustAllCerts={false}
            renderActivityIndicator={() => (
              <ActivityIndicator size="large" color={theme.primary} />
            )}
            onLoadComplete={(numberOfPages) => {
              setTotalPages(numberOfPages);
              setViewerError(null);
            }}
            onPageChanged={(page, numberOfPages) => {
              setCurrentPage(page);
              setTotalPages(numberOfPages);
            }}
            onError={handlePdfError}
            style={[styles.pdfView, { backgroundColor: theme.background }]}
          />

          {totalPages > 0 && (
            <View
              testID="pdf-page-counter"
              style={[
                styles.pageBadge,
                { backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
              ]}
            >
              <Text style={[styles.pageBadgeText, { color: theme.textPrimary }]}>
                Page {currentPage} of {totalPages}
              </Text>
            </View>
          )}
        </View>
      )}

      {/* Local Ephemeral Password Modal (never persisted) */}
      <Modal
        visible={passwordModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setPasswordModalVisible(false);
          navigation.goBack();
        }}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              { backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
            ]}
          >
            <View style={styles.modalHeader}>
              <Lock size={20} color={theme.primary} />
              <Text style={[styles.modalTitle, { color: theme.textPrimary }]}>
                This PDF is password protected.
              </Text>
            </View>

            <Text style={[styles.modalDesc, { color: theme.textSecondary }]}>
              Enter the password locally to unlock. Passwords are held only in RAM and never stored.
            </Text>

            <TextInput
              testID="pdf-password-input"
              value={draftPassword}
              onChangeText={(text) => {
                setPasswordError(null);
                setDraftPassword(text);
              }}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="Enter PDF password"
              placeholderTextColor={theme.textSecondary}
              style={[
                styles.passwordInput,
                {
                  backgroundColor: theme.background,
                  borderColor: passwordError ? theme.danger : theme.surfaceBorder,
                  color: theme.textPrimary,
                },
              ]}
            />

            {passwordError && (
              <Text style={[styles.modalError, { color: theme.danger }]}>
                {passwordError}
              </Text>
            )}

            <View style={styles.modalActions}>
              <Pressable
                onPress={() => {
                  setDraftPassword('');
                  setPasswordModalVisible(false);
                  navigation.goBack();
                }}
                style={[styles.modalCancelBtn, { borderColor: theme.surfaceBorder }]}
              >
                <Text style={{ color: theme.textSecondary }}>Cancel</Text>
              </Pressable>

              <Pressable
                testID="pdf-password-submit"
                onPress={handleUnlock}
                style={[styles.modalUnlockBtn, { backgroundColor: theme.primary }]}
              >
                <Text style={styles.modalUnlockText}>Unlock</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  viewerWrap: { flex: 1, position: 'relative' },
  imageView: { flex: 1, width: '100%', height: '100%' },
  textScrollContent: { padding: 16 },
  textCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  textHint: { fontSize: 12, fontWeight: '600' },
  textBody: { fontSize: 15, lineHeight: 23 },
  pdfView: { flex: 1, width: '100%', height: '100%' },
  pageBadge: {
    position: 'absolute',
    bottom: 20,
    alignSelf: 'center',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
    elevation: 2,
  },
  pageBadgeText: { fontSize: 13, fontWeight: '700' },
  errorContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  errorCard: {
    width: '100%',
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
    gap: 12,
  },
  errorTitle: { fontSize: 16, fontWeight: '700', textAlign: 'center' },
  backBtn: {
    minHeight: 48,
    paddingHorizontal: 20,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    borderRadius: 18,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  modalHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  modalTitle: { flex: 1, fontSize: 16, fontWeight: '700' },
  modalDesc: { fontSize: 13, lineHeight: 19 },
  passwordInput: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 16,
  },
  modalError: { fontSize: 13, fontWeight: '600' },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 4,
  },
  modalCancelBtn: {
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalUnlockBtn: {
    minHeight: 48,
    paddingHorizontal: 20,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalUnlockText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
});
