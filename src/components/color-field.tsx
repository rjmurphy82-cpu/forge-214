"use client";

import { useState } from "react";

export function ColorField({ name, label, value }: { name: string; label: string; value: string }) {
  const [v, setV] = useState(value);
  const valid = /^#[0-9a-fA-F]{6}$/.test(v);
  return (
    <div>
      <label className="label">{label}</label>
      <div className="flex gap-2">
        <input
          type="color"
          aria-label={`${label} picker`}
          value={valid ? v : "#000000"}
          onChange={(e) => setV(e.target.value)}
          className="h-[42px] w-14 cursor-pointer rounded-lg border border-black/10 bg-white p-1"
        />
        <input name={name} value={v} onChange={(e) => setV(e.target.value)} pattern="#[0-9a-fA-F]{6}" className="input font-mono" />
      </div>
    </div>
  );
}
