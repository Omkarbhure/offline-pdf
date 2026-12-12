import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  FileImage,
  FileSpreadsheet,
  FileType,
  Files,
  Images,
  Layers,
  Minimize2,
  PenTool,
  ScanText,
  Scissors,
} from 'lucide-react-native';
import { PDF_TOOLS } from '../constants/tools';
import { useTheme } from '../theme/useTheme';
import { ToolDefinition } from '../types/models';

interface ToolCardProps {
  tool: ToolDefinition;
  onPress: (tool: ToolDefinition) => void;
}

function renderToolIcon(iconName: ToolDefinition['iconName'], color: string) {
  switch (iconName) {
    case 'Images':
      return <Images size={22} color={color} strokeWidth={2} />;
    case 'Files':
      return <Files size={22} color={color} strokeWidth={2} />;
    case 'Scissors':
      return <Scissors size={22} color={color} strokeWidth={2} />;
    case 'Minimize2':
      return <Minimize2 size={22} color={color} strokeWidth={2} />;
    case 'FileImage':
      return <FileImage size={22} color={color} strokeWidth={2} />;
    case 'ScanText':
      return <ScanText size={22} color={color} strokeWidth={2} />;
    case 'FileType':
      return <FileType size={22} color={color} strokeWidth={2} />;
    case 'PenTool':
      return <PenTool size={22} color={color} strokeWidth={2} />;
    case 'Layers':
      return <Layers size={22} color={color} strokeWidth={2} />;
    case 'FileSpreadsheet':
      return <FileSpreadsheet size={22} color={color} strokeWidth={2} />;
  }
}

/**
 * 2-column Home grid card with Animated.spring press physics and staggered mount reveal.
 */
export function ToolCard({ tool, onPress }: ToolCardProps) {
  const theme = useTheme();
  const pressScale = useRef(new Animated.Value(1)).current;
  const enterOpacity = useRef(new Animated.Value(0)).current;
  const enterTranslateY = useRef(new Animated.Value(12)).current;

  useEffect(() => {
    const idx = Math.max(0, PDF_TOOLS.findIndex((item) => item.id === tool.id));
    Animated.parallel([
      Animated.timing(enterOpacity, {
        toValue: 1,
        duration: 280,
        delay: idx * 40,
        useNativeDriver: true,
      }),
      Animated.spring(enterTranslateY, {
        toValue: 0,
        tension: 120,
        friction: 14,
        delay: idx * 40,
        useNativeDriver: true,
      }),
    ]).start();
  }, [enterOpacity, enterTranslateY, tool.id]);

  const handlePressIn = () => {
    Animated.spring(pressScale, {
      toValue: 0.96,
      tension: 260,
      friction: 16,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(pressScale, {
      toValue: 1,
      tension: 220,
      friction: 12,
      useNativeDriver: true,
    }).start();
  };

  return (
    <Animated.View
      style={[
        styles.wrapper,
        {
          opacity: enterOpacity,
          transform: [{ translateY: enterTranslateY }, { scale: pressScale }],
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${tool.title}. ${tool.subtitle}`}
        onPress={() => onPress(tool)}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={({ pressed }) => [
          styles.card,
          {
            backgroundColor: pressed ? theme.selectionTint : theme.surface,
            borderColor: pressed ? theme.primary : theme.surfaceBorder,
          },
        ]}
      >
        <View style={[styles.iconContainer, { backgroundColor: theme.selectionTint }]}>
          {renderToolIcon(tool.iconName, theme.primary)}
        </View>
        <Text style={[styles.title, { color: theme.textPrimary }]} numberOfLines={1}>
          {tool.title}
        </Text>
        <Text style={[styles.subtitle, { color: theme.textSecondary }]} numberOfLines={2}>
          {tool.subtitle}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
  },
  card: {
    flex: 1,
    minHeight: 124,
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    justifyContent: 'space-between',
    elevation: 1,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 12,
    lineHeight: 16,
  },
});
