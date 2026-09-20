"use client";
import { useRef, useCallback, useState } from "react";
import { recognize } from "../lib/api";

const POLL_MS = 2000;

export interface FaceBox {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface DetectedFace {
  name: string | null;
  box: FaceBox;
}

export function useRecognition(captureBase64: () => string | null) {
  const [detected, setDetected] = useState<string[]>([]);
  const [faces, setFaces] = useState<DetectedFace[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const start = useCallback(() => {
    timerRef.current = setInterval(async () => {
      const b64 = captureBase64();
      if (!b64) return;
      try {
        const { data } = await recognize(b64);
        setDetected(data.names ?? []);
        setFaces(data.faces ?? []);
      } catch {
        // network hiccup — keep polling silently
      }
    }, POLL_MS);
  }, [captureBase64]);

  const stop = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    setDetected([]);
    setFaces([]);
  }, []);

  return { detected, faces, start, stop };
}
