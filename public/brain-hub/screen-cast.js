/* Brain Hub WebRTC LAN Teacher Screen Broadcast (window.brainScreenCast) */
(function () {
 'use strict';

 const ICE_CONFIG = {
  iceServers: [
   { urls: 'stun:stun.l.google.com:19302' },
   { urls: 'stun:stun1.l.google.com:19302' }
  ]
 };

 const DISPLAY_CONSTRAINTS = {
  video: {
   width: { ideal: 1920, max: 1920 },
   height: { ideal: 1080, max: 1080 },
   frameRate: { ideal: 15, max: 24 }
  },
  audio: false
 };

 const UNSUPPORTED_MSG = 'Trình duyệt này không hỗ trợ chia sẻ màn hình. Hãy dùng Chrome hoặc Edge trên máy tính.';
 const POLL_INTERVAL_MS = 400;
 const ERROR_BACKOFF_MS = 1500;
 const SYNC_PEERS_MS = 2000;
 const RETRY_DELAY_MS = 2000;
 const BADGE_FADE_MS = 3000;
 const STARTUP_INACTIVE_GRACE = 6;
 const MAX_ICE_BATCH = 32;

 function supported() {
  return typeof window !== 'undefined' && typeof window.RTCPeerConnection === 'function';
 }

 function canShareScreen() {
  return supported()
   && typeof navigator !== 'undefined'
   && typeof navigator.mediaDevices?.getDisplayMedia === 'function';
 }

 function callApi(data) {
  if (typeof window !== 'undefined' && typeof window.api === 'function') {
   return window.api(data);
  }
  if (typeof api === 'function') {
   return api(data);
  }
  return Promise.reject(new Error('api helper unavailable'));
 }

 function isFatalAuthError(err) {
  if (!err) return false;
  if (err.status === 410 || err.status === 403) return true;
  const msg = String(err.message || '');
  return /hết hạn|không có quyền|410|403/.test(msg);
 }

 function isUserCancelError(err) {
  const name = err?.name || '';
  return name === 'NotAllowedError' || name === 'AbortError';
 }

 function parseJson(raw) {
  if (!raw || typeof raw !== 'string') return null;
  try {
   return JSON.parse(raw);
  } catch {
   return null;
  }
 }

 function serializeDesc(desc) {
  if (!desc) return '';
  try {
   return JSON.stringify({ type: desc.type, sdp: desc.sdp });
  } catch {
   return '';
  }
 }

 function serializeCandidate(candidate) {
  if (!candidate) return '';
  try {
   if (typeof candidate.toJSON === 'function') {
    return JSON.stringify(candidate.toJSON());
   }
   return JSON.stringify({
    candidate: candidate.candidate,
    sdpMid: candidate.sdpMid,
    sdpMLineIndex: candidate.sdpMLineIndex
   });
  } catch {
   return '';
  }
 }

 function isPcConnected(pc) {
  if (!pc) return false;
  return pc.connectionState === 'connected'
   || pc.iceConnectionState === 'connected'
   || pc.iceConnectionState === 'completed';
 }

 function isPcFailed(pc) {
  if (!pc) return false;
  return pc.connectionState === 'failed'
   || pc.iceConnectionState === 'failed';
 }

 function isPcDisconnected(pc) {
  if (!pc) return false;
  return pc.connectionState === 'disconnected'
   || pc.iceConnectionState === 'disconnected';
 }

 function calcMaxBitrate(peerCount) {
  if (peerCount <= 4) return 1200000;
  if (peerCount <= 8) return 700000;
  return 450000;
 }

 async function tuneSender(sender, peerCount) {
  if (!sender || typeof sender.getParameters !== 'function' || typeof sender.setParameters !== 'function') {
   return;
  }
  const bitrate = calcMaxBitrate(Math.max(1, peerCount || 1));
  try {
   const params = sender.getParameters() || {};
   if (!Array.isArray(params.encodings) || !params.encodings.length) {
    params.encodings = [{}];
   }
   params.encodings[0].maxBitrate = bitrate;
   params.degradationPreference = 'maintain-resolution';
   await sender.setParameters(params);
  } catch {
   try {
    const params = sender.getParameters() || {};
    if (!Array.isArray(params.encodings) || !params.encodings.length) {
     params.encodings = [{}];
    }
    params.encodings[0].maxBitrate = bitrate;
    await sender.setParameters(params);
   } catch {}
  }
 }

 async function addRemoteIce(pc, seenSet, list) {
  if (!pc || !Array.isArray(list)) return;
  for (const raw of list) {
   if (typeof raw !== 'string' || !raw || seenSet.has(raw)) continue;
   seenSet.add(raw);
   const candidate = parseJson(raw);
   if (!candidate) continue;
   try {
    await pc.addIceCandidate(candidate);
   } catch {}
  }
 }

 function stopStreamTracks(mediaStream) {
  if (!mediaStream || typeof mediaStream.getTracks !== 'function') return;
  for (const track of mediaStream.getTracks()) {
   try {
    track.stop();
   } catch {}
  }
 }

 /* =========================================================
    1. Teacher Screen Broadcaster
    ========================================================= */
 function createTeacherBroadcaster(opts) {
  const getBays = typeof opts?.getBays === 'function' ? opts.getBays : () => [];
  const onStateChange = typeof opts?.onStateChange === 'function' ? opts.onStateChange : null;

  let active = false;
  let starting = false;
  let switching = false;
  let sessionId = 0;
  let stream = null;
  let currentTrack = null;
  let trackEndedHandler = null;
  let scopedBays = null; // null => all paired/auth bays
  let syncTimer = null;
  let lastBitrateTier = 0;

  // Map<bay, PeerEntry>
  const peers = new Map();

  // Floating Teacher Broadcast Dock refs
  let dockEl = null;
  let dockCountEl = null;
  let dockPreviewVideo = null;
  let dockToggleBtn = null;
  let dockSwitchBtn = null;
  let dockCollapsed = false;
  let dockResizeHandler = null;
  let dockDragCleanup = null;

  function getTargetBays() {
   const all = getBays();
   if (!Array.isArray(all)) return [];
   return all.filter(b => b && b.auth && !b.removing && (!scopedBays || scopedBays.has(b)));
  }

  function isTargeted(b) {
   if (!active || !b || !b.auth || b.removing) return false;
   return !scopedBays || scopedBays.has(b);
  }

  function getBayState(b) {
   const entry = peers.get(b);
   return entry ? entry.state : null;
  }

  function getStats() {
   if (!active) {
    return {
     active: false,
     watchingCount: 0,
     totalTargets: 0,
     isTargeted,
     getBayState
    };
   }
   const targets = getTargetBays();
   let watchingCount = 0;
   for (const b of targets) {
    if (peers.get(b)?.state === 'watching') watchingCount += 1;
   }
   return {
    active: true,
    watchingCount,
    totalTargets: targets.length,
    isTargeted,
    getBayState
   };
  }

  function updateDockStats() {
   if (!dockCountEl) return;
   const stats = getStats();
   dockCountEl.textContent = `${stats.watchingCount}/${stats.totalTargets} máy đang xem`;
  }

  function emitStateChange() {
   updateDockStats();
   try {
    onStateChange?.();
   } catch {}
  }

  function detachTrackEnded() {
   if (currentTrack && trackEndedHandler) {
    try {
     currentTrack.removeEventListener('ended', trackEndedHandler);
    } catch {}
   }
   trackEndedHandler = null;
  }

  function attachTrackEnded(track) {
   detachTrackEnded();
   if (!track) return;
   trackEndedHandler = () => {
    if (active && currentTrack === track) {
     stop();
    }
   };
   try {
    track.addEventListener('ended', trackEndedHandler);
   } catch {}
  }

  function clampDockToViewport() {
   if (!dockEl || typeof window === 'undefined') return;
   if (!dockEl.dataset.dragged) return;
   const rect = dockEl.getBoundingClientRect();
   const margin = 8;
   const maxLeft = Math.max(margin, window.innerWidth - rect.width - margin);
   const maxTop = Math.max(margin, window.innerHeight - rect.height - margin);
   const left = Math.min(Math.max(margin, rect.left), maxLeft);
   const top = Math.min(Math.max(margin, rect.top), maxTop);
   dockEl.style.left = left + 'px';
   dockEl.style.top = top + 'px';
   dockEl.style.right = 'auto';
   dockEl.style.bottom = 'auto';
  }

  function unmountDock() {
   if (dockDragCleanup) {
    dockDragCleanup();
    dockDragCleanup = null;
   }
   if (dockResizeHandler && typeof window !== 'undefined') {
    window.removeEventListener('resize', dockResizeHandler);
    dockResizeHandler = null;
   }
   if (dockPreviewVideo) {
    try {
     dockPreviewVideo.pause();
    } catch {}
    dockPreviewVideo.srcObject = null;
   }
   if (dockEl) {
    dockEl.remove();
   }
   dockEl = null;
   dockCountEl = null;
   dockPreviewVideo = null;
   dockToggleBtn = null;
   dockSwitchBtn = null;
   dockCollapsed = false;
  }

  function mountDock() {
   if (typeof document === 'undefined' || !document.body) return;
   unmountDock();

   const dock = document.createElement('div');
   dock.className = 'screen-cast-dock';
   dock.setAttribute('role', 'region');
   dock.setAttribute('aria-label', 'Bảng điều khiển chiếu màn hình');

   const head = document.createElement('div');
   head.className = 'screen-cast-dock-head';

   const info = document.createElement('div');
   info.className = 'screen-cast-dock-info';

   const titleWrap = document.createElement('div');
   titleWrap.className = 'screen-cast-dock-title-wrap';

   const dot = document.createElement('span');
   dot.className = 'screen-cast-live-dot';
   dot.setAttribute('aria-hidden', 'true');

   const title = document.createElement('strong');
   title.className = 'screen-cast-dock-title';
   title.textContent = 'Đang chiếu màn hình';

   titleWrap.append(dot, title);

   const count = document.createElement('span');
   count.className = 'screen-cast-dock-count';
   count.textContent = '0/0 máy đang xem';

   info.append(titleWrap, count);

   const toggleBtn = document.createElement('button');
   toggleBtn.type = 'button';
   toggleBtn.className = 'screen-cast-dock-toggle';
   toggleBtn.textContent = '—';
   toggleBtn.title = 'Thu gọn';
   toggleBtn.setAttribute('aria-label', 'Thu gọn bảng chiếu màn hình');
   toggleBtn.setAttribute('aria-expanded', 'true');

   head.append(info, toggleBtn);

   const body = document.createElement('div');
   body.className = 'screen-cast-dock-body';

   const previewWrap = document.createElement('div');
   previewWrap.className = 'screen-cast-preview';

   const video = document.createElement('video');
   video.className = 'screen-cast-preview-video';
   video.autoplay = true;
   video.playsInline = true;
   video.muted = true;
   video.setAttribute('autoplay', '');
   video.setAttribute('playsinline', '');
   video.setAttribute('muted', '');
   video.srcObject = stream;
   try {
    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === 'function') {
     playPromise.catch(() => {});
    }
   } catch {}

   previewWrap.append(video);

   const actions = document.createElement('div');
   actions.className = 'screen-cast-dock-actions';

   const switchBtn = document.createElement('button');
   switchBtn.type = 'button';
   switchBtn.className = 'screen-cast-btn screen-cast-btn-switch';
   switchBtn.textContent = '🔄 Đổi màn hình';
   switchBtn.onclick = () => {
    switchSource().catch(() => {});
   };

   const stopBtn = document.createElement('button');
   stopBtn.type = 'button';
   stopBtn.className = 'screen-cast-btn screen-cast-btn-stop';
   stopBtn.textContent = '⏹ Dừng chiếu';
   stopBtn.onclick = () => {
    stop();
   };

   actions.append(switchBtn, stopBtn);
   body.append(previewWrap, actions);
   dock.append(head, body);

   toggleBtn.onclick = () => {
    dockCollapsed = !dockCollapsed;
    dock.classList.toggle('is-collapsed', dockCollapsed);
    body.hidden = dockCollapsed;
    toggleBtn.textContent = dockCollapsed ? '▢' : '—';
    toggleBtn.title = dockCollapsed ? 'Mở rộng' : 'Thu gọn';
    toggleBtn.setAttribute('aria-label', dockCollapsed ? 'Mở rộng bảng chiếu màn hình' : 'Thu gọn bảng chiếu màn hình');
    toggleBtn.setAttribute('aria-expanded', String(!dockCollapsed));
    clampDockToViewport();
   };

   // Draggable dock via header
   let dragging = false;
   let pointerId = null;
   let startX = 0;
   let startY = 0;
   let origLeft = 0;
   let origTop = 0;
   let moved = false;

   const onPointerMove = e => {
    if (!dragging || e.pointerId !== pointerId) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (!moved && Math.abs(dx) < 4 && Math.abs(dy) < 4) return;
    moved = true;
    const rect = dock.getBoundingClientRect();
    const margin = 8;
    const maxLeft = Math.max(margin, window.innerWidth - rect.width - margin);
    const maxTop = Math.max(margin, window.innerHeight - rect.height - margin);
    const nextLeft = Math.min(Math.max(margin, origLeft + dx), maxLeft);
    const nextTop = Math.min(Math.max(margin, origTop + dy), maxTop);
    dock.dataset.dragged = '1';
    dock.style.left = nextLeft + 'px';
    dock.style.top = nextTop + 'px';
    dock.style.right = 'auto';
    dock.style.bottom = 'auto';
   };

   const endDrag = e => {
    if (!dragging || (e && e.pointerId !== pointerId)) return;
    dragging = false;
    pointerId = null;
    dock.classList.remove('is-dragging');
    try {
     if (e && typeof head.releasePointerCapture === 'function') {
      head.releasePointerCapture(e.pointerId);
     }
    } catch {}
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', endDrag);
    window.removeEventListener('pointercancel', endDrag);
   };

   const onPointerDown = e => {
    if (e.button !== undefined && e.button !== 0) return;
    if (e.target && typeof e.target.closest === 'function' && e.target.closest('button')) return;
    const rect = dock.getBoundingClientRect();
    dragging = true;
    moved = false;
    pointerId = e.pointerId;
    startX = e.clientX;
    startY = e.clientY;
    origLeft = rect.left;
    origTop = rect.top;
    dock.classList.add('is-dragging');
    try {
     if (typeof head.setPointerCapture === 'function') {
      head.setPointerCapture(e.pointerId);
     }
    } catch {}
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
   };

   head.addEventListener('pointerdown', onPointerDown);
   dockDragCleanup = () => {
    head.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', endDrag);
    window.removeEventListener('pointercancel', endDrag);
   };

   dockResizeHandler = () => clampDockToViewport();
   if (typeof window !== 'undefined') {
    window.addEventListener('resize', dockResizeHandler);
   }

   document.body.append(dock);
   dockEl = dock;
   dockCountEl = count;
   dockPreviewVideo = video;
   dockToggleBtn = toggleBtn;
   dockSwitchBtn = switchBtn;
   updateDockStats();
  }

  function closePeerEntry(entry) {
   if (!entry) return;
   entry.pcGen += 1;
   clearTimeout(entry.pollTimer);
   clearTimeout(entry.retryTimer);
   entry.pollTimer = null;
   entry.retryTimer = null;
   if (entry.pc) {
    try {
     entry.pc.onicecandidate = null;
     entry.pc.onconnectionstatechange = null;
     entry.pc.oniceconnectionstatechange = null;
     entry.pc.close();
    } catch {}
   }
   entry.pc = null;
   entry.sender = null;
   entry.localIce = [];
   entry.remoteIceSeen = new Set();
   entry.remoteSet = false;
   entry.offerSent = false;
  }

  function notifyBayScreenState(b, nextActive) {
   if (!b || !b.auth) return;
   const auth = b.auth;
   try {
    b.p2p?.send?.({ type: 'screen', active: !!nextActive });
   } catch {}
   callApi({ ...auth, action: 'screen', active: !!nextActive }).catch(() => {});
  }

  async function flushHost(entry, mySession, myGen) {
   if (!active || sessionId !== mySession || entry.pcGen !== myGen || !entry.pc) return;
   if (isPcConnected(entry.pc) && entry.localIce.length === 0) return;

   const batch = entry.localIce.slice(0, MAX_ICE_BATCH);
   const sendOffer = !entry.offerSent && !!entry.pc.localDescription;
   const body = {
    ...entry.auth,
    action: 'rtc_screen_host',
    reset: entry.needReset || undefined,
    offer: sendOffer ? serializeDesc(entry.pc.localDescription) : undefined,
    ice: batch.length ? batch : undefined
   };

   try {
    const res = await callApi(body);
    if (!active || sessionId !== mySession || entry.pcGen !== myGen || !entry.pc) return;

    if (batch.length) entry.localIce.splice(0, batch.length);
    if (sendOffer) entry.offerSent = true;
    entry.needReset = false;
    entry.failCount = 0;

    if (res?.answer && !entry.remoteSet) {
     const answerDesc = parseJson(res.answer);
     if (answerDesc) {
      await entry.pc.setRemoteDescription(answerDesc);
      if (!active || sessionId !== mySession || entry.pcGen !== myGen || !entry.pc) return;
      entry.remoteSet = true;
     }
    }

    if (entry.remoteSet && Array.isArray(res?.ice)) {
     await addRemoteIce(entry.pc, entry.remoteIceSeen, res.ice);
     if (!active || sessionId !== mySession || entry.pcGen !== myGen || !entry.pc) return;
    }
   } catch (err) {
    if (!active || sessionId !== mySession || entry.pcGen !== myGen) return;
    if (isFatalAuthError(err)) {
     closePeerEntry(entry);
     if (entry.state !== 'error') {
      entry.state = 'error';
      emitStateChange();
     }
     return;
    }
    entry.failCount += 1;
   }

   if (!active || sessionId !== mySession || entry.pcGen !== myGen || !entry.pc) return;
   if (isPcConnected(entry.pc) && entry.localIce.length === 0) return;

   const delay = entry.failCount > 0 ? ERROR_BACKOFF_MS : POLL_INTERVAL_MS;
   clearTimeout(entry.pollTimer);
   entry.pollTimer = setTimeout(() => {
    flushHost(entry, mySession, myGen);
   }, delay);
  }

  async function startPeerConnection(entry, reset, peerCount) {
   if (!active || !stream || !currentTrack || !entry?.bay?.auth) return;
   closePeerEntry(entry);

   const mySession = sessionId;
   const myGen = entry.pcGen;
   entry.auth = entry.bay.auth;
   entry.needReset = !!reset;
   entry.failCount = 0;
   entry.state = 'connecting';
   emitStateChange();

   notifyBayScreenState(entry.bay, true);

   let pc;
   try {
    pc = new window.RTCPeerConnection(ICE_CONFIG);
   } catch {
    entry.state = 'error';
    emitStateChange();
    return;
   }
   entry.pc = pc;

   try {
    entry.sender = pc.addTrack(currentTrack, stream);
   } catch {
    closePeerEntry(entry);
    entry.state = 'error';
    emitStateChange();
    return;
   }

   pc.onicecandidate = e => {
    if (!active || sessionId !== mySession || entry.pcGen !== myGen || !e.candidate) return;
    const serialized = serializeCandidate(e.candidate);
    if (serialized) entry.localIce.push(serialized);
   };

   const handleStateChange = () => {
    if (!active || sessionId !== mySession || entry.pcGen !== myGen || entry.pc !== pc) return;

    if (isPcConnected(pc)) {
     if (entry.retryTimer) {
      clearTimeout(entry.retryTimer);
      entry.retryTimer = null;
     }
     entry.retries = 0;
     if (entry.localIce.length === 0 && entry.pollTimer) {
      clearTimeout(entry.pollTimer);
      entry.pollTimer = null;
     }
     tuneSender(entry.sender, Math.max(1, peers.size));
     if (entry.state !== 'watching') {
      entry.state = 'watching';
      emitStateChange();
     }
     return;
    }

    if (isPcFailed(pc) || isPcDisconnected(pc)) {
     if (entry.state !== 'error') {
      entry.state = 'error';
      emitStateChange();
     }
     if (!entry.retryTimer && entry.retries < 1 && active) {
      entry.retryTimer = setTimeout(() => {
       entry.retryTimer = null;
       if (!active || sessionId !== mySession || entry.pcGen !== myGen) return;
       if (isPcConnected(entry.pc)) return;
       if (entry.bay.removing || !entry.bay.auth || entry.bay.auth.key !== entry.auth.key) return;
       entry.retries += 1;
       startPeerConnection(entry, true, Math.max(1, peers.size));
      }, RETRY_DELAY_MS);
     }
    }
   };

   pc.onconnectionstatechange = handleStateChange;
   pc.oniceconnectionstatechange = handleStateChange;

   try {
    const offer = await pc.createOffer();
    if (!active || sessionId !== mySession || entry.pcGen !== myGen || entry.pc !== pc) return;
    await pc.setLocalDescription(offer);
    if (!active || sessionId !== mySession || entry.pcGen !== myGen || entry.pc !== pc) return;
    await tuneSender(entry.sender, Math.max(1, peerCount || peers.size));
    if (!active || sessionId !== mySession || entry.pcGen !== myGen || entry.pc !== pc) return;
    flushHost(entry, mySession, myGen);
   } catch {
    if (!active || sessionId !== mySession || entry.pcGen !== myGen) return;
    closePeerEntry(entry);
    entry.state = 'error';
    emitStateChange();
   }
  }

  function ensurePeer(b, peerCount) {
   if (!active || !b || !b.auth || b.removing) return;
   const existing = peers.get(b);
   if (existing && existing.auth?.key === b.auth.key) {
    return;
   }
   if (existing) {
    closePeerEntry(existing);
    peers.delete(b);
   }
   const entry = {
    bay: b,
    auth: b.auth,
    pc: null,
    sender: null,
    pcGen: 0,
    pollTimer: null,
    retryTimer: null,
    retries: 0,
    localIce: [],
    remoteIceSeen: new Set(),
    remoteSet: false,
    offerSent: false,
    needReset: true,
    failCount: 0,
    state: 'connecting'
   };
   peers.set(b, entry);
   startPeerConnection(entry, true, peerCount);
  }

  function syncPeers() {
   if (!active || !stream || !currentTrack) return;
   const targets = getTargetBays();
   const targetSet = new Set(targets);
   let changed = false;

   for (const [bay, entry] of peers.entries()) {
    if (!targetSet.has(bay) || bay.auth?.key !== entry.auth?.key) {
     closePeerEntry(entry);
     peers.delete(bay);
     changed = true;
    }
   }

   for (const b of targets) {
    const had = peers.has(b);
    ensurePeer(b, targets.length);
    if (!had) changed = true;
   }

   const bitrateTier = calcMaxBitrate(Math.max(1, targets.length));
   if (bitrateTier !== lastBitrateTier) {
    lastBitrateTier = bitrateTier;
    for (const entry of peers.values()) {
     if (entry.sender) {
      tuneSender(entry.sender, Math.max(1, targets.length));
     }
    }
   }

   if (changed) {
    emitStateChange();
   } else {
    updateDockStats();
   }
  }

  async function start(targetBays) {
   if (!canShareScreen()) {
    if (typeof window !== 'undefined' && typeof window.alert === 'function') {
     window.alert(UNSUPPORTED_MSG);
    }
    throw new Error(UNSUPPORTED_MSG);
   }
   if (starting) return false;
   starting = true;

   let nextStream;
   try {
    nextStream = await navigator.mediaDevices.getDisplayMedia(DISPLAY_CONSTRAINTS);
   } catch (err) {
    starting = false;
    if (isUserCancelError(err)) {
     return false;
    }
    throw err;
   }

   const videoTrack = nextStream?.getVideoTracks?.()[0] || null;
   if (!videoTrack) {
    stopStreamTracks(nextStream);
    starting = false;
    return false;
   }

   if (active) {
    stop();
   }

   try {
    videoTrack.contentHint = 'detail';
   } catch {}

   sessionId += 1;
   active = true;
   stream = nextStream;
   currentTrack = videoTrack;
   scopedBays = Array.isArray(targetBays) && targetBays.length ? new Set(targetBays) : null;
   lastBitrateTier = 0;
   starting = false;

   attachTrackEnded(videoTrack);
   mountDock();
   syncPeers();

   clearInterval(syncTimer);
   syncTimer = setInterval(syncPeers, SYNC_PEERS_MS);
   emitStateChange();
   return true;
  }

  async function switchSource() {
   if (!active || switching || !canShareScreen()) return false;
   switching = true;
   if (dockSwitchBtn) dockSwitchBtn.disabled = true;

   const mySession = sessionId;
   let nextStream;
   try {
    nextStream = await navigator.mediaDevices.getDisplayMedia(DISPLAY_CONSTRAINTS);
   } catch (err) {
    switching = false;
    if (dockSwitchBtn) dockSwitchBtn.disabled = false;
    if (isUserCancelError(err)) {
     return false;
    }
    return false;
   }

   const newTrack = nextStream?.getVideoTracks?.()[0] || null;
   if (!active || sessionId !== mySession || !newTrack) {
    stopStreamTracks(nextStream);
    switching = false;
    if (dockSwitchBtn) dockSwitchBtn.disabled = false;
    return false;
   }

   try {
    newTrack.contentHint = 'detail';
   } catch {}

   const oldStream = stream;
   detachTrackEnded();
   stream = nextStream;
   currentTrack = newTrack;
   attachTrackEnded(newTrack);

   if (dockPreviewVideo) {
    dockPreviewVideo.srcObject = stream;
    try {
     const p = dockPreviewVideo.play();
     if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {}
   }

   const peerCount = Math.max(1, peers.size);
   const swaps = [];
   for (const entry of peers.values()) {
    if (entry.sender && typeof entry.sender.replaceTrack === 'function') {
     swaps.push(
      entry.sender.replaceTrack(newTrack)
       .then(() => tuneSender(entry.sender, peerCount))
       .catch(() => {
        if (active && sessionId === mySession) {
         startPeerConnection(entry, true, peerCount);
        }
       })
     );
    } else if (entry.bay?.auth && !entry.bay.removing) {
     startPeerConnection(entry, true, peerCount);
    }
   }

   await Promise.all(swaps);
   stopStreamTracks(oldStream);

   switching = false;
   if (dockSwitchBtn) dockSwitchBtn.disabled = false;
   emitStateChange();
   return true;
  }

  function stop() {
   const wasAnythingActive = active || !!stream || !!dockEl || peers.size > 0;
   if (!wasAnythingActive) return;

   sessionId += 1;
   active = false;
   starting = false;
   switching = false;

   clearInterval(syncTimer);
   syncTimer = null;

   const notifySet = new Set();
   for (const b of peers.keys()) notifySet.add(b);
   for (const b of getTargetBays()) notifySet.add(b);

   for (const entry of peers.values()) {
    closePeerEntry(entry);
   }
   peers.clear();

   detachTrackEnded();
   stopStreamTracks(stream);
   stream = null;
   currentTrack = null;
   scopedBays = null;
   lastBitrateTier = 0;

   unmountDock();

   for (const b of notifySet) {
    notifyBayScreenState(b, false);
   }

   try {
    onStateChange?.();
   } catch {}
  }

  return {
   start,
   stop,
   switchSource,
   syncPeers,
   isActive: () => active,
   getStats
  };
 }

 /* =========================================================
    2. Student Screen Receiver
    ========================================================= */
 function createStudentReceiver(opts) {
  const auth = opts?.auth ? { ...opts.auth } : {};
  const onActiveChange = typeof opts?.onActiveChange === 'function' ? opts.onActiveChange : null;

  let active = false;
  let destroyed = false;
  let gen = 0;
  let pc = null;
  let pollTimer = null;
  let badgeTimer = null;
  let localIce = [];
  let remoteIceSeen = new Set();
  let remoteSet = false;
  let answerSent = false;
  let epoch = 0;
  let failCount = 0;
  let seenServerActive = false;
  let inactiveStrikes = 0;

  let stageEl = null;
  let videoEl = null;
  let badgeEl = null;
  let loadingEl = null;
  let playBtnEl = null;

  function cleanupPc() {
   clearTimeout(pollTimer);
   pollTimer = null;
   if (pc) {
    try {
     pc.onicecandidate = null;
     pc.ontrack = null;
     pc.onconnectionstatechange = null;
     pc.oniceconnectionstatechange = null;
     pc.close();
    } catch {}
   }
   pc = null;
   localIce = [];
   remoteIceSeen = new Set();
   remoteSet = false;
   answerSent = false;
  }

  function tryPlay(myGen) {
   if (!active || gen !== myGen || !videoEl) return;
   videoEl.muted = true;
   try {
    const p = videoEl.play();
    if (p && typeof p.then === 'function') {
     p.then(() => {
      if (!active || gen !== myGen) return;
      if (playBtnEl) playBtnEl.hidden = true;
      if (loadingEl && videoEl.readyState >= 2) loadingEl.hidden = true;
     }).catch(() => {
      if (!active || gen !== myGen) return;
      if (loadingEl) loadingEl.hidden = true;
      if (playBtnEl) playBtnEl.hidden = false;
     });
    }
   } catch {
    if (loadingEl) loadingEl.hidden = true;
    if (playBtnEl) playBtnEl.hidden = false;
   }
  }

  function mountDom() {
   if (stageEl || typeof document === 'undefined' || !document.body) return;

   const stage = document.createElement('div');
   stage.className = 'student-screen-stage';
   stage.setAttribute('role', 'region');
   stage.setAttribute('aria-label', 'Màn hình giáo viên');

   const video = document.createElement('video');
   video.className = 'student-screen-video';
   video.autoplay = true;
   video.playsInline = true;
   video.muted = true;
   video.controls = false;
   try { video.disablePictureInPicture = true; } catch {}
   video.setAttribute('autoplay', '');
   video.setAttribute('playsinline', '');
   video.setAttribute('webkit-playsinline', '');
   video.setAttribute('muted', '');

   const badge = document.createElement('div');
   badge.className = 'student-screen-badge';
   badge.setAttribute('aria-live', 'polite');

   const dot = document.createElement('span');
   dot.className = 'student-screen-dot';
   dot.setAttribute('aria-hidden', 'true');

   const badgeText = document.createElement('span');
   badgeText.textContent = 'Màn hình giáo viên';
   badge.append(dot, badgeText);

   const loading = document.createElement('div');
   loading.className = 'student-screen-loading';
   loading.setAttribute('role', 'status');

   const spinner = document.createElement('span');
   spinner.className = 'student-screen-spinner';
   spinner.setAttribute('aria-hidden', 'true');

   const loadingText = document.createElement('span');
   loadingText.textContent = 'Đang kết nối màn hình giáo viên…';
   loading.append(spinner, loadingText);

   const playBtn = document.createElement('button');
   playBtn.type = 'button';
   playBtn.className = 'student-screen-play';
   playBtn.textContent = '▶ Chạm để xem màn hình giáo viên';
   playBtn.hidden = true;

   const onVideoReady = () => {
    if (!active) return;
    loading.hidden = true;
    playBtn.hidden = true;
   };
   video.addEventListener('loadeddata', onVideoReady);
   video.addEventListener('playing', onVideoReady);

   playBtn.onclick = () => {
    video.muted = true;
    try {
     const p = video.play();
     if (p && typeof p.then === 'function') {
      p.then(() => {
       playBtn.hidden = true;
       loading.hidden = true;
      }).catch(() => {});
     } else {
      playBtn.hidden = true;
      loading.hidden = true;
     }
    } catch {}
   };

   stage.append(video, badge, loading, playBtn);
   document.body.append(stage);

   stageEl = stage;
   videoEl = video;
   badgeEl = badge;
   loadingEl = loading;
   playBtnEl = playBtn;
  }

  function initPc(myGen) {
   cleanupPc();
   if (!active || gen !== myGen || !supported()) return;

   const conn = new window.RTCPeerConnection(ICE_CONFIG);
   pc = conn;

   conn.onicecandidate = e => {
    if (!active || gen !== myGen || pc !== conn || !e.candidate) return;
    const serialized = serializeCandidate(e.candidate);
    if (serialized) localIce.push(serialized);
   };

   conn.ontrack = e => {
    if (!active || gen !== myGen || pc !== conn) return;
    let mediaStream = (e.streams && e.streams[0]) || null;
    if (!mediaStream && e.track && typeof MediaStream === 'function') {
     mediaStream = new MediaStream([e.track]);
    }
    if (videoEl && mediaStream) {
     videoEl.srcObject = mediaStream;
     tryPlay(myGen);
    }
    if (e.track) {
     e.track.onunmute = () => {
      if (active && gen === myGen && pc === conn) {
       tryPlay(myGen);
      }
     };
    }
   };

   const handleStateChange = () => {
    if (!active || gen !== myGen || pc !== conn) return;
    if (isPcConnected(conn)) {
     if (answerSent && localIce.length === 0 && pollTimer) {
      clearTimeout(pollTimer);
      pollTimer = null;
     }
     return;
    }
    if (isPcFailed(conn)) {
     if (loadingEl) loadingEl.hidden = false;
     if (!pollTimer) {
      pollTimer = setTimeout(() => flushGuest(myGen), POLL_INTERVAL_MS);
     }
    } else if (isPcDisconnected(conn)) {
     if (!pollTimer) {
      pollTimer = setTimeout(() => flushGuest(myGen), POLL_INTERVAL_MS);
     }
    }
   };

   conn.onconnectionstatechange = handleStateChange;
   conn.oniceconnectionstatechange = handleStateChange;
  }

  function scheduleGuestPoll(myGen) {
   if (!active || gen !== myGen || !pc) return;
   if (isPcConnected(pc) && answerSent && localIce.length === 0) return;
   const delay = failCount > 0 ? ERROR_BACKOFF_MS : POLL_INTERVAL_MS;
   clearTimeout(pollTimer);
   pollTimer = setTimeout(() => {
    flushGuest(myGen);
   }, delay);
  }

  async function flushGuest(myGen) {
   if (!active || gen !== myGen || !pc) return;
   if (isPcConnected(pc) && answerSent && localIce.length === 0) return;

   const batch = localIce.slice(0, MAX_ICE_BATCH);
   const sendAnswer = !answerSent && !!pc.localDescription;
   const body = {
    ...auth,
    action: 'rtc_screen_guest',
    answer: sendAnswer ? serializeDesc(pc.localDescription) : undefined,
    ice: batch.length ? batch : undefined
   };

   try {
    const res = await callApi(body);
    if (!active || gen !== myGen || !pc) return;

    if (batch.length) localIce.splice(0, batch.length);
    if (sendAnswer) answerSent = true;
    failCount = 0;

    if (res && res.active === false) {
     if (seenServerActive) {
      setActive(false);
      return;
     }
     inactiveStrikes += 1;
     if (inactiveStrikes >= STARTUP_INACTIVE_GRACE) {
      setActive(false);
      return;
     }
     scheduleGuestPoll(myGen);
     return;
    }

    if (res && (res.active === true || res.epoch > 0)) {
     seenServerActive = true;
     inactiveStrikes = 0;
    }

    // Detect teacher restart / renegotiation via epoch change
    if (res?.epoch && epoch && res.epoch !== epoch) {
     epoch = res.epoch;
     if (loadingEl) loadingEl.hidden = false;
     if (playBtnEl) playBtnEl.hidden = true;
     initPc(myGen);
     if (!active || gen !== myGen || !pc) return;
    } else if (res?.epoch) {
     epoch = res.epoch;
    }

    if (res?.offer && !remoteSet) {
     const offerDesc = parseJson(res.offer);
     if (offerDesc) {
      await pc.setRemoteDescription(offerDesc);
      if (!active || gen !== myGen || !pc) return;
      remoteSet = true;

      const answer = await pc.createAnswer();
      if (!active || gen !== myGen || !pc) return;
      await pc.setLocalDescription(answer);
      if (!active || gen !== myGen || !pc) return;

      const ansBatch = localIce.slice(0, MAX_ICE_BATCH);
      try {
       const ansRes = await callApi({
        ...auth,
        action: 'rtc_screen_guest',
        answer: serializeDesc(pc.localDescription),
        ice: ansBatch.length ? ansBatch : undefined
       });
       if (!active || gen !== myGen || !pc) return;
       if (ansBatch.length) localIce.splice(0, ansBatch.length);
       answerSent = true;

       if (ansRes && ansRes.active === false && seenServerActive) {
        setActive(false);
        return;
       }
       if (ansRes?.epoch && epoch && ansRes.epoch !== epoch) {
        epoch = ansRes.epoch;
        if (loadingEl) loadingEl.hidden = false;
        if (playBtnEl) playBtnEl.hidden = true;
        initPc(myGen);
        scheduleGuestPoll(myGen);
        return;
       }
       if (Array.isArray(ansRes?.ice)) {
        await addRemoteIce(pc, remoteIceSeen, ansRes.ice);
        if (!active || gen !== myGen || !pc) return;
       }
      } catch (ansErr) {
       if (!active || gen !== myGen) return;
       if (isFatalAuthError(ansErr)) {
        setActive(false);
        return;
       }
       failCount += 1;
      }
     }
    }

    if (remoteSet && Array.isArray(res?.ice)) {
     await addRemoteIce(pc, remoteIceSeen, res.ice);
     if (!active || gen !== myGen || !pc) return;
    }
   } catch (err) {
    if (!active || gen !== myGen) return;
    if (isFatalAuthError(err)) {
     setActive(false);
     return;
    }
    failCount += 1;
   }

   scheduleGuestPoll(myGen);
  }

  function setActive(nextActive) {
   if (destroyed) return;
   const want = !!nextActive;
   const wasActive = active;

   if (!want) {
    active = false;
    gen += 1;
    clearTimeout(badgeTimer);
    badgeTimer = null;
    cleanupPc();
    epoch = 0;
    failCount = 0;
    seenServerActive = false;
    inactiveStrikes = 0;
    if (videoEl) {
     try { videoEl.pause(); } catch {}
     videoEl.srcObject = null;
    }
    if (stageEl) stageEl.hidden = true;
    if (badgeEl) badgeEl.classList.remove('is-dim');
    if (loadingEl) loadingEl.hidden = false;
    if (playBtnEl) playBtnEl.hidden = true;
    if (typeof document !== 'undefined' && document.body) {
     document.body.classList.remove('student-screen-mode');
    }
    if (wasActive) { try { onActiveChange?.(false); } catch {} }
    return;
   }

   if (active) return;
   if (!supported()) return;

   active = true;
   try { onActiveChange?.(true); } catch {}
   gen += 1;
   const myGen = gen;
   epoch = 0;
   failCount = 0;
   seenServerActive = false;
   inactiveStrikes = 0;

   mountDom();
   if (stageEl) stageEl.hidden = false;
   if (loadingEl) loadingEl.hidden = false;
   if (playBtnEl) playBtnEl.hidden = true;
   if (badgeEl) badgeEl.classList.remove('is-dim');

   clearTimeout(badgeTimer);
   badgeTimer = setTimeout(() => {
    if (active && gen === myGen && badgeEl) {
     badgeEl.classList.add('is-dim');
    }
   }, BADGE_FADE_MS);

   if (typeof document !== 'undefined' && document.body) {
    document.body.classList.add('student-screen-mode');
   }

   initPc(myGen);
   flushGuest(myGen);
  }

  function destroy() {
   if (destroyed) return;
   setActive(false);
   destroyed = true;
   if (stageEl) {
    stageEl.remove();
   }
   stageEl = null;
   videoEl = null;
   badgeEl = null;
   loadingEl = null;
   playBtnEl = null;
  }

  return {
   setActive,
   isActive: () => active,
   destroy
  };
 }

 if (typeof window !== 'undefined') {
  window.brainScreenCast = {
   supported,
   canShareScreen,
   createTeacherBroadcaster,
   createStudentReceiver
  };
 }
})();
