/* Brain Hub Low-FPS (1.5 FPS) Student Screen Monitor (window.brainStudentMonitor) */
(function () {
 'use strict';

 const MAX_W = 520;
 const MAX_H = 310;
 const QUALITY = 0.56;
 const FALLBACK_QUALITY = 0.42;
 const MAX_BYTES = 85000;
 const CAPTURE_INTERVAL_MS = 650;
 const FIRST_CAPTURE_DELAY_MS = 250;
 const DUPLICATE_MAX_AGE_MS = 6000;
 const PREVIEW_REFRESH_MS = 450;

 const DISPLAY_CONSTRAINTS = {
  video: {
   width: { ideal: 640, max: 960 },
   height: { ideal: 360, max: 540 },
   frameRate: { ideal: 2, max: 5 }
  },
  audio: false,
  preferCurrentTab: true
 };

 const TEXT = {
  title: '📡 Cho phép chia sẻ màn hình',
  desc: 'Giáo viên đang yêu cầu xem màn hình (tiết kiệm mạng 1–2 khung hình/giây) để theo dõi bài học của bạn.',
  allowBtn: '✓ Cho phép chia sẻ màn hình',
  openingBtn: 'Đang mở hộp thoại cho phép…',
  note: 'Bấm "Cho phép" rồi chọn "Thẻ hiện tại" hoặc "Toàn màn hình".',
  cancelHint: '⚠ Bạn chưa bấm Cho phép. Hãy bấm lại nút "✓ Cho phép chia sẻ màn hình" bên trên để tiếp tục.',
  retryHint: '⚠ Chưa bắt đầu được chia sẻ màn hình — hãy bấm lại "✓ Cho phép chia sẻ màn hình".',
  insecureHint: '⚠ Trang đang mở qua HTTP không bảo mật nên trình duyệt chặn nút chia sẻ màn hình. Hãy mở bằng link HTTPS (robotics.tpsmindx.com).',
  unsupportedHint: '⚠ Trình duyệt trên thiết bị này không hỗ trợ chia sẻ màn hình web (getDisplayMedia). Thử mở bằng trình duyệt hỗ trợ hoặc dùng chế độ Chiếu màn hình từ máy thầy.',
  liveChip: 'Đang chia sẻ màn hình',
  previewStop: '⏹ Dừng xem',
  previewClose: '✕ Đóng',
  previewWaiting: 'Đang chờ khung hình từ học viên…',
  previewStopped: 'Học viên đã dừng chia sẻ — đang chờ chia sẻ lại…',
  previewUnsupported: 'Thiết bị hoặc trình duyệt này không hỗ trợ chia sẻ màn hình.'
 };

 let activePreviewClose = null;

 function supported() {
  return typeof navigator !== 'undefined'
   && typeof navigator.mediaDevices?.getDisplayMedia === 'function';
 }

 function stopStreamTracks(mediaStream) {
  if (!mediaStream || typeof mediaStream.getTracks !== 'function') return;
  for (const track of mediaStream.getTracks()) {
   try {
    track.stop();
   } catch {}
  }
 }

 function isUnsupportedError(err) {
  if (!err) return false;
  if (err instanceof TypeError) return true;
  const name = typeof err.name === 'string' ? err.name : '';
  return name === 'NotSupportedError' || name === 'TypeError';
 }

 function isUserCancelError(err) {
  const name = err && typeof err.name === 'string' ? err.name : '';
  return name === 'NotAllowedError' || name === 'AbortError';
 }

 function computeFitSize(srcW, srcH) {
  const scale = Math.min(1, MAX_W / srcW, MAX_H / srcH);
  return {
   dw: Math.max(1, Math.round(srcW * scale)),
   dh: Math.max(1, Math.round(srcH * scale))
  };
 }

 function computeFrameSignature(ctx, w, h) {
  try {
   const imgData = ctx.getImageData(0, 0, w, h);
   const data = imgData && imgData.data;
   if (!data || !data.length) return '';
   const totalPixels = Math.floor(data.length / 4);
   if (totalPixels <= 0) return '';

   const parts = [];
   if (totalPixels >= w * h) {
    // 4x4 evenly spaced grid across the entire frame (16 samples)
    for (let gy = 0; gy < 4; gy += 1) {
     const py = Math.min(h - 1, Math.floor(((gy + 0.5) * h) / 4));
     for (let gx = 0; gx < 4; gx += 1) {
      const px = Math.min(w - 1, Math.floor(((gx + 0.5) * w) / 4));
      const idx = (py * w + px) * 4;
      parts.push(
       ((data[idx] || 0) >> 3).toString(36)
       + ((data[idx + 1] || 0) >> 3).toString(36)
       + ((data[idx + 2] || 0) >> 3).toString(36)
      );
     }
    }
   } else {
    const step = Math.max(1, Math.floor(totalPixels / 16));
    for (let k = 0; k < 16; k += 1) {
     const p = Math.min(totalPixels - 1, k * step);
     const idx = p * 4;
     parts.push(
      ((data[idx] || 0) >> 3).toString(36)
      + ((data[idx + 1] || 0) >> 3).toString(36)
      + ((data[idx + 2] || 0) >> 3).toString(36)
     );
    }
   }

   return `${w}x${h}:${parts.join(',')}`;
  } catch {
   return '';
  }
 }

 /* =========================================================
    1. Student Low-FPS Screen Sender
    ========================================================= */
 function createStudentSender(opts) {
  const onFrame = typeof opts?.onFrame === 'function' ? opts.onFrame : null;

  let wanted = false;
  let capturing = false;
  let starting = false;
  let reportedUnsupported = false;
  let stream = null;
  let timer = null;
  let initialTimer = null;
  let seq = 0;
  let lastSig = '';
  let lastSentAt = 0;
  let destroyed = false;

  let endedTrack = null;
  let endedHandler = null;

  let videoEl = null;
  let canvasEl = null;
  let ctx = null;
  let promptEl = null;
  let allowBtnEl = null;
  let hintEl = null;
  let chipEl = null;

  function emitFrame(payload) {
   if (!onFrame) return;
   try {
    onFrame(payload);
   } catch {}
  }

  function ensureDom() {
   if (destroyed || typeof document === 'undefined') return;
   const host = document.body || document.documentElement;
   if (!host) return;

   if (!videoEl) {
    videoEl = document.createElement('video');
    videoEl.className = 'student-mon-video';
    videoEl.autoplay = true;
    videoEl.playsInline = true;
    videoEl.muted = true;
    videoEl.setAttribute('autoplay', '');
    videoEl.setAttribute('playsinline', '');
    videoEl.setAttribute('muted', '');
    videoEl.setAttribute('aria-hidden', 'true');
    videoEl.tabIndex = -1;
    host.appendChild(videoEl);
   }

   if (!canvasEl) {
    canvasEl = document.createElement('canvas');
    if (typeof canvasEl.getContext === 'function') {
     ctx = canvasEl.getContext('2d', { willReadFrequently: true }) || canvasEl.getContext('2d');
    }
   }

   if (!promptEl) {
    promptEl = document.createElement('div');
    promptEl.className = 'student-mon-prompt';
    promptEl.setAttribute('role', 'dialog');
    promptEl.setAttribute('aria-modal', 'true');
    promptEl.setAttribute('aria-label', 'Chia sẻ màn hình cho giáo viên');
    promptEl.hidden = true;

    const card = document.createElement('div');
    card.className = 'student-mon-card';

    const title = document.createElement('strong');
    title.className = 'student-mon-title';
    title.textContent = TEXT.title;

    const desc = document.createElement('p');
    desc.className = 'student-mon-desc';
    desc.textContent = TEXT.desc;

    allowBtnEl = document.createElement('button');
    allowBtnEl.type = 'button';
    allowBtnEl.className = 'student-mon-allow';
    allowBtnEl.textContent = TEXT.allowBtn;
    allowBtnEl.addEventListener('click', () => {
     startCapture();
    });

    const note = document.createElement('p');
    note.className = 'student-mon-note';
    note.textContent = TEXT.note;

    hintEl = document.createElement('p');
    hintEl.className = 'student-mon-hint';
    hintEl.hidden = true;

    card.appendChild(title);
    card.appendChild(desc);
    card.appendChild(allowBtnEl);
    card.appendChild(note);
    card.appendChild(hintEl);
    promptEl.appendChild(card);
    host.appendChild(promptEl);
   }

   if (!chipEl) {
    chipEl = document.createElement('div');
    chipEl.className = 'student-mon-chip';
    chipEl.setAttribute('aria-live', 'polite');
    chipEl.hidden = true;

    const dot = document.createElement('span');
    dot.className = 'student-mon-dot';
    dot.setAttribute('aria-hidden', 'true');

    const text = document.createElement('span');
    text.textContent = TEXT.liveChip;

    chipEl.appendChild(dot);
    chipEl.appendChild(text);
    host.appendChild(chipEl);
   }
  }

  function showPrompt(hintText) {
   if (destroyed) return;
   ensureDom();
   if (allowBtnEl) {
    allowBtnEl.disabled = false;
    allowBtnEl.textContent = TEXT.allowBtn;
   }
   if (hintEl) {
    if (hintText) {
     hintEl.textContent = hintText;
     hintEl.hidden = false;
    } else {
     hintEl.textContent = '';
     hintEl.hidden = true;
    }
   }
   if (promptEl) {
    promptEl.hidden = false;
   }
  }

  function hidePrompt() {
   if (promptEl) promptEl.hidden = true;
   if (allowBtnEl) {
    allowBtnEl.disabled = false;
    allowBtnEl.textContent = TEXT.allowBtn;
   }
   if (hintEl) {
    hintEl.textContent = '';
    hintEl.hidden = true;
   }
  }

  function showChip() {
   if (destroyed) return;
   ensureDom();
   if (chipEl) chipEl.hidden = false;
  }

  function hideChip() {
   if (chipEl) chipEl.hidden = true;
  }

  function clearTimers() {
   if (timer !== null) {
    clearInterval(timer);
    timer = null;
   }
   if (initialTimer !== null) {
    clearTimeout(initialTimer);
    initialTimer = null;
   }
  }

  function detachEndedListener() {
   if (endedTrack && endedHandler && typeof endedTrack.removeEventListener === 'function') {
    try {
     endedTrack.removeEventListener('ended', endedHandler);
    } catch {}
   }
   endedTrack = null;
   endedHandler = null;
  }

  function captureAndSend() {
   if (!capturing || destroyed || !videoEl || !canvasEl || !ctx) return;
   const vw = Number(videoEl.videoWidth) || 0;
   const vh = Number(videoEl.videoHeight) || 0;
   if (vw <= 0 || vh <= 0) return;

   const { dw, dh } = computeFitSize(vw, vh);
   if (canvasEl.width !== dw) canvasEl.width = dw;
   if (canvasEl.height !== dh) canvasEl.height = dh;

   try {
    ctx.drawImage(videoEl, 0, 0, dw, dh);
   } catch {
    return;
   }

   const now = Date.now();
   const sig = computeFrameSignature(ctx, dw, dh);
   if (sig && sig === lastSig && now - lastSentAt < DUPLICATE_MAX_AGE_MS) {
    return;
   }

   let thumb = '';
   try {
    thumb = canvasEl.toDataURL('image/jpeg', QUALITY);
    if (thumb && thumb.length > MAX_BYTES) {
     thumb = canvasEl.toDataURL('image/jpeg', FALLBACK_QUALITY);
    }
   } catch {
    return;
   }
   if (!thumb) return;

   lastSig = sig;
   lastSentAt = now;
   emitFrame({
    thumb,
    w: dw,
    h: dh,
    seq: ++seq,
    at: lastSentAt
   });
  }

  function stopCapture(notifyStopped) {
   clearTimers();
   detachEndedListener();

   const activeStream = stream;
   stream = null;
   stopStreamTracks(activeStream);

   if (videoEl) {
    try {
     if (typeof videoEl.pause === 'function') videoEl.pause();
    } catch {}
    videoEl.srcObject = null;
   }

   capturing = false;
   lastSig = '';
   lastSentAt = 0;
   hideChip();

   if (notifyStopped) {
    emitFrame({
     stopped: true,
     seq: ++seq,
     at: Date.now()
    });
   }
  }

  async function startCapture() {
   if (destroyed || capturing || starting) return;

   if (!supported()) {
    reportedUnsupported = true;
    hideChip();
    emitFrame({
     unsupported: true,
     seq: ++seq,
     at: Date.now()
    });
    if (wanted) {
     showPrompt(window.isSecureContext === false ? TEXT.insecureHint : TEXT.unsupportedHint);
    } else {
     hidePrompt();
    }
    return;
   }

   ensureDom();
   starting = true;
   if (allowBtnEl) {
    allowBtnEl.disabled = true;
    allowBtnEl.textContent = TEXT.openingBtn;
   }
   if (hintEl) {
    hintEl.textContent = '';
    hintEl.hidden = true;
   }

   let mediaStream = null;
   try {
    try {
     mediaStream = await navigator.mediaDevices.getDisplayMedia(DISPLAY_CONSTRAINTS);
    } catch (firstErr) {
     if (isUserCancelError(firstErr)) throw firstErr;
     const name = firstErr && typeof firstErr.name === 'string' ? firstErr.name : '';
     if (firstErr instanceof TypeError || name === 'OverconstrainedError') {
      mediaStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
     } else {
      throw firstErr;
     }
    }
   } catch (err) {
    starting = false;
    if (destroyed) return;

    if (isUnsupportedError(err)) {
     reportedUnsupported = true;
     emitFrame({
      unsupported: true,
      seq: ++seq,
      at: Date.now()
     });
     if (wanted) {
      showPrompt(window.isSecureContext === false ? TEXT.insecureHint : TEXT.unsupportedHint);
     } else {
      hidePrompt();
     }
     return;
    }

    if (isUserCancelError(err)) {
     if (wanted) {
      showPrompt(TEXT.cancelHint);
     } else {
      hidePrompt();
     }
     return;
    }

    if (wanted) {
     showPrompt(TEXT.retryHint);
    } else {
     hidePrompt();
    }
    return;
   }

   starting = false;

   if (destroyed || !wanted) {
    stopStreamTracks(mediaStream);
    return;
   }

   stream = mediaStream;
   capturing = true;
   lastSig = '';
   lastSentAt = 0;
   hidePrompt();
   showChip();

   const videoTrack = typeof stream.getVideoTracks === 'function'
    ? stream.getVideoTracks()[0]
    : null;

   const activeStream = stream;
   if (videoTrack && typeof videoTrack.addEventListener === 'function') {
    endedTrack = videoTrack;
    endedHandler = () => {
     if (stream !== activeStream) return;
     stopCapture(true);
     if (wanted && !destroyed) {
      showPrompt();
     }
    };
    videoTrack.addEventListener('ended', endedHandler);
   }

   if (videoEl) {
    videoEl.srcObject = stream;
    if (typeof videoEl.play === 'function') {
     try {
      const playPromise = videoEl.play();
      if (playPromise && typeof playPromise.then === 'function') {
       await playPromise.catch(() => {});
      }
     } catch {}
    }
   }

   if (!capturing || destroyed || stream !== activeStream) {
    return;
   }

   if (videoTrack && videoTrack.readyState === 'ended') {
    stopCapture(true);
    if (wanted && !destroyed) {
     showPrompt();
    }
    return;
   }

   clearTimers();
   timer = setInterval(captureAndSend, CAPTURE_INTERVAL_MS);
   initialTimer = setTimeout(() => {
    initialTimer = null;
    captureAndSend();
   }, FIRST_CAPTURE_DELAY_MS);
  }

  function setWanted(nextWanted) {
   if (destroyed) return;
   wanted = !!nextWanted;

   if (!wanted) {
    reportedUnsupported = false;
    stopCapture(false);
    hidePrompt();
    hideChip();
    return;
   }

   if (capturing) {
    hidePrompt();
    showChip();
    return;
   }

   if (!supported()) {
    hideChip();
    if (!reportedUnsupported) {
     reportedUnsupported = true;
     emitFrame({
      unsupported: true,
      seq: ++seq,
      at: Date.now()
     });
    }
    showPrompt(window.isSecureContext === false ? TEXT.insecureHint : TEXT.unsupportedHint);
    return;
   }

   if (reportedUnsupported) {
    hideChip();
    showPrompt(window.isSecureContext === false ? TEXT.insecureHint : TEXT.unsupportedHint);
    return;
   }

   ensureDom();
   if (starting) {
    if (promptEl) promptEl.hidden = false;
    return;
   }

   if (promptEl && !promptEl.hidden) {
    return;
   }

   showPrompt();
  }

  const onFocusCheck = () => {
   if (destroyed || !wanted || capturing || starting) return;
   if (promptEl && promptEl.hidden) showPrompt(TEXT.cancelHint);
  };
  if (typeof window !== 'undefined') {
   window.addEventListener('focus', onFocusCheck);
   document.addEventListener('visibilitychange', onFocusCheck);
  }

  function destroy() {
   if (destroyed) return;
   destroyed = true;
   wanted = false;
   starting = false;
   if (typeof window !== 'undefined') {
    window.removeEventListener('focus', onFocusCheck);
    document.removeEventListener('visibilitychange', onFocusCheck);
   }
   stopCapture(false);

   if (promptEl) promptEl.remove();
   if (chipEl) chipEl.remove();
   if (videoEl) videoEl.remove();

   promptEl = null;
   allowBtnEl = null;
   hintEl = null;
   chipEl = null;
   videoEl = null;
   canvasEl = null;
   ctx = null;
  }

  ensureDom();

  return {
   setWanted,
   startCapture,
   stopCapture,
   destroy,
   isCapturing: () => capturing,
   isWanted: () => wanted
  };
 }

 /* =========================================================
    2. Teacher Enlarged Live Preview Modal
    ========================================================= */
 function openTeacherPreview(opts) {
  if (typeof document === 'undefined') return null;

  if (typeof activePreviewClose === 'function') {
   try {
    activePreviewClose();
   } catch {}
  }

  const safeLabel = opts?.label != null && String(opts.label).trim()
   ? String(opts.label).trim()
   : 'Học viên';
  const getFrame = typeof opts?.getFrame === 'function' ? opts.getFrame : () => null;
  const onStop = typeof opts?.onStop === 'function' ? opts.onStop : null;

  const prevFocus = document.activeElement;
  let closed = false;
  let refreshTimer = null;
  let lastSeq = null;
  let lastThumb = '';

  const backdrop = document.createElement('div');
  backdrop.className = 'mon-preview-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');
  backdrop.setAttribute('aria-label', `Màn hình ${safeLabel}`);

  const modal = document.createElement('div');
  modal.className = 'mon-preview-modal';
  modal.tabIndex = -1;

  const head = document.createElement('div');
  head.className = 'mon-preview-head';

  const titleWrap = document.createElement('div');
  titleWrap.className = 'mon-preview-title';

  const dotEl = document.createElement('span');
  dotEl.className = 'mon-preview-dot';
  dotEl.setAttribute('aria-hidden', 'true');

  const titleText = document.createElement('span');
  titleText.textContent = `Màn hình ${safeLabel} · Trực tiếp (1.5 FPS)`;

  titleWrap.appendChild(dotEl);
  titleWrap.appendChild(titleText);

  const actions = document.createElement('div');
  actions.className = 'mon-preview-actions';

  const stopBtn = document.createElement('button');
  stopBtn.type = 'button';
  stopBtn.className = 'mon-preview-stop';
  stopBtn.textContent = TEXT.previewStop;

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'mon-preview-close';
  closeBtn.textContent = TEXT.previewClose;

  actions.appendChild(stopBtn);
  actions.appendChild(closeBtn);
  head.appendChild(titleWrap);
  head.appendChild(actions);

  const body = document.createElement('div');
  body.className = 'mon-preview-body';

  const imgEl = document.createElement('img');
  imgEl.className = 'mon-preview-img';
  imgEl.alt = `Màn hình ${safeLabel}`;
  imgEl.hidden = true;

  const statusEl = document.createElement('p');
  statusEl.className = 'mon-preview-status';
  statusEl.textContent = TEXT.previewWaiting;

  body.appendChild(imgEl);
  body.appendChild(statusEl);

  modal.appendChild(head);
  modal.appendChild(body);
  backdrop.appendChild(modal);

  function syncFrame() {
   if (closed) return;
   let frame = null;
   try {
    frame = getFrame();
   } catch {
    return;
   }

   if (!frame) {
    if (lastSeq === null && !lastThumb) {
     imgEl.hidden = true;
     statusEl.hidden = false;
     statusEl.textContent = TEXT.previewWaiting;
     dotEl.classList.add('is-waiting');
    }
    return;
   }

   if (frame.unsupported) {
    imgEl.hidden = true;
    statusEl.hidden = false;
    statusEl.textContent = TEXT.previewUnsupported;
    dotEl.classList.add('is-waiting');
    return;
   }

   if (frame.stopped) {
    statusEl.hidden = false;
    statusEl.textContent = TEXT.previewStopped;
    dotEl.classList.add('is-waiting');
    if (!lastThumb) {
     imgEl.hidden = true;
    }
    return;
   }

   if (frame.thumb) {
    const hasSeq = frame.seq !== undefined && frame.seq !== null;
    const changed = hasSeq ? frame.seq !== lastSeq : frame.thumb !== lastThumb;
    if (changed) {
     imgEl.src = frame.thumb;
     if (hasSeq) lastSeq = frame.seq;
     lastThumb = frame.thumb;
    }
    imgEl.hidden = false;
    statusEl.hidden = true;
    dotEl.classList.remove('is-waiting');
    return;
   }

   if (lastSeq === null && !lastThumb) {
    imgEl.hidden = true;
    statusEl.hidden = false;
    statusEl.textContent = TEXT.previewWaiting;
    dotEl.classList.add('is-waiting');
   }
  }

  function onKeyDown(e) {
   if (e && e.key === 'Escape') {
    if (typeof e.preventDefault === 'function') e.preventDefault();
    close();
   }
  }

  function close() {
   if (closed) return;
   closed = true;
   if (refreshTimer !== null) {
    clearInterval(refreshTimer);
    refreshTimer = null;
   }
   if (typeof document.removeEventListener === 'function') {
    document.removeEventListener('keydown', onKeyDown);
   }
   backdrop.remove();
   if (activePreviewClose === close) {
    activePreviewClose = null;
   }
   if (prevFocus && prevFocus.isConnected && typeof prevFocus.focus === 'function') {
    try {
     prevFocus.focus();
    } catch {}
   }
  }

  backdrop.addEventListener('click', (e) => {
   if (e.target === backdrop) {
    close();
   }
  });

  closeBtn.addEventListener('click', () => {
   close();
  });

  stopBtn.addEventListener('click', () => {
   close();
   if (onStop) {
    try {
     onStop();
    } catch {}
   }
  });

  if (typeof document.addEventListener === 'function') {
   document.addEventListener('keydown', onKeyDown);
  }

  const host = document.body || document.documentElement;
  if (host) {
   host.appendChild(backdrop);
  }

  activePreviewClose = close;
  syncFrame();
  refreshTimer = setInterval(syncFrame, PREVIEW_REFRESH_MS);

  if (typeof modal.focus === 'function') {
   try {
    modal.focus();
   } catch {}
  }

  return {
   close,
   refresh: syncFrame,
   element: backdrop
  };
 }

 if (typeof window !== 'undefined') {
  window.brainStudentMonitor = {
   supported,
   createStudentSender,
   openTeacherPreview
  };
 }
})();
