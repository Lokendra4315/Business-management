import React, {createContext, useCallback, useContext, useEffect, useMemo, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Alert as NativeAlert,
  FlatList,
  findNodeHandle,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  Switch,
  Text as NativeText,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import {NavigationContainer, useFocusEffect} from '@react-navigation/native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import {SafeAreaView} from 'react-native-safe-area-context';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import {API_URL, api, setUnauthorizedHandler} from './src/api';
import {translateText} from './src/i18n';

const Stack = createNativeStackNavigator();
const AuthContext = createContext(null);
const ThemeContext = createContext(null);
const KeyboardScrollContext = createContext(null);
const LanguageContext = createContext({language: 'en', setLanguage: async () => {}, translate: value => value});
let activeLanguage = 'en';

function scrollInputIntoView(scrollRef, inputRef) {
  const scrollResponder = scrollRef?.current?.getScrollResponder?.() || scrollRef?.current;
  const inputHandle = inputRef.current ? findNodeHandle(inputRef.current) : null;
  if (typeof scrollResponder?.scrollResponderScrollNativeHandleToKeyboard !== 'function' ||
      inputHandle === null) return;

  const scrollView = scrollResponder.getNativeScrollRef?.() || scrollResponder;
  const scrollToInput = offset =>
    scrollResponder.scrollResponderScrollNativeHandleToKeyboard(inputHandle, offset + 24, true);
  if (typeof scrollView.measureInWindow === 'function')
    scrollView.measureInWindow((_x, y) => scrollToInput(y));
  else
    scrollToInput(0);
}

const Alert = {
  alert(title, message, buttons, options) {
    const translatedButtons = Array.isArray(buttons)
      ? buttons.map(button => ({...button, text: translateText(button.text, activeLanguage)}))
      : buttons;
    return NativeAlert.alert(
      translateText(title, activeLanguage),
      translateText(message, activeLanguage),
      translatedButtons,
      options,
    );
  },
};

const scaleTextStyle = (style, scale) => {
  if (Array.isArray(style)) return style.map(item => scaleTextStyle(item, scale));
  if (!style || typeof style !== 'object') return style;
  return {
    ...style,
    ...(typeof style.fontSize === 'number' ? {fontSize: style.fontSize * scale} : {}),
    ...(typeof style.lineHeight === 'number' ? {lineHeight: style.lineHeight * scale} : {}),
  };
};

function Text({children, style, ...props}) {
  const {translate} = useContext(LanguageContext);
  const theme = useContext(ThemeContext);
  const fontScale = theme?.fontScale || 1;
  const translatedChildren = React.Children.map(children, child =>
    typeof child === 'string' ? translate(child) : child,
  );
  return (
    <NativeText {...props} style={[{fontSize: 14 * fontScale}, scaleTextStyle(style, fontScale)]}>
      {translatedChildren}
    </NativeText>
  );
}

const sharedLightColors = {
  surface: '#FFFEFC',
  ink: '#392A32',
  muted: '#7B6A70',
  border: '#F0DED4',
  green: '#39785C',
  greenLight: '#E5F2E9',
  red: '#C6534A',
  redLight: '#FBE8E2',
  input: '#FFFAF6',
  chip: '#F3E8E1',
  balanceValue: '#FFF9F2',
  scrim: 'rgba(54, 34, 40, 0.42)',
};

const sharedDarkColors = {
  surface: '#2A2029',
  ink: '#FFF2E8',
  muted: '#C4AEB0',
  border: '#47353B',
  green: '#91C9A3',
  greenLight: '#2B4035',
  red: '#FF9B86',
  redLight: '#4B2D31',
  input: '#241B24',
  chip: '#3A2D35',
  balanceValue: '#FFF9F2',
  scrim: 'rgba(0, 0, 0, 0.68)',
};

const themeOptions = [
  {
    id: 'sunset', label: 'Sunset', swatch: '#C7523F',
    light: {background: '#FFF6EF', primary: '#C85B45', primaryButton: '#C7523F', primaryLight: '#FCE5D8', balanceCard: '#4B3344', balanceLabel: '#FFD9AF', balanceMuted: '#E8C6B1'},
    dark: {background: '#1D1720', primary: '#FFB782', primaryButton: '#B74D3C', primaryLight: '#49302E', balanceCard: '#3F2834', balanceLabel: '#FFE0B4', balanceMuted: '#E9C0AA'},
  },
  {
    id: 'ocean', label: 'Ocean', swatch: '#3157C8',
    light: {background: '#F3F6FB', primary: '#3157C8', primaryButton: '#3157C8', primaryLight: '#E9EEFF', balanceCard: '#1D2D4A', balanceLabel: '#C7D4F1', balanceMuted: '#A8B9DC'},
    dark: {background: '#101725', primary: '#A9BDFF', primaryButton: '#3B5FC4', primaryLight: '#273658', balanceCard: '#1B2A47', balanceLabel: '#CBD8F4', balanceMuted: '#A7BADF'},
  },
  {
    id: 'forest', label: 'Forest', swatch: '#39785C',
    light: {background: '#F1F7F1', primary: '#39785C', primaryButton: '#2E654B', primaryLight: '#E2EFE5', balanceCard: '#263B2E', balanceLabel: '#D2E5D4', balanceMuted: '#AFC7B3'},
    dark: {background: '#141C17', primary: '#91C9A3', primaryButton: '#355A42', primaryLight: '#273B2E', balanceCard: '#0E1B13', balanceLabel: '#D6EAD9', balanceMuted: '#AAC5B0'},
  },
  {
    id: 'lavender', label: 'Lavender', swatch: '#8064B3',
    light: {background: '#F6F2FA', primary: '#8064B3', primaryButton: '#674B99', primaryLight: '#ECE3F7', balanceCard: '#3B2D50', balanceLabel: '#E2D6F4', balanceMuted: '#C2B2DC'},
    dark: {background: '#1C1724', primary: '#C3A8F0', primaryButton: '#624A83', primaryLight: '#382B48', balanceCard: '#17101F', balanceLabel: '#E5D9F5', balanceMuted: '#C5B4D8'},
  },
  {
    id: 'rose', label: 'Rose', swatch: '#B85578',
    light: {background: '#FFF3F5', primary: '#B85578', primaryButton: '#A33E64', primaryLight: '#F8E1E9', balanceCard: '#4A2938', balanceLabel: '#F1D1DC', balanceMuted: '#D6B0BE'},
    dark: {background: '#20151B', primary: '#F0A5BE', primaryButton: '#8E3E5D', primaryLight: '#422832', balanceCard: '#190E14', balanceLabel: '#F4D6E0', balanceMuted: '#D5ADBB'},
  },
  {
    id: 'amber', label: 'Amber', swatch: '#A87824',
    light: {background: '#FFF8EB', primary: '#A87824', primaryButton: '#895F17', primaryLight: '#F5E9CE', balanceCard: '#493A20', balanceLabel: '#FFE0A6', balanceMuted: '#DCC690'},
    dark: {background: '#1E1A12', primary: '#E8C477', primaryButton: '#745322', primaryLight: '#3D321F', balanceCard: '#171209', balanceLabel: '#F6E2B8', balanceMuted: '#CFB987'},
  },
  {
    id: 'slate', label: 'Slate', swatch: '#526F82',
    light: {background: '#F1F4F7', primary: '#526F82', primaryButton: '#3F596B', primaryLight: '#E2EAF0', balanceCard: '#293C4C', balanceLabel: '#D2E0E9', balanceMuted: '#AFC1CD'},
    dark: {background: '#151B20', primary: '#A7C2D3', primaryButton: '#3E5969', primaryLight: '#293842', balanceCard: '#0E151B', balanceLabel: '#D6E3EA', balanceMuted: '#B0C2CC'},
  },
  {
    id: 'monochrome', label: 'Monochrome', swatch: '#333333',
    light: {background: '#F5F5F5', primary: '#222222', primaryButton: '#171717', primaryLight: '#EEEEEE', balanceCard: '#1C1C1C', balanceLabel: '#E6E6E6', balanceMuted: '#BDBDBD'},
    dark: {background: '#0D0D0D', primary: '#E6E6E6', primaryButton: '#383838', primaryLight: '#2B2B2B', balanceCard: '#080808', balanceLabel: '#EAEAEA', balanceMuted: '#BDBDBD'},
  },
];

const themePalettes = Object.fromEntries(themeOptions.map(option => [
  option.id,
  {
    light: {...sharedLightColors, ...option.light},
    dark: {...sharedDarkColors, ...option.dark},
  },
]));

const homeAccentOptions = [
  {id: 'theme', label: 'Theme default', swatch: null},
  {id: 'coral', label: 'Coral', swatch: '#C7523F', light: '#C7523F', dark: '#FF9B86', darkButton: '#B74D3C', lightSoft: '#FCE5D8', darkSoft: '#49302E'},
  {id: 'blue', label: 'Blue', swatch: '#3157C8', light: '#3157C8', dark: '#A9BDFF', darkButton: '#3B5FC4', lightSoft: '#E9EEFF', darkSoft: '#273658'},
  {id: 'green', label: 'Green', swatch: '#39785C', light: '#39785C', dark: '#91C9A3', darkButton: '#355A42', lightSoft: '#E5F2E9', darkSoft: '#2B4035'},
  {id: 'gold', label: 'Gold', swatch: '#A87824', light: '#A87824', dark: '#E8C477', darkButton: '#745322', lightSoft: '#F5E9CE', darkSoft: '#3D321F'},
];

const fontSizeOptions = [
  {id: 'small', label: 'Small', scale: 0.9},
  {id: 'standard', label: 'Standard', scale: 1},
  {id: 'large', label: 'Large', scale: 1.12},
];

const interfaceStyleOptions = [
  {id: 'skeuomorphism', label: 'Skeuomorphism', description: 'Layered, tactile surfaces'},
  {id: 'glassmorphism', label: 'Glassmorphism', description: 'Frosted translucent cards'},
  {id: 'neumorphism', label: 'Neumorphism', description: 'Soft, raised surfaces'},
  {id: 'claymorphism', label: 'Claymorphism', description: 'Playful, rounded layers'},
  {id: 'minimalism', label: 'Minimalism', description: 'Clean and understated'},
  {id: 'maximalism', label: 'Maximalism', description: 'Bold, expressive surfaces'},
  {id: 'liquid_glass', label: 'Liquid Glass', description: 'Fluid translucent surfaces'},
  {id: 'bento_grid', label: 'Bento Grid', description: 'Modular dashboard cards'},
  {id: 'spatial_ui', label: 'Spatial UI', description: 'Spacious, depth-inspired layout'},
];

const withAlpha = (hex, opacity) => {
  const value = hex.replace('#', '');
  if (!/^[\da-f]{6}$/i.test(value)) return hex;
  const red = parseInt(value.slice(0, 2), 16);
  const green = parseInt(value.slice(2, 4), 16);
  const blue = parseInt(value.slice(4, 6), 16);
  return `rgba(${red}, ${green}, ${blue}, ${opacity})`;
};

const getInterfaceStyleProfile = (colors, interfaceStyle) => {
  const base = {
    cardRadius: 16,
    cardBorderWidth: 1,
    cardBorderColor: colors.border,
    cardBackground: colors.surface,
    cardElevation: 1,
    cardShadowColor: colors.ink,
    cardShadowOpacity: 0.025,
    cardShadowRadius: 7,
    buttonRadius: 11,
    inputRadius: 11,
    tileRadius: 15,
    cardPadding: 18,
    cardMarginBottom: 14,
    pageGutter: 20,
    heroBackground: colors.primaryLight,
  };
  const profiles = {
    skeuomorphism: {
      cardRadius: 14,
      cardElevation: 4,
      cardShadowOpacity: 0.075,
      cardShadowRadius: 10,
      buttonRadius: 10,
      inputRadius: 9,
      tileRadius: 14,
      cardPadding: 20,
    },
    glassmorphism: {
      cardRadius: 22,
      cardBorderColor: withAlpha(colors.balanceValue, 0.52),
      cardBackground: withAlpha(colors.surface, 0.78),
      heroBackground: withAlpha(colors.surface, 0.72),
      cardElevation: 3,
      cardShadowOpacity: 0.07,
      cardShadowRadius: 12,
      buttonRadius: 18,
      inputRadius: 15,
      tileRadius: 22,
      cardPadding: 20,
    },
    neumorphism: {
      cardRadius: 20,
      cardBorderColor: withAlpha(colors.surface, 0.8),
      cardBackground: colors.background,
      heroBackground: colors.background,
      cardElevation: 5,
      cardShadowOpacity: 0.065,
      cardShadowRadius: 12,
      buttonRadius: 16,
      inputRadius: 16,
      tileRadius: 20,
    },
    claymorphism: {
      cardRadius: 23,
      cardBorderWidth: 2,
      cardBorderColor: colors.primaryLight,
      heroBackground: colors.primaryLight,
      cardElevation: 4,
      cardShadowColor: colors.primary,
      cardShadowOpacity: 0.12,
      cardShadowRadius: 12,
      buttonRadius: 19,
      inputRadius: 16,
      tileRadius: 22,
      cardPadding: 20,
    },
    minimalism: {
      cardRadius: 13,
      cardElevation: 0,
      cardShadowOpacity: 0,
      cardShadowRadius: 0,
      buttonRadius: 11,
      inputRadius: 10,
      tileRadius: 13,
      cardMarginBottom: 12,
    },
    maximalism: {
      cardRadius: 20,
      cardBorderWidth: 2,
      cardBorderColor: colors.primary,
      cardBackground: colors.primaryLight,
      heroBackground: colors.primaryLight,
      cardElevation: 3,
      cardShadowOpacity: 0.09,
      cardShadowRadius: 10,
      buttonRadius: 17,
      inputRadius: 14,
      tileRadius: 21,
      cardPadding: 20,
    },
    liquid_glass: {
      cardRadius: 26,
      cardBorderColor: withAlpha(colors.balanceValue, 0.7),
      cardBackground: withAlpha(colors.surface, 0.84),
      heroBackground: withAlpha(colors.surface, 0.76),
      cardElevation: 5,
      cardShadowColor: colors.primary,
      cardShadowOpacity: 0.11,
      cardShadowRadius: 16,
      buttonRadius: 21,
      inputRadius: 17,
      tileRadius: 25,
      cardPadding: 20,
    },
    bento_grid: {
      cardRadius: 20,
      cardElevation: 2,
      cardShadowOpacity: 0.045,
      cardShadowRadius: 9,
      buttonRadius: 15,
      inputRadius: 13,
      tileRadius: 20,
      cardPadding: 18,
      cardMarginBottom: 12,
      heroBackground: colors.primaryLight,
    },
    spatial_ui: {
      cardRadius: 26,
      cardElevation: 5,
      cardShadowOpacity: 0.11,
      cardShadowRadius: 16,
      buttonRadius: 20,
      inputRadius: 17,
      tileRadius: 24,
      cardPadding: 22,
      cardMarginBottom: 18,
      pageGutter: 22,
      heroBackground: withAlpha(colors.surface, 0.9),
    },
  };
  return {...base, ...(profiles[interfaceStyle] || profiles.minimalism)};
};

const createStyles = (colors, compactMode = false, interfaceStyle = 'minimalism') => {
  const visual = getInterfaceStyleProfile(colors, interfaceStyle);
  return ({
  page: {flex: 1, backgroundColor: colors.background},
  pageContent: {
    flexGrow: 1,
    alignItems: 'center',
    paddingHorizontal: visual.pageGutter,
    paddingVertical: compactMode ? 16 : 24,
  },
  content: {width: '100%', maxWidth: 700, alignSelf: 'center'},
  authContent: {justifyContent: 'center', paddingVertical: 32},
  authCard: {
    backgroundColor: visual.cardBackground,
    borderRadius: visual.cardRadius,
    borderWidth: visual.cardBorderWidth,
    borderColor: visual.cardBorderColor,
    padding: compactMode ? 18 : 24,
    elevation: visual.cardElevation,
    shadowColor: visual.cardShadowColor,
    shadowOpacity: visual.cardShadowOpacity,
    shadowRadius: visual.cardShadowRadius,
    shadowOffset: {width: 0, height: 6},
  },
  brandRow: {flexDirection: 'row', alignItems: 'center', marginBottom: compactMode ? 16 : 22},
  brandMark: {
    width: 50,
    height: 50,
    borderRadius: 15,
    backgroundColor: colors.primaryButton,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  brandMarkText: {color: '#FFFFFF', fontSize: 17, fontWeight: '900'},
  brandEyebrow: {color: colors.primary, fontSize: 10, fontWeight: '800', letterSpacing: 1.5},
  title: {fontSize: 28, fontWeight: '800', color: colors.ink, letterSpacing: -0.65},
  subtitle: {fontSize: 15, lineHeight: 22, color: colors.muted, marginTop: 7, marginBottom: compactMode ? 15 : 22},
  sectionTitle: {fontSize: 17, fontWeight: '800', color: colors.ink, marginBottom: 5},
  sectionSubtitle: {fontSize: 13, lineHeight: 19, color: colors.muted, marginBottom: 17},
  card: {
    width: '100%',
    backgroundColor: visual.cardBackground,
    borderRadius: visual.cardRadius,
    borderWidth: visual.cardBorderWidth,
    borderColor: visual.cardBorderColor,
    padding: compactMode ? Math.max(12, visual.cardPadding - 4) : visual.cardPadding,
    marginBottom: compactMode ? Math.max(8, visual.cardMarginBottom - 4) : visual.cardMarginBottom,
    elevation: visual.cardElevation,
    shadowColor: visual.cardShadowColor,
    shadowOpacity: visual.cardShadowOpacity,
    shadowRadius: visual.cardShadowRadius,
    shadowOffset: {width: 0, height: 2},
  },
  reportDrawerOverlay: {
    flex: 1,
    alignItems: 'flex-end',
    backgroundColor: colors.scrim,
  },
  reportDrawerBackdrop: {position: 'absolute', top: 0, right: 0, bottom: 0, left: 0},
  reportDrawer: {
    width: '88%',
    maxWidth: 420,
    height: '100%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: 18,
    borderBottomLeftRadius: 18,
    paddingHorizontal: 18,
    paddingVertical: 12,
    elevation: 10,
  },
  input: {
    width: '100%',
    minHeight: compactMode ? 44 : 52,
    backgroundColor: interfaceStyle === 'glassmorphism' || interfaceStyle === 'liquid_glass'
      ? withAlpha(colors.input, 0.78)
      : interfaceStyle === 'neumorphism' ? colors.background : colors.input,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: visual.inputRadius,
    paddingHorizontal: compactMode ? 12 : 15,
    marginBottom: compactMode ? 9 : 13,
    fontSize: 15,
    color: colors.ink,
  },
  button: {
    minHeight: compactMode ? 44 : 50,
    paddingHorizontal: 18,
    borderRadius: visual.buttonRadius,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    marginBottom: 10,
  },
  buttonText: {fontSize: 15, fontWeight: '700'},
  buttonPrimary: {backgroundColor: colors.primaryButton},
  buttonPrimaryText: {color: '#FFFFFF'},
  buttonSuccess: {backgroundColor: colors.greenLight},
  buttonSuccessText: {color: colors.green},
  buttonDanger: {backgroundColor: colors.redLight},
  buttonDangerText: {color: colors.red},
  buttonSecondary: {backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border},
  buttonSecondaryText: {color: colors.ink},
  disabled: {opacity: 0.55},
  actionGrid: {flexDirection: 'row', marginHorizontal: -5, marginBottom: 2},
  actionButton: {flex: 1, minWidth: 0, marginHorizontal: 5},
  dashboardHero: {
    backgroundColor: visual.heroBackground,
    borderColor: visual.cardBorderColor,
    borderWidth: visual.cardBorderWidth,
    borderRadius: visual.cardRadius,
    padding: 21,
    elevation: visual.cardElevation,
    shadowColor: visual.cardShadowColor,
    shadowOpacity: visual.cardShadowOpacity,
    shadowRadius: visual.cardShadowRadius,
  },
  dashboardHeroRow: {flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between'},
  dashboardHeroType: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
    marginLeft: 10,
  },
  dashboardTileRow: {flexDirection: 'row', marginHorizontal: -5},
  dashboardTile: {
    flex: 1,
    minWidth: 0,
    minHeight: compactMode ? 88 : 104,
    padding: compactMode ? 11 : 14,
    marginHorizontal: 5,
    marginBottom: 10,
    borderRadius: visual.tileRadius,
    borderWidth: visual.cardBorderWidth,
    borderColor: visual.cardBorderColor,
    backgroundColor: visual.cardBackground,
    justifyContent: 'space-between',
    elevation: visual.cardElevation,
    shadowColor: visual.cardShadowColor,
    shadowOpacity: visual.cardShadowOpacity,
    shadowRadius: visual.cardShadowRadius,
    shadowOffset: {width: 0, height: 2},
  },
  dashboardTileTop: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  dashboardTileFeatured: interfaceStyle === 'bento_grid'
    ? {flex: 1.15, minHeight: compactMode ? 104 : 128, backgroundColor: colors.primaryLight, borderColor: colors.primary}
    : null,
  dashboardTileIconBox: {
    width: 36,
    height: 36,
    borderRadius: visual.buttonRadius,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primaryLight,
  },
  dashboardTileIcon: {fontSize: 18, fontWeight: '800', color: colors.primary},
  dashboardTileArrow: {fontSize: 20, color: colors.muted},
  dashboardTileLabel: {fontSize: 13, lineHeight: 18, fontWeight: '800', color: colors.ink, marginTop: 12},
  textButton: {paddingVertical: 12, alignItems: 'center'},
  textButtonLabel: {color: colors.primary, fontSize: 14, fontWeight: '700'},
  chipRow: {flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4, marginBottom: 12},
  chip: {
    paddingHorizontal: compactMode ? 10 : 13,
    paddingVertical: compactMode ? 7 : 9,
    borderRadius: 999,
    backgroundColor: colors.chip,
    borderWidth: 1,
    borderColor: colors.chip,
    marginHorizontal: 4,
    marginBottom: 8,
  },
  chipSelected: {backgroundColor: colors.primaryLight, borderColor: colors.primary},
  chipText: {fontSize: 12, fontWeight: '700', color: colors.muted},
  chipTextSelected: {color: colors.primary},
  styleOptionGrid: {flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4},
  styleOption: {
    width: '48%',
    minHeight: 128,
    marginHorizontal: '1%',
    marginBottom: 10,
    padding: 11,
    borderRadius: visual.cardRadius,
    borderWidth: visual.cardBorderWidth,
    borderColor: visual.cardBorderColor,
    backgroundColor: visual.cardBackground,
    elevation: visual.cardElevation,
    shadowColor: visual.cardShadowColor,
    shadowOpacity: visual.cardShadowOpacity,
    shadowRadius: visual.cardShadowRadius,
  },
  stylePreview: {height: 34, flexDirection: 'row', alignItems: 'flex-end', marginBottom: 8},
  stylePreviewBlock: {width: 20, height: 21, borderRadius: visual.buttonRadius, marginRight: 5},
  stylePreviewAccent: {width: 34, height: 12, borderRadius: 999, marginBottom: 2},
  styleOptionLabel: {fontSize: 12, lineHeight: 16, fontWeight: '800', color: colors.ink},
  styleOptionDescription: {fontSize: 10, lineHeight: 14, color: colors.muted, marginTop: 4},
  row: {flexDirection: 'row', alignItems: 'center'},
  spaceBetween: {justifyContent: 'space-between'},
  cardTitle: {fontSize: 16, fontWeight: '800', color: colors.ink},
  muted: {fontSize: 13, lineHeight: 19, color: colors.muted},
  small: {fontSize: 11, color: colors.muted, fontWeight: '800', letterSpacing: 0.8},
  statRow: {flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5},
  statCard: {
    flex: 1,
    minWidth: 145,
    backgroundColor: visual.cardBackground,
    borderRadius: visual.cardRadius,
    borderWidth: visual.cardBorderWidth,
    borderColor: visual.cardBorderColor,
    padding: compactMode ? 13 : 17,
    marginHorizontal: 5,
    marginBottom: 10,
    elevation: visual.cardElevation,
    shadowColor: visual.cardShadowColor,
    shadowOpacity: visual.cardShadowOpacity,
    shadowRadius: visual.cardShadowRadius,
  },
  statValue: {fontSize: 23, fontWeight: '900', color: colors.ink, marginTop: 10},
  balanceCard: {backgroundColor: colors.balanceCard, borderColor: colors.balanceCard, borderRadius: visual.cardRadius},
  balanceLabel: {color: colors.balanceLabel},
  balanceValue: {fontSize: 29, fontWeight: '800', color: colors.balanceValue, marginTop: 9},
  businessIcon: {
    width: 46,
    height: 46,
    borderRadius: visual.tileRadius,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 13,
  },
  businessIconText: {fontSize: 15, fontWeight: '900', color: colors.primary},
  badge: {backgroundColor: colors.primaryLight, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999},
  badgeText: {fontSize: 10, fontWeight: '800', color: colors.primary},
  emptyState: {alignItems: 'center', paddingVertical: 30, paddingHorizontal: 16},
  emptyMark: {
    width: 54,
    height: 54,
    borderRadius: 18,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 13,
  },
  emptyMarkText: {fontSize: 22, fontWeight: '800', color: colors.primary},
  emptyTitle: {fontSize: 16, fontWeight: '800', color: colors.ink, marginBottom: 5},
  center: {alignItems: 'center', justifyContent: 'center', paddingVertical: 28},
  dateRow: {flexDirection: 'row', marginHorizontal: -5, marginBottom: 12},
  dateButton: {
    flex: 1,
    minWidth: 0,
    backgroundColor: colors.input,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 13,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginHorizontal: 5,
  },
  dateButtonLabel: {fontSize: 10, fontWeight: '800', color: colors.muted, marginBottom: 6},
  dateButtonValue: {fontSize: 13, fontWeight: '700', color: colors.ink},
  datePickerOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    justifyContent: 'flex-end',
    backgroundColor: colors.scrim,
    zIndex: 10,
  },
  datePickerBackdrop: {position: 'absolute', top: 0, right: 0, bottom: 0, left: 0},
  datePickerCard: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 28,
  },
  transactionCard: {
    width: '100%',
    backgroundColor: visual.cardBackground,
    borderRadius: visual.cardRadius,
    borderWidth: visual.cardBorderWidth,
    borderColor: visual.cardBorderColor,
    padding: compactMode ? 12 : 15,
    marginBottom: compactMode ? 7 : 10,
    elevation: visual.cardElevation,
    shadowColor: visual.cardShadowColor,
    shadowOpacity: visual.cardShadowOpacity,
    shadowRadius: visual.cardShadowRadius,
  },
  transactionMark: {
    width: 42,
    height: 42,
    borderRadius: interfaceStyle === 'claymorphism' || interfaceStyle === 'liquid_glass' || interfaceStyle === 'spatial_ui' ? 21 : visual.buttonRadius,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  transactionMarkText: {fontSize: 17, fontWeight: '900'},
  transactionAmount: {fontSize: 16, fontWeight: '900', textAlign: 'right'},
  transactionMeta: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 13},
  transactionTag: {paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999},
  transactionTagText: {fontSize: 10, fontWeight: '800'},
  loadMore: {alignSelf: 'center', marginVertical: 6, paddingHorizontal: 16, paddingVertical: 10},
  loadMoreText: {fontSize: 13, color: colors.primary, fontWeight: '800'},
  listContent: {
    flexGrow: 1,
    alignItems: 'center',
    paddingHorizontal: visual.pageGutter,
    paddingVertical: compactMode ? 16 : 24,
  },
  transactionListContent: {paddingHorizontal: 12, alignItems: 'stretch'},
  });
};

