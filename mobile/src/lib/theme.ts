import { StyleSheet } from "react-native";

/** Mirrors docs/DESIGN.md (blue theme). White text on navy brand500; tan is decoration only. */
export const colors = {
  brand50: "#F0F6FC",
  brand100: "#E2EDF8",
  brand200: "#D6E6F6",
  brand400: "#5B8DC4",
  brand500: "#0B3D6B",
  brand600: "#0A3560",
  brand700: "#0F4A80",
  ink900: "#0B1F33",
  ink700: "#2E4A66",
  ink500: "#4A6380",
  ink300: "#9CC0E6",
  line: "#C8D9EB",
  canvas: "#F0F6FC",
  surface: "#FFFFFF",
  success: "#2E7D4F",
  successSoft: "#E6F2EA",
  danger: "#B3261E",
  dangerSoft: "#FBE9E7",
  info: "#1F5A94",
  warning: "#B45309",
  onBrand: "#FFFFFF",
  tanDecor: "#D69A5E",
  tanText: "#9A5A1F",
  imageWell: "#DCEAF7",
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 } as const;

export const radius = { control: 12, card: 12, sheet: 24, pill: 999, stall: 24 } as const;

export const fonts = {
  medium: "Mukta_500Medium",
  bodyBold: "Mukta_700Bold",
  semibold: "Baloo2_600SemiBold",
  bold: "Baloo2_700Bold",
  extrabold: "Baloo2_800ExtraBold",
} as const;

export const type = StyleSheet.create({
  display: { fontFamily: fonts.extrabold, fontSize: 28, lineHeight: 34 },
  h1: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 28 },
  h2: { fontFamily: fonts.bold, fontSize: 18, lineHeight: 24 },
  h3: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22 },
  body: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 20 },
  small: { fontFamily: fonts.medium, fontSize: 12, lineHeight: 16 },
  price: { fontFamily: fonts.extrabold, fontSize: 18, lineHeight: 22, fontVariant: ["tabular-nums"] },
});

export const shadow = {
  float: {
    shadowColor: colors.ink900,
    shadowOpacity: 0.12,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
} as const;
