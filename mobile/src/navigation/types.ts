import { NavigatorScreenParams } from '@react-navigation/native';
import { ToolId } from '../types/models';

export type MainTabParamList = {
  Home: undefined;
  History: undefined;
  Settings: undefined;
};

export type RootStackParamList = {
  MainTabs: NavigatorScreenParams<MainTabParamList>;
  FilePicker: { toolId: ToolId };
  ToolOptions: { toolId: ToolId };
  AnnotatePdf: undefined;
  BatchQueue: undefined;
  ProgressResult: { toolId: ToolId };
  PdfViewer: { filePath: string; title?: string };
};