function Page({
  children,
  contentStyle,
  keyboardShouldPersistTaps = 'handled',
  keyboardDismissMode = Platform.OS === 'ios' ? 'interactive' : 'on-drag',
}) {
  const {styles} = useContext(ThemeContext);
  const scrollRef = useRef(null);
  return (
    <KeyboardScrollContext.Provider value={scrollRef}>
      <SafeAreaView style={styles.page}>
        <ScrollView
          ref={scrollRef}
          style={styles.page}
          contentContainerStyle={[styles.pageContent, contentStyle]}
          automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
          keyboardDismissMode={keyboardDismissMode}
          keyboardShouldPersistTaps={keyboardShouldPersistTaps}>
          <View style={styles.content}>{children}</View>
        </ScrollView>
      </SafeAreaView>
    </KeyboardScrollContext.Provider>
  );
}

function Field({value, onChangeText, placeholder, secureTextEntry, showPasswordToggle = false, keyboardType, autoCapitalize = 'sentences', maxLength}) {
  const {colors, styles} = useContext(ThemeContext);
  const {translate} = useContext(LanguageContext);
  const scrollRef = useContext(KeyboardScrollContext);
  const inputRef = useRef(null);
  const [passwordVisible, setPasswordVisible] = useState(false);
  const input = (
    <TextInput
      ref={inputRef}
      style={showPasswordToggle && Boolean(value) ? [styles.input, {paddingRight: 76}] : styles.input}
      onFocus={() => scrollInputIntoView(scrollRef, inputRef)}
      value={value}
      onChangeText={text => {
        if (showPasswordToggle && !text) setPasswordVisible(false);
        onChangeText(text);
      }}
      placeholder={translate(placeholder)}
      placeholderTextColor={colors.muted}
      secureTextEntry={secureTextEntry && !(showPasswordToggle && passwordVisible)}
      keyboardType={keyboardType}
      autoCapitalize={autoCapitalize}
      maxLength={maxLength}
      autoCorrect={false}
    />
  );
  if (!showPasswordToggle) return input;
  return (
    <View style={{position: 'relative'}}>
      {input}
      {Boolean(value) && (
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={translate(passwordVisible ? 'Hide password' : 'Show password')}
          onPress={() => setPasswordVisible(visible => !visible)}
          style={{
            position: 'absolute',
            right: 10,
            top: 0,
            bottom: styles.input.marginBottom,
            justifyContent: 'center',
            paddingHorizontal: 4,
          }}>
          <Text style={{color: colors.primary, fontSize: 13, fontWeight: '700'}}>
            {translate(passwordVisible ? 'Hide' : 'Show')}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

function Primary({title, onPress, variant = 'primary', disabled = false, loading = false, style}) {
  const {colors, styles} = useContext(ThemeContext);
  const variantName = variant[0].toUpperCase() + variant.slice(1);
  return (
    <TouchableOpacity
      accessibilityRole="button"
      disabled={disabled || loading}
      onPress={onPress}
      style={[
        styles.button,
        styles[`button${variantName}`],
        style,
        (disabled || loading) && styles.disabled,
      ]}>
      {loading ? (
        <ActivityIndicator color={variant === 'primary' ? '#FFFFFF' : colors.primary} />
      ) : (
        <Text style={[styles.buttonText, styles[`button${variantName}Text`]]}>{title}</Text>
      )}
    </TouchableOpacity>
  );
}

function Chip({label, selected, onPress}) {
  const {styles} = useContext(ThemeContext);
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityState={{selected}}
      onPress={onPress}
      style={[styles.chip, selected && styles.chipSelected]}>
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </TouchableOpacity>
  );
}

function DashboardTile({icon, label, onPress, featured = false}) {
  const {styles} = useContext(ThemeContext);
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.dashboardTile, featured && styles.dashboardTileFeatured]}>
      <View style={styles.dashboardTileTop}>
        <View style={styles.dashboardTileIconBox}>
          <Text style={styles.dashboardTileIcon}>{icon}</Text>
        </View>
        <Text style={styles.dashboardTileArrow}>›</Text>
      </View>
      <Text style={styles.dashboardTileLabel}>{label}</Text>
    </TouchableOpacity>
  );
}

function EmptyState({title, message, mark = '+'}) {
  const {styles} = useContext(ThemeContext);
  return (
    <View style={styles.emptyState}>
      <View style={styles.emptyMark}><Text style={styles.emptyMarkText}>{mark}</Text></View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={[styles.muted, {textAlign: 'center'}]}>{message}</Text>
    </View>
  );
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[character]));
}

function formatDate(value, language = 'en') {
  const locale = language === 'hi' ? 'hi-IN' : 'en-IN';
  return value
    ? value.toLocaleDateString(locale, {day: '2-digit', month: 'short', year: 'numeric'})
    : (language === 'hi' ? 'कोई भी तारीख' : 'Any date');
}

function AuthScreen({navigation, route}) {
  const {colors, styles} = useContext(ThemeContext);
  const {setToken} = useContext(AuthContext);
  const {language} = useContext(LanguageContext);
  const signup = route.name === 'SignUp';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!email.trim() || !password || (signup && !name.trim())) {
      return Alert.alert('Required', 'Please complete all fields.');
    }
    setBusy(true);
    try {
      const {data} = await api.post(`/auth/${signup ? 'signup' : 'login'}`, {
        name: name.trim(),
        email: email.trim(),
        password,
      });
      await AsyncStorage.setItem('token', data.token);
      if (signup && typeof data.welcomeEmailSent === 'boolean') {
        Alert.alert(
          translateText('Account created', language),
          translateText(data.message, language),
        );
      }
      setToken(data.token);
    } catch (error) {
      Alert.alert(
        signup ? 'Account creation failed' : 'Sign in failed',
        error.response?.data?.message ||
          `Cannot reach ${api.defaults.baseURL}. Check the server address and connect your phone to a network that can reach the backend.`,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
      <Page contentStyle={styles.authContent} keyboardShouldPersistTaps="handled">
        <View style={styles.authCard}>
          <View style={styles.brandRow}>
            <View style={styles.brandMark}><Text style={styles.brandMarkText}>BM</Text></View>
            <View>
              <Text style={styles.brandEyebrow}>BUSINESS FINANCE</Text>
              <Text style={{fontSize: 17, fontWeight: '800', color: colors.ink}}>Business Manager</Text>
            </View>
          </View>
          <Text style={styles.title}>{signup ? 'Create your account' : 'Welcome back'}</Text>
          <Text style={styles.subtitle}>
            {signup ? 'Set up your account and keep your business organized.' : 'Sign in to manage your businesses and finances.'}
          </Text>
          {signup && <Field value={name} onChangeText={setName} placeholder="Full name" />}
          <Field
            value={email}
            onChangeText={setEmail}
            placeholder="Email address"
            keyboardType="email-address"
            autoCapitalize="none"
          />
          <Field
            value={password}
            onChangeText={setPassword}
            placeholder="Password"
            secureTextEntry
            showPasswordToggle
            autoCapitalize="none"
          />
          <Primary
            title={signup ? 'Create account' : 'Sign in'}
            onPress={submit}
            loading={busy}
            disabled={busy}
          />
          <TouchableOpacity
            accessibilityRole="button"
            style={styles.textButton}
            onPress={() => navigation.navigate(signup ? 'Login' : 'SignUp')}>
            <Text style={styles.textButtonLabel}>
              {signup ? 'Already have an account? Sign in' : 'New here? Create an account'}
            </Text>
          </TouchableOpacity>
        </View>
      </Page>
  );
}

