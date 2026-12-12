import { create } from 'zustand';
import {
  ConversionResult,
  FolderWatchPreset,
  HistoryItem,
  JobProgress,
  SelectedFile,
  ThemePreference,
  ToolId,
  ToolOptions,
} from '../types/models';

const DEFAULT_TOOL_OPTIONS: ToolOptions = {
  pageSize: 'A4',
  compressionQuality: 'medium',
  splitMode: 'range',
  splitRange: '1-1',
  imageFormat: 'png',
  ocrOutputFormat: 'txt',
  plainTextTitle: 'Document',
  plainTextContent: '',
};

const IDLE_JOB: JobProgress = {
  jobId: '',
  status: 'idle',
  progress: 0,
  currentPage: 0,
  totalPages: 0,
  stageLabel: '',
};

interface AppState {
  // Active workflow selection
  activeToolId: ToolId;
  selectedFiles: SelectedFile[];
  toolOptions: ToolOptions;

  // Ephemeral job state (never contains passwords or persisted temp secrets)
  job: JobProgress;
  lastResult: ConversionResult | null;
  jobError: string | null;

  // Local history hydrated from SQLite
  history: HistoryItem[];
  historyLoading: boolean;

  // App preferences (local device only)
  themePreference: ThemePreference;
  defaultOutputDir: string;
  cacheSizeBytes: number;
  folderWatchEnabled: boolean;
  watchedFolderUri: string;
  watchedFolderName: string;
  folderWatchPreset: FolderWatchPreset;

  // Actions
  setActiveTool: (toolId: ToolId) => void;
  setSelectedFiles: (files: SelectedFile[]) => void;
  reorderSelectedFiles: (fromIndex: number, toIndex: number) => void;
  removeSelectedFile: (fileId: string) => void;
  clearSelectedFiles: () => void;
  updateToolOptions: (partial: Partial<ToolOptions>) => void;

  startJob: (jobId: string, totalPages: number, stageLabel?: string) => void;
  updateJobProgress: (progress: number, currentPage: number, stageLabel: string) => void;
  requestCancelJob: () => void;
  completeJob: (result: ConversionResult) => void;
  failJob: (errorMessage: string) => void;
  cancelJobDone: () => void;
  resetJob: () => void;

  setHistory: (items: HistoryItem[]) => void;
  prependHistoryItem: (item: HistoryItem) => void;
  removeHistoryItemById: (id: string) => void;
  setHistoryLoading: (loading: boolean) => void;

  setThemePreference: (theme: ThemePreference) => void;
  setDefaultOutputDir: (dirPath: string) => void;
  setCacheSizeBytes: (bytes: number) => void;
  setFolderWatchEnabled: (enabled: boolean) => void;
  setWatchedFolder: (uri: string, name: string) => void;
  setFolderWatchPreset: (preset: FolderWatchPreset) => void;
}

export const useAppStore = create<AppState>((set) => ({
  activeToolId: 'images-to-pdf',
  selectedFiles: [],
  toolOptions: DEFAULT_TOOL_OPTIONS,

  job: IDLE_JOB,
  lastResult: null,
  jobError: null,

  history: [],
  historyLoading: false,

  themePreference: 'light',
  defaultOutputDir: '',
  cacheSizeBytes: 0,
  folderWatchEnabled: false,
  watchedFolderUri: '',
  watchedFolderName: '',
  folderWatchPreset: 'COMPRESS_PDF',

  setActiveTool: (toolId) =>
    set({
      activeToolId: toolId,
      selectedFiles: [],
      toolOptions: DEFAULT_TOOL_OPTIONS,
      job: IDLE_JOB,
      lastResult: null,
      jobError: null,
    }),

  setSelectedFiles: (files) =>
    set({
      selectedFiles: files,
      jobError: null,
    }),

  reorderSelectedFiles: (fromIndex, toIndex) =>
    set((state) => {
      if (
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= state.selectedFiles.length ||
        toIndex >= state.selectedFiles.length ||
        fromIndex === toIndex
      ) {
        return state;
      }
      const nextFiles = [...state.selectedFiles];
      const [moved] = nextFiles.splice(fromIndex, 1);
      nextFiles.splice(toIndex, 0, moved);
      return { selectedFiles: nextFiles };
    }),

  removeSelectedFile: (fileId) =>
    set((state) => ({
      selectedFiles: state.selectedFiles.filter((file) => file.id !== fileId),
    })),

  clearSelectedFiles: () => set({ selectedFiles: [] }),

  updateToolOptions: (partial) =>
    set((state) => ({
      toolOptions: { ...state.toolOptions, ...partial },
    })),

  startJob: (jobId, totalPages, stageLabel = 'Preparing files...') =>
    set({
      job: {
        jobId,
        status: 'running',
        progress: 0,
        currentPage: 0,
        totalPages,
        stageLabel,
      },
      lastResult: null,
      jobError: null,
    }),

  updateJobProgress: (progress, currentPage, stageLabel) =>
    set((state) => ({
      job: {
        ...state.job,
        progress: Math.max(0, Math.min(100, progress)),
        currentPage,
        stageLabel,
      },
    })),

  requestCancelJob: () =>
    set((state) => ({
      job: {
        ...state.job,
        status: 'cancelling',
        stageLabel: 'Cancelling operation...',
      },
    })),

  completeJob: (result) =>
    set((state) => ({
      job: {
        ...state.job,
        status: 'completed',
        progress: 100,
        currentPage: state.job.totalPages,
        stageLabel: 'Completed',
      },
      lastResult: result,
      jobError: null,
    })),

  failJob: (errorMessage) =>
    set((state) => ({
      job: {
        ...state.job,
        status: 'failed',
        stageLabel: 'Failed',
      },
      jobError: errorMessage,
    })),

  cancelJobDone: () =>
    set((state) => ({
      job: {
        ...state.job,
        status: 'cancelled',
        stageLabel: 'Cancelled',
      },
    })),

  resetJob: () =>
    set({
      job: IDLE_JOB,
      lastResult: null,
      jobError: null,
    }),

  setHistory: (items) => set({ history: items }),

  prependHistoryItem: (item) =>
    set((state) => ({
      history: [item, ...state.history.filter((existing) => existing.id !== item.id)],
    })),

  removeHistoryItemById: (id) =>
    set((state) => ({
      history: state.history.filter((item) => item.id !== id),
    })),

  setHistoryLoading: (loading) => set({ historyLoading: loading }),

  setThemePreference: (themePreference) => set({ themePreference }),
  setDefaultOutputDir: (defaultOutputDir) => set({ defaultOutputDir }),
  setCacheSizeBytes: (cacheSizeBytes) => set({ cacheSizeBytes }),
  setFolderWatchEnabled: (folderWatchEnabled) => set({ folderWatchEnabled }),
  setWatchedFolder: (watchedFolderUri, watchedFolderName) =>
    set({ watchedFolderUri, watchedFolderName }),
  setFolderWatchPreset: (folderWatchPreset) => set({ folderWatchPreset }),
}));
