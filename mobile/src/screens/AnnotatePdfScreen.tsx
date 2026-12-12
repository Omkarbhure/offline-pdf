import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { G, Path, Rect } from 'react-native-svg';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Highlighter,
  PenTool,
  Redo2,
  Signature as SignatureIcon,
  Type,
  Undo2,
} from 'lucide-react-native';
import { SignaturePadModal, pointsToSvgPath } from '../components/SignaturePadModal';
import { RootStackParamList } from '../navigation/types';
import { addHistoryItem } from '../services/historyService';
import {
  PdfAnnotation,
  SavedSignature,
  ScreenPoint,
  ViewportSize,
  applyAnnotationsToPdf,
} from '../services/pdf/annotationService';
import { useAppStore } from '../store/useAppStore';
import { useTheme } from '../theme/useTheme';
import { formatBytes } from '../utils/formatters';

type Props = NativeStackScreenProps<RootStackParamList, 'AnnotatePdf'>;
type AnnotationTool = 'draw' | 'highlight' | 'text' | 'signature';

/**
 * Digital Signatures & Page Annotation Editor (v2 Roadmap):
 * Supports freehand draw/highlight, text notes, and vector signature placement
 * with Undo/Redo and bottom-left pdf-lib coordinate flattening.
 */
export function AnnotatePdfScreen({ navigation }: Props) {
  const theme = useTheme();
  const selectedFiles = useAppStore((state) => state.selectedFiles);
  const prependHistoryItem = useAppStore((state) => state.prependHistoryItem);
  const targetFile = selectedFiles[0];

  const [activeTool, setActiveTool] = useState<AnnotationTool>('draw');
  const [pageIndex, setPageIndex] = useState(0);
  const [totalPages] = useState(Math.max(1, targetFile?.pageCount ?? 1));
  const [annotations, setAnnotations] = useState<PdfAnnotation[]>([]);
  const [redoStack, setRedoStack] = useState<PdfAnnotation[]>([]);
  const [activePoints, setActivePoints] = useState<ScreenPoint[]>([]);
  const [viewport, setViewport] = useState<ViewportSize>({ width: 320, height: 452 });

  const [signatureModalVisible, setSignatureModalVisible] = useState(false);
  const [pendingSignature, setPendingSignature] = useState<SavedSignature | null>(null);
  const [textModalPoint, setTextModalPoint] = useState<ScreenPoint | null>(null);
  const [draftText, setDraftText] = useState('');
  const [saving, setSaving] = useState(false);

  const activeToolRef = useRef(activeTool);
  activeToolRef.current = activeTool;
  const pageIndexRef = useRef(pageIndex);
  pageIndexRef.current = pageIndex;
  const pendingSignatureRef = useRef(pendingSignature);
  pendingSignatureRef.current = pendingSignature;
  const activePointsRef = useRef<ScreenPoint[]>([]);

  const pushAnnotation = (item: PdfAnnotation) => {
    setAnnotations((prev) => [...prev, item]);
    setRedoStack([]);
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => !saving,
        onMoveShouldSetPanResponder: () =>
          !saving && (activeToolRef.current === 'draw' || activeToolRef.current === 'highlight'),
        onPanResponderGrant: (evt) => {
          const { locationX, locationY } = evt.nativeEvent;
          const toolNow = activeToolRef.current;

          if (toolNow === 'text') {
            setTextModalPoint({ x: locationX, y: locationY });
            return;
          }

          if (toolNow === 'signature') {
            const sig = pendingSignatureRef.current;
            if (!sig) {
              setSignatureModalVisible(true);
              return;
            }
            const width = 140;
            const height = 64;
            pushAnnotation({
              id: `ann_sig_${Date.now()}`,
              kind: 'signature',
              pageIndex: pageIndexRef.current,
              bounds: {
                x: Math.max(4, locationX - width / 2),
                y: Math.max(4, locationY - height / 2),
                width,
                height,
              },
              signature: sig,
            });
            return;
          }

          const start = [{ x: locationX, y: locationY }];
          activePointsRef.current = start;
          setActivePoints(start);
        },
        onPanResponderMove: (evt) => {
          const toolNow = activeToolRef.current;
          if (toolNow !== 'draw' && toolNow !== 'highlight') {
            return;
          }
          const { locationX, locationY } = evt.nativeEvent;
          const next = [...activePointsRef.current, { x: locationX, y: locationY }];
          activePointsRef.current = next;
          setActivePoints(next);
        },
        onPanResponderRelease: () => {
          const toolNow = activeToolRef.current;
          if (toolNow !== 'draw' && toolNow !== 'highlight') {
            return;
          }
          const points = activePointsRef.current;
          if (points.length > 0) {
            pushAnnotation({
              id: `ann_${toolNow}_${Date.now()}`,
              kind: toolNow,
              pageIndex: pageIndexRef.current,
              colorHex: toolNow === 'highlight' ? '#FACC15' : '#2563EB',
              strokeWidth: toolNow === 'highlight' ? 16 : 3,
              points:
                points.length === 1
                  ? [points[0], { x: points[0].x + 0.5, y: points[0].y + 0.5 }]
                  : points,
            });
          }
          activePointsRef.current = [];
          setActivePoints([]);
        },
      }),
    [saving],
  );

  const handleUndo = () => {
    setAnnotations((prev) => {
      if (prev.length === 0) {
        return prev;
      }
      const popped = prev[prev.length - 1];
      setRedoStack((r) => [popped, ...r]);
      return prev.slice(0, -1);
    });
  };

  const handleRedo = () => {
    setRedoStack((prev) => {
      if (prev.length === 0) {
        return prev;
      }
      const [first, ...rest] = prev;
      setAnnotations((a) => [...a, first]);
      return rest;
    });
  };

  const handleConfirmText = () => {
    if (textModalPoint && draftText.trim()) {
      pushAnnotation({
        id: `ann_txt_${Date.now()}`,
        kind: 'text',
        pageIndex,
        position: textModalPoint,
        text: draftText.trim(),
        fontSize: 15,
        colorHex: '#0F172A',
      });
    }
    setDraftText('');
    setTextModalPoint(null);
  };

  const handleApplyAndSave = async () => {
    if (!targetFile) {
      Alert.alert('No PDF Selected', 'Pick a PDF file first.');
      return;
    }

    setSaving(true);
    const controller = new AbortController();
    try {
      const result = await applyAnnotationsToPdf(
        targetFile.uri,
        annotations,
        viewport,
        undefined,
        controller.signal,
      );

      const historyEntry = {
        id: `hist_ann_${Date.now()}`,
        operationType: 'ANNOTATE_PDF' as const,
        inputNames: [targetFile.name],
        outputPath: result.outputPath,
        outputSizeBytes: result.outputSizeBytes,
        createdAt: Date.now(),
      };
      await addHistoryItem(historyEntry);
      prependHistoryItem(historyEntry);

      Alert.alert(
        'PDF Saved Locally',
        `Saved annotated PDF (${formatBytes(result.outputSizeBytes)}).`,
        [
          {
            text: 'Open Viewer',
            onPress: () =>
              navigation.navigate('PdfViewer', {
                filePath: result.outputPath,
                title: `Annotated ${targetFile.name}`,
              }),
          },
          { text: 'Done', onPress: () => navigation.goBack() },
        ],
      );
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to save annotations.';
      Alert.alert('Annotation Error', msg);
    } finally {
      setSaving(false);
    }
  };

  const pageAnnotations = annotations.filter((a) => a.pageIndex === pageIndex);

  const renderToolPill = (
    id: AnnotationTool,
    label: string,
    icon: React.ReactNode,
    onCustomPress?: () => void,
  ) => {
    const active = activeTool === id;
    return (
      <Pressable
        key={id}
        onPress={() => {
          setActiveTool(id);
          onCustomPress?.();
        }}
        accessibilityRole="button"
        style={[
          styles.toolPill,
          {
            backgroundColor: active ? theme.primary : theme.surface,
            borderColor: active ? theme.primary : theme.surfaceBorder,
          },
        ]}
      >
        {icon}
        <Text
          style={[
            styles.toolPillText,
            active ? styles.toolPillTextActive : { color: theme.textPrimary },
          ]}
        >
          {label}
        </Text>
      </Pressable>
    );
  };

  return (
    <SafeAreaView
      edges={['bottom']}
      style={[styles.safeArea, { backgroundColor: theme.background }]}
    >
      {/* Top Annotation Toolbar */}
      <View
        style={[
          styles.toolbar,
          { backgroundColor: theme.surface, borderBottomColor: theme.surfaceBorder },
        ]}
      >
        <View style={styles.toolRow}>
          {renderToolPill(
            'draw',
            'Draw',
            <PenTool size={15} color={activeTool === 'draw' ? '#FFFFFF' : theme.textPrimary} />,
          )}
          {renderToolPill(
            'highlight',
            'Highlight',
            <Highlighter
              size={15}
              color={activeTool === 'highlight' ? '#FFFFFF' : theme.textPrimary}
            />,
          )}
          {renderToolPill(
            'text',
            'Add Text',
            <Type size={15} color={activeTool === 'text' ? '#FFFFFF' : theme.textPrimary} />,
          )}
          {renderToolPill(
            'signature',
            'Sign',
            <SignatureIcon
              size={15}
              color={activeTool === 'signature' ? '#FFFFFF' : theme.textPrimary}
            />,
            () => setSignatureModalVisible(true),
          )}
        </View>

        <View style={styles.historyControls}>
          <Pressable
            onPress={handleUndo}
            disabled={annotations.length === 0}
            accessibilityLabel="Undo annotation"
            style={[
              styles.undoBtn,
              { borderColor: theme.surfaceBorder },
              annotations.length === 0 ? styles.disabledControl : styles.enabledControl,
            ]}
          >
            <Undo2 size={18} color={theme.textPrimary} />
          </Pressable>
          <Pressable
            onPress={handleRedo}
            disabled={redoStack.length === 0}
            accessibilityLabel="Redo annotation"
            style={[
              styles.undoBtn,
              { borderColor: theme.surfaceBorder },
              redoStack.length === 0 ? styles.disabledControl : styles.enabledControl,
            ]}
          >
            <Redo2 size={18} color={theme.textPrimary} />
          </Pressable>

          <View style={styles.pageNav}>
            <Pressable
              onPress={() => setPageIndex((p) => Math.max(0, p - 1))}
              disabled={pageIndex === 0}
              style={styles.pageBtn}
            >
              <ChevronLeft size={18} color={theme.textPrimary} />
            </Pressable>
            <Text style={[styles.pageLabel, { color: theme.textSecondary }]}>
              Page {pageIndex + 1} / {totalPages}
            </Text>
            <Pressable
              onPress={() => setPageIndex((p) => Math.min(totalPages - 1, p + 1))}
              disabled={pageIndex >= totalPages - 1}
              style={styles.pageBtn}
            >
              <ChevronRight size={18} color={theme.textPrimary} />
            </Pressable>
          </View>
        </View>
      </View>

      {/* Interactive Page Surface */}
      <View style={styles.stageWrap}>
        <View
          onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            if (width > 0 && height > 0) {
              setViewport({ width, height });
            }
          }}
          {...panResponder.panHandlers}
          style={[
            styles.pageCanvas,
            styles.paperBackground,
            { borderColor: theme.surfaceBorder },
          ]}
        >
          <Text style={styles.canvasDocHint} numberOfLines={1}>
            {targetFile?.name ?? 'PDF Page'} ·{' '}
            {activeTool === 'signature' && pendingSignature
              ? 'Tap page to place signature'
              : activeTool === 'text'
                ? 'Tap page to add text'
                : 'Drag on page to annotate'}
          </Text>

          <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
            {pageAnnotations.map((ann) => {
              if (ann.kind === 'draw' || ann.kind === 'highlight') {
                return (
                  <Path
                    key={ann.id}
                    d={pointsToSvgPath(ann.points)}
                    stroke={ann.colorHex}
                    strokeWidth={ann.strokeWidth}
                    strokeOpacity={ann.kind === 'highlight' ? 0.35 : 1}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                );
              }
              if (ann.kind === 'signature') {
                const scaleX = ann.bounds.width / Math.max(1, ann.signature.canvasWidth);
                const scaleY = ann.bounds.height / Math.max(1, ann.signature.canvasHeight);
                return (
                  <G
                    key={ann.id}
                    x={ann.bounds.x}
                    y={ann.bounds.y}
                    scaleX={scaleX}
                    scaleY={scaleY}
                  >
                    <Rect
                      x={0}
                      y={0}
                      width={ann.signature.canvasWidth}
                      height={ann.signature.canvasHeight}
                      stroke="#2563EB"
                      strokeDasharray="6 4"
                      strokeWidth={1.5}
                      fill="none"
                    />
                    {ann.signature.strokes.map((s, idx) => (
                      <Path
                        key={`${ann.id}-s-${idx}`}
                        d={pointsToSvgPath(s.points)}
                        stroke={s.colorHex}
                        strokeWidth={s.strokeWidth}
                        strokeLinecap="round"
                        fill="none"
                      />
                    ))}
                  </G>
                );
              }
              return null;
            })}
            {activePoints.length > 0 && (
              <Path
                d={pointsToSvgPath(activePoints)}
                stroke={activeTool === 'highlight' ? '#FACC15' : '#2563EB'}
                strokeWidth={activeTool === 'highlight' ? 16 : 3}
                strokeOpacity={activeTool === 'highlight' ? 0.35 : 1}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
            )}
          </Svg>

          {pageAnnotations
            .filter((a): a is Extract<PdfAnnotation, { kind: 'text' }> => a.kind === 'text')
            .map((txt) => (
              <View
                key={txt.id}
                pointerEvents="none"
                style={[styles.textTag, { left: txt.position.x, top: txt.position.y }]}
              >
                <Text style={styles.textTagValue}>{txt.text}</Text>
              </View>
            ))}
        </View>
      </View>

      {/* Sticky Bottom Emerald Green CTA */}
      <View
        style={[
          styles.stickyFooter,
          { backgroundColor: theme.surface, borderTopColor: theme.surfaceBorder },
        ]}
      >
        <Pressable
          onPress={handleApplyAndSave}
          disabled={saving || !targetFile}
          accessibilityRole="button"
          accessibilityLabel="Apply and Save PDF"
          style={({ pressed }) => [
            styles.saveButton,
            {
              backgroundColor: pressed ? theme.successPressed : theme.success,
              opacity: saving || !targetFile ? 0.65 : 1,
            },
          ]}
        >
          {saving ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Check size={18} color="#FFFFFF" strokeWidth={2.5} />
          )}
          <Text style={styles.saveButtonText}>
            {saving ? 'Flattening Annotations...' : 'Apply & Save PDF'}
          </Text>
        </Pressable>
      </View>

      {/* Signature Pad Modal */}
      <SignaturePadModal
        visible={signatureModalVisible}
        onClose={() => setSignatureModalVisible(false)}
        onConfirm={(sig) => {
          setPendingSignature(sig);
          setActiveTool('signature');
          setSignatureModalVisible(false);
        }}
      />

      {/* Add Text Prompt Modal */}
      <Modal
        visible={textModalPoint !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setTextModalPoint(null)}
      >
        <View style={styles.textModalBackdrop}>
          <View
            style={[
              styles.textModalCard,
              { backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
            ]}
          >
            <Text style={[styles.textModalTitle, { color: theme.textPrimary }]}>
              Add Text Note
            </Text>
            <TextInput
              value={draftText}
              onChangeText={setDraftText}
              placeholder="Enter annotation text..."
              placeholderTextColor={theme.textSecondary}
              autoFocus
              style={[
                styles.textModalInput,
                {
                  borderColor: theme.surfaceBorder,
                  color: theme.textPrimary,
                  backgroundColor: theme.background,
                },
              ]}
            />
            <View style={styles.textModalActions}>
              <Pressable
                onPress={() => {
                  setDraftText('');
                  setTextModalPoint(null);
                }}
                style={[styles.modalBtn, { borderColor: theme.surfaceBorder }]}
              >
                <Text style={{ color: theme.textSecondary }}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={handleConfirmText}
                style={[styles.modalBtnPrimary, { backgroundColor: theme.primary }]}
              >
                <Text style={styles.modalBtnPrimaryText}>Place Text</Text>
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
  toolbar: {
    borderBottomWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  toolRow: {
    flexDirection: 'row',
    gap: 6,
  },
  toolPill: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 6,
  },
  toolPillText: { fontSize: 12, fontWeight: '700' },
  toolPillTextActive: { color: '#FFFFFF' },
  historyControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  undoBtn: {
    minWidth: 48,
    minHeight: 48,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledControl: { opacity: 0.4 },
  enabledControl: { opacity: 1 },
  paperBackground: { backgroundColor: '#FFFFFF' },
  pageNav: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  pageBtn: {
    minWidth: 40,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageLabel: { fontSize: 12, fontWeight: '600' },
  stageWrap: {
    flex: 1,
    padding: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageCanvas: {
    width: '100%',
    height: '100%',
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  canvasDocHint: {
    margin: 10,
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  textTag: {
    position: 'absolute',
    backgroundColor: 'rgba(239, 246, 255, 0.92)',
    borderColor: '#2563EB',
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  textTagValue: { fontSize: 13, fontWeight: '600', color: '#0F172A' },
  stickyFooter: {
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  saveButton: {
    minHeight: 48,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  saveButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  textModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  textModalCard: {
    width: '100%',
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  textModalTitle: { fontSize: 16, fontWeight: '700' },
  textModalInput: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 16,
  },
  textModalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
  },
  modalBtn: {
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBtnPrimary: {
    minHeight: 48,
    paddingHorizontal: 18,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBtnPrimaryText: { color: '#FFFFFF', fontWeight: '700' },
});