function ResetPasswordScreen({navigation, route}) {
  const {styles} = useContext(ThemeContext);
  const {setToken} = useContext(AuthContext);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const resetToken = typeof route.params?.token === 'string' ? route.params.token : '';

  const submit = async () => {
    if (password.length < 8)
      return Alert.alert('Password too short', 'Use at least 8 characters.');
    if (password !== confirmPassword)
      return Alert.alert('Passwords do not match', 'Enter the same password in both fields.');
    if (!resetToken)
      return Alert.alert('Invalid reset link', 'Request a new password reset link and try again.');

    setBusy(true);
    try {
      const {data} = await api.post('/auth/reset-password', {token: resetToken, password});
      try {
        await AsyncStorage.removeItem('token');
      } catch (error) {
        console.error('Could not clear the saved session after password reset:', error);
      }
      setToken(null);
      Alert.alert('Password updated', data.message);
    } catch (error) {
      Alert.alert('Could not reset password', error.response?.data?.message || 'Request a new reset link and try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
      <Page contentStyle={styles.authContent} keyboardShouldPersistTaps="handled">
        <View style={styles.authCard}>
          <Text style={styles.title}>Set a new password</Text>
          <Text style={styles.subtitle}>Choose a password with at least 8 characters.</Text>
          {!resetToken && (
            <Text style={[styles.muted, {marginBottom: 12}]}>
              This reset link is incomplete. Request a new one from the sign-in screen.
            </Text>
          )}
          <Field
            value={password}
            onChangeText={setPassword}
            placeholder="New password"
            secureTextEntry
            showPasswordToggle
            autoCapitalize="none"
          />
          <Field
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            placeholder="Confirm new password"
            secureTextEntry
            showPasswordToggle
            autoCapitalize="none"
          />
          <Primary title="Update password" onPress={submit} loading={busy} disabled={busy || !resetToken} />
          <TouchableOpacity
            accessibilityRole="button"
            style={styles.textButton}
            onPress={() => navigation.navigate('Login')}>
            <Text style={styles.textButtonLabel}>Back to sign in</Text>
          </TouchableOpacity>
        </View>
      </Page>
  );
}

function SettingsScreen({navigation}) {
  const {
    colors,
    styles,
    darkMode,
    setDarkMode,
    showLatestTransactionPopup,
    setShowLatestTransactionPopup,
    showInvoiceReminders,
    setShowInvoiceReminders,
    themeName,
    setThemeName,
    interfaceStyle,
    setInterfaceStyle,
    homeAccent,
    setHomeAccent,
    fontSizePreference,
    setFontSizePreference,
    compactLayout,
    setCompactLayout,
    showFinancialSummary,
    setShowFinancialSummary,
    showQuickActions,
    setShowQuickActions,
    showMonthlyInsights,
    setShowMonthlyInsights,
  } = useContext(ThemeContext);
  const {language, setLanguage} = useContext(LanguageContext);
  const {setToken} = useContext(AuthContext);
  const text = {
    title: 'Settings',
    subtitle: 'Manage your account and app preferences.',
    profile: 'Profile',
    profileDetails: 'View or update your name and email',
    appearance: 'Appearance',
    darkMode: 'Dark mode',
    darkDescription: 'Use a darker color theme',
    colorTheme: 'Color theme',
    colorThemeDescription: 'Choose a color palette for the app.',
    interfaceStyle: 'Interface style',
    interfaceStyleDescription: 'Choose how cards, controls, and dashboard layout look.',
    homeAccent: 'Home accent',
    homeAccentDescription: 'Choose an accent color independent of the selected theme.',
    fontSize: 'Font size',
    layoutDensity: 'Layout density',
    comfortable: 'Comfortable',
    compact: 'Compact',
    dashboardPreferences: 'Dashboard preferences',
    overviewSections: 'Overview sections',
    financialSummary: 'Financial summary',
    financialSummaryDescription: 'Show income, expenses, and balance.',
    quickActions: 'Quick actions',
    quickActionsDescription: 'Show income and expense shortcuts.',
    monthlyInsights: 'Monthly insights',
    monthlyInsightsDescription: 'Show monthly income and expense trends.',
    latestPopup: 'Latest transaction popup',
    latestPopupDescription: 'Show the latest transaction when Overview opens.',
    invoiceReminders: 'Invoice due reminders',
    invoiceRemindersDescription: 'Show overdue and upcoming invoices on Overview.',
    language: 'Language',
    languageDescription: 'Settings language',
    about: 'About application',
    aboutDescription: 'App information and version',
    signOut: 'Sign out',
    signOutError: 'Could not sign out. Please try again.',
  };

  const preferenceToggle = (label, description, value, onValueChange) => (
    <View style={[styles.row, styles.spaceBetween, {marginTop: 8}]}>
      <View style={{flex: 1, paddingRight: 12}}>
        <Text style={styles.cardTitle}>{label}</Text>
        <Text style={[styles.muted, {marginTop: 4}]}>{description}</Text>
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onValueChange}
        trackColor={{false: colors.border, true: colors.primaryLight}}
        thumbColor={value ? colors.primary : colors.surface}
      />
    </View>
  );

  const signOut = async () => {
    try {
      await AsyncStorage.removeItem('token');
      setToken(null);
    } catch {
      Alert.alert('Error', text.signOutError);
    }
  };

  return (
    <Page>
      <Text style={styles.brandEyebrow}>{text.appearance.toUpperCase()}</Text>
      <Text style={[styles.title, {marginTop: 5}]}>{text.title}</Text>
      <Text style={styles.subtitle}>{text.subtitle}</Text>

      <TouchableOpacity
        accessibilityRole="button"
        style={styles.card}
        onPress={() => navigation.navigate('Profile')}>
        <View style={[styles.row, styles.spaceBetween]}>
          <View style={{flex: 1, paddingRight: 12}}>
            <Text style={styles.cardTitle}>{text.profile}</Text>
            <Text style={[styles.muted, {marginTop: 4}]}>{text.profileDetails}</Text>
          </View>
          <Text style={{fontSize: 22, color: colors.primary}}>›</Text>
        </View>
      </TouchableOpacity>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{text.appearance}</Text>
        {preferenceToggle(text.darkMode, text.darkDescription, darkMode, setDarkMode)}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{text.colorTheme}</Text>
        <Text style={[styles.muted, {marginBottom: 12}]}>{text.colorThemeDescription}</Text>
        <View style={styles.chipRow}>
          {themeOptions.map(option => {
            const selected = themeName === option.id;
            return (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityState={{selected}}
                key={option.id}
                onPress={() => setThemeName(option.id)}
                style={[styles.chip, selected && styles.chipSelected]}>
                <View style={styles.row}>
                  <View style={{
                    width: 12,
                    height: 12,
                    borderRadius: 6,
                    marginRight: 6,
                    backgroundColor: option.swatch,
                  }} />
                  <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{option.label}</Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{text.interfaceStyle}</Text>
        <Text style={[styles.muted, {marginBottom: 12}]}>{text.interfaceStyleDescription}</Text>
        <View style={styles.styleOptionGrid}>
          {interfaceStyleOptions.map(option => {
            const selected = interfaceStyle === option.id;
            const appearance = getInterfaceStyleProfile(colors, option.id);
            return (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityState={{selected}}
                key={option.id}
                onPress={() => setInterfaceStyle(option.id)}
                style={[
                  styles.styleOption,
                  {
                    borderRadius: appearance.cardRadius,
                    borderWidth: appearance.cardBorderWidth,
                    borderColor: selected ? colors.primary : appearance.cardBorderColor,
                    backgroundColor: appearance.cardBackground,
                    elevation: appearance.cardElevation,
                    shadowColor: appearance.cardShadowColor,
                    shadowOpacity: appearance.cardShadowOpacity,
                    shadowRadius: appearance.cardShadowRadius,
                  },
                ]}>
                <View style={[
                  styles.stylePreview,
                  {
                    backgroundColor: appearance.heroBackground,
                    borderColor: appearance.cardBorderColor,
                    borderWidth: appearance.cardBorderWidth,
                    borderRadius: appearance.cardRadius,
                    padding: 5,
                  },
                ]}>
                  <View style={[styles.stylePreviewBlock, {backgroundColor: colors.primaryLight, borderRadius: appearance.buttonRadius}]} />
                  <View style={[styles.stylePreviewAccent, {backgroundColor: colors.primaryButton}]} />
                </View>
                <Text style={styles.styleOptionLabel}>{option.label}</Text>
                <Text style={styles.styleOptionDescription}>{option.description}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{text.homeAccent}</Text>
        <Text style={[styles.muted, {marginBottom: 12}]}>{text.homeAccentDescription}</Text>
        <View style={styles.chipRow}>
          {homeAccentOptions.map(option => {
            const selected = homeAccent === option.id;
            const swatch = option.swatch || themeOptions.find(item => item.id === themeName)?.swatch || colors.primary;
            return (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityState={{selected}}
                key={option.id}
                onPress={() => setHomeAccent(option.id)}
                style={[styles.chip, selected && styles.chipSelected]}>
                <View style={styles.row}>
                  <View style={{
                    width: 12,
                    height: 12,
                    borderRadius: 6,
                    marginRight: 6,
                    backgroundColor: swatch,
                  }} />
                  <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{option.label}</Text>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{text.fontSize}</Text>
        <View style={styles.chipRow}>
          {fontSizeOptions.map(option => (
            <Chip
              key={option.id}
              label={option.label}
              selected={fontSizePreference === option.id}
              onPress={() => setFontSizePreference(option.id)}
            />
          ))}
        </View>
        <Text style={styles.sectionTitle}>{text.layoutDensity}</Text>
        <View style={styles.chipRow}>
          <Chip label={text.comfortable} selected={!compactLayout} onPress={() => setCompactLayout(false)} />
          <Chip label={text.compact} selected={compactLayout} onPress={() => setCompactLayout(true)} />
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{text.dashboardPreferences}</Text>
        {preferenceToggle(text.latestPopup, text.latestPopupDescription, showLatestTransactionPopup, setShowLatestTransactionPopup)}
        <View style={{height: 1, backgroundColor: colors.border, marginVertical: 12}} />
        {preferenceToggle(text.invoiceReminders, text.invoiceRemindersDescription, showInvoiceReminders, setShowInvoiceReminders)}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{text.overviewSections}</Text>
        {preferenceToggle(text.financialSummary, text.financialSummaryDescription, showFinancialSummary, setShowFinancialSummary)}
        <View style={{height: 1, backgroundColor: colors.border, marginVertical: 12}} />
        {preferenceToggle(text.quickActions, text.quickActionsDescription, showQuickActions, setShowQuickActions)}
        <View style={{height: 1, backgroundColor: colors.border, marginVertical: 12}} />
        {preferenceToggle(text.monthlyInsights, text.monthlyInsightsDescription, showMonthlyInsights, setShowMonthlyInsights)}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{text.language}</Text>
        <Text style={[styles.muted, {marginBottom: 12}]}>{text.languageDescription}</Text>
        <View style={styles.chipRow}>
          <Chip label="English" selected={language === 'en'} onPress={() => setLanguage('en')} />
          <Chip label="हिन्दी" selected={language === 'hi'} onPress={() => setLanguage('hi')} />
        </View>
      </View>

      <TouchableOpacity
        accessibilityRole="button"
        style={styles.card}
        onPress={() => navigation.navigate('About')}>
        <View style={[styles.row, styles.spaceBetween]}>
          <View style={{flex: 1, paddingRight: 12}}>
            <Text style={styles.cardTitle}>{text.about}</Text>
            <Text style={[styles.muted, {marginTop: 4}]}>{text.aboutDescription}</Text>
          </View>
          <Text style={{fontSize: 22, color: colors.primary}}>›</Text>
        </View>
      </TouchableOpacity>

      <Primary title={text.signOut} onPress={signOut} variant="danger" />
    </Page>
  );
}

function ProfileScreen() {
  const {styles} = useContext(ThemeContext);
  const [profile, setProfile] = useState(null);
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    api.get('/auth/profile')
      .then(({data}) => {
        if (active) {
          setProfile(data);
          setName(data.name);
        }
      })
      .catch(error => {
        if (active) Alert.alert('Error', error.response?.data?.message || 'Could not load profile');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []));

  const save = async () => {
    if (!name.trim()) return Alert.alert('Required', 'Enter your name.');
    setSaving(true);
    try {
      const {data} = await api.patch('/auth/profile', {name: name.trim()});
      setProfile(data);
      setName(data.name);
      Alert.alert('Saved', 'Your profile has been updated.');
    } catch (error) {
      Alert.alert('Error', error.response?.data?.message || 'Could not update profile');
    } finally {
      setSaving(false);
    }
  };

  const text = {title: 'Profile', subtitle: 'View and update your account details.', name: 'Full name', email: 'Email address', save: 'Save changes'};

  return (
    <Page>
      <Text style={styles.title}>{text.title}</Text>
      <Text style={styles.subtitle}>{text.subtitle}</Text>
      {loading ? (
        <View style={styles.center}><ActivityIndicator /></View>
      ) : profile ? (
        <View style={styles.card}>
          <Text style={[styles.small, {marginBottom: 9}]}>{text.name.toUpperCase()}</Text>
          <Field value={name} onChangeText={setName} placeholder={text.name} maxLength={100} />
          <Text style={[styles.small, {marginBottom: 9}]}>{text.email.toUpperCase()}</Text>
          <Text style={[styles.cardTitle, {marginBottom: 18}]}>{profile.email}</Text>
          <Primary title={text.save} onPress={save} loading={saving} disabled={saving} />
        </View>
      ) : (
        <View style={styles.card}>
          <EmptyState title="Profile unavailable" message="Go back and try again." mark="!" />
        </View>
      )}
    </Page>
  );
}

function AboutScreen() {
  const {styles} = useContext(ThemeContext);

  return (
    <Page>
      <Text style={styles.title}>About application</Text>
      <Text style={styles.subtitle}>
        A simple way to organize your business and finances.
      </Text>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Business Manager</Text>
        <Text style={[styles.muted, {marginTop: 8}]}>
          Version 1.0.0
        </Text>
        <Text style={[styles.muted, {marginTop: 16}]}>
          Manage businesses, record income and expenses, and review transaction reports.
        </Text>
      </View>
    </Page>
  );
}

function BusinessesScreen({navigation}) {
  const {colors, styles} = useContext(ThemeContext);
  const [items, setItems] = useState([]);
  const [name, setName] = useState('');
  const [type, setType] = useState('HOTEL');
  const [customType, setCustomType] = useState('');
  const [address, setAddress] = useState('');
  const [search, setSearch] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [addBusinessExpanded, setAddBusinessExpanded] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(false);
    api.get('/businesses')
      .then(response => {
        if (active) {
          setItems(response.data);
          if (!response.data.length) setAddBusinessExpanded(true);
        }
      })
      .catch(error => {
        if (active) {
          setLoadError(true);
          if (error.response?.status === 401) {
            Alert.alert('Session expired', 'Please sign in again.');
          } else {
            Alert.alert('Error', error.response?.data?.message || 'Could not load businesses');
          }
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [refresh]);

  const add = async () => {
    if (!name.trim()) return Alert.alert('Required', 'Enter a business name to continue.');
    const businessType = type === 'CUSTOM' ? customType.trim() : type;
    if (!businessType) return Alert.alert('Required', 'Enter a business type to continue.');
    if (businessType.length > 64) return Alert.alert('Invalid business type', 'Business type must be 64 characters or fewer.');
    setAdding(true);
    try {
      await api.post('/businesses', {name: name.trim(), type: businessType, address: address.trim()});
      setName('');
      setAddress('');
      setType('HOTEL');
      setCustomType('');
      setAddBusinessExpanded(false);
      setRefresh(current => current + 1);
    } catch (error) {
      Alert.alert('Error', error.response?.data?.message || 'Could not create business');
    } finally {
      setAdding(false);
    }
  };

  const types = ['HOTEL', 'HOSTEL', 'HOME', 'COMPANY', 'CUSTOM'];
  const filteredItems = items.filter(item =>
    `${item.name} ${item.type} ${item.address || ''}`.toLowerCase().includes(search.trim().toLowerCase()),
  );

  return (
    <Page>
      <Text style={styles.brandEyebrow}>YOUR WORKSPACE</Text>
      <Text style={[styles.title, {marginTop: 5}]}>My businesses</Text>
      <Text style={styles.subtitle}>Keep your properties and business finances in one place.</Text>

      {addBusinessExpanded ? (
        <View style={styles.card}>
          <View style={[styles.row, styles.spaceBetween, {marginBottom: 12}]}>
            <Text style={styles.sectionTitle}>Add a business</Text>
            {items.length > 0 && (
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => setAddBusinessExpanded(false)}
                style={{padding: 5}}>
                <Text style={styles.textButtonLabel}>Close</Text>
              </TouchableOpacity>
            )}
          </View>
          <Text style={styles.sectionSubtitle}>Start by adding a business or property to your workspace.</Text>
          <Field value={name} onChangeText={setName} placeholder="Business name" />
          <Text style={[styles.small, {marginBottom: 9}]}>BUSINESS TYPE</Text>
          <View style={styles.chipRow}>
            {types.map(item => (
              <Chip
                key={item}
                label={item === 'CUSTOM' ? 'OTHER' : item}
                selected={type === item}
                onPress={() => setType(item)}
              />
            ))}
          </View>
          {type === 'CUSTOM' && (
            <Field
              value={customType}
              onChangeText={setCustomType}
              placeholder="Enter your business type"
              maxLength={64}
            />
          )}
          <Field value={address} onChangeText={setAddress} placeholder="Address (optional)" />
          <Primary title="Add business" onPress={add} loading={adding} disabled={adding} />
        </View>
      ) : (
        <TouchableOpacity
          accessibilityRole="button"
          style={[styles.card, {paddingVertical: 13, marginBottom: 12}]}
          onPress={() => setAddBusinessExpanded(true)}>
          <View style={[styles.row, styles.spaceBetween]}>
            <Text style={styles.cardTitle}>Add a business</Text>
            <Text style={[styles.textButtonLabel, {fontSize: 20}]}>+</Text>
          </View>
        </TouchableOpacity>
      )}

      <View style={[styles.row, styles.spaceBetween, {marginBottom: 12, marginTop: 8}]}>
        <View>
          <Text style={styles.sectionTitle}>Your businesses</Text>
          <Text style={styles.muted}>{items.length} {items.length === 1 ? 'business' : 'businesses'}</Text>
        </View>
        {items.length > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{items.length} TOTAL</Text>
          </View>
        )}
      </View>

      {items.length > 0 && (
        <Field
          value={search}
          onChangeText={setSearch}
          placeholder="Search name, type, or address"
          autoCapitalize="none"
        />
      )}

      {loading ? (
        <View style={styles.center}><ActivityIndicator size="large" color={colors.primary} /></View>
      ) : loadError ? (
        <View style={styles.card}>
          <EmptyState title="Couldn't load businesses" message="Check your connection, then try again." mark="!" />
          <Primary title="Try again" onPress={() => setRefresh(current => current + 1)} variant="secondary" />
        </View>
      ) : items.length === 0 ? (
        <View style={styles.card}>
          <EmptyState title="Your workspace is ready" message="Add your first business above to get started." />
        </View>
      ) : filteredItems.length === 0 ? (
        <View style={styles.card}>
          <EmptyState title="No matches found" message="Try a different name, business type, or address." mark="⌕" />
        </View>
      ) : (
        filteredItems.map(business => (
          <TouchableOpacity
            accessibilityRole="button"
            key={business.id}
            style={styles.card}
            onPress={() => navigation.navigate('Dashboard', {business})}>
            <View style={styles.row}>
              <View style={styles.businessIcon}>
                <Text style={styles.businessIconText}>{business.name?.trim()?.[0]?.toUpperCase() || 'B'}</Text>
              </View>
              <View style={{flex: 1}}>
                <Text style={styles.cardTitle}>{business.name}</Text>
                <Text style={[styles.muted, {marginTop: 3}]}>{business.address || 'No address added'}</Text>
              </View>
              <View style={styles.badge}><Text style={styles.badgeText}>{business.type}</Text></View>
            </View>
            <View style={[styles.row, styles.spaceBetween, {marginTop: 17}]}>
              <Text style={[styles.muted, {color: colors.primary, fontWeight: '700'}]}>View financial dashboard</Text>
              <Text style={{fontSize: 18, color: colors.primary}}>›</Text>
            </View>
          </TouchableOpacity>
        ))
      )}
    </Page>
  );
}

function DashboardScreen({route, navigation}) {
  const {
    colors,
    styles,
    showLatestTransactionPopup,
    showInvoiceReminders,
    showFinancialSummary,
    showQuickActions,
    showMonthlyInsights,
  } = useContext(ThemeContext);
  const {language} = useContext(LanguageContext);
  const {business} = route.params;
  const [data, setData] = useState(null);
  const [invoices, setInvoices] = useState([]);
  const [invoiceReminderError, setInvoiceReminderError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [latestPopupVisible, setLatestPopupVisible] = useState(false);
  const shownLatestTransactionId = useRef(null);

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    setInvoiceReminderError(false);
    const requests = [api.get(`/dashboard/${business.id}`)];
    if (showInvoiceReminders) requests.push(api.get(`/invoices/${business.id}`));
    Promise.allSettled(requests).then(([dashboardResult, invoiceResult]) => {
      if (!active) return;
      if (dashboardResult.status === 'fulfilled') {
        setData(dashboardResult.value.data);
      } else {
        Alert.alert('Error', dashboardResult.reason.response?.data?.message || 'Could not load dashboard');
      }
      if (!showInvoiceReminders) {
        setInvoices([]);
      } else if (invoiceResult?.status === 'fulfilled') {
        setInvoices(invoiceResult.value.data);
        setInvoiceReminderError(false);
      } else {
        setInvoiceReminderError(true);
      }
    })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [business.id, showInvoiceReminders]));

  useEffect(() => {
    if (!showLatestTransactionPopup) {
      setLatestPopupVisible(false);
      return;
    }
    const latestTransaction = data?.latestTransaction;
    if (latestTransaction && latestTransaction.id !== shownLatestTransactionId.current) {
      shownLatestTransactionId.current = latestTransaction.id;
      setLatestPopupVisible(true);
    }
  }, [data?.latestTransaction?.id, showLatestTransactionPopup]);

  const money = amount => `₹${Number(amount || 0).toLocaleString('en-IN', {maximumFractionDigits: 2})}`;
  const maxMonthlyAmount = Math.max(
    1,
    ...(data?.monthlyInsights || []).flatMap(month => [month.income, month.expenses]),
  );
  const monthlyInsights = data?.monthlyInsights || [];
  const currentMonth = monthlyInsights[monthlyInsights.length - 1];
  const previousMonth = monthlyInsights[monthlyInsights.length - 2];
  const monthlyChange = (current, previous) => {
    if (previous === 0) return current === 0 ? 'No change' : 'New this month';
    const change = ((current - previous) / Math.abs(previous)) * 100;
    return `${change > 0 ? '+' : ''}${change.toFixed(1)}% vs previous month`;
  };
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const daysUntilDue = dueDate => {
    const date = new Date(dueDate);
    return Math.round((
      Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - todayUtc
    ) / 86400000);
  };
  const dueInvoices = invoices
    .filter(invoice => invoice.status !== 'PAID' && invoice.dueDate)
    .map(invoice => ({invoice, daysUntilDue: daysUntilDue(invoice.dueDate)}))
    .filter(item => item.daysUntilDue <= 7)
    .sort((left, right) => left.daysUntilDue - right.daysUntilDue);
  const canEdit = business.role !== 'VIEWER';

  return (
    <Page>
      <View style={[styles.card, styles.dashboardHero]}>
        <View style={styles.dashboardHeroRow}>
          <View style={{flex: 1}}>
            <Text style={styles.brandEyebrow}>BUSINESS OVERVIEW</Text>
            <Text style={[styles.title, {marginTop: 7}]}>{business.name}</Text>
          </View>
          <View style={styles.dashboardHeroType}>
            <Text style={styles.badgeText}>{business.type}</Text>
          </View>
        </View>
        <Text style={[styles.muted, {marginTop: 8, marginBottom: 0}]}>Your financial snapshot</Text>
      </View>

      {loading ? (
        <View style={styles.card}><View style={styles.center}><ActivityIndicator size="large" color={colors.primary} /></View></View>
      ) : data ? (
        showFinancialSummary ? <>
          <View style={styles.statRow}>
            <View style={styles.statCard}>
              <Text style={styles.small}>TOTAL INCOME</Text>
              <Text style={[styles.statValue, {color: colors.green}]}>{money(data.income)}</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.small}>TOTAL EXPENSES</Text>
              <Text style={[styles.statValue, {color: colors.red}]}>{money(data.expenses)}</Text>
            </View>
          </View>
          <View style={[styles.card, styles.balanceCard]}>
            <Text style={[styles.small, styles.balanceLabel]}>CURRENT BALANCE</Text>
            <Text style={styles.balanceValue}>{money(data.balance)}</Text>
            <Text style={[styles.muted, {color: colors.balanceMuted, marginTop: 5}]}>Income minus expenses</Text>
          </View>
        </> : null
      ) : (
        <View style={styles.card}>
          <EmptyState title="Dashboard unavailable" message="Go back and try opening this business again." mark="!" />
        </View>
      )}

      {showInvoiceReminders && dueInvoices.length > 0 && (
        <View style={styles.card}>
          <View style={[styles.row, styles.spaceBetween, {marginBottom: 8}]}>
            <View style={{flex: 1, paddingRight: 10}}>
              <Text style={styles.sectionTitle}>Payment reminders</Text>
              <Text style={styles.muted}>Overdue or due within 7 days</Text>
            </View>
            <View style={[styles.badge, {backgroundColor: colors.redLight}]}>
              <Text style={[styles.badgeText, {color: colors.red}]}>{dueInvoices.length}</Text>
            </View>
          </View>
          {dueInvoices.slice(0, 3).map(({invoice, daysUntilDue: days}) => (
            <TouchableOpacity
              accessibilityRole="button"
              key={invoice.id}
              onPress={() => navigation.navigate('Invoices', {business})}
              style={[styles.row, styles.spaceBetween, {paddingVertical: 10, borderTopWidth: 1, borderColor: colors.border}]}>
              <View style={{flex: 1, paddingRight: 10}}>
                <Text numberOfLines={1} style={styles.cardTitle}>{invoice.customerName}</Text>
                <Text numberOfLines={1} style={[styles.muted, {marginTop: 3}]}>
                  {invoice.invoiceNumber} · {invoice.description}
                </Text>
              </View>
              <View style={{alignItems: 'flex-end'}}>
                <Text style={styles.cardTitle}>{money(invoice.amount)}</Text>
                <Text style={[styles.small, {color: days < 0 ? colors.red : colors.primary, marginTop: 3}]}>
                  {days < 0 ? `${Math.abs(days)} days overdue` : days === 0 ? 'Due today' : `Due in ${days} days`}
                </Text>
              </View>
            </TouchableOpacity>
          ))}
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => navigation.navigate('Invoices', {business})}
            style={{alignSelf: 'flex-end', paddingVertical: 8}}>
            <Text style={styles.textButtonLabel}>View all invoices</Text>
          </TouchableOpacity>
        </View>
      )}
      {showInvoiceReminders && invoiceReminderError && (
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => navigation.navigate('Invoices', {business})}
          style={[styles.card, {borderColor: colors.red}]}>
          <Text style={styles.cardTitle}>Payment reminders unavailable</Text>
          <Text style={[styles.muted, {marginTop: 4}]}>Tap to open invoices and check due dates.</Text>
        </TouchableOpacity>
      )}

      {showQuickActions && (
        <>
          <Text style={[styles.sectionTitle, {marginTop: 8, marginBottom: 12}]}>Quick actions</Text>
          {canEdit && (
            <View style={styles.actionGrid}>
              <Primary
                style={styles.actionButton}
                title="+  Income"
                variant="success"
                onPress={() => navigation.navigate('AddTransaction', {business, type: 'INCOME'})}
              />
              <Primary
                style={styles.actionButton}
                title="−  Expense"
                variant="danger"
                onPress={() => navigation.navigate('AddTransaction', {business, type: 'EXPENSE'})}
              />
            </View>
          )}
        </>
      )}

      <Text style={[styles.sectionTitle, {marginTop: 10, marginBottom: 12}]}>Manage your business</Text>
      <View style={styles.dashboardTileRow}>
        <DashboardTile featured icon="↗" label="View transaction history" onPress={() => navigation.navigate('Transactions', {business})} />
        <DashboardTile icon="↻" label="Recurring transactions" onPress={() => navigation.navigate('Recurring', {business})} />
      </View>
      <View style={styles.dashboardTileRow}>
        <DashboardTile icon="▤" label="Invoices & receipts" onPress={() => navigation.navigate('Invoices', {business})} />
        <DashboardTile icon="◷" label="Budgets & alerts" onPress={() => navigation.navigate('Budgets', {business})} />
      </View>
      <View style={styles.dashboardTileRow}>
        <DashboardTile icon="♙" label="Team access" onPress={() => navigation.navigate('Team', {business})} />
        <DashboardTile icon="⇧" label="Backup & data export" onPress={() => navigation.navigate('DataTools', {business})} />
      </View>
      {data && showMonthlyInsights && (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Monthly insights</Text>
          <Text style={[styles.muted, {marginBottom: 14}]}>Income and expenses over the last six months.</Text>
          {currentMonth && previousMonth && (
            <View style={[styles.card, {marginHorizontal: 0, marginBottom: 14, padding: 14, backgroundColor: colors.primaryLight}]}>
              <Text style={styles.cardTitle}>Month-over-month</Text>
              <Text style={[styles.muted, {marginTop: 3}]}>
                {currentMonth.label} compared with {previousMonth.label}
              </Text>
              <View style={[styles.row, {marginTop: 12}]}>
                <View style={{flex: 1, minWidth: 0}}>
                  <Text style={styles.small}>INCOME</Text>
                  <Text numberOfLines={1} style={[styles.cardTitle, {marginTop: 4}]}>{money(currentMonth.income)}</Text>
                  <Text style={[styles.small, {
                    color: currentMonth.income >= previousMonth.income ? colors.green : colors.red,
                    marginTop: 4,
                    letterSpacing: 0,
                  }]}>
                    {monthlyChange(currentMonth.income, previousMonth.income)}
                  </Text>
                </View>
                <View style={{width: 1, height: 58, backgroundColor: colors.border, marginHorizontal: 12}} />
                <View style={{flex: 1, minWidth: 0}}>
                  <Text style={styles.small}>EXPENSES</Text>
                  <Text numberOfLines={1} style={[styles.cardTitle, {marginTop: 4}]}>{money(currentMonth.expenses)}</Text>
                  <Text style={[styles.small, {
                    color: currentMonth.expenses <= previousMonth.expenses ? colors.green : colors.red,
                    marginTop: 4,
                    letterSpacing: 0,
                  }]}>
                    {monthlyChange(currentMonth.expenses, previousMonth.expenses)}
                  </Text>
                </View>
              </View>
            </View>
          )}
          {(data.monthlyInsights || []).map(month => (
            <View key={month.month} style={{marginBottom: 13}}>
              <View style={[styles.row, styles.spaceBetween, {marginBottom: 6}]}>
                <Text style={styles.small}>{month.label.toUpperCase()}</Text>
                <Text style={styles.muted}>{money(month.income - month.expenses)} net</Text>
              </View>
              <View style={{height: 7, borderRadius: 5, backgroundColor: colors.border}}>
                <View style={{height: 7, width: `${Math.max(month.income, 1) / maxMonthlyAmount * 100}%`, borderRadius: 5, backgroundColor: colors.green}} />
              </View>
              <View style={{height: 7, borderRadius: 5, backgroundColor: colors.border, marginTop: 4}}>
                <View style={{height: 7, width: `${Math.max(month.expenses, 1) / maxMonthlyAmount * 100}%`, borderRadius: 5, backgroundColor: colors.red}} />
              </View>
            </View>
          ))}
          <Text style={styles.muted}>Green: income · Red: expenses</Text>
        </View>
      )}

      <Modal
        visible={latestPopupVisible && Boolean(data?.latestTransaction)}
        transparent
        animationType="fade"
        onRequestClose={() => setLatestPopupVisible(false)}>
        <View style={[styles.datePickerOverlay, {justifyContent: 'flex-start', alignItems: 'center', paddingHorizontal: 20, paddingTop: 48, paddingBottom: 24}]}>
          <TouchableOpacity
            accessibilityRole="button"
            style={styles.datePickerBackdrop}
            onPress={() => setLatestPopupVisible(false)}
          />
          {data?.latestTransaction && (
            <View style={{
              width: '100%',
              maxWidth: 440,
              marginTop: 8,
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderWidth: 1,
              borderRadius: 24,
              padding: 20,
              elevation: 14,
              shadowColor: '#000000',
              shadowOpacity: 0.2,
              shadowRadius: 22,
              shadowOffset: {width: 0, height: 10},
            }}>
              <View style={[styles.row, styles.spaceBetween, {alignItems: 'center', marginBottom: 20}]}>
                <View style={[styles.row, {alignItems: 'center', flex: 1, marginBottom: 0}]}>
                  <View style={{
                    width: 46,
                    height: 46,
                    borderRadius: 16,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: data.latestTransaction.type === 'INCOME' ? colors.greenLight : colors.redLight,
                    marginRight: 12,
                  }}>
                    <Text style={{
                      fontSize: 24,
                      fontWeight: '900',
                      color: data.latestTransaction.type === 'INCOME' ? colors.green : colors.red,
                    }}>
                      {data.latestTransaction.type === 'INCOME' ? '↗' : '↘'}
                    </Text>
                  </View>
                  <View style={{flex: 1, paddingRight: 8}}>
                    <Text style={styles.brandEyebrow}>LAST TRANSACTION</Text>
                    <Text style={[styles.sectionTitle, {marginTop: 4}]}>Last transaction</Text>
                  </View>
                </View>
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => setLatestPopupVisible(false)}
                  accessibilityLabel="Close latest transaction"
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 18,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: colors.input,
                    borderWidth: 1,
                    borderColor: colors.border,
                  }}>
                  <Text style={{color: colors.muted, fontSize: 21, lineHeight: 23, fontWeight: '600'}}>×</Text>
                </TouchableOpacity>
              </View>
              <View style={{
                backgroundColor: data.latestTransaction.type === 'INCOME' ? colors.greenLight : colors.redLight,
                borderRadius: 18,
                padding: 18,
                marginBottom: 16,
              }}>
                <View style={[styles.row, styles.spaceBetween, {alignItems: 'flex-start', marginBottom: 0}]}>
                  <View style={{flex: 1, paddingRight: 10}}>
                    <View style={[styles.transactionTag, {
                      alignSelf: 'flex-start',
                      backgroundColor: colors.surface,
                      marginBottom: 12,
                    }]}>
                      <Text style={[
                        styles.transactionTagText,
                        {color: data.latestTransaction.type === 'INCOME' ? colors.green : colors.red},
                      ]}>
                        {data.latestTransaction.type}
                      </Text>
                    </View>
                    <Text numberOfLines={2} style={[styles.cardTitle, {fontSize: 18, lineHeight: 23}]}>
                      {data.latestTransaction.category}
                    </Text>
                    {data.latestTransaction.description ? (
                      <Text numberOfLines={2} style={[styles.muted, {marginTop: 5}]}>
                        {data.latestTransaction.description}
                      </Text>
                    ) : null}
                  </View>
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    style={{
                      maxWidth: '52%',
                      fontSize: 25,
                      fontWeight: '900',
                      letterSpacing: -0.7,
                      color: data.latestTransaction.type === 'INCOME' ? colors.green : colors.red,
                    }}>
                    {data.latestTransaction.type === 'INCOME' ? '+' : '−'}{money(data.latestTransaction.amount)}
                  </Text>
                </View>
              </View>
              <View style={[styles.row, {marginBottom: 16}]}>
                <View style={{
                  flex: 1,
                  minWidth: 0,
                  padding: 12,
                  borderRadius: 14,
                  backgroundColor: colors.input,
                  borderWidth: 1,
                  borderColor: colors.border,
                  marginRight: 8,
                }}>
                  <Text style={styles.small}>DATE</Text>
                  <Text numberOfLines={1} style={[styles.cardTitle, {fontSize: 13, marginTop: 5}]}>
                    {new Date(data.latestTransaction.date).toLocaleDateString(language === 'hi' ? 'hi-IN' : 'en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </Text>
                </View>
                <View style={{
                  flex: 1,
                  minWidth: 0,
                  padding: 12,
                  borderRadius: 14,
                  backgroundColor: colors.input,
                  borderWidth: 1,
                  borderColor: colors.border,
                  marginLeft: 8,
                }}>
                  <Text style={styles.small}>ADDED BY</Text>
                  <Text numberOfLines={1} style={[styles.cardTitle, {fontSize: 13, marginTop: 5}]}>
                    {data.latestTransaction.createdBy?.name || 'Unknown'}
                  </Text>
                </View>
              </View>
              <Primary
                title="View transaction history"
                onPress={() => {
                  setLatestPopupVisible(false);
                  navigation.navigate('Transactions', {business});
                }}
              />
            </View>
          )}
        </View>
      </Modal>
    </Page>
  );
}

function AddTransactionScreen({route, navigation}) {
  const {colors, styles} = useContext(ThemeContext);
  const {language} = useContext(LanguageContext);
  const {business, type} = route.params;
  const [category, setCategory] = useState('');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [transactionDate, setTransactionDate] = useState(new Date());
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [attachments, setAttachments] = useState([]);
  const [saving, setSaving] = useState(false);
  const isIncome = type === 'INCOME';

  const onDateChange = (event, selectedDate) => {
    if (selectedDate) setTransactionDate(selectedDate);
    if (Platform.OS === 'android') setDatePickerVisible(false);
  };

  const chooseAttachments = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['image/*', 'application/pdf'],
        multiple: true,
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const selected = result.assets || [];
      if (attachments.length + selected.length > 5)
        return Alert.alert('Too many files', 'You can attach up to 5 photos or PDFs to a transaction.');
      const unsupported = selected.find(file =>
        !['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif', 'image/avif'].includes(file.mimeType),
      );
      if (unsupported)
        return Alert.alert('Unsupported file', 'Choose a PDF, JPEG, PNG, WebP, HEIC, or AVIF file.');
      const oversized = selected.find(file => file.size > 10 * 1024 * 1024);
      if (oversized)
        return Alert.alert('File too large', 'Each attachment must be 10 MB or smaller.');
      setAttachments(current => [...current, ...selected]);
    } catch (error) {
      Alert.alert('Attachment selection failed', error.message || 'Could not select files.');
    }
  };

  const save = async () => {
    const numericAmount = Number(amount);
    if (!category.trim() || !amount.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      return Alert.alert('Check your details', 'Enter a category and an amount greater than zero.');
    }
    setSaving(true);
    try {
      const formData = new FormData();
      formData.append('businessId', business.id);
      formData.append('type', type);
      formData.append('category', category.trim());
      formData.append('amount', String(numericAmount));
      formData.append('description', description.trim());
      formData.append('date', transactionDate.toISOString());
      attachments.forEach((file, index) => {
        formData.append('attachments', {
          uri: file.uri,
          name: file.name || `attachment-${index + 1}`,
          type: file.mimeType || 'application/octet-stream',
        });
      });
      await api.post('/transactions', formData, {
        headers: {'Content-Type': 'multipart/form-data'},
      });
      Alert.alert('Saved', `${type === 'INCOME' ? 'Income' : 'Expense'} recorded successfully`);
      navigation.goBack();
    } catch (error) {
      Alert.alert('Error', error.response?.data?.message || 'Could not save transaction');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{flex: 1}}>
      <Page
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="none">
        <View style={styles.card}>
          <View style={[styles.badge, {alignSelf: 'flex-start', marginBottom: 16}, isIncome ? {backgroundColor: colors.greenLight} : {backgroundColor: colors.redLight}]}>
            <Text style={[styles.badgeText, isIncome ? {color: colors.green} : {color: colors.red}]}>
              {isIncome ? 'NEW INCOME' : 'NEW EXPENSE'}
            </Text>
          </View>
          <Text style={styles.title}>Add {isIncome ? 'income' : 'expense'}</Text>
          <Text style={styles.subtitle}>{business.name} · Record a transaction in INR.</Text>
          <Field
            value={amount}
            onChangeText={setAmount}
            placeholder="Amount in INR"
            keyboardType="decimal-pad"
            autoCapitalize="none"
          />
          <Field value={category} onChangeText={setCategory} placeholder="Category (e.g. rent, salary)" />
          <Text style={[styles.small, {marginBottom: 8}]}>TRANSACTION DATE</Text>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={`${translateText('Transaction date', language)}, ${formatDate(transactionDate, language)}`}
            style={[styles.dateButton, {marginHorizontal: 0, marginBottom: 13}]}
            onPress={() => setDatePickerVisible(true)}>
            <Text style={styles.dateButtonValue}>{formatDate(transactionDate, language)}</Text>
          </TouchableOpacity>
          {datePickerVisible && Platform.OS === 'android' && (
            <DateTimePicker
              value={transactionDate}
              mode="date"
              display="default"
              onChange={onDateChange}
            />
          )}
          <Field value={description} onChangeText={setDescription} placeholder="Description (optional)" />
          <Text style={[styles.small, {marginBottom: 8}]}>ATTACHMENTS (UP TO 5 FILES, 10 MB EACH)</Text>
          <Primary title="Choose photos or PDFs" variant="secondary" onPress={chooseAttachments} disabled={saving} />
          {attachments.map((file, index) => (
            <View key={`${file.uri}-${index}`} style={[styles.row, styles.spaceBetween, {marginBottom: 10}]}>
              <Text numberOfLines={1} style={[styles.muted, {flex: 1, paddingRight: 10}]}>{file.name}</Text>
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => setAttachments(current => current.filter((_item, itemIndex) => itemIndex !== index))}>
                <Text style={{color: colors.red, fontWeight: '700'}}>Remove</Text>
              </TouchableOpacity>
            </View>
          ))}
          <Primary title="Save transaction" onPress={save} loading={saving} disabled={saving} />
        </View>
      </Page>
      <Modal
        visible={datePickerVisible && Platform.OS === 'ios'}
        transparent
        animationType="slide"
        onRequestClose={() => setDatePickerVisible(false)}>
        <View style={styles.datePickerOverlay}>
          <TouchableOpacity
            accessibilityRole="button"
            style={styles.datePickerBackdrop}
            onPress={() => setDatePickerVisible(false)}
          />
          <View style={styles.datePickerCard}>
            <View style={[styles.row, styles.spaceBetween]}>
              <TouchableOpacity onPress={() => setDatePickerVisible(false)} style={{paddingVertical: 10, paddingRight: 18}}>
                <Text style={styles.textButtonLabel}>Cancel</Text>
              </TouchableOpacity>
              <Text style={styles.cardTitle}>Transaction date</Text>
              <TouchableOpacity onPress={() => setDatePickerVisible(false)} style={{paddingVertical: 10, paddingLeft: 18}}>
                <Text style={styles.textButtonLabel}>Done</Text>
              </TouchableOpacity>
            </View>
            <DateTimePicker
              value={transactionDate}
              mode="date"
              display="spinner"
              onChange={onDateChange}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

function TransactionsScreen({route, navigation}) {
  const {colors, printColors, styles} = useContext(ThemeContext);
  const {language} = useContext(LanguageContext);
  const {business} = route.params;
  const scrollRef = useRef(null);
  const [rows, setRows] = useState([]);
  const [teamMembers, setTeamMembers] = useState([]);
  const [teamLoadError, setTeamLoadError] = useState(false);
  const [filter, setFilter] = useState('ALL');
  const [memberFilter, setMemberFilter] = useState('ALL');
  const [searchText, setSearchText] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [visibleCount, setVisibleCount] = useState(15);
  const [fromDate, setFromDate] = useState(null);
  const [toDate, setToDate] = useState(null);
  const [picker, setPicker] = useState(null);
  const [pickerDate, setPickerDate] = useState(new Date());
  const [exporting, setExporting] = useState(false);
  const [reportPanelVisible, setReportPanelVisible] = useState(false);
  const [deletionTarget, setDeletionTarget] = useState(null);
  const [deletionRemark, setDeletionRemark] = useState('');
  const [deleting, setDeleting] = useState(false);
  const deletionScrollRef = useRef(null);
  const deletionInputRef = useRef(null);

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    setLoadError(false);
    Promise.allSettled([
      api.get('/transactions', {params: {businessId: business.id}}),
      api.get(`/team/${business.id}`),
    ]).then(([transactionsResult, teamResult]) => {
      if (!active) return;
      if (transactionsResult.status === 'fulfilled') {
        setRows(transactionsResult.value.data);
      } else {
        setLoadError(true);
        Alert.alert('Error', transactionsResult.reason.response?.data?.message || 'Could not load transactions');
      }
      if (teamResult.status === 'fulfilled') {
        const {owner, members} = teamResult.value.data;
        setTeamMembers([
          ...(owner ? [{...owner, role: 'OWNER'}] : []),
          ...members.map(member => ({...member.user, role: member.role})),
        ]);
        setTeamLoadError(false);
      } else {
        setTeamLoadError(true);
        setTeamMembers([]);
      }
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [business.id]));

  const dateRangeInvalid = fromDate && toDate &&
    new Date(fromDate).setHours(0, 0, 0, 0) > new Date(toDate).setHours(0, 0, 0, 0);
  const sortedRows = [...rows].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  const searchQuery = searchText.trim().toLowerCase();
  const filteredRows = sortedRows.filter(item => {
    if (filter === 'DELETED' ? !item.deletedAt : item.deletedAt) return false;
    if (filter !== 'ALL' && filter !== 'DELETED' && item.type !== filter) return false;
    if (memberFilter === 'UNKNOWN' ? Boolean(item.createdById) : memberFilter !== 'ALL' && item.createdById !== memberFilter) return false;
    if (searchQuery) {
      const searchableText = [
        item.category,
        item.description,
        item.amount,
        Number(item.amount).toLocaleString('en-IN', {maximumFractionDigits: 2}),
        item.createdBy?.name,
      ].filter(Boolean).join(' ').toLowerCase();
      if (!searchableText.includes(searchQuery)) return false;
    }
    const transactionDate = new Date(item.date);
    if (fromDate) {
      const start = new Date(fromDate);
      start.setHours(0, 0, 0, 0);
      if (transactionDate < start) return false;
    }
    if (toDate) {
      const end = new Date(toDate);
      end.setHours(23, 59, 59, 999);
      if (transactionDate > end) return false;
    }
    return true;
  });
  const activeFilteredRows = filteredRows.filter(item => !item.deletedAt);
  const membersForFilter = [
    ...teamMembers,
    ...(rows.some(item => !item.createdById) ? [{id: 'UNKNOWN', name: 'Unknown / legacy', role: ''}] : []),
  ];
  const visibleRows = filteredRows.slice(0, visibleCount);
  const incomeTotal = activeFilteredRows.reduce(
    (total, item) => total + (item.type === 'INCOME' ? Number(item.amount) : 0),
    0,
  );
  const expenseTotal = activeFilteredRows.reduce(
    (total, item) => total + (item.type === 'EXPENSE' ? Number(item.amount) : 0),
    0,
  );
  const filters = [
    {label: 'All', value: 'ALL'},
    {label: 'Income', value: 'INCOME'},
    {label: 'Expenses', value: 'EXPENSE'},
    {label: 'Deleted', value: 'DELETED'},
  ];

  const exportCsv = async () => {
    if (dateRangeInvalid)
      return Alert.alert('Invalid date range', 'The start date must be on or before the end date.');
    setExporting(true);
    try {
      const params = {};
      if (fromDate) {
        const start = new Date(fromDate);
        start.setHours(0, 0, 0, 0);
        params.fromDate = start.toISOString();
      }
      if (toDate) {
        const end = new Date(toDate);
        end.setHours(23, 59, 59, 999);
        params.toDate = end.toISOString();
      }
      if (memberFilter !== 'ALL') params.createdById = memberFilter;
      if (searchQuery) params.search = searchQuery;
      const {data} = await api.get(`/backup/csv/${business.id}`, {params, responseType: 'text'});
      const file = `${FileSystem.cacheDirectory}transactions-${business.id}-${Date.now()}.csv`;
      await FileSystem.writeAsStringAsync(file, data, {encoding: FileSystem.EncodingType.UTF8});
      if (!(await Sharing.isAvailableAsync()))
        return Alert.alert('Sharing unavailable', 'File sharing is not available on this device.');
      await Sharing.shareAsync(file, {mimeType: 'text/csv', dialogTitle: 'Share filtered transaction CSV'});
    } catch (error) {
      Alert.alert('CSV export failed', error.response?.data?.message || error.message || 'Could not export transactions.');
    } finally {
      setExporting(false);
    }
  };

  const deleteTransaction = item => {
    setDeletionTarget(item);
    setDeletionRemark('');
  };

  const closeDeleteDialog = () => {
    if (deleting) return;
    setDeletionTarget(null);
    setDeletionRemark('');
  };

  const confirmDeleteTransaction = async () => {
    const remark = deletionRemark.trim();
    if (!remark) return Alert.alert('Remark required', 'Enter a remark before deleting this transaction.');
    if (!deletionTarget) return;

    setDeleting(true);
    try {
      const {data} = await api.delete(`/transactions/${deletionTarget.id}`, {data: {remark}});
      const savedRemark = data.deletionRemark || remark;
      setRows(current => current.map(row =>
        row.id === deletionTarget.id ? {...row, ...data, deletionRemark: savedRemark} : row,
      ));
      setDeletionTarget(null);
      setDeletionRemark('');
      Alert.alert(
        'Transaction deleted',
        `${translateText('Deletion remark: ', language)}${savedRemark}`,
      );
    } catch (error) {
      if (error.response?.status === 404) {
        try {
          const {data} = await api.get('/transactions', {params: {businessId: business.id}});
          setRows(data);
          setDeletionTarget(null);
          setDeletionRemark('');
          Alert.alert('History refreshed', 'This transaction is no longer available and the history has been refreshed.');
          return;
        } catch (refreshError) {
          Alert.alert(
            'Could not refresh history',
            refreshError.response?.data?.message || 'The transaction was not found and history could not be refreshed.',
          );
          return;
        }
      }
      Alert.alert('Could not delete transaction', error.response?.data?.message || 'Could not delete transaction.');
    } finally {
      setDeleting(false);
    }
  };

  const shareAttachment = async attachment => {
    try {
      const token = await AsyncStorage.getItem('token');
      const extension = attachment.fileName.includes('.')
        ? attachment.fileName.slice(attachment.fileName.lastIndexOf('.'))
        : '';
      const destination = `${FileSystem.cacheDirectory}transaction-attachment-${attachment.id}${extension}`;
      await FileSystem.downloadAsync(
        `${API_URL}/transactions/attachments/${encodeURIComponent(attachment.id)}`,
        destination,
        {headers: token ? {Authorization: `Bearer ${token}`} : {}},
      );
      if (!(await Sharing.isAvailableAsync()))
        return Alert.alert('Sharing unavailable', 'File sharing is not available on this device.');
      await Sharing.shareAsync(destination, {
        mimeType: attachment.mimeType,
        dialogTitle: attachment.fileName,
      });
    } catch (error) {
      Alert.alert('Attachment unavailable', error.response?.data?.message || error.message || 'Could not download attachment.');
    }
  };

  const openDatePicker = field => {
    setPickerDate((field === 'from' ? fromDate : toDate) || new Date());
    setPicker(field);
  };

  const applyPickedDate = (event, selectedDate) => {
    if (Platform.OS === 'ios') {
      if (selectedDate) setPickerDate(selectedDate);
      return;
    }
    if (event.type === 'set' && selectedDate) {
      if (picker === 'from') setFromDate(selectedDate);
      if (picker === 'to') setToDate(selectedDate);
      setVisibleCount(15);
    }
    setPicker(null);
  };

  const confirmPickedDate = () => {
    if (picker === 'from') setFromDate(pickerDate);
    if (picker === 'to') setToDate(pickerDate);
    setVisibleCount(15);
    setPicker(null);
  };

  const exportPdf = async () => {
    if (dateRangeInvalid) {
      return Alert.alert('Invalid date range', 'The start date must be on or before the end date.');
    }
    if (!filteredRows.length) {
      return Alert.alert('No transactions', 'There are no transactions matching the selected filters and date range.');
    }
    setExporting(true);
    try {
      const available = await Sharing.isAvailableAsync();
      if (!available) {
        Alert.alert('Sharing unavailable', 'PDF sharing is not available on this device.');
        return;
      }

      const tableRows = filteredRows.map(item => {
        const isIncome = item.type === 'INCOME';
        return `<tr>
          <td>${escapeHtml(new Date(item.date).toLocaleDateString('en-IN'))}</td>
          <td>${escapeHtml(item.category)}</td>
          <td>${escapeHtml(item.description || '—')}</td>
          <td class="${isIncome ? 'income' : 'expense'}">${isIncome ? 'Income' : 'Expense'}</td>
          <td>${item.deletedAt ? 'Deleted' : 'Active'}</td>
          <td>${escapeHtml(item.createdBy?.name || 'Unknown')}</td>
          <td>${escapeHtml(item.deletedBy?.name || '')}</td>
          <td>${escapeHtml(item.deletionRemark || '')}</td>
          <td class="amount ${isIncome ? 'income' : 'expense'}">${isIncome ? '+' : '-'}₹${escapeHtml(Number(item.amount).toLocaleString('en-IN', {maximumFractionDigits: 2}))}</td>
        </tr>`;
      }).join('');
      const reportFromDate = fromDate || filteredRows[filteredRows.length - 1].date;
      const reportToDate = toDate || filteredRows[0].date;
      const rangeLabel = `${formatDate(reportFromDate, language)} – ${formatDate(reportToDate, language)}`;
      const formatFileDate = value => {
        const date = new Date(value);
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
      };
      const fileName = `transactions_${formatFileDate(reportFromDate)}_to_${formatFileDate(reportToDate)}.pdf`;
      const html = `<!doctype html>
        <html>
          <head>
            <meta charset="utf-8" />
            <style>
              @page { margin: 24px 16px; }
              body { font-family: Arial, sans-serif; color: ${printColors.ink}; font-size: 11px; }
              h1 { margin: 0 0 5px; font-size: 23px; }
              .subtitle { color: ${printColors.muted}; font-size: 12px; }
              .summary { display: flex; gap: 12px; margin: 20px 0; }
              .metric { flex: 1; min-width: 0; padding: 17px 14px; border: 1px solid ${printColors.border}; border-radius: 10px; }
              .label { color: ${printColors.muted}; font-size: 10px; font-weight: bold; text-transform: uppercase; }
              .value { margin-top: 8px; font-size: 20px; font-weight: bold; }
              .income { color: ${printColors.green}; }
              .expense { color: ${printColors.red}; }
              table { width: 100%; border-collapse: collapse; }
              th { padding: 9px 6px; text-align: left; color: ${printColors.muted}; background: ${printColors.background}; font-size: 9px; text-transform: uppercase; }
              td { padding: 9px 6px; border-bottom: 1px solid ${printColors.border}; vertical-align: top; }
              .amount { text-align: right; white-space: nowrap; font-weight: bold; }
              .footer { margin-top: 18px; color: ${printColors.muted}; font-size: 9px; }
            </style>
          </head>
          <body>
            <h1>Transaction report</h1>
            <div class="subtitle">${escapeHtml(business.name)} · ${escapeHtml(business.type || 'Business')}</div>
            <div class="subtitle">Period: ${escapeHtml(rangeLabel)} · ${filteredRows.length} transactions</div>
            <div class="summary">
              <div class="metric"><div class="label">Total income</div><div class="value income">₹${escapeHtml(incomeTotal.toLocaleString('en-IN', {maximumFractionDigits: 2}))}</div></div>
              <div class="metric"><div class="label">Total expenses</div><div class="value expense">₹${escapeHtml(expenseTotal.toLocaleString('en-IN', {maximumFractionDigits: 2}))}</div></div>
              <div class="metric"><div class="label">Net balance</div><div class="value">₹${escapeHtml((incomeTotal - expenseTotal).toLocaleString('en-IN', {maximumFractionDigits: 2}))}</div></div>
            </div>
            <table>
              <thead><tr><th>Date</th><th>Category</th><th>Description</th><th>Type</th><th>Status</th><th>Added by</th><th>Deleted by</th><th>Deletion remark</th><th style="text-align:right">Amount</th></tr></thead>
              <tbody>${tableRows}</tbody>
            </table>
            <div class="footer">Generated ${escapeHtml(new Date().toLocaleString('en-IN'))} · Business Manager</div>
          </body>
        </html>`;
      const {uri} = await Print.printToFileAsync({html});
      const namedUri = `${FileSystem.cacheDirectory}${fileName}`;
      await FileSystem.deleteAsync(namedUri, {idempotent: true});
      await FileSystem.moveAsync({from: uri, to: namedUri});
      await Sharing.shareAsync(namedUri, {
        mimeType: 'application/pdf',
        dialogTitle: 'Save or share transaction report',
        UTI: 'com.adobe.pdf',
      });
    } catch (error) {
      Alert.alert('PDF export failed', error.message || 'Could not create or share the transaction report.');
    } finally {
      setExporting(false);
    }
  };

  const clearDates = () => {
    setFromDate(null);
    setToDate(null);
    setVisibleCount(15);
  };

  const closeReportPanel = () => {
    setReportPanelVisible(false);
    setPicker(null);
  };

  return (
    <KeyboardScrollContext.Provider value={scrollRef}>
      <SafeAreaView style={styles.page}>
        <FlatList
          ref={scrollRef}
          style={styles.page}
          contentContainerStyle={[styles.listContent, styles.transactionListContent]}
          automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          keyboardShouldPersistTaps="handled"
          data={visibleRows}
          keyExtractor={item => String(item.id)}
          initialNumToRender={15}
          windowSize={7}
        ListHeaderComponent={
          <View style={styles.content}>
            <Text style={styles.brandEyebrow}>ACTIVITY</Text>
            <Text style={[styles.title, {marginTop: 5}]}>Transactions</Text>
            <Text style={styles.subtitle}>{business.name} · {rows.length} total transactions</Text>
            {business.role !== 'VIEWER' && (
              <View style={[styles.actionGrid, {marginTop: -8}]}>
                <Primary
                  style={styles.actionButton}
                  title="+  Income"
                  variant="success"
                  onPress={() => navigation.navigate('AddTransaction', {business, type: 'INCOME'})}
                />
                <Primary
                  style={styles.actionButton}
                  title="−  Expense"
                  variant="danger"
                  onPress={() => navigation.navigate('AddTransaction', {business, type: 'EXPENSE'})}
                />
              </View>
            )}

            <View style={{marginBottom: 8}}>
              <View>
                <Text style={styles.sectionTitle}>Transaction activity</Text>
                <Text style={styles.muted}>
                  {filteredRows.length
                    ? `Showing ${Math.min(visibleCount, filteredRows.length)} of ${filteredRows.length}`
                    : 'No matching transactions'}
                </Text>
              </View>
            </View>
            <View style={[styles.row, {marginBottom: 10, gap: 10}]}>
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => setReportPanelVisible(true)}
                style={{
                  flex: 1,
                  minWidth: 0,
                  minHeight: 62,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  backgroundColor: colors.primaryButton,
                  borderColor: colors.primaryButton,
                  borderWidth: 1,
                  borderRadius: 14,
                  paddingHorizontal: 15,
                  paddingVertical: 10,
                }}>
                <View style={{flex: 1}}>
                  <Text style={{color: colors.balanceValue, fontSize: 14, fontWeight: '800'}}>Custom report</Text>
                  <Text style={{color: colors.balanceValue, fontSize: 11, marginTop: 3}}>PDF · CSV · Filters</Text>
                </View>
                <Text style={{color: colors.balanceValue, fontSize: 22, fontWeight: '700', marginLeft: 8}}>›</Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                onPress={() => navigation.navigate('Team', {business})}
                style={{
                  flex: 1,
                  minWidth: 0,
                  minHeight: 62,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  borderWidth: 1,
                  borderRadius: 14,
                  paddingHorizontal: 15,
                  paddingVertical: 10,
                }}>
                <View style={{flex: 1}}>
                  <Text style={{color: colors.ink, fontSize: 14, fontWeight: '800'}}>Manage team</Text>
                  <Text style={{color: colors.muted, fontSize: 11, marginTop: 3}}>Members · Roles</Text>
                </View>
                <Text style={{color: colors.muted, fontSize: 22, fontWeight: '700', marginLeft: 8}}>›</Text>
              </TouchableOpacity>
            </View>
            <Field
              value={searchText}
              onChangeText={value => {
                setSearchText(value);
                setVisibleCount(15);
              }}
              placeholder="Search category, description, amount, or member"
              autoCapitalize="none"
            />
            <View style={styles.chipRow}>
              {filters.map(item => (
                <Chip
                  key={item.value}
                  label={item.label}
                  selected={filter === item.value}
                  onPress={() => {
                    setFilter(item.value);
                    setVisibleCount(15);
                  }}
                />
              ))}
            </View>
          </View>
        }
        ListEmptyComponent={
          <View style={[styles.content, styles.card]}>
            {loading ? (
              <View style={styles.center}><ActivityIndicator size="large" color={colors.primary} /></View>
            ) : loadError ? (
              <EmptyState title="Couldn't load transactions" message="Check your connection, then reopen this screen." mark="!" />
            ) : (
              <EmptyState
                title={rows.length ? 'No transactions in this range' : 'No transactions yet'}
                message={rows.length ? 'Try another filter or choose a wider date range.' : 'Income and expenses will appear here once recorded.'}
                mark={rows.length ? '⌕' : '₹'}
              />
            )}
          </View>
        }
        ListFooterComponent={
          filteredRows.length > visibleCount ? (
            <View style={[styles.content, {alignItems: 'center'}]}>
              <TouchableOpacity
                accessibilityRole="button"
                style={styles.loadMore}
                onPress={() => setVisibleCount(count => count + 15)}>
                <Text style={styles.loadMoreText}>Show 15 more · {filteredRows.length - visibleCount} remaining</Text>
              </TouchableOpacity>
            </View>
          ) : null
        }
        renderItem={({item}) => {
          const income = item.type === 'INCOME';
          return (
            <View style={[
              styles.content,
              styles.transactionCard,
              item.deletedAt && {backgroundColor: colors.redLight, borderColor: colors.red},
            ]}>
              <View style={styles.row}>
                <View style={[styles.transactionMark, income ? {backgroundColor: colors.greenLight} : {backgroundColor: colors.redLight}]}>
                  <Text style={[styles.transactionMarkText, income ? {color: colors.green} : {color: colors.red}]}>
                    {income ? '+' : '−'}
                  </Text>
                </View>
                <View style={{flex: 1, minWidth: 0}}>
                  <Text numberOfLines={1} style={styles.cardTitle}>{item.category}</Text>
                  <Text numberOfLines={1} style={[styles.muted, {marginTop: 3}]}>
                    {item.description || (income ? 'Income recorded' : 'Expense recorded')}
                  </Text>
                </View>
                <Text style={[styles.transactionAmount, {color: item.deletedAt ? colors.muted : income ? colors.green : colors.red}]}>
                  {income ? '+' : '−'}₹{Number(item.amount).toLocaleString('en-IN', {maximumFractionDigits: 2})}
                </Text>
              </View>
              <View style={styles.transactionMeta}>
                <View style={[styles.transactionTag, income ? {backgroundColor: colors.greenLight} : {backgroundColor: colors.redLight}]}>
                  <Text style={[styles.transactionTagText, income ? {color: colors.green} : {color: colors.red}]}>
                    {income ? 'INCOME' : 'EXPENSE'}
                  </Text>
                </View>
                {item.deletedAt && (
                  <View style={[styles.transactionTag, {backgroundColor: colors.red}]}>
                    <Text style={[styles.transactionTagText, {color: colors.background}]}>DELETED</Text>
                  </View>
                )}
                <Text style={styles.small}>{new Date(item.date).toLocaleDateString(language === 'hi' ? 'hi-IN' : 'en-IN', {day: '2-digit', month: 'short', year: 'numeric'})}</Text>
              </View>
              <Text style={[styles.muted, {marginTop: 8}]}>
                Added by {item.createdBy?.name || 'Unknown'}
              </Text>
              {item.deletedAt && (
                <Text style={[styles.muted, {marginTop: 4}]}>
                  Deleted by {item.deletedBy?.name || 'Unknown'}
                </Text>
              )}
              {item.deletedAt && item.deletionRemark && (
                <View style={[styles.card, {
                  marginTop: 10,
                  marginBottom: 0,
                  padding: 11,
                  borderColor: colors.red,
                  backgroundColor: colors.redLight,
                }]}>
                  <Text style={[styles.small, {color: colors.red, fontWeight: '800'}]}>
                    Deletion remark
                  </Text>
                  <Text style={[styles.muted, {marginTop: 4, color: colors.ink}]}>
                    {item.deletionRemark}
                  </Text>
                </View>
              )}
              {item.attachments?.map(attachment => (
                <TouchableOpacity
                  accessibilityRole="button"
                  key={attachment.id}
                  style={[styles.badge, {alignSelf: 'flex-start', marginTop: 10}]}
                  onPress={() => shareAttachment(attachment)}>
                  <Text style={styles.badgeText}>Open {attachment.fileName}</Text>
                </TouchableOpacity>
              ))}
              {!item.deletedAt && business.role !== 'VIEWER' && (
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => deleteTransaction(item)}
                  style={{alignSelf: 'flex-end', paddingVertical: 8, paddingHorizontal: 4}}>
                  <Text style={{color: colors.red, fontWeight: '700'}}>Delete transaction</Text>
                </TouchableOpacity>
              )}
            </View>
          );
        }}
        />
        <Modal
        visible={reportPanelVisible}
        transparent
        animationType="fade"
        onRequestClose={closeReportPanel}>
        <View style={styles.reportDrawerOverlay}>
          <TouchableOpacity
            accessibilityRole="button"
            style={styles.reportDrawerBackdrop}
            onPress={closeReportPanel}
          />
          <SafeAreaView style={styles.reportDrawer}>
            <View style={[styles.row, styles.spaceBetween, {marginBottom: 14}]}>
              <View style={{flex: 1, paddingRight: 8}}>
                <Text style={styles.sectionTitle}>Export a custom report</Text>
                <Text style={styles.muted}>Choose dates, then save or share as PDF.</Text>
              </View>
              <TouchableOpacity
                accessibilityRole="button"
                onPress={closeReportPanel}
                style={{padding: 5}}>
                <Text style={styles.textButtonLabel}>Close</Text>
              </TouchableOpacity>
            </View>
            <ScrollView
              contentContainerStyle={{paddingBottom: 16}}
              automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
              keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
              keyboardShouldPersistTaps="handled">
              {(fromDate || toDate) && (
                <TouchableOpacity onPress={clearDates} style={{alignSelf: 'flex-end', padding: 5}}>
                  <Text style={styles.textButtonLabel}>Clear dates</Text>
                </TouchableOpacity>
              )}
              <View style={styles.dateRow}>
                <TouchableOpacity style={styles.dateButton} onPress={() => openDatePicker('from')}>
                  <Text style={styles.dateButtonLabel}>FROM</Text>
                  <Text numberOfLines={1} style={styles.dateButtonValue}>{formatDate(fromDate, language)}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.dateButton} onPress={() => openDatePicker('to')}>
                  <Text style={styles.dateButtonLabel}>TO</Text>
                  <Text numberOfLines={1} style={styles.dateButtonValue}>{formatDate(toDate, language)}</Text>
                </TouchableOpacity>
              </View>
              {dateRangeInvalid && (
                <Text style={[styles.muted, {color: colors.red, marginBottom: 8}]}>
                  The start date must be on or before the end date.
                </Text>
              )}
              <Primary
                title="Download / share PDF"
                onPress={() => {
                  closeReportPanel();
                  exportPdf();
                }}
                loading={exporting}
                disabled={exporting || loading || loadError}
              />
              <Primary
                title="Download / share CSV"
                variant="secondary"
                onPress={() => {
                  closeReportPanel();
                  exportCsv();
                }}
                loading={exporting}
                disabled={exporting || loading || loadError}
              />
              <Text style={[styles.small, {marginTop: 6, marginBottom: 8}]}>FILTER BY TEAM MEMBER</Text>
              <View style={styles.chipRow}>
                <Chip label="Everyone" selected={memberFilter === 'ALL'} onPress={() => { setMemberFilter('ALL'); setVisibleCount(15); }} />
                {membersForFilter.map(member => (
                  <Chip
                    key={member.id}
                    label={member.role ? `${member.name} · ${member.role}` : member.name}
                    selected={memberFilter === member.id}
                    onPress={() => { setMemberFilter(member.id); setVisibleCount(15); }}
                  />
                ))}
              </View>
              {teamLoadError && (
                <Text style={[styles.muted, {marginBottom: 8}]}>Team names are unavailable; transactions still show their recorded creator where available.</Text>
              )}
              {picker && Platform.OS === 'android' && (
                <DateTimePicker
                  value={pickerDate}
                  mode="date"
                  display="default"
                  onChange={applyPickedDate}
                />
              )}
            </ScrollView>
          </SafeAreaView>
          {picker && Platform.OS === 'ios' && (
            <View style={styles.datePickerOverlay}>
              <TouchableOpacity
                accessibilityRole="button"
                style={styles.datePickerBackdrop}
                onPress={() => setPicker(null)}
              />
              <View style={styles.datePickerCard}>
                <View style={[styles.row, styles.spaceBetween]}>
                  <TouchableOpacity onPress={() => setPicker(null)} style={{paddingVertical: 10, paddingRight: 18}}>
                    <Text style={styles.textButtonLabel}>Cancel</Text>
                  </TouchableOpacity>
                  <Text style={styles.cardTitle}>{picker === 'from' ? 'Start date' : 'End date'}</Text>
                  <TouchableOpacity onPress={confirmPickedDate} style={{paddingVertical: 10, paddingLeft: 18}}>
                    <Text style={styles.textButtonLabel}>Done</Text>
                  </TouchableOpacity>
                </View>
                <DateTimePicker
                  value={pickerDate}
                  mode="date"
                  display="spinner"
                  onChange={applyPickedDate}
                />
              </View>
            </View>
          )}
        </View>
      </Modal>
      <Modal
        visible={Boolean(deletionTarget)}
        transparent
        animationType="fade"
        onRequestClose={closeDeleteDialog}>
        <View style={[styles.datePickerOverlay, {justifyContent: 'center', paddingHorizontal: 20}]}>
          <TouchableOpacity
            accessibilityRole="button"
            style={styles.datePickerBackdrop}
            onPress={closeDeleteDialog}
          />
          <ScrollView
            ref={deletionScrollRef}
            style={{width: '100%', maxHeight: '90%'}}
            contentContainerStyle={{flexGrow: 1, justifyContent: 'center'}}
            automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            keyboardShouldPersistTaps="handled">
            <View style={[styles.card, {maxWidth: 500, alignSelf: 'center', marginBottom: 0}]}>
              <Text style={styles.sectionTitle}>Delete transaction</Text>
              <Text style={[styles.muted, {marginBottom: 14}]}>
                {deletionTarget
                  ? `${deletionTarget.category} · ₹${Number(deletionTarget.amount).toLocaleString('en-IN', {maximumFractionDigits: 2})}`
                  : ''}
                {'\n'}A remark is required and will be saved in transaction history.
              </Text>
              <TextInput
                ref={deletionInputRef}
                onFocus={() => scrollInputIntoView(deletionScrollRef, deletionInputRef)}
                style={[styles.input, {minHeight: 100, textAlignVertical: 'top', paddingTop: 12}]}
                value={deletionRemark}
                onChangeText={setDeletionRemark}
                placeholder="Enter deletion remark"
                placeholderTextColor={colors.muted}
                multiline
                maxLength={500}
                editable={!deleting}
                accessibilityLabel="Required deletion remark"
              />
              <Text style={[styles.small, {textAlign: 'right', marginTop: -8, marginBottom: 10}]}>
                {deletionRemark.length}/500
              </Text>
              <Primary
                title="Delete transaction"
                variant="danger"
                onPress={confirmDeleteTransaction}
                loading={deleting}
                disabled={deleting || !deletionRemark.trim()}
              />
              <Primary
                title="Cancel"
                variant="secondary"
                onPress={closeDeleteDialog}
                disabled={deleting}
              />
            </View>
          </ScrollView>
        </View>
        </Modal>
      </SafeAreaView>
    </KeyboardScrollContext.Provider>
  );
}

function RecurringScreen({route}) {
  const {colors, styles} = useContext(ThemeContext);
  const {language} = useContext(LanguageContext);
  const {business} = route.params;
  const [rules, setRules] = useState([]);
  const [type, setType] = useState('EXPENSE');
  const [category, setCategory] = useState('');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [frequency, setFrequency] = useState('MONTHLY');
  const [nextRunAt, setNextRunAt] = useState(new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const canEdit = business.role !== 'VIEWER';

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    api.get(`/recurring/${business.id}`)
      .then(({data}) => { if (active) setRules(data); })
      .catch(error => Alert.alert('Error', error.response?.data?.message || 'Could not load recurring transactions'))
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [business.id, refresh]));

  const createRule = async () => {
    const parsedAmount = Number(amount);
    const parsedDate = new Date(`${nextRunAt}T00:00:00.000Z`);
    if (!category.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0 ||
        Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== nextRunAt)
      return Alert.alert('Check your details', 'Enter a category, positive amount, and valid first run date (YYYY-MM-DD).');
    setSaving(true);
    try {
      await api.post(`/recurring/${business.id}`, {
        type,
        category: category.trim(),
        amount: parsedAmount,
        description: description.trim(),
        frequency,
        nextRunAt: parsedDate.toISOString(),
      });
      setCategory('');
      setAmount('');
      setDescription('');
      setRefresh(current => current + 1);
    } catch (error) {
      Alert.alert('Error', error.response?.data?.message || 'Could not create recurring transaction');
    } finally {
      setSaving(false);
    }
  };

  const toggleRule = async rule => {
    try {
      await api.patch(`/recurring/${business.id}/${rule.id}`, {active: !rule.active});
      setRefresh(current => current + 1);
    } catch (error) {
      Alert.alert('Error', error.response?.data?.message || 'Could not update recurring transaction');
    }
  };

  return (
    <Page keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Recurring transactions</Text>
      <Text style={styles.subtitle}>{business.name} · Automatically record weekly or monthly entries.</Text>
      {canEdit && (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Add a recurring transaction</Text>
          <View style={styles.chipRow}>
            <Chip label="Expense" selected={type === 'EXPENSE'} onPress={() => setType('EXPENSE')} />
            <Chip label="Income" selected={type === 'INCOME'} onPress={() => setType('INCOME')} />
          </View>
          <Field value={category} onChangeText={setCategory} placeholder="Category (e.g. rent, salary)" />
          <Field value={amount} onChangeText={setAmount} placeholder="Amount in INR" keyboardType="decimal-pad" autoCapitalize="none" />
          <Field value={description} onChangeText={setDescription} placeholder="Description (optional)" />
          <Text style={[styles.small, {marginBottom: 8}]}>FREQUENCY</Text>
          <View style={styles.chipRow}>
            <Chip label="Weekly" selected={frequency === 'WEEKLY'} onPress={() => setFrequency('WEEKLY')} />
            <Chip label="Monthly" selected={frequency === 'MONTHLY'} onPress={() => setFrequency('MONTHLY')} />
          </View>
          <Field value={nextRunAt} onChangeText={setNextRunAt} placeholder="First run date (YYYY-MM-DD)" maxLength={10} />
          <Text style={[styles.muted, {marginBottom: 10}]}>The API server creates due transactions automatically.</Text>
          <Primary title="Save recurring transaction" onPress={createRule} loading={saving} disabled={saving} />
        </View>
      )}
      <Text style={[styles.sectionTitle, {marginTop: 8}]}>Scheduled entries</Text>
      {loading ? (
        <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>
      ) : rules.length === 0 ? (
        <View style={styles.card}><EmptyState title="No recurring transactions" message="Add regular income or expenses to have them recorded automatically." /></View>
      ) : rules.map(rule => (
        <View key={rule.id} style={styles.card}>
          <View style={[styles.row, styles.spaceBetween]}>
            <View style={{flex: 1, paddingRight: 12}}>
              <Text style={styles.cardTitle}>{rule.category} · ₹{Number(rule.amount).toLocaleString('en-IN')}</Text>
              <Text style={[styles.muted, {marginTop: 4}]}>
                {rule.type} · {rule.frequency.toLowerCase()} · Next {new Date(rule.nextRunAt).toLocaleDateString(language === 'hi' ? 'hi-IN' : 'en-IN')}
              </Text>
              {!!rule.description && <Text style={[styles.muted, {marginTop: 4}]}>{rule.description}</Text>}
            </View>
            <Switch
              accessibilityLabel={`Schedule ${rule.category}`}
              value={rule.active}
              onValueChange={() => toggleRule(rule)}
              disabled={!canEdit}
            />
          </View>
          <View style={[styles.badge, {alignSelf: 'flex-start', marginTop: 10}]}>
            <Text style={styles.badgeText}>{rule.active ? 'ACTIVE' : 'PAUSED'}</Text>
          </View>
        </View>
      ))}
    </Page>
  );
}

function InvoicesScreen({route}) {
  const {colors, printColors, styles} = useContext(ThemeContext);
  const {business} = route.params;
  const [invoices, setInvoices] = useState([]);
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const canEdit = business.role !== 'VIEWER';

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    api.get(`/invoices/${business.id}`)
      .then(({data}) => { if (active) setInvoices(data); })
      .catch(error => Alert.alert('Error', error.response?.data?.message || 'Could not load invoices'))
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [business.id, refresh]));

  const createInvoice = async () => {
    if (!customerName.trim() || !description.trim() || !Number.isFinite(Number(amount)) || Number(amount) <= 0)
      return Alert.alert('Check your details', 'Enter a customer, description, and positive invoice amount.');
    setSaving(true);
    try {
      await api.post(`/invoices/${business.id}`, {
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim(),
        description: description.trim(),
        amount: Number(amount),
        dueDate: dueDate.trim() || null,
      });
      setCustomerName('');
      setCustomerEmail('');
      setDescription('');
      setAmount('');
      setDueDate('');
      setRefresh(current => current + 1);
    } catch (error) {
      Alert.alert('Error', error.response?.data?.message || 'Could not create invoice');
    } finally {
      setSaving(false);
    }
  };

  const setStatus = async (invoice, status) => {
    try {
      await api.patch(`/invoices/${business.id}/${invoice.id}/status`, {status});
      setRefresh(current => current + 1);
      if (status === 'PAID') Alert.alert('Payment recorded', 'The invoice payment was added to business income.');
    } catch (error) {
      Alert.alert('Error', error.response?.data?.message || 'Could not update invoice');
    }
  };

  const shareInvoice = async invoice => {
    try {
      if (!(await Sharing.isAvailableAsync())) return Alert.alert('Sharing unavailable', 'PDF sharing is not available on this device.');
      const html = `<!doctype html><html><head><meta charset="utf-8"><style>
        body{font-family:Arial,sans-serif;color:${printColors.ink};padding:32px}
        h1{color:${printColors.primary}} .muted{color:${printColors.muted}} .amount{font-size:24px;font-weight:bold}
        .box{margin-top:24px;padding:18px;border:1px solid ${printColors.border};border-radius:12px}
      </style></head><body>
        <h1>Invoice</h1><p class="muted">${escapeHtml(business.name)} · ${escapeHtml(business.type)}</p>
        <div class="box"><p><b>Invoice:</b> ${escapeHtml(invoice.invoiceNumber)}</p>
        <p><b>Customer:</b> ${escapeHtml(invoice.customerName)}</p>
        <p><b>Email:</b> ${escapeHtml(invoice.customerEmail || '—')}</p>
        <p><b>Description:</b> ${escapeHtml(invoice.description)}</p>
        <p><b>Due date:</b> ${escapeHtml(invoice.dueDate ? new Date(invoice.dueDate).toLocaleDateString('en-IN') : 'Not set')}</p>
        <p class="amount">Amount due: ₹${escapeHtml(Number(invoice.amount).toLocaleString('en-IN', {maximumFractionDigits: 2}))}</p>
        <p>Status: ${escapeHtml(invoice.status)}</p></div></body></html>`;
      const {uri} = await Print.printToFileAsync({html});
      await Sharing.shareAsync(uri, {mimeType: 'application/pdf', dialogTitle: 'Share invoice'});
    } catch (error) {
      Alert.alert('Invoice export failed', error.message || 'Could not create or share this invoice.');
    }
  };

  return (
    <Page keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Invoices & receipts</Text>
      <Text style={styles.subtitle}>{business.name} · Create shareable invoices and record payments.</Text>
      {canEdit && (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Create invoice</Text>
          <Field value={customerName} onChangeText={setCustomerName} placeholder="Customer name" maxLength={150} />
          <Field value={customerEmail} onChangeText={setCustomerEmail} placeholder="Customer email (optional)" keyboardType="email-address" autoCapitalize="none" />
          <Field value={description} onChangeText={setDescription} placeholder="Description" maxLength={500} />
           <Field value={amount} onChangeText={setAmount} placeholder="Amount in INR" keyboardType="decimal-pad" autoCapitalize="none" />
          <Field value={dueDate} onChangeText={setDueDate} placeholder="Due date (YYYY-MM-DD, optional)" maxLength={10} />
          <Primary title="Create invoice" onPress={createInvoice} loading={saving} disabled={saving} />
        </View>
      )}
      <Text style={[styles.sectionTitle, {marginTop: 8}]}>Invoice history</Text>
      {loading ? (
        <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>
      ) : invoices.length === 0 ? (
        <View style={styles.card}><EmptyState title="No invoices yet" message="Create an invoice to share a professional PDF with your customer." /></View>
      ) : invoices.map(invoice => (
        <View key={invoice.id} style={styles.card}>
          <View style={[styles.row, styles.spaceBetween]}>
            <View style={{flex: 1, paddingRight: 10}}>
              <Text style={styles.cardTitle}>{invoice.invoiceNumber}</Text>
              <Text style={[styles.muted, {marginTop: 4}]}>{invoice.customerName} · {invoice.description}</Text>
              <Text style={[styles.cardTitle, {marginTop: 8}]}>₹{Number(invoice.amount).toLocaleString('en-IN', {maximumFractionDigits: 2})}</Text>
            </View>
            <View style={styles.badge}><Text style={styles.badgeText}>{invoice.status}</Text></View>
          </View>
          <Primary title="Share PDF" variant="secondary" onPress={() => shareInvoice(invoice)} />
          {canEdit && invoice.status !== 'PAID' && (
            <Primary
              title={invoice.status === 'DRAFT' ? 'Mark as sent' : 'Record payment'}
              variant={invoice.status === 'DRAFT' ? 'primary' : 'success'}
              onPress={() => setStatus(invoice, invoice.status === 'DRAFT' ? 'SENT' : 'PAID')}
            />
          )}
        </View>
      ))}
    </Page>
  );
}

function BudgetsScreen({route}) {
  const {colors, styles} = useContext(ThemeContext);
  const {business} = route.params;
  const currentMonth = new Date().toISOString().slice(0, 7);
  const [month, setMonth] = useState(currentMonth);
  const [monthInput, setMonthInput] = useState(currentMonth);
  const [budgets, setBudgets] = useState([]);
  const [category, setCategory] = useState('');
  const [limit, setLimit] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [warned, setWarned] = useState(false);
  const canEdit = business.role !== 'VIEWER';

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    api.get(`/budgets/${business.id}`, {params: {month}})
      .then(({data}) => {
        if (active) {
          setBudgets(data);
          const warning = data.find(item => item.percent >= 80);
          if (warning && !warned) {
            setWarned(true);
            Alert.alert(
              warning.percent >= 100 ? 'Budget limit reached' : 'Budget running low',
              `${warning.category} has used ${warning.percent}% of its ${month} budget.`,
            );
          }
        }
      })
      .catch(error => Alert.alert('Error', error.response?.data?.message || 'Could not load budgets'))
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [business.id, month, refresh, warned]));

  const saveBudget = async () => {
    if (monthInput !== month) return Alert.alert('Load selected month', 'Load the selected month before saving its budget.');
    if (!category.trim() || !Number.isFinite(Number(limit)) || Number(limit) <= 0)
      return Alert.alert('Check your details', 'Enter a category and a positive monthly limit.');
    setSaving(true);
    try {
      await api.post(`/budgets/${business.id}`, {category: category.trim(), month, limit: Number(limit)});
      setCategory('');
      setLimit('');
      setRefresh(current => current + 1);
    } catch (error) {
      Alert.alert('Error', error.response?.data?.message || 'Could not save budget');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Page keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Budgets & alerts</Text>
      <Text style={styles.subtitle}>{business.name} · Track expense categories against a monthly limit.</Text>
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Budget month · {month}</Text>
        <Field value={monthInput} onChangeText={setMonthInput} placeholder="YYYY-MM" maxLength={7} />
        <Primary
          title="Load month"
          variant="secondary"
          onPress={() => {
            if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(monthInput)) return Alert.alert('Invalid month', 'Enter a month in YYYY-MM format.');
            setWarned(false);
            setMonth(monthInput);
          }}
        />
        <Text style={[styles.muted, {marginBottom: 12}]}>An in-app alert appears when a category reaches 80% of its limit.</Text>
        {canEdit && (
          <>
            <Text style={styles.sectionTitle}>Set a category limit</Text>
            <Field value={category} onChangeText={setCategory} placeholder="Expense category (e.g. rent)" maxLength={100} />
            <Field value={limit} onChangeText={setLimit} placeholder="Monthly limit in INR" keyboardType="decimal-pad" autoCapitalize="none" />
            <Primary title="Save budget" onPress={saveBudget} loading={saving} disabled={saving} />
          </>
        )}
      </View>
      {loading ? (
        <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>
      ) : budgets.length === 0 ? (
        <View style={styles.card}><EmptyState title="No budgets for this month" message="Set a category limit to start tracking expenses." /></View>
      ) : budgets.map(item => (
        <View key={item.id} style={styles.card}>
          <View style={[styles.row, styles.spaceBetween]}>
            <Text style={styles.cardTitle}>{item.category}</Text>
            <Text style={[styles.cardTitle, {color: item.percent >= 100 ? colors.red : colors.primary}]}>{item.percent}%</Text>
          </View>
          <Text style={[styles.muted, {marginTop: 6}]}>
            ₹{Number(item.spent).toLocaleString('en-IN', {maximumFractionDigits: 2})} spent of ₹{Number(item.limit).toLocaleString('en-IN', {maximumFractionDigits: 2})}
          </Text>
          <View style={{height: 8, borderRadius: 5, backgroundColor: colors.border, marginTop: 12}}>
            <View style={{height: 8, width: `${Math.min(item.percent, 100)}%`, borderRadius: 5, backgroundColor: item.percent >= 100 ? colors.red : colors.primary}} />
          </View>
        </View>
      ))}
    </Page>
  );
}

