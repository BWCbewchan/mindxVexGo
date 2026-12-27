(function () {
  'use strict';

  const MAX_CONCURRENCY = 4;
  const POLL_INTERVAL_MS = 500;
  const COPY_FEEDBACK_MS = 1800;

  let opened = false;
  let openToken = 0;
  let opts = null;
  let scopedMode = false;
  let hidePaired = false;
  let switchingNetwork = false;
  let networkError = '';
  let pollTimer = null;
  let lastFocus = null;
  let lastNetSignature = '';
  let lastNetValue = '';

  /** @type {Array<object>} */
  let trackedBays = [];
  /** @type {Map<object, { status: 'idle'|'loading'|'ready'|'error', error: string, queued: boolean }>} */
  const bayState = new Map();
  /** @type {Map<object, object>} */
  const cardRefs = new Map();
  /** @type {Map<object, ReturnType<typeof setTimeout>>} */
  const copyTimers = new Map();
  /** @type {Array<object>} */
  let qrQueue = [];
  let activeWorkers = 0;

  // DOM references while open
  let backdropEl = null;
  let modalEl = null;
  let statsEl = null;
  let netWrapEl = null;
  let netSelectEl = null;
  let hideToggleEl = null;
  let noticeEl = null;
  let bodyEl = null;
  let doneEl = null;
  let doneTitleEl = null;
  let doneSubEl = null;
  let gridEl = null;

  function safeGetBays() {
    try {
      const list = opts?.getBays?.();
      return Array.isArray(list) ? list.filter(Boolean) : [];
    } catch {
      return [];
    }
  }

  function bayLabel(b) {
    return (b && (b.label || (b.n != null ? 'Nhóm ' + b.n : ''))) || 'Nhóm';
  }

  function primaryUrlItem(b) {
    if (!b || !Array.isArray(b.urls) || !b.urls.length) return null;
    const item = b.urls[0];
    return item && (item.qr || item.url) ? item : null;
  }

  function hasValidQr(b) {
    const item = primaryUrlItem(b);
    return !!(item && item.qr);
  }

  function formatCompactUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return '';
    try {
      const u = new URL(rawUrl, location.href);
      const host = u.host || u.hostname || '';
      const hash = u.hash && u.hash.length > 1 ? u.hash.slice(1) : '';
      if (hash) {
        const shortHash = hash.length > 8 ? hash.slice(0, 6) + '…' : hash;
        return host + '/#' + shortHash;
      }
      const path = u.pathname && u.pathname !== '/' ? u.pathname : '';
      return host + (path.length > 16 ? path.slice(0, 14) + '…' : path);
    } catch {
      return rawUrl.length > 32 ? rawUrl.slice(0, 29) + '…' : rawUrl;
    }
  }

  function extractNetworkAddress(rawUrl, networks) {
    if (!rawUrl || !Array.isArray(networks) || !networks.length) return '';
    try {
      const u = new URL(rawUrl, location.href);
      if (networks.some(net => net.address === u.hostname)) return u.hostname;
      if (networks.some(net => net.address === u.host)) return u.host;
    } catch {}
    return networks[0]?.address || '';
  }

  function getState(b) {
    let st = bayState.get(b);
    if (!st) {
      st = { status: 'idle', error: '', queued: false };
      bayState.set(b, st);
    }
    return st;
  }

  async function copyToClipboard(text) {
    if (!text) return false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {}
    try {
      const prevActive = document.activeElement;
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-9999px';
      ta.style.left = '-9999px';
      ta.style.opacity = '0';
      (modalEl || document.body).appendChild(ta);
      ta.focus({ preventScroll: true });
      ta.select();
      ta.setSelectionRange?.(0, text.length);
      const ok = document.execCommand('copy');
      ta.remove();
      if (prevActive && typeof prevActive.focus === 'function' && prevActive.isConnected) {
        try { prevActive.focus({ preventScroll: true }); } catch {}
      }
      return !!ok;
    } catch {
      return false;
    }
  }

  function getFocusableElements() {
    if (!modalEl) return [];
    const selector = [
      'a[href]',
      'button:not([disabled])',
      'input:not([disabled])',
      'select:not([disabled])',
      'textarea:not([disabled])',
      '[tabindex]:not([tabindex="-1"])'
    ].join(',');
    return Array.from(modalEl.querySelectorAll(selector)).filter(el => {
      if (el.hidden || el.closest('[hidden]')) return false;
      const rect = el.getBoundingClientRect();
      return rect.width > 0 || rect.height > 0;
    });
  }

  function onDocumentKeyDown(e) {
    if (!opened) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    if (e.key === 'Tab') {
      const focusables = getFocusableElements();
      if (!focusables.length) {
        e.preventDefault();
        modalEl?.focus?.();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || !modalEl.contains(document.activeElement)) {
          e.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || !modalEl.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
    }
  }

  function selectBayAndClose(b) {
    if (!b || typeof opts?.onSelect !== 'function') return;
    const cb = opts.onSelect;
    close({ restoreFocus: false });
    try {
      cb(b);
    } catch {}
  }

  function enqueueQr(b, forceRetry) {
    if (!opened || !b || b.removing || b.paired) return;
    if (hasValidQr(b)) {
      const st = getState(b);
      st.status = 'ready';
      st.error = '';
      st.queued = false;
      return;
    }
    if (typeof opts?.ensureQr !== 'function') {
      const st = getState(b);
      st.status = 'error';
      st.error = 'Chưa có mã QR cho nhóm này.';
      return;
    }
    const st = getState(b);
    if (st.status === 'loading' || st.queued) return;
    if (st.status === 'error' && !forceRetry) return;

    st.status = 'loading';
    st.error = '';
    st.queued = true;
    qrQueue.push(b);
    pumpQueue();
  }

  function pumpQueue() {
    if (!opened) return;
    while (opened && activeWorkers < MAX_CONCURRENCY && qrQueue.length > 0) {
      const b = qrQueue.shift();
      if (!b) continue;
      const st = getState(b);
      st.queued = false;

      if (b.removing || b.paired || !trackedBays.includes(b)) {
        st.status = b.paired ? 'ready' : 'idle';
        continue;
      }
      if (hasValidQr(b)) {
        st.status = 'ready';
        st.error = '';
        continue;
      }

      activeWorkers++;
      runEnsureQr(b, openToken);
    }
  }

  async function runEnsureQr(b, token) {
    const st = getState(b);
    st.status = 'loading';
    st.error = '';
    try {
      const ok = await opts.ensureQr(b);
      if (!opened || token !== openToken) return;
      if (b.paired) {
        st.status = 'ready';
        st.error = '';
      } else if (ok !== false && hasValidQr(b)) {
        st.status = 'ready';
        st.error = '';
      } else {
        st.status = 'error';
        st.error = 'Không tạo được mã QR. Kiểm tra mạng lớp rồi thử lại.';
      }
    } catch (err) {
      if (!opened || token !== openToken) return;
      st.status = 'error';
      st.error = (err && typeof err.message === 'string' && err.message.trim())
        ? err.message.trim()
        : 'Lỗi mạng khi tạo mã QR. Thử lại sau.';
    } finally {
      activeWorkers = Math.max(0, activeWorkers - 1);
      if (opened && token === openToken) {
        pumpQueue();
        sync();
      }
    }
  }

  async function handleNetworkSwitch(nextAddress) {
    if (!opened || switchingNetwork || !nextAddress) return;
    if (typeof opts?.switchNetwork !== 'function') return;

    const prevAddress = lastNetValue;
    const token = openToken;
    switchingNetwork = true;
    networkError = '';
    sync();

    try {
      await opts.switchNetwork(nextAddress);
      if (!opened || token !== openToken) return;
      lastNetValue = nextAddress;
      networkError = '';
    } catch (err) {
      if (!opened || token !== openToken) return;
      if (netSelectEl && prevAddress) netSelectEl.value = prevAddress;
      networkError = (err && typeof err.message === 'string' && err.message.trim())
        ? err.message.trim()
        : 'Không thể đổi mạng lớp học. Kiểm tra kết nối rồi thử lại.';
    } finally {
      if (token === openToken) {
        switchingNetwork = false;
        if (opened) sync();
      }
    }
  }

  function createCard(b) {
    const card = document.createElement('article');
    card.className = 'qr-wall-card';
    card.dataset.bay = String(b.n ?? '');

    // Card header
    const head = document.createElement('div');
    head.className = 'qr-wall-card-head';

    const nameBtn = document.createElement('button');
    nameBtn.type = 'button';
    nameBtn.className = 'qr-wall-name';
    nameBtn.addEventListener('click', e => {
      e.stopPropagation();
      selectBayAndClose(b);
    });

    const statusPill = document.createElement('span');
    statusPill.className = 'qr-wall-status is-waiting';

    head.append(nameBtn, statusPill);

    // Card stage
    const stage = document.createElement('div');
    stage.className = 'qr-wall-stage';

    // 1. QR frame
    const frame = document.createElement('div');
    frame.className = 'qr-wall-frame';
    frame.hidden = true;
    const img = document.createElement('img');
    img.className = 'qr-wall-img';
    img.decoding = 'async';
    frame.append(img);

    // 2. Loading spinner
    const loading = document.createElement('div');
    loading.className = 'qr-wall-loading';
    loading.hidden = true;
    const spinner = document.createElement('span');
    spinner.className = 'qr-wall-spinner';
    spinner.setAttribute('aria-hidden', 'true');
    const loadingText = document.createElement('span');
    loadingText.textContent = 'Đang tạo mã QR…';
    loading.append(spinner, loadingText);

    // 3. Error + Retry
    const errorBox = document.createElement('div');
    errorBox.className = 'qr-wall-error';
    errorBox.hidden = true;
    const errorIcon = document.createElement('span');
    errorIcon.className = 'qr-wall-error-icon';
    errorIcon.setAttribute('aria-hidden', 'true');
    errorIcon.textContent = '⚠️';
    const errorMsg = document.createElement('p');
    errorMsg.className = 'qr-wall-error-msg';
    const retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'qr-wall-retry-btn';
    retryBtn.textContent = '↻ Thử lại';
    retryBtn.addEventListener('click', e => {
      e.stopPropagation();
      enqueueQr(b, true);
      sync();
    });
    errorBox.append(errorIcon, errorMsg, retryBtn);

    // 4. Paired confirmation
    const pairedBox = document.createElement('div');
    pairedBox.className = 'qr-wall-paired';
    pairedBox.hidden = true;
    const pairedIcon = document.createElement('span');
    pairedIcon.className = 'qr-wall-paired-icon';
    pairedIcon.setAttribute('aria-hidden', 'true');
    pairedIcon.textContent = '✓';
    const pairedTitle = document.createElement('strong');
    pairedTitle.className = 'qr-wall-paired-title';
    pairedTitle.textContent = '✓ Đã kết nối';
    const pairedSub = document.createElement('span');
    pairedSub.className = 'qr-wall-paired-sub';
    pairedBox.append(pairedIcon, pairedTitle, pairedSub);

    stage.append(frame, loading, errorBox, pairedBox);

    // Card footer
    const foot = document.createElement('div');
    foot.className = 'qr-wall-card-foot';

    const urlLink = document.createElement('a');
    urlLink.className = 'qr-wall-url';
    urlLink.target = '_blank';
    urlLink.rel = 'noopener noreferrer';
    urlLink.addEventListener('click', e => e.stopPropagation());

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'qr-wall-copy-btn';
    copyBtn.textContent = '📋 Sao chép link';
    copyBtn.addEventListener('click', async e => {
      e.stopPropagation();
      const item = primaryUrlItem(b);
      if (!item?.url) return;
      const ok = await copyToClipboard(item.url);
      if (!opened) return;
      const prevTimer = copyTimers.get(b);
      if (prevTimer) clearTimeout(prevTimer);
      copyBtn.textContent = ok ? '✓ Đã chép' : 'Không chép được';
      copyBtn.classList.toggle('is-copied', ok);
      const t = setTimeout(() => {
        copyTimers.delete(b);
        if (copyBtn.isConnected) {
          copyBtn.textContent = '📋 Sao chép link';
          copyBtn.classList.remove('is-copied');
        }
      }, COPY_FEEDBACK_MS);
      copyTimers.set(b, t);
    });

    const openGroupBtn = document.createElement('button');
    openGroupBtn.type = 'button';
    openGroupBtn.className = 'qr-wall-open-btn';
    openGroupBtn.textContent = 'Mở nhóm →';
    openGroupBtn.hidden = true;
    openGroupBtn.addEventListener('click', e => {
      e.stopPropagation();
      selectBayAndClose(b);
    });

    foot.append(urlLink, copyBtn, openGroupBtn);
    card.append(head, stage, foot);

    card.addEventListener('click', e => {
      if (e.target.closest('button, a, input, select')) return;
      if (typeof opts?.onSelect === 'function') selectBayAndClose(b);
    });

    const ref = {
      card,
      nameBtn,
      statusPill,
      frame,
      img,
      loading,
      loadingText,
      errorBox,
      errorMsg,
      retryBtn,
      pairedBox,
      pairedSub,
      foot,
      urlLink,
      copyBtn,
      openGroupBtn
    };
    cardRefs.set(b, ref);
    return ref;
  }

  function updateCard(b, ref) {
    const label = bayLabel(b);
    const hasSelect = typeof opts?.onSelect === 'function';
    const isPaired = !!b.paired;
    const item = primaryUrlItem(b);
    const qrSrc = item?.qr || '';
    const joinUrl = item?.url || '';
    const st = getState(b);

    // Reconcile state if bay already received a QR externally
    if (isPaired) {
      st.status = 'ready';
      st.error = '';
    } else if (hasValidQr(b) && st.status !== 'ready') {
      st.status = 'ready';
      st.error = '';
    }

    const shouldHide = isPaired && hidePaired;
    ref.card.hidden = shouldHide;
    ref.card.classList.toggle('is-clickable', hasSelect);
    ref.card.classList.toggle('is-paired', isPaired);

    if (ref.nameBtn.textContent !== label) ref.nameBtn.textContent = label;
    ref.nameBtn.title = hasSelect ? 'Mở ' + label : label;
    ref.nameBtn.disabled = !hasSelect;

    if (isPaired) {
      ref.card.classList.remove('is-waiting', 'is-loading', 'is-error');
      ref.statusPill.className = 'qr-wall-status is-paired';
      if (ref.statusPill.textContent !== '✓ Đã kết nối') {
        ref.statusPill.textContent = '✓ Đã kết nối';
      }

      ref.frame.hidden = true;
      ref.loading.hidden = true;
      ref.errorBox.hidden = true;
      ref.pairedBox.hidden = false;

      const subText = b.online ? 'Học viên đang trong Studio' : 'Đã quét QR · Đang mở Studio';
      if (ref.pairedSub.textContent !== subText) ref.pairedSub.textContent = subText;

      ref.urlLink.hidden = true;
      ref.copyBtn.hidden = true;
      ref.openGroupBtn.hidden = !hasSelect;
      ref.foot.hidden = !hasSelect;
      return !shouldHide;
    }

    // Unpaired card states: switching / loading / ready / error
    const isBusy = switchingNetwork || st.status === 'loading' || st.queued;
    const isReady = !switchingNetwork && hasValidQr(b);
    const isErr = !isBusy && !isReady && st.status === 'error';

    ref.card.classList.toggle('is-waiting', isReady);
    ref.card.classList.toggle('is-loading', isBusy);
    ref.card.classList.toggle('is-error', isErr);

    ref.pairedBox.hidden = true;
    ref.openGroupBtn.hidden = true;

    if (isBusy) {
      ref.statusPill.className = 'qr-wall-status is-loading';
      const pillTxt = switchingNetwork ? 'Đang đổi mạng…' : 'Đang tạo QR…';
      if (ref.statusPill.textContent !== pillTxt) ref.statusPill.textContent = pillTxt;
      const loadTxt = switchingNetwork ? 'Đang cập nhật mã QR theo mạng mới…' : 'Đang tạo mã QR…';
      if (ref.loadingText.textContent !== loadTxt) ref.loadingText.textContent = loadTxt;

      ref.frame.hidden = true;
      ref.errorBox.hidden = true;
      ref.loading.hidden = false;
    } else if (isReady) {
      ref.statusPill.className = 'qr-wall-status is-waiting';
      if (ref.statusPill.textContent !== 'Chờ quét QR') {
        ref.statusPill.textContent = 'Chờ quét QR';
      }

      if (ref.img.dataset.qrSrc !== qrSrc) {
        ref.img.dataset.qrSrc = qrSrc;
        ref.img.src = qrSrc;
      }
      const altText = 'Mã QR ' + label;
      if (ref.img.alt !== altText) ref.img.alt = altText;

      ref.loading.hidden = true;
      ref.errorBox.hidden = true;
      ref.frame.hidden = false;
    } else {
      ref.statusPill.className = 'qr-wall-status is-error';
      if (ref.statusPill.textContent !== 'Lỗi tạo QR') {
        ref.statusPill.textContent = 'Lỗi tạo QR';
      }

      const msgText = st.error || 'Chưa tạo được mã QR. Kiểm tra mạng lớp.';
      if (ref.errorMsg.textContent !== msgText) ref.errorMsg.textContent = msgText;
      ref.retryBtn.hidden = typeof opts?.ensureQr !== 'function';

      ref.frame.hidden = true;
      ref.loading.hidden = true;
      ref.errorBox.hidden = false;
    }

    if (joinUrl && !isBusy) {
      if (ref.urlLink.getAttribute('href') !== joinUrl) {
        ref.urlLink.href = joinUrl;
        ref.urlLink.title = 'Mở liên kết tham gia: ' + joinUrl;
      }
      const compact = formatCompactUrl(joinUrl);
      if (ref.urlLink.textContent !== compact) ref.urlLink.textContent = compact;
      ref.urlLink.hidden = false;
      ref.copyBtn.hidden = false;
      ref.foot.hidden = false;
    } else {
      ref.urlLink.hidden = true;
      ref.copyBtn.hidden = true;
      ref.foot.hidden = true;
    }

    return !shouldHide;
  }

  function updateNetworkPicker(allBays) {
    if (!netWrapEl || !netSelectEl) return;
    if (typeof opts?.switchNetwork !== 'function') {
      netWrapEl.hidden = true;
      return;
    }

    const sourceBay =
      trackedBays.find(b => Array.isArray(b.networks) && b.networks.length > 1) ||
      allBays.find(b => Array.isArray(b.networks) && b.networks.length > 1) ||
      null;

    if (!sourceBay) {
      netWrapEl.hidden = true;
      return;
    }

    netWrapEl.hidden = false;
    const nets = sourceBay.networks;
    const signature = nets.map(n => (n.name || '') + '|' + (n.address || '')).join(';;');

    if (signature !== lastNetSignature) {
      lastNetSignature = signature;
      netSelectEl.replaceChildren();
      for (const net of nets) {
        const label = net.name ? net.name + ' · ' + net.address : String(net.address || '');
        netSelectEl.add(new Option(label, net.address));
      }
    }

    const urlBay =
      trackedBays.find(b => !b.paired && primaryUrlItem(b)?.url) ||
      trackedBays.find(b => primaryUrlItem(b)?.url) ||
      sourceBay;
    const currentUrl = primaryUrlItem(urlBay)?.url || '';
    const detected = extractNetworkAddress(currentUrl, nets);

    if (!switchingNetwork && detected && document.activeElement !== netSelectEl) {
      if (netSelectEl.value !== detected) netSelectEl.value = detected;
      lastNetValue = detected;
    } else if (!lastNetValue && netSelectEl.value) {
      lastNetValue = netSelectEl.value;
    }

    netSelectEl.disabled = switchingNetwork;
  }

  function updateNotice() {
    if (!noticeEl) return;
    if (switchingNetwork) {
      noticeEl.hidden = false;
      noticeEl.classList.remove('is-error');
      noticeEl.textContent = '🌐 Đang chuyển mạng lớp học và tạo lại mã QR…';
    } else if (networkError) {
      noticeEl.hidden = false;
      noticeEl.classList.add('is-error');
      noticeEl.textContent = '⚠ ' + networkError;
    } else {
      noticeEl.hidden = true;
      noticeEl.classList.remove('is-error');
      noticeEl.textContent = '';
    }
  }

  function buildModalDom() {
    backdropEl = document.createElement('div');
    backdropEl.className = 'qr-wall-backdrop';
    backdropEl.setAttribute('role', 'dialog');
    backdropEl.setAttribute('aria-modal', 'true');
    backdropEl.setAttribute('aria-labelledby', 'qr-wall-title');

    backdropEl.addEventListener('click', e => {
      if (e.target === backdropEl) close();
    });

    modalEl = document.createElement('div');
    modalEl.className = 'qr-wall-modal';
    modalEl.tabIndex = -1;

    // Header bar
    const header = document.createElement('div');
    header.className = 'qr-wall-header';

    const titleGroup = document.createElement('div');
    titleGroup.className = 'qr-wall-title-group';

    const title = document.createElement('h2');
    title.id = 'qr-wall-title';
    title.className = 'qr-wall-title';
    title.textContent = '📱 Mã QR hàng loạt · Học viên chưa kết nối';

    statsEl = document.createElement('span');
    statsEl.className = 'qr-wall-stats';
    statsEl.setAttribute('role', 'status');
    statsEl.setAttribute('aria-live', 'polite');

    titleGroup.append(title, statsEl);

    const controls = document.createElement('div');
    controls.className = 'qr-wall-controls';

    // Network selector
    netWrapEl = document.createElement('label');
    netWrapEl.className = 'qr-wall-net';
    netWrapEl.hidden = true;

    const netIcon = document.createElement('span');
    netIcon.className = 'qr-wall-net-icon';
    netIcon.setAttribute('aria-hidden', 'true');
    netIcon.textContent = '🌐';

    netSelectEl = document.createElement('select');
    netSelectEl.className = 'qr-wall-net-select';
    netSelectEl.setAttribute('aria-label', 'Chọn mạng lớp học cho mã QR');
    netSelectEl.addEventListener('change', () => {
      handleNetworkSwitch(netSelectEl.value);
    });

    netWrapEl.append(netIcon, netSelectEl);

    // Hide paired toggle
    const toggleLabel = document.createElement('label');
    toggleLabel.className = 'qr-wall-toggle';

    hideToggleEl = document.createElement('input');
    hideToggleEl.type = 'checkbox';
    hideToggleEl.checked = hidePaired;
    hideToggleEl.addEventListener('change', () => {
      hidePaired = hideToggleEl.checked;
      sync();
    });

    const toggleText = document.createElement('span');
    toggleText.textContent = 'Ẩn nhóm đã vào';
    toggleLabel.append(hideToggleEl, toggleText);

    // Close button
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'qr-wall-close';
    closeBtn.textContent = '✕ Đóng (Esc)';
    closeBtn.addEventListener('click', () => close());

    controls.append(netWrapEl, toggleLabel, closeBtn);
    header.append(titleGroup, controls);

    // Optional notice bar
    noticeEl = document.createElement('div');
    noticeEl.className = 'qr-wall-notice';
    noticeEl.setAttribute('role', 'status');
    noticeEl.setAttribute('aria-live', 'polite');
    noticeEl.hidden = true;

    // Body
    bodyEl = document.createElement('div');
    bodyEl.className = 'qr-wall-body';

    // All-connected celebratory banner
    doneEl = document.createElement('div');
    doneEl.className = 'qr-wall-done';
    doneEl.setAttribute('role', 'status');
    doneEl.hidden = true;

    const doneCopy = document.createElement('div');
    doneCopy.className = 'qr-wall-done-copy';

    doneTitleEl = document.createElement('h3');
    doneTitleEl.className = 'qr-wall-done-title';
    doneTitleEl.textContent = '🎉 Tất cả nhóm đã vào lớp!';

    doneSubEl = document.createElement('p');
    doneSubEl.className = 'qr-wall-done-sub';

    doneCopy.append(doneTitleEl, doneSubEl);

    const doneCloseBtn = document.createElement('button');
    doneCloseBtn.type = 'button';
    doneCloseBtn.className = 'qr-wall-done-close';
    doneCloseBtn.textContent = 'Đóng';
    doneCloseBtn.addEventListener('click', () => close());

    doneEl.append(doneCopy, doneCloseBtn);

    // Grid
    gridEl = document.createElement('div');
    gridEl.className = 'qr-wall-grid';

    bodyEl.append(doneEl, gridEl);
    modalEl.append(header, noticeEl, bodyEl);
    backdropEl.append(modalEl);
    document.body.append(backdropEl);
  }

  function reconcileTrackedBays(allBays) {
    const hasGetBays = typeof opts?.getBays === 'function';
    const liveSet = hasGetBays ? new Set(allBays) : null;

    // Keep only non-removing bays that still exist in live getBays()
    trackedBays = trackedBays.filter(b => b && !b.removing && (!liveSet || liveSet.has(b)));

    // If unscoped (all unconnected groups), auto-pick up newly added unpaired bays
    if (!scopedMode) {
      for (const b of allBays) {
        if (!b || b.removing || b.paired) continue;
        if (!trackedBays.includes(b)) {
          trackedBays.push(b);
        }
      }
    }

    // Remove DOM cards & state for bays that were deleted from class
    const trackedSet = new Set(trackedBays);
    for (const [b, ref] of cardRefs.entries()) {
      if (!trackedSet.has(b)) {
        ref.card.remove();
        cardRefs.delete(b);
        bayState.delete(b);
        const timer = copyTimers.get(b);
        if (timer) {
          clearTimeout(timer);
          copyTimers.delete(b);
        }
      }
    }
  }

  function sync() {
    if (!opened || !gridEl) return;

    const allBays = safeGetBays().filter(b => !b.removing);
    reconcileTrackedBays(allBays);

    // Queue QR generation for any unpaired tracked bay missing QR (unless already failed)
    for (const b of trackedBays) {
      if (!b.paired && !hasValidQr(b)) {
        enqueueQr(b, false);
      }
    }

    let visibleCount = 0;
    let waitingCount = 0;
    let pairedInScope = 0;

    // Update or create cards in-place in trackedBays order without recreating DOM
    for (let i = 0; i < trackedBays.length; i++) {
      const b = trackedBays[i];
      if (b.paired) pairedInScope++;
      else waitingCount++;

      let ref = cardRefs.get(b);
      if (!ref) {
        ref = createCard(b);
      }

      if (gridEl.children[i] !== ref.card) {
        gridEl.insertBefore(ref.card, gridEl.children[i] || null);
      }

      const isVisible = updateCard(b, ref);
      if (isVisible) visibleCount++;
    }

    // Update grid responsive tier based on currently visible card count
    const tier = visibleCount <= 4 ? 'few' : visibleCount <= 8 ? 'medium' : 'many';
    if (gridEl.dataset.tier !== tier) gridEl.dataset.tier = tier;
    if (gridEl.dataset.count !== String(visibleCount)) gridEl.dataset.count = String(visibleCount);
    gridEl.hidden = visibleCount === 0;

    // Update stats pill & completion banner
    const totalInScope = trackedBays.length;
    const allTotal = allBays.length;
    const allPaired = allBays.filter(b => b.paired).length;

    if (totalInScope > 0) {
      const statsText = 'Chờ quét: ' + waitingCount + ' nhóm · Đã vào: ' + pairedInScope + ' / ' + totalInScope;
      if (statsEl.textContent !== statsText) statsEl.textContent = statsText;
      statsEl.classList.toggle('is-all-done', waitingCount === 0);

      if (waitingCount === 0) {
        doneEl.hidden = false;
        doneEl.classList.remove('is-empty');
        doneTitleEl.textContent = '🎉 Tất cả nhóm đã vào lớp!';
        doneSubEl.textContent = 'Đã kết nối đủ ' + pairedInScope + ' / ' + totalInScope + ' nhóm.';
      } else {
        doneEl.hidden = true;
      }
    } else if (allTotal > 0) {
      const statsText = 'Chờ quét: 0 nhóm · Đã vào: ' + allPaired + ' / ' + allTotal;
      if (statsEl.textContent !== statsText) statsEl.textContent = statsText;
      statsEl.classList.add('is-all-done');

      doneEl.hidden = false;
      doneEl.classList.remove('is-empty');
      doneTitleEl.textContent = '🎉 Tất cả nhóm đã vào lớp!';
      doneSubEl.textContent = scopedMode
        ? 'Các nhóm bạn chọn đều đã có học viên kết nối.'
        : 'Tất cả ' + allTotal + ' nhóm trong lớp đều đã kết nối.';
    } else {
      const statsText = 'Chờ quét: 0 nhóm · Đã vào: 0 / 0';
      if (statsEl.textContent !== statsText) statsEl.textContent = statsText;
      statsEl.classList.remove('is-all-done');

      doneEl.hidden = false;
      doneEl.classList.add('is-empty');
      doneTitleEl.textContent = 'Chưa có nhóm nào';
      doneSubEl.textContent = 'Hãy thêm nhóm trước khi mở mã QR hàng loạt.';
    }

    bodyEl.classList.toggle('is-centered', visibleCount === 0);

    updateNetworkPicker(allBays);
    updateNotice();
  }

  function open(options) {
    const incomingFocus = opened ? lastFocus : document.activeElement;
    if (opened) {
      close({ restoreFocus: false });
    }

    openToken++;
    opened = true;
    opts = options || {};
    hidePaired = false;
    switchingNetwork = false;
    networkError = '';
    lastNetSignature = '';
    lastNetValue = '';
    lastFocus = incomingFocus || null;

    bayState.clear();
    cardRefs.clear();
    qrQueue = [];
    activeWorkers = 0;

    const allBays = safeGetBays().filter(b => !b.removing);

    if (Array.isArray(opts.targetBays)) {
      scopedMode = true;
      const seen = new Set();
      trackedBays = [];
      for (const b of opts.targetBays) {
        if (!b || b.removing || b.paired || seen.has(b)) continue;
        seen.add(b);
        trackedBays.push(b);
      }
    } else {
      scopedMode = false;
      trackedBays = allBays.filter(b => !b.paired);
    }

    buildModalDom();
    document.addEventListener('keydown', onDocumentKeyDown, true);

    sync();

    pollTimer = setInterval(() => {
      if (opened) sync();
    }, POLL_INTERVAL_MS);

    // Move focus into the modal cleanly for keyboard / screen-reader accessibility
    requestAnimationFrame(() => {
      if (opened && modalEl) modalEl.focus({ preventScroll: true });
    });
  }

  function close(closeOpts) {
    if (!opened) return;

    openToken++;
    opened = false;

    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }

    for (const timer of copyTimers.values()) {
      clearTimeout(timer);
    }
    copyTimers.clear();

    document.removeEventListener('keydown', onDocumentKeyDown, true);

    if (backdropEl) {
      backdropEl.remove();
    }

    backdropEl = null;
    modalEl = null;
    statsEl = null;
    netWrapEl = null;
    netSelectEl = null;
    hideToggleEl = null;
    noticeEl = null;
    bodyEl = null;
    doneEl = null;
    doneTitleEl = null;
    doneSubEl = null;
    gridEl = null;

    trackedBays = [];
    bayState.clear();
    cardRefs.clear();
    qrQueue = [];
    activeWorkers = 0;
    switchingNetwork = false;
    networkError = '';
    lastNetSignature = '';
    lastNetValue = '';
    opts = null;

    const shouldRestoreFocus = closeOpts?.restoreFocus !== false;
    const prevFocus = lastFocus;
    lastFocus = null;
    if (shouldRestoreFocus && prevFocus && typeof prevFocus.focus === 'function' && prevFocus.isConnected) {
      try {
        prevFocus.focus({ preventScroll: true });
      } catch {}
    }
  }

  function isOpen() {
    return opened;
  }

  window.brainQrWall = {
    open,
    close,
    sync,
    isOpen
  };
})();
