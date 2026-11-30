import { ImageResponse } from "next/og";
import { INDIA, LETTERS, MARK, VIEWBOX } from "@/components/brand/logo";
import { SITE_NAME, SITE_TAGLINE } from "@/lib/site";

/** The share card for WhatsApp, Facebook, X and search previews: the logo on the wooden sign. */
export const alt = `${SITE_NAME}: ${SITE_TAGLINE}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const STRIPES = 10;

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#fdf3e3" }}>
        <div style={{ display: "flex", height: 70 }}>
          {Array.from({ length: STRIPES }, (_, i) => (
            <div key={i} style={{ flex: 1, background: i % 2 === 0 ? "#b94b3e" : "#f4e7cd", borderBottomLeftRadius: 40, borderBottomRightRadius: 40 }} />
          ))}
        </div>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 36 }}>
          <div style={{ display: "flex", padding: "40px 64px", background: "#8a5a2f", border: "8px solid #6b4a2b", borderRadius: 36 }}>
            <svg viewBox={VIEWBOX.lockup} width={620} height={216}>
              {[...MARK, ...LETTERS].map((d) => (
                <path key={d} d={d} fill="#fff4df" fillRule="evenodd" />
              ))}
              <path d={INDIA} fill="#b8d98a" fillRule="evenodd" />
            </svg>
          </div>
          <div style={{ display: "flex", fontSize: 44, fontWeight: 700, color: "#3a2414" }}>{SITE_TAGLINE}</div>
          <div style={{ display: "flex", fontSize: 30, color: "#6e4b2b" }}>Groceries and daily needs from shops near you · Pay on delivery</div>
        </div>
      </div>
    ),
    size,
  );
}
