(() => {
  const $ = (id) => document.getElementById(id);
  let recorder = null;
  let streams = [];
  let chunks = [];
  let rafId = null;
  let audioCtx = null;
  let timerId = null;
  let seconds = 0;
  let recordUrl = null;

  const setStatus = (m) => ($("status").textContent = m || "");

  function stopTracks() {
    if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
    if (timerId) { clearInterval(timerId); timerId = null; }
    streams.forEach((s) => s.getTracks().forEach((t) => t.stop()));
    streams = [];
    if (audioCtx) { audioCtx.close().catch(() => {}); audioCtx = null; }
  }

  function setUiRecording(active, paused = false) {
    $("btn-start").disabled = active;
    $("btn-pause").disabled = !active;
    $("btn-stop").disabled = !active;
    $("mode").disabled = active;
    $("fps").disabled = active;
    $("mic").disabled = active;
    $("sys-audio").disabled = active;
    $("btn-pause").textContent = paused ? "▶ Devam Et" : "⏸ Duraklat";
    $("dot").className = active ? (paused ? "dot paused" : "dot rec") : "dot";
  }

  function mixAudioTracks(allStreams) {
    const audioTracks = allStreams.flatMap((s) => s.getAudioTracks());
    if (!audioTracks.length) return [];
    if (audioTracks.length === 1) return audioTracks;
    audioCtx = new AudioContext();
    const dest = audioCtx.createMediaStreamDestination();
    for (const s of allStreams) {
      if (s.getAudioTracks().length) {
        audioCtx.createMediaStreamSource(new MediaStream(s.getAudioTracks())).connect(dest);
      }
    }
    return dest.stream.getAudioTracks();
  }

  async function buildCombinedStream() {
    const mode = $("mode").value;
    const fps = parseInt($("fps").value, 10) || 30;
    const wantMic = $("mic").checked;
    const wantSys = $("sys-audio").checked;

    let screenStream = null;
    let camStream = null;

    if (mode === "screen" || mode === "pip") {
      screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: fps },
        audio: wantSys,
      });
      streams.push(screenStream);
    }

    if (mode === "cam" || mode === "pip" || (mode === "screen" && wantMic)) {
      const needVideo = mode === "cam" || mode === "pip";
      try {
        camStream = await navigator.mediaDevices.getUserMedia({
          video: needVideo ? { width: { ideal: 1280 }, height: { ideal: 720 } } : false,
          audio: wantMic,
        });
        streams.push(camStream);
      } catch (err) {
        if (needVideo) throw err;
        setStatus("⚠️ Mikrofon izni verilmedi, sessiz devam ediliyor.");
      }
    }

    let videoStream;
    if (mode === "pip") {
      const sVid = Object.assign(document.createElement("video"), { srcObject: screenStream, muted: true, playsInline: true });
      const cVid = Object.assign(document.createElement("video"), { srcObject: camStream, muted: true, playsInline: true });
      await Promise.all([sVid.play(), cVid.play()]);
      const w = sVid.videoWidth || 1280;
      const h = sVid.videoHeight || 720;
      const cv = Object.assign(document.createElement("canvas"), { width: w, height: h });
      const ctx = cv.getContext("2d");

      const draw = () => {
        ctx.drawImage(sVid, 0, 0, w, h);
        if (cVid.readyState >= 2) {
          const r = calcPipRect(w, h, cVid.videoWidth, cVid.videoHeight);
          ctx.save();
          ctx.strokeStyle = "#6366f1";
          ctx.lineWidth = 4;
          ctx.strokeRect(r.x, r.y, r.w, r.h);
          ctx.drawImage(cVid, r.x, r.y, r.w, r.h);
          ctx.restore();
        }
        rafId = requestAnimationFrame(draw);
      };
      draw();
      videoStream = cv.captureStream(fps);
    } else {
      videoStream = mode === "cam" ? camStream : screenStream;
    }

    const out = new MediaStream([
      ...videoStream.getVideoTracks(),
      ...mixAudioTracks(streams),
    ]);

    // Kullanıcı tarayıcının "Paylaşımı durdur" butonuna basarsa kaydı temiz bitir
    if (screenStream) {
      screenStream.getVideoTracks()[0].addEventListener("ended", () => {
        if (recorder && recorder.state !== "inactive") recorder.stop();
      });
    }
    return out;
  }

  $("btn-start").addEventListener("click", async () => {
    if (!navigator.mediaDevices || typeof MediaRecorder === "undefined") {
      return setStatus("❌ Bu tarayıcı ekran/medya kaydını desteklemiyor.");
    }
    setStatus("İzin bekleniyor...");
    if (recordUrl) { URL.revokeObjectURL(recordUrl); recordUrl = null; }
    $("playback").hidden = true;
    $("dl-bar").hidden = true;
    $("preview").hidden = false;
    chunks = [];
    seconds = 0;
    $("elapsed").textContent = "00:00";

    try {
      const combined = await buildCombinedStream();
      $("preview").srcObject = combined;
      const mime = pickSupportedMime((m) => MediaRecorder.isTypeSupported(m));
      recorder = mime ? new MediaRecorder(combined, { mimeType: mime }) : new MediaRecorder(combined);

      recorder.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };
      recorder.onstop = () => {
        stopTracks();
        setUiRecording(false);
        $("preview").srcObject = null;
        $("preview").hidden = true;
        const type = recorder.mimeType || "video/webm";
        const ext = type.includes("mp4") ? "mp4" : "webm";
        const blob = new Blob(chunks, { type });
        recordUrl = URL.createObjectURL(blob);
        $("playback").src = recordUrl;
        $("playback").hidden = false;
        $("btn-dl").href = recordUrl;
        $("btn-dl").download = `kayit-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.${ext}`;
        $("dl-bar").hidden = false;
        setStatus(`✅ Kayıt hazır (${formatDuration(seconds)}).`);
      };

      recorder.start(1000);
      setUiRecording(true, false);
      setStatus("Kayıt devam ediyor...");
      timerId = setInterval(() => {
        if (recorder && recorder.state === "recording") {
          seconds++;
          $("elapsed").textContent = formatDuration(seconds);
        }
      }, 1000);
    } catch (err) {
      stopTracks();
      setUiRecording(false);
      setStatus("❌ Kayıt başlatılamadı: " + (err.message || err.name));
    }
  });

  $("btn-pause").addEventListener("click", () => {
    if (!recorder) return;
    if (recorder.state === "recording") {
      recorder.pause();
      setUiRecording(true, true);
      setStatus("Duraklatıldı.");
    } else if (recorder.state === "paused") {
      recorder.resume();
      setUiRecording(true, false);
      setStatus("Kayıt devam ediyor...");
    }
  });

  $("btn-stop").addEventListener("click", () => {
    if (recorder && recorder.state !== "inactive") recorder.stop();
  });

  $("btn-reset").addEventListener("click", () => {
    if (recordUrl) { URL.revokeObjectURL(recordUrl); recordUrl = null; }
    $("playback").hidden = true;
    $("dl-bar").hidden = true;
    $("preview").hidden = false;
    $("elapsed").textContent = "00:00";
    setStatus("");
  });
})();
