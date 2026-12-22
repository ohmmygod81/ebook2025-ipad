/* ebook2025-ipad · 2025 전기기사 필기 치트키 — 전용 PC 2027판(ebook2027-pc) 레이아웃
   ────────────────────────────────────────────────────────────────────────────
   ebook2027-pc(전용 PC 2027판)의 구조·동선·색감을 그대로 옮기고, 데이터와 기능은
   2025년판 자산을 100% 유지한다.
     · 상단 바: 서재 · 목차 · (과목·PART / 쪽수) · [이 PART 기출 N →] · 1/2/3쪽 · − 100% + 맞춤
                · 📥 PDF (Drive) · 유튜브(같이 보기) · ⛶ 전체화면 · 오답노트 · 설정
     · 서재: 6과목 카드(종이교재 쪽수·회독 진행률) + PDF 교재 등록/이어보기 + 소현쌤 기출 99문제 + Drive
     · 이론(PDF): 2025 원본 PDF를 PDF.js로 1·2·3쪽 펼침(IndexedDB 'ebook2025_ipad_pdf_v1' 1회 등록)
                  양옆 반투명 원형 ‹ / › · 확대·축소·맞춤 · 유튜브 같이 보기 칸(폭 드래그)
                  오른쪽 고정 목차 패널(현재 PART 카드 + 6과목 단일 아코디언)
     · 유튜브 같이 보기: '이론 강의' ↔ '소현쌤 기출풀이' 전환 + 현재 과목·PART 타임스탬프 자동 연동
                          (기존 2025 YTMAP2025 영상 ID·타임스탬프 100% 유지)
     · 소현쌤 기출풀이: 회로이론 99문제(198장 WebP 원본 캡처, 오타 0%) 2단 컴팩트 카드
                          문제 ↔ 손글씨 풀이 토글 · ○/△/✕ 회독 · 정답 보기/모두 보기 · ▶ 문제/풀이 시작
     · 오답노트: 회로이론 99문제 중 △·✕만 모아 보기 · 설정: 테마·기본 쪽 보기·PDF 다시 고르기/삭제
     · 단축키: ← → / PageUp PageDown · + - 0 · M(목차) · F(전체화면) · Esc(서랍/닫기)
   저장소: localStorage 'ebook2025_ipad_v1_*' (기존 키 그대로) · PDF IndexedDB 'ebook2025_ipad_pdf_v1'
           Firebase 동기화 없음 — 이 기기 단독 저장. 2027년 PDF·2027 data.js·유료 PDF 원본 없음. */
'use strict';

