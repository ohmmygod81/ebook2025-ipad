/* ebook2025-ipad · 아이패드 가로(1180×820) 영상 위주 3단 학습 앱
   - 왼쪽: 과목 PART 목록(종이교재 쪽수·문제 수/영상 길이·이론 시각·회독 요약, 접기/펼치기)
   - 가운데: ▶ 이론 강의 / ▶ 소현쌤 기출풀이 / 📖 PDF 교재 전환 바 + 종이교재 배지
              · 이론·기출풀이: 16:9 유튜브 플레이어
              · PDF 교재: 이 기기에서 한 번 고른 2025 PDF를 IndexedDB에 저장해 PDF.js로 바로 보는 뷰어
                (PART를 바꾸면 그 PART 첫 쪽으로 자동 이동, 1쪽/2쪽 펼침·확대·쪽수 이동)
   - 오른쪽: 회로이론 001~099 문제 카드(문제 ↔ 손글씨 풀이 토글, 정답 가림, ○/△/✕ 회독, 문제·풀이 시작)
              + 나머지 5과목은 안내 + PART 바로가기 카드
   저장소: localStorage 'ebook2025_ipad_v1_*', PDF는 IndexedDB 'ebook2025_ipad_pdf_v1' (2027판·ebook2025와 분리) */
