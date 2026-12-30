import { Platform } from "react-native";
import Svg, { Path } from "react-native-svg";
import { colors } from "@/lib/theme";

/**
 * GroLo India logo, drawn as paths so it needs no font and stays sharp at any size.
 * Masters and colour rules: docs/brand/README.md. Same geometry as web/ and frontend/.
 */
const MARK = [
  "M212 120A102 102 0 1 1 190.4 57.2L157.3 83.1A60 60 0 1 0 170 120Z",
  "M58 118C98 141 144 131 172 120H212L207 148C162 170 98 164 58 118Z",
];
const LETTERS = [
  "M246 220V68H288V96C302 77 324 68 352 68V110C312 110 288 128 288 162V220Z",
  "M359 145a77 77 0 1 0 154 0a77 77 0 1 0 -154 0ZM401 145a35 35 0 1 1 70 0a35 35 0 1 1 -70 0Z",
  "M548 18H590V180H688V220H548Z",
  "M695 145a77 77 0 1 0 154 0a77 77 0 1 0 -154 0ZM737 145a35 35 0 1 1 70 0a35 35 0 1 1 -70 0Z",
];
const INDIA =
  "M548 252h14v54h-14ZM597 306V252H611L623 284V252H637V306H623L611 274V306ZM672 252H690A27 27 0 0 1 690 306H672ZM686 265V293H690A13 13 0 0 0 690 265ZM752 252h14v54h-14ZM799 306L816 252H832L849 306H834L830 294H818L814 306ZM822 281H826L824 270Z";

const VIEWBOX = { mark: "8 18 204 204", wordmark: "4 14 849 212", lockup: "4 14 849 296" } as const;
const ASPECT = { mark: 1, wordmark: 849 / 212, lockup: 849 / 296 } as const;

/** Dark gold for "INDIA" on light surfaces (AA); on navy it is the brighter gold. */
const INDIA_TAN = colors.tanText;

type LogoProps = {
  variant?: keyof typeof VIEWBOX;
  /** Height in points; the width follows the logo's proportions. */
  height: number;
  /** Overrides the word colour (default navy). */
  color?: string;
  /** "onNavy" draws a white "GroLo" with gold "INDIA" for navy surfaces. */
  tone?: "default" | "onNavy";
  /** Leave empty when the surrounding control already names the brand. */
  label?: string;
};

export function Logo({ variant = "lockup", height, color, tone = "default", label = "GroLo India" }: LogoProps) {
  const onNavy = tone === "onNavy";
  const wordColor = color ?? (onNavy ? colors.onBrand : colors.brand500);
  const indiaColor = onNavy ? (color ?? colors.tanDecor) : INDIA_TAN;
  const paths = variant === "mark" ? MARK : [...MARK, ...LETTERS];
  return (
    <Svg
      viewBox={VIEWBOX[variant]}
      width={height * ASPECT[variant]}
      height={height}
      // react-native-svg forwards `accessible` to the DOM on web, where it is not a valid
      // attribute; the label still reaches screen readers there as aria-label.
      accessible={Platform.OS === "web" ? undefined : Boolean(label)}
      accessibilityRole={label ? "image" : undefined}
      accessibilityLabel={label || undefined}
    >
      {paths.map((d) => (
        <Path key={d} d={d} fill={wordColor} fillRule="evenodd" />
      ))}
      {variant === "lockup" ? <Path d={INDIA} fill={indiaColor} fillRule="evenodd" /> : null}
      {variant === "lockup" ? <Path d={INDIA} fill={indiaColor} fillRule="evenodd" /> : null}
    </Svg>
  );
}
