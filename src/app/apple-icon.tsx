import { ImageResponse } from "next/og";
import { markDataUri } from "@/brand/mark";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default async function AppleIcon() {
  // iOS rounds the corners itself, so the felt fills the whole square.
  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: "#0f4d3a" }}>
        <img src={await markDataUri()} width={180} height={180} alt="" style={{ transform: "scale(1.12)" }} />
      </div>
    ),
    size,
  );
}
