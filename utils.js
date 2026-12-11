// Kayıt süresi formatlama, MIME seçimi ve PiP (kamera penceresi) koordinatları

function formatDuration(totalSeconds) {
  const s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

function pickSupportedMime(isSupportedFn) {
  const candidates = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm;codecs=h264,opus",
    "video/webm",
    "video/mp4",
  ];
  for (const m of candidates) {
    if (isSupportedFn(m)) return m;
  }
  return "";
}

function calcPipRect(canvasW, canvasH, camW, camH, ratio = 0.22, margin = 24) {
  const w = Math.round(canvasW * ratio);
  const h = camW && camH ? Math.round((w * camH) / camW) : Math.round((w * 9) / 16);
  return { x: canvasW - w - margin, y: canvasH - h - margin, w, h };
}

if (typeof module !== "undefined") {
  module.exports = { formatDuration, pickSupportedMime, calcPipRect };
}
