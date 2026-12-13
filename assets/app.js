/* ==========================================================================
   Интерактивный модуль 1. Движок.
   Зависимости: assets/data.js (window.COURSE). Фреймворков нет.
   Прогресс: localStorage, экспорт в JSON, печать портфолио в PDF.
   ========================================================================== */

(function () {
  'use strict';

  var D = window.COURSE;
  var KEY = 'spn.module1.v2';
  var MAX = 5;

  /* ----------------------------- утилиты ----------------------------- */

  function $(sel, root) { return (root || document).querySelector(sel); }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function num(n) {
    var r = Math.round(n * 100) / 100;
    return String(r).replace('.', ',');
  }

  function norm(s) {
    return String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
  }

  function hasKw(text, kws) {
    var t = norm(text);
    for (var i = 0; i < kws.length; i++) {
      if (t.indexOf(norm(kws[i])) !== -1) return kws[i];
    }
    return null;
  }

  function shuffle(ids) {
    var a = ids.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* ----------------------------- состояние ----------------------------- */

  function fresh() {
    return {
      screen: 'home',
      startedAt: null,
      finishedAt: null,
      selected: null,
      mini: null,
      lectureStep: 0,
      t1: { order: null, placed: {}, checked: false, correct: 0, best: 0, attempts: 0 },
      t2: { answers: {}, checked: false, correct: 0, best: 0, attempts: 0 },
      debate: { position: null, args: [], counter: false, conclusion: '', res: null, best: 0 },
      handout: { values: {}, checked: false, matched: 0 },
      quiz: { answers: {}, checked: false, correct: 0, best: 0, attempts: 0 }
    };
  }

  function load() {
    var base = fresh();
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return base;
      var s = JSON.parse(raw);
      if (!s || typeof s !== 'object') return base;
      // мягкое слияние: недостающие ветки берём из fresh()
      Object.keys(base).forEach(function (k) {
        if (s[k] === undefined) s[k] = base[k];
        else if (base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) {
          Object.keys(base[k]).forEach(function (kk) {
            if (s[k][kk] === undefined) s[k][kk] = base[k][kk];
          });
        }
      });
      return s;
    } catch (e) { return base; }
  }

  var state = load();

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* приватный режим */ }
  }

  /* ----------------------------- расчёты ----------------------------- */

  function total() {
    var w = D.meta.weights;
    return state.t1.best * w.t1 + state.t2.best * w.t2 + state.debate.best * w.case + state.quiz.best * w.quiz;
  }

  var STEPS = [
    { id: 'home', label: 'Старт' },
    { id: 'intro', label: 'Вход' },
    { id: 'lecture', label: 'Лекция' },
    { id: 't1', label: 'Тренажёр 1' },
    { id: 't2', label: 'Тренажёр 2' },
    { id: 'case', label: 'Кейс' },
    { id: 'handout', label: 'Раздатка' },
    { id: 'quiz', label: 'Квиз' },
    { id: 'result', label: 'Итог' }
  ];

  function isDone(id) {
    switch (id) {
      case 'home': return true;
      case 'intro': return !!state.startedAt;
      case 'lecture': return state.lectureStep >= 5;
      case 't1': return state.t1.best >= 0.99;
      case 't2': return state.t2.best >= 0.99;
      case 'case': return state.debate.best >= 0.5;
      case 'handout': return state.handout.checked && state.handout.matched >= 6;
      case 'quiz': return state.quiz.checked;
      case 'result': return false;
      default: return false;
    }
  }

  function progress() {
    var tracked = STEPS.filter(function (s) { return s.id !== 'home' && s.id !== 'result'; });
    var n = 0;
    tracked.forEach(function (s) { if (isDone(s.id)) n++; });
    return n / tracked.length;
  }

  function nextStep() {
    if (!state.startedAt) return 'intro';
    if (state.lectureStep < 5) return 'lecture';
    if (state.t1.best < 0.99) return 't1';
    if (state.t2.best < 0.99) return 't2';
    if (state.debate.best < 0.5) return 'case';
    if (!state.handout.checked) return 'handout';
    if (!state.quiz.checked) return 'quiz';
    return 'result';
  }

  /* ----------------------------- каркас ----------------------------- */

  function rail() {
    return STEPS.map(function (s) {
      var st = s.id === state.screen ? 'current' : (isDone(s.id) ? 'done' : 'todo');
      return '<button data-act="go" data-to="' + s.id + '" data-state="' + st + '"' +
        (s.id === state.screen ? ' aria-current="step"' : '') + '>' +
        '<span class="dot"></span>' + esc(s.label) + '</button>';
    }).join('');
  }

  function shell(body) {
    var t = total();
    return '<header class="top">' +
      '<div class="brand"><span class="kicker">СГУ · магистратура · 2 семестр</span>' +
      '<h1>Современные проблемы науки <i>(о языке)</i></h1></div>' +
      '<div class="hud"><div class="score"><b>' + num(t) + '</b> / ' + MAX + ' баллов</div>' +
      '<div class="track"><i style="width:' + (t / MAX * 100) + '%"></i></div></div>' +
      '</header>' +
      '<nav class="rail" aria-label="Шаги модуля">' + rail() + '</nav>' +
      '<main id="screen">' + body + '</main>' +
      '<footer class="foot">' +
      '<span>Пилот модуля 1 из 6 · «Современные проблемы науки (о языке)»</span>' +
      '<span>прогресс хранится в этом браузере</span>' +
      '<button class="link" data-act="reset">сбросить прогресс</button>' +
      '</footer>';
  }

  function render(opts) {
    var scroll = opts && opts.scroll;
    if (!SCREENS[state.screen]) state.screen = 'home';
    document.getElementById('app').innerHTML = shell(SCREENS[state.screen]());
    save();
    if (scroll) window.scrollTo(0, 0);
  }

  function head(eyebrow, title, lead) {
    return '<div class="screen-head">' +
      '<p class="eyebrow">' + esc(eyebrow) + '</p>' +
      '<h2 class="h">' + esc(title) + '</h2>' +
      (lead ? '<p class="lead">' + esc(lead) + '</p>' : '') +
      '</div>';
  }

  /* ----------------------------- экраны ----------------------------- */

  var SCREENS = {};

  /* --- старт --- */
  SCREENS.home = function () {
    var p = Math.round(progress() * 100);
    var tiles = [
      ['Микро-лекция', '5 тезисов с цитатами первоисточников и пояснением «зачем это».'],
      ['Два тренажёра', 'Собрать парадигмы из карточек и рассортировать «стимул / парадигма».'],
      ['Кейс-дебаты', 'Позиция → три аргумента → контраргумент → собственный вывод.'],
      ['Квиз и разборы', '8 вопросов с разбором каждого ответа и картой ошибок.']
    ].map(function (x, i) {
      return '<div class="tile"><span class="num">' + (i + 1) + '</span>' +
        '<h4>' + esc(x[0]) + '</h4><p>' + esc(x[1]) + '</p></div>';
    }).join('');

    var map = [
      ['1', 'Парадигмы и «научные революции»', 'идёт сейчас'],
      ['2', 'Система, знак, язык и значение', 'модуль 2'],
      ['3', 'Психо- и когнитивная лингвистика', 'модуль 3'],
      ['4', 'Коммуникативная лингвистика и прагматика', 'модуль 4'],
      ['5', 'Прикладная и компьютерная лингвистика', 'модуль 5'],
      ['6', 'Социолингвистика, лингвокультурология, компаративистика', 'модуль 6'],
      ['7', 'Мастерская реферата и мини-проекта', 'СРС'],
      ['8', 'Экзаменационный тренажёр', '25 билетов']
    ].map(function (r) {
      var active = r[2] === 'идёт сейчас';
      return '<div class="map-row"' + (active ? ' data-active' : '') + '>' +
        '<span class="no">' + r[0] + '</span><span class="ttl">' + esc(r[1]) + '</span>' +
        '<span class="st">' + esc(r[2]) + '</span></div>';
    }).join('');

    return '<section class="hero">' +
      '<div class="hero-body">' +
      '<p class="eyebrow">Модуль 1 из 6 · раздел 1 РПД</p>' +
      '<h2 class="hero-h">Парадигмы и «научные революции»</h2>' +
      '<p class="lead">Понять, что такое парадигма в науке о языке, почему модель Т. Куна ' +
      'работает здесь только с оговорками и как отличить парадигмальный сдвиг от внешнего стимула.</p>' +
      '<div class="meta"><span><b>40–60</b> мин</span><span><b>' + MAX + '</b> баллов</span>' +
      '<span>коды <b>З1 · У1 · У2 · В1</b></span></div>' +
      '<div class="cta">' +
      '<button class="btn primary lg" data-act="go" data-to="' + nextStep() + '">' +
      (state.startedAt ? 'Продолжить' : 'Начать модуль') + '</button>' +
      '<button class="btn ghost" data-act="go" data-to="result">Мои результаты</button>' +
      '</div></div>' +
      '<aside class="hero-side"><div class="ring" style="--p:' + p + '"><span>' +
      p + '%</span></div><span>пройдено</span>' +
      '<div class="mini">Баллы: <b>' + num(total()) + '</b> из ' + MAX +
      '<br>Проверок: <b>' + (state.t1.attempts + state.t2.attempts + state.quiz.attempts) +
      '</b></div></aside>' +
      '</section>' +
      '<div class="stack" style="margin-top:20px">' +
      '<div class="grid4">' + tiles + '</div>' +
      '<div><h3 style="font-size:14px;color:var(--muted);margin:0 0 8px">Карта курса</h3>' +
      '<div class="map">' + map + '</div>' +
      '<p class="note" style="margin-top:10px">Первые шесть модулей — по семинарам РПД; ' +
      'дальше мастерская реферата/мини-проекта и тренажёр экзамена. Сейчас собран пилот модуля 1.</p>' +
      '</div></div>';
  };

  /* --- вход в модуль --- */
  SCREENS.intro = function () {
    var can = D.intro.can.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('');
    var how = D.intro.how.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('');
    return head('Модуль 1 · вход', 'Что вы сможете после модуля', D.intro.goal) +
      '<div class="grid2">' +
      '<div class="card"><h3 style="font-size:14px;margin-bottom:10px">Проверяемые результаты</h3>' +
      '<ul style="font-size:14.5px;line-height:1.7">' + can + '</ul></div>' +
      '<div class="card"><h3 style="font-size:14px;margin-bottom:10px">Как устроен модуль</h3>' +
      '<ol style="font-size:14.5px;line-height:1.7">' + how + '</ol>' +
      '<p class="note" style="margin-top:10px">Каждый шаг можно перепройти: балл берётся лучший, ' +
      'но попытки записываются.</p></div></div>' +
      '<div class="btn-row" style="margin-top:18px">' +
      '<button class="btn primary lg" data-act="start">Начать лекцию</button>' +
      '<span class="note">~ 10 минут на лекцию, ~ 30 на практику</span></div>';
  };

  /* --- лекция --- */
  SCREENS.lecture = function () {
    if (state.lectureStep >= 5) return lectureCheck();
    var i = state.lectureStep;
    var t = D.lecture.theses[i];
    var dots = D.lecture.theses.map(function (_, k) {
      return '<i' + (k <= i ? ' data-on' : '') + '></i>';
    }).join('');
    return head('Микро-лекция · ' + (i + 1) + ' из 5', D.lecture.title, '') +
      '<div class="slide-meta"><div class="dots">' + dots + '</div>' +
      '<span class="of">тезис ' + (i + 1) + ' из 5</span></div>' +
      '<article class="card thesis">' +
      '<span class="thesis-num">' + t.n + '</span>' +
      '<h3>' + esc(t.title) + '</h3>' +
      '<p>' + esc(t.body) + '</p>' +
      (t.quote ? '<blockquote class="quote">«' + esc(t.quote.text) + '»' +
        '<cite>— ' + esc(t.quote.src) + '</cite></blockquote>' : '') +
      (t.why ? '<div class="why"><b>Зачем это:</b> ' + esc(t.why) + '</div>' : '') +
      '</article>' +
      '<div class="btn-row" style="margin-top:16px">' +
      (i > 0 ? '<button class="btn ghost" data-act="lec" data-d="-1">Назад</button>' : '') +
      '<span class="spacer"></span>' +
      '<button class="btn primary" data-act="lec" data-d="1">' +
      (i < 4 ? 'Следующий тезис →' : 'К мини-проверке →') + '</button></div>';
  };

  function lectureCheck() {
    var m = D.lecture.miniCheck;
    var opts = m.options.map(function (o, i) {
      var picked = state.mini === i;
      var mark = '';
      if (state.mini !== null) {
        if (o.ok) mark = ' data-ok';
        else if (picked) mark = ' data-bad';
      }
      return '<button class="opt"' + mark + ' aria-pressed="' + (picked ? 'true' : 'false') + '"' +
        (state.mini !== null ? ' disabled' : '') + ' data-act="mini" data-i="' + i + '">' +
        '<span class="mark"></span><span>' + esc(o.text) + '</span></button>';
    }).join('');

    var fb = '';
    if (state.mini !== null) {
      var good = !!m.options[state.mini].ok;
      fb = '<div class="explain ' + (good ? 'ok' : 'bad') + '"><b>' +
        (good ? 'Верно. ' : 'Не совсем. ') + '</b>' + esc(m.why) + '</div>';
    }

    return head('Микро-лекция · проверка', 'Один вопрос перед практикой',
      'Без баллов: это входной контроль, чтобы сразу увидеть главную оговорку.') +
      '<div class="card"><h3 style="font-size:15.5px;margin-bottom:12px">' + esc(m.q) + '</h3>' +
      '<div class="opts">' + opts + '</div>' + fb + '</div>' +
      '<div class="btn-row" style="margin-top:16px">' +
      '<button class="btn ghost" data-act="go" data-to="lecture">← Вернуться к тезисам</button>' +
      '<span class="spacer"></span>' +
      '<button class="btn primary" data-act="go" data-to="t1">К тренажёру 1 →</button></div>';
  }

  /* --- тренажёр 1 --- */
  SCREENS.t1 = function () {
    var T = D.trainer1;
    if (!state.t1.order) state.t1.order = shuffle(T.cards.map(function (c) { return c.id; }));
    var placed = state.t1.placed;
    var order = state.t1.order;
    var byId = {};
    T.cards.forEach(function (c) { byId[c.id] = c; });

    var bankIds = order.filter(function (id) { return !placed[id]; });

    function chip(id) {
      var c = byId[id];
      var checked = state.t1.checked;
      var ok = checked && placed[id] === c.zone;
      var bad = checked && placed[id] && placed[id] !== c.zone;
      var sel = state.selected === id;
      return '<button class="chip" draggable="true" data-card="' + id + '" data-act="pick"' +
        ' aria-pressed="' + (sel ? 'true' : 'false') + '"' +
        (ok ? ' data-ok' : '') + (bad ? ' data-bad' : '') +
        ' title="' + esc(c.why) + '">' + esc(c.text) + '</button>';
    }

    var zones = T.zones.map(function (z) {
      var ids = order.filter(function (id) { return placed[id] === z.id; });
      return '<div class="zone' + (state.selected ? ' is-target' : '') + '" data-zone="' + z.id + '" data-act="zone"' +
        ' role="button" tabindex="0" aria-label="Положить карточку в: ' + esc(z.label) + '">' +
        '<h5>' + esc(z.label) + '<span class="c">' + ids.length + '/3</span></h5>' +
        ids.map(chip).join('') + '</div>';
    }).join('');

    var panel = '';
    if (state.t1.checked) {
      var wrong = T.cards.filter(function (c) { return placed[c.id] !== c.zone; });
      var sc = state.t1.correct / T.cards.length;
      panel = '<div class="card" style="margin-top:14px">' +
        '<div class="btn-row"><b style="font-size:16px">Верно ' + state.t1.correct + ' из ' +
        T.cards.length + '</b><span class="note">балл за попытку: ' + num(sc) + ' из 1</span>' +
        '<span class="spacer"></span><span class="note">лучший результат: ' + num(state.t1.best) + '</span></div>' +
        (wrong.length ? '<ul style="margin:10px 0 0;font-size:13.5px;line-height:1.6">' +
          wrong.map(function (c) {
            var z = T.zones.filter(function (x) { return x.id === c.zone; })[0];
            return '<li><b>' + esc(c.text) + '</b> — это «' + esc(z.label) + '». ' + esc(c.why) + '</li>';
          }).join('') + '</ul>'
          : '<p class="explain ok" style="margin-top:10px">Все 12 карточек на месте. ' +
            'Обратите внимание: карточку можно опознать по методу, по фигуре или по проблеме — ' +
            'и это три разных признака парадигмы.</p>') +
        '</div>';
    }

    return head('Тренажёр 1 · сортировка', T.title, T.hint) +
      '<div class="bank' + (bankIds.length ? '' : ' is-empty') + '">' +
      bankIds.map(chip).join('') + '</div>' +
      '<div class="zones" style="margin-top:12px">' + zones + '</div>' +
      '<div class="btn-row" style="margin-top:14px">' +
      '<button class="btn primary" data-act="t1check"' + (bankIds.length ? ' disabled' : '') + '>' +
      'Проверить</button>' +
      (state.t1.checked ? '<button class="btn ghost" data-act="t1again">Исправить и проверить снова</button>' : '') +
      '<span class="spacer"></span><span class="note">попыток: ' + state.t1.attempts + '</span></div>' +
      panel;
  };

  /* --- тренажёр 2 --- */
  SCREENS.t2 = function () {
    var T = D.trainer2;
    var rows = T.items.map(function (it) {
      var a = state.t2.answers[it.id];
      var ok = state.t2.checked && a === it.answer;
      var bad = state.t2.checked && a && a !== it.answer;
      return '<div class="row-item"' + (ok ? ' data-ok' : '') + (bad ? ' data-bad' : '') + '>' +
        '<div class="txt">' + esc(it.text) +
        (state.t2.checked ? '<div class="why" style="color:' + (ok ? 'var(--ok)' : 'var(--bad)') + '">' +
          (ok ? '✓ верно. ' : '✗ это ' + (it.answer === 'paradigm' ? 'парадигма' : 'стимул') + '. ') +
          esc(it.why) + '</div>' : '') +
        '</div>' +
        '<div class="seg" role="group" aria-label="Классификация">' +
        '<button data-act="t2set" data-id="' + it.id + '" data-v="paradigm"' +
        ' aria-pressed="' + (a === 'paradigm' ? 'true' : 'false') + '"' +
        (state.t2.checked ? ' disabled' : '') + '>Парадигма</button>' +
        '<button data-act="t2set" data-id="' + it.id + '" data-v="stimulus"' +
        ' aria-pressed="' + (a === 'stimulus' ? 'true' : 'false') + '"' +
        (state.t2.checked ? ' disabled' : '') + '>Стимул</button>' +
        '</div></div>';
    }).join('');

    var answered = T.items.filter(function (it) { return state.t2.answers[it.id]; }).length;

    var panel = '';
    if (state.t2.checked) {
      panel = '<div class="card" style="margin-top:14px"><div class="btn-row">' +
        '<b style="font-size:16px">Верно ' + state.t2.correct + ' из ' + T.items.length + '</b>' +
        '<span class="spacer"></span><span class="note">лучший результат: ' + num(state.t2.best) + '</span></div>' +
        '<p class="note" style="margin-top:8px">Спорные случаи (БЯМ, нейронауки, интернет) — ' +
        'именно то, о чём спрашивают на экзамене. Важен не ярлык, а названный критерий.</p></div>';
    }

    return head('Тренажёр 2 · классификация', T.title, T.hint) +
      '<div class="rows">' + rows + '</div>' +
      '<div class="btn-row" style="margin-top:14px">' +
      '<button class="btn primary" data-act="t2check"' + (answered < T.items.length ? ' disabled' : '') + '>Проверить</button>' +
      (state.t2.checked ? '<button class="btn ghost" data-act="t2again">Ещё попытка</button>' : '') +
      '<span class="spacer"></span><span class="note">отвечено ' + answered + ' из ' + T.items.length + '</span></div>' +
      panel;
  };

  /* --- кейс --- */
  SCREENS.case = function () {
    var C = D.debate;
    var st = state.debate;
    var pos = C.steps[0].positions.map(function (p) {
      return '<button class="pos" data-act="dpos" data-id="' + p.id + '" aria-pressed="' +
        (st.position === p.id ? 'true' : 'false') + '"><b>' + esc(p.label) + '</b>' +
        '<span>' + esc(p.desc) + '</span></button>';
    }).join('');

    var argsHtml = '';
    if (st.position) {
      var chosen = st.args;
      argsHtml = '<div class="stepbox"><h3><span class="n">2</span>Три аргумента в поддержку</h3>' +
        '<p class="note" style="margin-bottom:10px">Выбрано ' + chosen.length + ' из 3. ' +
        'Аргументы не по вашей позиции будут считаться промахом — так проверяется, ' +
        'умеете ли вы держать линию.</p>' +
        C.steps[1].args.map(function (a) {
          var on = chosen.indexOf(a.id) !== -1;
          var dis = !on && chosen.length >= 3;
          return '<button class="opt" data-act="darg" data-id="' + a.id + '" aria-pressed="' + on + '"' +
            (dis ? ' disabled' : '') + '><span class="mark"></span><span>' + esc(a.text) + '</span></button>';
        }).join('') +
        '<div class="btn-row" style="margin-top:12px">' +
        '<button class="btn primary" data-act="dcounter"' + (chosen.length === 3 ? '' : ' disabled') + '>' +
        'Показать контраргумент</button>' +
        '<span class="spacer"></span>' +
        '<button class="btn ghost" data-act="dcheckargs"' + (chosen.length === 3 ? '' : ' disabled') + '>' +
        'Проверить аргументы</button></div>' +
        (st.counter ? '<div class="counter"><b>Контраргумент.</b> ' + esc(C.counter[st.position]) + '</div>' : '') +
        (st.argsChecked ? argsFeedback() : '') +
        '</div>';
    }

    var conc = '';
    if (st.counter) {
      var cl = norm(st.conclusion).length;
      conc = '<div class="stepbox"><h3><span class="n">3</span>Ваш вывод</h3>' +
        '<p class="note" style="margin-bottom:8px">' + esc(C.conclusion.q) + '</p>' +
        '<textarea data-bind="concl" placeholder="' + esc(C.conclusion.placeholder) + '">' +
        esc(st.conclusion) + '</textarea>' +
        '<div class="counterline"><span>критерий → пример → вывод</span>' +
        '<span>символов: <b class="' + (cl < 150 ? 'low' : '') + '">' + cl + ' / 150</b></span></div>' +
        '<div class="btn-row" style="margin-top:10px">' +
        '<button class="btn primary" data-act="dcheck">Проверить вывод</button>' +
        '<span class="spacer"></span><span class="note">попытка одна, потом можно улучшить</span></div>' +
        (st.res ? '<div class="feedback-live">' + conclFeedback(st.res) + '</div>' : '') +
        '</div>';
    }

    return head('Кейс · ветвящийся разбор', C.title,
      'Тема: цифровизация — это парадигмальный сдвиг или непарадигмальный стимул? ' +
      'Кейс проверяет умение занять позицию и удержать её под контраргументом.') +
      '<div class="stepbox"><h3><span class="n">1</span>Позиция</h3><div>' + pos + '</div></div>' +
      argsHtml + conc +
      '<div class="btn-row" style="margin-top:16px">' +
      '<span class="note">Балл: аргументы 0,5 + вывод 0,5 · лучший: ' + num(st.best) + '</span>' +
      '<span class="spacer"></span><button class="btn ghost" data-act="go" data-to="handout">Дальше: раздатка →</button></div>';
  };

  function argsFeedback() {
    var C = D.debate, st = state.debate;
    var matched = st.args.filter(function (id) {
      var a = C.steps[1].args.filter(function (x) { return x.id === id; })[0];
      return a && a.side === st.position;
    }).length;
    var ok = matched === 3;
    return '<div class="explain ' + (ok ? 'ok' : 'bad') + '">' +
      (ok ? '<b>Линия выдержана.</b> Все три аргумента работают на выбранную позицию.'
        : '<b>Промах: ' + (3 - matched) + ' из 3.</b> Часть аргументов принадлежит другой позиции. ' +
        'Перечитайте их и уберите.' ) +
      '</div>';
  }

  function conclFeedback(res) {
    var p = res.passed;
    return '<ul class="rubric">' + res.criteria.map(function (c, i) {
      return '<li' + (p[i] ? ' data-pass' : ' data-fail') + '>' +
        '<span class="ic">' + (p[i] ? '✓' : '✕') + '</span>' +
        '<span>' + esc(c.label) +
        (c.found ? '<small>распознано: «' + esc(c.found) + '»</small>'
          : '<small>не найдено</small>') +
        '</span></li>';
    }).join('') + '</ul>' +
      '<div class="explain ' + (p.every(Boolean) ? 'ok' : 'bad') + '" style="margin-top:10px">' +
      (p.every(Boolean) ? '<b>Вывод принят</b> — 0,5 балла из 0,5.'
        : '<b>Не хватает ' + (3 - p.filter(Boolean).length) + ' элемента(-ов).</b> ' +
        'Дополните текст и проверьте снова: балл берётся лучший.') + '</div>';
  }

  /* --- раздатка --- */
  SCREENS.handout = function () {
    var H = D.handout;
    var rows = H.rows.map(function (r) {
      var cells = r.cells.map(function (c) {
        var v = state.handout.values[c.id] || '';
        var found = state.handout.checked ? hasKw(v, c.kw) : null;
        var mark = state.handout.checked && v ? (found ? ' data-ok' : ' data-bad') : '';
        var hint = '';
        if (state.handout.checked) {
          hint = found
            ? '✓ ключевой смысл есть'
            : (norm(v).length > 1 ? 'не засчитано. Ожидалось: ' : 'пусто. Ожидалось: ') + c.expect;
        }
        return '<td><input data-bind="h" data-cell="' + c.id + '" value="' + esc(v) + '" placeholder="' +
          esc(c.placeholder) + '"' + mark + '>' +
          (hint ? '<span class="hint">' + esc(hint) + '</span>' : '') +
          '</td>';
      }).join('');
      return '<tr><td>' + esc(r.label) + '</td><td class="fig">' + esc(r.figures) + '</td>' + cells + '</tr>';
    }).join('');

    var filled = Object.keys(state.handout.values).filter(function (k) {
      return norm(state.handout.values[k]).length > 2;
    }).length;

    var ref = '<details class="key">' +
      '<summary>Справка: что ожидается в каждой графе</summary>' +
      '<div class="body"><p class="note" style="margin-bottom:10px">' + esc(H.rule) + '</p>' +
      '<table class="keytab"><thead><tr><th>Парадигма</th><th>Доминирующая проблема</th>' +
      '<th>Тип обоснования (критерий доказательности)</th></tr></thead><tbody>' +
      H.rows.map(function (r) {
        return '<tr><td><b>' + esc(r.label) + '</b></td><td>' + esc(r.cells[0].expect) +
          '</td><td>' + esc(r.cells[1].expect) + '</td></tr>';
      }).join('') +
      '</tbody></table>' +
      '<p class="note" style="margin-top:10px">Синонимы засчитываются: «генетическое» = «через реконструкцию ' +
      'праформ и звуковые соответствия»; «структурное» = «через оппозиции, дистрибуцию, место в системе»; ' +
      'для генеративной достаточно «порождающая модель / объяснение правилами»; для антропоцентрической — ' +
      'любой эмпирический источник о человеке (эксперимент, корпус, дискурс, сопоставление культур).</p>' +
      '</div></details>';

    return head('Раздатка · заполняемая форма', H.title, H.intro) +
      '<div class="tablewrap"><table class="handout"><thead><tr>' +
      '<th>Парадигма</th><th>Ключевые фигуры</th><th>Доминирующая проблема</th><th>Тип обоснования</th>' +
      '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div class="btn-row" style="margin-top:14px">' +
      '<button class="btn primary" data-act="hcheck">Проверить форму</button>' +
      '<span class="spacer"></span>' +
      '<span class="note">' + (state.handout.checked
        ? (state.handout.matched >= 6 ? 'форма зачтена · ' : 'пока ') +
          'совпало ячеек: ' + state.handout.matched + ' из 8'
        : 'заполнено полей: ' + filled + ' из 8 · без баллов, идёт в портфолио') + '</span></div>' +
      ref +
      '<div class="btn-row" style="margin-top:12px">' +
      '<button class="btn ghost" data-act="go" data-to="case">← Назад к кейсу</button>' +
      '<span class="spacer"></span>' +
      '<button class="btn primary" data-act="go" data-to="quiz">К квизу →</button></div>';
  };

  /* --- квиз --- */
  SCREENS.quiz = function () {
    var Q = D.quiz;
    var checked = state.quiz.checked;

    var html = Q.map(function (q, qi) {
      var a = state.quiz.answers[q.id];
      var body = '';

      if (q.type === 'single') {
        var okIdx = q.options.map(function (o) { return o.ok; }).indexOf(true);
        body = '<div class="opts">' + q.options.map(function (o, i) {
          var picked = a != null && Number(a) === i;
          var mark = '';
          if (checked) {
            if (i === okIdx) mark = ' data-ok';
            else if (picked) mark = ' data-bad';
          }
          return '<button class="opt"' + mark + ' aria-pressed="' + picked + '"' +
            (checked ? ' disabled' : '') + ' data-act="qset" data-q="' + q.id + '" data-i="' + i + '">' +
            '<span class="mark"></span><span>' + esc(o.text) + '</span></button>';
        }).join('') + '</div>';
      } else if (q.type === 'tf') {
        body = '<div class="opts">' + [['true', 'Верно'], ['false', 'Неверно']].map(function (pair) {
          var picked = a === pair[0];
          var mark = '';
          if (checked) {
            var truth = String(q.answer);
            if (pair[0] === truth) mark = ' data-ok';
            else if (picked) mark = ' data-bad';
          }
          return '<button class="opt"' + mark + ' aria-pressed="' + picked + '"' +
            (checked ? ' disabled' : '') + ' data-act="qset" data-q="' + q.id + '" data-i="' + pair[0] + '">' +
            '<span class="mark"></span><span>' + pair[1] + '</span></button>';
        }).join('') + '</div>';
      } else if (q.type === 'match') {
        var ans = a || {};
        body = q.rows.map(function (r, ri) {
          var v = ans[String(ri)] || '';
          var good = checked && v === r.answer;
          var bad = checked && v && v !== r.answer;
          return '<div class="match-row"' + (good ? ' data-ok' : '') + (bad ? ' data-bad' : '') + '>' +
            '<span class="lft">' + esc(r.left) + '</span>' +
            '<select data-bind="qmatch" data-q="' + q.id + '" data-row="' + ri + '"' +
            (checked ? ' disabled' : '') + '>' +
            '<option value="">— выберите —</option>' +
            q.options.map(function (o) {
              return '<option value="' + esc(o) + '"' + (o === v ? ' selected' : '') + '>' + esc(o) + '</option>';
            }).join('') + '</select></div>';
        }).join('');
      }

      var ex = '';
      if (checked) ex = '<div class="explain ' + (qCorrect(q) ? 'ok' : 'bad') + '">' +
        (qCorrect(q) ? '<b>Верно.</b> ' : '<b>Ошибка.</b> ') + esc(q.why) + '</div>';

      return '<div class="q"><h3><span class="qn">' + (qi + 1) + '.</span>' + esc(q.q) + '</h3>' +
        body + ex + '</div>';
    }).join('');

    var answered = Q.filter(function (q) {
      var a = state.quiz.answers[q.id];
      if (q.type === 'match') return a && q.rows.every(function (_, i) { return a[String(i)]; });
      return a != null;
    }).length;

    var panel = '';
    if (checked) {
      panel = '<div class="card" style="margin-top:16px"><div class="btn-row">' +
        '<b style="font-size:17px">Верно ' + state.quiz.correct + ' из ' + Q.length + '</b>' +
        '<span class="spacer"></span><span class="note">балл: ' + num(state.quiz.best) + ' из 1</span></div>' +
        '<div class="btn-row" style="margin-top:10px">' +
        '<button class="btn" data-act="qagain">Пройти заново (лучший балл сохранится)</button>' +
        '<span class="spacer"></span>' +
        '<button class="btn primary" data-act="go" data-to="result">К итогам →</button></div></div>';
    }

    return head('Выходной квиз · 8 вопросов', 'Проверка по всему модулю',
      'Тренировочный режим: разбор показывается сразу после проверки. ' +
      'Балл — доля верных ответов; лучшая попытка идёт в зачёт.') +
      '<div class="stack">' + html + '</div>' +
      '<div class="btn-row" style="margin-top:14px">' +
      '<button class="btn primary" data-act="qcheck"' + (checked ? ' disabled' : '') + '>' +
      (checked ? 'Проверено' : 'Проверить ответы') + '</button>' +
      '<span class="spacer"></span><span class="note">отвечено ' + answered + ' из ' + Q.length + '</span></div>' +
      panel;
  };

  function qCorrect(q) {
    var a = state.quiz.answers[q.id];
    if (a == null) return false;
    if (q.type === 'single') {
      return q.options[Number(a)] && q.options[Number(a)].ok === true;
    }
    if (q.type === 'tf') return (a === 'true') === q.answer;
    if (q.type === 'match') {
      return q.rows.every(function (r, i) { return a[String(i)] === r.answer; });
    }
    return false;
  }

  /* --- итог --- */
  SCREENS.result = function () {
    var t = total();
    var ratio = t / MAX;
    var badge = ratio >= 0.9 ? ['good', 'отлично'] : ratio >= 0.7 ? ['good', 'хорошо']
      : ratio >= 0.5 ? ['mid', 'зачтено'] : ['low', 'нужно повторить'];

    var w = D.meta.weights;
    var comps = [
      ['Тренажёр 1. Собери парадигмы', state.t1.best, w.t1, 'лучший: ' + state.t1.correct + '/12'],
      ['Тренажёр 2. Стимул или парадигма', state.t2.best, w.t2, 'лучший: ' + state.t2.correct + '/12'],
      ['Кейс. Цифровизация', state.debate.best, w.case, state.debate.best >= 0.5 ? 'линия выдержана' : 'не завершён'],
      ['Выходной квиз', state.quiz.best, w.quiz, 'лучший: ' + state.quiz.correct + '/8']
    ];

    var rows = comps.map(function (c) {
      return '<tr><td>' + esc(c[0]) + '<div class="note">' + esc(c[3]) + '</div></td>' +
        '<td>' + num(c[1] * c[2]) + ' / ' + num(c[2]) + '</td></tr>';
    }).join('');

    var posLabel = state.debate.position
      ? (D.debate.steps[0].positions.filter(function (p) { return p.id === state.debate.position; })[0] || {}).label
      : null;
    var argTexts = state.debate.args.map(function (id) {
      var a = D.debate.steps[1].args.filter(function (x) { return x.id === id; })[0];
      return a ? a.text : '';
    });

    var handoutPairs = [];
    D.handout.rows.forEach(function (r) {
      r.cells.forEach(function (c) {
        var v = state.handout.values[c.id];
        if (v && norm(v).length > 1) handoutPairs.push([r.label + ' — ' + c.placeholder, v]);
      });
    });

    var portfolio = '';
    portfolio += '<div class="qa"><div class="qq">Кейс: позиция и аргументы</div><div class="aa">' +
      (posLabel ? esc(posLabel) : 'не выбрана') +
      (argTexts.length ? '\nАргументы:\n— ' + argTexts.map(esc).join('\n— ') : '') + '</div></div>';
    portfolio += '<div class="qa"><div class="qq">Кейс: вывод</div><div class="aa">' +
      (state.debate.conclusion ? esc(state.debate.conclusion) : '—') + '</div></div>';
    if (handoutPairs.length) {
      portfolio += '<div class="qa"><div class="qq">Раздатка: сравнительная таблица</div><div class="aa">' +
        handoutPairs.map(function (p) { return esc(p[0]) + ': ' + esc(p[1]); }).join('\n') + '</div></div>';
    }

    var missing = STEPS.filter(function (s) {
      return ['home', 'result'].indexOf(s.id) === -1 && !isDone(s.id);
    });

    return head('Итог модуля 1', 'Результат и портфолио',
      'Баллы складываются в 5 из 30 за семинарскую часть курса (6 модулей × 5).') +
      '<div class="card"><div class="result-hero">' +
      '<div><div class="big-score">' + num(t) + '<small> / ' + MAX + '</small></div>' +
      '<span class="badge ' + badge[0] + '">' + badge[1] + '</span></div>' +
      '<div style="flex:1;min-width:220px"><table class="res"><tbody>' + rows +
      '<tr class="total"><td>Итого</td><td>' + num(t) + ' / ' + MAX + '</td></tr></tbody></table></div>' +
      '</div>' +
      (missing.length ? '<p class="note warn" style="margin-top:14px">Не завершено: ' +
        missing.map(function (m) { return m.label; }).join(', ') + '. Балл можно поднять в любой момент.</p>'
        : '<p class="note" style="margin-top:14px">Все шаги модуля пройдены.</p>') +
      '<div class="btn-row no-print" style="margin-top:16px">' +
      '<button class="btn primary" data-act="export">Скачать JSON</button>' +
      '<button class="btn" data-act="print">Печать / PDF портфолио</button>' +
      '<span class="spacer"></span>' +
      '<button class="btn ghost" data-act="go" data-to="home">На карту курса</button></div>' +
      '</div>' +
      '<section class="card portfolio" style="margin-top:16px">' +
      '<h3 style="font-size:15px;margin-bottom:4px">Портфолио модуля</h3>' +
      '<p class="note" style="margin-bottom:10px">Эти ответы уходят преподавателю: курс проверил структуру, ' +
      'содержание оценивает человек.</p>' + portfolio + '</section>' +
      '<p class="note" style="margin-top:14px">Дальше по плану — модуль 2 «Система, знак, язык и значение»: ' +
      'тренажёры «икона/индекс/символ», матрица Соссюр—Фреге—Пирс—Моррис и «цитата → автор».</p>';
  };

  /* ----------------------------- действия ----------------------------- */

  function go(to) {
    state.screen = to;
    if (to === 'lecture' && !state.startedAt) state.startedAt = Date.now();
    if (to === 'result' && !state.finishedAt) state.finishedAt = Date.now();
    state.selected = null;
    render({ scroll: true });
  }

  function placeCard(id, zone) {
    if (state.t1.checked) state.t1.checked = false;
    if (zone) state.t1.placed[id] = zone;
    else delete state.t1.placed[id];
    state.selected = null;
  }

  var ACTS = {
    go: function (el) { go(el.dataset.to); },

    start: function () {
      if (!state.startedAt) state.startedAt = Date.now();
      go('lecture');
    },

    lec: function (el) {
      var d = Number(el.dataset.d);
      state.lectureStep = Math.max(0, Math.min(5, state.lectureStep + d));
      render({ scroll: true });
    },

    mini: function (el) {
      if (state.mini !== null) return;
      state.mini = Number(el.dataset.i);
      render();
    },

    pick: function (el) {
      var id = el.dataset.card;
      if (state.t1.placed[id]) {
        placeCard(id, null);
        state.selected = id;
        render();
        return;
      }
      state.selected = state.selected === id ? null : id;
      render();
    },

    zone: function (el) {
      if (!state.selected) return;
      placeCard(state.selected, el.dataset.zone);
      render();
    },

    t1check: function () {
      var T = D.trainer1;
      var placed = state.t1.placed;
      var all = T.cards.every(function (c) { return placed[c.id]; });
      if (!all) return;
      var ok = T.cards.filter(function (c) { return placed[c.id] === c.zone; }).length;
      state.t1.correct = ok;
      state.t1.checked = true;
      state.t1.attempts++;
      state.t1.best = Math.max(state.t1.best, ok / T.cards.length);
      render();
    },

    t1again: function () {
      state.t1.checked = false;
      render();
    },

    t2set: function (el) {
      if (state.t2.checked) return;
      var id = el.dataset.id;
      var v = el.dataset.v;
      if (state.t2.answers[id] === v) delete state.t2.answers[id];
      else state.t2.answers[id] = v;
      render();
    },

    t2check: function () {
      var T = D.trainer2;
      if (T.items.some(function (it) { return !state.t2.answers[it.id]; })) return;
      var ok = T.items.filter(function (it) { return state.t2.answers[it.id] === it.answer; }).length;
      state.t2.correct = ok;
      state.t2.checked = true;
      state.t2.attempts++;
      state.t2.best = Math.max(state.t2.best, ok / T.items.length);
      render();
    },

    t2again: function () {
      state.t2.checked = false;
      render();
    },

    dpos: function (el) {
      var id = el.dataset.id;
      if (state.debate.position !== id) {
        state.debate.position = id;
        state.debate.args = [];
        state.debate.counter = false;
        state.debate.argsChecked = false;
        state.debate.res = null;
      }
      render();
    },

    darg: function (el) {
      var id = el.dataset.id;
      var a = state.debate.args;
      var i = a.indexOf(id);
      if (i !== -1) a.splice(i, 1);
      else if (a.length < 3) a.push(id);
      state.debate.argsChecked = false;
      render();
    },

    dcounter: function () {
      if (state.debate.args.length !== 3) return;
      state.debate.counter = true;
      render();
    },

    dcheckargs: function () {
      var C = D.debate, st = state.debate;
      if (st.args.length !== 3) return;
      var matched = st.args.filter(function (id) {
        var a = C.steps[1].args.filter(function (x) { return x.id === id; })[0];
        return a && a.side === st.position;
      }).length;
      st.argsChecked = true;
      st.argsScore = 0.5 * (matched / 3);
      var conclPart = st.res ? 0.5 * (st.res.passed.filter(Boolean).length / 3) : 0;
      st.best = Math.max(st.best, st.argsScore + conclPart);
      render();
    },

    dcheck: function () {
      var st = state.debate;
      var text = st.conclusion || '';
      var len = norm(text).length;

      function field(rx) {
        for (var i = 0; i < rx.length; i++) {
          var m = String(text).match(rx[i]);
          if (m) return m[0];
        }
        return null;
      }

      var checks = [
        { label: 'Есть критерий различения', rx: [/критери[а-яё]*/i, /единиц[а-яё]* анализа/i,
          /категориальн[а-яё]*/i, /аппарат[а-яё]*/i] },
        { label: 'Есть конкретный пример', rx: [/например/i, /к примеру/i, /пример[а-яё]*/i,
          /корпус[а-яё]*/i, /БЯМ/, /«[^»]{3,}»/i, /наблюда[а-яё]*/i] },
        { label: 'Есть вывод', rx: [/вывод[а-яё]*/i, /следовательно/i, /таким образом/i,
          /итак/i, /поэтому/i, /значит/i, /в итоге/i] }
      ];

      var res;
      if (len < 150) {
        res = {
          passed: [false, false, false],
          criteria: checks.map(function (c) { return { label: c.label, found: null }; }),
          short: true
        };
      } else {
        res = {
          passed: checks.map(function (c) { return !!field(c.rx); }),
          criteria: checks.map(function (c) { return { label: c.label, found: field(c.rx) }; })
        };
      }
      st.res = res;
      var conclPart = 0.5 * (res.passed.filter(Boolean).length / 3);
      var matched = st.args.filter(function (id) {
        var a = D.debate.steps[1].args.filter(function (x) { return x.id === id; })[0];
        return a && a.side === st.position;
      }).length;
      var argsPart = st.args.length === 3 ? 0.5 * (matched / 3) : 0;
      st.best = Math.max(st.best, argsPart + conclPart);
      render({ scroll: false });
    },

    hcheck: function () {
      var H = D.handout;
      var matched = 0;
      H.rows.forEach(function (r) {
        r.cells.forEach(function (c) {
          if (hasKw(state.handout.values[c.id] || '', c.kw)) matched++;
        });
      });
      state.handout.matched = matched;
      state.handout.checked = true;
      render();
    },

    qset: function (el) {
      if (state.quiz.checked) return;
      var q = el.dataset.q;
      var v = el.dataset.i;
      state.quiz.answers[q] = v;
      render();
    },

    qcheck: function () {
      if (state.quiz.checked) return;
      var Q = D.quiz;
      state.quiz.correct = Q.filter(qCorrect).length;
      state.quiz.checked = true;
      state.quiz.attempts++;
      state.quiz.best = Math.max(state.quiz.best, state.quiz.correct / Q.length);
      render({ scroll: false });
    },

    qagain: function () {
      state.quiz.checked = false;
      state.quiz.answers = {};
      render();
    },

    export: function () {
      var data = {
        course: 'Современные проблемы науки (о языке)',
        module: 'Модуль 1. Парадигмы и «научные революции»',
        exportedAt: new Date().toISOString(),
        points: {
          trainer1: state.t1.best * D.meta.weights.t1,
          trainer2: state.t2.best * D.meta.weights.t2,
          case: state.debate.best * D.meta.weights.case,
          quiz: state.quiz.best * D.meta.weights.quiz,
          total: total(),
          max: MAX
        },
        answers: {
          debate: {
            position: state.debate.position,
            args: state.debate.args,
            conclusion: state.debate.conclusion
          },
          handout: state.handout.values,
          quiz: state.quiz.answers
        }
      };
      var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'module1-portfolio.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    },

    print: function () { window.print(); },

    reset: function () {
      if (!window.confirm('Сбросить прогресс модуля? Баллы и ответы будут удалены.')) return;
      try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ }
      state = fresh();
      render({ scroll: true });
    }
  };

  /* ----------------------------- события ----------------------------- */

  function clearStaleFeedback() {
    var live = document.querySelectorAll('.feedback-live');
    for (var i = 0; i < live.length; i++) live[i].style.display = 'none';
    var items = document.querySelectorAll('.rubric li');
    for (var j = 0; j < items.length; j++) {
      items[j].removeAttribute('data-pass');
      items[j].removeAttribute('data-fail');
      var ic = items[j].querySelector('.ic');
      if (ic) ic.textContent = '·';
    }
  }

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    var act = ACTS[el.dataset.act];
    if (!act) return;
    e.preventDefault();
    act(el);
  });

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    var el = e.target.closest('[data-act]');
    if (!el) return;
    var tag = el.tagName;
    if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    e.preventDefault();
    el.click();
  });

  function onEdit(e) {
    var el = e.target;
    var b = el.dataset.bind;
    if (!b) return;
    if (b === 'concl') {
      state.debate.conclusion = el.value;
      clearStaleFeedback();
    } else if (b === 'h') {
      state.handout.values[el.dataset.cell] = el.value;
      state.handout.checked = false;
    } else if (b === 'qmatch') {
      if (state.quiz.checked) return;
      var q = el.dataset.q;
      var row = el.dataset.row;
      if (!state.quiz.answers[q] || typeof state.quiz.answers[q] !== 'object') state.quiz.answers[q] = {};
      state.quiz.answers[q][row] = el.value;
    }
    save();
  }

  document.addEventListener('input', onEdit);
  document.addEventListener('change', onEdit);

  document.addEventListener('dragstart', function (e) {
    var chip = e.target.closest('.chip');
    if (!chip) return;
    e.dataTransfer.setData('text/plain', chip.dataset.card);
    e.dataTransfer.effectAllowed = 'move';
  });

  document.addEventListener('dragover', function (e) {
    if (!e.target.closest('.zone')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  });

  document.addEventListener('drop', function (e) {
    var zone = e.target.closest('.zone');
    if (!zone) return;
    e.preventDefault();
    var id = e.dataTransfer.getData('text/plain');
    if (!id) return;
    placeCard(id, zone.dataset.zone);
    render();
  });

  /* ----------------------------- запуск ----------------------------- */

  if (!window.COURSE) {
    document.getElementById('app').innerHTML =
      '<p style="padding:40px;font:16px sans-serif">Не найден assets/data.js — откройте index.html из папки pilot.</p>';
    return;
  }

  render();
})();
