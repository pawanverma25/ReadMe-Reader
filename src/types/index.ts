export type StatusType = 'unread' | 'reading' | 'completed';

export type HighlightColor = 'yellow' | 'green' | 'blue' | 'pink';

export interface HighlightRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Highlight {
  id: string;
  page: number;
  text: string;
  color: HighlightColor;
  rects: HighlightRect[];
  note?: string;
  createdAt: string;
}

export interface TocItem {
  title: string;
  page: number;
  level: number;
  children?: TocItem[];
}

export interface Bookmark {
  id: string;
  page: number;
  title?: string;
  note?: string;
  createdAt: string;
}

export interface Book {
  id: string;
  title: string;
  author: string;
  coverUrl?: string;
  coverColor?: string;
  description?: string;
  uri: string;
  originalUri?: string;
  fileSize?: number;
  totalPages: number;
  currentPage: number;
  categoryIds: string[];
  addedAt: string;
  lastReadAt: string;
  status: StatusType;
  rating?: number;
  bookmarks: Bookmark[];
  highlights?: Highlight[];
  readingTimeMinutes: number;
  readingTimeSeconds?: number;
  isFavorite?: boolean;
  isSample?: boolean;
}

export interface Category {
  id: string;
  name: string;
  order: number;
  isDefault?: boolean;
  icon?: string;
}

export type ThemePreset =
  | 'default'
  | 'dynamic'
  | 'catppuccin'
  | 'green_apple'
  | 'nord'
  | 'tokyo_night'
  | 'dracula'
  | 'solarized'
  | 'sepia';
export type ThemeMode = 'system' | 'light' | 'dark';

export type ReadingMode = 'long_strip' | 'single_page_h' | 'single_page_v';
export type ReaderTheme = 'oled' | 'dark' | 'sepia' | 'light';

export interface ReaderSettings {
  readingMode: ReadingMode;
  readerTheme: ReaderTheme;
  cropBorders?: boolean;
  splitWidePages: boolean;
  rotateWidePages: boolean;
  doubleTapToZoom: boolean;
  disableZoomOut: boolean;
  sidePadding: number; // fallback / legacy 0-25
  sidePaddingLongStrip: number; // 0-25
  sidePaddingPagedLtr: number; // 0-25
  sidePaddingPagedVertical: number; // 0-25
  keepScreenOn: boolean;
  volumeKeyNavigation?: boolean;
  showActionsOnLongTap: boolean;
  invertTapZones: boolean;
  incognitoMode?: boolean;
  grayscale?: boolean;
  inverted?: boolean;
  brightnessDim?: number; // 0-70 (%)
  warmthFilter?: number; // 0-60 (%)
  tabletUiMode?: 'auto' | 'always' | 'landscape' | 'never';
}

export interface BackupData {
  version: string;
  appName: string;
  exportedAt: string;
  categories: Category[];
  books: Book[];
  readerSettings: ReaderSettings;
  themeMode: ThemeMode;
  themePreset: ThemePreset;
  pureBlackDarkMode: boolean;
}
