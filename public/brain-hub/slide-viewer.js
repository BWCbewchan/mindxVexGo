/* Brain Hub Full-Screen Slide Mode (PDF.js + Iframe Fallback + Live Progress) */
(function () {
 'use strict';

 const RECENT_KEY = 'brain-hub:recent-slides:v1';
 const PDFJS_SCRIPT_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
 const PDFJS_WORKER_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
 const PDFJS_LOAD_TIMEOUT_MS = 8000;
 const PDF_DOC_TIMEOUT_MS = 15000;
 const MAX_UPLOAD_PDF_BYTES = 25 * 1024 * 1024;
 const THUMB_W = 360;
 const THUMB_H = 220;
 const THUMB_QUALITY = 0.58;
 const THUMB_MAX_LEN = 55000;
 const PROGRESS_DEBOUNCE_MS = 220;
 const SCROLL_THROTTLE_MS = 180;
 const SCROLL_TRAILING_MS = 140;
 const TEACHER_PAGE_DEBOUNCE_MS = 120;
 const TEACHER_MANUAL_PAUSE_MS = 2500;

 function safeUrl(raw) {
  if (typeof raw !== 'string') return '';
  const s = raw.trim();
  if (!s || s.length > 2048) return '';
  if (s.startsWith('/')) return s;
  try {
   const u = new URL(s);
   if (u.protocol === 'http:' || u.protocol === 'https:') return u.href;
  } catch {}
  return '';
 }

 function analyzeSlideUrl(raw) {
  const url = safeUrl(raw);
  if (!url) return null;

  // Local uploaded PDF via /studio/slide-upload?id=...
  if (url.startsWith('/studio/slide-upload?')) {
   return {
    url,
    kind: 'pdf',
    badge: 'PDF',
    embedUrl: url,
    altUrl: url
   };
  }

  const lower = url.toLowerCase();
  const absUrl = url.startsWith('/') ? (location.origin + url) : url;
  const enc = encodeURIComponent(absUrl);

  // Google Slides
  const gSlides = url.match(/docs\.google\.com\/presentation\/d\/([a-zA-Z0-9_-]+)/);
  if (gSlides) {
   return {
    url,
    kind: 'gslides',
    badge: 'Google Slides',
    embedUrl: `https://docs.google.com/presentation/d/${gSlides[1]}/embed?start=false&loop=false&delayms=3000`,
    altUrl: url
   };
  }

  // Google Drive file
  const gDrive = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/)
   || url.match(/drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([a-zA-Z0-9_-]+)/);
  if (gDrive) {
   return {
    url,
    kind: 'gdrive',
    badge: 'Google Drive',
    embedUrl: `https://drive.google.com/file/d/${gDrive[1]}/preview`,
    altUrl: url
   };
  }

  // Canva
  if (/canva\.com\/design\//i.test(url)) {
   const sep = url.includes('?') ? '&' : '?';
   const embedUrl = /embed/i.test(url) ? url : (url + sep + 'embed');
   return { url, kind: 'canva', badge: 'Canva', embedUrl, altUrl: url };
  }

  // PowerPoint (.ppt / .pptx / .pps / .ppsx)
  if (/\.(pptx?|ppsx?)(\?|#|$)/i.test(lower)) {
   return {
    url,
    kind: 'ppt',
    badge: 'PowerPoint',
    embedUrl: `https://view.officeapps.live.com/op/embed.aspx?src=${enc}`,
    altUrl: `https://docs.google.com/gview?embedded=true&url=${enc}`
   };
  }

  // PDF (.pdf)
  if (/\.pdf(\?|#|$)/i.test(lower)) {
   const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '');
   const isPublic = /^https?:\/\/(?!localhost|127\.|192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(absUrl);
   return {
    url,
    kind: 'pdf',
    badge: 'PDF',
    embedUrl: (isMobile && isPublic)
     ? `https://docs.google.com/gview?embedded=true&url=${enc}`
     : (url + (url.includes('#') ? '' : '#toolbar=1&navpanes=0&view=FitH')),
    altUrl: isPublic ? `https://docs.google.com/gview?embedded=true&url=${enc}` : url
   };
  }

  // Generic web / OneDrive / SharePoint slide link
  return {
   url,
   kind: 'web',
   badge: 'Slide',
   embedUrl: url,
   altUrl: `https://docs.google.com/gview?embedded=true&url=${enc}`
  };
 }

 function resolvePdfProxyUrl(rawUrl) {
  const url = safeUrl(rawUrl);
  if (!url) return null;

  // Local uploaded PDF is same-origin, load directly without proxy
  if (url.startsWith('/studio/slide-upload?')) return url.split('#')[0];

  const lower = url.toLowerCase();

  // PowerPoint & Canva always use iframe viewer
  if (/\.(pptx?|ppsx?)(\?|#|$)/i.test(lower)) return null;
  if (/canva\.com\/design\//i.test(url)) return null;

  // Google Slides -> PDF export via proxy (skip /d/e/ published web embeds)
  const gSlides = url.match(/docs\.google\.com\/presentation\/d\/([a-zA-Z0-9_-]+)/);
  if (gSlides && gSlides[1]) {
   if (gSlides[1] === 'e') return null;
   return '/studio/slide-proxy?url=' + encodeURIComponent('https://docs.google.com/presentation/d/' + gSlides[1] + '/export/pdf');
  }

  // Google Drive -> direct usercontent download via proxy (falls back to iframe if private or non-PDF)
  const gDrive = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/)
   || url.match(/drive\.google\.com\/(?:open|uc)\?[^#]*\bid=([a-zA-Z0-9_-]+)/);
  if (gDrive && gDrive[1]) {
   return '/studio/slide-proxy?url=' + encodeURIComponent('https://drive.usercontent.google.com/download?id=' + gDrive[1] + '&export=download&confirm=t');
  }

  const clean = url.split('#')[0];
  try {
   const parsed = new URL(clean, location.origin);
   // Same-origin .pdf loads directly without proxy
   if (parsed.origin === location.origin) {
    return /\.pdf(\?|$)/i.test(clean) ? clean : null;
   }
   // Any external http(s) URL tries slide-proxy first (proxy verifies %PDF- magic bytes & returns 415 fast for non-PDFs)
   if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
    return '/studio/slide-proxy?url=' + encodeURIComponent(parsed.href);
   }
  } catch {}

  return null;
 }

 function deriveTitle(url) {
  if (typeof url === 'string' && url.startsWith('/studio/slide-upload?')) return 'Slide PDF';
  try {
   const u = new URL(url, location.origin);
   const seg = decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() || '');
   if (seg && seg.length <= 60) return seg.replace(/\.(pdf|pptx?|ppsx?)$/i, '');
   return u.hostname;
  } catch {
   return 'Slide bài học';
  }
 }

 function loadRecent() {
  try {
   const list = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
   return Array.isArray(list) ? list.filter(x => x && typeof x.url === 'string').slice(0, 6) : [];
  } catch {
   return [];
  }
 }

 function saveRecent(url, title) {
  try {
   const list = loadRecent().filter(x => x.url !== url);
   list.unshift({ url, title: title || deriveTitle(url), at: Date.now() });
   localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 6)));
  } catch {}
 }

 /* =========================================================
    Lazy PDF.js v3.11.174 (UMD) Loader + Same-Origin Blob Worker
    ========================================================= */
 let pdfJsPromise = null;
 let pdfWorkerBlobUrl = null;

 function getPdfWorkerSrc() {
  if (pdfWorkerBlobUrl) return pdfWorkerBlobUrl;
  try {
   const blob = new Blob([`importScripts(${JSON.stringify(PDFJS_WORKER_URL)});`], { type: 'application/javascript' });
   pdfWorkerBlobUrl = URL.createObjectURL(blob);
   return pdfWorkerBlobUrl;
  } catch {
   return PDFJS_WORKER_URL;
  }
 }

 function loadPdfJs() {
  if (window.pdfjsLib) {
   if (window.pdfjsLib.GlobalWorkerOptions) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = getPdfWorkerSrc();
   }
   return Promise.resolve(window.pdfjsLib);
  }
  if (pdfJsPromise) return pdfJsPromise;

  pdfJsPromise = new Promise((resolve, reject) => {
   let settled = false;
   const script = document.createElement('script');
   script.src = PDFJS_SCRIPT_URL;
   script.async = true;

   const timer = setTimeout(() => {
    if (settled) return;
    settled = true;
    script.remove();
    reject(new Error('PDF.js load timeout'));
   }, PDFJS_LOAD_TIMEOUT_MS);

   script.onload = () => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    if (window.pdfjsLib) {
     if (window.pdfjsLib.GlobalWorkerOptions) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = getPdfWorkerSrc();
     }
     resolve(window.pdfjsLib);
    } else {
     reject(new Error('PDF.js global unavailable'));
    }
   };

   script.onerror = () => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    script.remove();
    reject(new Error('PDF.js load failed'));
   };

   document.head.append(script);
  });

  return pdfJsPromise;
 }

 /* =========================================================
    Teacher Slide Picker Modal
    ========================================================= */
 let modalEl = null;

 function openTeacherModal({ targetLabel, currentSlide, onSend, onClear }) {
  if (modalEl) modalEl.remove();

  const overlay = document.createElement('div');
  overlay.className = 'slide-modal-backdrop';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Chế độ chiếu Slide toàn màn hình');

  const box = document.createElement('div');
  box.className = 'slide-modal';

  const head = document.createElement('div');
  head.className = 'slide-modal-head';
  head.innerHTML = '<div><strong>📑 Chế độ xem Slide toàn màn hình (PDF / PPT)</strong><small></small></div><button type="button" class="slide-modal-close" aria-label="Đóng">✕</button>';
  head.querySelector('small').textContent = 'Áp dụng cho: ' + (targetLabel || 'Tất cả nhóm');

  const body = document.createElement('div');
  body.className = 'slide-modal-body';

  // 1-Click Local PDF Upload + Drag & Drop
  const uploadBox = document.createElement('div');
  uploadBox.className = 'slide-upload-box';

  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = '.pdf,application/pdf';
  fileInput.className = 'slide-upload-input';
  fileInput.hidden = true;

  const uploadBtn = document.createElement('button');
  uploadBtn.type = 'button';
  uploadBtn.className = 'slide-upload-btn';
  uploadBtn.textContent = '📂 Chọn file PDF từ máy (theo dõi lướt realtime 100%)';

  const uploadHint = document.createElement('span');
  uploadHint.className = 'slide-upload-hint';
  uploadHint.textContent = 'Hoặc kéo thả file .pdf vào đây (tối đa 25 MB)';

  const uploadStatus = document.createElement('div');
  uploadStatus.className = 'slide-upload-status';
  uploadStatus.hidden = true;

  uploadBox.append(fileInput, uploadBtn, uploadHint, uploadStatus);

  const urlField = document.createElement('label');
  urlField.className = 'slide-field';
  urlField.innerHTML = '<span>Đường dẫn PDF, PPT/PPTX, Google Slides, Google Drive hoặc Canva</span><div class="slide-url-row"><input type="url" placeholder="https://.../bai-giang.pdf hoặc https://.../slide.pptx" autocomplete="off"><span class="slide-kind-badge" hidden></span></div>';
  const urlInput = urlField.querySelector('input');
  const kindBadge = urlField.querySelector('.slide-kind-badge');
  if (currentSlide?.url) urlInput.value = currentSlide.url;

  const titleField = document.createElement('label');
  titleField.className = 'slide-field';
  titleField.innerHTML = '<span>Tiêu đề hiển thị (tùy chọn)</span><input type="text" maxlength="80" placeholder="Ví dụ: Buổi 5 · Lắp ráp xe tự hành">';
  const titleInput = titleField.querySelector('input');
  if (currentSlide?.title) titleInput.value = currentSlide.title;

  const followOpt = document.createElement('div');
  followOpt.className = 'slide-follow-opt';
  followOpt.setAttribute('role', 'radiogroup');
  followOpt.setAttribute('aria-label', 'Chế độ xem slide của học viên');

  let followMode = currentSlide ? !!currentSlide.follow : false;

  const freeChoice = document.createElement('button');
  freeChoice.type = 'button';
  freeChoice.className = 'slide-follow-choice';
  freeChoice.dataset.follow = 'false';
  freeChoice.setAttribute('role', 'radio');
  freeChoice.innerHTML = '<b>👀 Xem tự do (giám sát realtime)</b><small>Học viên tự cuộn slide · Thầy xem trực tiếp từng máy</small>';

  const lockChoice = document.createElement('button');
  lockChoice.type = 'button';
  lockChoice.className = 'slide-follow-choice';
  lockChoice.dataset.follow = 'true';
  lockChoice.setAttribute('role', 'radio');
  lockChoice.innerHTML = '<b>👁 Theo màn hình thầy (khóa trang)</b><small>Khi thầy lật trang, máy học viên nhảy theo ngay</small>';

  function syncFollowChoice() {
   freeChoice.classList.toggle('is-selected', !followMode);
   freeChoice.setAttribute('aria-checked', String(!followMode));
   lockChoice.classList.toggle('is-selected', followMode);
   lockChoice.setAttribute('aria-checked', String(followMode));
  }
  freeChoice.onclick = () => { followMode = false; syncFollowChoice(); };
  lockChoice.onclick = () => { followMode = true; syncFollowChoice(); };
  syncFollowChoice();
  followOpt.append(freeChoice, lockChoice);

  const errorEl = document.createElement('p');
  errorEl.className = 'slide-error';
  errorEl.hidden = true;

  const hintEl = document.createElement('p');
  hintEl.className = 'slide-hint';
  hintEl.textContent = 'Khi bật chế độ này, slide sẽ chiếu toàn màn hình trên máy học viên (code vẫn được giữ nguyên). Chuyển lại Thực tế hoặc Mô hình ảo bất kỳ lúc nào để học viên tiếp tục lập trình.';

  const recentWrap = document.createElement('div');
  recentWrap.className = 'slide-recent';
  const recent = loadRecent();
  if (recent.length) {
   const rTitle = document.createElement('div');
   rTitle.className = 'slide-recent-title';
   rTitle.textContent = 'Slide đã chiếu gần đây';
   const rList = document.createElement('div');
   rList.className = 'slide-recent-list';
   for (const item of recent) {
    const info = analyzeSlideUrl(item.url);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'slide-recent-item';
    btn.innerHTML = '<b></b><span></span>';
    btn.querySelector('b').textContent = (info?.badge ? '[' + info.badge + '] ' : '') + (item.title || deriveTitle(item.url));
    btn.querySelector('span').textContent = item.url;
    btn.onclick = () => {
     urlInput.value = item.url;
     titleInput.value = item.title || '';
     updateKind();
     errorEl.hidden = true;
    };
    rList.append(btn);
   }
   recentWrap.append(rTitle, rList);
  }

  const foot = document.createElement('div');
  foot.className = 'slide-modal-foot';

  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'slide-btn-clear';
  clearBtn.textContent = '↩ Tắt slide · Quay lại lập trình';
  clearBtn.hidden = !onClear;
  clearBtn.onclick = () => {
   onClear?.();
   close();
  };

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'slide-btn-cancel';
  cancelBtn.textContent = 'Hủy';
  cancelBtn.onclick = () => close();

  const sendBtn = document.createElement('button');
  sendBtn.type = 'button';
  sendBtn.className = 'slide-btn-send';
  sendBtn.textContent = '📑 Chiếu slide toàn màn hình';

  function updateKind() {
   const info = analyzeSlideUrl(urlInput.value);
   if (info) {
    kindBadge.textContent = info.badge;
    kindBadge.hidden = false;
   } else {
    kindBadge.hidden = true;
   }
  }

  function submit() {
   const info = analyzeSlideUrl(urlInput.value);
   if (!info) {
    errorEl.textContent = 'Vui lòng nhập đường dẫn hợp lệ (bắt đầu bằng https://, http:// hoặc /).';
    errorEl.hidden = false;
    urlInput.focus();
    return;
   }
   const title = titleInput.value.trim().slice(0, 80) || deriveTitle(info.url);
   const startPage = currentSlide?.url === info.url
    ? Math.max(1, parseInt(currentSlide.page, 10) || 1)
    : 1;
   saveRecent(info.url, title);
   onSend?.({
    url: info.url,
    title,
    at: Date.now(),
    follow: !!followMode,
    page: startPage
   });
   close();
  }

  let uploading = false;

  function setUploadStatus(text, state) {
   uploadStatus.textContent = text || '';
   uploadStatus.hidden = !text;
   uploadStatus.classList.toggle('is-busy', state === 'busy');
   uploadStatus.classList.toggle('is-ok', state === 'ok');
   uploadStatus.classList.toggle('is-err', state === 'err');
  }

  async function uploadPdfFile(file) {
   if (!file || uploading) return;
   const name = file.name || 'slide.pdf';
   const looksPdf = file.type === 'application/pdf' || /\.pdf$/i.test(name);
   if (!looksPdf) {
    setUploadStatus('Chỉ hỗ trợ tệp định dạng PDF (.pdf).', 'err');
    return;
   }
   if (file.size > MAX_UPLOAD_PDF_BYTES) {
    setUploadStatus('File PDF vượt quá giới hạn 25 MB. Vui lòng nén nhỏ hơn rồi thử lại.', 'err');
    return;
   }

   uploading = true;
   uploadBtn.disabled = true;
   sendBtn.disabled = true;
   errorEl.hidden = true;
   setUploadStatus(`Đang tải lên ${name}…`, 'busy');

   try {
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch('/studio/slide-upload', { method: 'POST', body: fd });
    let data = null;
    try { data = await res.json(); } catch {}
    if (!res.ok || !data?.url) {
     const msg = data?.error
      || (res.status === 413 ? 'File PDF vượt quá giới hạn 25 MB.' : (res.status === 400 || res.status === 415 ? 'File không phải định dạng PDF hợp lệ.' : 'Không tải được file lên máy chủ. Vui lòng thử lại.'));
     setUploadStatus(msg, 'err');
     return;
    }

    urlInput.value = data.url;
    const uploadedTitle = String(data.title || '').trim() || name.replace(/\.pdf$/i, '');
    if (!titleInput.value.trim() && uploadedTitle) {
     titleInput.value = uploadedTitle.slice(0, 80);
    }
    updateKind();
    errorEl.hidden = true;
    setUploadStatus(`✓ Đã tải "${uploadedTitle}" — sẵn sàng chiếu & theo dõi realtime!`, 'ok');
   } catch {
    setUploadStatus('Lỗi kết nối khi tải file PDF. Vui lòng thử lại.', 'err');
   } finally {
    uploading = false;
    uploadBtn.disabled = false;
    sendBtn.disabled = false;
    fileInput.value = '';
   }
  }

  uploadBtn.onclick = () => { if (!uploading) fileInput.click(); };
  fileInput.addEventListener('change', () => {
   const file = fileInput.files?.[0];
   if (file) uploadPdfFile(file);
  });

  uploadBox.addEventListener('dragenter', e => {
   e.preventDefault();
   if (!uploading) uploadBox.classList.add('is-dragover');
  });
  uploadBox.addEventListener('dragover', e => {
   e.preventDefault();
   if (!uploading) uploadBox.classList.add('is-dragover');
  });
  uploadBox.addEventListener('dragleave', e => {
   if (!uploadBox.contains(e.relatedTarget)) uploadBox.classList.remove('is-dragover');
  });
  uploadBox.addEventListener('drop', e => {
   e.preventDefault();
   uploadBox.classList.remove('is-dragover');
   const file = e.dataTransfer?.files?.[0];
   if (file) uploadPdfFile(file);
  });

  sendBtn.onclick = submit;
  urlInput.addEventListener('input', () => { errorEl.hidden = true; updateKind(); });
  urlInput.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
  titleInput.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });

  foot.append(clearBtn, cancelBtn, sendBtn);
  body.append(uploadBox, urlField, titleField, followOpt, errorEl, hintEl);
  if (recent.length) body.append(recentWrap);
  box.append(head, body, foot);
  overlay.append(box);

  function close() {
   document.removeEventListener('keydown', onKey, true);
   overlay.remove();
   if (modalEl === overlay) modalEl = null;
  }
  function onKey(e) {
   if (e.key === 'Escape') { e.stopPropagation(); close(); }
  }
  head.querySelector('.slide-modal-close').onclick = close;
  overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
  document.addEventListener('keydown', onKey, true);

  document.body.append(overlay);
  modalEl = overlay;
  updateKind();
  setTimeout(() => { urlInput.focus(); urlInput.select(); }, 20);
 }

 /* =========================================================
    Full-Screen Slide Stage (Student & Teacher Workspace)
    ========================================================= */
 function createStage({ container, role, onChangeSlide, onExitSlide, onProgress, onToggleFollow, onTeacherPage } = {}) {
  let destroyed = false;
  let current = null;
  let currentInfo = null;
  let loadSeq = 0;

  // Viewer mode state
  let useAlt = false;
  let usingPdf = false;
  let manualIframe = false;
  let viewMode = 'scroll'; // 'scroll' | 'single'
  let savedViewModeBeforeFollow = 'scroll';
  let wasFollowing = false;

  // PDF.js state
  let pdfDoc = null;
  let pdfLoadingTask = null;
  let pdfFetchCtrl = null;
  let iframeFallbackReason = '';
  let totalPages = 0;
  let currentPage = 1;
  let defaultRatio = 16 / 9;
  let pageEls = [];
  const pageRatios = new Map();
  const pageStates = new Map(); // pageNum -> { renderTask, renderKey, canvas, rendering, gen }
  const thumbCache = new Map(); // pageNum -> jpeg dataUrl
  let intersectionObs = null;
  let resizeObs = null;
  let resizeTimer = null;
  let scrollRaf = 0;
  let programmaticScrollUntil = 0;

  // Progress, live mirroring & teacher page broadcast state
  let progressSeq = 0;
  let progressTimer = null;
  let scrollThrottleTimer = null;
  let scrollTrailingTimer = null;
  let lastScrollEmitAt = 0;
  let lastProgress = null;
  let lastReportedKey = '';
  let teacherPageTimer = null;
  let lastTeacherPageKey = '';
  let teacherManualUntil = 0;
  let lastMirroredProgress = null;
  let lastMirroredLabel = '';
  const thumbCanvas = document.createElement('canvas');
  const thumbCtx = thumbCanvas.getContext('2d');

  const isStudentFollowing = () => role !== 'teacher' && !!current?.follow;

  /* ---------- DOM Structure ---------- */
  const stage = document.createElement('div');
  stage.className = 'slide-stage ' + (role === 'teacher' ? 'is-teacher' : 'is-student');
  stage.hidden = true;

  const bar = document.createElement('div');
  bar.className = 'slide-stage-bar';

  const titleEl = document.createElement('div');
  titleEl.className = 'slide-stage-title';
  titleEl.innerHTML = '<span class="slide-stage-badge">Slide</span><strong></strong>';
  const badgeEl = titleEl.querySelector('.slide-stage-badge');
  const titleTextEl = titleEl.querySelector('strong');

  // Compact Page Navigator
  const navEl = document.createElement('div');
  navEl.className = 'slide-stage-nav';
  navEl.setAttribute('aria-label', 'Điều hướng trang slide');

  const navPrevBtn = document.createElement('button');
  navPrevBtn.type = 'button';
  navPrevBtn.className = 'slide-nav-btn slide-nav-prev';
  navPrevBtn.textContent = '◀';
  navPrevBtn.title = 'Trang trước';
  navPrevBtn.setAttribute('aria-label', 'Trang trước');

  const navPageWrap = document.createElement('label');
  navPageWrap.className = 'slide-nav-page';
  navPageWrap.title = 'Nhập số trang để chuyển nhanh';

  const navPrefix = document.createElement('span');
  navPrefix.className = 'slide-nav-prefix';
  navPrefix.textContent = 'Trang';

  const navInput = document.createElement('input');
  navInput.type = 'number';
  navInput.className = 'slide-nav-input';
  navInput.min = '1';
  navInput.step = '1';
  navInput.value = '1';
  navInput.setAttribute('inputmode', 'numeric');
  navInput.setAttribute('aria-label', 'Số trang hiện tại');

  const navTotalEl = document.createElement('span');
  navTotalEl.className = 'slide-nav-total';
  navTotalEl.textContent = '/ 1';
  navTotalEl.hidden = true;

  navPageWrap.append(navPrefix, navInput, navTotalEl);

  const navNextBtn = document.createElement('button');
  navNextBtn.type = 'button';
  navNextBtn.className = 'slide-nav-btn slide-nav-next';
  navNextBtn.textContent = '▶';
  navNextBtn.title = 'Trang sau';
  navNextBtn.setAttribute('aria-label', 'Trang sau');

  navEl.append(navPrevBtn, navPageWrap, navNextBtn);

  // Toolbar Actions
  const tools = document.createElement('div');
  tools.className = 'slide-stage-tools';

  const modeBtn = document.createElement('button');
  modeBtn.type = 'button';
  modeBtn.className = 'slide-mode-btn';
  modeBtn.textContent = '📄 Từng trang';
  modeBtn.title = 'Chuyển chế độ xem từng trang / cuộn dọc';
  modeBtn.setAttribute('aria-pressed', 'false');
  modeBtn.hidden = true;

  const switchBtn = document.createElement('button');
  switchBtn.type = 'button';
  switchBtn.className = 'slide-switch-btn';
  switchBtn.title = 'Đổi trình xem nếu slide chưa hiển thị';
  switchBtn.textContent = '🔄 Đổi trình xem';

  const openTabBtn = document.createElement('a');
  openTabBtn.className = 'slide-stage-link';
  openTabBtn.target = '_blank';
  openTabBtn.rel = 'noopener noreferrer';
  openTabBtn.title = 'Mở trong tab mới';
  openTabBtn.textContent = '↗ Tab mới';

  if (role === 'teacher') {
   tools.append(modeBtn, switchBtn, openTabBtn);
  } else {
   tools.append(modeBtn);
  }

  let followBtn = null;
  let followBannerEl = null;
  let mirrorBannerEl = null;

  if (role === 'teacher') {
   mirrorBannerEl = document.createElement('span');
   mirrorBannerEl.className = 'slide-mirror-banner';
   mirrorBannerEl.hidden = true;

   followBtn = document.createElement('button');
   followBtn.type = 'button';
   followBtn.className = 'slide-stage-follow';
   followBtn.setAttribute('aria-pressed', 'false');
   followBtn.textContent = '👁 Tự do lướt';
   followBtn.onclick = () => {
    if (!current) return;
    const nextFollow = !current.follow;
    current.follow = nextFollow;
    if (nextFollow) clearMirrorState();
    syncFollowUI();
    onToggleFollow?.(nextFollow, currentPage);
   };

   const changeBtn = document.createElement('button');
   changeBtn.type = 'button';
   changeBtn.className = 'slide-stage-change';
   changeBtn.textContent = '📑 Đổi slide';
   changeBtn.onclick = () => onChangeSlide?.();

   const exitBtn = document.createElement('button');
   exitBtn.type = 'button';
   exitBtn.className = 'slide-stage-exit';
   exitBtn.textContent = '↩ Quay lại lập trình';
   exitBtn.onclick = () => onExitSlide?.();

   tools.append(followBtn, changeBtn, exitBtn);
   bar.append(titleEl, mirrorBannerEl, navEl, tools);
  } else {
   followBannerEl = document.createElement('span');
   followBannerEl.className = 'slide-follow-banner';
   followBannerEl.textContent = '👁 Theo màn hình giáo viên';
   followBannerEl.hidden = true;
   bar.append(titleEl, followBannerEl, navEl, tools);
  }

  // Body: Iframe + PDF.js Reader + Single-Slide Controls + Loader
  const body = document.createElement('div');
  body.className = 'slide-stage-body';

  const iframe = document.createElement('iframe');
  iframe.className = 'slide-stage-iframe';
  iframe.title = 'Slide bài học toàn màn hình';
  iframe.allow = 'fullscreen';
  iframe.setAttribute('referrerpolicy', 'no-referrer-when-downgrade');

  const pdfView = document.createElement('div');
  pdfView.className = 'slide-pdf-view is-scroll';
  pdfView.tabIndex = -1;
  pdfView.hidden = true;

  const pdfPagesEl = document.createElement('div');
  pdfPagesEl.className = 'slide-pdf-pages';
  pdfView.append(pdfPagesEl);

  const singleControls = document.createElement('div');
  singleControls.className = 'slide-single-controls';
  singleControls.hidden = true;

  const singlePrevBtn = document.createElement('button');
  singlePrevBtn.type = 'button';
  singlePrevBtn.className = 'slide-single-btn slide-single-prev';
  singlePrevBtn.textContent = '◀ Trước';

  const singleStatusEl = document.createElement('span');
  singleStatusEl.className = 'slide-single-status';
  singleStatusEl.textContent = 'Trang 1 / 1';

  const singleNextBtn = document.createElement('button');
  singleNextBtn.type = 'button';
  singleNextBtn.className = 'slide-single-btn slide-single-next';
  singleNextBtn.textContent = 'Sau ▶';

  singleControls.append(singlePrevBtn, singleStatusEl, singleNextBtn);

  const loadingEl = document.createElement('div');
  loadingEl.className = 'slide-pdf-loading';
  loadingEl.hidden = true;
  loadingEl.innerHTML = '<span class="slide-pdf-spinner" aria-hidden="true"></span><span>Đang tải slide…</span>';

  let noticeEl = null;
  if (role === 'teacher') {
   noticeEl = document.createElement('div');
   noticeEl.className = 'slide-stage-notice';
   noticeEl.setAttribute('role', 'status');
   noticeEl.hidden = true;
  }

  body.append(iframe, pdfView, singleControls, loadingEl);
  if (noticeEl) stage.append(bar, noticeEl, body);
  else stage.append(bar, body);
  (container || document.body).append(stage);

  /* ---------- Thumbnail Capture & Continuous Progress Reporting ---------- */
  function computeScrollRatio() {
   if (!usingPdf || totalPages <= 0) return 0;
   if (viewMode === 'scroll') {
    const maxScroll = Math.max(0, pdfView.scrollHeight - pdfView.clientHeight);
    return maxScroll > 0 ? Math.max(0, Math.min(1, pdfView.scrollTop / maxScroll)) : 0;
   }
   return totalPages > 1 ? Math.max(0, Math.min(1, (currentPage - 1) / (totalPages - 1))) : 0;
  }

  function computePercent(page, total, scrollRatio) {
   if (!usingPdf || total <= 0) return 0;
   if (viewMode === 'scroll') {
    const maxScroll = Math.max(0, pdfView.scrollHeight - pdfView.clientHeight);
    if (maxScroll > 20) return Math.round(scrollRatio * 100);
   }
   return Math.round((page / total) * 100);
  }

  function drawCenteredCanvas(srcCanvas) {
   if (!srcCanvas || !srcCanvas.width || !srcCanvas.height || !thumbCtx) return false;
   const scale = Math.min(THUMB_W / srcCanvas.width, THUMB_H / srcCanvas.height);
   const dw = Math.max(1, Math.round(srcCanvas.width * scale));
   const dh = Math.max(1, Math.round(srcCanvas.height * scale));
   const dx = Math.round((THUMB_W - dw) * 0.5);
   const dy = Math.round((THUMB_H - dh) * 0.5);
   thumbCtx.fillStyle = '#ffffff';
   thumbCtx.fillRect(dx, dy, dw, dh);
   thumbCtx.drawImage(srcCanvas, dx, dy, dw, dh);
   return true;
  }

  function captureViewportThumb() {
   if (typeof onProgress !== 'function') return undefined;
   if (!usingPdf || !thumbCtx) return undefined;
   try {
    thumbCanvas.width = THUMB_W;
    thumbCanvas.height = THUMB_H;
    thumbCtx.fillStyle = '#182a42';
    thumbCtx.fillRect(0, 0, THUMB_W, THUMB_H);

    if (viewMode === 'single') {
     const activeCanvas = pageStates.get(currentPage)?.canvas;
     if (!drawCenteredCanvas(activeCanvas)) return undefined;
    } else {
     const viewRect = pdfView.getBoundingClientRect();
     let drawn = 0;
     if (viewRect && viewRect.width > 0 && viewRect.height > 0) {
      const vw = Math.max(1, viewRect.width);
      const vh = Math.max(1, viewRect.height);
      const s = Math.min(THUMB_W / vw, THUMB_H / vh);
      const ox = (THUMB_W - vw * s) * 0.5;
      const oy = (THUMB_H - vh * s) * 0.5;

      thumbCtx.save();
      thumbCtx.beginPath();
      thumbCtx.rect(ox, oy, vw * s, vh * s);
      thumbCtx.clip();

      for (const [pageNum, st] of pageStates) {
       const srcCanvas = st?.canvas;
       if (!srcCanvas || !srcCanvas.width || !srcCanvas.height) continue;
       let r = srcCanvas.getBoundingClientRect?.();
       if (!r || r.width <= 0 || r.height <= 0) {
        r = pageEls[pageNum - 1]?.getBoundingClientRect?.();
       }
       if (!r || r.width <= 0 || r.height <= 0) continue;
       if (r.bottom <= viewRect.top || r.top >= viewRect.bottom || r.right <= viewRect.left || r.left >= viewRect.right) {
        continue;
       }
       const dx = ox + (r.left - viewRect.left) * s;
       const dy = oy + (r.top - viewRect.top) * s;
       const dw = r.width * s;
       const dh = r.height * s;
       thumbCtx.fillStyle = '#ffffff';
       thumbCtx.fillRect(dx, dy, dw, dh);
       thumbCtx.drawImage(srcCanvas, dx, dy, dw, dh);
       drawn++;
      }
      thumbCtx.restore();
     }
     if (drawn === 0) {
      const fallbackCanvas = pageStates.get(currentPage)?.canvas;
      if (!drawCenteredCanvas(fallbackCanvas)) return undefined;
     }
    }

    const dataUrl = thumbCanvas.toDataURL('image/jpeg', THUMB_QUALITY);
    return (typeof dataUrl === 'string' && dataUrl.length <= THUMB_MAX_LEN) ? dataUrl : undefined;
   } catch {
    return undefined;
   }
  }

  function buildProgressPayload(page, total, scrollRatio, thumb) {
   const safeTotal = total > 0 ? total : 0;
   const safePage = Math.max(1, safeTotal > 0 ? Math.min(page, safeTotal) : page);
   const roundedRatio = Math.round(Math.max(0, Math.min(1, scrollRatio)) * 10000) / 10000;
   const payload = {
    page: safePage,
    total: safeTotal,
    percent: computePercent(safePage, safeTotal, scrollRatio),
    scrollRatio: roundedRatio,
    seq: ++progressSeq,
    at: Date.now()
   };
   if (thumb && thumb.length <= THUMB_MAX_LEN) payload.thumb = thumb;
   return payload;
  }

  function clearProgressTimers() {
   clearTimeout(progressTimer);
   progressTimer = null;
   clearTimeout(scrollThrottleTimer);
   scrollThrottleTimer = null;
   clearTimeout(scrollTrailingTimer);
   scrollTrailingTimer = null;
  }

  function emitProgressNow({ force = false } = {}) {
   clearProgressTimers();
   if (destroyed || !current || stage.hidden) return;
   const total = usingPdf ? totalPages : 0;
   const page = currentPage;
   const scrollRatio = computeScrollRatio();
   let thumb;
   if (usingPdf && typeof onProgress === 'function') {
    thumb = captureViewportThumb();
    if (!thumb && viewMode === 'single') {
     thumb = thumbCache.get(page);
    } else if (thumb && viewMode === 'single') {
     thumbCache.set(page, thumb);
    }
   }
   const ratioBucket = Math.round(scrollRatio * 200);
   const reportKey = `${current.url}|${current.at || 0}|${page}|${total}|${ratioBucket}|${thumb ? 1 : 0}`;
   if (!force && reportKey === lastReportedKey) return;
   lastReportedKey = reportKey;
   const payload = buildProgressPayload(page, total, scrollRatio, thumb);
   lastProgress = payload;
   if (typeof onProgress === 'function') {
    try { onProgress(payload); } catch {}
   }
  }

  function scheduleProgressReport(delay = PROGRESS_DEBOUNCE_MS) {
   clearTimeout(progressTimer);
   progressTimer = setTimeout(() => {
    progressTimer = null;
    emitProgressNow();
   }, delay);
  }

  function scheduleLiveScrollProgress() {
   if (destroyed || typeof onProgress !== 'function') return;
   const now = Date.now();
   const elapsed = now - lastScrollEmitAt;
   if (elapsed >= SCROLL_THROTTLE_MS) {
    clearTimeout(scrollThrottleTimer);
    scrollThrottleTimer = null;
    lastScrollEmitAt = now;
    emitProgressNow();
   } else if (!scrollThrottleTimer) {
    scrollThrottleTimer = setTimeout(() => {
     scrollThrottleTimer = null;
     lastScrollEmitAt = Date.now();
     emitProgressNow();
    }, SCROLL_THROTTLE_MS - elapsed);
   }
   clearTimeout(scrollTrailingTimer);
   scrollTrailingTimer = setTimeout(() => {
    scrollTrailingTimer = null;
    lastScrollEmitAt = Date.now();
    emitProgressNow();
   }, SCROLL_TRAILING_MS);
  }

  function clearMirrorState() {
   lastMirroredProgress = null;
   lastMirroredLabel = '';
   if (mirrorBannerEl) mirrorBannerEl.hidden = true;
   stage.classList.remove('is-mirroring');
  }

  function applyMirroredViewport(progress) {
   if (destroyed || role !== 'teacher' || !current || current.follow || !progress) return;
   if (Date.now() <= teacherManualUntil) return;
   const pNum = Math.max(1, parseInt(progress.page, 10) || 1);
   if (usingPdf && totalPages > 0) {
    if (typeof progress.scrollRatio === 'number' && Number.isFinite(progress.scrollRatio) && viewMode === 'scroll') {
     const ratio = Math.max(0, Math.min(1, progress.scrollRatio));
     const maxScroll = Math.max(0, pdfView.scrollHeight - pdfView.clientHeight);
     const targetTop = ratio * maxScroll;
     programmaticScrollUntil = Date.now() + 300;
     pdfView.scrollTop = targetTop;
     const clampedPage = Math.max(1, Math.min(totalPages, pNum));
     currentPage = clampedPage;
     setActivePageClass(currentPage);
     syncNavUI();
     renderWindow(loadSeq);
    } else {
     goToPage(pNum, { immediate: false, scroll: true, fromSync: true });
    }
   } else if (loadingEl.hidden) {
    const clampedPage = Math.max(1, Math.min(999, pNum));
    if (clampedPage !== currentPage) {
     currentPage = clampedPage;
     renderIframeSrc();
     syncNavUI();
    }
   }
  }

  function mirrorStudentProgress(progress, studentLabel) {
   if (destroyed || role !== 'teacher') return;
   const hasValid = !!(progress && (Number(progress.page) >= 1 || typeof progress.scrollRatio === 'number'));
   if (!current || current.follow || !hasValid) {
    clearMirrorState();
    return;
   }
   lastMirroredProgress = progress;
   lastMirroredLabel = typeof studentLabel === 'string' ? studentLabel : '';
   const pNum = Math.max(1, parseInt(progress.page, 10) || 1);
   const pTotal = parseInt(progress.total, 10) || (usingPdf ? totalPages : 0);
   const who = lastMirroredLabel || 'Học viên';
   if (mirrorBannerEl) {
    mirrorBannerEl.textContent = `🟢 Đang xem ${who} · Trang ${pNum}${pTotal > 0 ? '/' + pTotal : ''}`;
    mirrorBannerEl.hidden = false;
   }
   stage.classList.add('is-mirroring');
   applyMirroredViewport(progress);
  }

  function emitTeacherPageNow() {
   clearTimeout(teacherPageTimer);
   teacherPageTimer = null;
   if (destroyed || role !== 'teacher' || !current || stage.hidden) return;
   if (typeof onTeacherPage !== 'function') return;
   const total = usingPdf ? totalPages : 0;
   const page = currentPage;
   const key = `${current.url}|${page}|${total}`;
   if (key === lastTeacherPageKey) return;
   lastTeacherPageKey = key;
   current.page = page;
   try { onTeacherPage(page, total); } catch {}
  }

  function scheduleTeacherPage(delay = TEACHER_PAGE_DEBOUNCE_MS) {
   if (role !== 'teacher' || typeof onTeacherPage !== 'function') return;
   clearTimeout(teacherPageTimer);
   teacherPageTimer = setTimeout(() => {
    teacherPageTimer = null;
    emitTeacherPageNow();
   }, delay);
  }

  /* ---------- UI Synchronization ---------- */
  function syncNoticeUI() {
   if (!noticeEl) return;
   if (!usingPdf && iframeFallbackReason === 'drive-no-download' && current && !stage.hidden) {
    noticeEl.textContent = '⚠ File Google Drive đang bật "Chặn tải xuống" nên không đọc được vị trí cuộn của học viên. Để xem từng máy lướt realtime, bấm "📑 Đổi slide" rồi chọn "📂 Tải file PDF từ máy" hoặc bật quyền tải xuống trên Google Drive.';
    noticeEl.hidden = false;
   } else {
    noticeEl.textContent = '';
    noticeEl.hidden = true;
   }
  }

  function syncFollowUI() {
   if (role === 'teacher') {
    if (!followBtn) return;
    const on = !!current?.follow;
    followBtn.textContent = on ? '👁 Theo thầy: BẬT' : '👁 Tự do lướt';
    followBtn.setAttribute('aria-pressed', String(on));
    followBtn.classList.toggle('is-active', on);
    followBtn.title = on
     ? 'Học viên đang tự động theo trang của giáo viên — bấm để cho học viên tự lướt'
     : 'Học viên đang tự do lướt — bấm để bật chế độ theo màn hình giáo viên';
   } else {
    const following = isStudentFollowing();
    stage.classList.toggle('is-following', following);
    pdfView.classList.toggle('is-locked-scroll', following);
    if (followBannerEl) followBannerEl.hidden = !following;
    if (usingPdf) singleControls.hidden = following || viewMode !== 'single';
   }
  }

  function syncNavUI() {
   const hasPdfTotal = usingPdf && totalPages > 0;
   const locked = isStudentFollowing();
   navInput.disabled = locked;
   if (hasPdfTotal) {
    navInput.max = String(totalPages);
    navTotalEl.textContent = '/ ' + totalPages;
    navTotalEl.hidden = false;
    navPrevBtn.disabled = locked || currentPage <= 1;
    navNextBtn.disabled = locked || currentPage >= totalPages;
    singlePrevBtn.disabled = locked || currentPage <= 1;
    singleNextBtn.disabled = locked || currentPage >= totalPages;
    singleStatusEl.textContent = `Trang ${currentPage} / ${totalPages}`;
   } else {
    navInput.removeAttribute('max');
    navTotalEl.hidden = true;
    navPrevBtn.disabled = locked || currentPage <= 1;
    navNextBtn.disabled = locked;
   }
   if (document.activeElement !== navInput) {
    navInput.value = String(currentPage);
   }
  }

  function syncToolbarButtons() {
   if (!currentInfo) return;
   const locked = isStudentFollowing();
   if (usingPdf && pdfDoc) {
    modeBtn.hidden = false;
    modeBtn.disabled = locked;
    const isSingle = viewMode === 'single';
    modeBtn.textContent = isSingle ? '📜 Cuộn dọc' : '📄 Từng trang';
    modeBtn.title = isSingle ? 'Chuyển sang chế độ cuộn dọc liên tục' : 'Chuyển sang chế độ trình chiếu từng trang';
    modeBtn.setAttribute('aria-pressed', String(isSingle));
    modeBtn.dataset.mode = viewMode;

    switchBtn.hidden = false;
    switchBtn.disabled = locked;
    switchBtn.textContent = '🔄 Trình xem gốc';
    switchBtn.title = 'Chuyển sang trình xem gốc (iframe)';
   } else if (manualIframe && pdfDoc) {
    modeBtn.hidden = true;
    modeBtn.disabled = false;
    switchBtn.hidden = false;
    switchBtn.disabled = false;
    switchBtn.textContent = '📄 Trình xem PDF';
    switchBtn.title = 'Quay lại trình xem PDF nhanh';
   } else {
    modeBtn.hidden = true;
    modeBtn.disabled = false;
    switchBtn.disabled = false;
    switchBtn.textContent = '🔄 Đổi trình xem';
    switchBtn.title = 'Đổi trình xem nếu slide chưa hiển thị';
    switchBtn.hidden = !currentInfo.altUrl || currentInfo.altUrl === currentInfo.embedUrl;
   }
  }

  /* ---------- PDF.js Cleanup & Rendering ---------- */
  function cancelPageRender(pageNum) {
   const st = pageStates.get(pageNum);
   if (!st) return;
   if (st.renderTask) {
    try { st.renderTask.cancel(); } catch {}
    st.renderTask = null;
   }
   st.rendering = false;
  }

  function evictPageCanvas(pageNum) {
   const st = pageStates.get(pageNum);
   if (!st) return;
   cancelPageRender(pageNum);
   if (st.canvas) {
    st.canvas.width = 0;
    st.canvas.height = 0;
    st.canvas.remove();
    st.canvas = null;
   }
   st.renderKey = '';
   const el = pageEls[pageNum - 1];
   if (el) el.classList.remove('is-rendered');
  }

  function cleanupPdf() {
   clearProgressTimers();
   clearTimeout(teacherPageTimer);
   teacherPageTimer = null;
   clearTimeout(resizeTimer);
   resizeTimer = null;
   if (scrollRaf) {
    cancelAnimationFrame(scrollRaf);
    scrollRaf = 0;
   }
   if (intersectionObs) {
    intersectionObs.disconnect();
    intersectionObs = null;
   }
   for (const pageNum of pageStates.keys()) {
    evictPageCanvas(pageNum);
   }
   pageStates.clear();
   pageRatios.clear();
   thumbCache.clear();
   pageEls = [];
   pdfPagesEl.replaceChildren();
   if (pdfFetchCtrl) {
    try { pdfFetchCtrl.abort(); } catch {}
    pdfFetchCtrl = null;
   }
   if (pdfLoadingTask) {
    try { pdfLoadingTask.destroy(); } catch {}
    pdfLoadingTask = null;
   }
   if (pdfDoc) {
    try { pdfDoc.destroy(); } catch {}
    pdfDoc = null;
   }
   totalPages = 0;
   usingPdf = false;
   manualIframe = false;
   pdfView.hidden = true;
   singleControls.hidden = true;
   loadingEl.hidden = true;
  }

  function computeSingleBox() {
   const ctrlPos = singleControls.hidden ? '' : getComputedStyle(singleControls).position;
   const overlayClearance = (ctrlPos === 'absolute' || ctrlPos === 'fixed')
    ? ((singleControls.offsetHeight || 48) + 24)
    : 0;
   const viewW = pdfView.clientWidth || Math.min(window.innerWidth || 1024, 1280);
   const viewH = pdfView.clientHeight || Math.max(300, (window.innerHeight || 720) - 110);
   return {
    boxW: Math.max(240, viewW - 32),
    boxH: Math.max(180, viewH - 28 - overlayClearance)
   };
  }

  async function renderPage(pageNum, seq, { force = false } = {}) {
   if (destroyed || seq !== loadSeq || !pdfDoc || !usingPdf) return;
   if (pageNum < 1 || pageNum > totalPages) return;
   const pageEl = pageEls[pageNum - 1];
   if (!pageEl) return;

   let st = pageStates.get(pageNum);
   if (!st) {
    st = { renderTask: null, renderKey: '', canvas: null, rendering: false, gen: 0 };
    pageStates.set(pageNum, st);
   }

   let page;
   try {
    page = await pdfDoc.getPage(pageNum);
   } catch {
    return;
   }
   if (destroyed || seq !== loadSeq || !pdfDoc || !usingPdf) return;

   const baseVp = page.getViewport({ scale: 1 });
   if (!baseVp || baseVp.width <= 0 || baseVp.height <= 0) return;

   const ratio = baseVp.width / baseVp.height;
   if (pageRatios.get(pageNum) !== ratio) {
    pageRatios.set(pageNum, ratio);
    pageEl.style.aspectRatio = `${baseVp.width} / ${baseVp.height}`;
   }

   const dpr = Math.min(window.devicePixelRatio || 1, 2);
   let cssW, cssH, scale;

   if (viewMode === 'single') {
    const { boxW, boxH } = computeSingleBox();
    scale = Math.min(boxW / baseVp.width, boxH / baseVp.height);
    cssW = Math.max(120, Math.floor(baseVp.width * scale));
    cssH = Math.max(90, Math.floor(baseVp.height * scale));
    if (pageNum === currentPage) {
     pageEl.style.width = cssW + 'px';
     pageEl.style.height = cssH + 'px';
    }
   } else {
    const rawW = pageEl.clientWidth || Math.min(Math.max((pdfView.clientWidth || window.innerWidth || 960) - 32, 280), 1120);
    cssW = Math.max(240, Math.min(rawW, 1280));
    scale = cssW / baseVp.width;
    cssH = Math.max(90, Math.round(baseVp.height * scale));
   }

   const desiredKey = `${viewMode}:${Math.round(cssW)}x${Math.round(cssH)}@${dpr.toFixed(2)}`;
   if (!force && st.renderKey === desiredKey && (st.canvas || st.rendering)) {
    return;
   }

   cancelPageRender(pageNum);
   const myGen = ++st.gen;
   st.rendering = true;
   st.renderKey = desiredKey;

   const renderVp = page.getViewport({ scale: scale * dpr });
   const nextCanvas = document.createElement('canvas');
   nextCanvas.className = 'slide-pdf-canvas';
   nextCanvas.width = Math.max(1, Math.floor(renderVp.width));
   nextCanvas.height = Math.max(1, Math.floor(renderVp.height));
   nextCanvas.style.width = '100%';
   nextCanvas.style.height = viewMode === 'single' ? '100%' : 'auto';

   const ctx = nextCanvas.getContext('2d', { alpha: false });
   if (!ctx) {
    st.rendering = false;
    return;
   }
   ctx.fillStyle = '#ffffff';
   ctx.fillRect(0, 0, nextCanvas.width, nextCanvas.height);

   const renderTask = page.render({ canvasContext: ctx, viewport: renderVp });
   st.renderTask = renderTask;

   try {
    await renderTask.promise;
   } catch {
    nextCanvas.width = 0;
    nextCanvas.height = 0;
    if (st.gen === myGen) {
     st.renderTask = null;
     st.rendering = false;
     st.renderKey = '';
    }
    return;
   }

   if (destroyed || seq !== loadSeq || !pdfDoc || !usingPdf || st.gen !== myGen) {
    nextCanvas.width = 0;
    nextCanvas.height = 0;
    return;
   }

   st.renderTask = null;
   st.rendering = false;

   const hadCanvas = !!st.canvas;
   if (st.canvas) {
    st.canvas.width = 0;
    st.canvas.height = 0;
    st.canvas.replaceWith(nextCanvas);
   } else {
    pageEl.prepend(nextCanvas);
   }
   st.canvas = nextCanvas;
   pageEl.classList.add('is-rendered');

   if (typeof onProgress === 'function' && lastProgress && !progressTimer && !scrollThrottleTimer && !scrollTrailingTimer) {
    // If active page had no thumb yet, or an adjacent visible scroll-mode page just rendered, refresh composite thumb
    if (pageNum === currentPage && !lastProgress.thumb) {
     emitProgressNow({ force: true });
    } else if (!hadCanvas && viewMode === 'scroll' && Math.abs(pageNum - currentPage) <= 1) {
     emitProgressNow({ force: true });
    }
   }
  }

  function renderWindow(seq, { force = false } = {}) {
   if (destroyed || seq !== loadSeq || !pdfDoc || !usingPdf) return;
   const keepRadius = viewMode === 'single' ? 1 : 4;
   const renderOrder = viewMode === 'single'
    ? [currentPage, currentPage + 1, currentPage - 1]
    : [currentPage, currentPage + 1, currentPage - 1, currentPage + 2, currentPage - 2];

   for (const pageNum of Array.from(pageStates.keys())) {
    if (Math.abs(pageNum - currentPage) > keepRadius) {
     evictPageCanvas(pageNum);
    }
   }

   for (const p of renderOrder) {
    if (p >= 1 && p <= totalPages) {
     renderPage(p, seq, { force });
    }
   }
  }

  function applySinglePageVisibility() {
   for (let i = 0; i < pageEls.length; i++) {
    const p = i + 1;
    const el = pageEls[i];
    const active = p === currentPage;
    el.hidden = !active;
    el.classList.toggle('is-active', active);
   }
  }

  function detectScrollActivePage() {
   if (!usingPdf || viewMode !== 'scroll' || !pageEls.length) return currentPage;
   const maxScroll = pdfView.scrollHeight - pdfView.clientHeight;
   if (maxScroll > 20) {
    if (pdfView.scrollTop <= 2) return 1;
    if (pdfView.scrollTop >= maxScroll - 4) return totalPages;
   }
   const viewRect = pdfView.getBoundingClientRect();
   const centerY = viewRect.top + viewRect.height * 0.5;

   // Binary search for page covering vertical center
   let lo = 0;
   let hi = pageEls.length - 1;
   while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const r = pageEls[mid].getBoundingClientRect();
    if (centerY < r.top) {
     hi = mid - 1;
    } else if (centerY > r.bottom) {
     lo = mid + 1;
    } else {
     return mid + 1;
    }
   }

   // Center fell in gap between hi and lo: pick nearest page center
   const candidates = [hi, lo].filter(i => i >= 0 && i < pageEls.length);
   let best = currentPage;
   let bestDist = Infinity;
   for (const idx of candidates) {
    const r = pageEls[idx].getBoundingClientRect();
    const dist = Math.abs((r.top + r.bottom) * 0.5 - centerY);
    if (dist < bestDist) {
     bestDist = dist;
     best = idx + 1;
    }
   }
   return best;
  }

  function setActivePageClass(page) {
   for (let i = 0; i < pageEls.length; i++) {
    pageEls[i].classList.toggle('is-active', i + 1 === page);
   }
  }

  function scrollToPageEl(targetEl, smooth) {
   if (!targetEl) return;
   const viewRect = pdfView.getBoundingClientRect();
   const pageRect = targetEl.getBoundingClientRect();
   const top = Math.max(0, pdfView.scrollTop + (pageRect.top - viewRect.top) - 12);
   pdfView.scrollTo({ top, behavior: smooth ? 'smooth' : 'auto' });
  }

  function goToPage(target, { immediate = true, scroll = true, fromSync = false } = {}) {
   if (!current) return;
   if (!fromSync && isStudentFollowing()) return;
   if (!fromSync && role === 'teacher') {
    teacherManualUntil = Date.now() + TEACHER_MANUAL_PAUSE_MS;
   }
   if (usingPdf && totalPages > 0) {
    const clamped = Math.max(1, Math.min(totalPages, Math.floor(Number(target) || 1)));
    const delta = Math.abs(clamped - currentPage);
    currentPage = clamped;
    syncNavUI();

    if (viewMode === 'single') {
     applySinglePageVisibility();
     pdfView.scrollTop = 0;
    } else {
     setActivePageClass(currentPage);
     if (scroll && pageEls[currentPage - 1]) {
      programmaticScrollUntil = Date.now() + (delta <= 2 ? 450 : 120);
      scrollToPageEl(pageEls[currentPage - 1], delta <= 2);
     }
    }

    renderWindow(loadSeq);
    if (immediate) {
     emitProgressNow();
     if (viewMode === 'scroll' && scroll && delta > 0 && delta <= 2 && role !== 'teacher') {
      scheduleProgressReport(380);
     }
    } else {
     scheduleProgressReport();
    }
    if (!fromSync && role === 'teacher') {
     if (immediate) emitTeacherPageNow();
     else scheduleTeacherPage();
    }
   } else {
    // Manual tracker or follow-sync page jump in iframe mode
    const clamped = Math.max(1, Math.min(999, Math.floor(Number(target) || 1)));
    currentPage = clamped;
    if (fromSync || role === 'teacher') {
     renderIframeSrc();
    }
    syncNavUI();
    emitProgressNow();
    if (!fromSync && role === 'teacher') {
     emitTeacherPageNow();
    }
   }
  }

  function setViewMode(nextMode, { force = false } = {}) {
   const targetMode = nextMode === 'single' ? 'single' : 'scroll';
   if (!force && isStudentFollowing()) return;
   if (viewMode === targetMode || !usingPdf || !pdfDoc) return;
   viewMode = targetMode;
   pdfView.classList.toggle('is-single', viewMode === 'single');
   pdfView.classList.toggle('is-scroll', viewMode === 'scroll');
   singleControls.hidden = isStudentFollowing() || viewMode !== 'single';
   syncToolbarButtons();
   syncNavUI();

   if (viewMode === 'single') {
    applySinglePageVisibility();
    pdfView.scrollTop = 0;
    renderWindow(loadSeq, { force: true });
    pdfView.focus({ preventScroll: true });
   } else {
    for (let i = 0; i < pageEls.length; i++) {
     const el = pageEls[i];
     el.hidden = false;
     el.style.width = '';
     el.style.height = '';
     el.classList.toggle('is-active', i + 1 === currentPage);
    }
    const seq = loadSeq;
    requestAnimationFrame(() => {
     if (destroyed || seq !== loadSeq || !usingPdf || viewMode !== 'scroll') return;
     const targetEl = pageEls[currentPage - 1];
     if (targetEl) {
      programmaticScrollUntil = Date.now() + 150;
      scrollToPageEl(targetEl, false);
     }
     renderWindow(seq, { force: true });
    });
   }
  }

  /* ---------- Iframe Viewer / Fallback ---------- */
  function buildIframeSrc() {
   if (!current || !currentInfo) return '';
   let src = (useAlt && currentInfo.altUrl) ? currentInfo.altUrl : currentInfo.embedUrl;
   if (currentInfo.kind === 'pdf' && !/docs\.google\.com\/gview/i.test(src)) {
    const base = src.split('#')[0];
    const page = Math.max(1, currentPage || 1);
    src = `${base}#page=${page}&toolbar=1&navpanes=0&view=FitH`;
   }
   return src;
  }

  function renderIframeSrc() {
   if (!current || !currentInfo) return;
   const src = buildIframeSrc();
   if (src && iframe.dataset.src !== src) {
    iframe.dataset.src = src;
    iframe.src = src;
   }
  }

  function activateIframeView({ keepPdf = false, resetPage = true } = {}) {
   if (!keepPdf) {
    cleanupPdf();
   } else {
    usingPdf = false;
    manualIframe = true;
    pdfView.hidden = true;
    singleControls.hidden = true;
    loadingEl.hidden = true;
   }
   if (resetPage) currentPage = (isStudentFollowing() || role === 'teacher')
    ? Math.max(1, parseInt(current?.page, 10) || 1)
    : 1;
   iframe.hidden = false;
   renderIframeSrc();
   syncFollowUI();
   syncToolbarButtons();
   syncNavUI();
   syncNoticeUI();
   emitProgressNow({ force: resetPage });
  }

  function restorePdfView() {
   if (!pdfDoc) return;
   manualIframe = false;
   usingPdf = true;
   iframeFallbackReason = '';
   if (totalPages > 0) {
    currentPage = Math.max(1, Math.min(totalPages, currentPage));
   }
   iframe.hidden = true;
   iframe.dataset.src = '';
   iframe.src = 'about:blank';
   pdfView.hidden = false;
   singleControls.hidden = isStudentFollowing() || viewMode !== 'single';
   syncFollowUI();
   syncToolbarButtons();
   syncNavUI();
   syncNoticeUI();
   if (viewMode === 'single') {
    applySinglePageVisibility();
    renderWindow(loadSeq, { force: true });
   } else {
    setActivePageClass(currentPage);
    const seq = loadSeq;
    requestAnimationFrame(() => {
     if (destroyed || seq !== loadSeq || !usingPdf || viewMode !== 'scroll') return;
     if (pageEls[currentPage - 1]) {
      programmaticScrollUntil = Date.now() + 150;
      scrollToPageEl(pageEls[currentPage - 1], false);
     }
     renderWindow(seq);
    });
   }
   emitProgressNow({ force: true });
  }

  /* ---------- Smart PDF Loader with Automatic Iframe Fallback ---------- */
  async function loadPdfDocument(proxyUrl, seq) {
   iframeFallbackReason = '';
   syncNoticeUI();
   loadingEl.hidden = false;
   iframe.hidden = true;
   pdfView.hidden = true;
   singleControls.hidden = true;
   modeBtn.hidden = true;
   // Allow switching to iframe early if teacher doesn't want to wait
   switchBtn.hidden = false;
   switchBtn.textContent = '🔄 Trình xem gốc';
   switchBtn.title = 'Mở bằng trình xem gốc (iframe)';

   let doc = null;
   try {
    // Load PDF.js script in parallel with fetching PDF bytes so 403/415 falls back fast
    const libPromise = loadPdfJs().then(lib => ({ lib }), err => ({ err }));

    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    pdfFetchCtrl = ctrl;
    let fetchTimer = null;
    const fetchOpts = ctrl
     ? { signal: ctrl.signal }
     : (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
      ? { signal: AbortSignal.timeout(PDF_DOC_TIMEOUT_MS) }
      : {});

    let res;
    try {
     if (ctrl) {
      fetchTimer = setTimeout(() => { try { ctrl.abort(); } catch {} }, PDF_DOC_TIMEOUT_MS);
     }
     res = await fetch(proxyUrl, fetchOpts);
    } finally {
     clearTimeout(fetchTimer);
     if (pdfFetchCtrl === ctrl) pdfFetchCtrl = null;
    }

    if (destroyed || seq !== loadSeq) return;

    if (!res.ok) {
     let errBody = null;
     try { errBody = await res.json(); } catch {}
     if (res.status === 403 && errBody?.error === 'download-disabled') {
      iframeFallbackReason = 'drive-no-download';
     }
     throw new Error('PDF fetch status ' + res.status);
    }

    const bytes = new Uint8Array(await res.arrayBuffer());
    if (destroyed || seq !== loadSeq) return;
    if (!bytes.byteLength) throw new Error('Empty PDF bytes');

    const libRes = await libPromise;
    if (destroyed || seq !== loadSeq) return;
    if (libRes.err || !libRes.lib) throw libRes.err || new Error('PDF.js unavailable');
    const pdfjsLib = libRes.lib;

    const loadingTask = pdfjsLib.getDocument({ data: bytes });
    pdfLoadingTask = loadingTask;

    let docTimer = null;
    try {
     doc = await Promise.race([
      loadingTask.promise,
      new Promise((_, reject) => {
       docTimer = setTimeout(() => reject(new Error('PDF load timeout')), PDF_DOC_TIMEOUT_MS);
      })
     ]);
    } finally {
     clearTimeout(docTimer);
    }

    if (destroyed || seq !== loadSeq) {
     try { doc.destroy(); } catch {}
     return;
    }
    pdfLoadingTask = null;

    if (!doc || !doc.numPages || doc.numPages < 1) {
     throw new Error('Empty PDF');
    }

    const firstPage = await doc.getPage(1);
    if (destroyed || seq !== loadSeq) {
     try { doc.destroy(); } catch {}
     return;
    }

    const vp1 = firstPage.getViewport({ scale: 1 });
    if (!vp1 || vp1.width <= 0 || vp1.height <= 0) {
     throw new Error('Invalid page viewport');
    }

    pdfDoc = doc;
    iframeFallbackReason = '';
    totalPages = doc.numPages;
    const mirrorSeedPage = (role === 'teacher' && !current?.follow && lastMirroredProgress)
     ? (parseInt(lastMirroredProgress.page, 10) || 1)
     : null;
    const requestedPage = Math.max(1, Math.min(totalPages, mirrorSeedPage || parseInt(current?.page, 10) || 1));
    currentPage = (isStudentFollowing() || role === 'teacher') ? requestedPage : 1;
    defaultRatio = vp1.width / vp1.height;
    pageRatios.set(1, defaultRatio);
    usingPdf = true;
    manualIframe = false;

    if (isStudentFollowing()) {
     if (!wasFollowing) savedViewModeBeforeFollow = viewMode;
     wasFollowing = true;
     viewMode = 'single';
    }

    // Build lightweight page placeholders
    const frag = document.createDocumentFragment();
    pageEls = new Array(totalPages);
    for (let i = 1; i <= totalPages; i++) {
     const wrap = document.createElement('div');
     wrap.className = 'slide-pdf-page' + (i === currentPage ? ' is-active' : '');
     wrap.dataset.page = String(i);
     wrap.style.aspectRatio = `${vp1.width} / ${vp1.height}`;

     const ph = document.createElement('span');
     ph.className = 'slide-pdf-placeholder';
     ph.textContent = `Trang ${i}`;

     const numBadge = document.createElement('span');
     numBadge.className = 'slide-pdf-num';
     numBadge.textContent = `${i} / ${totalPages}`;

     wrap.append(ph, numBadge);
     pageEls[i - 1] = wrap;
     frag.append(wrap);
    }
    pdfPagesEl.replaceChildren(frag);

    pdfView.classList.toggle('is-single', viewMode === 'single');
    pdfView.classList.toggle('is-scroll', viewMode === 'scroll');
    pdfView.hidden = false;
    singleControls.hidden = isStudentFollowing() || viewMode !== 'single';
    loadingEl.hidden = true;
    iframe.hidden = true;
    iframe.dataset.src = '';
    iframe.src = 'about:blank';

    if (viewMode === 'single') {
     applySinglePageVisibility();
     pdfView.scrollTop = 0;
    } else if (currentPage > 1 && pageEls[currentPage - 1]) {
     programmaticScrollUntil = Date.now() + 200;
     scrollToPageEl(pageEls[currentPage - 1], false);
    } else {
     pdfView.scrollTop = 0;
    }

    // Observe page intersections for lazy rendering in scroll mode
    if (typeof IntersectionObserver !== 'undefined') {
     intersectionObs = new IntersectionObserver(entries => {
      if (destroyed || seq !== loadSeq || !usingPdf || viewMode !== 'scroll' || isStudentFollowing()) return;
      let anyIntersecting = false;
      for (const entry of entries) {
       if (entry.isIntersecting) {
        anyIntersecting = true;
        const p = Number(entry.target.dataset.page);
        if (p >= 1 && p <= totalPages) renderPage(p, seq);
       }
      }
      if (anyIntersecting && Date.now() >= programmaticScrollUntil) {
       const detected = detectScrollActivePage();
       if (detected !== currentPage) {
        currentPage = detected;
        setActivePageClass(currentPage);
        syncNavUI();
        renderWindow(loadSeq);
        if (role !== 'teacher') scheduleLiveScrollProgress();
        scheduleTeacherPage();
       }
      }
     }, { root: pdfView, rootMargin: '260px 0px', threshold: [0, 0.25] });

     for (const el of pageEls) intersectionObs.observe(el);
    }

    syncFollowUI();
    syncToolbarButtons();
    syncNavUI();
    syncNoticeUI();

    if (role === 'teacher') {
     lastTeacherPageKey = `${current.url}|${currentPage}|${totalPages}`;
    }

    // Render active page first, then immediately report active page + thumbnail
    await renderPage(currentPage, seq, { force: true });
    if (destroyed || seq !== loadSeq || !usingPdf) return;
    emitProgressNow({ force: true });

    // Pre-render neighboring pages
    renderWindow(seq);

    // If teacher stage had a pending student mirror snapshot while PDF was loading, snap right to it now
    if (role === 'teacher' && !current?.follow && lastMirroredProgress) {
     applyMirroredViewport(lastMirroredProgress);
     requestAnimationFrame(() => {
      if (destroyed || seq !== loadSeq || !usingPdf || current?.follow || !lastMirroredProgress) return;
      applyMirroredViewport(lastMirroredProgress);
     });
    }

    pdfView.focus({ preventScroll: true });
   } catch {
    if (destroyed || seq !== loadSeq) {
     if (doc) { try { doc.destroy(); } catch {} }
     return;
    }
    if (doc && doc !== pdfDoc) {
     try { doc.destroy(); } catch {}
    }
    // Silent seamless fallback to iframe embed
    activateIframeView({ keepPdf: false, resetPage: true });
   }
  }

  /* ---------- Event Wiring ---------- */
  navPrevBtn.onclick = () => goToPage(currentPage - 1, { immediate: true });
  navNextBtn.onclick = () => goToPage(currentPage + 1, { immediate: true });
  singlePrevBtn.onclick = () => goToPage(currentPage - 1, { immediate: true });
  singleNextBtn.onclick = () => goToPage(currentPage + 1, { immediate: true });

  navInput.addEventListener('focus', () => navInput.select());
  function commitPageInput() {
   const val = parseInt(navInput.value, 10);
   if (Number.isFinite(val) && val >= 1) {
    goToPage(val, { immediate: true });
   } else {
    navInput.value = String(currentPage);
   }
  }
  navInput.addEventListener('keydown', e => {
   if (e.key === 'Enter') {
    e.preventDefault();
    commitPageInput();
    navInput.blur();
   } else if (e.key === 'Escape') {
    e.preventDefault();
    navInput.value = String(currentPage);
    navInput.blur();
   }
  });
  navInput.addEventListener('change', commitPageInput);

  modeBtn.onclick = () => {
   setViewMode(viewMode === 'single' ? 'scroll' : 'single');
  };

  switchBtn.onclick = () => {
   if (!currentInfo) return;
   if (isStudentFollowing() && usingPdf) return;
   if (usingPdf && pdfDoc) {
    activateIframeView({ keepPdf: true, resetPage: false });
   } else if (manualIframe && pdfDoc) {
    restorePdfView();
   } else if (!loadingEl.hidden) {
    // Student requested original iframe while PDF was still loading
    loadSeq++;
    activateIframeView({ keepPdf: false, resetPage: true });
   } else {
    useAlt = !useAlt;
    renderIframeSrc();
   }
  };

  // Track manual teacher wheel/touch scrolling so live mirroring pauses for 2.5s
  if (role === 'teacher') {
   const markTeacherManual = () => {
    if (!destroyed && !stage.hidden) {
     teacherManualUntil = Date.now() + TEACHER_MANUAL_PAUSE_MS;
    }
   };
   pdfView.addEventListener('wheel', markTeacherManual, { passive: true });
   pdfView.addEventListener('touchstart', markTeacherManual, { passive: true });
   pdfView.addEventListener('pointerdown', markTeacherManual, { passive: true });
  }

  // Scroll tracking (continuous mode — live throttled viewport mirroring for students)
  pdfView.addEventListener('scroll', () => {
   if (destroyed || !usingPdf || viewMode !== 'scroll' || isStudentFollowing()) return;
   if (scrollRaf) return;
   scrollRaf = requestAnimationFrame(() => {
    scrollRaf = 0;
    if (destroyed || !usingPdf || viewMode !== 'scroll' || isStudentFollowing()) return;
    if (Date.now() < programmaticScrollUntil) return;
    if (role === 'teacher') {
     teacherManualUntil = Date.now() + TEACHER_MANUAL_PAUSE_MS;
    }
    const detected = detectScrollActivePage();
    if (detected !== currentPage) {
     currentPage = detected;
     setActivePageClass(currentPage);
     syncNavUI();
     renderWindow(loadSeq);
     scheduleTeacherPage();
    }
    if (role !== 'teacher') {
     scheduleLiveScrollProgress();
    }
   });
  }, { passive: true });

  // Touch swipe left / right in single-slide mode
  let swipeStart = null;
  pdfView.addEventListener('touchstart', e => {
   if (!usingPdf || viewMode !== 'single' || isStudentFollowing() || e.touches.length !== 1) {
    swipeStart = null;
    return;
   }
   const t = e.touches[0];
   swipeStart = { x: t.clientX, y: t.clientY, at: Date.now() };
  }, { passive: true });

  pdfView.addEventListener('touchend', e => {
   if (!swipeStart || !usingPdf || viewMode !== 'single' || isStudentFollowing()) {
    swipeStart = null;
    return;
   }
   const t = e.changedTouches[0];
   if (!t) { swipeStart = null; return; }
   const dx = t.clientX - swipeStart.x;
   const dy = t.clientY - swipeStart.y;
   const dt = Date.now() - swipeStart.at;
   swipeStart = null;
   if (dt < 650 && Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.35) {
    if (dx < 0) goToPage(currentPage + 1, { immediate: true });
    else goToPage(currentPage - 1, { immediate: true });
   }
  }, { passive: true });

  // Keyboard navigation
  function onKeyDown(e) {
   if (destroyed || stage.hidden || !usingPdf || !pdfDoc || isStudentFollowing()) return;
   if (e.altKey || e.ctrlKey || e.metaKey) return;
   const tag = e.target?.tagName;
   if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
   if (document.querySelector('.slide-modal-backdrop, dialog[open]')) return;

   if (viewMode === 'single') {
    if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === 'ArrowDown' || e.key === ' ') {
     e.preventDefault();
     goToPage(currentPage + 1, { immediate: true });
    } else if (e.key === 'ArrowLeft' || e.key === 'PageUp' || e.key === 'ArrowUp') {
     e.preventDefault();
     goToPage(currentPage - 1, { immediate: true });
    } else if (e.key === 'Home') {
     e.preventDefault();
     goToPage(1, { immediate: true });
    } else if (e.key === 'End') {
     e.preventDefault();
     goToPage(totalPages, { immediate: true });
    }
   } else {
    if (e.key === 'ArrowRight') {
     e.preventDefault();
     goToPage(currentPage + 1, { immediate: true });
    } else if (e.key === 'ArrowLeft') {
     e.preventDefault();
     goToPage(currentPage - 1, { immediate: true });
    }
   }
  }
  document.addEventListener('keydown', onKeyDown);

  // Responsive re-render on container resize / fullscreen / orientation change
  if (typeof ResizeObserver !== 'undefined') {
   resizeObs = new ResizeObserver(() => {
    if (destroyed || stage.hidden || !usingPdf || !pdfDoc) return;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
     if (destroyed || stage.hidden || !usingPdf || !pdfDoc) return;
     renderWindow(loadSeq, { force: true });
    }, 150);
   });
   resizeObs.observe(pdfView);
  }

  /* ---------- Public Stage Control ---------- */
  function setSlide(slide) {
   if (destroyed) return;
   if (!slide || !slide.url) {
    if (!current && stage.hidden) return;
    loadSeq++;
    cleanupPdf();
    clearMirrorState();
    iframeFallbackReason = '';
    current = null;
    currentInfo = null;
    wasFollowing = false;
    lastProgress = null;
    lastReportedKey = '';
    lastTeacherPageKey = '';
    iframe.dataset.src = '';
    iframe.src = 'about:blank';
    iframe.hidden = true;
    stage.classList.remove('is-following');
    pdfView.classList.remove('is-locked-scroll');
    if (followBannerEl) followBannerEl.hidden = true;
    syncNoticeUI();
    stage.hidden = true;
    if (role !== 'teacher') document.body.classList.remove('student-slide-mode');
    return;
   }

   const info = analyzeSlideUrl(slide.url);
   if (!info) return;

   const nextFollow = !!slide.follow;
   const hasPage = slide.page !== undefined && slide.page !== null;
   const nextPage = Math.max(1, parseInt(slide.page, 10) || 1);
   const sameUrl = !!(current && current.url === slide.url);
   const prevSlidePage = current ? current.page : null;
   const prevFollow = current ? !!current.follow : false;

   current = {
    url: slide.url,
    title: slide.title || '',
    at: slide.at || 0,
    follow: nextFollow,
    page: nextPage
   };
   currentInfo = info;

   badgeEl.textContent = info.badge;
   titleTextEl.textContent = current.title || deriveTitle(current.url);
   openTabBtn.href = current.url;

   stage.hidden = false;
   if (role !== 'teacher') document.body.classList.add('student-slide-mode');

   if (sameUrl) {
    if (role === 'teacher') {
     if (nextFollow) clearMirrorState();
     syncFollowUI();
     syncToolbarButtons();
     syncNavUI();
     const explicitPageChange = hasPage && nextPage !== prevSlidePage && (nextFollow || prevFollow !== nextFollow);
     if (explicitPageChange && nextPage !== currentPage) {
      goToPage(nextPage, { immediate: true, fromSync: true });
      lastTeacherPageKey = `${current.url}|${currentPage}|${usingPdf ? totalPages : 0}`;
     }
     return;
    }

    // Student live follow/page sync without reloading PDF or iframe
    if (nextFollow && !wasFollowing) {
     wasFollowing = true;
     savedViewModeBeforeFollow = viewMode;
     if (manualIframe && pdfDoc) restorePdfView();
     syncFollowUI();
     syncToolbarButtons();
     if (usingPdf && pdfDoc) {
      if (viewMode !== 'single') setViewMode('single', { force: true });
      goToPage(nextPage, { immediate: true, fromSync: true });
     } else if (loadingEl.hidden) {
      goToPage(nextPage, { immediate: true, fromSync: true });
     } else {
      syncNavUI();
     }
    } else if (nextFollow && wasFollowing) {
     syncFollowUI();
     syncToolbarButtons();
     if (usingPdf && pdfDoc) {
      if (viewMode !== 'single') setViewMode('single', { force: true });
      if (hasPage && nextPage !== currentPage) {
       goToPage(nextPage, { immediate: true, fromSync: true });
      } else {
       syncNavUI();
      }
     } else if (loadingEl.hidden) {
      if (hasPage && nextPage !== currentPage) {
       goToPage(nextPage, { immediate: true, fromSync: true });
      } else {
       syncNavUI();
      }
     } else {
      syncNavUI();
     }
    } else if (!nextFollow && wasFollowing) {
     wasFollowing = false;
     syncFollowUI();
     syncToolbarButtons();
     syncNavUI();
     if (usingPdf && pdfDoc) {
      if (savedViewModeBeforeFollow && savedViewModeBeforeFollow !== viewMode) {
       setViewMode(savedViewModeBeforeFollow, { force: true });
      } else {
       singleControls.hidden = viewMode !== 'single';
      }
     }
    } else {
     syncFollowUI();
     syncToolbarButtons();
     syncNavUI();
    }
    return;
   }

   const seq = ++loadSeq;
   cleanupPdf();
   clearMirrorState();
   iframeFallbackReason = '';
   syncNoticeUI();
   useAlt = false;
   savedViewModeBeforeFollow = 'scroll';
   wasFollowing = isStudentFollowing();
   viewMode = isStudentFollowing() ? 'single' : 'scroll';
   currentPage = (isStudentFollowing() || role === 'teacher') ? nextPage : 1;
   lastProgress = null;
   lastReportedKey = '';
   lastTeacherPageKey = '';
   lastScrollEmitAt = 0;
   syncFollowUI();

   const proxyUrl = resolvePdfProxyUrl(current.url);
   if (proxyUrl) {
    loadPdfDocument(proxyUrl, seq);
   } else {
    activateIframeView({ keepPdf: false, resetPage: false });
   }
  }

  return {
   setSlide,
   mirrorStudentProgress,
   isActive: () => !destroyed && !!current && !stage.hidden,
   getProgress: () => lastProgress ? { ...lastProgress } : null,
   destroy() {
    destroyed = true;
    loadSeq++;
    cleanupPdf();
    clearMirrorState();
    iframeFallbackReason = '';
    syncNoticeUI();
    current = null;
    currentInfo = null;
    wasFollowing = false;
    lastProgress = null;
    lastReportedKey = '';
    lastTeacherPageKey = '';
    iframe.dataset.src = '';
    iframe.src = 'about:blank';
    stage.hidden = true;
    if (resizeObs) {
     resizeObs.disconnect();
     resizeObs = null;
    }
    document.removeEventListener('keydown', onKeyDown);
    if (role !== 'teacher') document.body.classList.remove('student-slide-mode');
    stage.remove();
   }
  };
 }

 window.brainSlide = {
  safeUrl,
  analyzeSlideUrl,
  deriveTitle,
  resolvePdfProxyUrl,
  openTeacherModal,
  createStudentViewer: opts => createStage({ ...(opts || {}), container: opts?.container || document.body, role: 'student' }),
  createTeacherStage: opts => createStage({ ...(opts || {}), role: 'teacher' })
 };
})();
