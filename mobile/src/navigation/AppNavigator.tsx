import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
  Theme as NavigationTheme,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { History, Home, Settings } from 'lucide-react-native';
import { AnnotatePdfScreen } from '../screens/AnnotatePdfScreen';
import { BatchQueueScreen } from '../screens/BatchQueueScreen';
import { FileSelectionScreen } from '../screens/FileSelectionScreen';
import { HistoryScreen } from '../screens/HistoryScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { PdfViewerScreen } from '../screens/PdfViewerScreen';
import { ProgressResultScreen } from '../screens/ProgressResultScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { ToolOptionsScreen } from '../screens/ToolOptionsScreen';
import { useTheme } from '../theme/useTheme';
import { MainTabParamList, RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

function renderHomeIcon({ color, size }: { color: string; size: number }) {
  return <Home color={color} size={size} />;
}

function renderHistoryIcon({ color, size }: { color: string; size: number }) {
  return <History color={color} size={size} />;
}

function renderSettingsIcon({ color, size }: { color: string; size: number }) {
  return <Settings color={color} size={size} />;
}

function MainTabs() {
  const theme = useTheme();

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.textSecondary,
        tabBarStyle: {
          backgroundColor: theme.tabBarBackground,
          borderTopColor: theme.surfaceBorder,
          height: 64,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarItemStyle: {
          minHeight: 48,
        },
        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: '600',
        },
      }}
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{ tabBarIcon: renderHomeIcon }}
      />
      <Tab.Screen
        name="History"
        component={HistoryScreen}
        options={{ tabBarIcon: renderHistoryIcon }}
      />
      <Tab.Screen
        name="Settings"
        component={SettingsScreen}
        options={{ tabBarIcon: renderSettingsIcon }}
      />
    </Tab.Navigator>
  );
}

export function AppNavigator() {
  const theme = useTheme();

  const navTheme: NavigationTheme = {
    ...(theme.mode === 'dark' ? DarkTheme : DefaultTheme),
    colors: {
      ...(theme.mode === 'dark' ? DarkTheme.colors : DefaultTheme.colors),
      primary: theme.primary,
      background: theme.background,
      card: theme.surface,
      text: theme.textPrimary,
      border: theme.surfaceBorder,
      notification: theme.primary,
    },
  };

  return (
    <NavigationContainer theme={navTheme}>
      <Stack.Navigator
        screenOptions={{
          headerStyle: { backgroundColor: theme.surface },
          headerTintColor: theme.textPrimary,
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: theme.background },
        }}
      >
        <Stack.Screen
          name="MainTabs"
          component={MainTabs}
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="FilePicker"
          component={FileSelectionScreen}
          options={{ title: 'Select Files' }}
        />
        <Stack.Screen
          name="ToolOptions"
          component={ToolOptionsScreen}
          options={{ title: 'Tool Options' }}
        />
        <Stack.Screen
          name="AnnotatePdf"
          component={AnnotatePdfScreen}
          options={{ title: 'Sign & Annotate' }}
        />
        <Stack.Screen
          name="BatchQueue"
          component={BatchQueueScreen}
          options={{ title: 'Batch Convert' }}
        />
        <Stack.Screen
          name="ProgressResult"
          component={ProgressResultScreen}
          options={{ title: 'Converting' }}
        />
        <Stack.Screen
          name="PdfViewer"
          component={PdfViewerScreen}
          options={({ route }) => ({
            title: route.params.title ?? 'PDF Viewer',
          })}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
