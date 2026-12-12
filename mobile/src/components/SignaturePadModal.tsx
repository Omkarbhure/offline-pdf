import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Check, Lock, RotateCcw, Trash2, X } from 'lucide-react-native';
import {
  SavedSignature,
  ScreenPoint,
  SignatureStroke,
  deleteLocalSignature,
  loadSavedSignatures,
  saveLocalSignature,
} from '../services/pdf/annotationService';
import { useTheme } from '../theme/useTheme';

interface SignaturePadModalProps {
  visible: boolean;
  onClose: () => void;
  onConfirm: (signature: SavedSignature) => void;
}

const INK_COLORS = [
  { label: 'Black', hex: '#0F172A' },
  { label: 'Navy Blue', hex: '#1E3A8A' },
  { label: 'Crimson', hex: '#DC2626' },
] as const;

export function pointsToSvgPath(points: ScreenPoint[]): string {
  if (points.length === 0) {
    return '';
  }
  const [first, ...rest] = points;
  const commands = [`M ${first.x.toFixed(1)} ${first.y.toFixed(1)}`];
  for (const pt of rest) {
    commands.push(`L ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`);
  }
  return commands.join(' ');
}

/**
 * Vector signature drawing modal using react-native-svg + PanResponder with
 * local encrypted signature persistence (never synced to cloud).
 */