function TeamScreen({route}) {
  const {colors, styles} = useContext(ThemeContext);
  const {business} = route.params;
  const [team, setTeam] = useState(null);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('VIEWER');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [isOwner, setIsOwner] = useState(business.role === 'OWNER');
  const [loadError, setLoadError] = useState('');
  const [addMemberExpanded, setAddMemberExpanded] = useState(false);
  const canManage = isOwner || business.role === 'ADMIN';

  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    setLoadError('');
    Promise.allSettled([
      api.get('/auth/profile'),
      api.get(`/team/${business.id}`),
    ]).then(([profileResult, teamResult]) => {
      if (!active) return;
      if (profileResult.status === 'fulfilled') {
        setIsOwner(profileResult.value.data.id === business.ownerId || business.role === 'OWNER');
      } else {
        setIsOwner(business.role === 'OWNER');
      }

      if (teamResult.status === 'fulfilled') {
        setTeam(teamResult.value.data);
        if (!teamResult.value.data.members.length) setAddMemberExpanded(true);
      } else {
        const error = teamResult.reason;
        const status = error.response?.status;
        const message = status === 404
          ? 'Team Access is not available on the running API server. Restart the backend from this project, then retry.'
          : status === 500
            ? 'The backend could not read team data. Apply the Prisma schema update, regenerate Prisma Client, and restart the backend.'
            : status === 401
              ? 'Your session has expired. Sign out and sign in again.'
              : error.response?.data?.message ||
                'Could not reach the API. Check that the backend is running and your device can connect to it.';
        setTeam(null);
        setLoadError(message);
      }
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [business.id, business.ownerId, business.role, refresh]));

  const addMember = async () => {
    if (!email.trim()) return Alert.alert('Required', 'Enter the email of an existing account.');
    setSaving(true);
    try {
      await api.post(`/team/${business.id}`, {email: email.trim(), role});
      setEmail('');
      setAddMemberExpanded(false);
      setRefresh(current => current + 1);
    } catch (error) {
      Alert.alert('Could not add team member', error.response?.data?.message || 'Could not add this team member');
    } finally {
      setSaving(false);
    }
  };

  const updateMemberRole = async (member, nextRole) => {
    if (member.role === nextRole) return;
    try {
      await api.patch(`/team/${business.id}/${member.id}`, {role: nextRole});
      setRefresh(current => current + 1);
    } catch (error) {
      Alert.alert('Error', error.response?.data?.message || 'Could not update team role');
    }
  };

  const removeMember = member => Alert.alert(
    'Remove team member',
    `Remove ${member.user.name} from ${business.name}?`,
    [
      {text: 'Cancel', style: 'cancel'},
      {text: 'Remove', style: 'destructive', onPress: async () => {
        try {
          await api.delete(`/team/${business.id}/${member.id}`);
          setRefresh(current => current + 1);
        } catch (error) {
          Alert.alert('Error', error.response?.data?.message || 'Could not remove team member');
        }
      }},
    ],
  );

  return (
    <Page keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Team access</Text>
      <Text style={styles.subtitle}>{business.name} · Invite existing accounts and choose their permissions.</Text>
      {!canManage && (
        <View style={styles.card}><Text style={styles.muted}>Only the business owner and admins can manage team access.</Text></View>
      )}
      {canManage && (
        addMemberExpanded ? (
          <View style={styles.card}>
            <View style={[styles.row, styles.spaceBetween, {marginBottom: 12}]}>
              <Text style={styles.sectionTitle}>Add a team member</Text>
              {team?.members.length > 0 && (
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => setAddMemberExpanded(false)}
                  style={{padding: 5}}>
                  <Text style={styles.textButtonLabel}>Close</Text>
                </TouchableOpacity>
              )}
            </View>
            <Text style={[styles.muted, {marginBottom: 12}]}>The person must already have a Business Manager account.</Text>
            <Field value={email} onChangeText={setEmail} placeholder="Account email" keyboardType="email-address" autoCapitalize="none" />
            <View style={styles.chipRow}>
              {['ADMIN', 'EDITOR', 'VIEWER'].map(item => (
                <Chip key={item} label={item} selected={role === item} onPress={() => setRole(item)} />
              ))}
            </View>
            <Primary title="Add member" onPress={addMember} loading={saving} disabled={saving} />
          </View>
        ) : (
          <TouchableOpacity
            accessibilityRole="button"
            style={[styles.card, {paddingVertical: 13, marginBottom: 12}]}
            onPress={() => setAddMemberExpanded(true)}>
            <View style={[styles.row, styles.spaceBetween]}>
              <Text style={styles.cardTitle}>Add a team member</Text>
              <Text style={[styles.textButtonLabel, {fontSize: 20}]}>+</Text>
            </View>
          </TouchableOpacity>
        )
      )}
      <Text style={[styles.sectionTitle, {marginTop: 8}]}>Members</Text>
      {loading ? (
        <View style={styles.center}><ActivityIndicator color={colors.primary} /></View>
      ) : loadError ? (
        <View style={styles.card}>
          <EmptyState title="Couldn't load team access" message={loadError} mark="!" />
          <Primary title="Retry" variant="secondary" onPress={() => setRefresh(current => current + 1)} />
        </View>
      ) : team ? (
        <>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{team.owner?.name || 'Owner'} · OWNER</Text>
            <Text style={[styles.muted, {marginTop: 4}]}>{team.owner?.email}</Text>
          </View>
          {team.members.map(member => (
            <View key={member.id} style={styles.card}>
              <Text style={styles.cardTitle}>{member.user.name} · {member.role}</Text>
              <Text style={[styles.muted, {marginTop: 4}]}>{member.user.email}</Text>
              {canManage && (
                <>
                  <View style={[styles.chipRow, {marginTop: 10}]}>
                    {['ADMIN', 'EDITOR', 'VIEWER'].map(item => (
                      <Chip key={item} label={item} selected={member.role === item} onPress={() => updateMemberRole(member, item)} />
                    ))}
                  </View>
                  <Primary title="Remove member" variant="danger" onPress={() => removeMember(member)} />
                </>
              )}
            </View>
          ))}
          {team.members.length === 0 && (
            <View style={styles.card}><Text style={styles.muted}>No other members have access to this business yet.</Text></View>
          )}
        </>
      ) : null}
    </Page>
  );
}

