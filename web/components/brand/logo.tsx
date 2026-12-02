/**
 * GroLo India logo, drawn as paths so it needs no font and stays sharp at any size.
 * Masters and colour rules: docs/brand/README.md. Same geometry as frontend/ and mobile/.
 */
export const MARK = [
  "M212 120A102 102 0 1 1 190.4 57.2L157.3 83.1A60 60 0 1 0 170 120Z",
  "M58 118C98 141 144 131 172 120H212L207 148C162 170 98 164 58 118Z",
];
export const LETTERS = [
  "M246 220V68H288V96C302 77 324 68 352 68V110C312 110 288 128 288 162V220Z",
  "M359 145a77 77 0 1 0 154 0a77 77 0 1 0 -154 0ZM401 145a35 35 0 1 1 70 0a35 35 0 1 1 -70 0Z",
  "M548 18H590V180H688V220H548Z",
  "M695 145a77 77 0 1 0 154 0a77 77 0 1 0 -154 0ZM737 145a35 35 0 1 1 70 0a35 35 0 1 1 -70 0Z",
];
export const INDIA =
  "M548 252h14v54h-14ZM597 306V252H611L623 284V252H637V306H623L611 274V306ZM672 252H690A27 27 0 0 1 690 306H672ZM686 265V293H690A13 13 0 0 0 690 265ZM752 252h14v54h-14ZM799 306L816 252H832L849 306H834L830 294H818L814 306ZM822 281H826L824 270Z";

export const VIEWBOX = { mark: "8 18 204 204", wordmark: "4 14 849 212", lockup: "4 14 849 296" } as const;

/** `stall` sits on the page colour; `sign` sits on the header sign. Themes can recolour via --color-logo-*. */
const TONES = {
  stall: { word: "var(--color-logo-word, var(--color-ink))", india: "var(--color-logo-india, var(--color-leaf))" },
  sign: { word: "var(--color-on-wood)", india: "var(--color-sprout)" },
} as const;

type LogoProps = {
  variant?: keyof typeof VIEWBOX;
  tone?: keyof typeof TONES;
  className?: string;
  /** Leave empty when a parent link or heading already names the brand. */
  title?: string;
};

export function Logo({ variant = "lockup", tone = "stall", className, title = "GroLo India" }: LogoProps) {
  const colours = TONES[tone];
  const paths = variant === "mark" ? MARK : [...MARK, ...LETTERS];
  return (
    <svg viewBox={VIEWBOX[variant]} className={className} role={title ? "img" : undefined} aria-label={title || undefined} aria-hidden={title ? undefined : true}>
      {paths.map((d) => (
        <path key={d} d={d} fill={colours.word} fillRule="evenodd" />
      ))}
      {variant === "lockup" ? <path d={INDIA} fill={colours.india} fillRule="evenodd" /> : null}
    </svg>
  );
}
