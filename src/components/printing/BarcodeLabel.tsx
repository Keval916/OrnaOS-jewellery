"use client";

import { useEffect, useRef } from "react";
import JsBarcode from "jsbarcode";
import QRCode from "qrcode";

export function BarcodeCanvas({
  value,
  height = 38,
  displayValue = true,
}: {
  value: string;
  height?: number;
  displayValue?: boolean;
}) {
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (svgRef.current && value) {
      try {
        JsBarcode(svgRef.current, value, {
          format: "CODE128",
          width: 1.5,
          height,
          displayValue,
          fontSize: 11,
          margin: 4,
          background: "#FFFFFF",
          lineColor: "#0F172A",
        });
      } catch {
        // Ignore invalid chars
      }
    }
  }, [value, height, displayValue]);

  return <svg ref={svgRef} className="max-w-full" />;
}

export function QrCodeCanvas({ value, size = 72 }: { value: string; size?: number }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (canvasRef.current && value) {
      QRCode.toCanvas(canvasRef.current, value, {
        width: size,
        margin: 1,
        color: { dark: "#0F172A", light: "#FFFFFF" },
      }).catch(() => undefined);
    }
  }, [value, size]);

  return <canvas ref={canvasRef} />;
}