function DataToolsScreen({route}) {
  const {styles} = useContext(ThemeContext);
  const {business} = route.params;
  const [working, setWorking] = useState(false);

  const shareFile = async (path, mimeType, title) => {
    if (!(await Sharing.isAvailableAsync())) throw new Error('File sharing is not available on this device.');
    await Sharing.shareAsync(path, {mimeType, dialogTitle: title});
  };

  const exportBackup = async () => {
    setWorking(true);
    try {
      const {data} = await api.get('/backup');
      const file = `${FileSystem.cacheDirectory}business-manager-backup-${new Date().toISOString().slice(0, 10)}.json`;
      await FileSystem.writeAsStringAsync(file, JSON.stringify(data, null, 2), {encoding: FileSystem.EncodingType.UTF8});
      await shareFile(file, 'application/json', 'Save or share full data backup');
    } catch (error) {
      Alert.alert('Backup failed', error.response?.data?.message || error.message || 'Could not create a data backup.');
    } finally {
      setWorking(false);
    }
  };

  const exportCsv = async () => {
    setWorking(true);
    try {
      const {data} = await api.get(`/backup/csv/${business.id}`, {responseType: 'text'});
      const file = `${FileSystem.cacheDirectory}transactions-${business.id}.csv`;
      await FileSystem.writeAsStringAsync(file, data, {encoding: FileSystem.EncodingType.UTF8});
      await shareFile(file, 'text/csv', 'Export transactions as CSV');
    } catch (error) {
      Alert.alert('Export failed', error.response?.data?.message || error.message || 'Could not export transactions.');
    } finally {
      setWorking(false);
    }
  };

  const restoreBackup = async () => {
    setWorking(true);
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/json'],
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const contents = await FileSystem.readAsStringAsync(result.assets[0].uri, {encoding: FileSystem.EncodingType.UTF8});
      const backup = JSON.parse(contents);
      if (backup.format !== 'business-manager-backup' || backup.version !== 1)
        throw new Error('This file is not a supported Business Manager backup.');
      Alert.alert(
        'Merge backup?',
        'Existing records will be kept. Missing businesses and records from this backup will be added.',
        [
          {text: 'Cancel', style: 'cancel'},
          {text: 'Restore', onPress: async () => {
            try {
              const {data} = await api.post('/backup/restore', backup);
              Alert.alert('Restore complete', `${data.message}\nBusinesses: ${data.restored.businesses} · Transactions: ${data.restored.transactions}`);
            } catch (error) {
              Alert.alert('Restore failed', error.response?.data?.message || 'Could not restore this backup.');
            }
          }},
        ],
      );
    } catch (error) {
      Alert.alert('Restore failed', error.message || 'Could not read the selected backup file.');
    } finally {
      setWorking(false);
    }
  };

  return (
    <Page>
      <Text style={styles.title}>Backup & data export</Text>
      <Text style={styles.subtitle}>Save a full account backup or export this business's transactions.</Text>
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Full account backup</Text>
        <Text style={[styles.muted, {marginBottom: 14}]}>Includes owned businesses, transactions, invoices, budgets, and recurring schedules.</Text>
        <Primary title="Create and share JSON backup" onPress={exportBackup} loading={working} disabled={working} />
        <Primary title="Restore from JSON backup" variant="secondary" onPress={restoreBackup} disabled={working} />
      </View>
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Transaction export</Text>
        <Text style={[styles.muted, {marginBottom: 14}]}>{business.name} · CSV format, compatible with spreadsheet apps.</Text>
        <Primary title="Export transactions as CSV" variant="secondary" onPress={exportCsv} disabled={working} />
      </View>
      <Text style={[styles.muted, {marginBottom: 12}]}>Restore merges missing records and does not delete existing data. Team memberships are not included in account backups.</Text>
    </Page>
  );
}

