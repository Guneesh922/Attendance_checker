"use client";
import { useState, useRef, useEffect, useCallback } from "react";
import Nav from "../../components/Nav";
import { useCamera } from "../../hooks/useCamera";
import { useRecognition, DetectedFace } from "../../hooks/useRecognition";
import { markEntry, markExit, markEntryBatch, markExitBatch } from "../../lib/api";

export default function AttendancePage() {
  const { videoRef, active, startCamera, stopCamera, captureBase64 } = useCamera();
  const { detected, faces, start: startRecog, stop: stopRecog } = useRecognition(captureBase64);
  const [status, setStatus] = useState<Record<string, string>>({});
  const [autoMode, setAutoMode] = useState(false);
  const autoMarkedRef = useRef<Set<string>>(new Set());
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // ── Canvas overlay: draw bounding boxes whenever faces list changes ──────
  useEffect(() => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;

    const dw = video.clientWidth;
    const dh = video.clientHeight;
    const vw = video.videoWidth;
    const vh = video.videoHeight;

    canvas.width = dw;
    canvas.height = dh;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, dw, dh);

    if (!faces.length || !vw || !vh) return;

    const sx = dw / vw;
    const sy = dh / vh;

    for (const face of faces) {
      const { top, right, bottom, left } = face.box;
      const x = left * sx;
      const y = top * sy;
      const w = (right - left) * sx;
      const h = (bottom - top) * sy;
      const label = face.name ?? "Unknown";
      const color = face.name ? "#10B981" : "#EF4444";

      // box
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, w, h);

      // label background
      ctx.font = "bold 13px sans-serif";
      const textW = ctx.measureText(label).width + 10;
      ctx.fillStyle = color;
      ctx.fillRect(x, y - 22, textW, 22);

      // label text
      ctx.fillStyle = "#fff";
      ctx.fillText(label, x + 5, y - 6);
    }
  }, [faces, videoRef]);

  // ── Auto-mode: mark entry the first time each face is detected ───────────
  useEffect(() => {
    if (!autoMode) return;
    for (const name of detected) {
      if (autoMarkedRef.current.has(name)) continue;
      autoMarkedRef.current.add(name);
      markEntry(name)
        .then(({ data }) =>
          setStatus((s) => ({
            ...s,
            [name]: data.ok ? "✅ Auto-entered" : "ℹ️ Already entered today",
          }))
        )
        .catch(() => setStatus((s) => ({ ...s, [name]: "❌ Error" })));
    }
  }, [detected, autoMode]);

  // ── Camera controls ───────────────────────────────────────────────────────
  async function handleStart() {
    await startCamera();
    startRecog();
  }

  function handleStop() {
    stopCamera();
    stopRecog();
    autoMarkedRef.current.clear();
    const ctx = canvasRef.current?.getContext("2d");
    if (ctx && canvasRef.current) ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
  }

  // ── Per-person actions ────────────────────────────────────────────────────
  async function handleEntry(name: string) {
    try {
      const { data } = await markEntry(name);
      setStatus((s) => ({ ...s, [name]: data.ok ? "✅ Entry marked" : "ℹ️ Already entered today" }));
    } catch {
      setStatus((s) => ({ ...s, [name]: "❌ Error" }));
    }
  }

  async function handleExit(name: string) {
    try {
      const { data } = await markExit(name);
      setStatus((s) => ({ ...s, [name]: data.ok ? "✅ Exit marked" : "ℹ️ No open entry found" }));
    } catch {
      setStatus((s) => ({ ...s, [name]: "❌ Error" }));
    }
  }

  // ── Batch actions ─────────────────────────────────────────────────────────
  async function handleMarkAllEntry() {
    if (!detected.length) return;
    try {
      const { data } = await markEntryBatch(detected);
      setStatus((s) => {
        const next = { ...s };
        for (const name of detected)
          next[name] = data.results[name] ? "✅ Entry marked" : "ℹ️ Already entered today";
        return next;
      });
    } catch { /* silent — individual statuses stay */ }
  }

  async function handleMarkAllExit() {
    if (!detected.length) return;
    try {
      const { data } = await markExitBatch(detected);
      setStatus((s) => {
        const next = { ...s };
        for (const name of detected)
          next[name] = data.results[name] ? "✅ Exit marked" : "ℹ️ No open entry found";
        return next;
      });
    } catch { /* silent */ }
  }

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <>
      <Nav />
      <main className="mx-auto max-w-3xl p-6 space-y-6">
        <h1 className="text-2xl font-bold text-white">Mark Attendance</h1>

        <div className="card space-y-4">

          {/* Top controls row */}
          <div className="flex items-center gap-3 flex-wrap">
            {!active ? (
              <button id="start-cam-btn" className="btn-primary" onClick={handleStart}>
                Start Camera
              </button>
            ) : (
              <button id="stop-cam-btn" className="btn-ghost" onClick={handleStop}>
                Stop Camera
              </button>
            )}

            {/* Auto-mode toggle — only visible while camera is running */}
            {active && (
              <label className="flex items-center gap-2 cursor-pointer select-none ml-auto">
                <span className="text-sm text-slate-300">Auto-mode</span>
                <button
                  role="switch"
                  aria-checked={autoMode}
                  onClick={() => setAutoMode((v) => !v)}
                  className={`relative w-11 h-6 rounded-full transition-colors focus:outline-none ${
                    autoMode ? "bg-indigo-500" : "bg-slate-600"
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${
                      autoMode ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </label>
            )}
          </div>

          {/* Auto-mode hint */}
          {active && autoMode && (
            <p className="text-xs text-indigo-400 -mt-1">
              Auto-mode on — entry is marked automatically when a face is recognised.
              Use <span className="font-semibold">Leaving</span> to record exits.
            </p>
          )}

          {/* Video feed with canvas bounding-box overlay */}
          <div className="relative">
            <video ref={videoRef} autoPlay playsInline className="w-full rounded-xl" />
            <canvas
              ref={canvasRef}
              className="absolute top-0 left-0 rounded-xl pointer-events-none"
            />
          </div>

          {active && detected.length === 0 && (
            <p className="text-sm text-slate-400 animate-pulse">
              Scanning… point faces at camera
            </p>
          )}

          {/* Batch buttons — only show when 2+ people detected */}
          {detected.length > 1 && (
            <div className="flex gap-3">
              <button
                className="btn-primary text-sm flex-1"
                onClick={handleMarkAllEntry}
              >
                Mark All Entering ({detected.length})
              </button>
              <button
                className="btn-ghost text-sm flex-1"
                onClick={handleMarkAllExit}
              >
                Mark All Leaving ({detected.length})
              </button>
            </div>
          )}

          {/* Per-person cards */}
          {detected.map((name) => (
            <div
              key={name}
              className="flex items-center justify-between rounded-xl border border-[#2a3147] bg-[#0f1117] px-4 py-3"
            >
              <span className="font-semibold text-white">{name}</span>
              <div className="flex items-center gap-3">
                {status[name] && (
                  <span className="text-xs text-slate-300">{status[name]}</span>
                )}
                {/* In auto-mode only show Leaving; entering is handled automatically */}
                {!autoMode && (
                  <button
                    id={`entry-${name}`}
                    className="btn-primary text-xs"
                    onClick={() => handleEntry(name)}
                  >
                    Entering
                  </button>
                )}
                <button
                  id={`exit-${name}`}
                  className="btn-ghost text-xs"
                  onClick={() => handleExit(name)}
                >
                  Leaving
                </button>
              </div>
            </div>
          ))}
        </div>
      </main>
    </>
  );
}
