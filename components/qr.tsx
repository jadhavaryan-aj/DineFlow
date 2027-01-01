"use client";
import QRCode from "qrcode";
import { useState, useEffect } from "react";
export function Code({ value, label }: { value: string; label: string }) {
  const [url, set] = useState("");
  useEffect(() => {
    QRCode.toDataURL(value, { width: 700 }).then(set);
  }, [value]);
  return url ? (
    <a
      href={url}
      download={label + ".png"}
      className="inline-block text-center"
    >
      <img width="156" src={url} alt={label} />
      <small>Download QR</small>
    </a>
  ) : null;
}