function MainNavigator() {
  const {colors} = useContext(ThemeContext);
  const {translate} = useContext(LanguageContext);
  return (
    <Stack.Navigator screenOptions={({navigation}) => ({
      headerStyle: {backgroundColor: colors.surface},
      headerTintColor: colors.ink,
      headerTitleStyle: {fontWeight: '800'},
      headerShadowVisible: false,
      contentStyle: {backgroundColor: colors.background},
      headerBackTitleVisible: false,
      headerLeft: navigation.canGoBack()
        ? () => (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Back"
            hitSlop={8}
            onPress={() => navigation.goBack()}
            style={{marginRight: 8}}>
            <View style={{
              height: 40,
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: colors.primaryButton,
              borderColor: colors.primaryButton,
              borderWidth: 1,
              borderRadius: 999,
              paddingHorizontal: 13,
            }}>
              <Text style={{color: colors.balanceValue, fontSize: 22, lineHeight: 24, fontWeight: '700', marginTop: -2}}>‹</Text>
              <Text style={{color: colors.balanceValue, fontSize: 13, fontWeight: '800', marginLeft: 5}}>{translate('Back')}</Text>
            </View>
          </TouchableOpacity>
        )
        : undefined,
    })}>
      <Stack.Screen
        name="Businesses"
        component={BusinessesScreen}
        options={({navigation}) => ({
          title: translate('Workspace'),
          headerRight: () => (
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => navigation.navigate('Settings')}
              style={{paddingVertical: 8, paddingLeft: 12}}>
              <Text style={{color: colors.primary, fontWeight: '700'}}>Settings</Text>
            </TouchableOpacity>
          ),
        })}
      />
      <Stack.Screen name="Settings" component={SettingsScreen} options={{title: translate('Settings')}} />
      <Stack.Screen name="Profile" component={ProfileScreen} options={{title: translate('Profile')}} />
      <Stack.Screen name="About" component={AboutScreen} options={{title: translate('About')}} />
      <Stack.Screen name="Dashboard" component={DashboardScreen} options={{title: translate('Overview')}} />
      <Stack.Screen
        name="AddTransaction"
        component={AddTransactionScreen}
        options={{title: translate('New transaction'), presentation: 'modal'}}
      />
      <Stack.Screen name="Transactions" component={TransactionsScreen} options={{title: translate('History')}} />
      <Stack.Screen name="Recurring" component={RecurringScreen} options={{title: translate('Recurring')}} />
      <Stack.Screen name="Invoices" component={InvoicesScreen} options={{title: translate('Invoices')}} />
      <Stack.Screen name="Budgets" component={BudgetsScreen} options={{title: translate('Budgets')}} />
      <Stack.Screen name="Team" component={TeamScreen} options={{title: translate('Team access')}} />
      <Stack.Screen name="DataTools" component={DataToolsScreen} options={{title: translate('Backup & export')}} />
      <Stack.Screen name="ResetPassword" component={ResetPasswordScreen} options={{title: translate('Reset password')}} />
    </Stack.Navigator>
  );
}

