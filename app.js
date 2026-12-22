/* ebook2025-ipad · 아이패드 가로(1180×820) 영상 위주 3단 학습 앱
   - 왼쪽: 과목 PART 목록(종이교재 쪽수·문제 수/영상 길이·이론 시각·회독 요약, 접기/펼치기)
   - 가운데: ▶ 이론 강의 / ▶ 소현쌤 기출풀이 전환 바 + 종이교재 배지 + 16:9 유튜브 플레이어
   - 오른쪽: 회로이론 001~099 문제 카드(문제 ↔ 손글씨 풀이 토글, 정답 가림, ○/△/✕ 회독, 문제·풀이 시작)
              + 나머지 5과목은 안내 + PART 바로가기 카드
   저장소: localStorage 'ebook2025_ipad_v1_*' (기존 2027판·ebook2025와 분리) */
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

  // 초기 모드·문제 복원
  if (!mode || (mode !== 'theory' && mode !== 'cbt')) mode = subject === 'circuit' ? 'cbt' : 'theory';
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
    const mT = $('modeTheory'), mC = $('modeCbt');
    mT.classList.toggle('on', mode === 'theory');
    mC.classList.toggle('on', mode === 'cbt');
    mT.setAttribute('aria-selected', mode === 'theory');
    mC.setAttribute('aria-selected', mode === 'cbt');
    mC.disabled = !cbtOk;
    mC.title = cbtOk ? '배러데이 소현쌤 기출풀이' : '전기설비기술기준 기출풀이 영상 없음';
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
    renderQuick();
    renderRight();
  }

  /* ── 동작 ── */
  function selectProblem(no, opts) {
    opts = opts || {};
    if (!D.problems[no]) return;
    problem = no;
    if (!opts.keepMode) mode = 'cbt';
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
    if (!opts.silent) render();
  }
  function selectSubject(sid) {
    if (!D.subjects[sid]) return;
    subject = sid;
    const s = D.subjects[sid];
    let pno = parseInt(partMap[sid], 10);
    if (!pno || !s.parts.some(p => p.no === pno)) pno = s.parts[0].no;
    part = pno; partMap[sid] = pno;
    mode = sid === 'circuit' ? 'cbt' : 'theory';
    if (sid === 'circuit') {
      const po = partObj(); const saved = sGet('problem', '');
      problem = (saved && po.problems.includes(saved)) ? saved : (po.problems[0] || null);
    } else problem = null;
    resetListScroll = true;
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
    persist();
    render();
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
  });
  $('mobilePartBtn').addEventListener('click', openDrawer);
  $('scrim').addEventListener('click', closeDrawer);
  window.addEventListener('keydown', e => { if (e.key === 'Escape') closeDrawer(); });
  window.addEventListener('resize', () => { if (!isMobile()) closeDrawer(); });

  /* ── 시작 ── */
  applyDriveLink();
  applyCollapsed();
  render();
  persist();   // 기본값도 같은 prefix로 정리 저장

  // 검증용 상태 노출
  window.ebook25ipad = {
    state() { return { subject, part, problem, mode, collapsed, filter, marks: Object.assign({}, marks), views: Object.assign({}, views), revealed: Object.assign({}, revealed), playerActive, frameKey, filterOrder: FILTERS.map(f => f[0]) }; },
    target() { return currentTarget(); }
  };
})();
