import React, { useEffect } from 'react';
import { StatusBar, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppNavigator } from './src/navigation/AppNavigator';
import {
  getHistoryItems,
  getHistorySavingEnabled,
  initHistoryDb,
} from './src/services/historyService';
import { useAppStore } from './src/store/useAppStore';
import { useTheme } from './src/theme/useTheme';
import { clearStaleTempCaches } from './src/utils/tempCache';

function AppShell() {
  const theme = useTheme();
  const setHistory = useAppStore((state) => state.setHistory);
  const setHistoryLoading = useAppStore((state) => state.setHistoryLoading);
  const setDontSaveHistory = useAppStore((state) => state.setDontSaveHistory);

  useEffect(() => {
    let active = true;

    async function bootstrapLocalDb() {
      setHistoryLoading(true);
      try {
        await initHistoryDb();
        const [items, savingEnabled] = await Promise.all([
          getHistoryItems(),
          getHistorySavingEnabled(),
        ]);
        if (active) {
          setHistory(items);
          setDontSaveHistory(!savingEnabled);
        }
      } catch {
        if (active) {
          setHistory([]);
        }
      } finally {
        if (active) {
          setHistoryLoading(false);
        }
      }
    }

    bootstrapLocalDb();

    const state = useAppStore.getState();
    const isJobActive = state.job.status === 'running' || state.job.status === 'cancelling';
    const protectedUris = state.selectedFiles.map((f) => f.uri);
    clearStaleTempCaches(protectedUris, isJobActive).catch(() => {});

    return () => {
      active = false;
    };
  }, [setDontSaveHistory, setHistory, setHistoryLoading]);

  return (
    <>
      <StatusBar
        barStyle={theme.mode === 'dark' ? 'light-content' : 'dark-content'}
        backgroundColor={theme.background}
      />
      <AppNavigator />
    </>
  );
}

export default function App() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <AppShell />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