const linking = {
  prefixes: ['businessmanager://'],
  config: {screens: {ResetPassword: 'reset-password'}},
};

function AuthNavigator() {
  return (
    <Stack.Navigator screenOptions={{headerShown: false}}>
      <Stack.Screen name="Login" component={AuthScreen} />
      <Stack.Screen name="SignUp" component={AuthScreen} />
      <Stack.Screen name="ResetPassword" component={ResetPasswordScreen} />
    </Stack.Navigator>
  );
}

export default function App() {
  const [token, setToken] = useState(null);
  const [darkMode, setDarkMode] = useState(false);
  const [showLatestTransactionPopup, setShowLatestTransactionPopupState] = useState(true);
  const [showInvoiceReminders, setShowInvoiceRemindersState] = useState(true);
  const [themeName, setThemeNameState] = useState('sunset');
  const [interfaceStyle, setInterfaceStyleState] = useState('minimalism');
  const [homeAccent, setHomeAccentState] = useState('theme');
  const [fontSizePreference, setFontSizePreferenceState] = useState('standard');
  const [compactLayout, setCompactLayoutState] = useState(false);
  const [showFinancialSummary, setShowFinancialSummaryState] = useState(true);
  const [showQuickActions, setShowQuickActionsState] = useState(true);
  const [showMonthlyInsights, setShowMonthlyInsightsState] = useState(true);
  const [language, setLanguageState] = useState('en');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setUnauthorizedHandler(async () => {
      try {
        await AsyncStorage.removeItem('token');
      } catch (error) {
        console.error('Could not clear the invalid session:', error);
      }
      setToken(null);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    let active = true;
    AsyncStorage.multiGet([
      'token',
      'dark_mode',
      'language',
      'show_latest_transaction_popup',
      'show_invoice_reminders',
      'app_theme',
      'interface_style',
      'home_accent',
      'font_size',
      'layout_density',
      'show_dashboard_summary',
      'show_dashboard_quick_actions',
      'show_dashboard_monthly_insights',
    ])
      .then(entries => {
        if (active) {
          const stored = Object.fromEntries(entries);
          setToken(stored.token);
          setDarkMode(stored.dark_mode === 'true');
          setShowLatestTransactionPopupState(stored.show_latest_transaction_popup !== 'false');
          setShowInvoiceRemindersState(stored.show_invoice_reminders !== 'false');
          setThemeNameState(themePalettes[stored.app_theme] ? stored.app_theme : 'sunset');
          setInterfaceStyleState(interfaceStyleOptions.some(option => option.id === stored.interface_style) ? stored.interface_style : 'minimalism');
          setHomeAccentState(homeAccentOptions.some(option => option.id === stored.home_accent) ? stored.home_accent : 'theme');
          setFontSizePreferenceState(fontSizeOptions.some(option => option.id === stored.font_size) ? stored.font_size : 'standard');
          setCompactLayoutState(stored.layout_density === 'compact');
          setShowFinancialSummaryState(stored.show_dashboard_summary !== 'false');
          setShowQuickActionsState(stored.show_dashboard_quick_actions !== 'false');
          setShowMonthlyInsightsState(stored.show_dashboard_monthly_insights !== 'false');
          activeLanguage = stored.language === 'hi' ? 'hi' : 'en';
          setLanguageState(activeLanguage);
        }
      })
      .catch(() => Alert.alert('Error', 'Could not read saved app settings. Please restart the app.'))
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const updateDarkMode = async value => {
    try {
      await AsyncStorage.setItem('dark_mode', String(value));
      setDarkMode(value);
    } catch {
      Alert.alert('Error', 'Could not save your appearance preference.');
    }
  };
  const updateLatestTransactionPopup = async value => {
    try {
      await AsyncStorage.setItem('show_latest_transaction_popup', String(value));
      setShowLatestTransactionPopupState(value);
    } catch {
      Alert.alert('Error', 'Could not save dashboard preferences.');
    }
  };
  const updateInvoiceReminders = async value => {
    try {
      await AsyncStorage.setItem('show_invoice_reminders', String(value));
      setShowInvoiceRemindersState(value);
    } catch {
      Alert.alert('Error', 'Could not save dashboard preferences.');
    }
  };
  const updateStoredPreference = async (key, value, setValue) => {
    try {
      await AsyncStorage.setItem(key, String(value));
      setValue(value);
    } catch (error) {
      console.error(`Could not save app preference "${key}":`, error);
      Alert.alert('Error', 'Could not save app preferences.');
    }
  };
  const updateThemeName = value => updateStoredPreference('app_theme', value, setThemeNameState);
  const updateInterfaceStyle = value => updateStoredPreference('interface_style', value, setInterfaceStyleState);
  const updateHomeAccent = value => updateStoredPreference('home_accent', value, setHomeAccentState);
  const updateFontSizePreference = value => updateStoredPreference('font_size', value, setFontSizePreferenceState);
  const updateCompactLayout = value => updateStoredPreference('layout_density', value ? 'compact' : 'comfortable', setCompactLayoutState);
  const updateFinancialSummary = value => updateStoredPreference('show_dashboard_summary', value, setShowFinancialSummaryState);
  const updateQuickActions = value => updateStoredPreference('show_dashboard_quick_actions', value, setShowQuickActionsState);
  const updateMonthlyInsights = value => updateStoredPreference('show_dashboard_monthly_insights', value, setShowMonthlyInsightsState);
  const updateLanguage = async value => {
    try {
      await AsyncStorage.setItem('language', value);
      activeLanguage = value;
      setLanguageState(value);
    } catch {
      Alert.alert('Error', 'Could not save your language preference.');
    }
  };
  const selectedPalette = themePalettes[themeName] || themePalettes.sunset;
  const selectedAccent = homeAccentOptions.find(option => option.id === homeAccent);
  const applyAccent = (palette, isDark) => {
    if (!selectedAccent || selectedAccent.id === 'theme') return palette;
    return {
      ...palette,
      primary: isDark ? selectedAccent.dark : selectedAccent.light,
      primaryButton: isDark ? selectedAccent.darkButton : selectedAccent.light,
      primaryLight: isDark ? selectedAccent.darkSoft : selectedAccent.lightSoft,
    };
  };
  const colors = applyAccent(darkMode ? selectedPalette.dark : selectedPalette.light, darkMode);
  const printColors = applyAccent(selectedPalette.light, false);
  const fontScale = fontSizeOptions.find(option => option.id === fontSizePreference)?.scale || 1;
  const theme = useMemo(() => ({
    colors,
    printColors,
    styles: createStyles(colors, compactLayout, interfaceStyle),
    darkMode,
    setDarkMode: updateDarkMode,
    showLatestTransactionPopup,
    setShowLatestTransactionPopup: updateLatestTransactionPopup,
    showInvoiceReminders,
    setShowInvoiceReminders: updateInvoiceReminders,
    themeName,
    setThemeName: updateThemeName,
    interfaceStyle,
    setInterfaceStyle: updateInterfaceStyle,
    homeAccent,
    setHomeAccent: updateHomeAccent,
    fontSizePreference,
    setFontSizePreference: updateFontSizePreference,
    fontScale,
    compactLayout,
    setCompactLayout: updateCompactLayout,
    showFinancialSummary,
    setShowFinancialSummary: updateFinancialSummary,
    showQuickActions,
    setShowQuickActions: updateQuickActions,
    showMonthlyInsights,
    setShowMonthlyInsights: updateMonthlyInsights,
  }), [
    colors,
    printColors,
    darkMode,
    showLatestTransactionPopup,
    showInvoiceReminders,
    themeName,
    interfaceStyle,
    homeAccent,
    fontSizePreference,
    fontScale,
    compactLayout,
    showFinancialSummary,
    showQuickActions,
    showMonthlyInsights,
  ]);
  const languageSettings = useMemo(() => ({
    language,
    setLanguage: updateLanguage,
    translate: value => translateText(value, language),
  }), [language]);

  if (loading) {
    return (
      <SafeAreaView style={{flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center'}}>
        <ActivityIndicator size="large" color={colors.primary} />
      </SafeAreaView>
    );
  }

  return (
    <AuthContext.Provider value={{setToken}}>
      <ThemeContext.Provider value={theme}>
        <LanguageContext.Provider value={languageSettings}>
          <NavigationContainer linking={linking}>
            {token ? <MainNavigator /> : <AuthNavigator />}
          </NavigationContainer>
        </LanguageContext.Provider>
      </ThemeContext.Provider>
    </AuthContext.Provider>
  );
}