(function () {
  'use strict';
  const D = window.EBOOK25, TOC = window.BOOK_TOC, YT = window.YTMAP2025 || {};
  const $ = id => document.getElementById(id);
  const PREFIX = 'ebook2025_ipad_v1_';
  const SUBJECTS = ['circuit', 'control', 'emag', 'machine', 'power', 'code'];

  /* Google Drive 교재 PDF 링크
     - 2025년 PDF를 Google Drive에 올린 뒤 아래 한 줄에 주소를 넣으면 플레이어 아래 링크 줄에
       '📥 교재 PDF (Drive)' 버튼이 자동으로 나타난다(새 탭).
     - 빈 문자열이면 버튼을 숨겨 깨진 링크가 생기지 않게 한다. */
  const DRIVE_PDF_URL = 'https://drive.google.com/file/d/1Sc2Ys8jlfz7XGuRP36p0jzUvW0ZsOWIk/view?usp=drivesdk';
  const FILTERS = [['all', '전체'], ['o', '○'], ['t', '△'], ['x', '✕']];

  /* ── 저장소 ── */
  const sGet = (k, d) => { try { const v = localStorage.getItem(PREFIX + k); return v == null ? d : v; } catch (e) { return d; } };
  const sSet = (k, v) => { try { localStorage.setItem(PREFIX + k, String(v)); } catch (e) { } };
  const sGetJ = (k, d) => { try { const v = JSON.parse(localStorage.getItem(PREFIX + k) || 'null'); return v && typeof v === 'object' ? v : d; } catch (e) { return d; } };
  const sSetJ = (k, o) => { try { localStorage.setItem(PREFIX + k, JSON.stringify(o)); } catch (e) { } };

  /* ── 도우미 ── */
  const pad2 = n => String(n).padStart(2, '0');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function fmt(sec) {
    let s = Math.max(0, Math.floor(Number(sec) || 0));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    return h ? `${h}:${pad2(m)}:${pad2(r)}` : `${m}:${pad2(r)}`;
  }
  function pageRange(p) { return p.start === p.end ? `p.${p.start}` : `p.${p.start}–${p.end}`; }
  function pageLong(p) { return p.start === p.end ? `p.${p.start} (1쪽)` : `p.${p.start} – ${p.end} (${p.end - p.start + 1}쪽)`; }
  const watchUrl = (vid, sec) => `https://www.youtube.com/watch?v=${vid}&t=${Math.floor(Number(sec) || 0)}s`;
  const listUrl = list => `https://www.youtube.com/playlist?list=${list}`;
  function embedUrl(vid, sec, autoplay) {
    const q = new URLSearchParams({ rel: '0', playsinline: '1' });
    if (sec > 0) q.set('start', String(Math.floor(sec)));
    if (autoplay) q.set('autoplay', '1');
    return `https://www.youtube.com/embed/${vid}?${q.toString()}`;
  }
  const isMobile = () => window.matchMedia('(max-width: 860px)').matches;

  /* ── 상태 ── */
  let subject = sGet('subject', 'circuit');
  if (!D.subjects[subject]) subject = 'circuit';
  let partMap = sGetJ('part', {});
  let marks = sGetJ('marks', {});          // { '001': 'o'|'t'|'x' }
  let views = sGetJ('views', {});          // { '001': 'solved' }
  let revealed = sGetJ('revealed', {});    // { '001': 1 }
  let collapsed = sGet('collapsed', '0') === '1';
  let filter = sGet('filter', 'all');
  if (!FILTERS.some(f => f[0] === filter)) filter = 'all';
  let mode = sGet('mode', '');
  let part = parseInt(partMap[subject], 10);
  if (!part || !D.subjects[subject].parts.some(p => p.no === part)) part = D.subjects[subject].parts[0].no;
  let problem = null;

  const subj = () => D.subjects[subject];
  const partObj = () => subj().parts.find(p => p.no === part) || subj().parts[0];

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

  // 초기 모드·문제 복원 (mode: theory | cbt | pdf)
  if (!mode || (mode !== 'theory' && mode !== 'cbt' && mode !== 'pdf')) mode = subject === 'circuit' ? 'cbt' : 'theory';
  if (mode === 'cbt' && subject !== 'circuit' && !cbtTarget(subject, part)) mode = 'theory';
  (function initProblem() {
    if (subject !== 'circuit') { problem = null; return; }
    const po = partObj();
    const saved = sGet('problem', '');
    problem = (saved && po.problems.includes(saved)) ? saved : (po.problems[0] || null);
  })();

  function persist() {
    sSet('subject', subject);
    partMap[subject] = part;
    sSetJ('part', partMap);
    sSet('collapsed', collapsed ? '1' : '0');
    sSet('mode', mode);
    sSet('filter', filter);
    if (problem) sSet('problem', problem);
    sSetJ('marks', marks);
    sSetJ('views', views);
    sSetJ('revealed', revealed);
  }

  function currentTarget() {
    const po = partObj();
    if (subject === 'circuit') {
      if (mode === 'cbt') {
        const p = problem ? D.problems[problem] : null;
        const solved = !!(p && views[p.no] === 'solved');
        const sec = p ? (solved ? p.solvedSec : p.startSec) : 0;
        const sub = p
          ? `배러데이 소현쌤 · ${p.no}번 ${solved ? '풀이' : '문제'} ${fmt(sec)} · PART ${pad2(po.no)} ${po.durationLabel}`
          : `배러데이 소현쌤 · PART ${pad2(po.no)} · ${po.durationLabel}`;
        return {
          vid: po.videoId, sec, kind: 'cbt', title: po.title, sub,
          durationLabel: po.durationLabel, list: (YT.circuit && YT.circuit.cbt) ? YT.circuit.cbt.list : ''
        };
      }
      const t = theoryTarget('circuit', po.no) || { vid: '', sec: 0, title: '', note: '', list: '' };
      return {
        vid: t.vid, sec: t.sec, kind: 'theory', title: t.title,
        sub: `전기치트키 이론 강의 · PART ${pad2(po.no)} ${fmt(t.sec)}부터`,
        durationLabel: '', list: t.list, note: t.note
      };
    }
    if (mode === 'cbt') {
      const t = cbtTarget(subject, po.no);
      if (t) return {
        vid: t.vid, sec: 0, kind: 'cbt',
        title: `배러데이 소현쌤 · ${t.title}`,
        sub: `${subj().tab} 기출풀이 영상 · PART ${pad2(po.no)} 처음부터`,
        durationLabel: '', list: t.list, note: t.note
      };
    }
    const t = theoryTarget(subject, po.no) || { vid: '', sec: 0, title: '', note: '', list: '' };
    return {
      vid: t.vid, sec: t.sec, kind: 'theory', title: t.title,
      sub: `전기치트키 이론 강의 · PART ${pad2(po.no)} ${fmt(t.sec)}부터`,
      durationLabel: '', list: t.list, note: t.note
    };
  }

  /* ── 플레이어 ── */
  let playerActive = false, frameKey = '', pendingAutoplay = false;
  const player = $('player'), playerBg = $('playerBg'), playerTitle = $('playerTitle'), playerSub = $('playerSub'),
    playerTime = $('playerTime'), playerFrame = $('playerFrame'), playerPoster = $('playerPoster');

  function mountFrame(vid, sec, autoplay) {
    if (!vid) return;
    frameKey = vid + '|' + Math.floor(Number(sec) || 0);
    playerActive = true;
    const f = document.createElement('iframe');
    f.src = embedUrl(vid, Math.floor(Number(sec) || 0), autoplay);
    f.title = '유튜브 강의';
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true;
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    playerFrame.replaceChildren(f);
    playerFrame.hidden = false;
    player.classList.add('playing');
  }
  function playFrom(vid, sec) {
    pendingAutoplay = true;
    mountFrame(vid, sec, true);
    pendingAutoplay = false;
  }
  function playCurrentOrJump(vid, sec) {
    // render()가 이미 같은 key로 iframe을 걸었으면 다시 만들지 않는다
    const key = vid + '|' + Math.floor(Number(sec) || 0);
    if (!playerActive || frameKey !== key) mountFrame(vid, sec, true);
    pendingAutoplay = false;
  }

  /* ── 렌더: 상단 과목 탭 ── */
  function renderTabs() {
    $('subjTabs').innerHTML = SUBJECTS.filter(sid => D.subjects[sid]).map(sid => {
      const s = D.subjects[sid];
      return `<button type="button" role="tab" aria-selected="${sid === subject}" class="${sid === subject ? 'on' : ''}" data-sid="${sid}">${esc(s.tab)}</button>`;
    }).join('');
  }

  /* ── 렌더: 왼쪽 PART 목록 ── */
  function markCounts(list) {
    const c = { o: 0, t: 0, x: 0 };
    (list || []).forEach(no => { const m = marks[no]; if (m && c[m] != null) c[m]++; });
    return c;
  }
  function renderParts() {
    const s = subj(), po = partObj();
    $('partsTitle').textContent = `${s.name} PART`;
    $('partsList').innerHTML = s.parts.map(p => {
      const th = theoryTarget(subject, p.no);
      const thLabel = th ? fmt(th.sec) : '0:00';
      let m1, m2;
      if (subject === 'circuit') {
        const c = markCounts(p.problems);
        m1 = `<span>문제 ${p.problems.length}</span><span>·</span><span>영상 ${esc(p.durationLabel || fmt(p.durationSec))}</span>`;
        m2 = `<span>이론 ${thLabel}</span><span>·</span><span class="mk">회독 ○${c.o} △${c.t} ✕${c.x}</span>`;
      } else {
        const cbtOk = !!cbtTarget(subject, p.no);
        m1 = `<span>${cbtOk ? '영상 기출풀이' : '기출 영상 없음'}</span>`;
        m2 = `<span>이론 ${thLabel}</span>`;
      }
      return `<button type="button" class="p-item${p.no === po.no ? ' on' : ''}" data-part="${p.no}" aria-current="${p.no === po.no ? 'true' : 'false'}">
        <span class="p-top"><span>PART ${pad2(p.no)}</span><span class="p-page">${pageRange(p)}</span></span>
        <span class="p-sub" title="${esc(p.items.join(' · '))}">${esc(p.items.join(' · '))}</span>
        <span class="p-meta">${m1}</span>
        <span class="p-meta">${m2}</span>
      </button>`;
    }).join('');
  }

  /* ── 렌더: 전환 바 ── */
  function renderModeBar() {
    const po = partObj();
    const cbtOk = subject === 'circuit' || !!cbtTarget(subject, part);
    if (!cbtOk && mode === 'cbt') mode = 'theory';
    const mT = $('modeTheory'), mC = $('modeCbt'), mP = $('modePdf');
    mT.classList.toggle('on', mode === 'theory');
    mC.classList.toggle('on', mode === 'cbt');
    mP.classList.toggle('on', mode === 'pdf');
    mT.setAttribute('aria-selected', mode === 'theory');
    mC.setAttribute('aria-selected', mode === 'cbt');
    mP.setAttribute('aria-selected', mode === 'pdf');
    mC.disabled = !cbtOk;
    mC.title = cbtOk ? '배러데이 소현쌤 기출풀이' : '전기설비기술기준 기출풀이 영상 없음';
    mP.title = '2025 PDF 교재 보기 (이 기기에서 한 번 고르면 바로 열림)';
    $('bookBadge').textContent = `📖 2025 종이교재 ${pageRange(po)}`;
  }

  /* ── 렌더: 플레이어 포스터/프레임 ── */
  function renderPlayer() {
    const t = currentTarget();
    const p = (subject === 'circuit' && mode === 'cbt' && problem) ? D.problems[problem] : null;
    if (p) {
      const solved = views[p.no] === 'solved';
      const src = solved ? p.solvedImg : p.problemImg;
      if (playerBg.getAttribute('src') !== src) playerBg.src = src;
      player.classList.remove('noimg');
    } else {
      playerBg.removeAttribute('src');
      player.classList.add('noimg');
    }
    playerTitle.textContent = t.title;
    playerSub.textContent = t.sub;
    playerTime.textContent = t.durationLabel || fmt(t.sec);
    if (playerActive) {
      const key = t.vid + '|' + Math.floor(t.sec);
      if (key !== frameKey) {
        mountFrame(t.vid, t.sec, pendingAutoplay);
        pendingAutoplay = false;
      }
    }
    player.classList.toggle('playing', playerActive);
    playerFrame.hidden = !playerActive;
  }

  /* ── 렌더: 정보 카드 + 점프 버튼 ── */
  function renderInfo() {
    const po = partObj(), t = currentTarget();
    const title = $('infoTitle'), desc = $('infoDesc'), jumps = $('jumps');
    if (subject === 'circuit' && mode === 'cbt' && problem) {
      const p = D.problems[problem];
      title.textContent = `${p.no}번 · ${p.topic || `회로이론 PART ${pad2(po.no)} 문제 (${p.slidePage})`}`;
      desc.textContent = '옆 카드에서 문제 ↔ 손글씨 풀이를 전환하고, 버튼으로 문제 시작·풀이 시작 시각부터 바로 재생해요.' + (p.note ? ' ※ ' + p.note : '');
      jumps.innerHTML = `<button type="button" data-jump="start" title="${p.startLabel}부터 문제 화면 재생">▶ ${p.startLabel} 문제 시작</button>` +
        `<button type="button" class="pri" data-jump="solved" title="${p.solvedLabel}부터 손글씨 풀이 재생">▶ ${p.solvedLabel} 풀이 시작</button>`;
    } else if (subject === 'circuit' && mode === 'cbt') {
      title.textContent = `PART ${pad2(po.no)} · ${po.items.join(' · ')}`;
      desc.textContent = '이 PART의 문제 카드를 눌러 문제 화면과 손글씨 풀이를 확인하세요.';
      jumps.innerHTML = `<button type="button" class="pri" data-jump="partstart">▶ PART ${pad2(po.no)} 0:00부터</button>`;
    } else if (mode === 'theory') {
      title.textContent = `${subj().tab} PART ${pad2(po.no)} 이론 강의 · ${fmt(t.sec)}부터`;
      desc.textContent = t.title + (t.note ? ' · ' + t.note : '');
      jumps.innerHTML = `<button type="button" class="pri" data-jump="theory">▶ 이론 ${fmt(t.sec)}부터 재생</button>`;
    } else {
      title.textContent = `${subj().tab} PART ${pad2(po.no)} 기출풀이`;
      desc.textContent = t.title;
      jumps.innerHTML = `<button type="button" class="pri" data-jump="cbt">▶ 기출풀이 처음부터</button>`;
    }
  }

  /* ── 렌더: 유튜브 링크 ── */
  function renderLinks() {
    const t = currentTarget(), po = partObj();
    const open = $('ytOpen');
    open.href = watchUrl(t.vid, t.sec);
    open.textContent = `▶ 유튜브에서 열기 (${fmt(t.sec)}부터 · 시각 포함)`;
    const ls = $('ytList');
    if (t.list) { ls.href = listUrl(t.list); ls.hidden = false; } else { ls.hidden = true; }
    let note = '';
    if (subject === 'circuit' && mode === 'cbt' && problem && D.problems[problem].note) note = D.problems[problem].note;
    else if (mode === 'theory') note = t.note || '';
    $('partNote').textContent = note ? 'ℹ ' + note : '';
    $('partNote').title = note;
  }

  /* ── 렌더: 진행 요약 ── */
  function renderQuick() {
    const po = partObj();
    $('qPos').textContent = `${subj().tab} PART ${pad2(po.no)}`;
    $('qPage').textContent = pageLong(po);
    const qm = $('qMark');
    if (subject === 'circuit') {
      const c = markCounts(po.problems);
      const all = markCounts(Object.keys(D.problems));
      qm.textContent = `○ ${c.o} · △ ${c.t} · ✕ ${c.x}`;
      qm.title = `이 PART 기준 · 회로이론 전체 ○ ${all.o} · △ ${all.t} · ✕ ${all.x}`;
    } else {
      qm.textContent = '회로이론만';
      qm.title = '문제 캡처는 회로이론 99문제만 들어 있어요';
    }
  }

  /* ── 렌더: 오른쪽 패널 ── */
  let resetListScroll = false;
  function cardHTML(p) {
    const solved = views[p.no] === 'solved';
    const m = marks[p.no] || '';
    const rev = !!revealed[p.no];
    const title = p.topic ? p.topic : `PART ${pad2(p.part)} · ${p.slidePage}`;
    return `<article class="card${problem === p.no ? ' sel' : ''}" data-no="${p.no}">
      <div class="c-top">
        <span class="c-num">${p.no}</span>
        <span class="c-title" title="${esc(title)}">${esc(title)}</span>
        <span class="c-time">${p.startLabel}</span>
      </div>
      <div class="c-img"><img loading="lazy" src="${solved ? p.solvedImg : p.problemImg}" alt="${p.no} ${solved ? '손글씨 풀이' : '문제'} 화면"></div>
      <div class="c-ans-row">
        <button type="button" class="ans-badge${rev ? '' : ' hidden'}" data-act="ans" title="${rev ? esc('정답 근거: ' + (p.mark || '')) : '정답 보기(기본 가림)'}" aria-pressed="${rev}">${rev ? '정답 ' + esc(p.answerLabel) : '정답 ••• 보기'}</button>
        <div class="marks" role="group" aria-label="회독 표시">
          <button type="button" data-act="mark" data-m="o" class="${m === 'o' ? 'on' : ''}" title="맞음 ○" aria-pressed="${m === 'o'}">○</button>
          <button type="button" data-act="mark" data-m="t" class="${m === 't' ? 'on' : ''}" title="반복 필요 △" aria-pressed="${m === 't'}">△</button>
          <button type="button" data-act="mark" data-m="x" class="${m === 'x' ? 'on' : ''}" title="틀림 ✕" aria-pressed="${m === 'x'}">✕</button>
        </div>
      </div>
      <div class="c-btns">
        <button type="button" class="dark" data-act="view">${solved ? '문제 화면 보기' : '풀이 화면 보기'}</button>
        <button type="button" class="jump" data-act="jump-start" title="${p.startLabel}부터 문제 화면 재생">▶ ${p.startLabel} 문제 시작</button>
        <button type="button" class="jump" data-act="jump-solved" title="${p.solvedLabel}부터 손글씨 풀이 재생">▶ ${p.solvedLabel} 풀이 시작</button>
      </div>
    </article>`;
  }

  function altCardHTML(p) {
    const th = theoryTarget(subject, p.no) || { sec: 0 };
    const cbOk = !!cbtTarget(subject, p.no);
    return `<article class="card alt${p.no === part ? ' sel' : ''}" data-part="${p.no}">
      <div class="c-top">
        <span class="c-num">PART ${pad2(p.no)}</span>
        <span class="c-title">이론 ${fmt(th.sec)}부터</span>
        <span class="c-time">${pageRange(p)}</span>
      </div>
      <p class="alt-items">${esc(p.items.join(' · '))}</p>
      <div class="c-btns two">
        <button type="button" class="jump" data-act="theory">▶ 이론 ${fmt(th.sec)}부터</button>
        ${cbOk ? `<button type="button" class="jump pri" data-act="cbt">▶ 기출풀이 ${pad2(p.no)}</button>` : `<button type="button" class="jump" disabled>기출풀이 영상 없음</button>`}
      </div>
    </article>`;
  }

  function renderRight() {
    const po = partObj(), s = subj();
    const cards = $('cards'), rList = cards;
    const st = resetListScroll ? 0 : rList.scrollTop;
    resetListScroll = false;
    const rSub = $('rSub'), rTools = $('rTools');
    if (subject === 'circuit') {
      $('rTitle').textContent = '소현쌤 영상 문제 화면';
      rSub.textContent = '오타 0% 원본 캡처';
      rTools.hidden = false;
      const c = markCounts(po.problems);
      const counts = { all: po.problems.length, o: c.o, t: c.t, x: c.x };
      $('markFilters').innerHTML = FILTERS.map(([k, lab]) =>
        `<button type="button" data-f="${k}" class="${filter === k ? 'on' : ''}" title="회독 필터 ${lab}">${lab} ${counts[k]}</button>`).join('');
      const anyHidden = po.problems.some(no => !revealed[no]);
      const btnAll = $('ansToggleAll');
      btnAll.textContent = anyHidden ? '정답 모두 보기' : '정답 모두 가리기';
      btnAll.disabled = po.problems.length === 0;

      const list = filter === 'all'
        ? po.problems.map(no => D.problems[no])
        : po.problems.map(no => D.problems[no]).filter(p => marks[p.no] === filter);
      if (!list.length) {
        const lab = (FILTERS.find(f => f[0] === filter) || ['', ''])[1];
        cards.innerHTML = `<div class="empty-box">이 PART에는 <b>${lab}</b> 회독 표시가 된 문제가 없어요.<br>아래에서 전체 문제를 보거나, 회독 표시(○/△/✕)를 남겨 보세요.<br><button type="button" data-clear-filter="1">전체 문제 보기</button></div>`;
      } else {
        cards.innerHTML = list.map(cardHTML).join('');
      }
    } else {
      $('rTitle').textContent = `${s.tab} 영상 강의`;
      rSub.textContent = '문제 캡처는 회로이론만';
      rTools.hidden = true;
      const y = YT[subject] || {};
      const thList = (y.theory && y.theory.list) ? listUrl(y.theory.list) : '';
      const cbList = (y.cbt && y.cbt.list) ? listUrl(y.cbt.list) : '';
      let notice = `<div class="notice-card">
        <b>현재 이론·기출풀이 영상과 종이교재 쪽수가 연결돼 있어요</b>
        <p>영상 문제 화면(원본 문제 ↔ 소현쌤 손글씨 풀이) 캡처는 지금 <b>회로이론 99문제</b>에만 들어 있어요. ${esc(s.name)}은(는) 아래 PART 카드나 왼쪽 PART 목록으로 이론 강의·기출풀이와 종이교재 쪽수에 바로 갈 수 있어요.</p>`;
      if (subject === 'code') {
        notice += `<span class="kec-badge">2025년 판 · 최신 KEC 수치 확인 권장</span>
        <p>기출풀이 영상 없음 — 전기설비기술기준은 암기형 과목이라 배러데이 소현쌤 기출풀이 영상이 없어요. 이론 강의(KEC 치트키)로만 연결됩니다.</p>`;
      }
      if (thList) notice += `<a class="pl-link" href="${thList}" target="_blank" rel="noopener">▶ 이론 재생목록 열기 ↗</a>`;
      if (cbList) notice += `<a class="pl-link" href="${cbList}" target="_blank" rel="noopener">▶ 기출풀이 재생목록 열기 ↗</a>`;
      notice += `</div>`;
      cards.innerHTML = notice + s.parts.map(altCardHTML).join('');
    }
    rList.scrollTop = st;
  }

  function render() {
    renderTabs();
    renderParts();
    renderModeBar();
    renderPlayer();
    renderInfo();
    renderLinks();
    renderPdfView();
    renderQuick();
    renderRight();
  }

  /* ── 동작 ── */
  function selectProblem(no, opts) {
    opts = opts || {};
    if (!D.problems[no]) return;
    problem = no;
    if (!opts.keepMode && mode !== 'pdf') mode = 'cbt';   // PDF 교재를 보면서 카드만 골라도 PDF 모드 유지
    persist();
    if (!opts.silent) render();
  }
  function selectPart(no, opts) {
    opts = opts || {};
    const po = subj().parts.find(p => p.no === no);
    if (!po) return;
    part = no;
    partMap[subject] = no;
    if (subject === 'circuit') problem = po.problems[0] || null;
    else problem = null;
    resetListScroll = true;
    persist();
    // PDF 모드에서는 PART를 바꾼 첫 쪽으로 자동 점프한다
    if (mode === 'pdf' && pdf.doc) pdfGoto(po.start, { force: true });
    if (!opts.silent) render();
  }
  function selectSubject(sid) {
    if (!D.subjects[sid]) return;
    const keepPdf = mode === 'pdf';
    subject = sid;
    const s = D.subjects[sid];
    let pno = parseInt(partMap[sid], 10);
    if (!pno || !s.parts.some(p => p.no === pno)) pno = s.parts[0].no;
    part = pno; partMap[sid] = pno;
    mode = keepPdf ? 'pdf' : (sid === 'circuit' ? 'cbt' : 'theory');
    if (sid === 'circuit') {
      const po = partObj(); const saved = sGet('problem', '');
      problem = (saved && po.problems.includes(saved)) ? saved : (po.problems[0] || null);
    } else problem = null;
    resetListScroll = true;
    if (keepPdf && pdf.doc) pdfGoto(partObj().start, { force: true });
    persist();
    closeDrawer();
    render();
  }

  function toggleReveal(no) {
    if (revealed[no]) delete revealed[no]; else revealed[no] = 1;
    sSetJ('revealed', revealed);
    renderRight();
  }
  function toggleMark(no, m) {
    if (marks[no] === m) delete marks[no]; else marks[no] = m;
    sSetJ('marks', marks);
    renderParts(); renderQuick(); renderRight();
  }
  function toggleView(no) {
    if (views[no] === 'solved') delete views[no]; else views[no] = 'solved';
    sSetJ('views', views);
    renderRight(); renderPlayer(); renderInfo(); renderLinks();
  }
  function jumpToProblem(kind, no) {
    no = no || problem; if (!no) return;
    problem = no;
    mode = 'cbt';
    // 문제 시작 → 문제 화면, 풀이 시작 → 손글씨 풀이 화면으로 카드·포스터·유튜브 링크를 함께 맞춘다
    if (kind === 'solved') views[no] = 'solved'; else delete views[no];
    persist();
    const p = D.problems[no], po = partObj();
    const sec = kind === 'solved' ? p.solvedSec : p.startSec;
    pendingAutoplay = true;
    render();
    playCurrentOrJump(po.videoId, sec);
  }
  function altPlay(pno, kind) {
    selectPart(pno, { silent: true });
    mode = kind;
    if (kind === 'cbt' && !cbtTarget(subject, pno)) return;
    persist();
    pendingAutoplay = true;
    render();
    const t = currentTarget();
    playCurrentOrJump(t.vid, t.sec);
  }
  function toggleCollapse() {
    if (isMobile()) { closeDrawer(); return; }
    collapsed = !collapsed;
    sSet('collapsed', collapsed ? '1' : '0');
    applyCollapsed();
  }
  function applyCollapsed() {
    $('main').classList.toggle('collapsed', collapsed);
    $('expandBtn').hidden = !collapsed;
    $('collapseBtn').textContent = '‹ 접기';
    pdfOnResize();
  }
  function openDrawer() {
    $('partsPanel').classList.add('open');
    $('scrim').hidden = false;
  }
  function closeDrawer() {
    $('partsPanel').classList.remove('open');
    $('scrim').hidden = true;
  }

  /* ── Google Drive 교재 PDF 버튼 ── */
  function applyDriveLink() {
    const a = $('drivePdf'); if (!a) return;
    const url = String(DRIVE_PDF_URL || '').trim();
    if (/^https?:\/\//i.test(url)) {
      a.href = url;
      a.hidden = false;
      a.title = 'Google Drive에서 전기기사 필기 치트키 교재 PDF 열기 (새 탭)';
    } else {
      a.removeAttribute('href');
      a.hidden = true;
      a.removeAttribute('title');
    }
  }

  /* ── PDF 교재 (PDF.js + IndexedDB 1회 등록) ──
     - 이 기기에서 한 번만 PDF 파일을 고르면 IndexedDB 'ebook2025_ipad_pdf_v1'에만 저장
       (서버·GitHub로 올라가지 않음). 다음부터는 파일을 다시 고르지 않고 바로 렌더링.
     - PART·과목을 바꾸면 toc-data.js의 시작 쪽으로 자동 점프, 1쪽/2쪽 펼침·확대·쪽수 이동. */
  const PDF_DB_NAME = 'ebook2025_ipad_pdf_v1';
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

  const PDF_ZOOMS = [0.7, 0.85, 1, 1.15, 1.3, 1.5, 1.75, 2, 2.5];
  /* 기본 펈침: 2쪽을 페도 한 쪽이 300px 이상으로 읽을 만큼 가운데가 넓을 때만(노트북 1366×768 이상).
     아이패드 1180×820(가운데 560px)처럼 좁으면 1쪽으로 펼쳐 글자를 크게 보여 준다.
     값은 창 너비 기준(왼쪽 PART 패널을 접어도 기본값이 바뀌지 않아 페이지가 그대로 커진다). */
  const pdfDefaultSpread = () => {
    const w = window.innerWidth, h = window.innerHeight;
    if (w < 1000 || h < 560) return false;
    let left = 230, right = 390;
    if (w >= 1680) { left = 230; right = 390; }
    else if (w >= 1440) { left = 220; right = 380; }
    else if (w >= 1280) { left = 220; right = 370; }
    else if (w >= 861) { left = (w <= 1080) ? 200 : 230; right = (w <= 1080) ? 340 : 390; }
    const center = w - left - right - 32;
    const perW = (center - 20 - 8) / 2;
    return perW >= 300;
  };
  const pdf = {
    checked: false,    // IndexedDB 확인 완료
    ready: false,      // 저장된 PDF 있음
    busy: false,       // 파일 저장·열기 진행 중
    opening: null,
    doc: null,
    numPages: 0,
    dims: null,
    page: 1,
    zoom: 1,
    spreadPref: (() => { const v = sGet('pdf_spread', ''); return v === '1' ? true : v === '0' ? false : null; })(),
    shown: [],
    fileName: '',
    err: '',
    lastKey: '',
    scrollReset: false,
    renderSeq: 0,
    renderCount: 0,
    chain: Promise.resolve(),
    tasks: []
  };
  const pdfEffectiveSpread = () => pdf.spreadPref == null ? pdfDefaultSpread() : pdf.spreadPref;  function pdfSpreadPages(p) {
    if (p <= 1) return [1];
    const s = p % 2 === 0 ? p : p - 1;
    return s + 1 <= pdf.numPages ? [s, s + 1] : [s];
  }
  function pdfOpenBuf(buf) {
    if (typeof pdfjsLib === 'undefined') return Promise.reject(new Error('PDF.js를 불러오지 못했어요'));
    try { pdfjsLib.GlobalWorkerOptions.workerSrc = 'pdf.worker.min.js'; } catch (e) { }
    const copy = buf.slice(0);   // PDF.js가 worker로 넘기며 원본 버퍼를 detach하지 않게 복사본 전달
    return pdfjsLib.getDocument({ data: new Uint8Array(copy), isEvalSupported: false }).promise;
  }
  async function pdfLoadDocFromDb() {
    const buf = await idb.get('files', 'pdf');
    if (!buf) return null;
    const doc = await pdfOpenBuf(buf);
    pdf.doc = doc;
    pdf.numPages = doc.numPages;
    try {
      const pg = await doc.getPage(1);
      const vp = pg.getViewport({ scale: 1 });
      pdf.dims = { w: vp.width, h: vp.height };
      pg.cleanup();
    } catch (e) { pdf.dims = { w: 612, h: 859 }; }
    return doc;
  }
  function pdfEnsureDoc() {
    if (pdf.doc) return Promise.resolve(pdf.doc);
    if (pdf.opening) return pdf.opening.then(() => pdf.doc, () => pdf.doc);
    const run = pdfLoadDocFromDb().catch(e => {
      console.warn('pdf open', e);
      pdf.err = '저장된 PDF를 열지 못했어요. "파일 다시 고르기"로 다시 등록해 주세요.';
      return null;
    });
    pdf.opening = run;
    run.then(() => { if (pdf.opening === run) pdf.opening = null; });
    return run.then(() => pdf.doc, () => pdf.doc);
  }
  async function pdfInit() {
    try {
      const meta = await idb.get('meta', 'pdfmeta');
      if (meta && meta.pageCount) { pdf.ready = true; pdf.numPages = meta.pageCount; pdf.fileName = meta.name || ''; }
    } catch (e) { console.warn('pdf db', e); }
    pdf.checked = true;
    if (mode === 'pdf') renderPdfView();
  }
  function pdfApplyDriveLink() {
    const a = $('pdfDriveLink'); if (!a) return;
    const url = String(DRIVE_PDF_URL || '').trim();
    if (/^https?:\/\//i.test(url)) {
      a.href = url;
      a.hidden = false;
      a.title = 'Google Drive에서 2025 전기기사 필기 치트키 교재 PDF 받기 (새 탭)';
    } else {
      a.removeAttribute('href');
      a.hidden = true;
      a.removeAttribute('title');
    }
  }

  function renderPdfView() {
    const isPdf = mode === 'pdf';
    $('center').classList.toggle('pdf-mode', isPdf);
    $('pdfView').hidden = !isPdf;
    if (!isPdf) return;
    const hasDoc = !!pdf.doc;
    const waiting = !pdf.checked || pdf.busy || (pdf.ready && !pdf.doc && !pdf.err);
    $('pdfReader').hidden = !hasDoc;
    $('pdfEmpty').hidden = hasDoc || waiting;
    $('pdfBusy').hidden = !(waiting && !hasDoc);
    if (waiting && !hasDoc) {
      $('pdfBusyTxt').textContent = !pdf.checked ? '저장된 PDF 확인 중…' : (pdf.busy ? 'PDF를 저장하고 여는 중…' : '저장된 PDF를 여는 중…');
    }
    const em = $('pdfEmptyMsg');
    if (em) { em.textContent = pdf.err || ''; em.hidden = !pdf.err; }
    const er = $('pdfErr');
    if (er) { er.textContent = pdf.err || ''; er.hidden = !(pdf.err && hasDoc); }
    if (hasDoc) {
      updatePdfToolbar();
      pdfScheduleRender();
    } else if (pdf.checked && pdf.ready && !pdf.opening && !pdf.err && !pdf.busy) {
      pdfEnsureDoc().then(doc => {
        if (doc) { pdf.page = Math.max(1, Math.min(doc.numPages, partObj().start || 1)); pdf.scrollReset = true; }
        renderPdfView();
      });
    }
  }

  function updatePdfToolbar() {
    const total = pdf.numPages || 207;
    $('pdfTotal').textContent = `/ ${total}`;
    const inp = $('pdfPageIn');
    inp.max = String(total);
    if (document.activeElement !== inp) inp.value = String(Math.min(Math.max(1, pdf.page), total));
    const spread = pdfEffectiveSpread();
    const sp = $('pdfSpread');
    sp.textContent = spread ? '2쪽 펼침' : '1쪽 보기';
    sp.classList.toggle('on', spread);
    sp.setAttribute('aria-pressed', spread ? 'true' : 'false');
    $('pdfZoomV').textContent = Math.round(pdf.zoom * 100) + '%';
    $('pdfZoomOut').disabled = pdf.zoom <= PDF_ZOOMS[0];
    $('pdfZoomIn').disabled = pdf.zoom >= PDF_ZOOMS[PDF_ZOOMS.length - 1];
    /* 첫 쪽/마지막 쪽 판정: 2쪽 펼침에선 현재 펼침의 마지막 쪽 기준(예: [206,207]이면 다음 없음) */
    const curPages = spread ? pdfSpreadPages(pdf.page) : [pdf.page];
    const atFirst = pdf.page <= 1;
    const atLast = curPages[curPages.length - 1] >= total;
    $('pdfPrev').disabled = atFirst;
    $('pdfNext').disabled = atLast;
    $('pdfArrowPrev').disabled = atFirst;
    $('pdfArrowNext').disabled = atLast;
  }

  function pdfPlan() {
    const stage = $('pdfStage');
    const spread = pdfEffectiveSpread();
    const pages = spread ? pdfSpreadPages(pdf.page) : [pdf.page];
    const gap = 8;
    const availW = Math.max(120, stage.clientWidth - 20);
    const dims = pdf.dims || { w: 612, h: 859 };
    const ratio = dims.w / dims.h;
    const perW = pages.length > 1 ? (availW - gap) / 2 : availW;
    /* 100% = 가운데 영역 가로에 꽉 채우기(쪽이 길면 세로 스크롤, 확대/축소로 조절) */
    const w = Math.max(80, Math.floor(perW * pdf.zoom));
    const h = Math.round(w / ratio);
    return { pages, w, h, gap };
  }
  function pdfScheduleRender(force) {
    if (!pdf.doc || mode !== 'pdf' || !pdf.checked) return;
    const stage = $('pdfStage');
    if (!stage || stage.clientWidth < 10) return;
    const plan = pdfPlan();
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const key = plan.pages.join(',') + '|' + plan.w + 'x' + plan.h + '@' + dpr;
    if (!force && key === pdf.lastKey) { updatePdfToolbar(); return; }
    pdf.lastKey = key;
    const seq = ++pdf.renderSeq;
    $('pdfLoading').hidden = false;
    pdf.chain = pdf.chain
      .then(() => pdfDoRender(seq, plan, dpr))
      .catch(e => { if (!/cancel/i.test(String(e && e.name || e))) console.warn('pdf render', e); })
      .then(() => { if (seq === pdf.renderSeq) { try { $('pdfLoading').hidden = true; } catch (e) { } } });
  }
  async function pdfDoRender(seq, plan, dpr) {
    if (seq !== pdf.renderSeq || !pdf.doc || mode !== 'pdf') return;
    for (const t of pdf.tasks) { try { t.cancel(); } catch (e) { } }
    pdf.tasks = [];
    const canvases = [$('pdfCanvasA'), $('pdfCanvasB')];
    for (let i = 0; i < 2; i++) {
      const c = canvases[i];
      if (i < plan.pages.length) c.hidden = false;
      else { c.hidden = true; c.removeAttribute('data-page'); }
    }
    $('pdfPages').style.gap = plan.gap + 'px';
    for (let i = 0; i < plan.pages.length; i++) {
      const p = plan.pages[i], c = canvases[i];
      const page = await pdf.doc.getPage(p);
      if (seq !== pdf.renderSeq) { try { page.cleanup(); } catch (e) { } return; }
      const base = page.getViewport({ scale: 1 });
      const pixW = Math.min(2000, plan.w * dpr);   // 아주 넓은 화면에서 캔버스 메모리 폭주 방지
      const vp = page.getViewport({ scale: pixW / base.width });
      c.width = Math.max(1, Math.round(vp.width));
      c.height = Math.max(1, Math.round(vp.height));
      c.style.width = plan.w + 'px';
      c.style.height = plan.h + 'px';
      c.dataset.page = String(p);
      const ctx = c.getContext('2d', { alpha: false });
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      const task = page.render({ canvasContext: ctx, viewport: vp });
      pdf.tasks.push(task);
      try { await task.promise; } catch (e) { if (seq !== pdf.renderSeq) { try { page.cleanup(); } catch (e2) { } return; } throw e; }
      if (seq !== pdf.renderSeq) { try { page.cleanup(); } catch (e) { } return; }
      try { page.cleanup(); } catch (e) { }
    }
    if (seq !== pdf.renderSeq) return;
    pdf.shown = plan.pages.slice();
    pdf.renderCount++;
    $('pdfStage').dataset.rendered = plan.pages.join(',');
    $('pdfLoading').hidden = true;
    if (pdf.scrollReset) {
      pdf.scrollReset = false;
      const st = $('pdfStage'); st.scrollTop = 0; st.scrollLeft = 0;
    }
    updatePdfToolbar();
  }

  function pdfGoto(p, opts) {
    opts = opts || {};
    const total = pdf.numPages || 207;
    p = Math.max(1, Math.min(total, Math.round(Number(p) || 1)));
    if (p === pdf.page && !opts.force) { updatePdfToolbar(); return; }
    pdf.page = p;
    if (opts.scroll !== false) pdf.scrollReset = true;
    updatePdfToolbar();
    pdfScheduleRender();
  }
  function pdfStep(delta) {
    if (!pdf.doc) return;
    const total = pdf.numPages || 1;
    let t;
    if (pdfEffectiveSpread()) {
      const s = pdfSpreadPages(pdf.page)[0];
      t = delta > 0 ? (s === 1 ? 2 : s + 2) : (s <= 2 ? 1 : s - 2);
    } else t = pdf.page + delta;
    t = Math.max(1, Math.min(total, t));
    pdfGoto(t);
  }
  function pdfToggleSpread() {
    const cur = pdfEffectiveSpread();
    pdf.spreadPref = !cur;
    sSet('pdf_spread', pdf.spreadPref ? '1' : '0');
    pdf.scrollReset = true;
    updatePdfToolbar();
    pdfScheduleRender();
  }
  function pdfSetZoom(dir) {
    let i = PDF_ZOOMS.findIndex(z => Math.abs(z - pdf.zoom) < 0.001);
    if (i < 0) { i = PDF_ZOOMS.findIndex(z => z >= pdf.zoom); if (i < 0) i = PDF_ZOOMS.length - 1; }
    i = Math.max(0, Math.min(PDF_ZOOMS.length - 1, i + dir));
    if (PDF_ZOOMS[i] === pdf.zoom) { updatePdfToolbar(); return; }
    pdf.zoom = PDF_ZOOMS[i];
    updatePdfToolbar();
    pdfScheduleRender();
  }
  let pdfResizeTimer = 0;
  function pdfOnResize() {
    clearTimeout(pdfResizeTimer);
    pdfResizeTimer = setTimeout(() => { if (mode === 'pdf' && pdf.doc) pdfScheduleRender(); }, 120);
  }

  async function pdfHandleFile(file) {
    if (!file) return;
    if (!/\.pdf$/i.test(file.name || '') && file.type !== 'application/pdf') {
      pdf.err = 'PDF 파일만 열 수 있어요. (.pdf 파일을 골라 주세요)';
      renderPdfView();
      return;
    }
    const prev = { doc: pdf.doc, numPages: pdf.numPages, ready: pdf.ready, dims: pdf.dims, fileName: pdf.fileName, page: pdf.page };
    pdf.busy = true; pdf.err = '';
    if (mode !== 'pdf') mode = 'pdf';
    renderPdfView();
    try {
      const buf = await file.arrayBuffer();
      const doc = await pdfOpenBuf(buf);
      let saved = true;
      try {
        await idb.put('files', buf, 'pdf');
        await idb.put('meta', { name: file.name || 'book2025.pdf', pageCount: doc.numPages, ts: Date.now() }, 'pdfmeta');
      } catch (e) { console.warn('pdf idb put', e); saved = false; }
      if (prev.doc && prev.doc !== doc) { try { prev.doc.destroy(); } catch (e) { } }
      pdf.doc = doc; pdf.numPages = doc.numPages; pdf.fileName = file.name || ''; pdf.ready = saved;
      try {
        const pg = await doc.getPage(1);
        const vp = pg.getViewport({ scale: 1 });
        pdf.dims = { w: vp.width, h: vp.height };
        pg.cleanup();
      } catch (e) { pdf.dims = { w: 612, h: 859 }; }
      pdf.page = Math.max(1, Math.min(doc.numPages, (mode === 'pdf' && partObj().start) || 1));
      pdf.zoom = 1;
      pdf.scrollReset = true;
      pdf.lastKey = '';
      pdf.err = saved ? '' : '브라우저 저장 공간이 부족해 이번에만 열려요. 다음에 다시 골라야 할 수 있어요.';
      pdf.busy = false;
      persist();
      render();
    } catch (e) {
      console.error('pdf open', e);
      pdf.busy = false;
      pdf.doc = prev.doc; pdf.numPages = prev.numPages; pdf.ready = prev.ready; pdf.dims = prev.dims; pdf.fileName = prev.fileName; pdf.page = prev.page;
      pdf.err = (e && (e.name === 'PasswordException' || /password/i.test(String(e && e.message))))
        ? '비밀번호가 걸린 PDF는 열 수 없어요. 비밀번호 없는 원본 파일을 골라 주세요.'
        : 'PDF를 열지 못했어요. 파일이 손상되지 않았는지 확인하고 다른 파일로 다시 시도해 주세요.';
      render();
    }
  }

  async function pdfDeleteSaved() {
    try { await idb.del('files', 'pdf'); await idb.del('meta', 'pdfmeta'); } catch (e) { console.warn('pdf del', e); }
    pdf.renderSeq++;
    for (const t of pdf.tasks) { try { t.cancel(); } catch (e) { } }
    pdf.tasks = [];
    if (pdf.doc) { try { pdf.doc.destroy(); } catch (e) { } }
    pdf.doc = null; pdf.numPages = 0; pdf.ready = false; pdf.busy = false; pdf.err = '';
    pdf.shown = []; pdf.lastKey = ''; pdf.fileName = ''; pdf.zoom = 1;
    $('pdfStage').removeAttribute('data-rendered');
    $('pdfCanvasA').removeAttribute('data-page');
    $('pdfCanvasB').removeAttribute('data-page');
    $('pdfCanvasB').hidden = true;
    $('pdfLoading').hidden = true;
    renderPdfView();
  }

  /* ── 이벤트 연결 ── */
  $('subjTabs').addEventListener('click', e => {
    const b = e.target.closest('button[data-sid]'); if (!b) return;
    if (b.dataset.sid === subject) return;
    selectSubject(b.dataset.sid);
  });
  $('partsList').addEventListener('click', e => {
    const b = e.target.closest('button[data-part]'); if (!b) return;
    selectPart(parseInt(b.dataset.part, 10));
    if (isMobile()) closeDrawer();
  });
  $('modeSeg').addEventListener('click', e => {
    const b = e.target.closest('button[data-mode]'); if (!b || b.disabled) return;
    const nm = b.dataset.mode;
    if (nm === mode) return;
    if (nm === 'cbt' && subject !== 'circuit' && !cbtTarget(subject, part)) return;
    mode = nm;
    if (nm === 'pdf') {
      pdf.page = Math.max(1, Math.min(pdf.numPages || 207, partObj().start || 1));
      pdf.scrollReset = true;
      pdf.lastKey = '';
    }
    persist();
    render();
  });
  $('pdfPrev').addEventListener('click', () => pdfStep(-1));
  $('pdfNext').addEventListener('click', () => pdfStep(1));
  $('pdfArrowPrev').addEventListener('click', () => pdfStep(-1));
  $('pdfArrowNext').addEventListener('click', () => pdfStep(1));
  $('pdfSpread').addEventListener('click', pdfToggleSpread);
  $('pdfZoomOut').addEventListener('click', () => pdfSetZoom(-1));
  $('pdfZoomIn').addEventListener('click', () => pdfSetZoom(1));
  $('pdfDelete').addEventListener('click', pdfDeleteSaved);
  $('pdfPageIn').addEventListener('change', e => {
    const v = parseInt(e.target.value, 10);
    if (isFinite(v)) pdfGoto(v); else updatePdfToolbar();
    e.target.value = String(Math.min(Math.max(1, pdf.page), pdf.numPages || 207));
  });
  $('pdfPageIn').addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); }
  });
  $('pdfInput').addEventListener('change', e => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (f) pdfHandleFile(f);
  });
  $('jumps').addEventListener('click', e => {
    const b = e.target.closest('button[data-jump]'); if (!b) return;
    const po = partObj(), t = currentTarget();
    const kind = b.dataset.jump;
    if (kind === 'start') jumpToProblem('start');
    else if (kind === 'solved') jumpToProblem('solved');
    else if (kind === 'partstart') { if (po.videoId) playFrom(po.videoId, 0); }
    else { if (t.vid) playFrom(t.vid, t.sec); }
  });
  $('markFilters').addEventListener('click', e => {
    const b = e.target.closest('button[data-f]'); if (!b) return;
    filter = b.dataset.f;
    sSet('filter', filter);
    renderRight();
  });
  $('ansToggleAll').addEventListener('click', () => {
    const po = partObj(); if (subject !== 'circuit') return;
    const anyHidden = po.problems.some(no => !revealed[no]);
    po.problems.forEach(no => { if (anyHidden) revealed[no] = 1; else delete revealed[no]; });
    sSetJ('revealed', revealed);
    renderRight();
  });
  $('cards').addEventListener('click', e => {
    const clear = e.target.closest('[data-clear-filter]');
    if (clear) { filter = 'all'; sSet('filter', filter); renderRight(); return; }
    const card = e.target.closest('.card'); if (!card) return;
    const btn = e.target.closest('button');
    if (card.classList.contains('alt')) {
      const pno = parseInt(card.dataset.part, 10);
      if (!btn) { selectPart(pno); return; }
      const act = btn.dataset.act;
      if (act === 'theory') altPlay(pno, 'theory');
      else if (act === 'cbt') altPlay(pno, 'cbt');
      return;
    }
    const no = card.dataset.no;
    if (!btn) { selectProblem(no); return; }
    const act = btn.dataset.act;
    if (act === 'ans') toggleReveal(no);
    else if (act === 'mark') toggleMark(no, btn.dataset.m);
    else if (act === 'view') toggleView(no);
    else if (act === 'jump-start') jumpToProblem('start', no);
    else if (act === 'jump-solved') jumpToProblem('solved', no);
  });
  playerPoster.addEventListener('click', () => {
    const t = currentTarget();
    if (t.vid) playFrom(t.vid, t.sec);
  });
  playerPoster.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); const t = currentTarget(); if (t.vid) playFrom(t.vid, t.sec); }
  });
  $('collapseBtn').addEventListener('click', toggleCollapse);
  $('expandBtn').addEventListener('click', () => {
    collapsed = false; sSet('collapsed', '0'); applyCollapsed();
    pdfOnResize();
  });
  $('mobilePartBtn').addEventListener('click', openDrawer);
  $('scrim').addEventListener('click', closeDrawer);
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeDrawer();
    if (mode === 'pdf' && pdf.doc && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '')) {
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); pdfStep(1); }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); pdfStep(-1); }
    }
  });
  window.addEventListener('resize', () => { if (!isMobile()) closeDrawer(); pdfOnResize(); });

  /* ── 시작 ── */
  applyDriveLink();
  pdfApplyDriveLink();
  applyCollapsed();
  render();
  persist();   // 기본값도 같은 prefix로 정리 저장
  pdfInit();

  // 검증용 상태 노출
  window.ebook25ipad = {
    state() { return { subject, part, problem, mode, collapsed, filter, marks: Object.assign({}, marks), views: Object.assign({}, views), revealed: Object.assign({}, revealed), playerActive, frameKey, filterOrder: FILTERS.map(f => f[0]) }; },
    target() { return currentTarget(); },
    pdfState() {
      return {
        checked: pdf.checked, ready: pdf.ready, busy: pdf.busy, numPages: pdf.numPages, page: pdf.page,
        spread: pdfEffectiveSpread(), zoom: pdf.zoom, shown: (pdf.shown || []).slice(),
        renderCount: pdf.renderCount,
        dims: pdf.dims ? { w: pdf.dims.w, h: pdf.dims.h } : null, err: pdf.err, fileName: pdf.fileName,
        rendered: $('pdfStage').dataset.rendered || '', canvasA: $('pdfCanvasA').dataset.page || '',
        canvasB: $('pdfCanvasB').dataset.page || '', canvasBHidden: $('pdfCanvasB').hidden
      };
    }
  };
})();
