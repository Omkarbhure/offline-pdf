import React, { useMemo, useRef, useState } from 'react';
import {
  LayoutAnimation,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  UIManager,
  View,
} from 'react-native';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}
import { ChevronDown, ChevronUp, GripVertical, X } from 'lucide-react-native';
import { PickedFileDisplay } from '../hooks/useFilePicker';
import { useTheme } from '../theme/useTheme';

interface ReorderableFileListProps {
  files: PickedFileDisplay[];
  supportsReorder: boolean;
  onRemove: (fileId: string) => void;
  onReorder: (fromIndex: number, toIndex: number) => void;
}

const ROW_STEP_HEIGHT = 82;

function getFileTypePill(filename: string, mimeType: string): string {
  const dotIdx = filename.lastIndexOf('.');
  if (dotIdx !== -1 && dotIdx < filename.length - 1) {
    return filename.slice(dotIdx + 1).toUpperCase().slice(0, 4);
  }
  if (mimeType.includes('pdf')) {
    return 'PDF';
  }
  if (mimeType.includes('png')) {
    return 'PNG';
  }
  if (mimeType.includes('jpeg') || mimeType.includes('jpg')) {
    return 'JPG';
  }
  if (mimeType.includes('text')) {
    return 'TXT';
  }
  return 'FILE';
}

interface DraggableRowProps {
  file: PickedFileDisplay;
  index: number;
  total: number;
  supportsReorder: boolean;
  onRemove: (fileId: string) => void;
  onReorder: (fromIndex: number, toIndex: number) => void;
}

function ReorderableFileRow({
  file,
  index,
  total,
  supportsReorder,
  onRemove,
  onReorder,
}: DraggableRowProps) {
  const theme = useTheme();
  const [dragging, setDragging] = useState(false);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const activeIndexRef = useRef(index);
  activeIndexRef.current = index;

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => supportsReorder && total > 1,
        onMoveShouldSetPanResponder: (_evt, gesture) =>
          supportsReorder && total > 1 && Math.abs(gesture.dy) > 4,
        onPanResponderGrant: () => {
          setDragging(true);
          setDragOffsetY(0);
        },
        onPanResponderMove: (_evt, gesture) => {
          setDragOffsetY(gesture.dy);
          const stepsMoved = Math.round(gesture.dy / ROW_STEP_HEIGHT);
          if (stepsMoved !== 0) {
            const current = activeIndexRef.current;
            const target = Math.max(0, Math.min(total - 1, current + stepsMoved));
            if (target !== current) {
              LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
              onReorder(current, target);
              activeIndexRef.current = target;
              setDragOffsetY(0);
            }
          }
        },
        onPanResponderRelease: () => {
          setDragging(false);
          setDragOffsetY(0);
        },
        onPanResponderTerminate: () => {
          setDragging(false);
          setDragOffsetY(0);
        },
      }),
    [onReorder, supportsReorder, total],
  );

  const pillLabel = getFileTypePill(file.name, file.mimeType);

  return (
    <View
      style={[
        styles.row,
        {
          backgroundColor: dragging ? theme.selectionTint : theme.surface,
          borderColor: dragging ? theme.primary : theme.surfaceBorder,
          transform: [{ translateY: dragging ? dragOffsetY : 0 }],
        },
        dragging ? styles.rowDragging : styles.rowResting,
      ]}
    >
      {supportsReorder && total > 1 && (
        <View
          {...panResponder.panHandlers}
          accessibilityLabel={`Drag to reorder ${file.name}`}
          style={styles.dragHandle}
        >
          <GripVertical size={20} color={theme.textSecondary} />
        </View>
      )}

      <View
        style={[
          styles.typePill,
          { backgroundColor: theme.selectionTint },
        ]}
      >
        <Text style={[styles.typePillText, { color: theme.primary }]}>
          {pillLabel}
        </Text>
      </View>

      <View style={styles.metaColumn}>
        <Text
          numberOfLines={1}
          ellipsizeMode="middle"
          style={[styles.fileName, { color: theme.textPrimary }]}
        >
          {file.name}
        </Text>
        <Text style={[styles.fileSize, { color: theme.textSecondary }]}>
          {supportsReorder ? `#${index + 1} · ${file.formattedSize}` : file.formattedSize}
        </Text>
      </View>

      {supportsReorder && total > 1 && (
        <View style={styles.arrowGroup}>
          <Pressable
            onPress={() => {
              LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
              onReorder(index, index - 1);
            }}
            disabled={index === 0}
            accessibilityRole="button"
            accessibilityLabel={`Move ${file.name} up`}
            style={({ pressed }) => [
              styles.iconButton,
              {
                opacity: index === 0 ? 0.3 : pressed ? 0.7 : 1,
              },
            ]}
          >
            <ChevronUp size={18} color={theme.textSecondary} />
          </Pressable>
          <Pressable
            onPress={() => {
              LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
              onReorder(index, index + 1);
            }}
            disabled={index === total - 1}
            accessibilityRole="button"
            accessibilityLabel={`Move ${file.name} down`}
            style={({ pressed }) => [
              styles.iconButton,
              {
                opacity: index === total - 1 ? 0.3 : pressed ? 0.7 : 1,
              },
            ]}
          >
            <ChevronDown size={18} color={theme.textSecondary} />
          </Pressable>
        </View>
      )}

      <Pressable
        onPress={() => {
          LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
          onRemove(file.id);
        }}
        accessibilityRole="button"
        accessibilityLabel={`Remove ${file.name}`}
        style={({ pressed }) => [
          styles.iconButton,
          {
            backgroundColor: pressed ? theme.dangerTint : 'transparent',
          },
        ]}
      >
        <X size={20} color={theme.textSecondary} />
      </Pressable>
    </View>
  );
}

/**
 * Displays queued files with type pills, truncated filenames, sizes,
 * 48dp remove buttons, and drag/tap reordering for Merge & Images-to-PDF.
 */
export function ReorderableFileList({
  files,
  supportsReorder,
  onRemove,
  onReorder,
}: ReorderableFileListProps) {
  return (
    <View style={styles.list}>
      {files.map((file, index) => (
        <ReorderableFileRow
          key={file.id}
          file={file}
          index={index}
          total={files.length}
          supportsReorder={supportsReorder}
          onRemove={onRemove}
          onReorder={onReorder}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 10,
  },
  row: {
    minHeight: 72,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rowDragging: {
    zIndex: 10,
    elevation: 4,
  },
  rowResting: {
    zIndex: 1,
    elevation: 0,
  },
  dragHandle: {
    width: 32,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  typePill: {
    minWidth: 44,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  typePillText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  metaColumn: {
    flex: 1,
    minWidth: 0,
  },
  fileName: {
    fontSize: 14,
    fontWeight: '600',
  },
  fileSize: {
    fontSize: 12,
    marginTop: 2,
  },
  arrowGroup: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconButton: {
    minWidth: 48,
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
