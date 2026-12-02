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
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#f0f6fc" }}>
        <div style={{ display: "flex", height: 70 }}>
          {Array.from({ length: STRIPES }, (_, i) => (
            <div key={i} style={{ flex: 1, background: i % 2 === 0 ? "#0b3d6b" : "#e2edf8", borderBottomLeftRadius: 40, borderBottomRightRadius: 40 }} />
          ))}
        </div>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 36 }}>
          <div style={{ display: "flex", padding: "40px 64px", background: "#0b3d6b", border: "8px solid #0a3560", borderRadius: 36 }}>
            <svg viewBox={VIEWBOX.lockup} width={620} height={216}>
              {[...MARK, ...LETTERS].map((d) => (
                <path key={d} d={d} fill="#ffffff" fillRule="evenodd" />
              ))}
              <path d={INDIA} fill="#d69a5e" fillRule="evenodd" />
            </svg>
          </div>
          <div style={{ display: "flex", fontSize: 44, fontWeight: 700, color: "#0b1f33" }}>{SITE_TAGLINE}</div>
          <div style={{ display: "flex", fontSize: 30, color: "#2e4a66" }}>Groceries and daily needs from shops near you · Pay on delivery</div>
        </div>
      </div>
    ),
    size,
  );
}
