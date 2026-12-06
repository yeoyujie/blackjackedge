import { ImageResponse } from "next/og";
import { geist, markDataUri } from "@/brand/mark";

export const alt = "Blackjack Edge: learn to beat the house";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const TITLE = "Blackjack Edge";
const LINES = ["Learn to beat the house.", "Drill any hand on demand", "and see why each play is right."];

export default async function OpenGraphImage() {
  const fonts = [...(await geist(600, TITLE)), ...(await geist(400, LINES.join(" ")))];
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          width: "100%",
          height: "100%",
          padding: "0 96px",
          gap: 72,
          background: "radial-gradient(circle at 70% 40%, #1a6a50 0%, #0f4d3a 45%, #08291f 100%)",
          color: "#eef1ee",
          fontFamily: "Geist",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <div style={{ fontSize: 120, fontWeight: 600, letterSpacing: -4, lineHeight: 1 }}>{TITLE}</div>
          <div style={{ display: "flex", flexDirection: "column", marginTop: 32, fontSize: 40, lineHeight: 1.3, color: "#b9cdc2" }}>
            {LINES.map((l) => (
              <span key={l}>{l}</span>
            ))}
          </div>
        </div>
        <img src={await markDataUri()} width={340} height={340} alt="" style={{ borderRadius: 74, boxShadow: "0 30px 80px rgba(0,0,0,0.45)" }} />
      </div>
    ),
    { ...size, fonts },
  );
}