(function () {
  /* ───────────────────────── 상수 · 도우미 ───────────────────────── */
  const PREFIX = 'ebook2025_ipad_v1_';
  const DRIVE_PDF_URL = 'https://drive.google.com/file/d/1Sc2Ys8jlfz7XGuRP36p0jzUvW0ZsOWIk/view?usp=drivesdk';
  const D = window.EBOOK25 || { subjects: {}, problems: {} };
  const TOC = window.BOOK_TOC || { total: 207, subjects: [] };
  const YT = window.YTMAP2025 || {};
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pad2 = n => String(n).padStart(2, '0');
  const pad3 = n => String(n).padStart(3, '0');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function fmt(sec) {
    let s = Math.max(0, Math.floor(Number(sec) || 0));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    return h ? `${h}:${pad2(m)}:${pad2(r)}` : `${m}:${pad2(r)}`;
  }
  const watchUrl = (vid, sec) => `https://www.youtube.com/watch?v=${vid}&t=${Math.floor(Number(sec) || 0)}s`;
  const listUrl = list => `https://www.youtube.com/playlist?list=${list}`;
  function embedUrl(vid, sec, autoplay) {
    const q = new URLSearchParams({ rel: '0', playsinline: '1' });
    if (sec > 0) q.set('start', String(Math.floor(sec)));
    if (autoplay) q.set('autoplay', '1');
    return `https://www.youtube.com/embed/${vid}?${q.toString()}`;
  }

  /* ── 저장소 (기존 ebook2025_ipad_v1_* 키 그대로 유지) ── */
  const sGet = (k, d) => { try { const v = localStorage.getItem(PREFIX + k); return v == null ? d : v; } catch (e) { return d; } };
  const sSet = (k, v) => { try { localStorage.setItem(PREFIX + k, String(v)); } catch (e) { } };
  const sGetJ = (k, d) => { try { const v = JSON.parse(localStorage.getItem(PREFIX + k) || 'null'); return v && typeof v === 'object' ? v : d; } catch (e) { return d; } };
  const sSetJ = (k, o) => { try { localStorage.setItem(PREFIX + k, JSON.stringify(o)); } catch (e) { } };

  let marks = sGetJ('marks', {});          // { '001': 'o'|'t'|'x' }
  let views = sGetJ('views', {});          // { '001': 'solved' }
  let revealed = sGetJ('revealed', {});    // { '001': 1 }
  let partMap = sGetJ('part', {});         // { circuit: 1, ... }

  /* ───────────────────────── 데이터 인덱스 ───────────────────────── */
  const SUBJECTS = (TOC.subjects || []).map((sb, i) => ({
    id: sb.id, no: sb.no || (i + 1), ch: sb.ch || '', name: sb.name,
    cover: sb.cover || sb.start, toc: sb.toc || 0, first: sb.first || sb.start,
    start: sb.start, end: sb.end, badge: sb.badge || '',
    extras: Array.isArray(sb.extras) ? sb.extras : [],
    parts: (sb.parts || []).map(p => ({ no: p.no, start: p.start, end: p.end, items: p.items || [] }))
  }));
  const SUBJ = {};
  const SUBJ_NAME = {};
  SUBJECTS.forEach(s => { SUBJ[s.id] = s; SUBJ_NAME[s.id] = s.name; });
  const SUBJ_ORDER = SUBJECTS.map(s => s.id);
  const TOTAL_PARTS = SUBJECTS.reduce((a, s) => a + s.parts.length, 0);

  const PARTS = {};         // 'circuit#1' -> { sid, no, start, end, items, problems:[no], videoId, ... }
  const PART_OF_PAGE = {};  // page -> { subj, part, ch, ref }
  SUBJECTS.forEach(s => {
    const eSubj = (D.subjects && D.subjects[s.id]) || {};
    const eParts = eSubj.parts || [];
    s.parts.forEach(p => {
      const ep = eParts.find(x => x.no === p.no) || {};
      const problems = Array.isArray(ep.problems) ? ep.problems.slice() : [];
      const ref = {
        sid: s.id, no: p.no, start: p.start, end: p.end, items: p.items.slice(),
        problems, videoId: ep.videoId || '', title: ep.title || '',
        durationLabel: ep.durationLabel || '', durationSec: ep.durationSec || 0, note: ep.note || null
      };
      PARTS[`${s.id}#${p.no}`] = ref;
      for (let pg = p.start; pg <= p.end; pg++) PART_OF_PAGE[pg] = { subj: s.id, part: p.no, ref };
    });
  });
  const QALL = Object.values(D.problems || {}).sort((a, b) => String(a.no).localeCompare(String(b.no)));
  const QID = new Map(QALL.map(q => [q.no, q]));

  function partLabelShort(p) {
    const items = p.items || [];
    if (!items.length) return `PART ${pad2(p.no)}`;
    return items[0] + (items.length > 1 ? ` 외 ${items.length - 1}개` : '');
  }
  function subjectOfPage(n) {
    for (const s of SUBJECTS) if (n >= s.start && n <= s.end) return s.id;
    return null;
  }
  function tocSubjOfPage(n) {
    const direct = subjectOfPage(n);
    if (direct) return direct;
    let best = null, bd = Infinity;
    SUBJECTS.forEach(s => {
      const d = n < s.start ? s.start - n : (n > s.end ? n - s.end : 0);
      if (d < bd) { bd = d; best = s.id; }
    });
    return best;
  }
  function tocActive(n) {
    if (n == null) return null;
    for (const s of SUBJECTS) {
      if (n < s.start || n > s.end) continue;
      for (const p of s.parts) if (n >= p.start && n <= p.end) return { subj: s.id, part: p };
      return { subj: s.id, part: null };
    }
    return null;
  }
  function countMarks(list) {
    const c = { o: 0, t: 0, x: 0 };
    (list || []).forEach(no => { const m = marks[no]; if (m && c[m] != null) c[m]++; });
    return c;
  }
  function overallStat() {
    let total = 0, o = 0, t = 0, x = 0;
    QALL.forEach(q => { total++; const m = marks[q.no]; if (m === 'o') o++; else if (m === 't') t++; else if (m === 'x') x++; });
    return { total, o, t, x, marked: o + t + x, review: t + x };
  }
  function quizCounts(p) {
    const c = { all: p.problems.length, o: 0, t: 0, x: 0 };
    p.problems.forEach(no => { const m = marks[no]; if (m && c[m] != null) c[m]++; });
    return c;
  }
  function wrongPickedNos() {
    const f = S.wrongFilter || 'tx';
    return QALL.filter(q => { const m = marks[q.no]; return f === 'tx' ? (m === 't' || m === 'x') : m === f; }).map(q => q.no);
  }
  function matchFilter(no, f) {
    if (f === 'all') return true;
    const m = marks[no];
    if (!m) return false;
    return f === 'o' ? m === 'o' : f === 't' ? m === 't' : f === 'x' ? m === 'x' : true;
  }
  function getFilter(key) {
    if (S.filters && S.filters[key]) return S.filters[key];
    if (key && key.indexOf('circuit#') === 0) {
      const lf = sGet('filter', 'all');           // 기존 전역 filter 키와 호환
      if (['all', 'o', 't', 'x'].indexOf(lf) >= 0) return lf;
    }
    return 'all';
  }

  /* ───────────────────────── 상태 ───────────────────────── */
  const S = {
    view: 'lib',            // lib | read | quiz | wrong | set
    page: 1,
    part: null,             // 'circuit#1' (기출 화면)
    problem: null,
    subject: 'circuit',
    theme: 'paper',
    prefSpread: 2,
    spread: 2,
    zoom: 1,
    filters: {},
    wrongFilter: 'tx',
    tocPanelOpen: true
  };
  const SP_MIN2 = 760, SP_MIN3 = 1120;
  let navTick = 0, lastPaintedNav = -1;
  let tocPick = null;       // 직접 고른 과목(단일 아코디언)
  let tocHereKey = '';
  let tocScroll = 0;
  let ytTocOpen = true;
  let toastTimer = null;

  /* ───────────────────────── PDF (2025 원본 · book2025.enc 암호화 내장) ───────────────────────── */
  const BOOK = { doc: null, pages: TOC.total || 207, w: 612, h: 859, loading: false, err: '', source: '' };
  /* book2025.enc: AES-256-GCM 암호화 교재 — 비밀번호는 코드에 두지 않고 입력값으로만 복호화 */
  const ENC = { busy: false, phase: '', err: '' };
  const PDF_DB_NAME = 'ebook2025_ipad_pdf_v1';   // 기존 IndexedDB 이름·스토어 그대로
  const idb = (() => {
    let dbp = null;
    const open = () => {
      if (dbp) return dbp;
      dbp = new Promise((res, rej) => {
        if (!window.indexedDB) { rej(new Error('indexedDB unavailable')); return; }
        const rq = indexedDB.open(PDF_DB_NAME, 1);
        rq.onupgradeneeded = () => {
          const db = rq.result;
          if (!db.objectStoreNames.contains('files')) db.createObjectStore('files');
          if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
        };
        rq.onsuccess = () => res(rq.result);
        rq.onerror = () => rej(rq.error || new Error('idb open error'));
      }).catch(e => { dbp = null; throw e; });
      return dbp;
    };
    function run(store, mode, fn) {
      return open().then(db => new Promise((res, rej) => {
        const t = db.transaction(store, mode);
        const rq = fn(t.objectStore(store));
        let out;
        rq.onsuccess = () => { out = rq.result; };
        t.oncomplete = () => res(out);
        t.onerror = () => rej(t.error || new Error('idb tx error'));
        t.onabort = () => rej(t.error || new Error('idb tx abort'));
      }));
    }
    return {
      get: (s, k) => run(s, 'readonly', st => st.get(k)),
      put: (s, v, k) => run(s, 'readwrite', st => st.put(v, k)),
      del: (s, k) => run(s, 'readwrite', st => st.delete(k))
    };
  })();

  const pageCache = new Map();   // "n@px" -> canvas (메모리에만)
  const CACHE_MAX = 8;
  let drawToken = 0;

  function openPdfFromBuffer(buf) {
    if (typeof pdfjsLib === 'undefined') return Promise.reject(new Error('PDF.js를 불러오지 못했어요'));
    try { pdfjsLib.GlobalWorkerOptions.workerSrc = 'pdf.worker.min.js'; } catch (e) { }
    const copy = buf.slice(0);   // PDF.js가 워커로 넘기며 원본 버퍼를 detach하지 않게 복사본 전달
    return pdfjsLib.getDocument({ data: new Uint8Array(copy), isEvalSupported: false }).promise
      .then(async doc => {
        let w = 0, h = 0;
        try {
          const first = await doc.getPage(1);
          const vp = first.getViewport({ scale: 1 });
          w = vp.width; h = vp.height;
          first.cleanup();
        } catch (e) { w = 612; h = 859; }
        return { doc, w, h };
      });
  }
  function attachBook(doc, w, h) {
    BOOK.doc = doc;
    BOOK.pages = doc.numPages || TOC.total || 207;
    if (w > 0) BOOK.w = w;
    if (h > 0) BOOK.h = h;
    if (!(BOOK.w > 0)) BOOK.w = 612;
    if (!(BOOK.h > 0)) BOOK.h = 859;
    S.page = clamp(S.page, 1, BOOK.pages);
  }
  function wipePages() {
    drawToken++;
    pageCache.forEach(c => { try { c.width = 0; c.height = 0; } catch (e) { } });
    pageCache.clear();
  }
  async function loadStoredBook() {
    try {
      const buf = await idb.get('files', 'pdf').catch(() => null);
      if (!buf) return false;
      const meta = await idb.get('meta', 'pdfmeta').catch(() => null);
      const t0 = performance.now();
      const { doc, w, h } = await openPdfFromBuffer(buf);
      attachBook(doc, w, h);
      console.log(`[ebook] pdf open · ${doc.numPages}쪽${meta && meta.name ? ' · ' + meta.name : ''} · ${((performance.now() - t0) / 1000).toFixed(1)}s`);
      return true;
    } catch (e) {
      console.warn('stored pdf open fail', e);
      BOOK.err = '저장된 PDF를 열지 못했어요. 설정에서 다시 등록해 주세요.';
      return false;
    }
  }
  async function handleFile(file) {
    if (!file) return;
    if (!/\.pdf$/i.test(file.name || '') && file.type !== 'application/pdf') { toast('PDF 파일이 아니에요'); return; }
    const prevDoc = BOOK.doc;
    const wasView = S.view;
    toast('PDF를 읽는 중…');
    try {
      const buf = await file.arrayBuffer();
      const { doc, w, h } = await openPdfFromBuffer(buf);
      let saved = true;
      try {
        await idb.put('files', buf, 'pdf');
        await idb.put('meta', { name: file.name || '2025_전기기사_필기_치트키.pdf', pageCount: doc.numPages, ts: Date.now() }, 'pdfmeta');
      } catch (e) { console.warn('pdf idb put', e); saved = false; }
      if (prevDoc && prevDoc !== doc) { try { prevDoc.destroy(); } catch (e) { } }
      wipePages();
      attachBook(doc, w, h);
      BOOK.source = 'file';
      BOOK.err = saved ? '' : '브라우저 저장 공간이 부족해 이번에만 열려요. 다음에 다시 골라야 할 수 있어요.';
      if (wasView === 'lib' || wasView === 'read') { S.view = 'read'; ytOverride = null; }
      render();
      sSet('page', S.page);
      toast(saved ? `PDF 등록 완료 · ${doc.numPages}쪽` : 'PDF를 열었어요 (브라우저 저장 공간 부족)');
    } catch (e) {
      console.error('pdf open', e);
      BOOK.err = (e && (e.name === 'PasswordException' || /password/i.test(String(e && e.message))))
        ? '비밀번호가 걸린 PDF는 열 수 없어요. 비밀번호 없는 원본 파일을 골라 주세요.'
        : 'PDF를 열지 못했어요. 파일이 손상되지 않았는지 확인하고 다른 파일로 다시 시도해 주세요.';
      toast('PDF를 열지 못했어요');
      render();
    } finally {
      const inp = $('#pdfInput'); if (inp) inp.value = '';
    }
  }
  async function pdfDeleteSaved() {
    try { await idb.del('files', 'pdf'); await idb.del('meta', 'pdfmeta'); } catch (e) { console.warn('pdf del', e); }
    drawToken++;
    wipePages();
    if (BOOK.doc) { try { BOOK.doc.destroy(); } catch (e) { } }
    BOOK.doc = null; BOOK.pages = TOC.total || 207; BOOK.w = 612; BOOK.h = 859; BOOK.err = ''; BOOK.source = '';
    toast('저장된 PDF를 삭제했어요');
    render();
  }
  let armedAt = 0;
  function onDeletePdfClick() {
    const btn = $('#pdfDeleteBtn'); if (!btn) return;
    if (!armedAt || Date.now() - armedAt > 3500) {
      armedAt = Date.now();
      btn.textContent = '정말 삭제할까요? 한 번 더 누르기';
      setTimeout(() => {
        if (armedAt && Date.now() - armedAt >= 3500) { armedAt = 0; const b = $('#pdfDeleteBtn'); if (b) b.textContent = '저장된 PDF 삭제'; }
      }, 3600);
      return;
    }
    armedAt = 0;
    pdfDeleteSaved();
  }

  /* ── book2025.enc 암호화 내장 교재 바로 열기 ──
     포맷: 'EBOOKENC' + iters(4B BE) + salt(16) + iv(12) + AES-256-GCM(ct+tag)
     키: PBKDF2-HMAC-SHA256(사용자 입력 비밀번호, salt, iters) → Web Crypto AES-GCM decrypt
     복호화한 PDF는 이 탭이 열려 있는 동안 메모리(BOOK.doc)에만 유지한다. */
  const ENC_URL = './book2025.enc';
  function parseEnc(bytes) {
    if (!bytes || bytes.length < 41) throw new Error('교재 파일이 손상되었어요');
    const magic = String.fromCharCode.apply(null, bytes.subarray(0, 8));
    if (magic !== 'EBOOKENC') throw new Error('교재 파일 형식이 맞지 않아요');
    const iters = bytes[8] * 16777216 + bytes[9] * 65536 + bytes[10] * 256 + bytes[11];
    if (!iters || iters > 5000000) throw new Error('교재 파일 형식이 맞지 않아요');
    return { iters, salt: bytes.subarray(12, 28), iv: bytes.subarray(28, 40), ct: bytes.subarray(40) };
  }
  async function deriveEncKey(pw, salt, iters) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: iters, hash: 'SHA-256' },
      base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']
    );
  }
  async function fetchEncBook(onProgress) {
    const res = await fetch(ENC_URL, { cache: 'no-store' });
    if (!res.ok) throw new Error('교재 파일을 불러오지 못했어요');
    const total = Number(res.headers.get('content-length')) || 0;
    if (!res.body || !res.body.getReader) {
      const ab = await res.arrayBuffer();
      if (onProgress) onProgress(1);
      return new Uint8Array(ab);
    }
    const reader = res.body.getReader();
    const parts = []; let loaded = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value); loaded += value.length;
      if (onProgress) onProgress(total ? Math.min(1, loaded / total) : 0);
    }
    const out = new Uint8Array(loaded); let off = 0;
    for (const p of parts) { out.set(p, off); off += p.length; }
    return out;
  }
  function encStatus(text, isErr) {
    ENC.err = isErr ? (text || '') : '';
    const m = $('#encMsg');
    if (m) {
      m.textContent = text || '';
      m.hidden = !text;
      m.classList.toggle('err', !!isErr);
    }
    const card = $('#encCard'); if (card) card.classList.toggle('busy', !!ENC.busy);
    $$('[data-enc-open]').forEach(b => { b.disabled = !!ENC.busy; });
    const inp = $('#encPw'); if (inp) inp.disabled = !!ENC.busy;
  }
  async function encUnlock() {
    if (ENC.busy) return false;
    const inp = $('#encPw');
    const pw = inp ? inp.value : '';
    if (!pw) {
      encStatus('비밀번호를 입력해 주세요', true);
      if (inp) inp.focus();
      return false;
    }
    if (!window.crypto || !crypto.subtle) {
      encStatus('이 브라우저에서는 암호를 풀 수 없어요. 최신 브라우저로 열어 주세요.', true);
      return false;
    }
    ENC.busy = true; ENC.phase = '교재 불러오는 중…'; ENC.err = '';
    encStatus('교재 불러오는 중…', false);
    const t0 = performance.now();
    try {
      const enc = await fetchEncBook(pct => {
        if (ENC.busy && ENC.phase === '교재 불러오는 중…') encStatus(`교재 불러오는 중… ${Math.round(pct * 100)}%`, false);
      });
      const pkt = parseEnc(enc);
      ENC.phase = '암호 푸는 중…';
      encStatus('암호 푸는 중…', false);
      await new Promise(r => setTimeout(r, 30));   // 상태 문구가 먼저 그려지게
      const key = await deriveEncKey(pw, pkt.salt, pkt.iters);
      let plain;
      try {
        plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: pkt.iv }, key, pkt.ct);
      } catch (e) {
        ENC.busy = false; ENC.phase = '';
        encStatus('비밀번호가 맞지 않아요', true);
        const i2 = $('#encPw'); if (i2) { i2.disabled = false; i2.focus(); i2.select(); }
        return false;
      }
      ENC.phase = 'PDF 여는 중…';
      encStatus('PDF 여는 중…', false);
      const bytes = new Uint8Array(plain);
      const { doc, w, h } = await openPdfFromBuffer(bytes);
      try { bytes.fill(0); } catch (e) { }               // 우리가 들고 있던 복호문 복사본은 지운다
      if (BOOK.doc) { try { BOOK.doc.destroy(); } catch (e) { } }
      wipePages();
      attachBook(doc, w, h);
      BOOK.source = 'enc'; BOOK.err = '';
      ENC.busy = false; ENC.phase = ''; ENC.err = '';
      if (S.view !== 'read') { ytOverride = null; S.view = 'read'; }
      sSet('page', S.page);
      render();
      console.log(`[ebook] enc unlock ok · ${doc.numPages}쪽 · ${((performance.now() - t0) / 1000).toFixed(1)}s`);
      return true;
    } catch (e) {
      console.warn('enc unlock fail', e);
      ENC.busy = false; ENC.phase = '';
      encStatus((e && e.message) ? e.message : '교재를 열지 못했어요. 다시 시도해 주세요.', true);
      const i2 = $('#encPw'); if (i2) i2.disabled = false;
      return false;
    }
  }
  function encLockBook() {
    if (!BOOK.doc && !ENC.busy) return;
    drawToken++;
    wipePages();
    if (BOOK.doc) { try { BOOK.doc.destroy(); } catch (e) { } }
    BOOK.doc = null; BOOK.pages = TOC.total || 207; BOOK.w = 612; BOOK.h = 859; BOOK.err = ''; BOOK.source = '';
    ENC.busy = false; ENC.phase = ''; ENC.err = '';
    toast('PDF를 다시 잠갔어요 · 열려면 비밀번호가 필요해요');
    render();
  }

  /* ── 페이지 그리기 (1·2·3쪽 펼침) ── */
  function visiblePages() {
    const out = [];
    for (let i = 0; i < S.spread; i++) out.push(S.page + i);
    return out;
  }
  function cacheKey(n, pxw) { return n + '@' + Math.round(pxw); }
  async function pageCanvas(n, pxw) {
    const key = cacheKey(n, pxw);
    if (pageCache.has(key)) {
      const c = pageCache.get(key);
      pageCache.delete(key); pageCache.set(key, c);
      return c;
    }
    if (!BOOK.doc) throw new Error('no doc');
    const page = await BOOK.doc.getPage(n);
    const v1 = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: pxw / v1.width });
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(vp.width));
    c.height = Math.max(1, Math.round(vp.height));
    const ctx = c.getContext('2d', { alpha: false });
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: ctx, viewport: vp, intent: 'display' }).promise;
    try { page.cleanup(); } catch (e) { }
    pageCache.set(key, c);
    while (pageCache.size > CACHE_MAX) {
      const k = pageCache.keys().next().value;
      const d = pageCache.get(k);
      try { d.width = 0; d.height = 0; } catch (e) { }
      pageCache.delete(k);
    }
    return c;
  }
  function sheetAvail() {
    const sheet = $('#sheet');
    if (!sheet) return null;
    const cs = getComputedStyle(sheet);
    const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
    return {
      w: Math.max(120, sheet.clientWidth - padX),
      h: Math.max(160, sheet.clientHeight - padY)
    };
  }
  async function paintSpread() {
    const tok = ++drawToken;
    const box = sheetAvail();
    const leaves = $$('#spread .leaf');
    if (!box || !leaves.length || !BOOK.doc) return;
    const pages = visiblePages();
    const gap = 14;
    const cols = clamp(S.spread, 1, 3);
    const wMax = Math.max(80, (box.w - gap * (cols - 1)) / cols);
    const fit = Math.min(wMax / BOOK.w, box.h / BOOK.h);
    const scale = fit * S.zoom;
    const cssW = Math.max(60, Math.round(BOOK.w * scale));
    const cssH = Math.max(80, Math.round(BOOK.h * scale));
    const dpr = Math.min(2.5, Math.max(1.5, window.devicePixelRatio || 1));
    const shownPages = [];

    leaves.forEach((leaf, i) => {
      const n = (i < S.spread) ? pages[i] : null;
      const show = n != null && n <= BOOK.pages;
      leaf.hidden = !show;
      const cv = leaf.querySelector('canvas');
      if (!show) { if (cv) cv.dataset.page = ''; return; }
      shownPages.push(n);
      leaf.style.width = cssW + 'px';
      leaf.style.height = cssH + 'px';
      if (cv) {
        cv.style.width = cssW + 'px';
        cv.style.height = cssH + 'px';
        cv.dataset.page = String(n);
        let bw = Math.round(cssW * dpr);
        if (bw > 2200) bw = 2200;                       // 아주 넓은 화면에서 캔버스 메모리 폭주 방지
        const bh = Math.max(1, Math.round(bw * BOOK.h / BOOK.w));
        if (cv.width !== bw || cv.height !== bh) { cv.width = bw; cv.height = bh; }
        leaf.classList.add('loading');
      }
    });

    const sheet = $('#sheet');
    if (sheet && navTick !== lastPaintedNav) { lastPaintedNav = navTick; sheet.scrollTop = 0; sheet.scrollLeft = 0; }

    for (let i = 0; i < S.spread; i++) {
      const n = (i < S.spread) ? pages[i] : null;
      if (n == null || n > BOOK.pages) continue;
      const leaf = leaves[i];
      const cv = leaf && leaf.querySelector('canvas');
      if (!cv) continue;
      try {
        const src = await pageCanvas(n, cssW * dpr);
        if (tok !== drawToken) return;
        const ctx = cv.getContext('2d', { alpha: false });
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, cv.width, cv.height);
        ctx.drawImage(src, 0, 0, cv.width, cv.height);
        leaf.classList.remove('loading');
      } catch (e) {
        if (tok === drawToken) console.warn('render fail', n, e);
      }
    }
    if (tok !== drawToken) return;
    const sp = $('#spread');
    if (sp) sp.dataset.rendered = shownPages.join(',');
    /* 다음·이전 펼침을 미리 그려 두면 넘김이 빠르다 */
    const ahead = pages.map(p => p + cols).concat(pages.map(p => p - cols));
    setTimeout(() => {
      if (tok !== drawToken || !BOOK.doc) return;
      ahead.forEach(n => { if (n >= 1 && n <= BOOK.pages) pageCanvas(n, cssW * dpr).catch(() => { }); });
    }, 450);
  }

  /* ── 폭에 맞춰 자동 1쪽 / 2쪽 / 3쪽 ── */
  function stageWidth() {
    const st = document.getElementById('stage');
    if (st && st.clientWidth) return Math.round(st.clientWidth);
    return Math.round(document.documentElement.clientWidth || window.innerWidth || 0);
  }
  function spreadFor(pref, w) {
    if (pref <= 1) return 1;
    if (pref === 3) return w >= SP_MIN3 ? 3 : (w >= SP_MIN2 ? 2 : 1);
    return w >= SP_MIN2 ? 2 : 1;
  }
  function paintSpreadSeg() {
    const seg = document.getElementById('spreadSeg');
    if (seg) {
      $$('#spreadSeg button').forEach(b => b.classList.toggle('on', parseInt(b.dataset.sp, 10) === S.spread));
      const auto = S.prefSpread !== S.spread;
      seg.classList.toggle('auto', auto);
      seg.title = auto ? `폭이 좁아 지금은 ${S.spread}쪽으로 보는 중 · 넓히면 ${S.prefSpread}쪽으로 돌아갑니다` : '';
    }
    $$('#spSeg button').forEach(b => b.classList.toggle('on', parseInt(b.dataset.sp, 10) === S.prefSpread));
  }
  function syncSpread(notify) {
    const eff = spreadFor(S.prefSpread, stageWidth());
    if (eff === S.spread) { paintSpreadSeg(); return false; }
    const from = S.spread;
    S.spread = eff;
    paintSpreadSeg();
    if (notify) {
      if (eff < from) toast(`교재 폭이 좁아 ${eff}쪽으로 자동 전환했어요`);
      else toast(`폭이 넓어져 ${eff}쪽으로 돌아왔어요`);
    }
    return true;
  }
  function setZoom(z) {
    S.zoom = clamp(Math.round(z * 100) / 100, 0.5, 4);
    sSet('zoom', S.zoom);
    updateZoomUI();
    if (S.view === 'read' && BOOK.doc) paintSpread();
  }
  function updateZoomUI() {
    const v = $('#pzVal'); if (v) v.textContent = Math.round(S.zoom * 100) + '%';
    const f = $('#pzFit'); if (f) f.disabled = Math.abs(S.zoom - 1) < 0.001;
    const zo = $('#pzOut'), zi = $('#pzIn');
    if (zo) zo.disabled = S.zoom <= 0.5;
    if (zi) zi.disabled = S.zoom >= 4;
  }
  function setSpread(n) {
    S.prefSpread = n === 3 ? 3 : (n === 1 ? 1 : 2);
    sSet('spread', String(S.prefSpread));
    sSet('pdf_spread', S.prefSpread >= 2 ? '1' : '0');   // 기존 키(pdf_spread)와도 호환 유지
    navTick++;
    const eff = spreadFor(S.prefSpread, stageWidth());
    S.spread = eff;
    paintSpreadSeg();
    if (eff !== S.prefSpread) toast(`교재 폭이 좁아 지금은 ${eff}쪽으로 보여요 · 창을 넓히거나 영상 칸을 줄이면 ${S.prefSpread}쪽으로 돌아갑니다`);
    if (S.view === 'read' && BOOK.doc) { updateSideNav(); paintSpread(); }
    if (S.view === 'set') render();
  }
  function updateSideNav() {
    const sp = $('#sidePrev'), sn = $('#sideNext');
    if (!sp || !sn) return;
    sp.disabled = S.page <= 1;
    sn.disabled = S.page + clamp(S.spread, 1, 3) - 1 >= BOOK.pages;
  }

  /* ───────────────────────── 목차 도우미 ───────────────────────── */
  function tocPanelFits() { return window.innerWidth > 1100; }
  function currentTocPage() {
    if (S.view === 'read') return S.page;
    if (S.view === 'quiz' && S.part && PARTS[S.part]) return PARTS[S.part].end;
    return null;
  }
  function curPartCard() {
    const info = PART_OF_PAGE[S.page] || PART_OF_PAGE[S.page + 1] || null;
    if (!info) {
      const pages = visiblePages().filter(n => n <= BOOK.pages);
      const lbl = pages.length > 1 ? `${pages[0]}–${pages[pages.length - 1]}쪽` : `${pages[0] || S.page}쪽`;
      return `<div class="rtoc-cur plain">
        <div class="rc-k">치트키 2025</div>
        <div class="rc-t">${lbl}</div>
        <div class="rc-m">표지·목차·부록</div>
      </div>`;
    }
    const p = info.ref;
    const n = p.problems.length;
    return `<div class="rtoc-cur">
      <div class="rc-k">${esc(SUBJ_NAME[info.subj])} · PART ${pad2(p.no)}</div>
      <div class="rc-t">${esc(partLabelShort(p))}</div>
      <div class="rc-m">p.${p.start}${p.end > p.start ? `–${p.end}` : ''} · ${p.end - p.start + 1}쪽${n ? ` · 기출 ${n}문제` : ''}</div>
      ${n ? `<button type="button" class="rc-go" data-quiz="${info.subj}#${p.no}">이 PART 기출 ${n}문제 →</button>` : ''}
    </div>`;
  }
  function viewRtoc(forYt) {
    const curInfo = tocActive(currentTocPage());
    const curSubj = curInfo ? curInfo.subj : (S.view === 'read' ? tocSubjOfPage(S.page) : (S.view === 'quiz' && S.part ? S.part.split('#')[0] : null));
    const hereSubj = curInfo && curInfo.part ? curInfo.subj : null;
    const hereNo = curInfo && curInfo.part ? curInfo.part.no : null;
    if (tocPick && tocPick.book !== curSubj) tocPick = null;
    const body = SUBJECTS.map(s => {
      const open = tocPick ? tocPick.subj === s.id : s.id === curSubj;
      const parts = s.parts.map(p => {
        const here = hereSubj === s.id && hereNo === p.no;
        const rec = PARTS[`${s.id}#${p.no}`];
        const cnt = rec && rec.problems.length ? ` · 기출 ${rec.problems.length}문제` : '';
        return `<button type="button" class="rtoc-key${here ? ' here' : ''}" data-toc-page="${p.start}" data-toc-part="${s.id}#${p.no}" title="${esc(p.items.join(' · '))} · p.${p.start}${p.end > p.start ? `–${p.end}` : ''}${cnt}">
          <span class="no">${pad2(p.no)}</span><span class="tt">${esc(partLabelShort(p))}</span><span class="pg">p.${p.start}</span>
        </button>`;
      }).join('');
      const extras = s.extras.map(ex => `<button type="button" class="rtoc-key extra" data-toc-page="${ex.start}" title="${esc(ex.label)} · p.${ex.start}–${ex.end}">
          <span class="no">부록</span><span class="tt">${esc(ex.label)}</span><span class="pg">p.${ex.start}</span>
        </button>`).join('');
      return `<div class="rtoc-subj${open ? ' open' : ''}">
        <button type="button" class="rtoc-subjbtn${s.id === curSubj ? ' on' : ''}" data-toc-subj="${s.id}" aria-expanded="${open ? 'true' : 'false'}">
          <span class="nm">${esc(s.name)}</span><span class="cnt" title="PART ${s.parts.length}개">${s.parts.length}</span><span class="chev" aria-hidden="true">›</span>
        </button>
        <div class="rtoc-keys">${parts}${extras}</div>
      </div>`;
    }).join('');
    return `<aside class="rtoc-panel" aria-label="전체 목차">
      <div class="rtoc-head"><b>목차</b><button type="button" class="rtoc-x" data-rtoc-close="1" title="목차 접기" aria-label="목차 접기">✕</button></div>
      ${forYt ? '' : curPartCard()}
      <div class="rtoc-body" id="${forYt ? 'ytRtocBody' : 'rtocBody'}">${body}</div>
    </aside>`;
  }
  function scrollTocHere() {
    const body = $('#rtocBody');
    if (!body) return;
    body.scrollTop = tocScroll;
    const here = body.querySelector('.rtoc-key.here');
    if (!here) return;
    const id = here.dataset.tocPart || '';
    if (id && id === tocHereKey) return;
    tocHereKey = id;
    const hb = here.offsetTop, he = hb + here.offsetHeight, ch = body.clientHeight;
    if (hb < tocScroll + 8) tocScroll = Math.max(0, hb - 8);
    else if (he > tocScroll + ch - 8) tocScroll = Math.max(0, he - ch + 8);
    body.scrollTop = tocScroll;
  }
  function syncYtToc() {
    const host = $('#ytToc'), sep = $('#ytSep');
    if (!host || !sep) return;
    const show = !!ytOn && ytTocOpen && (S.view === 'read' || S.view === 'quiz');
    if (!show) {
      if (host.firstChild) host.replaceChildren();
      host.dataset.sig = '';
      host.hidden = true; sep.hidden = true;
      return;
    }
    const html = viewRtoc(true);
    if (host.dataset.sig !== html) {
      host.innerHTML = html;
      host.dataset.sig = html;
      const yb = host.querySelector('.rtoc-body');
      if (yb) yb.onscroll = () => { tocScroll = yb.scrollTop; };
    }
    host.hidden = false; sep.hidden = false;
  }
  function toggleTocSubj(b) {
    const sk = b.dataset.tocSubj;
    const open = b.getAttribute('aria-expanded') !== 'true';
    const curInfo = tocActive(currentTocPage());
    const curSubj = curInfo ? curInfo.subj : (S.view === 'read' ? tocSubjOfPage(S.page) : null);
    tocPick = { book: curSubj, subj: open ? sk : null };
    const scope = b.closest('.rtoc-panel') || document;
    $$('.rtoc-subj', scope).forEach(box => {
      const btn = box.querySelector('[data-toc-subj]');
      const on = !!tocPick.subj && btn && btn.dataset.tocSubj === tocPick.subj;
      box.classList.toggle('open', on);
      if (btn) btn.setAttribute('aria-expanded', on ? 'true' : 'false');
    });
    const body = b.closest('.rtoc-body');
    if (body && tocPick.subj) {
      const box = b.parentNode;
      requestAnimationFrame(() => {
        if (tocPick && tocPick.subj === sk) {
          const top = Math.max(0, box.offsetTop - 2);
          body.scrollTop = top;
          if (body.id === 'rtocBody') tocScroll = top;
        }
      });
    }
  }

  /* ───────────────────────── 유튜브 같이 보기 ───────────────────────── */
  let ytOn = false;
  let ytKind = sGet('yt_kind', ''); if (ytKind !== 'theory' && ytKind !== 'cbt') ytKind = '';
  let ytMode = sGet('yt_mode', 'auto') === 'manual' ? 'manual' : 'auto';
  let ytPct = parseFloat(sGet('yt_w', '')); if (!(ytPct >= 25 && ytPct <= 60)) ytPct = 55;
  let ytOverride = null;       // 문제 시작/풀이 시작으로 지정한 영상·시각
  let shownYtSrc = '';
  let mountedAt = 0;

  function theoryTarget(sid, pno) {
    const y = YT[sid]; if (!y || !y.theory) return null;
    const th = y.theory;
    let v = th.parts ? th.parts[String(pno)] : 0;
    if (v == null) v = 0;
    const note = (th.notes && th.notes[String(pno)]) || '';
    if (typeof v === 'object') {
      return { vid: v.vid || th.vid, sec: Number(v.sec || 0), title: v.title || th.title, note: v.note || note, list: th.list || '', kind: 'theory' };
    }
    return { vid: th.vid, sec: Number(v) || 0, title: th.title, note, list: th.list || '', kind: 'theory' };
  }
  function cbtTarget(sid, pno) {
    const y = YT[sid]; if (!y || !y.cbt) return null;
    const cb = y.cbt;
    let v = cb.parts ? cb.parts[String(pno)] : null;
    if (v && typeof v === 'object') v = v.vid;
    if (!v) return null;
    return { vid: v, sec: 0, title: `${cb.title} PART ${pad2(pno)}`, note: (cb.notes && cb.notes[String(pno)]) || '', list: cb.list || '', kind: 'cbt' };
  }
  function ytContext() {
    if (S.view === 'read') {
      const subj = subjectOfPage(S.page) || tocSubjOfPage(S.page);
      if (!subj) return null;
      const rec = PART_OF_PAGE[S.page];
      let pno = rec ? rec.part : (SUBJ[subj].parts[0] ? SUBJ[subj].parts[0].no : null);
      if (pno == null) return null;
      return { subj, partNo: pno, cover: !rec };
    }
    if (S.view === 'quiz' && S.part) {
      const a = S.part.split('#');
      return { subj: a[0], partNo: parseInt(a[1], 10), cover: false };
    }
    return null;
  }
  function effectiveYtKind(ctx) {
    const k = ytKind || (S.subject === 'circuit' ? 'cbt' : 'theory');
    if (k === 'cbt' && (!ctx || !cbtTarget(ctx.subj, ctx.partNo))) return 'theory';
    return k;
  }
  function ytTarget() {
    if (ytOverride) return ytOverride;
    const ctx = ytContext(); if (!ctx) return null;
    const kind = effectiveYtKind(ctx);
    const name = (YT[ctx.subj] && YT[ctx.subj].name) || SUBJ_NAME[ctx.subj] || '';
    if (kind === 'cbt') {
      const t = cbtTarget(ctx.subj, ctx.partNo);
      if (t) return {
        vid: t.vid, sec: 0, kind: 'cbt', title: t.title, list: t.list, note: t.note,
        label: `${name} · 소현쌤 기출풀이 PART ${pad2(ctx.partNo)} · 0:00부터`
      };
    }
    const t = theoryTarget(ctx.subj, ctx.partNo);
    if (!t) return null;
    return {
      vid: t.vid, sec: t.sec, kind: 'theory', title: t.title, list: t.list, note: t.note,
      label: `${name} · 이론 PART ${pad2(ctx.partNo)} · ${fmt(t.sec)}부터`
    };
  }
  function setYtLabel(txt, idle, hint) {
    const el = $('#ytAuto'); if (!el) return;
    el.textContent = txt;
    el.title = hint || txt;
    el.classList.toggle('idle', !!idle);
  }
  function ytMount(src, url, meta, force) {
    if (src === shownYtSrc && !force) return false;
    if (src === shownYtSrc && force && Date.now() - mountedAt < 500) return false;   // 연달아 두 번 여는 것 방지
    mountedAt = Date.now();
    shownYtSrc = src;
    const f = document.createElement('iframe');
    f.src = src; f.title = '유튜브 영상';
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true;
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    $('#ytBox').replaceChildren(f);
    const op = $('#ytOpen');
    op.href = url; op.hidden = false; op.textContent = `▶ 유튜브에서 열기 (${fmt(meta.sec)}부터) ↗`;
    const ls = $('#ytList');
    if (meta.list) { ls.href = listUrl(meta.list); ls.hidden = false; } else { ls.hidden = true; ls.removeAttribute('href'); }
    const note = $('#ytNote');
    if (meta.note) { note.textContent = 'ℹ ' + meta.note; note.hidden = false; } else { note.textContent = ''; note.hidden = true; }
    return true;
  }
  function ytSync(force) {
    if (!ytOn) return;
    if (ytMode === 'manual') return;
    const t = ytTarget();
    if (!t) { setYtLabel('⚡ 자동 연동 · 과목·PART를 고르면 그 강의로 이동합니다', true); return; }
    const hint = [t.title, t.note].filter(Boolean).join(' · ');
    setYtLabel('⚡ 자동 연동 · ' + t.label, false, hint);
    ytMount(embedUrl(t.vid, t.sec, true), watchUrl(t.vid, t.sec), t, force);
  }
  function paintYt() {
    const seg = $('#ytKindSeg');
    if (seg) {
      const ctx = ytContext();
      const eff = ctx ? effectiveYtKind(ctx) : (ytKind || (S.subject === 'circuit' ? 'cbt' : 'theory'));
      $$('button', seg).forEach(b => {
        const k = b.dataset.ytk;
        const y = YT[ctx ? ctx.subj : S.subject];
        const hasCbt = !ctx ? !!(y && y.cbt) : !!cbtTarget(ctx.subj, ctx.partNo);
        b.classList.toggle('on', k === eff);
        b.disabled = (k === 'cbt') && !hasCbt;
        if (k === 'cbt') b.title = hasCbt ? '배러데이 소현쌤 기출풀이 영상' : '이 과목은 기출풀이 영상이 없어요';
        else b.title = '전기치트키 이론 강의';
      });
    }
    const mb = $('#ytModeBtn');
    if (mb) {
      mb.textContent = ytMode === 'manual' ? '자동 연동' : '직접 입력';
      mb.classList.toggle('on', ytMode === 'manual');
      mb.setAttribute('aria-pressed', String(ytMode === 'manual'));
    }
    const form = $('#ytForm'); if (form) form.hidden = ytMode !== 'manual';
    if (ytMode === 'manual') setYtLabel('✎ 직접 입력 · 주소를 붙여넣고 재생을 누르세요', true);
  }
  function setYtOn(on) {
    ytOn = !!on;
    document.body.classList.toggle('yt-on', ytOn);
    $('#ytPane').hidden = !ytOn;
    $('#ytGrip').hidden = !ytOn;
    $('#ytBtn').classList.toggle('on', ytOn);
    $('#ytBtn').setAttribute('aria-pressed', String(ytOn));
    if (ytOn) {
      $('#ytWarn').hidden = location.protocol !== 'file:';
      const inp = $('#ytUrl'); if (inp) inp.value = sGet('yt_url', '');
      shownYtSrc = '';
      if (ytMode === 'manual') $('#ytBox').textContent = '주소를 붙여넣고 재생을 눌러 주세요';
      syncSpread(false);
      render();
    } else {
      shownYtSrc = '';
      $('#ytBox').textContent = ytMode === 'manual' ? '주소를 붙여넣고 재생을 눌러 주세요' : '과목·PART를 고르면 그 강의가 열립니다';
      $('#ytOpen').hidden = true; $('#ytList').hidden = true; $('#ytNote').hidden = true;
      syncSpread(false);
      render();
    }
  }
  function setYtKind(k) {
    const ctx = ytContext();
    const subj = ctx ? ctx.subj : S.subject;
    const y = YT[subj];
    if (k === 'cbt') {
      const ok = ctx ? !!cbtTarget(ctx.subj, ctx.partNo) : !!(y && y.cbt);
      if (!ok) { toast('이 과목은 기출풀이 영상이 없어요'); paintYt(); return; }
    }
    ytKind = k === 'cbt' ? 'cbt' : 'theory';
    sSet('yt_kind', ytKind);
    ytOverride = null;
    shownYtSrc = '';
    paintYt();
    if (ytOn) ytSync(true);
  }
  function toggleYtMode() {
    ytMode = ytMode === 'auto' ? 'manual' : 'auto';
    sSet('yt_mode', ytMode);
    if (ytMode === 'auto') {
      shownYtSrc = ''; ytOverride = null;
      paintYt();
      if (ytOn) ytSync(true);
    } else {
      paintYt();
      const inp = $('#ytUrl'); if (inp) { inp.value = sGet('yt_url', ''); inp.focus(); try { inp.select(); } catch (e) { } }
    }
  }
  function ytEmbedParse(text) {
    let u;
    try { u = new URL(/^https?:/i.test(text) ? text : 'https://' + text); } catch (e) { return null; }
    const host = u.hostname.replace(/^(www|m|music)\./, '');
    let id = '';
    if (host === 'youtu.be') id = u.pathname.slice(1);
    else if (host === 'youtube.com') id = u.searchParams.get('v') || (u.pathname.match(/^\/(?:shorts|live|embed)\/([^/]+)/) || [])[1] || '';
    else return null;
    if (id === 'videoseries') id = '';
    const list = u.searchParams.get('list');
    if (!/^[\w-]{11}$/.test(id)) id = '';
    if (!id && !list) return null;
    const q = new URLSearchParams();
    if (list) q.set('list', list);
    let sec = 0;
    const t = String(u.searchParams.get('t') || u.searchParams.get('start') || '').match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
    if (t) { sec = (+t[1] || 0) * 3600 + (+t[2] || 0) * 60 + (+t[3] || 0); if (sec) q.set('start', sec); }
    q.set('autoplay', '1');
    return { src: 'https://www.youtube.com/embed/' + (id || 'videoseries') + '?' + q.toString(), url: u.href, sec };
  }
  function ytPlayManual(text) {
    const v = ytEmbedParse(String(text || '').trim());
    if (!v) { toast('유튜브 영상 주소가 아니에요'); return; }
    if (ytMode !== 'manual') { ytMode = 'manual'; sSet('yt_mode', 'manual'); }
    paintYt();
    ytMount(v.src, v.url, { sec: v.sec, list: '', note: '' }, true);
    $('#ytOpen').textContent = '▶ 유튜브에서 열기 ↗';
    sSet('yt_url', v.url);
    const inp = $('#ytUrl'); if (inp) inp.value = v.url;
  }
  function jumpProblem(no, kind) {
    const p = D.problems[no]; if (!p) return;
    S.problem = no; sSet('problem', no);
    if (kind === 'solved') views[no] = 'solved'; else delete views[no];
    sSetJ('views', views);
    ytKind = 'cbt'; sSet('yt_kind', 'cbt');
    ytMode = 'auto'; sSet('yt_mode', 'auto');
    const sec = kind === 'solved' ? p.solvedSec : p.startSec;
    const part = PARTS[`circuit#${p.part}`] || {};
    const cb = (YT.circuit && YT.circuit.cbt) || {};
    const vid = (cb.parts && cb.parts[String(p.part)]) || part.videoId || '';
    const name = (YT.circuit && YT.circuit.name) || '회로이론';
    ytOverride = {
      vid, sec: Math.floor(Number(sec) || 0), kind: 'cbt',
      title: part.title || `PART ${pad2(p.part)} 기출풀이`, list: cb.list || '', note: p.note || '',
      label: `${name} · PART ${pad2(p.part)} ${p.no} ${kind === 'solved' ? '손글씨 풀이' : '문제'} · ${fmt(sec)}부터`
    };
    refreshCard(no);
    toast(kind === 'solved' ? `풀이 ${p.solvedLabel}부터 유튜브에서 재생` : `문제 ${p.startLabel}부터 유튜브에서 재생`);
    if (!ytOn) { setYtOn(true); }
    else { shownYtSrc = ''; paintYt(); ytSync(true); }
  }

  /* ───────────────────────── 렌더: 화면들 ───────────────────────── */
  function driveLinkHtml(label) {
    const url = String(DRIVE_PDF_URL || '').trim();
    if (!/^https?:\/\//i.test(url)) return '';
    return `<a class="drvlink" href="${esc(url)}" target="_blank" rel="noopener noreferrer" title="Google Drive에서 2025 교재 PDF 열기 (새 탭)"><span>${esc(label)}</span></a>`;
  }
  function applyDriveTop() {
    const a = $('#driveTop'); if (!a) return;
    const url = String(DRIVE_PDF_URL || '').trim();
    if (/^https?:\/\//i.test(url)) { a.href = url; a.hidden = false; }
    else { a.removeAttribute('href'); a.hidden = true; }
  }
  /* ── 🔒 2025 PDF 바로 열기 카드 (서재 홈 · 이론 잠금 화면 공용) ── */
  function encCardHtml(compact) {
    const busy = ENC.busy;
    const msg = busy ? ENC.phase : ENC.err;
    const isErr = !busy && !!ENC.err;
    return `<div class="enccard${compact ? ' compact' : ''}${busy ? ' busy' : ''}" id="encCard">
      <div class="pm-kick">치트키 25년 개정판 PDF</div>
      <h3 class="pm-title">🔒 2025 PDF 바로 열기</h3>
      <p class="pm-body">2025년 개정판 전기기사 필기 치트키 PDF(207쪽)가 <b>암호화된 교재 파일</b>로 앱 안에 들어 있어요.
        비밀번호를 넣고 <b>열기</b>를 누르면 다운로드나 파일 선택 없이 <b>바로</b> 열립니다.
        한 번 열면 이 탭이 열려 있는 동안은 다시 묻지 않아요.</p>
      <form class="encform" id="encForm" autocomplete="off" novalidate>
        <input type="password" id="encPw" class="encpw" placeholder="비밀번호" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="교재 비밀번호"${busy ? ' disabled' : ''}>
        <button type="submit" class="btn primary encopen" data-enc-open${busy ? ' disabled' : ''}>열기</button>
      </form>
      <div class="encmsg${isErr ? ' err' : ''}" id="encMsg" role="status" aria-live="polite"${msg ? '' : ' hidden'}>${esc(msg)}</div>
      <div class="enclinks">
        ${driveLinkHtml('📥 교재 PDF (Drive)')}
        <button type="button" class="drvlink" data-pdf-pick>📂 내 기기 PDF 파일로 열기</button>
      </div>
    </div>`;
  }

  function viewLib() {
    const st = overallStat();
    const subs = SUBJECTS.map((s, si) => {
      if (s.id === 'circuit') {
        const pct = st.total ? Math.round(st.marked / st.total * 100) : 0;
        return `<button type="button" class="subj-card" data-subj="${s.id}">
          <div class="subj-top">
            <span class="subj-no">${pad2(si + 1)}</span>
            <span class="subj-name">${esc(s.name)}</span>
            <span class="subj-pct">${st.marked}/${st.total}${st.x ? ` · ✕${st.x}` : ''}${st.t ? ` · △${st.t}` : ''}</span>
          </div>
          <div class="mini-bar"><i style="width:${pct}%"></i></div>
          <div class="subj-pct" style="margin-top:8px">p.${s.start}–${s.end} · PART ${s.parts.length}개 · 소현쌤 기출 ${st.total}문제</div>
        </button>`;
      }
      const badge = s.badge ? ` · ⓘ ${esc(s.badge)}` : '';
      return `<button type="button" class="subj-card" data-subj="${s.id}">
        <div class="subj-top">
          <span class="subj-no">${pad2(si + 1)}</span>
          <span class="subj-name">${esc(s.name)}</span>
          <span class="subj-pct">p.${s.start}–${s.end}</span>
        </div>
        <div class="mini-bar"><i style="width:0%"></i></div>
        <div class="subj-pct" style="margin-top:8px">PART ${s.parts.length}개 · 이론 강의·기출풀이 영상 연동${badge}</div>
      </button>`;
    }).join('');
    const circuit = SUBJ.circuit;
    const partChips = (circuit ? circuit.parts : []).map(p => {
      const rec = PARTS[`circuit#${p.no}`]; const c = countMarks(rec.problems); const n = rec.problems.length;
      return `<button type="button" class="pchip" data-quiz="circuit#${p.no}" title="${esc(p.items.join(' · '))}">
        <span class="pn">PART ${pad2(p.no)}</span><span class="pt">${esc(partLabelShort(p))}</span>
        <span class="pm">${n}문제${c.o ? ` · ○${c.o}` : ''}${c.t ? ` · △${c.t}` : ''}${c.x ? ` · ✕${c.x}` : ''}</span>
      </button>`;
    }).join('');
    const resumeLabel = BOOK.doc ? '📖 PDF 교재 이어보기' : '🔒 2025 PDF 바로 열기';
    const resumeDis = BOOK.loading ? ' disabled' : '';
    return `<div class="lib">
      <div class="lib-hero">
        <div class="lib-kick">2025 개정판 · 전기기사 필기 · PDF 1·2·3쪽 + 유튜브 같이 보기</div>
        <h2 class="lib-title">치트키 전자책 + 소현쌤 기출 99</h2>
        <p class="lib-sub">이론 ${BOOK.pages}쪽 · 6과목 ${TOTAL_PARTS} PART · 소현쌤 기출 ${st.total}문제(원본 캡처)</p>
        <div class="lib-stats">
          <div><b>${st.total}</b><span>소현쌤 기출</span></div>
          <div><b>${st.marked}</b><span>회독 표시한 문제</span></div>
          <div><b>${st.review}</b><span>다시 볼 문제 (△·✕)</span></div>
          <div><b>${BOOK.pages}</b><span>이론 쪽수</span></div>
        </div>
        <div class="btnrow">
          <button type="button" class="btn primary" id="resumeBtn"${resumeDis}>${resumeLabel}</button>
          <button type="button" class="btn" id="quiz99Btn">🎬 소현쌤 기출 99문제</button>
          ${driveLinkHtml('📥 교재 PDF (Drive)')}
          <button type="button" class="btn ghost" id="tocBtn2">목차</button>
        </div>
      </div>
      ${BOOK.doc ? '' : encCardHtml(false)}
      ${BOOK.err ? `<div class="pmerr">${esc(BOOK.err)}</div>` : ''}
      <div class="sec-h"><b>과목 · 종이교재 쪽수</b><span class="rule"></span><span class="subj-pct">회로이론 회독 ${st.marked} / ${st.total}</span></div>
      <div class="lib-grid">${subs}</div>
      <div class="sec-h"><b>회로이론 · PART별 소현쌤 기출</b><span class="rule"></span><span class="subj-pct">${st.total}문제 · 오타 0% 원본 캡처</span></div>
      <div class="partchips">${partChips}</div>
    </div>`;
  }

  function viewRead() {
    if (!BOOK.doc) {
      return `<div class="pdfstage"><div class="encwrap">${encCardHtml(true)}${BOOK.err ? `<div class="pmerr" style="max-width:620px">${esc(BOOK.err)}</div>` : ''}</div></div>`;
    }
    const pages = visiblePages();
    const showToc = S.tocPanelOpen && !ytOn && tocPanelFits();
    return `<div class="reader${showToc ? '' : ' no-toc'}">
      <div class="pagecol">
        <div class="sheet" id="sheet">
          <div class="spread" id="spread">
            <div class="leaf" data-slot="0"><canvas aria-label="${pages[0]}쪽"></canvas></div>
            <div class="leaf" data-slot="1" ${S.spread < 2 ? 'hidden' : ''}><canvas aria-label="${pages[1] || ''}쪽"></canvas></div>
            <div class="leaf" data-slot="2" ${S.spread < 3 ? 'hidden' : ''}><canvas aria-label="${pages[2] || ''}쪽"></canvas></div>
          </div>
        </div>
        <button type="button" class="sidenav prev" id="sidePrev" aria-label="이전 쪽" title="이전 쪽">‹</button>
        <button type="button" class="sidenav next" id="sideNext" aria-label="다음 쪽" title="다음 쪽">›</button>
      </div>
      ${showToc ? viewRtoc(false) : ''}
    </div>`;
  }

  const CYC_LEGEND = '<div class="cyc-legend"><span class="lg">회독</span> <b class="m-ok">○</b> 맞춤 · <b class="m-mb">△</b> 애매 · <b class="m-no">✕</b> 틀림</div>';

  function qCard(prob) {
    const no = prob.no;
    const solved = views[no] === 'solved';
    const m = marks[no] || '';
    const rev = !!revealed[no];
    const num = pad3(no);
    const cyc = [['o', '○', '맞춤'], ['t', '△', '애매'], ['x', '✕', '틀림']].map(([k, ch, word]) => {
      const on = m === k;
      const cls = on ? (k === 't' ? 'maybe on' : k === 'x' ? 'no on' : 'on') : '';
      return `<button type="button" data-mark="${k}" class="${cls}" aria-pressed="${on}" aria-label="${word}" title="${word}">${ch}</button>`;
    }).join('');
    const srcParts = [`PART ${pad2(prob.part)}`];
    if (prob.slidePage) srcParts.push(prob.slidePage);
    if (prob.startLabel) srcParts.push(prob.startLabel);
    const tag = prob.topic ? `<div class="qtagline" title="${esc(prob.topic)}">${esc(prob.topic)}</div>` : '';
    const img = solved ? prob.solvedImg : prob.problemImg;
    return `<article class="qcard${solved ? ' solved' : ''}${m ? ' marked-' + m : ''}" id="q-${no}" data-qid="${no}" data-part="${prob.subject}#${prob.part}">
      <div class="qhead">
        <div class="qno">${num.slice(0, -1)}<em>${num.slice(-1)}</em></div>
        <div class="mid">
          <div class="src">${esc(srcParts.join(' · '))}</div>
          ${tag}
        </div>
        <div class="hd-check">
          <div class="lab">회독</div>
          <div class="cyc">${cyc}</div>
        </div>
      </div>
      <figure class="qshot" title="누르면 크게 보기">
        <span class="shot-tag">${solved ? '손글씨 풀이' : '문제'}</span>
        <img loading="lazy" decoding="async" src="${esc(img)}" alt="${no}번 ${solved ? '손글씨 풀이' : '문제'} 화면">
      </figure>
      <div class="actrow">
        <button type="button" class="solbtn" data-toggle="view" aria-expanded="${solved}">${solved ? '⇄ 문제 화면 보기' : '⇄ 풀이 화면 보기'}</button>
        <button type="button" class="vbtn" data-jump="start" title="${esc(prob.startLabel)}부터 문제 화면 재생">▶ ${esc(prob.startLabel)} 문제 시작</button>
        <button type="button" class="vbtn" data-jump="solved" title="${esc(prob.solvedLabel)}부터 손글씨 풀이 재생">▶ ${esc(prob.solvedLabel)} 풀이 시작</button>
        <button type="button" class="hbtn" data-toggle="ans" aria-pressed="${rev}">${rev ? '정답 가리기' : '정답 보기'}</button>
      </div>
      <div class="ansbox" ${rev ? '' : 'hidden'}>
        <div class="ansbar"><span class="al">정답</span><span class="an">${esc(prob.answerLabel || '')}</span></div>
        ${prob.mark ? `<div class="av">${esc(prob.mark)}</div>` : ''}
        ${prob.note ? `<div class="an-note">※ ${esc(prob.note)}</div>` : ''}
      </div>
    </article>`;
  }
  function emptyListHtml() {
    return `<div class="quiz-empty">이 필터에 해당하는 문제가 없어요.<br><button type="button" data-clear-filter="1">전체 문제 보기</button></div>`;
  }
  function chipHtml(id, label, n, f, attr) {
    return `<button type="button" class="fchip${f === id ? ' on' : ''}" ${attr || 'data-f'}="${id}">${label}<span class="badge">${n}</span></button>`;
  }
  function viewQuizSec() {
    const key = S.part;
    const p = key ? PARTS[key] : null;
    if (!p) return `<div class="quiz-sec"><div class="quiz-empty">PART를 찾지 못했어요. 목차에서 다시 골라 주세요.</div></div>`;
    const s = SUBJ[p.sid];
    const f = getFilter(key);
    const c = quizCounts(p);
    const chips = chipHtml('all', '전체', c.all, f) + chipHtml('o', '○ 맞춤', c.o, f) + chipHtml('t', '△ 애매', c.t, f) + chipHtml('x', '✕ 틀림', c.x, f);
    const anyHidden = p.problems.some(no => !revealed[no]);
    return `<div class="quiz-sec">
      <div class="qtop">
        <div class="quiz-hd">
          <span class="kh">기출</span>
          <h2>PART ${pad2(p.no)} · ${esc(partLabelShort(p))}</h2>
          <span class="cnt">${p.problems.length}문제</span>
        </div>
        <div class="quiz-sub">
          ${esc(s.name)}<span class="sep">·</span>p.${p.start}${p.end > p.start ? `–${p.end}` : ''}<span class="sep">·</span>배러데이 소현쌤 핵심 기출 원본 캡처(오타 0%)
          <button type="button" class="hbtn" data-page="${p.start}">‹ 이론 p.${p.start}</button>
        </div>
      </div>
      <div class="qbar">
        <div class="filters" id="qFilters">${chips}</div>
        <button type="button" class="hbtn" id="ansToggleAll" ${p.problems.length ? '' : 'disabled'}>${anyHidden ? '정답 모두 보기' : '정답 모두 가리기'}</button>
      </div>
      ${CYC_LEGEND}
      <div id="qlist" class="qgrid"></div>
    </div>`;
  }
  function viewWrong() {
    const f = ['tx', 't', 'x'].indexOf(S.wrongFilter) >= 0 ? S.wrongFilter : 'tx';
    const picked = wrongPickedNos();
    const cTx = QALL.filter(q => { const m = marks[q.no]; return m === 't' || m === 'x'; }).length;
    const cT = QALL.filter(q => marks[q.no] === 't').length;
    const cX = QALL.filter(q => marks[q.no] === 'x').length;
    const chips = chipHtml('tx', '△·✕ 모두', cTx, f, 'data-wf') + chipHtml('t', '△ 애매', cT, f, 'data-wf') + chipHtml('x', '✕ 틀림', cX, f, 'data-wf');
    let body = '';
    if (!picked.length) {
      body = `<div class="quiz-empty">아직 △·✕로 표시한 문제가 없어요.<br>기출 화면에서 회독 버튼을 눌러 표시해 보세요.</div>`;
    } else {
      const circuit = SUBJ.circuit;
      (circuit ? circuit.parts : []).forEach(p => {
        const rec = PARTS[`circuit#${p.no}`];
        const qs = picked.map(no => D.problems[no]).filter(q => q && q.part === p.no);
        if (!qs.length) return;
        body += `<div class="pbar"><span>PART ${pad2(p.no)}</span> ${esc(partLabelShort(rec))}<em>${qs.length}</em></div>`;
        body += `<div class="qgrid">${qs.map(q => qCard(q)).join('')}</div>`;
      });
    }
    const anyHidden = picked.some(no => !revealed[no]);
    return `<div class="quiz-sec">
      <div class="quiz-hd"><span class="kh">오답</span><h2>오답노트</h2><span class="cnt">${picked.length}문제</span></div>
      <div class="quiz-sub">△(애매)와 ✕(틀림)로 표시한 회로이론 문제만 모아 다시 볼 수 있어요.</div>
      <div class="qbar">
        <div class="filters" id="wrongFilters">${chips}</div>
        ${picked.length ? `<button type="button" class="hbtn" id="ansToggleAll">${anyHidden ? '정답 모두 보기' : '정답 모두 가리기'}</button>` : ''}
      </div>
      ${CYC_LEGEND}
      ${body}
    </div>`;
  }
  function viewSet() {
    const t = S.theme === 'dark' ? 'dark' : 'paper';
    const pdfStatus = BOOK.doc
      ? `${BOOK.pages}쪽 · ${BOOK.source === 'enc' ? '이 탭에서 열림 (메모리)' : '이 기기에 저장됨'}`
      : '🔒 잠김 · 비밀번호 필요';
    return `<div class="sheet-card">
      <div class="quiz-hd"><span class="kh">설정</span><h2>읽기 설정</h2></div>
      <div class="set-row"><b>화면</b>
        <span class="seg" id="themeSeg">
          <button type="button" data-t="${'paper'}" class="${t === 'paper' ? 'on' : ''}">밝게</button>
          <button type="button" data-t="${'dark'}" class="${t === 'dark' ? 'on' : ''}">어둡게</button>
        </span></div>
      <div class="set-row"><b>기본 쪽 보기</b>
        <span class="seg" id="spSeg">
          <button type="button" data-sp="1" class="${S.prefSpread === 1 ? 'on' : ''}">1쪽</button>
          <button type="button" data-sp="2" class="${S.prefSpread === 2 ? 'on' : ''}">2쪽 펼침</button>
          <button type="button" data-sp="3" class="${S.prefSpread === 3 ? 'on' : ''}">3쪽 펼침</button>
        </span></div>
      <div class="set-row"><b>이론 PDF</b><span class="subj-pct" id="setPdf">${pdfStatus}</span></div>
      <div class="btnrow">
        <button type="button" class="btn" id="backBtn">← 돌아가기</button>
        ${BOOK.doc ? '<button type="button" class="btn" id="encLockBtn">🔒 PDF 다시 잠그기</button>' : ''}
        <button type="button" class="btn primary" data-pdf-pick>${BOOK.doc ? 'PDF 다시 고르기' : 'PDF 파일 등록'}</button>
        ${BOOK.doc && BOOK.source !== 'enc' ? '<button type="button" class="btn danger" id="pdfDeleteBtn">저장된 PDF 삭제</button>' : ''}
      </div>
      <div class="set-drv">
        ${driveLinkHtml('📥 교재 PDF (Drive)')}
        <p class="drvnote">보통은 서재의 <b>🔒 2025 PDF 바로 열기</b> 카드에 비밀번호를 넣으면 됩니다.
          Google Drive에서 PDF를 내려받은 뒤 위 <b>${BOOK.doc ? 'PDF 다시 고르기' : 'PDF 파일 등록'}</b>으로 파일을 직접 선택해 열 수도 있어요.</p>
      </div>
      <p class="lib-sub" style="font-size:12.5px;margin-top:16px;line-height:1.7">
        회독 기록은 <b>이 기기 브라우저에만 저장</b>됩니다(서버 동기화 없음).
        교재는 <b>암호화된 파일(book2025.enc)</b>로 앱에 들어 있고, 비밀번호를 넣어 연 PDF는 <b>이 탭 메모리</b>에만 유지됩니다.
        다른 기기에서 열려면 그 기기에서도 비밀번호를 넣어 주세요.</p>
    </div>`;
  }

  /* ───────────────────────── 렌더 ───────────────────────── */
  function render() {
    document.documentElement.classList.toggle('dark', S.theme === 'dark');
    document.body.classList.toggle('yt-on', ytOn);
    const stage = $('#stage');
    stage.className = 'view-' + S.view;
    syncSpread(false);
    if (S.view === 'lib') stage.innerHTML = viewLib();
    else if (S.view === 'read') stage.innerHTML = viewRead();
    else if (S.view === 'quiz') stage.innerHTML = viewQuizSec();
    else if (S.view === 'wrong') stage.innerHTML = viewWrong();
    else if (S.view === 'set') stage.innerHTML = viewSet();
    if (S.view !== 'read') window.scrollTo(0, 0);
    afterRender();
  }

  function afterRender() {
    const bar = $('#barTitle'), bp = $('#barPg');
    const hb = $('#homeBtn'); if (hb) hb.classList.toggle('on', S.view === 'lib');
    const tb = $('#tocBtn'); if (tb) tb.classList.toggle('on', S.view === 'read' && (ytOn ? ytTocOpen : (tocPanelFits() && S.tocPanelOpen)));
    const sb = $('#setBtnTop'); if (sb) sb.classList.toggle('on', S.view === 'set');
    const wb = $('#wrongBtn'); if (wb) wb.classList.toggle('on', S.view === 'wrong');
    const rt = $('#readTools'); if (rt) rt.hidden = !(S.view === 'read' && !!BOOK.doc);

    if (S.view === 'read') {
      const bq = $('#barQuiz');
      if (!BOOK.doc) {
        /* 이론 잠금 화면: 제목만 두고 쪽수·기출 칩은 숨김 */
        bar.textContent = '전기기사 필기 치트키 2025';
        if (bp) bp.hidden = true;
        if (bq) { bq.hidden = true; bq.dataset.quiz = ''; }
        paintSpreadSeg();
        updateZoomUI();
        updateSideNav();
      } else {
        const info = PART_OF_PAGE[S.page] || visiblePages().map(n => PART_OF_PAGE[n]).find(Boolean) || null;
        const s = info ? SUBJ[info.subj] : (SUBJ[subjectOfPage(S.page)] || null);
        bar.textContent = s ? (info ? `${s.name} · PART ${pad2(info.part)}` : s.name) : '전기기사 필기 치트키 2025';
        if (bp) {
          bp.hidden = false;
          const pages = visiblePages().filter(n => n <= BOOK.pages);
          bp.textContent = pages.length > 1 ? `p.${pages[0]}–${pages[pages.length - 1]} / ${BOOK.pages}` : `p.${pages[0] || S.page} / ${BOOK.pages}`;
        }
        if (bq) {
          if (info && info.ref.problems.length) {
            bq.hidden = false;
            bq.dataset.quiz = `${info.subj}#${info.ref.no}`;
            bq.innerHTML = `이 PART 기출 <b>${info.ref.problems.length}</b> →`;
          } else { bq.hidden = true; bq.dataset.quiz = ''; }
        }
        paintSpreadSeg();
        updateZoomUI();
        updateSideNav();
        paintSpread();
      }
    } else if (S.view === 'quiz') {
      const p = S.part ? PARTS[S.part] : null;
      const sk = p ? p.sid : '';
      bar.textContent = p ? `${SUBJ_NAME[sk] || ''} · PART ${pad2(p.no)} 기출` : '기출';
      if (bp) bp.hidden = true;
      if (p) renderQuizList();
    } else if (S.view === 'wrong') {
      bar.textContent = '오답노트'; if (bp) bp.hidden = true;
    } else if (S.view === 'set') {
      bar.textContent = '설정'; if (bp) bp.hidden = true;
    } else {
      bar.textContent = '전기기사 필기 치트키 2025'; if (bp) bp.hidden = true;
    }

    document.body.classList.toggle('yt-on', ytOn);
    $('#ytPane').hidden = !ytOn;
    $('#ytGrip').hidden = !ytOn;
    $('#ytBtn').classList.toggle('on', ytOn);
    $('#ytBtn').setAttribute('aria-pressed', String(ytOn));
    document.documentElement.style.setProperty('--ytw', ytPct + 'vw');
    syncYtToc();
    paintYt();
    ytSync(false);

    const rb = $('#rtocBody');
    if (rb) {
      rb.onscroll = () => { tocScroll = rb.scrollTop; };
      requestAnimationFrame(scrollTocHere);
    }
  }

  function renderQuizList() {
    const list = $('#qlist'); if (!list) return;
    const p = S.part ? PARTS[S.part] : null; if (!p) return;
    const f = getFilter(S.part);
    const qs = p.problems.filter(no => matchFilter(no, f));
    list.innerHTML = qs.length ? qs.map(no => qCard(D.problems[no])).join('') : emptyListHtml();
    updateFilterCounts();
    updateAnsAllLabel();
  }
  function updateFilterCounts() {
    if (S.view === 'quiz' && S.part && PARTS[S.part]) {
      const c = quizCounts(PARTS[S.part]);
      $$('#qFilters .fchip').forEach(b => { const bd = $('.badge', b); if (bd) bd.textContent = c[b.dataset.f] != null ? c[b.dataset.f] : 0; });
    }
  }
  function updateAnsAllLabel() {
    const btn = $('#ansToggleAll'); if (!btn) return;
    let scope = [];
    if (S.view === 'quiz' && S.part && PARTS[S.part]) scope = PARTS[S.part].problems;
    else if (S.view === 'wrong') scope = wrongPickedNos();
    const anyHidden = scope.some(no => !revealed[no]);
    btn.textContent = anyHidden ? '정답 모두 보기' : '정답 모두 가리기';
    btn.disabled = scope.length === 0;
  }
  function toggleAnsAll() {
    let scope = [];
    if (S.view === 'quiz' && S.part && PARTS[S.part]) scope = PARTS[S.part].problems;
    else if (S.view === 'wrong') scope = wrongPickedNos();
    if (!scope.length) return;
    const anyHidden = scope.some(no => !revealed[no]);
    if (anyHidden) scope.forEach(no => { revealed[no] = 1; });
    else scope.forEach(no => { delete revealed[no]; });
    sSetJ('revealed', revealed);
    const y = window.scrollY; render(); window.scrollTo(0, y);
  }

  function refreshCard(no) {
    const card = document.getElementById('q-' + no); if (!card) return;
    const p = D.problems[no]; if (!p) return;
    const m = marks[no] || '';
    const solved = views[no] === 'solved';
    const rev = !!revealed[no];
    card.classList.toggle('solved', solved);
    card.classList.toggle('marked-o', m === 'o');
    card.classList.toggle('marked-t', m === 't');
    card.classList.toggle('marked-x', m === 'x');
    $$('.cyc button', card).forEach(b => {
      const k = b.dataset.mark; const on = m === k;
      b.className = on ? (k === 't' ? 'maybe on' : k === 'x' ? 'no on' : 'on') : '';
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const img = $('.qshot img', card);
    const want = solved ? p.solvedImg : p.problemImg;
    if (img && img.getAttribute('src') !== want) img.setAttribute('src', want);
    if (img) img.alt = `${no}번 ${solved ? '손글씨 풀이' : '문제'} 화면`;
    const st = $('.shot-tag', card); if (st) st.textContent = solved ? '손글씨 풀이' : '문제';
    const vb = $('[data-toggle="view"]', card);
    if (vb) { vb.setAttribute('aria-expanded', solved ? 'true' : 'false'); vb.textContent = solved ? '⇄ 문제 화면 보기' : '⇄ 풀이 화면 보기'; }
    const ab = $('[data-toggle="ans"]', card);
    if (ab) { ab.setAttribute('aria-pressed', rev ? 'true' : 'false'); ab.textContent = rev ? '정답 가리기' : '정답 보기'; }
    const box = $('.ansbox', card); if (box) box.hidden = !rev;
  }
  function toggleMark(no, k) {
    if (!D.problems[no] || ['o', 't', 'x'].indexOf(k) < 0) return;
    if (marks[no] === k) delete marks[no]; else marks[no] = k;
    sSetJ('marks', marks);
    S.problem = no; sSet('problem', no);
    if (S.view === 'wrong') { const y = window.scrollY; render(); window.scrollTo(0, y); return; }
    refreshCard(no);
    updateFilterCounts();
    updateAnsAllLabel();
  }
  function toggleView(no) {
    if (!D.problems[no]) return;
    if (views[no] === 'solved') delete views[no]; else views[no] = 'solved';
    sSetJ('views', views);
    S.problem = no; sSet('problem', no);
    refreshCard(no);
  }
  function toggleAns(no) {
    if (!D.problems[no]) return;
    if (revealed[no]) delete revealed[no]; else revealed[no] = 1;
    sSetJ('revealed', revealed);
    S.problem = no; sSet('problem', no);
    refreshCard(no);
    updateAnsAllLabel();
  }
  function setFilter(f) {
    if (!S.part || !PARTS[S.part]) return;
    if (['all', 'o', 't', 'x'].indexOf(f) < 0) return;
    S.filters[S.part] = f;
    sSetJ('filters', S.filters);
    if (S.part.indexOf('circuit#') === 0) sSet('filter', f);   // 기존 전역 filter 키와 호환
    $$('#qFilters .fchip').forEach(b => b.classList.toggle('on', b.dataset.f === f));
    renderQuizList();
  }

  /* ───────────────────────── 이동 ───────────────────────── */
  function syncPageContext() {
    const sid = subjectOfPage(S.page);
    if (sid) {
      S.subject = sid; sSet('subject', sid);
      const rec = PART_OF_PAGE[S.page];
      if (rec) { partMap[sid] = rec.part; sSetJ('part', partMap); }
    }
    sSet('page', S.page);
  }
  function openPage(n) {
    navTick++;
    closeDrawer();
    ytOverride = null;
    S.view = 'read';
    S.page = clamp(Math.round(Number(n)) || 1, 1, BOOK.pages);
    syncPageContext();
    render();
  }
  function goPages(delta) {
    if (S.view !== 'read' || !BOOK.doc) return;
    const step = clamp(S.spread, 1, 3);
    const next = clamp(S.page + delta * step, 1, BOOK.pages);
    if (next === S.page) return;
    navTick++;
    S.page = next;
    ytOverride = null;
    syncPageContext();
    render();
  }
  function openQuiz(sk, pn) {
    const key = `${sk}#${pn}`;
    const p = PARTS[key];
    if (!p || !p.problems.length) { toast('이 PART에는 기출 문제가 없어요'); return; }
    navTick++;
    closeDrawer();
    ytOverride = null;
    S.part = key; S.view = 'quiz'; S.subject = sk;
    if (!S.problem || p.problems.indexOf(S.problem) < 0) S.problem = p.problems[0];
    partMap[sk] = pn; sSetJ('part', partMap);
    sSet('subject', sk);
    if (S.problem) sSet('problem', S.problem);
    render();
  }
  function openWrong() { navTick++; closeDrawer(); ytOverride = null; S.view = 'wrong'; render(); }
  function openSet() { navTick++; closeDrawer(); S.view = 'set'; render(); }
  function goHome() { navTick++; closeDrawer(); ytOverride = null; S.view = 'lib'; render(); sSet('page', S.page); }

  /* ───────────────────────── 목차 서랍 ───────────────────────── */
  function openDrawer() {
    const dr = $('#drawer'); if (!dr) return;
    dr.hidden = false;
    const herePage = S.view === 'read' ? S.page : null;
    const hereQuiz = S.view === 'quiz' ? S.part : null;
    const st = overallStat();
    $('#drBody').innerHTML = SUBJECTS.map(s => {
      const pct = s.id === 'circuit' ? `${st.marked}/${st.total}` : `PART ${s.parts.length}개`;
      const rows = s.parts.map(p => {
        const rec = PARTS[`${s.id}#${p.no}`];
        const c = countMarks(rec.problems); const seen = c.o + c.t + c.x;
        const here = (herePage != null && herePage >= p.start && herePage <= p.end) || (hereQuiz === `${s.id}#${p.no}`);
        return `<div class="row${here ? ' here' : ''}">
          <span class="cno">${pad2(p.no)}</span>
          <span class="ct" title="${esc(p.items.join(' · '))}">${esc(partLabelShort(p))}</span>
          <span class="cp">p.${p.start}</span>
          <button type="button" data-go-page="${p.start}">이론</button>
          ${rec.problems.length ? `<button type="button" class="q" data-go-quiz="${s.id}#${p.no}">기출 ${seen}/${rec.problems.length}</button>` : ''}
        </div>`;
      }).join('');
      const ex = s.extras.map(x => `<div class="row"><span class="cno">부록</span><span class="ct">${esc(x.label)}</span><span class="cp">p.${x.start}</span><button type="button" data-go-page="${x.start}">이론</button></div>`).join('');
      return `<div class="dr-subj"><button type="button" data-go-page="${s.first || s.start}">${esc(s.name)}<span class="pct">${pct}</span></button><div class="dr-ch">${rows}${ex}</div></div>`;
    }).join('');
  }
  function closeDrawer() { const d = $('#drawer'); if (d) d.hidden = true; }

  /* ───────────────────────── 전체화면 ───────────────────────── */
  function fsElement() {
    return document.fullscreenElement || document.webkitFullscreenElement || document.msFullscreenElement || null;
  }
  function fsApi() {
    const d = document.documentElement;
    return {
      request: d.requestFullscreen || d.webkitRequestFullscreen || d.msRequestFullscreen || null,
      exit: document.exitFullscreen || document.webkitExitFullscreen || document.msExitFullscreen || null
    };
  }
  function fsSync() {
    const on = !!fsElement();
    const b = $('#fsBtn'); if (!b) return;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    const label = on ? '전체화면 종료' : '전체화면';
    b.title = label; b.setAttribute('aria-label', label);
    document.documentElement.classList.toggle('is-fs', on);
  }
  function fsRepaint() {
    setTimeout(() => {
      if (S.view !== 'read' || !BOOK.doc) return;
      if (syncSpread(false)) render(); else paintSpread();
    }, 160);
  }
  async function fsToggle() {
    const api = fsApi();
    try {
      if (fsElement()) { if (api.exit) await api.exit.call(document); return; }
      if (!api.request) { toast('이 브라우저는 전체화면을 지원하지 않아요'); return; }
      const r = api.request.call(document.documentElement, { navigationUI: 'hide' });
      if (r && typeof r.then === 'function') await r;
    } catch (e) {
      console.warn('fullscreen fail', e);
      toast('전체화면으로 바꾸지 못했어요 · 창 전체화면(F11)을 써 주세요');
    }
    fsSync();
    fsRepaint();
  }

  /* ───────────────────────── 토스트 · 그림 확대 ───────────────────────── */
  function toast(msg) {
    let t = $('#toast');
    if (!t) { t = document.createElement('div'); t.className = 'toast'; t.id = 'toast'; document.body.appendChild(t); }
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 2200);
  }
  function openZoom(html) {
    closeZoom();
    const d = document.createElement('div');
    d.className = 'zoom'; d.id = 'zoom';
    d.style.cssText = 'position:fixed;inset:0;z-index:110;background:rgba(20,14,12,.78);display:grid;place-items:center;padding:16px;cursor:zoom-out';
    d.innerHTML = `<div style="background:#fff;border-radius:14px;padding:12px;max-width:min(1200px,96vw);max-height:94vh;overflow:auto">${html}</div>`;
    document.body.appendChild(d);
    d.onclick = closeZoom;
  }
  function closeZoom() { const z = $('#zoom'); if (z) z.remove(); }

  /* ───────────────────────── 이벤트 (위임) ───────────────────────── */
  function onRtocClose() {
    if (ytOn && (S.view === 'read' || S.view === 'quiz')) {
      ytTocOpen = false; sSet('yt_toc', '0'); render();
      toast('영상 아래 목차를 접었어요 · 위 목차 버튼으로 다시 열 수 있어요');
    } else {
      S.tocPanelOpen = false; sSet('toc_open', '0'); render();
      toast('오른쪽 목차를 접었어요 · 위 목차 버튼으로 다시 열 수 있어요');
    }
  }
  function handleTocBtn() {
    if (S.view === 'read' && (ytOn || tocPanelFits())) {
      if (ytOn) { ytTocOpen = !ytTocOpen; sSet('yt_toc', ytTocOpen ? '1' : '0'); render(); }
      else { S.tocPanelOpen = !S.tocPanelOpen; sSet('toc_open', S.tocPanelOpen ? '1' : '0'); render(); }
      return;
    }
    if ($('#drawer').hidden) openDrawer(); else closeDrawer();
  }
  function pickPdf() { const inp = $('#pdfInput'); if (inp) { inp.value = ''; inp.click(); } }

  function onDocClick(e) {
    const t = e.target; if (!t || !t.closest) return;
    if (t.closest('[data-close]')) { closeDrawer(); return; }
    const dp = t.closest('[data-go-page]'); if (dp) { openPage(parseInt(dp.dataset.goPage, 10)); return; }
    const dq = t.closest('[data-go-quiz]'); if (dq) { const a = dq.dataset.goQuiz.split('#'); openQuiz(a[0], parseInt(a[1], 10)); return; }
    const ts = t.closest('[data-toc-subj]'); if (ts) { toggleTocSubj(ts); return; }
    const tp = t.closest('[data-toc-page]'); if (tp) { openPage(parseInt(tp.dataset.tocPage, 10)); if (ytOn) ytSync(true); return; }
    if (t.closest('[data-rtoc-close]')) { onRtocClose(); return; }
    if (t.closest('[data-pdf-pick]')) { e.preventDefault(); pickPdf(); return; }
    if (t.closest('#resumeBtn')) { openPage(S.page || 1); return; }
    if (t.closest('#encLockBtn')) { encLockBook(); return; }
    if (t.closest('#quiz99Btn')) { openQuiz('circuit', 1); return; }
    if (t.closest('#tocBtn2')) { openDrawer(); return; }
    if (t.closest('#backBtn')) { goHome(); return; }
    if (t.closest('#pdfDeleteBtn')) { onDeletePdfClick(); return; }
    if (t.closest('#ansToggleAll')) { toggleAnsAll(); return; }
    if (t.closest('#sidePrev')) { goPages(-1); return; }
    if (t.closest('#sideNext')) { goPages(1); return; }
    if (t.closest('#pzOut')) { setZoom(S.zoom / 1.15); return; }
    if (t.closest('#pzIn')) { setZoom(S.zoom * 1.15); return; }
    if (t.closest('#pzFit')) { setZoom(1); return; }
    const spb = t.closest('#spreadSeg button'); if (spb) { setSpread(parseInt(spb.dataset.sp, 10)); return; }
    const spb2 = t.closest('#spSeg button'); if (spb2) { setSpread(parseInt(spb2.dataset.sp, 10)); return; }
    const thb = t.closest('#themeSeg button'); if (thb) { S.theme = thb.dataset.t === 'dark' ? 'dark' : 'paper'; sSet('theme', S.theme); render(); return; }
    const ykb = t.closest('[data-ytk]'); if (ykb && !ykb.disabled) { setYtKind(ykb.dataset.ytk); return; }
    if (t.closest('#barQuiz')) { const bq = $('#barQuiz'); if (bq && bq.dataset.quiz) { const a = bq.dataset.quiz.split('#'); openQuiz(a[0], parseInt(a[1], 10)); } return; }
    const sc = t.closest('[data-subj]'); if (sc) { const s = SUBJ[sc.dataset.subj]; if (s) openPage(s.first || s.start); return; }
    const qq = t.closest('[data-quiz]'); if (qq) { const a = qq.dataset.quiz.split('#'); openQuiz(a[0], parseInt(a[1], 10)); return; }
    const pgb = t.closest('[data-page]'); if (pgb) { openPage(parseInt(pgb.dataset.page, 10)); return; }
    if (t.closest('[data-clear-filter]')) { setFilter('all'); return; }
    const fc = t.closest('#qFilters .fchip'); if (fc) { setFilter(fc.dataset.f); return; }
    const wf = t.closest('[data-wf]'); if (wf) { S.wrongFilter = wf.dataset.wf; sSet('wrong_filter', S.wrongFilter); const y = window.scrollY; render(); window.scrollTo(0, y); return; }
    const card = t.closest('.qcard');
    if (card) {
      const no = card.dataset.qid; if (!D.problems[no]) return;
      const mk = t.closest('[data-mark]'); if (mk) { toggleMark(no, mk.dataset.mark); return; }
      const tg = t.closest('[data-toggle]');
      if (tg) { if (tg.dataset.toggle === 'view') toggleView(no); else if (tg.dataset.toggle === 'ans') toggleAns(no); return; }
      const jp = t.closest('[data-jump]'); if (jp) { jumpProblem(no, jp.dataset.jump); return; }
      const shot = t.closest('.qshot');
      if (shot) {
        const im = shot.querySelector('img'); if (!im) return;
        openZoom(`<img src="${esc(im.getAttribute('src') || '')}" alt="${esc(im.alt || '')}" style="display:block;max-width:100%;height:auto">`);
        return;
      }
      return;
    }
  }

  let rzTimer = 0;
  function onKeyDown(e) {
    const t = e.target; const tag = (t && t.tagName) || '';
    if (e.key === 'Escape') { if (!$('#drawer').hidden) closeDrawer(); else closeZoom(); return; }
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON' || (t && t.isContentEditable)) return;
    if (e.key === 'f' || e.key === 'F') { e.preventDefault(); fsToggle(); return; }
    if (e.key === 'm' || e.key === 'M') { e.preventDefault(); if ($('#drawer').hidden) openDrawer(); else closeDrawer(); return; }
    if (S.view === 'read' && BOOK.doc) {
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') { e.preventDefault(); goPages(1); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); goPages(-1); }
      else if (e.key === 'Home') { e.preventDefault(); openPage(1); }
      else if (e.key === 'End') { e.preventDefault(); openPage(BOOK.pages); }
      else if (e.key === '+' || e.key === '=') { e.preventDefault(); setZoom(S.zoom * 1.15); }
      else if (e.key === '-' || e.key === '_') { e.preventDefault(); setZoom(S.zoom / 1.15); }
      else if (e.key === '0') { e.preventDefault(); setZoom(1); }
    }
  }

  function bindStatic() {
    $('#homeBtn').addEventListener('click', goHome);
    $('#tocBtn').addEventListener('click', handleTocBtn);
    $('#ytBtn').addEventListener('click', () => setYtOn(!ytOn));
    $('#fsBtn').addEventListener('click', fsToggle);
    $('#wrongBtn').addEventListener('click', openWrong);
    $('#setBtnTop').addEventListener('click', openSet);
    $('#ytClose').addEventListener('click', () => setYtOn(false));
    $('#ytModeBtn').addEventListener('click', toggleYtMode);
    $('#ytForm').addEventListener('submit', e => { e.preventDefault(); ytPlayManual($('#ytUrl').value); });
    $('#drClose').addEventListener('click', closeDrawer);
    $('#pdfInput').addEventListener('change', e => { const f = e.target.files && e.target.files[0]; if (f) handleFile(f); else e.target.value = ''; });
    document.addEventListener('submit', e => {
      const fm = e.target && e.target.closest ? e.target.closest('#encForm') : null;
      if (fm) { e.preventDefault(); encUnlock(); }
    });
    document.addEventListener('input', e => {
      if (e.target && e.target.id === 'encPw' && ENC.err) {
        ENC.err = '';
        const m = $('#encMsg'); if (m) { m.hidden = true; m.textContent = ''; m.classList.remove('err'); }
      }
    });
    document.addEventListener('click', onDocClick);
    document.addEventListener('keydown', onKeyDown);

    /* 영상 칸 경계선 끌기: 25~60% */
    const grip = $('#ytGrip');
    function setW(v) { ytPct = clamp(v, 25, 60); document.documentElement.style.setProperty('--ytw', ytPct + 'vw'); }
    function endDrag() {
      if (!grip.classList.contains('drag')) return;
      grip.classList.remove('drag'); document.body.classList.remove('yt-drag');
      sSet('yt_w', String(ytPct));
      if (S.view === 'read' && BOOK.doc) { if (syncSpread(true)) render(); else paintSpread(); }
    }
    grip.addEventListener('pointerdown', e => {
      e.preventDefault();
      try { grip.setPointerCapture(e.pointerId); } catch (_) { }
      grip.classList.add('drag'); document.body.classList.add('yt-drag');
    });
    grip.addEventListener('pointermove', e => { if (grip.classList.contains('drag')) setW((window.innerWidth - e.clientX) / window.innerWidth * 100); });
    grip.addEventListener('pointerup', endDrag);
    grip.addEventListener('pointercancel', endDrag);
    grip.addEventListener('dblclick', () => { setW(55); sSet('yt_w', '55'); if (S.view === 'read' && BOOK.doc) { if (syncSpread(true)) render(); else paintSpread(); } });

    window.addEventListener('resize', () => {
      clearTimeout(rzTimer);
      rzTimer = setTimeout(() => {
        if (S.view !== 'read' || !BOOK.doc) return;
        if (syncSpread(true)) render(); else paintSpread();
      }, 140);
    });
    ['fullscreenchange', 'webkitfullscreenchange', 'msfullscreenchange'].forEach(ev =>
      document.addEventListener(ev, () => { fsSync(); fsRepaint(); }));
    fsSync();
  }

  /* ───────────────────────── 시작 ───────────────────────── */
  async function boot() {
    S.theme = sGet('theme', 'paper') === 'dark' ? 'dark' : 'paper';
    document.documentElement.classList.toggle('dark', S.theme === 'dark');
    /* 기존 pdf_spread('0'/'1') → 새 spread(1/2/3) 마이그레이션 */
    const spSaved = sGet('spread', '');
    if (spSaved === '1' || spSaved === '2' || spSaved === '3') S.prefSpread = parseInt(spSaved, 10);
    else { const old = sGet('pdf_spread', ''); S.prefSpread = old === '0' ? 1 : (old === '1' ? 2 : 2); }
    S.zoom = clamp(parseFloat(sGet('zoom', '1')) || 1, 0.5, 4);
    const pg = parseInt(sGet('page', '1'), 10);
    S.page = isFinite(pg) && pg >= 1 ? pg : 1;
    S.subject = sGet('subject', 'circuit'); if (!SUBJ[S.subject]) S.subject = 'circuit';
    S.tocPanelOpen = sGet('toc_open', '1') !== '0';
    ytTocOpen = sGet('yt_toc', '1') !== '0';
    S.filters = sGetJ('filters', {});
    S.wrongFilter = sGet('wrong_filter', 'tx'); if (['tx', 't', 'x'].indexOf(S.wrongFilter) < 0) S.wrongFilter = 'tx';
    const pr = sGet('problem', ''); if (pr && D.problems[pr]) S.problem = pr;
    if (!ytKind) ytKind = S.subject === 'circuit' ? 'cbt' : 'theory';

    applyDriveTop();
    bindStatic();

    /* 모드 버튼 초기 상태 */
    const mb = $('#ytModeBtn'); if (mb) { mb.textContent = ytMode === 'manual' ? '자동 연동' : '직접 입력'; mb.classList.toggle('on', ytMode === 'manual'); }
    const yf = $('#ytForm'); if (yf) yf.hidden = ytMode !== 'manual';
    document.documentElement.style.setProperty('--ytw', ytPct + 'vw');

    syncSpread(false);
    render();
    /* 2025 교재는 암호화 내장(book2025.enc) — 처음에는 잠김 상태로 시작하고,
       비밀번호를 넣어 연 PDF만 이 탭이 열려 있는 동안 메모리(BOOK.doc)에 유지한다.
       (로컬 PDF 파일 선택은 카드/설정의 보조 링크로 그대로 유지) */
    BOOK.loading = false;
  }

  /* 검증용 상태 노출 */
  window.ebook25ipad = {
    state() {
      const sp = $('#spread');
      return {
        view: S.view, page: S.page, part: S.part, problem: S.problem, subject: S.subject,
        prefSpread: S.prefSpread, spread: S.spread, zoom: S.zoom, theme: S.theme,
        tocPanelOpen: S.tocPanelOpen, ytTocOpen: ytTocOpen, ytOn: ytOn, ytKind: ytKind, ytMode: ytMode,
        ytLabel: ($('#ytAuto') || {}).textContent || '', ytSrc: shownYtSrc,
        ytOverride: ytOverride ? { vid: ytOverride.vid, sec: ytOverride.sec, label: ytOverride.label } : null,
        marks: Object.assign({}, marks), views: Object.assign({}, views), revealed: Object.assign({}, revealed),
        filter: S.part ? getFilter(S.part) : 'all', wrongFilter: S.wrongFilter,
        barTitle: ($('#barTitle') || {}).textContent || '', barPg: ($('#barPg') || {}).textContent || '',
        rendered: sp ? (sp.dataset.rendered || '') : '',
        enc: { unlocked: !!BOOK.doc, source: BOOK.source, busy: ENC.busy, phase: ENC.phase, err: ENC.err,
               msg: ($('#encMsg') || {}).textContent || '', msgErr: !!($('#encMsg') && $('#encMsg').classList.contains('err')) }
      };
    },
    pdfState() {
      const leaves = $$('#spread .leaf').filter(l => !l.hidden);
      return {
        loading: BOOK.loading, hasDoc: !!BOOK.doc, locked: !BOOK.doc, source: BOOK.source,
        pages: BOOK.pages, err: BOOK.err,
        w: BOOK.w, h: BOOK.h,
        canvasA: ($('#spread .leaf[data-slot="0"] canvas') || {}).dataset ? ($('#spread .leaf[data-slot="0"] canvas').dataset.page || '') : '',
        shown: leaves.map(l => { const c = l.querySelector('canvas'); return c ? c.dataset.page || '' : ''; }),
        rendered: ($('#spread') || {}).dataset ? ($('#spread').dataset.rendered || '') : ''
      };
    },
    ytTarget() { return ytTarget(); }
  };

  document.addEventListener('DOMContentLoaded', boot);
})();
