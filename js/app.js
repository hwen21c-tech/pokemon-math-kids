/* 포켓몬 기초산수 — 앱 로직
   Stage 1: 1~10 (수 세기·가르기·모으기) / Stage 2: 11~20 (10칸 바구니 2개)
   Stage 3: 20~99 (10묶음 블록 + 낱개)                                */
(function () {
  'use strict';

  /* ---------------- 상수 ---------------- */
  var STORAGE_KEY = 'pkmath.v1';
  var PIN = '0623';
  var GOAL = 10;

  var TEACHERS = [
    { id: 25, name: '피카츄' },
    { id: 4, name: '파이리' },
    { id: 7, name: '꼬부기' },
    { id: 1, name: '이상해씨' },
    { id: 133, name: '이브이' }
  ];

  var PROFILES = [
    { id: 'first', name: '첫째', ico: '⭐' },
    { id: 'second', name: '둘째', ico: '🌱' },
    { id: 'guest', name: '게스트', ico: '🐾' }
  ];

  var STAGES = {
    1: { name: '1단계', title: '1~10 기초', sub: '수 세기 · 가르기 · 모으기', ico: '🔴', cls: 's1' },
    2: { name: '2단계', title: '11~20 받아올림·내림', sub: '10칸 바구니 2개로 더하기·빼기', ico: '🔵', cls: 's2' },
    3: { name: '3단계', title: '20~99 큰 수', sub: '10묶음 몬스터볼 + 낱개 몬스터볼', ico: '⚫', cls: 's3' }
  };

  /* 단계별 몬스터볼: 1단계 몬스터볼 · 2단계 슈퍼볼 · 3단계 하이퍼볼 */
  var BALL_BY_STAGE = { 1: 'poke', 2: 'great', 3: 'ultra' };

  var ART = function (id) {
    return 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/' + id + '.png';
  };

  /* ---------------- 도우미 ---------------- */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var rnd = function (a, b) { return a + Math.floor(Math.random() * (b - a + 1)); };
  var pick = function (arr) { return arr[Math.floor(Math.random() * arr.length)]; };
  function shuffle(a) {
    var i, j, t;
    for (i = a.length - 1; i > 0; i--) { j = Math.floor(Math.random() * (i + 1)); t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }
  function emptyFrame() { return [null, null, null, null, null, null, null, null, null, null]; }
  function cells(n, color) {
    var arr = emptyFrame();
    for (var i = 0; i < n && i < 10; i++) arr[i] = color || 'base';
    return arr;
  }
  function teacherById(id) {
    for (var i = 0; i < TEACHERS.length; i++) if (TEACHERS[i].id === id) return TEACHERS[i];
    return TEACHERS[0];
  }
  function dateKey(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  /* ---------------- 상태 ---------------- */
  function blankStage() { return { solved: 0, attempts: 0, correct: 0 }; }
  function blankProfile() {
    return {
      teacher: 25,
      autoRead: true,
      stages: { 1: blankStage(), 2: blankStage(), 3: blankStage() },
      days: {},
      stamps: []
    };
  }
  function normalize(p) {
    var base = blankProfile();
    if (!p || typeof p !== 'object') return base;
    var out = {
      teacher: typeof p.teacher === 'number' ? p.teacher : base.teacher,
      autoRead: p.autoRead !== false,
      stages: {},
      days: (p.days && typeof p.days === 'object') ? p.days : {},
      stamps: Array.isArray(p.stamps) ? p.stamps.slice(-120) : []
    };
    [1, 2, 3].forEach(function (k) {
      var s = (p.stages && p.stages[k]) || {};
      out.stages[k] = {
        solved: Math.max(0, s.solved | 0),
        attempts: Math.max(0, s.attempts | 0),
        correct: Math.max(0, s.correct | 0)
      };
    });
    return out;
  }
  function loadState() {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null'); } catch (e) { raw = null; }
    var s = (raw && raw.version === 1) ? raw : { version: 1, current: 'second', profiles: {} };
    if (!s.profiles || typeof s.profiles !== 'object') s.profiles = {};
    PROFILES.forEach(function (p) {
      s.profiles[p.id] = normalize(s.profiles[p.id]);
    });
    if (!PROFILES.some(function (p) { return p.id === s.current; })) s.current = 'second';
    return s;
  }
  var state = loadState();

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* 저장 공간 부족 */ }
  }
  function cur() { return state.profiles[state.current]; }
  function todayData() {
    var key = dateKey();
    var p = cur();
    if (!p.days[key]) p.days[key] = { solved: 0, attempts: 0, correct: 0 };
    var keys = Object.keys(p.days).sort();
    while (keys.length > 40) { delete p.days[keys.shift()]; }
    return p.days[key];
  }

  /* ---------------- 소리 ---------------- */
  var audioCtx = null;
  function beep(freq, dur, vol) {
    try {
      if (!audioCtx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        audioCtx = new AC();
      }
      var o = audioCtx.createOscillator();
      var g = audioCtx.createGain();
      o.type = 'sine';
      o.frequency.value = freq;
      g.gain.value = vol || 0.06;
      o.connect(g); g.connect(audioCtx.destination);
      o.start();
      g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + (dur || 0.18));
      o.stop(audioCtx.currentTime + (dur || 0.18));
    } catch (e) { /* 무음 환경 */ }
  }
  function speak(text) {
    if (!text || !('speechSynthesis' in window)) return;
    try {
      var synth = window.speechSynthesis;
      synth.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = 'ko-KR';
      u.rate = 0.92;
      u.pitch = 1.18;
      var voices = synth.getVoices() || [];
      for (var i = 0; i < voices.length; i++) {
        if (voices[i].lang && voices[i].lang.toLowerCase().indexOf('ko') === 0) { u.voice = voices[i]; break; }
      }
      synth.speak(u);
    } catch (e) { /* TTS 미지원 */ }
  }

  /* ---------------- 화면 ---------------- */
  function showScreen(name) {
    $$('.screen').forEach(function (s) { s.classList.remove('is-active'); });
    var el = $('#screen-' + name);
    if (el) el.classList.add('is-active');
    window.scrollTo(0, 0);
  }

  var toastTimer = null;
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, 1800);
  }

  function bubble(msg, pop) {
    var b = $('#teacher-bubble');
    if (!b) return;
    b.textContent = msg;
    if (pop) {
      b.classList.remove('pop');
      void b.offsetWidth;
      b.classList.add('pop');
    }
  }

  /* ---------------- 홈 ---------------- */
  function renderProfiles() {
    var row = $('#profile-row');
    row.innerHTML = '';
    PROFILES.forEach(function (p) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'profile-btn';
      b.dataset.profile = p.id;
      b.setAttribute('data-testid', 'profile-' + p.id);
      b.setAttribute('aria-pressed', String(state.current === p.id));
      b.innerHTML = '<span class="pico">' + p.ico + '</span><span>' + p.name + '</span>';
      b.addEventListener('click', function () { selectProfile(p.id); });
      row.appendChild(b);
    });
  }

  function renderDots(el) {
    if (!el) return;
    var solved = Math.min(todayData().solved, GOAL);
    el.innerHTML = '';
    for (var i = 0; i < GOAL; i++) {
      var s = document.createElement('span');
      if (i < solved) s.className = (solved >= GOAL ? 'gold' : 'on');
      el.appendChild(s);
    }
  }

  function renderStampWeek() {
    var el = $('#stamp-week');
    var p = cur();
    el.innerHTML = '';
    for (var d = 6; d >= 0; d--) {
      var dt = new Date();
      dt.setDate(dt.getDate() - d);
      var key = dateKey(dt);
      var sp = document.createElement('span');
      if (p.stamps.indexOf(key) >= 0) sp.className = 'got';
      sp.title = key;
      el.appendChild(sp);
    }
  }

  function renderToday() {
    var day = todayData();
    $('#today-count').textContent = Math.min(day.solved, GOAL) + ' / ' + GOAL + '문제';
    $('#stamp-count').textContent = '🏅 도장 ' + cur().stamps.length + '개';
    renderDots($('#today-dots'));
    renderStampWeek();
  }

  function renderTeachers() {
    var row = $('#teacher-row');
    row.innerHTML = '';
    var chosen = cur().teacher;
    TEACHERS.forEach(function (t) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'teacher-card';
      b.dataset.id = t.id;
      b.setAttribute('data-testid', 'teacher-' + t.id);
      b.setAttribute('aria-pressed', String(chosen === t.id));
      b.innerHTML = '<img src="' + ART(t.id) + '" alt="' + t.name + '" loading="lazy" decoding="async">' +
        '<span class="tname">' + t.name + '</span>';
      b.addEventListener('click', function () { selectTeacher(t.id); });
      row.appendChild(b);
    });
    $('#teacher-line').textContent = teacherById(chosen).name + ' 선생님이 기다리고 있어요!';
  }

  function stageStats(id) {
    var st = cur().stages[id];
    var acc = st.attempts ? Math.round((st.correct / st.attempts) * 100) : 0;
    return { solved: st.solved, acc: acc };
  }

  function renderStages() {
    var box = $('#stage-list');
    box.innerHTML = '';
    [1, 2, 3].forEach(function (id) {
      var meta = STAGES[id];
      var s = stageStats(id);
      var card = document.createElement('article');
      card.className = 'stage-card ' + meta.cls;
      card.setAttribute('data-testid', 'stage-card-' + id);
      card.innerHTML =
        '<div class="stage-ico">' + meta.ico + '</div>' +
        '<div class="stage-info">' +
          '<h3>' + meta.name + ' · ' + meta.title + '</h3>' +
          '<p>' + meta.sub + '</p>' +
          '<div class="stage-meter"><span style="width:' + Math.min(100, (s.solved / 20) * 100) + '%"></span></div>' +
          '<small>' + s.solved + '문제 해결 · 정답률 ' + s.acc + '%</small>' +
        '</div>' +
        '<button class="go" type="button" data-testid="start-' + id + '" data-stage="' + id + '">시작</button>';
      box.appendChild(card);
    });
    $$('#stage-list .go').forEach(function (b) {
      b.addEventListener('click', function () { startStage(Number(b.dataset.stage)); });
    });
  }

  function renderHome() {
    renderProfiles();
    renderToday();
    renderTeachers();
    renderStages();
    var sw = $('#btn-autoread');
    sw.setAttribute('aria-checked', String(!!cur().autoRead));
  }

  function selectProfile(id) {
    if (!state.profiles[id]) return;
    state.current = id;
    save();
    renderHome();
    toast(PROFILES.filter(function (p) { return p.id === id; })[0].name + ' 프로필로 바꿨어요');
  }

  function selectTeacher(id) {
    cur().teacher = id;
    save();
    renderTeachers();
    var t = teacherById(id);
    $('#teacher-line').textContent = '안녕! 나는 ' + t.name + ' 선생님이야. 같이 산수 놀이 하자!';
    speak('안녕! 나는 ' + t.name + ' 선생님이야. 같이 산수 놀이 하자!');
    beep(660, 0.12, 0.05);
  }

  /* ---------------- 문제 만들기 ---------------- */
  function choicesFor(ans) {
    var deltas = ans >= 20
      ? [1, -1, 2, -2, 10, -10]
      : (ans >= 10 ? [1, -1, 2, -2, 10, -10] : [1, -1, 2, -2, 3, -3]);
    var set = [ans];
    var cands = [];
    deltas.forEach(function (d) {
      var v = ans + d;
      if (v >= 0 && v <= 99 && cands.indexOf(v) < 0) cands.push(v);
    });
    shuffle(cands);
    while (set.length < 3 && cands.length) {
      var v = cands.pop();
      if (set.indexOf(v) < 0) set.push(v);
    }
    return shuffle(set);
  }

  function eqHTML(a, op, b, withQ) {
    var h = '<span class="num a">' + a + '</span><span class="op">' + op + '</span><span class="num b">' + b + '</span><span class="op">=</span>';
    h += withQ ? '<span class="q" id="eq-q">?</span>' : '<span class="q done" id="eq-q">' + (a + b) + '</span>';
    return h;
  }

  /* Stage 1 */
  function makeCount() {
    var n = rnd(3, 10);
    var p = {
      stage: 1, kind: 'count', mode: 'choices', answer: n,
      prompt: '바구니에 열매가 몇 개 있을까요?',
      speech: '바구니에 열매가 몇 개 있을까요?',
      equation: '',
      bubble: '손으로 하나씩 짚으면서 세어 보자!',
      hint: '왼쪽 위부터 하나, 둘, 셋! 짚으면서 세면 마지막 수가 답이야.',
      hintSpeech: '하나, 둘, 셋! 손으로 짚으면서 세어 보자. 마지막 숫자가 답이란다.',
      ws: { type: 'frame', frames: [cells(n, 'base')], labels: ['바구니'], interactive: 'none' }
    };
      p.hintSteps = function () {
      var q = [];
      for (var i = 0; i < n; i++) {
        (function (idx) {
          q.push(function () {
            var el = cellEl(0, idx);
            if (el) el.classList.add('hl');
            setReadout('<b>' + (idx + 1) + '</b>개');
          });
        })(i);
      }
      q.push(function () { setReadout('<b>' + n + '</b>개! 정답은 ' + n + '개야.'); });
      return q;
    };
    return p;
  }

  function makeMake(fixed) {
    var n = fixed || rnd(4, 10);
    var p = {
      stage: 1, kind: 'make', mode: 'build', answer: n,
      prompt: '바구니에 열매를 ' + n + '개 담아 보세요',
      speech: '바구니에 열매를 ' + n + '개 담아 보세요. 빈 칸을 하나씩 눌러 담아 봐.',
      equation: '',
      bubble: n + '개가 될 때까지 하나씩 담아 보자!',
      hint: '하나, 둘, 셋… 소리 내어 세면서 담으면 실수하지 않아.',
      hintSpeech: '하나, 둘, 셋. 소리 내어 세면서 담아 보자.',
      ws: { type: 'frame', frames: [emptyFrame()], labels: ['바구니'], interactive: 'add', limit: [n] }
    };
    p.hintSteps = function () {
      var q = [];
      for (var i = 0; i < n; i++) {
        (function (idx) {
          q.push(function () { p.ws.frames[0][idx] = 'add'; renderWorkspace(); setReadout('<b>' + (idx + 1) + '</b>개 담았어요'); });
        })(i);
      }
      return q;
    };
    return p;
  }

  function makeSplit() {
    var total = rnd(6, 10);
    var part = rnd(2, total - 2);
    var ans = total - part;
    var fr = emptyFrame();
    for (var i = 0; i < total; i++) fr[i] = i < part ? 'base' : 'ghost';
    var p = {
      stage: 1, kind: 'split', mode: 'choices', answer: ans,
      prompt: total + '은 ' + part + '와 몇일까요?',
      speech: total + '은 ' + part + '와 몇일까요? 물음표 칸을 세어 봐.',
      equation: '<span class="num a">' + total + '</span><span class="op">=</span><span class="num b">' + part + '</span><span class="op">+</span><span class="q" id="eq-q">?</span>',
      bubble: '빨간 열매 ' + part + '개 말고, 물음표 칸은 몇 개일까?',
      hint: total + '개 중에 ' + part + '개는 빨간 열매야. 남은 ?칸을 세면 답이 나와!',
      hintSpeech: total + '개 중에 ' + part + '개는 빨간 열매야. 남은 물음표 칸을 세어 보자.',
      ws: { type: 'frame', frames: [fr], labels: [total + '개'], interactive: 'none' }
    };
    p.hintSteps = function () {
      var q = [];
      for (var k = 0; k < ans; k++) {
        (function (idx, order) {
          q.push(function () {
            p.ws.frames[0][part + idx] = 'add';
            renderWorkspace();
            popCell(0, part + idx);
            setReadout(part + ' + <b>' + (order + 1) + '</b> … ' + (part + order + 1) + '개');
          });
        })(k, k);
      }
      q.push(function () { setReadout(part + ' + <b>' + ans + '</b> = ' + total + '! 정답은 ' + ans + '이야.'); });
      return q;
    };
    return p;
  }

  function makeCombine() {
    var a = rnd(2, 6);
    var b = rnd(1, Math.min(4, 10 - a));
    var ans = a + b;
    var fr = emptyFrame();
    for (var i = 0; i < a; i++) fr[i] = 'base';
    for (var j = a; j < a + b; j++) fr[j] = 'add';
    var p = {
      stage: 1, kind: 'combine', mode: 'choices', answer: ans,
      prompt: a + '와 ' + b + '를 모으면 몇 개일까요?',
      speech: a + '와 ' + b + '를 모으면 몇 개일까요?',
      equation: eqHTML(a, '+', b, true),
      bubble: a + '개 다음에 ' + b + '개를 이어서 세어 보자!',
      hint: '빨간 열매 ' + a + '개를 세고, 초록 열매 ' + b + '개를 이어서 세면 돼.',
      hintSpeech: '빨간 열매 ' + a + '개를 세고, 초록 열매 ' + b + '개를 이어서 세어 보자.',
      ws: { type: 'frame', frames: [fr], labels: ['모두 몇 개?'], interactive: 'none' }
    };
    p.hintSteps = function () {
      var q = [];
      for (var k = 0; k < ans; k++) {
        (function (idx) {
          q.push(function () {
            var el = cellEl(0, idx);
            if (el) el.classList.add('hl');
            setReadout('<b>' + (idx + 1) + '</b>개');
          });
        })(k);
      }
      q.push(function () { setReadout(a + ' + ' + b + ' = <b>' + ans + '</b>'); });
      return q;
    };
    return p;
  }

  function makeSub1() {
    var total = rnd(5, 10);
    var rm = rnd(1, Math.max(1, total - 3));
    var ans = total - rm;
    var fr = emptyFrame();
    for (var i = 0; i < total; i++) fr[i] = i < ans ? 'base' : 'dim';
    var p = {
      stage: 1, kind: 'sub1', mode: 'choices', answer: ans,
      prompt: total + '개에서 ' + rm + '개를 먹으면 몇 개가 남을까요?',
      speech: total + '개에서 ' + rm + '개를 먹으면 몇 개가 남을까요?',
      equation: '<span class="num a">' + total + '</span><span class="op">-</span><span class="num b">' + rm + '</span><span class="op">=</span><span class="q" id="eq-q">?</span>',
      bubble: total + '개 중에 ' + rm + '개가 사라졌어. 남은 건 몇 개?',
      hint: '먹은 ' + rm + '개는 흐리게 했어. 남은 빨간 열매만 세어 보자.',
      hintSpeech: '먹은 ' + rm + '개는 흐리게 했어. 남은 빨간 열매만 세어 보자.',
      ws: { type: 'frame', frames: [fr], labels: ['남은 열매?'], interactive: 'none' }
    };
    p.hintSteps = function () {
      var q = [];
      for (var k = 0; k < ans; k++) {
        (function (idx) {
          q.push(function () {
            var el = cellEl(0, idx);
            if (el) el.classList.add('hl');
            setReadout('<b>' + (idx + 1) + '</b>개 남았어');
          });
        })(k);
      }
      return q;
    };
    return p;
  }

  /* Stage 2 */
  function makeCarryAdd(fixedA, fixedB) {
    var a = fixedA || rnd(6, 9);
    var b = fixedB || rnd(Math.max(2, 11 - a), 9);
    var need = 10 - a;
    var rest = b - need;
    var ans = a + b;
    var p = {
      stage: 2, kind: 'carryAdd', mode: 'build', answer: ans,
      prompt: a + ' + ' + b + ' 는 얼마일까요?',
      speech: a + ' 더하기 ' + b + '는 얼마일까요? 첫째 바구니를 먼저 10으로 만들어 봐.',
      equation: eqHTML(a, '+', b, true),
      bubble: '먼저 10을 만들고, 남은 ' + rest + '개를 더해 보자!',
      hint: '첫째 바구니에 ' + need + '개를 넣어 10을 완성하고, 남은 ' + rest + '개를 둘째 바구니에 담으면 ' + ans + '!',
      hintSpeech: a + '에 ' + need + '개를 더하면 10. 그러면 ' + b + '에서 ' + need + '개를 썼으니 ' + rest + '개가 남아. 10 더하기 ' + rest + '은 ' + ans + '.',
      ws: {
        type: 'frame',
        frames: [cells(a, 'base'), emptyFrame()],
        labels: ['첫째 바구니', '둘째 바구니'],
        interactive: 'add',
        needFill: true,
        limit: [10, rest]
      }
    };
    p.hintSteps = function () {
      var q = [];
      for (var i = a; i < 10; i++) {
        (function (idx) {
          q.push(function () {
            p.ws.frames[0][idx] = 'add';
            renderWorkspace(); popCell(0, idx);
            setReadout(a + ' + ' + (idx - a + 1) + ' → <b>' + (idx + 1) + '</b>개');
          });
        })(i);
      }
      q.push(function () {
        setReadout('<span class="ten-done">10 완성! 🎉 이제 ' + rest + '개를 둘째 바구니에 담자</span>');
        beep(880, 0.16, 0.06);
      });
      for (var k = 0; k < rest; k++) {
        (function (idx) {
          q.push(function () {
            p.ws.frames[1][idx] = 'add';
            renderWorkspace(); popCell(1, idx);
            setReadout('10 + <b>' + (idx + 1) + '</b> = ' + (10 + idx + 1));
          });
        })(k);
      }
      q.push(function () { setReadout(a + ' + ' + b + ' = <b>' + ans + '</b>'); });
      return q;
    };
    return p;
  }

  function makeTwoPlus() {
    var ones = rnd(1, 6);
    var a = 10 + ones;
    var b = rnd(1, Math.min(3, 9 - ones));
    var ans = a + b;
    var p = {
      stage: 2, kind: 'twoPlus', mode: 'build', answer: ans,
      prompt: a + ' + ' + b + ' 는 얼마일까요?',
      speech: a + ' 더하기 ' + b + '는 얼마일까요? 십은 그대로 두고 낱개만 더해 봐.',
      equation: eqHTML(a, '+', b, true),
      bubble: '십 묶음은 그대로! 낱개에 ' + b + '개만 더 넣어 보자!',
      hint: '첫째 바구니는 벌써 10개야. 둘째 바구니에 ' + ones + '개가 있으니 ' + b + '개만 더 담으면 돼.',
      hintSpeech: '첫째 바구니는 벌써 십이야. 둘째 바구니에 ' + ones + '개가 있으니 ' + b + '개만 더 담아 보자.',
      ws: {
        type: 'frame',
        frames: [cells(10, 'base'), cells(ones, 'base')],
        labels: ['십 바구니 (10)', '낱개 바구니'],
        interactive: 'add',
        needFill: false,
        limit: [10, ones + b]
      }
    };
    p.hintSteps = function () {
      var q = [];
      for (var k = 0; k < b; k++) {
        (function (idx) {
          q.push(function () {
            p.ws.frames[1][ones + idx] = 'add';
            renderWorkspace(); popCell(1, ones + idx);
            setReadout('10 + <b>' + (ones + idx + 1) + '</b> = ' + (10 + ones + idx + 1));
          });
        })(k);
      }
      q.push(function () { setReadout(a + ' + ' + b + ' = <b>' + ans + '</b>'); });
      return q;
    };
    return p;
  }

  function makeSub20(fixedTotal, fixedRm) {
    var total = fixedTotal || rnd(11, 18);
    var ones = total - 10;
    var rm;
    if (fixedRm) { rm = fixedRm; }
    else if (ones <= 7 && Math.random() < 0.72) { rm = rnd(ones + 1, Math.min(9, ones + 6)); }
    else { rm = rnd(1, Math.max(1, ones)); }
    rm = Math.min(rm, total);
    var ans = total - rm;
    var borrow = rm > ones;
    var p = {
      stage: 2, kind: 'sub20', mode: 'build', answer: ans,
      prompt: total + ' - ' + rm + ' 는 얼마일까요?',
      speech: total + ' 빼기 ' + rm + '은 얼마일까요?' + (borrow ? ' 낱개로는 ' + rm + '개를 다 못 빼니, 십을 풀어서 빼 봐.' : ' 낱개 바구니에서 ' + rm + '개만 빼 보자.'),
      equation: '<span class="num a">' + total + '</span><span class="op">-</span><span class="num b">' + rm + '</span><span class="op">=</span><span class="q" id="eq-q">?</span>',
      bubble: borrow
        ? '낱개가 ' + ones + '개뿐이라 ' + rm + '개를 다 못 빼. 낱개를 다 빼고, 십을 몬스터볼 10개로 풀어서 빼 보자!'
        : '낱개 몬스터볼 ' + ones + '개에서 ' + rm + '개만 빼면 돼! 십은 건드리지 말고 하나씩 눌러 보자.',
      hint: borrow
        ? '낱개 ' + ones + '개를 먼저 다 빼면 10. 그다음 십을 풀어서 ' + (rm - ones) + '개를 빼면 ' + ans + '!'
        : '낱개 바구니에서 ' + rm + '개를 하나씩 빼면 ' + ans + '개가 남아. 십은 그대로 둬!',
      hintSpeech: borrow
        ? '낱개를 다 빼면 10이 남아. 십을 몬스터볼 열 개로 풀어서 ' + (rm - ones) + '개를 빼 보자.'
        : '낱개 바구니에서 ' + rm + '개를 하나씩 빼 보자. 십은 그대로 두면 돼.',
      ws: {
        type: 'frame',
        frames: [cells(10, 'base'), cells(ones, 'base')],
        labels: ['십 바구니', '낱개 바구니'],
        interactive: 'remove',
        allowBreak: borrow,
        remove: { target: rm, done: 0 }
      }
    };
    p.hintSteps = function () {
      var q = [];
      var take = Math.min(rm, ones);
      var tick = function (mk) {
        var idx = -1;
        for (var c = 9; c >= 0; c--) { if (p.ws.frames[1][c] === 'base') { idx = c; break; } }
        if (idx < 0) return;
        p.ws.frames[1][idx] = null;
        p.ws.remove.done++;
        renderWorkspace(); refreshLiveBig();
        setReadout(mk ? mk() : '');
      };
      for (var i = 0; i < take; i++) {
        q.push(function () {
          tick(function () { return '낱개를 뺐어 · <b>' + p.ws.remove.done + '</b>/' + rm + '개'; });
        });
      }
      if (borrow) {
        q.push(function () {
          p.ws.frames[0] = emptyFrame();
          p.ws.frames[1] = cells(10, 'base');
          renderWorkspace(); refreshLiveBig();
          setReadout('<span class="ten-done">십을 몬스터볼 10개로 풀었어!</span>');
          beep(660, 0.16, 0.06);
        });
        for (var k = 0; k < rm - ones; k++) {
          q.push(function () {
            tick(function () { return '남은 <b>' + (total - p.ws.remove.done) + '</b>개 · ' + p.ws.remove.done + '/' + rm + '개 뺐어'; });
          });
        }
      }
      q.push(function () { setReadout(total + ' - ' + rm + ' = <b>' + ans + '</b>'); });
      return q;
    };
    return p;
  }

  function makeTeen() {
    var n = rnd(11, 19);
    var p = {
      stage: 2, kind: 'makeTeen', mode: 'build', answer: n,
      prompt: n + '을 만들어 보세요',
      speech: n + '을 만들어 보세요. 십은 이미 하나 있어.',
      equation: '',
      bubble: '이미 십이 하나 있어! 낱개 ' + (n - 10) + '개만 담으면 돼!',
      hint: '십 바구니는 가득 있어. 낱개 바구니에 ' + (n - 10) + '개를 담으면 ' + n + '이야.',
      hintSpeech: '십은 하나 있어. 낱개 바구니에 ' + (n - 10) + '개를 담아 보자.',
      ws: {
        type: 'frame',
        frames: [cells(10, 'base'), emptyFrame()],
        labels: ['십 바구니 (10)', '낱개 바구니'],
        interactive: 'add',
        needFill: false,
        limit: [10, n - 10]
      }
    };
    p.hintSteps = function () {
      var q = [];
      var need = n - 10;
      for (var k = 0; k < need; k++) {
        (function (idx) {
          q.push(function () {
            p.ws.frames[1][idx] = 'add';
            renderWorkspace(); popCell(1, idx);
            setReadout('10 + <b>' + (idx + 1) + '</b> = ' + (10 + idx + 1));
          });
        })(k);
      }
      return q;
    };
    return p;
  }

  /* Stage 3 */
  function makeMakeTwo() {
    var t = rnd(21, 99);
    var tens = Math.floor(t / 10);
    var ones = t % 10;
    var p = {
      stage: 3, kind: 'makeTwo', mode: 'build', answer: t,
      prompt: t + '을 만들어 보세요',
      speech: t + '을 만들어 보세요. 십 묶음과 낱개로 만들어 봐.',
      equation: '',
      bubble: '십 묶음 몇 개, 낱개 몇 개를 모아야 ' + t + '이 될까?',
      hint: '십 묶음 ' + tens + '개는 ' + (tens * 10) + ', 낱개 ' + ones + '개를 더하면 ' + t + '이야!',
      hintSpeech: '십 묶음 ' + tens + '개는 ' + (tens * 10) + '. 낱개 ' + ones + '개를 더하면 ' + t + '이란다.',
      ws: {
        type: 'bundle', mode: 'build',
        build: { tens: 0, ones: 0, target: t },
        interactive: 'build'
      }
    };
    p.hintSteps = function () {
      var q = [];
      for (var k = 0; k < tens; k++) {
        (function (idx) {
          q.push(function () {
            p.ws.build.tens = idx + 1;
            renderWorkspace();
            setReadout('십 <b>' + (idx + 1) + '</b>묶음 = ' + ((idx + 1) * 10) + '개');
          });
        })(k);
      }
      for (var o = 0; o < ones; o++) {
        (function (idx) {
          q.push(function () {
            p.ws.build.ones = idx + 1;
            renderWorkspace();
            setReadout((tens * 10) + ' + <b>' + (idx + 1) + '</b> = ' + (tens * 10 + idx + 1));
          });
        })(o);
      }
      q.push(function () { setReadout(t + ' 완성! <b>' + t + '</b>'); });
      return q;
    };
    return p;
  }

  function makeTwoAdd() {
    var aT = rnd(2, 7), aO = rnd(1, 8);
    var bT = rnd(1, 9 - aT), bO = rnd(1, 9 - aO);
    var a = aT * 10 + aO, b = bT * 10 + bO;
    var ans = a + b;
    var p = {
      stage: 3, kind: 'twoAdd', mode: 'choices', answer: ans,
      prompt: a + ' + ' + b + ' 는 얼마일까요?',
      speech: a + ' 더하기 ' + b + '는 얼마일까요? 십 묶음부터 세어 봐.',
      equation: eqHTML(a, '+', b, true),
      bubble: '십 묶음부터 세고, 낱개를 세어 보자!',
      hint: '십 묶음은 ' + (aT + bT) + '개니까 ' + ((aT + bT) * 10) + ', 낱개는 ' + (aO + bO) + '개!',
      hintSpeech: '십 묶음 ' + aT + '개와 ' + bT + '개를 모으면 ' + (aT + bT) + '묶음, ' + ((aT + bT) * 10) + '개야. 낱개는 ' + (aO + bO) + '개.',
      ws: {
        type: 'bundle', mode: 'add',
        tens: { a: aT, b: bT },
        ones: { a: aO, b: bO },
        interactive: 'none'
      }
    };
    p.hintSteps = function () {
      var q = [];
      var count = 0;
      $$('#workspace .bundle').forEach(function (el) {
        q.push(function () {
          el.classList.add('hl');
          count += 10;
          setReadout('십 <b>' + count + '</b>개');
        });
      });
      $$('#workspace .one').forEach(function (el) {
        q.push(function () {
          el.classList.add('hl');
          count += 1;
          setReadout('<b>' + count + '</b>개');
        });
      });
      q.push(function () { setReadout(a + ' + ' + b + ' = <b>' + ans + '</b>'); });
      return q;
    };
    return p;
  }

  function makeTwoSub() {
    var aT = rnd(3, 9), aO = rnd(2, 9);
    var bT = rnd(1, aT - 1), bO = rnd(1, aO);
    var a = aT * 10 + aO, b = bT * 10 + bO;
    var ans = a - b;
    var p = {
      stage: 3, kind: 'twoSub', mode: 'choices', answer: ans,
      prompt: a + ' - ' + b + ' 는 얼마일까요?',
      speech: a + ' 빼기 ' + b + '는 얼마일까요? 십은 십끼리, 낱개는 낱개끼리 빼 봐.',
      equation: '<span class="num a">' + a + '</span><span class="op">-</span><span class="num b">' + b + '</span><span class="op">=</span><span class="q" id="eq-q">?</span>',
      bubble: '십은 십끼리, 낱개는 낱개끼리 빼 보자!',
      hint: '십 묶음 ' + aT + '개에서 ' + bT + '개를 빼면 ' + (aT - bT) + '묶음(' + ((aT - bT) * 10) + '), 낱개 ' + aO + '개에서 ' + bO + '개를 빼면 ' + (aO - bO) + '개!',
      hintSpeech: '십 묶음 ' + aT + '개에서 ' + bT + '개를 빼고, 낱개 ' + aO + '개에서 ' + bO + '개를 빼 보자.',
      ws: {
        type: 'bundle', mode: 'sub',
        tens: { a: aT, b: bT },
        ones: { a: aO, b: bO },
        interactive: 'none'
      }
    };
    p.hintSteps = function () {
      var q = [];
      var count = 0;
      $$('#workspace .bundle').forEach(function (el) {
        if (el.classList.contains('dim')) return;
        q.push(function () { el.classList.add('hl'); count += 10; setReadout('남은 십 <b>' + count + '</b>개'); });
      });
      $$('#workspace .one').forEach(function (el) {
        if (el.classList.contains('dim')) return;
        q.push(function () { el.classList.add('hl'); count += 1; setReadout('<b>' + count + '</b>개'); });
      });
      q.push(function () { setReadout(a + ' - ' + b + ' = <b>' + ans + '</b>'); });
      return q;
    };
    return p;
  }

  function buildProblem(stage) {
    if (stage === 1) {
      return pick([makeCount, makeCount, makeMake, makeMake, makeSplit, makeCombine, makeSub1])();
    }
    if (stage === 2) {
      return pick([makeCarryAdd, makeCarryAdd, makeCarryAdd, makeTwoPlus, makeSub20, makeSub20, makeTeen])();
    }
    return pick([makeTwoAdd, makeTwoAdd, makeTwoSub, makeTwoSub, makeMakeTwo])();
  }

  /* ---------------- 작업 공간 그리기 ---------------- */
  function cellEl(f, i) {
    return $('#workspace .cell[data-frame="' + f + '"][data-idx="' + i + '"]');
  }
  function popCell(f, i) {
    var el = cellEl(f, i);
    if (!el) return;
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
  }
  function setReadout(html) {
    var el = $('#ws-readout');
    if (el) el.innerHTML = html;
  }

  function frameCount(p, f) {
    return p.ws.frames[f].filter(Boolean).length;
  }

  function renderFrame(p, f) {
    var ws = p.ws;
    var wrap = document.createElement('div');
    wrap.className = 'frame-wrap';
    if (ws.labels && ws.labels[f]) {
      var lab = document.createElement('span');
      lab.className = 'frame-label';
      lab.textContent = ws.labels[f];
      wrap.appendChild(lab);
    }
    var fr = document.createElement('div');
    fr.className = 'frame';
    fr.dataset.frame = String(f);
    var total = frameCount(p, f);
    if (ws.type === 'frame' && ws.interactive === 'add' && ws.needFill && total === 10) {
      fr.classList.add('done');
    }
    for (var i = 0; i < 10; i++) {
      var c = document.createElement('button');
      c.type = 'button';
      c.className = 'cell';
      c.dataset.frame = String(f);
      c.dataset.idx = String(i);
      c.setAttribute('data-testid', 'cell-' + f + '-' + i);
      var v = ws.frames[f][i];
      var tappable = ws.interactive !== 'none' && !session.solved
        && !(ws.interactive === 'remove' && v !== 'base');
      if (tappable) {
        c.classList.add('tap');
        c.setAttribute('aria-label', (f + 1) + '번 바구니 ' + (i + 1) + '칸');
      }
      if (v === 'ghost') {
        c.classList.add('ghost');
        c.innerHTML = '<span class="qmark">?</span>';
      } else if (v) {
        var b = document.createElement('span');
        b.className = 'berry' + (v === 'base' ? '' : ' ' + v);
        c.appendChild(b);
      }
      c.addEventListener('click', (function (ff, ii) { return function () { onCellTap(ff, ii); }; })(f, i));
      fr.appendChild(c);
    }
    wrap.appendChild(fr);
    return wrap;
  }

  function bundleEls(count, cls) {
    var out = [];
    for (var i = 0; i < count; i++) {
      var b = document.createElement('div');
      b.className = 'bundle' + (cls ? ' ' + cls : '');
      for (var k = 0; k < 10; k++) {
        var berry = document.createElement('span');
        berry.className = 'bberry';
        b.appendChild(berry);
      }
      var tie = document.createElement('span');
      tie.className = 'tie';
      b.appendChild(tie);
      out.push(b);
    }
    return out;
  }
  function oneEls(count, cls) {
    var out = [];
    for (var i = 0; i < count; i++) {
      var o = document.createElement('span');
      o.className = 'one' + (cls ? ' ' + cls : '');
      out.push(o);
    }
    return out;
  }

  function renderBundle(p) {
    var ws = p.ws;
    var area = document.createElement('div');
    area.className = 'bundle-area';

    var tensRow = document.createElement('div');
    tensRow.className = 'bundle-row';
    var label1 = document.createElement('span');
    label1.className = 'row-label';
    label1.textContent = '십 묶음 (10개씩)';
    tensRow.appendChild(label1);

    var onesRow = document.createElement('div');
    onesRow.className = 'bundle-row';
    var label2 = document.createElement('span');
    label2.className = 'row-label';
    label2.textContent = '낱개 (1개씩)';
    onesRow.appendChild(label2);

    if (ws.mode === 'add') {
      bundleEls(ws.tens.a, '').forEach(function (e) { tensRow.appendChild(e); });
      bundleEls(ws.tens.b, 'add').forEach(function (e) { tensRow.appendChild(e); });
      oneEls(ws.ones.a, '').forEach(function (e) { onesRow.appendChild(e); });
      oneEls(ws.ones.b, 'add').forEach(function (e) { onesRow.appendChild(e); });
    } else if (ws.mode === 'sub') {
      var tb = bundleEls(ws.tens.a, '');
      tb.forEach(function (e, i) { if (i >= ws.tens.a - ws.tens.b) e.classList.add('dim'); tensRow.appendChild(e); });
      var ob = oneEls(ws.ones.a, '');
      ob.forEach(function (e, i) { if (i >= ws.ones.a - ws.ones.b) e.classList.add('dim'); onesRow.appendChild(e); });
    } else {
      bundleEls(ws.build.tens, '').forEach(function (e) { tensRow.appendChild(e); });
      oneEls(ws.build.ones, '').forEach(function (e) { onesRow.appendChild(e); });
    }

    if (!tensRow.querySelector('.bundle')) {
      var e1 = document.createElement('span');
      e1.className = 'row-empty';
      e1.textContent = ws.mode === 'build' ? '아직 없어요 — ＋ 십 묶음을 눌러 보세요' : '없어요';
      tensRow.appendChild(e1);
    }
    if (!onesRow.querySelector('.one')) {
      var e2 = document.createElement('span');
      e2.className = 'row-empty';
      e2.textContent = ws.mode === 'build' ? '아직 없어요 — ＋ 낱개를 눌러 보세요' : '없어요';
      onesRow.appendChild(e2);
    }

    area.appendChild(tensRow);
    area.appendChild(onesRow);

    if (ws.interactive === 'build') {
      var count = document.createElement('div');
      count.className = 'build-count';
      count.innerHTML = '십 <b>' + ws.build.tens + '</b>묶음 + 낱개 <b>' + ws.build.ones + '</b>개 = <b id="live-num">' + (ws.build.tens * 10 + ws.build.ones) + '</b>';
      area.appendChild(count);
      var tools = document.createElement('div');
      tools.className = 'ws-tools big';
      tools.innerHTML =
        '<button type="button" class="plus" data-build="ten+">＋ 십 묶음 (10)</button>' +
        '<button type="button" data-build="one+">＋ 낱개 (1)</button>' +
        '<button type="button" data-tool="undo">↩️ 되돌리기</button>' +
        '<button type="button" data-build="ten-">－ 십 묶음</button>' +
        '<button type="button" data-build="one-">－ 낱개</button>' +
        '<button type="button" data-tool="reset">🔄 처음으로</button>';
      area.appendChild(tools);
    }
    return area;
  }

  function renderWorkspace() {
    var p = session && session.p;
    if (!p) return;
    var box = $('#workspace');
    box.innerHTML = '';
    box.dataset.ball = BALL_BY_STAGE[p.stage] || 'poke';
    if (p.ws.type === 'frame') {
      for (var f = 0; f < p.ws.frames.length; f++) box.appendChild(renderFrame(p, f));
      if (p.ws.interactive === 'add' || p.ws.interactive === 'remove') {
        var tools = document.createElement('div');
        tools.className = 'ws-tools';
        var html = '';
        if (p.ws.allowBreak) html += '<button type="button" data-tool="break" id="btn-break">🔟 십을 낱개로 풀기</button>';
        html += '<button type="button" data-tool="undo">↩️ 하나 되돌리기</button>';
        html += '<button type="button" data-tool="reset">🔄 처음으로</button>';
        tools.innerHTML = html;
        box.appendChild(tools);
        if (session.solved) {
          $$('#workspace .ws-tools button').forEach(function (b) { b.disabled = true; });
        }
        $$('#workspace .ws-tools button').forEach(function (b) {
          b.addEventListener('click', function () {
            if (b.dataset.tool === 'reset') resetWorkspace();
            else if (b.dataset.tool === 'undo') undo();
            else breakTen();
          });
        });
      }
    } else {
      box.appendChild(renderBundle(p));
      $$('#workspace [data-build]').forEach(function (b) {
        b.addEventListener('click', function () { buildAdjust(b.dataset.build); });
      });
      $$('#workspace .ws-tools [data-tool]').forEach(function (b) {
        b.addEventListener('click', function () {
          if (b.dataset.tool === 'reset') resetWorkspace();
          else undo();
        });
      });
      if (session.solved) {
        $$('#workspace .ws-tools button').forEach(function (b) { b.disabled = true; });
      }
    }
    updateReadout();
  }

  function updateReadout() {
    var p = session && session.p;
    if (!p) return;
    if (p.ws.type === 'frame' && p.ws.interactive === 'none') { setReadout(''); return; }
    if (p.ws.type === 'frame') {
      if (p.ws.remove) {
        var rem = p.ws.remove;
        var leftToGo = Math.max(0, rem.target - rem.done);
        var rmsg;
        if (leftToGo > 0) {
          rmsg = '빼기 <b>' + rem.target + '</b>개 중 ' + rem.done + '개 뺐어 · <b>' + leftToGo + '</b>개 더!';
          if (p.ws.allowBreak && frameCount(p, 1) === 0 && frameCount(p, 0) > 0) {
            rmsg += ' <span class="ten-done">→ 이제 십을 풀어 보자</span>';
          }
        } else {
          rmsg = '<span class="ten-done">✅ ' + rem.target + '개 다 뺐어! 남은 수를 세고 확인을 누르자</span>';
        }
        setReadout(rmsg);
        return;
      }
      var f0 = frameCount(p, 0);
      var f1 = p.ws.frames.length > 1 ? frameCount(p, 1) : 0;
      var total = f0 + f1;
      var html;
      if (p.ws.frames.length > 1) {
        html = '첫째 <b>' + f0 + '</b> · 둘째 <b>' + f1 + '</b> → 모두 <b>' + total + '</b>개';
        if (f0 === 10 && p.ws.interactive === 'add') html = '<span class="ten-done">✅ 10 완성!</span> ' + html;
      } else {
        html = '지금 <b>' + total + '</b>개';
        if (p.kind === 'make') html += ' / 목표 ' + p.answer + '개';
      }
      setReadout(html);
    } else if (p.ws.mode === 'add') {
      var t = p.ws.tens.a + p.ws.tens.b, o = p.ws.ones.a + p.ws.ones.b;
      setReadout('십 ' + t + '묶음(' + (t * 10) + ') + 낱개 ' + o + '개');
    } else if (p.ws.mode === 'sub') {
      var t2 = p.ws.tens.a - p.ws.tens.b, o2 = p.ws.ones.a - p.ws.ones.b;
      setReadout('남은 십 ' + t2 + '묶음(' + (t2 * 10) + ') + 낱개 ' + o2 + '개');
    } else if (p.ws.mode === 'build') {
      var val = p.ws.build.tens * 10 + p.ws.build.ones;
      var left = p.answer - val;
      if (left === 0) setReadout('목표 ' + p.answer + ' 완성! 확인을 눌러 봐 🎉');
      else if (left > 0) setReadout('목표 ' + p.answer + '까지 <b>' + left + '</b>개 더!');
      else setReadout('목표보다 <b>' + (-left) + '</b>개 많아요. 하나씩 빼 볼까?');
      var live = $('#live-num');
      if (live) live.textContent = String(val);
    }
  }

  function renderAnswers() {
    var p = session.p;
    var box = $('#answers');
    box.innerHTML = '';
    var cap = document.createElement('p');
    cap.className = 'answer-cap';
    cap.textContent = p.mode === 'choices' ? '정답을 골라 보세요!'
      : (p.ws.remove ? '남은 수를 확인해 보세요!' : '만든 수를 확인해 보세요!');
    box.appendChild(cap);
    if (p.mode === 'choices') {
      choicesFor(p.answer).forEach(function (v) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'tile';
        b.textContent = String(v);
        b.setAttribute('data-testid', 'tile-' + v);
        b.addEventListener('click', function () { submitChoice(v, b); });
        box.appendChild(b);
      });
    } else {
      var live = document.createElement('div');
      live.className = 'live-answer';
      live.innerHTML = '<small>' + (p.ws.remove ? '남은 수' : '지금 만든 수') + '</small><b id="live-big">0</b>';
      box.appendChild(live);
      var val = p.ws.type === 'bundle'
        ? p.ws.build.tens * 10 + p.ws.build.ones
        : frameCount(p, 0) + (p.ws.frames.length > 1 ? frameCount(p, 1) : 0);
      $('#live-big').textContent = String(val);
    }
    $('#btn-check').hidden = p.mode !== 'build';
    $('#btn-next').hidden = true;
  }

  function refreshLiveBig() {
    var el = $('#live-big');
    if (!el) return;
    var p = session.p;
    var v = p.ws.type === 'bundle'
      ? p.ws.build.tens * 10 + p.ws.build.ones
      : frameCount(p, 0) + (p.ws.frames.length > 1 ? frameCount(p, 1) : 0);
    el.textContent = String(v);
  }

  /* ---------------- 조작 ---------------- */
  function pushHistory() {
    var p = session && session.p;
    if (!p) return;
    if (!p.history) p.history = [];
    var snap = { frames: null, build: null, removed: null };
    if (p.ws.type === 'frame') snap.frames = p.ws.frames.map(function (fr) { return fr.slice(); });
    if (p.ws.build) snap.build = { tens: p.ws.build.tens, ones: p.ws.build.ones };
    if (p.ws.remove) snap.removed = p.ws.remove.done;
    p.history.push(snap);
    if (p.history.length > 40) p.history.shift();
  }

  function undo() {
    var p = session && session.p;
    if (!p || session.solved) return;
    if (!p.history || !p.history.length) { bubble('되돌릴 게 없어!'); return; }
    var snap = p.history.pop();
    if (snap.frames) p.ws.frames = snap.frames.map(function (fr) { return fr.slice(); });
    if (snap.build && p.ws.build) { p.ws.build.tens = snap.build.tens; p.ws.build.ones = snap.build.ones; }
    if (p.ws.remove && snap.removed != null) p.ws.remove.done = snap.removed;
    renderWorkspace(); refreshLiveBig();
    bubble('한 번 되돌렸어!');
    beep(520, 0.08, 0.04);
  }

  function wiggleFrame(idx) {
    var fr = $('#workspace .frame[data-frame="' + idx + '"]');
    if (!fr) return;
    fr.classList.remove('wiggle');
    void fr.offsetWidth;
    fr.classList.add('wiggle');
  }

  function pulseCheck() {
    var b = $('#btn-check');
    if (!b) return;
    b.classList.remove('pulse');
    void b.offsetWidth;
    b.classList.add('pulse');
  }

  function onCellTap(f, i) {
    var p = session && session.p;
    if (!p || session.solved || p.ws.type !== 'frame') return;
    if (p.ws.interactive === 'add') addTap(f, i);
    else if (p.ws.interactive === 'remove') removeTap(f, i);
  }

  function addTap(f, i) {
    var p = session.p, ws = p.ws;
    var v = ws.frames[f][i];
    if (v === 'add') {
      pushHistory();
      ws.frames[f][i] = null;
      renderWorkspace(); refreshLiveBig();
      beep(420, 0.08, 0.04);
      return;
    }
    if (v) {
      bubble('이미 있는 몬스터볼은 그대로 둬! 빈 칸을 눌러 보자.');
      return;
    }
    if (ws.needFill && f === 1 && frameCount(p, 0) < 10) {
      bubble('먼저 첫째 바구니를 10으로 가득 채워 보자!');
      wiggleFrame(0);
      return;
    }
    if (ws.limit && ws.limit[f] != null && frameCount(p, f) >= ws.limit[f]) {
      bubble('필요한 만큼 다 담았어! 확인! 을 눌러 보자.');
      pulseCheck();
      return;
    }
    pushHistory();
    ws.frames[f][i] = 'add';
    renderWorkspace(); popCell(f, i); refreshLiveBig();
    beep(700, 0.08, 0.04);
  }

  function removeTap(f, i) {
    var p = session.p, ws = p.ws;
    var rem = ws.remove || { target: 0, done: 0 };
    if (f === 0) {
      if (ws.allowBreak) {
        if (frameCount(p, 1) > 0) {
          bubble('낱개 몬스터볼 ' + frameCount(p, 1) + '개를 먼저 다 빼 보자! 그다음 십을 풀 수 있어.');
          wiggleFrame(1);
          return;
        }
        breakTen();
        return;
      }
      bubble('이번엔 십은 그대로 두면 돼! 낱개 바구니에서 ' + rem.target + '개만 빼면 돼.');
      wiggleFrame(1);
      return;
    }
    if (ws.frames[f][i] !== 'base') return;
    if (rem.done >= rem.target) {
      bubble('이미 ' + rem.target + '개 다 뺐어! 확인! 을 눌러 보자.');
      pulseCheck();
      beep(300, 0.1, 0.04);
      return;
    }
    pushHistory();
    ws.frames[f][i] = null;
    rem.done++;
    renderWorkspace(); refreshLiveBig();
    beep(420, 0.08, 0.04);
    var left = rem.target - rem.done;
    if (left <= 0) {
      bubble('다 뺐어! 남은 몬스터볼을 세어 보고 확인! 을 눌러 보자 🎉');
      beep(760, 0.12, 0.05);
    } else if (ws.allowBreak && frameCount(p, 1) === 0 && frameCount(p, 0) > 0) {
      bubble(rem.done + '개 뺐어! ' + left + '개 더 빼려면 십을 몬스터볼 10개로 풀어 보자.');
    } else {
      bubble(left + '개 더 빼자! (' + rem.done + '/' + rem.target + ')');
    }
  }

  function breakTen() {
    var p = session && session.p;
    if (!p || p.ws.type !== 'frame' || !p.ws.allowBreak || session.solved) return;
    if (frameCount(p, 1) > 0) {
      bubble('낱개를 먼저 다 빼고, 그다음 십을 풀어 보자!');
      wiggleFrame(1);
      return;
    }
    if (frameCount(p, 0) === 0) { bubble('풀 십이 없어!'); return; }
    pushHistory();
    p.ws.frames[0] = emptyFrame();
    p.ws.frames[1] = cells(10, 'base');
    renderWorkspace(); refreshLiveBig();
    var left = p.ws.remove ? Math.max(0, p.ws.remove.target - p.ws.remove.done) : 0;
    bubble('십을 몬스터볼 10개로 풀었어!' + (left > 0 ? ' 이제 ' + left + '개 더 빼자.' : ''));
    beep(560, 0.16, 0.06);
  }

  function resetWorkspace() {
    var p = session && session.p;
    if (!p || session.solved) return;
    if (p.ws.type === 'frame') {
      p.ws.frames = p.initialFrames.map(function (fr) { return fr.slice(); });
    } else if (p.ws.type === 'bundle' && p.ws.mode === 'build') {
      p.ws.build.tens = 0;
      p.ws.build.ones = 0;
    }
    if (p.ws.remove) p.ws.remove.done = 0;
    p.history = [];
    renderWorkspace(); refreshLiveBig();
    bubble('처음부터 다시 해 보자!');
    beep(500, 0.1, 0.04);
  }

  function buildAdjust(kind) {
    var p = session && session.p;
    if (!p || !p.ws.build || session.solved) return;
    var b = p.ws.build;
    var nt = b.tens, no = b.ones;
    if (kind === 'ten+' && nt < 9) nt++;
    else if (kind === 'ten-' && nt > 0) nt--;
    else if (kind === 'one+' && no < 9) no++;
    else if (kind === 'one-' && no > 0) no--;
    if (nt === b.tens && no === b.ones) return;
    pushHistory();
    b.tens = nt;
    b.ones = no;
    renderWorkspace(); refreshLiveBig();
    beep(660, 0.07, 0.04);
  }

  /* ---------------- 정답 처리 ---------------- */
  var PRAISE = [
    '정말 잘했어!', '딱 맞았어!', '우와, 천재인데?', '멋져! 또 해 보자!', '역시 우리 친구야!'
  ];
  var RETRY = [
    '아깝다! 하나씩 다시 세어 볼까?', '괜찮아, 다시 해 보자!', '조금만 다시 생각해 보자!'
  ];

  function currentValue() {
    var p = session.p;
    if (p.ws.type === 'bundle' && p.ws.mode === 'build') return p.ws.build.tens * 10 + p.ws.build.ones;
    return frameCount(p, 0) + (p.ws.frames.length > 1 ? frameCount(p, 1) : 0);
  }

  function submitChoice(v, btn) {
    var p = session && session.p;
    if (!p || session.solved) return;
    recordAttempt();
    if (v === p.answer) {
      btn.classList.add('right');
      markCorrect();
    } else {
      btn.classList.add('wrong');
      btn.disabled = true;
      markWrong(btn);
    }
  }

  function recordAttempt() {
    var p = session && session.p;
    if (!p) return;
    todayData().attempts++;
    cur().stages[p.stage].attempts++;
    save();
  }

  function checkBuild() {
    var p = session && session.p;
    if (!p || session.solved) return;
    recordAttempt();
    if (currentValue() === p.answer) markCorrect();
    else markWrong();
  }

  function markWrong(btn) {
    if (!session || session.solved) return;
    session.wrong++;
    beep(220, 0.16, 0.05);
    var ws = $('#workspace');
    ws.classList.remove('wiggle');
    void ws.offsetWidth;
    if (session.wrong >= 2 && !session.hinted) {
      bubble('힌트를 보면서 같이 해 보자!');
      setTimeout(runHint, 380);
    } else {
      bubble(pick(RETRY), true);
    }
    if (btn) {
      setTimeout(function () { btn.classList.remove('wrong'); btn.disabled = false; }, 620);
    }
  }

  function markCorrect() {
    var p = session.p;
    if (session.solved) return;
    session.solved = true;
    var day = todayData();
    var st = cur().stages[p.stage];
    st.solved++; st.correct++;
    day.solved++; day.correct++;
    save();
    renderDots($('#play-dots'));
    renderToday();
    refreshLiveBig();
    $$('#workspace .ws-tools button').forEach(function (b) { b.disabled = true; });

    var q = $('#eq-q');
    if (q) { q.textContent = String(p.answer); q.classList.add('done'); }

    bubble(pick(PRAISE) + ' ' + teacherById(cur().teacher).name + ' 선생님도 기뻐!');
    beep(880, 0.12, 0.06);
    setTimeout(function () { beep(1180, 0.16, 0.06); }, 130);

    $('#btn-check').hidden = true;
    $('#btn-next').hidden = false;
    $$('#answers .tile').forEach(function (t) { t.disabled = true; });

    if (day.solved >= GOAL && cur().stamps.indexOf(dateKey()) < 0) {
      cur().stamps.push(dateKey());
      save();
      renderToday();
      setTimeout(showStamp, 900);
    }
  }

  /* ---------------- 문제 흐름 ---------------- */
  var session = null;
  var timers = [];
  function clearTimers() {
    timers.forEach(function (t) { clearTimeout(t); clearInterval(t); });
    timers = [];
  }

  function startStage(stage, forced) {
    clearTimers();
    session = { stage: stage, p: null, wrong: 0, solved: false, hinted: false };
    showScreen('play');
    nextProblem(forced);
  }

  function nextProblem(forced) {
    clearTimers();
    var stage = session ? session.stage : 1;
    session = session || { stage: stage };
    var p = forced || buildProblem(stage);
    p.initialFrames = p.ws.type === 'frame' ? p.ws.frames.map(function (f) { return f.slice(); }) : null;
    session.stage = p.stage;
    session.p = p;
    p.history = [];
    session.wrong = 0;
    session.solved = false;
    session.hinted = false;

    var prof = cur();
    var t = teacherById(prof.teacher);
    $('#stage-chip').textContent = STAGES[p.stage].name + ' · ' + STAGES[p.stage].title;
    var img = $('#teacher-img');
    img.src = ART(prof.teacher);
    img.alt = t.name + ' 선생님';
    $('#prompt').textContent = p.prompt;
    $('#equation').innerHTML = p.equation || '';
    renderDots($('#play-dots'));

    renderWorkspace();
    renderAnswers();
    bubble(p.bubble || '같이 해 보자!');
    if (prof.autoRead) speak(p.speech || p.prompt);
  }

  function runHint() {
    var p = session && session.p;
    if (!p || session.solved) return;
    session.hinted = true;
    bubble(p.hint, true);
    speak(p.hintSpeech || p.hint);
    clearTimers();
    var steps = p.hintSteps ? p.hintSteps() : [];
    var i = 0;
    if (!steps.length) return;
    var tick = function () {
      if (i >= steps.length) return;
      try { steps[i](); } catch (e) { /* 애니메ーション 중 오류 무시 */ }
      i++;
      if (i < steps.length) timers.push(setTimeout(tick, 360));
    };
    timers.push(setTimeout(tick, 320));
  }

  /* ---------------- 도장 ---------------- */
  function showStamp() {
    var day = todayData();
    var acc = day.attempts ? Math.round((day.correct / day.attempts) * 100) : 100;
    $('#stamp-sub').textContent = '오늘 ' + Math.min(day.solved, 99) + '문제 완료 · 정답률 ' + acc + '%';
    $('#modal-stamp').hidden = false;
    confetti();
    speak('도장 쾅! 오늘의 산수 수업 끝! 아빠에게 코인 육십 개를 받으세요!');
    beep(920, 0.14, 0.07);
  }
  function confetti() {
    var box = $('#confetti');
    box.innerHTML = '';
    var colors = ['#f0a92c', '#e0563e', '#4f8f5f', '#4b9ec2', '#a98ce0'];
    for (var i = 0; i < 26; i++) {
      var s = document.createElement('i');
      s.style.left = (Math.random() * 100) + '%';
      s.style.background = pick(colors);
      s.style.animationDuration = (1.6 + Math.random() * 1.4) + 's';
      s.style.animationDelay = (Math.random() * 0.6) + 's';
      box.appendChild(s);
    }
  }

  /* ---------------- PIN / 아빠 관리 ---------------- */
  var pinBuf = '';
  function openPin() {
    pinBuf = '';
    renderPinDots();
    $('#pin-msg').textContent = '';
    $('#modal-pin').hidden = false;
  }
  function renderPinDots() {
    var box = $('#pin-dots');
    box.innerHTML = '';
    for (var i = 0; i < 4; i++) {
      var d = document.createElement('i');
      if (i < pinBuf.length) d.className = 'on';
      box.appendChild(d);
    }
  }
  function pinInput(k) {
    if (k === 'del') { pinBuf = pinBuf.slice(0, -1); renderPinDots(); return; }
    if (k === 'cancel') { $('#modal-pin').hidden = true; return; }
    if (pinBuf.length >= 4) return;
    pinBuf += k;
    renderPinDots();
    beep(600 + pinBuf.length * 60, 0.06, 0.04);
    if (pinBuf.length === 4) {
      if (pinBuf === PIN) {
        $('#modal-pin').hidden = true;
        openAdmin();
      } else {
        $('#pin-msg').textContent = '❌ PIN이 맞지 않습니다';
        var pd = $('#pin-dots');
        pd.classList.remove('wiggle');
        void pd.offsetWidth;
        pd.classList.add('wiggle');
        beep(220, 0.2, 0.05);
        setTimeout(function () { pinBuf = ''; renderPinDots(); }, 600);
      }
    }
  }

  function accuracy(st) {
    return st.attempts ? Math.round((st.correct / st.attempts) * 100) : 0;
  }

  function renderAdmin() {
    var box = $('#admin-body');
    box.innerHTML = '';
    PROFILES.forEach(function (pf) {
      var p = state.profiles[pf.id];
      var st1 = p.stages[1], st2 = p.stages[2], st3 = p.stages[3];
      var day = p.days[dateKey()] || { solved: 0, attempts: 0, correct: 0 };
      var card = document.createElement('div');
      card.className = 'admin-card';
      card.setAttribute('data-testid', 'admin-' + pf.id);
      card.innerHTML =
        '<h3><span class="who">' + pf.ico + ' ' + pf.name + '</span><span class="tea">' + teacherById(p.teacher).name + ' 선생님</span></h3>' +
        '<div class="admin-stats">' +
          '<div>오늘 <b>' + day.solved + '</b>문제 · 정답률 <b>' + accuracy(day) + '%</b></div>' +
          '<div>도장 <b>' + p.stamps.length + '</b>개</div>' +
        '</div>' +
        '<div class="admin-stages">' +
          '<span>1단계<b>' + st1.solved + '문제</b>' + accuracy(st1) + '%</span>' +
          '<span>2단계<b>' + st2.solved + '문제</b>' + accuracy(st2) + '%</span>' +
          '<span>3단계<b>' + st3.solved + '문제</b>' + accuracy(st3) + '%</span>' +
        '</div>' +
        '<div class="admin-acts">' +
          '<button type="button" data-act="stage" data-profile="' + pf.id + '" data-stage="1">1단계 초기화</button>' +
          '<button type="button" data-act="stage" data-profile="' + pf.id + '" data-stage="2">2단계 초기화</button>' +
          '<button type="button" data-act="stage" data-profile="' + pf.id + '" data-stage="3">3단계 초기화</button>' +
          '<button type="button" data-act="stamps" data-profile="' + pf.id + '">도장 초기화</button>' +
          '<button type="button" class="danger" data-act="all" data-profile="' + pf.id + '">전체 초기화</button>' +
        '</div>';
      box.appendChild(card);
    });
    var note = document.createElement('p');
    note.className = 'admin-note';
    note.textContent = '하루 10문제를 마치면 도장이 하나 찍히고, 아이가 아빠에게 60코인을 받을 수 있어요.';
    box.appendChild(note);

    $$('#admin-body [data-act]').forEach(function (b) {
      b.addEventListener('click', function () {
        var act = b.dataset.act, pid = b.dataset.profile;
        var nm = PROFILES.filter(function (p) { return p.id === pid; })[0].name;
        if (act === 'stage') {
          var sid = Number(b.dataset.stage);
          askConfirm(nm + '의 ' + sid + '단계 기록을 지울까요?', function () {
            state.profiles[pid].stages[sid] = blankStage();
            save(); renderAdmin(); renderHome(); toast('지웠어요');
          });
        } else if (act === 'stamps') {
          askConfirm(nm + '의 도장 ' + state.profiles[pid].stamps.length + '개를 모두 지울까요?', function () {
            state.profiles[pid].stamps = [];
            save(); renderAdmin(); renderHome(); toast('도장을 지웠어요');
          });
        } else {
          askConfirm(nm + '의 진도·도장을 전부 지울까요? (되돌릴 수 없어요)', function () {
            state.profiles[pid] = blankProfile();
            save(); renderAdmin(); renderHome(); toast(nm + ' 기록을 전부 지웠어요');
          });
        }
      });
    });
  }

  function openAdmin() {
    renderAdmin();
    $('#modal-admin').hidden = false;
  }

  var confirmCb = null;
  function askConfirm(text, cb) {
    $('#confirm-text').textContent = text;
    confirmCb = cb;
    $('#modal-confirm').hidden = false;
  }

  /* ---------------- 이벤트 ---------------- */
  function bind() {
    $('#btn-settings').addEventListener('click', openPin);
    $('#btn-settings2').addEventListener('click', openPin);
    $('#btn-pin-close').addEventListener('click', function () { $('#modal-pin').hidden = true; });
    $('#btn-admin-close').addEventListener('click', function () { $('#modal-admin').hidden = true; });
    $('#btn-stamp-ok').addEventListener('click', function () {
      $('#modal-stamp').hidden = true;
      if (session) nextProblem();
    });
    $('#btn-confirm-no').addEventListener('click', function () {
      $('#modal-confirm').hidden = true;
      confirmCb = null;
    });
    $('#btn-confirm-yes').addEventListener('click', function () {
      var cb = confirmCb;
      $('#modal-confirm').hidden = true;
      confirmCb = null;
      if (cb) cb();
    });

    var pad = $('#pin-pad');
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'cancel'].forEach(function (k) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = k === 'del' ? '⌫' : k === 'cancel' ? '취소' : k;
      b.dataset.key = k;
      b.setAttribute('data-testid', 'pin-' + k);
      if (k === 'cancel') b.style.fontSize = '15px';
      b.addEventListener('click', function () { pinInput(k); });
      pad.appendChild(b);
    });

    $('#btn-back').addEventListener('click', function () {
      clearTimers();
      if (window.speechSynthesis) { try { window.speechSynthesis.cancel(); } catch (e) { } }
      renderHome();
      showScreen('home');
    });
    $('#btn-next').addEventListener('click', function () { goNext(); });
    $('#btn-check').addEventListener('click', checkBuild);
    $('#btn-hint').addEventListener('click', runHint);
    $('#btn-speak').addEventListener('click', function () {
      if (session && session.p) speak(session.p.speech || session.p.prompt);
    });
    $('#btn-autoread').addEventListener('click', function () {
      cur().autoRead = !cur().autoRead;
      save();
      $('#btn-autoread').setAttribute('aria-checked', String(!!cur().autoRead));
      if (cur().autoRead) speak('이제 문제를 소리로 읽어 줄게!');
    });
  }

  function goNext() {
    if (!session) return;
    nextProblem();
    window.scrollTo(0, 0);
  }

  /* ---------------- 시작 ---------------- */
  function boot() {
    bind();
    renderHome();
    if ('serviceWorker' in navigator) {
      // 네트워크 직통 갱신: sw.js 는 HTTP 캐시에서 읽지 않고(updateViaCache: 'none'), 열 때마다 새 버전을 확인한다.
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (reg) {
          try { reg.update(); } catch (e) {}
          setInterval(function () { try { reg.update(); } catch (e) {} }, 30 * 60 * 1000);
          document.addEventListener('visibilitychange', function () {
            if (document.visibilityState === 'visible') { try { reg.update(); } catch (e) {} }
          });
        }).catch(function () { /* 오프라인 캐시 미지원 */ });
      });
    }
  }

  /* 테스트/디버그용 (선생님·부모 확인용) */
  window.PKMath = {
    getState: function () { return state; },
    getSession: function () { return session; },
    home: function () { renderHome(); showScreen('home'); },
    play: function (stage, forced) { startStage(stage, forced); },
    demo: function (name) {
      var map = {
        add87: function () { return makeCarryAdd(8, 7); },
        sub135: function () { return makeSub20(13, 5); },
        sub185: function () { return makeSub20(18, 5); },
        sub188: function () { return makeSub20(18, 8); },
        sub112: function () { return makeSub20(11, 9); },
        sub209: function () { return makeSub20(20 - 1, 9); },
        make7: function () { return makeMake(7); },
        count: function () { return makeCount(); },
        split: function () { return makeSplit(); },
        combine: function () { return makeCombine(); },
        sub1: function () { return makeSub1(); },
        make35: function () { return makeMakeTwo(); },
        twoadd: function () { return makeTwoAdd(); },
        twosub: function () { return makeTwoSub(); },
        teen: function () { return makeTeen(); },
        twoplus: function () { return makeTwoPlus(); }
      };
      var f = map[name];
      if (!f) return null;
      var p = f();
      startStage(p.stage, p);
      return p;
    },
    hint: runHint
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