export function SignaturePadModal({
  visible,
  onClose,
  onConfirm,
}: SignaturePadModalProps) {
  const theme = useTheme();
  const [inkColor, setInkColor] = useState<string>(INK_COLORS[0].hex);
  const [strokes, setStrokes] = useState<SignatureStroke[]>([]);
  const [activePoints, setActivePoints] = useState<ScreenPoint[]>([]);
  const [saveLocally, setSaveLocally] = useState<boolean>(true);
  const [savedSignatures, setSavedSignatures] = useState<SavedSignature[]>([]);
  const [canvasSize, setCanvasSize] = useState({ width: 320, height: 190 });

  const inkColorRef = useRef(inkColor);
  inkColorRef.current = inkColor;
  const activePointsRef = useRef<ScreenPoint[]>([]);

  useEffect(() => {
    if (!visible) {
      return;
    }
    loadSavedSignatures()
      .then(setSavedSignatures)
      .catch(() => setSavedSignatures([]));
  }, [visible]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (evt) => {
          const { locationX, locationY } = evt.nativeEvent;
          const start = [{ x: locationX, y: locationY }];
          activePointsRef.current = start;
          setActivePoints(start);
        },
        onPanResponderMove: (evt) => {
          const { locationX, locationY } = evt.nativeEvent;
          const next = [...activePointsRef.current, { x: locationX, y: locationY }];
          activePointsRef.current = next;
          setActivePoints(next);
        },
        onPanResponderRelease: () => {
          const finished = activePointsRef.current;
          if (finished.length > 0) {
            const finalized: SignatureStroke = {
              colorHex: inkColorRef.current,
              strokeWidth: 3.2,
              points:
                finished.length === 1
                  ? [finished[0], { x: finished[0].x + 0.5, y: finished[0].y + 0.5 }]
                  : finished,
            };
            setStrokes((prev) => [...prev, finalized]);
          }
          activePointsRef.current = [];
          setActivePoints([]);
        },
        onPanResponderTerminate: () => {
          activePointsRef.current = [];
          setActivePoints([]);
        },
      }),
    [],
  );

  const handleClear = () => {
    setStrokes([]);
    setActivePoints([]);
  };

  const handleUndo = () => {
    setStrokes((prev) => prev.slice(0, -1));
  };

  const handleUseCurrentSignature = async () => {
    if (strokes.length === 0) {
      return;
    }
    const created: SavedSignature = {
      id: `sig_${Date.now()}`,
      label: `Signature ${new Date().toLocaleDateString()}`,
      createdAt: Date.now(),
      canvasWidth: canvasSize.width,
      canvasHeight: canvasSize.height,
      strokes,
    };
    if (saveLocally) {
      const updated = await saveLocalSignature(created);
      setSavedSignatures(updated);
    }
    handleClear();
    onConfirm(created);
  };

  const handleDeleteSaved = async (id: string) => {
    const updated = await deleteLocalSignature(id);
    setSavedSignatures(updated);
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.sheet,
            { backgroundColor: theme.surface, borderColor: theme.surfaceBorder },
          ]}
        >
          <View style={styles.header}>
            <Text style={[styles.title, { color: theme.textPrimary }]}>
              Draw Signature
            </Text>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close signature pad"
              style={styles.closeButton}
            >
              <X size={20} color={theme.textSecondary} />
            </Pressable>
          </View>

          {/* Ink Color Pills */}
          <View style={styles.colorRow}>
            {INK_COLORS.map((color) => {
              const selected = inkColor === color.hex;
              return (
                <Pressable
                  key={color.hex}
                  onPress={() => setInkColor(color.hex)}
                  accessibilityRole="button"
                  style={[
                    styles.colorPill,
                    {
                      borderColor: selected ? theme.primary : theme.surfaceBorder,
                      backgroundColor: selected ? theme.selectionTint : theme.background,
                    },
                  ]}
                >
                  <View style={[styles.colorDot, { backgroundColor: color.hex }]} />
                  <Text style={[styles.colorLabel, { color: theme.textPrimary }]}>
                    {color.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Vector Drawing Canvas */}
          <View
            onLayout={(e) => {
              const { width, height } = e.nativeEvent.layout;
              if (width > 0 && height > 0) {
                setCanvasSize({ width, height });
              }
            }}
            {...panResponder.panHandlers}
            style={[
              styles.canvasBox,
              styles.paperBackground,
              { borderColor: theme.surfaceBorder },
            ]}
          >
            <Svg width="100%" height="100%">
              {strokes.map((stroke, idx) => (
                <Path
                  key={`stroke-${idx}`}
                  d={pointsToSvgPath(stroke.points)}
                  stroke={stroke.colorHex}
                  strokeWidth={stroke.strokeWidth}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
              ))}
              {activePoints.length > 0 && (
                <Path
                  d={pointsToSvgPath(activePoints)}
                  stroke={inkColor}
                  strokeWidth={3.2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
              )}
            </Svg>
            {strokes.length === 0 && activePoints.length === 0 && (
              <Text style={styles.canvasPlaceholder}>Sign inside this box</Text>
            )}
          </View>

          <View style={styles.canvasControls}>
            <Pressable
              onPress={handleUndo}
              disabled={strokes.length === 0}
              style={[styles.secondaryBtn, { borderColor: theme.surfaceBorder }]}
            >
              <RotateCcw size={16} color={theme.textPrimary} />
              <Text style={[styles.secondaryBtnText, { color: theme.textPrimary }]}>Undo</Text>
            </Pressable>
            <Pressable
              onPress={handleClear}
              disabled={strokes.length === 0}
              style={[styles.secondaryBtn, { borderColor: theme.surfaceBorder }]}
            >
              <Trash2 size={16} color={theme.textPrimary} />
              <Text style={[styles.secondaryBtnText, { color: theme.textPrimary }]}>Clear</Text>
            </Pressable>
          </View>

          {/* Local Encrypted Storage Toggle */}
          <View
            style={[
              styles.saveRow,
              { backgroundColor: theme.background, borderColor: theme.surfaceBorder },
            ]}
          >
            <View style={styles.saveTextRow}>
              <Lock size={15} color={theme.success} />
              <Text style={[styles.saveLabel, { color: theme.textPrimary }]}>
                Save locally in encrypted storage
              </Text>
            </View>
            <Switch
              value={saveLocally}
              onValueChange={setSaveLocally}
              trackColor={{ false: theme.surfaceBorder, true: theme.primary }}
            />
          </View>

          {/* Saved Reusable Signatures */}
          {savedSignatures.length > 0 && (
            <View style={styles.savedSection}>
              <Text style={[styles.savedHeading, { color: theme.textSecondary }]}>
                Saved Signatures (Device-Only)
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={styles.savedRow}>
                  {savedSignatures.map((sig) => (
                    <View
                      key={sig.id}
                      style={[
                        styles.savedCard,
                        styles.paperBackground,
                        { borderColor: theme.surfaceBorder },
                      ]}
                    >
                      <Pressable
                        onPress={() => onConfirm(sig)}
                        style={styles.savedPreviewTap}
                      >
                        <Svg
                          width={96}
                          height={44}
                          viewBox={`0 0 ${sig.canvasWidth} ${sig.canvasHeight}`}
                        >
                          {sig.strokes.map((s, idx) => (
                            <Path
                              key={`${sig.id}-${idx}`}
                              d={pointsToSvgPath(s.points)}
                              stroke={s.colorHex}
                              strokeWidth={s.strokeWidth * 1.5}
                              strokeLinecap="round"
                              fill="none"
                            />
                          ))}
                        </Svg>
                      </Pressable>
                      <Pressable
                        onPress={() => handleDeleteSaved(sig.id)}
                        accessibilityLabel="Delete saved signature"
                        style={styles.savedDeleteBtn}
                      >
                        <X size={14} color={theme.danger} />
                      </Pressable>
                    </View>
                  ))}
                </View>
              </ScrollView>
            </View>
          )}

          <Pressable
            onPress={handleUseCurrentSignature}
            disabled={strokes.length === 0}
            style={({ pressed }) => [
              styles.confirmBtn,
              {
                backgroundColor:
                  strokes.length === 0
                    ? theme.surfaceBorder
                    : pressed
                      ? theme.primaryPressed
                      : theme.primary,
              },
            ]}
          >
            <Check size={18} color={strokes.length === 0 ? theme.textSecondary : '#FFFFFF'} />
            <Text
              style={[
                styles.confirmBtnText,
                strokes.length === 0
                  ? { color: theme.textSecondary }
                  : styles.confirmBtnTextActive,
              ]}
            >
              Use Signature
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    padding: 18,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
  },
  closeButton: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorRow: {
    flexDirection: 'row',
    gap: 8,
  },
  colorPill: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  colorDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  colorLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  canvasBox: {
    height: 190,
    borderRadius: 14,
    borderWidth: 1.5,
    overflow: 'hidden',
    position: 'relative',
  },
  paperBackground: {
    backgroundColor: '#FFFFFF',
  },
  canvasPlaceholder: {
    position: 'absolute',
    alignSelf: 'center',
    top: '45%',
    color: '#94A3B8',
    fontSize: 13,
    fontWeight: '500',
  },
  canvasControls: {
    flexDirection: 'row',
    gap: 10,
  },
  secondaryBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  saveRow: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  saveTextRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  saveLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  savedSection: {
    gap: 6,
  },
  savedHeading: {
    fontSize: 12,
    fontWeight: '600',
  },
  savedRow: {
    flexDirection: 'row',
    gap: 10,
  },
  savedCard: {
    width: 124,
    height: 52,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  savedPreviewTap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  savedDeleteBtn: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtn: {
    minHeight: 48,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  confirmBtnText: {
    fontSize: 16,
    fontWeight: '700',
  },
  confirmBtnTextActive: {
    color: '#FFFFFF',
  },
});
