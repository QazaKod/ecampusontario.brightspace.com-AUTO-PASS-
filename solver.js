(() => {
  'use strict';
  if (window.__SWILL_LOADED__) return;
  window.__SWILL_LOADED__ = true;

  // Не запускаемся в пустых и служебных SCORM-фреймах
  if (/^about:blank$/i.test(location.href) || /\/(blank|AICCComm|indexAPI|intermediate)\.html/i.test(location.pathname)) {
    return;
  }

  const TAG = 'SWILL';
  const VERSION = '1.5';
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const log  = (...a) => console.log(`%c[${TAG}]`, 'color:#0af', ...a);
  const warn = (...a) => console.warn(`[${TAG}]`, ...a);

  // ---- CSS-inject: гарантия 0-анимаций ----
  function injectSpeedCSS() {
    if (document.getElementById('__swill_speed__')) return;
    const s = document.createElement('style');
    s.id = '__swill_speed__';
    s.textContent = `*,*::before,*::after{animation-duration:0s!important;animation-delay:0s!important;transition-duration:0s!important;transition-delay:0s!important;scroll-behavior:auto!important}`;
    try { (document.head || document.documentElement).appendChild(s); } catch {}
  }
  function removeSpeedCSS() {
    try { document.getElementById('__swill_speed__')?.remove(); } catch {}
  }

  // ---- Badge ----
  let ui = null, statusEl = null;
  let running = false;
  let loopActive = false;

  function hasQuizOnPage() {
    return !!document.querySelector('.quiz-card, input[type=radio], input[type=checkbox], [role="radio"], [role="checkbox"]');
  }

  function ensureBadge() {
    if (ui || !document.documentElement) return;
    ui = document.createElement('div');
    ui.id = '__swill_badge__';
    ui.style.cssText = `
      position: fixed; right: 12px; bottom: 12px; z-index: 2147483647;
      background: rgba(0,0,0,.85); color: #0f0;
      font: 12px/1.4 monospace; padding: 8px 12px; border-radius: 8px;
      box-shadow: 0 4px 16px rgba(0,0,0,.45); cursor: pointer;
      user-select: none; max-width: 440px; display: none;
    `;
    statusEl = document.createElement('span');
    ui.appendChild(statusEl);
    try { document.documentElement.appendChild(ui); } catch {}
    ui.addEventListener('click', () => {
      window.postMessage({ __swill: true, type: 'REQUEST_SET', enabled: !running }, '*');
    });
  }

  function setEnabled(enabled) {
    const next = !!enabled;
    if (next === running && loopActive === next) return;
    running = next;

    const isContentFrame = hasQuizOnPage() || /scormcontent/i.test(location.href);
    if (running) {
      injectSpeedCSS();
      stuckCounter = 0;
      if (isContentFrame) log('ВКЛ');
      if (hasQuizOnPage()) status('ВКЛ — запуск...', '#0f0');
      if (!loopActive) loop();
    } else {
      removeSpeedCSS();
      if (isContentFrame) log('ВЫКЛ');
      if (hasQuizOnPage() || quizReported) {
        status('ВЫКЛ (нажми чтобы включить)', '#f80');
      } else {
        status('ВЫКЛ', '#888', false);
      }
    }
  }

  function status(msg, color = '#0f0', show = true) {
    ensureBadge();
    if (!ui) return;
    ui.style.color = color;
    ui.style.display = show ? 'block' : 'none';
    statusEl.textContent = `${TAG} ${VERSION}: ${msg}`;
  }

  // ---- Helpers ----
  function deepQueryAll(sel, root = document, out = []) {
    try {
      root.querySelectorAll(sel).forEach(el => out.push(el));
      root.querySelectorAll('*').forEach(el => {
        if (el.shadowRoot) deepQueryAll(sel, el.shadowRoot, out);
      });
    } catch {}
    return out;
  }

  // Реальная видимость и кликабельность (отсекает visually-hidden-always и aria-disabled="true")
  function isClickable(el) {
    if (!el || el.disabled) return false;
    if (el.getAttribute('aria-disabled') === 'true') return false;
    if (el.getAttribute('aria-hidden') === 'true') return false;
    if (el.closest('.visually-hidden-always, [aria-hidden="true"], [inert]')) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 2 || rect.height <= 2) return false;
    try {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.pointerEvents === 'none') return false;
    } catch {}
    return true;
  }

  const stripHtml = s => {
    try {
      return new DOMParser().parseFromString(String(s || ''), 'text/html').body.textContent || '';
    } catch {
      return String(s || '').replace(/<[^>]+>/g, ' ');
    }
  };

  const norm = s => String(s || '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();

  function shortText(el, n = 100) {
    return (el?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, n);
  }

  function clickEl(el) {
    if (!el) return;
    const target = el.closest(
      '[role="radio"],[role="checkbox"],button,label,li,input,.choice,.option'
    ) || el;
    try {
      target.scrollIntoView({ block: 'center', behavior: 'instant' });
      if (target.tagName === 'INPUT') {
        target.checked = true;
        target.dispatchEvent(new Event('input',  { bubbles: true }));
        target.dispatchEvent(new Event('change', { bubbles: true }));
      }
      target.click();
    } catch (e) { warn('click fail', e); }
  }

  // ---- Rise 360: загрузка ответов из locales/*.js ----
  let riseMap = null;      // Map<normalizedQuestion, string[] (normalizedCorrectAnswers)>
  let riseLoading = false;
  let riseLoadFailed = false;

  async function ensureRiseAnswers() {
    if (riseMap || riseLoading || riseLoadFailed) return riseMap;
    if (!document.querySelector('.quiz-card, .rise-tiptap') && !window.i18n) return null;

    riseLoading = true;
    try {
      const locale = window.i18n?.default || 'und';
      const resp = await fetch(`locales/${locale}.js`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const text = await resp.text();
      const rawArg = text.slice(text.indexOf(',') + 1, text.lastIndexOf(')')).trim();
      const encoded = JSON.parse(rawArg);

      const tryParse = fn => {
        try {
          const r = fn();
          return typeof r === 'string' ? JSON.parse(r) : r;
        } catch {
          return null;
        }
      };

      const data =
        tryParse(() => JSON.parse(decodeURIComponent(escape(atob(encoded))))) ||
        tryParse(() => JSON.parse(atob(encoded))) ||
        tryParse(() => window.lzwCompress?.unpack(encoded)) ||
        tryParse(() => window.lzwCompress?.unpack(atob(encoded)));

      if (!data || typeof data !== 'object') {
        // Возможно lzwCompress ещё не подгрузился — попробуем позже
        riseLoading = false;
        return null;
      }

      const map = new Map();
      const seen = new Set();
      // Приоритет: q.correct (строка/массив) -> q.correctAnswers -> a.correct (только если нет q.correct)
      // В Rise 360 при смене ответа автором на другой, у старого варианта остаётся устаревшее a.correct: true
      const getCorrectOpts = (q, opts) => {
        if (typeof q.correct === 'string' && q.correct) {
          return opts.filter(a => a.id != null && a.id === q.correct);
        }
        if (Array.isArray(q.correct) && q.correct.length) {
          return opts.filter(a => a.id != null && q.correct.includes(a.id));
        }
        if (Array.isArray(q.correctAnswers) && q.correctAnswers.length) {
          return opts.filter(a => a.id != null && q.correctAnswers.includes(a.id));
        }
        return opts.filter(a => a.correct === true || a.correct === 'true' || a.isCorrect === true);
      };

      (function walk(obj) {
        if (!obj || typeof obj !== 'object' || seen.has(obj)) return;
        seen.add(obj);
        const opts = obj.answers || obj.choices;
        if (Array.isArray(opts) && opts.length && (obj.title || obj.question)) {
          const qKey = norm(stripHtml(obj.title || obj.question));
          const correctList = getCorrectOpts(obj, opts)
            .map(a => norm(stripHtml(a.title || a.text || a.label)));
          if (qKey && correctList.length) map.set(qKey, correctList);
        }
        for (const val of Object.values(obj)) walk(val);
      })(data);

      riseMap = map;
      log(`Rise answers loaded: ${map.size} questions`);
    } catch (e) {
      warn('Rise answers load error:', e);
      riseLoadFailed = true;
    } finally {
      riseLoading = false;
    }
    return riseMap;
  }

  // ---- Generic SCORM fallback (не-Rise) ----
  const SELECTORS_CORRECT = [
    '[data-correct="true"]','[data-answer="true"]','[data-is-correct="true"]',
    '[data-choice-correct="true"]','.correct','.is-correct','.right',
    '.answer-correct','.choice.correct','.option.correct',
    '.quiz-answer.correct','.mc-answer.correct','[aria-checked="true"][data-correct]'
  ];
  const isMarkedCorrect = el => SELECTORS_CORRECT.some(s => {
    try { return el.matches(s); } catch { return false; }
  });

  const OPTION_SEL = [
    'button','[role="radio"]','[role="checkbox"]','[role="button"]',
    'input[type=radio]','input[type=checkbox]','label','li',
    '.choice','.option','.answer'
  ].join(',');

  const HEADER_TAGS = new Set(['HEADER','NAV','H1','H2','H3','H4','H5','H6']);
  function isHeaderLike(el) {
    if (HEADER_TAGS.has(el.tagName)) return true;
    const cls = ((typeof el.className === 'string' ? el.className : '') + ' ' + (el.id || '')).toLowerCase();
    if (/\b(nav|header|menu|breadcrumb|toolbar|sidebar|lesson-?list)\b/.test(cls)) return true;
    if (el.querySelector('header, nav, h1')) return true;
    return false;
  }

  function isRealQuizBlock(el) {
    if (isHeaderLike(el)) return false;
    if (el.querySelector('.correct, [data-correct="true"], [data-correct-answer]')) return true;
    if (el.querySelectorAll('input[type=radio], input[type=checkbox]').length >= 2) return true;
    if (el.querySelector('[data-choice], .choice, .answer-option, .mc-answer')) return true;
    if (el.querySelectorAll('[role="radio"],[role="checkbox"]').length >= 2) return true;
    return false;
  }

  function findGenericBlocks() {
    const roots = [document, ...deepQueryAll('*').filter(e => e.shadowRoot).map(e => e.shadowRoot)];
    const blocks = [];
    for (const r of roots) {
      let all = [];
      try { all = [...r.querySelectorAll('*')]; } catch {}
      for (const el of all) {
        if (!el.querySelectorAll) continue;
        const opts = el.querySelectorAll(OPTION_SEL);
        if (opts.length < 2 || opts.length > 12) continue;
        if (blocks.some(b => b.contains(el) || el.contains(b))) continue;
        if (!isRealQuizBlock(el)) continue;
        const visible = [...opts].filter(o => o.getClientRects().length > 0);
        if (visible.length < 2) continue;
        blocks.push(el);
      }
    }
    return blocks;
  }

  // ---- Кнопки навигации ----
  const FINAL_SUBMIT_RE = /(submit\s*(quiz|test|attempt|all)|finish(\s*attempt)?|end\s*(attempt|quiz|test)|сдать|завершить\s*(тест|попытк|квиз|экзамен)|итогов)/i;
  const ADVANCE_RE      = /^(next|далее|дальше|continue|продолж|submit|провер|ответить|check\s*answer|submit\s*answer|done|ок|ok)$/i;
  const FEEDBACK_CONTINUE_RE = /^(continue|next|продолж|далее|дальше|got\s*it)$/i;

  function findAdvanceButton(scope = document) {
    const btns = scope === document
      ? deepQueryAll('button,a,[role="button"],input[type=button],input[type=submit]')
      : [...scope.querySelectorAll('button,a,[role="button"],input[type=button],input[type=submit]')];

    return btns.find(el => {
      if (!isClickable(el)) return false;
      const label = (el.textContent || el.value || '').trim();
      if (FINAL_SUBMIT_RE.test(label) && !(window.__SWILL_FAST__ && !window.__SWILL_SAFE__)) return false;
      return ADVANCE_RE.test(label);
    });
  }

  function findFinalSubmitButton(scope = document) {
    const btns = scope === document
      ? deepQueryAll('button,a,[role="button"],input[type=button],input[type=submit]')
      : [...scope.querySelectorAll('button,a,[role="button"],input[type=button],input[type=submit]')];

    return btns.find(el => {
      if (!isClickable(el)) return false;
      return FINAL_SUBMIT_RE.test((el.textContent || el.value || '').trim());
    });
  }

  function trySkipFeedback(scope = document) {
    const btns = (scope === document
      ? deepQueryAll('button,[role="button"],a')
      : [...scope.querySelectorAll('button,[role="button"],a')]
    ).filter(isClickable);

    const cont = btns.find(el => FEEDBACK_CONTINUE_RE.test((el.textContent || el.value || '').trim()));
    if (cont) {
      try {
        cont.click();
        log('feedback skip →', (cont.textContent || '').trim());
        return true;
      } catch {}
    }
    return false;
  }

  // ---- State ----
  let solvedCount = 0;
  let quizSolvedCount = 0;
  let hadRiseQuiz = false;
  let quizReported = false;
  const solvedBlocks = new WeakSet();
  let waitingFor = null;
  let currentQ = null;

  let lastSubmitHash = null;
  let lastSubmitTime = 0;
  let stuckCounter = 0;
  const SUBMIT_COOLDOWN_MS = 2500;

  // ---- Progress / Result reporting ----
  function readScormProgress() {
    let w = window;
    for (let depth = 0; depth < 8 && w; depth++) {
      try {
        if (w.API_1484_11?.GetValue) {
          const get = k => { try { return w.API_1484_11.GetValue(k) || ''; } catch { return ''; } };
          const raw = get('cmi.score.raw');
          const max = get('cmi.score.max');
          const scaled = get('cmi.score.scaled');
          const comp = get('cmi.completion_status');
          const succ = get('cmi.success_status');
          if (raw || scaled || comp || succ) {
            return { version: '2004', raw, max, scaled, status: [comp, succ].filter(Boolean).join('/') };
          }
        }
        if (w.API?.LMSGetValue) {
          const get = k => { try { return w.API.LMSGetValue(k) || ''; } catch { return ''; } };
          const raw = get('cmi.core.score.raw');
          const max = get('cmi.core.score.max');
          const st  = get('cmi.core.lesson_status');
          if (raw || st) {
            return { version: '1.2', raw, max, status: st };
          }
        }
        if (w === w.parent) break;
        w = w.parent;
      } catch {
        break;
      }
    }
    return null;
  }

  function readDomQuizResult() {
    const container = document.querySelector('[class*="quiz-results"], [class*="quiz__results"], .quiz, main, #app') || document.body;
    const text = (container?.innerText || container?.textContent || '').replace(/\s+/g, ' ').trim();
    if (!text) return null;

    const scoreMatch = text.match(/your\s*score\s*(\d{1,3}(?:\.\d+)?)\s*%/i);
    const pctMatch = scoreMatch || text.match(/\b(\d{1,3}(?:\.\d+)?)\s*%/);
    const passMatch = text.match(/passing\s*(\d{1,3}(?:\.\d+)?)\s*%/i);
    const fracMatch = text.match(/\b(\d+)\s*\/\s*(\d+)\b/);
    const statusMatch = text.match(/\b(passed|failed|completed?|пройден[оа]?|не\s*пройден[оа]?)\b/i);

    if (!pctMatch && !fracMatch && !statusMatch) return null;
    return {
      percent: pctMatch ? `${pctMatch[1]}%${passMatch ? ` (проходной ${passMatch[1]}%)` : ''}` : null,
      fraction: fracMatch ? `${fracMatch[1]}/${fracMatch[2]}` : null,
      status: statusMatch ? statusMatch[1] : null
    };
  }

  function reportProgress(reason = 'итог') {
    const dom = readDomQuizResult();
    const scorm = readScormProgress();
    const totalHint = riseMap?.size ? ` (в курсе вопросов: ${riseMap.size})` : '';
    const parts = [`решено: ${quizSolvedCount || solvedCount}${totalHint}`];

    if (dom) {
      const domStr = [dom.percent, dom.fraction, dom.status].filter(Boolean).join(' · ');
      if (domStr) parts.push(`экран: ${domStr}`);
    }
    if (scorm) {
      const score = scorm.raw
        ? (scorm.max ? `${scorm.raw}/${scorm.max}` : `${scorm.raw}`)
        : (scorm.scaled ? `${Math.round(Number(scorm.scaled) * 100)}%` : '');
      const scormStr = [score, scorm.status].filter(Boolean).join(' · ');
      if (scormStr) parts.push(`SCORM ${scorm.version}: ${scormStr}`);
    }

    const summary = parts.join(' | ');
    console.log(`%c[${TAG}] 📊 Прогресс (${reason}): ${summary}`, 'color:#0f0;font-weight:bold');
    status(`done · ${summary}`, '#0f0');
    return summary;
  }

  function computeStateHash(scope = document) {
    const checked = [...scope.querySelectorAll('input:checked,[aria-checked="true"],[aria-selected="true"]')]
      .map(e => (e.textContent || e.value || '').trim().slice(0, 40))
      .sort().join('|');
    const cardText = scope === document
      ? findGenericBlocks().map(b => shortText(b, 120)).sort().join('||')
      : shortText(scope, 200);
    return (checked + '::' + cardText).slice(0, 600);
  }

  // ---- Solve Rise active card ----
  async function solveRiseCard(card) {
    const nextBtn = card.querySelector('.quiz-card__next button');
    if (isClickable(nextBtn)) return false; // Уже отвечено, ждём NEXT

    const titleEl = card.querySelector('.quiz-card__title');
    const qText = norm(titleEl?.textContent || '');
    if (!qText) return false;

    const map = await ensureRiseAnswers();
    if (!map) {
      waitingFor = shortText(titleEl, 60);
      return false;
    }

    const expected = map.get(qText);
    if (!expected || !expected.length) {
      waitingFor = shortText(titleEl, 60);
      return false;
    }

    const wraps = [...card.querySelectorAll('.quiz-multiple-choice-option-wrap, .quiz-multiple-response-option-wrap')];
    let clicked = 0;
    let matchedAlreadyChecked = 0;

    for (const wrap of wraps) {
      const opt = wrap.querySelector('[role="radio"],[role="checkbox"],input');
      const labelEl = wrap.querySelector(
        '.quiz-multiple-choice-option__label, .quiz-multiple-response-option__text, .quiz-multiple-choice-option__text'
      ) || wrap;
      const optText = norm(labelEl.textContent || '');
      if (!opt || !optText || opt.getAttribute('aria-disabled') === 'true') continue;

      const isExpected = expected.includes(optText);
      const alreadyChecked = opt.getAttribute('aria-checked') === 'true' || opt.checked;
      const isCheckbox = opt.getAttribute('role') === 'checkbox' || opt.type === 'checkbox';

      if (isExpected) {
        if (alreadyChecked) {
          matchedAlreadyChecked++;
        } else {
          clickEl(opt);
          clicked++;
          await sleep(30);
        }
      } else if (isCheckbox && alreadyChecked) {
        // Снимаем лишнюю галочку в multiple-response
        clickEl(opt);
        clicked++;
        await sleep(30);
      }
    }

    if (clicked > 0 || matchedAlreadyChecked > 0) {
      solvedBlocks.add(card);
      if (clicked > 0) {
        solvedCount++;
        quizSolvedCount++;
        currentQ = shortText(titleEl, 100);
        log(`solved[${solvedCount}]:`, currentQ, '→', clicked);
      }
      waitingFor = null;
      await sleep(80);
      return true;
    }
    return false;
  }

  // ---- Solve generic (non-Rise) ----
  async function solveGeneric() {
    const blocks = findGenericBlocks();
    let acted = false;
    for (const block of blocks) {
      if (solvedBlocks.has(block)) continue;
      const opts = [...block.querySelectorAll(OPTION_SEL)];
      const marked = opts.filter(isMarkedCorrect);
      if (marked.length) {
        marked.forEach(clickEl);
        solvedBlocks.add(block);
        solvedCount++;
        currentQ = shortText(block);
        log(`solved[${solvedCount}]:`, currentQ, '→', marked.length);
        acted = true;
        waitingFor = null;
        await sleep(80);
      } else {
        waitingFor = shortText(block, 60);
      }
    }
    return acted;
  }

  async function tryAdvanceButton(btn, scope) {
    const label = (btn.textContent || btn.value || '').trim();
    const hash  = label + '::' + computeStateHash(scope);
    const now   = Date.now();

    if (hash === lastSubmitHash) {
      if (now - lastSubmitTime < SUBMIT_COOLDOWN_MS) {
        await sleep(150);
        return false;
      }
      stuckCounter++;
      if (stuckCounter >= 4) {
        warn('stuck: кнопка не меняет состояние после 4 попыток. Пауза.');
        status('stuck — нажми бейдж чтобы продолжить', '#f80');
        running = false;
        return false;
      }
    } else {
      stuckCounter = 0;
    }

    log('→ advance:', label);
    try { btn.click(); } catch {}
    lastSubmitHash = hash;
    lastSubmitTime = now;

    await sleep(180);
    trySkipFeedback(scope);
    return true;
  }

  // ---- Main loop ----
  async function loop() {
    if (loopActive) return;
    loopActive = true;
    try {
      let ticks = 0;
      const TICK = window.__SWILL_FAST__ ? 50 : 100;

      while (running) {
      const riseCard = document.querySelector('.quiz-card.quiz-card--active');

      if (riseCard) {
        hadRiseQuiz = true;
        quizReported = false;

        if (!solvedBlocks.has(riseCard)) {
          await solveRiseCard(riseCard);
        }
        await sleep(TICK);

        status(`active · solved: ${quizSolvedCount} · Rise card`);

        const nextBtn = riseCard.querySelector('.quiz-card__next button');
        const submitBtn = riseCard.querySelector('.quiz-card__submit button');
        const hasSelection = [...riseCard.querySelectorAll('input:checked,[aria-checked="true"],[aria-selected="true"]')]
          .some(el => el.getClientRects().length > 0);

        const actionBtn = isClickable(nextBtn)
          ? nextBtn
          : (hasSelection && isClickable(submitBtn) ? submitBtn : null);

        if (actionBtn) {
          await tryAdvanceButton(actionBtn, riseCard);
        } else {
          stuckCounter = 0;
        }
      } else {
        if (hadRiseQuiz && !quizReported) {
          await sleep(500);
          if (!document.querySelector('.quiz-card.quiz-card--active')) {
            reportProgress('квиз завершён');
            quizReported = true;
            hadRiseQuiz = false;
            quizSolvedCount = 0;
          }
          continue;
        }

        // Не Rise: проверяем только если есть потенциальные контролы квиза
        const hasQuizDom = document.querySelector('input[type=radio], input[type=checkbox], [role="radio"], [role="checkbox"], .correct, [data-correct="true"]');
        if (!hasQuizDom) {
          if (!quizReported) status('idle', '#888', false);
          await sleep(300);
          continue;
        }

        await solveGeneric();
        await sleep(TICK);

        const blocks  = findGenericBlocks();
        const markers = deepQueryAll(SELECTORS_CORRECT.join(','))
          .filter(e => e.getClientRects().length > 0).length;

        if (blocks.length === 0 && solvedCount === 0) {
          status('idle', '#888', false);
        } else {
          status(`active · solved: ${solvedCount} · blocks: ${blocks.length} · markers: ${markers}`);
        }

        const anyChecked = blocks.some(b =>
          [...b.querySelectorAll('input:checked,[aria-checked="true"],[aria-selected="true"],.selected,.chosen')]
            .some(el => el.getClientRects().length > 0)
        );

        if (anyChecked) {
          const btn = findAdvanceButton();
          if (btn) {
            await tryAdvanceButton(btn, document);
          }
        } else {
          stuckCounter = 0;
        }
      }

      if (++ticks % 20 === 0) {
        const finalBtn = findFinalSubmitButton();
        if (finalBtn && !(window.__SWILL_FAST__ && !window.__SWILL_SAFE__)) {
          const label = (finalBtn.textContent || finalBtn.value || '').trim();
          reportProgress('готов к отправке');
          status(`READY · final "${label}" — жми вручную`, '#ff0');
          running = false;
        } else if (waitingFor) {
          log(`waiting · "${waitingFor}"`);
        }
      }
    }
    } finally {
      loopActive = false;
    }
  }

  window.addEventListener('message', e => {
    if (e.source !== window || !e.data || e.data.__swill !== true) return;
    if (e.data.type === 'SET_ENABLED') {
      setEnabled(e.data.enabled);
    }
  });

  // ---- Public API ----
  window.__SWILL_TOGGLE__ = () => window.postMessage({ __swill: true, type: 'REQUEST_TOGGLE' }, '*');
  window.__SWILL_DIAG__ = () => ({
    version: VERSION,
    url: location.href, origin: location.origin,
    riseMode: !!document.querySelector('.quiz-card.quiz-card--active'),
    riseAnswersLoaded: riseMap ? riseMap.size : 0,
    blocks: document.querySelector('.quiz-card.quiz-card--active') ? 1 : findGenericBlocks().length,
    markers: deepQueryAll(SELECTORS_CORRECT.join(',')).length,
    advance:     (findAdvanceButton()?.textContent || '').trim() || null,
    finalSubmit: (findFinalSubmitButton()?.textContent || '').trim() || null,
    solved: solvedCount, running, currentQ, waitingFor,
    submitHash: lastSubmitHash?.slice(0, 80),
    stuck: stuckCounter,
    iframes: [...document.querySelectorAll('iframe')].map(f => f.src),
    scripts: [...document.scripts].map(s => s.src || '<inline>').slice(0, 20)
  });

  window.__SWILL_STATUS__ = () => ({
    version: VERSION, solved: solvedCount, running,
    riseAnswersLoaded: riseMap ? riseMap.size : 0,
    currentQ, waitingFor, stuck: stuckCounter
  });

  log(`v${VERSION} loaded in`, location.href);
  log('fast: __SWILL_FAST__=true | safe-final: __SWILL_SAFE__=true (блокирует финальный Submit)');
  window.postMessage({ __swill: true, type: 'READY' }, '*');
})();
