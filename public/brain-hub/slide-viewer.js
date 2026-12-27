/* Brain Hub Slide Sharing (PDF / PPT / Google Slides / Drive / Canva) */
(function () {
 'use strict';

 const RECENT_KEY = 'brain-hub:recent-slides:v1';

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
  const gDrive = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/) || url.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/);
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
   badge: 'Liên kết Slide',
   embedUrl: url,
   altUrl: `https://docs.google.com/gview?embedded=true&url=${enc}`
  };
 }

 function deriveTitle(url) {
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
    Teacher Slide Modal (Overview)
    ========================================================= */
 let modalEl = null;

 function openTeacherModal({ targetLabel, currentSlide, onSend, onClear }) {
  if (modalEl) modalEl.remove();

  const overlay = document.createElement('div');
  overlay.className = 'slide-modal-backdrop';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Gửi slide tới học viên');

  const box = document.createElement('div');
  box.className = 'slide-modal';

  const head = document.createElement('div');
  head.className = 'slide-modal-head';
  head.innerHTML = '<div><strong>📑 Gửi Slide (PDF / PPT)</strong><small></small></div><button type="button" class="slide-modal-close" aria-label="Đóng">✕</button>';
  head.querySelector('small').textContent = 'Đích gửi: ' + (targetLabel || 'Tất cả nhóm');

  const body = document.createElement('div');
  body.className = 'slide-modal-body';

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

  const errorEl = document.createElement('p');
  errorEl.className = 'slide-error';
  errorEl.hidden = true;

  const hintEl = document.createElement('p');
  hintEl.className = 'slide-hint';
  hintEl.textContent = 'Mẹo: Link PDF, PowerPoint (.ppt/.pptx), Google Slides hoặc Google Drive cần để quyền "Bất kỳ ai có đường dẫn đều xem được".';

  const recentWrap = document.createElement('div');
  recentWrap.className = 'slide-recent';
  const recent = loadRecent();
  if (recent.length) {
   const rTitle = document.createElement('div');
   rTitle.className = 'slide-recent-title';
   rTitle.textContent = 'Slide đã gửi gần đây';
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
  clearBtn.textContent = '✕ Tắt slide đang mở';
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
  sendBtn.textContent = '📑 Gửi tới học viên';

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
   saveRecent(info.url, title);
   onSend?.({ url: info.url, title, at: Date.now() });
   close();
  }

  sendBtn.onclick = submit;
  urlInput.addEventListener('input', () => { errorEl.hidden = true; updateKind(); });
  urlInput.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
  titleInput.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });

  foot.append(clearBtn, cancelBtn, sendBtn);
  body.append(urlField, titleField, errorEl, hintEl);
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
    Student Floating Slide Viewer
    ========================================================= */
 function createStudentViewer() {
  let current = null;
  let useAlt = false;
  let minimized = false;
  let maximized = false;

  const win = document.createElement('div');
  win.className = 'student-slide-win';
  win.hidden = true;

  const bar = document.createElement('div');
  bar.className = 'student-slide-bar';

  const titleEl = document.createElement('div');
  titleEl.className = 'student-slide-title';
  titleEl.innerHTML = '<span class="student-slide-badge">Slide</span><strong></strong>';

  const tools = document.createElement('div');
  tools.className = 'student-slide-tools';

  const switchBtn = document.createElement('button');
  switchBtn.type = 'button';
  switchBtn.title = 'Đổi trình xem nếu slide chưa hiển thị';
  switchBtn.textContent = '🔄';

  const openTabBtn = document.createElement('a');
  openTabBtn.className = 'student-slide-link';
  openTabBtn.target = '_blank';
  openTabBtn.rel = 'noopener noreferrer';
  openTabBtn.title = 'Mở trong tab mới';
  openTabBtn.textContent = '↗';

  const maxBtn = document.createElement('button');
  maxBtn.type = 'button';
  maxBtn.title = 'Phóng to / Thu nhỏ';
  maxBtn.textContent = '⛶';

  const minBtn = document.createElement('button');
  minBtn.type = 'button';
  minBtn.title = 'Thu gọn xuống góc để lập trình';
  minBtn.textContent = '—';

  tools.append(switchBtn, openTabBtn, maxBtn, minBtn);
  bar.append(titleEl, tools);

  const body = document.createElement('div');
  body.className = 'student-slide-body';
  const iframe = document.createElement('iframe');
  iframe.title = 'Slide bài học';
  iframe.allow = 'fullscreen';
  iframe.setAttribute('referrerpolicy', 'no-referrer-when-downgrade');
  body.append(iframe);

  win.append(bar, body);

  const pill = document.createElement('button');
  pill.type = 'button';
  pill.className = 'student-slide-pill';
  pill.hidden = true;
  pill.innerHTML = '<span>📑</span><b>Xem slide</b>';

  document.body.append(win, pill);

  // Dragging by header bar (when not maximized)
  let dragging = false, startX = 0, startY = 0, origLeft = 0, origTop = 0;
  bar.addEventListener('pointerdown', e => {
   if (maximized || e.target.closest('button,a')) return;
   dragging = true;
   const r = win.getBoundingClientRect();
   startX = e.clientX; startY = e.clientY;
   origLeft = r.left; origTop = r.top;
   win.style.right = 'auto'; win.style.bottom = 'auto';
   win.style.left = origLeft + 'px'; win.style.top = origTop + 'px';
   bar.setPointerCapture?.(e.pointerId);
  });
  bar.addEventListener('pointermove', e => {
   if (!dragging) return;
   const x = Math.max(6, Math.min(window.innerWidth - 140, origLeft + (e.clientX - startX)));
   const y = Math.max(44, Math.min(window.innerHeight - 60, origTop + (e.clientY - startY)));
   win.style.left = x + 'px'; win.style.top = y + 'px';
  });
  const stopDrag = () => { dragging = false; };
  bar.addEventListener('pointerup', stopDrag);
  bar.addEventListener('pointercancel', stopDrag);

  function renderFrame() {
   if (!current) return;
   const info = analyzeSlideUrl(current.url);
   if (!info) return;
   const src = (useAlt && info.altUrl) ? info.altUrl : info.embedUrl;
   if (iframe.dataset.src !== src) {
    iframe.dataset.src = src;
    iframe.src = src;
   }
   titleEl.querySelector('.student-slide-badge').textContent = info.badge;
   const label = current.title || deriveTitle(current.url);
   titleEl.querySelector('strong').textContent = label;
   pill.querySelector('b').textContent = label;
   openTabBtn.href = current.url;
   switchBtn.hidden = !info.altUrl || info.altUrl === info.embedUrl;
  }

  function syncVisibility() {
   const active = !!current;
   win.hidden = !active || minimized;
   pill.hidden = !active || !minimized;
   win.classList.toggle('is-max', maximized);
   maxBtn.textContent = maximized ? '⤢' : '⛶';
   maxBtn.title = maximized ? 'Thu nhỏ lại' : 'Phóng to toàn màn hình';
  }

  switchBtn.onclick = () => { useAlt = !useAlt; renderFrame(); };
  maxBtn.onclick = () => { maximized = !maximized; syncVisibility(); };
  minBtn.onclick = () => { minimized = true; syncVisibility(); };
  pill.onclick = () => { minimized = false; syncVisibility(); };

  function setSlide(slide) {
   if (!slide || !slide.url) {
    if (!current) return;
    current = null;
    iframe.dataset.src = '';
    iframe.src = 'about:blank';
    minimized = false;
    maximized = false;
    syncVisibility();
    return;
   }
   const same = current && current.url === slide.url && (current.at || 0) === (slide.at || 0);
   if (same) return;
   const isNew = !current || current.url !== slide.url || (slide.at && slide.at !== current.at);
   current = { url: slide.url, title: slide.title || '', at: slide.at || 0 };
   useAlt = false;
   if (isNew) minimized = false;
   renderFrame();
   syncVisibility();
  }

  return {
   setSlide,
   destroy() {
    win.remove();
    pill.remove();
   }
  };
 }

 window.brainSlide = {
  safeUrl,
  analyzeSlideUrl,
  openTeacherModal,
  createStudentViewer
 };
})();
