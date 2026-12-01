(function (P) {
  'use strict';

  const app = document.getElementById('app');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const { t, money } = P.I18n;
  const key = 'perekup.motion';
  const ease = 'cubic-bezier(.2,.8,.2,1)';
  const running = new Set();
  const find = selector => app.querySelector(selector);
  let saved, layer, cashFrame, thread, maskId = 0, listingExit, zipRun;
  try { saved = JSON.parse(localStorage.getItem(key)); }
  catch { /* Motion still works without storage. */ }
  let fast = saved?.fast === true;
  const repairs = { ...saved?.repairs };
  const speed = () => fast ? .5 : 1;
  const practice = type => repairs[type] >= 5 ? .5 : 1;
  const time = ms => ms * speed();

  function persist() {
    try { localStorage.setItem(key, JSON.stringify({ fast, repairs })); }
    catch { /* Keep the setting for this visit. */ }
  }

  function practiced(type) {
    if (practice(type) === .5) return;
    repairs[type] = (Number(repairs[type]) || 0) + 1;
    persist();
  }

  function buzz(pattern) {
    if (!reduced.matches && typeof navigator.vibrate === 'function' && navigator.userActivation?.hasBeenActive !== false) {
      navigator.vibrate(pattern);
    }
  }

  document.documentElement.toggleAttribute('data-motion-fast', fast);
  app.addEventListener('change', ({ target }) => {
    if (!target.matches('.motion-fast')) return;
    fast = target.checked;
    document.documentElement.toggleAttribute('data-motion-fast', fast);
    persist();
    buzz(8);
  });

  reduced.addEventListener('change', () => {
    if (!reduced.matches) return;
    for (const animation of running) animation.cancel();
    layer?.remove();
    layer = undefined;
    cancelAnimationFrame(cashFrame);
    const cash = find('.balance-value');
    if (cash) cash.textContent = money(P.State.value.cash);
  });

  function play(node, frames, duration, options, done) {
    const animation = node.animate(frames, { duration, easing: ease, ...options });
    running.add(animation);
    const finish = () => { running.delete(animation); done?.(); };
    animation.finished.then(finish, finish);
    return animation;
  }

  function fxLayer() {
    if (!layer) {
      layer = document.createElement('div');
      layer.className = 'fx-layer';
      layer.inert = true;
      layer.setAttribute('aria-hidden', 'true');
      document.body.append(layer);
    }
    return layer;
  }

  function place(node, { left, top, width, height }) {
    node.classList.add('fx-item');
    Object.assign(node.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
    fxLayer().append(node);
    return node;
  }

  const box = (left, top, width, height) => ({ left, top, width, height });
  const center = rect => [rect.left + rect.width / 2, rect.top + rect.height / 2];
  const move = (x, y) => `translate(${x}px,${y}px)`;
  const leave = (node, frames, ms) => play(node, frames, ms, undefined, () => node.remove());

  function decoration(kind, rect) {
    const node = document.createElement('i');
    node.className = kind;
    return place(node, rect);
  }

  function svgAt(rect, viewBox, content = '') {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', viewBox);
    svg.classList.add('fx-svg');
    svg.innerHTML = content;
    return place(svg, rect);
  }

  function mark(rect, kind, ms) {
    const [x, y] = center(rect);
    const drawing = kind === 'ok' ? 'M5 12l4 4 9-9' : 'M14 2l-9 12h7l-2 8 9-12h-7z';
    const svg = svgAt(box(x - 13, y - 13, 26, 26), '0 0 24 24', `<path class="fx-${kind}" d="${drawing}"/>`);
    leave(svg, [{ transform: 'scale(.6)', opacity: 1 }, { transform: 'scale(1.25)', opacity: 0 }], ms);
  }

  function invert(first, last) {
    return `${move(first.left - last.left, first.top - last.top)} scale(${first.width / last.width},${first.height / last.height})`;
  }

  const parents = { workshop: 'feed', bench: 'garage', repair: 'garage', post: 'garage', dialog: 'chats', dream: 'workshop', listing: 'feed' };
  const tabs = ['feed', 'garage', 'chats', 'workshop'];

  function transition(previous, to, lotId) {
    if (!previous || reduced.matches) return;
    const from = previous.classList[1].slice(0, -7);
    if (from === to) {
      if (to === 'dialog') {
        const count = previous.querySelectorAll('.message').length;
        return () => Array.from(app.querySelectorAll('.dialog-log .message')).slice(count)
          .forEach(message => play(message, [{ transform: move(0, 8), opacity: 0 }, { transform: 'none', opacity: 1 }], time(160)));
      }
      if (to !== 'feed') return;
      const filter = find('.feed-filters').dataset.motionFilter;
      const seen = new Set(Array.from(previous.querySelectorAll('.lot-card'), card => card.dataset.value));
      return () => {
        if (find('.feed-filters').dataset.motionFilter !== filter) return;
        Array.from(app.querySelectorAll('.lot-card')).filter(card => !seen.has(card.dataset.value)).slice(0, 6)
          .forEach((card, i) => play(card, [{ transform: move(0, 8), opacity: 0 }, { transform: 'none', opacity: 1 }],
            time(150), { delay: time(i * 30), fill: 'backwards' }));
      };
    }

    const lot = () => find(`.lot-card[data-value="${CSS.escape(lotId || '')}"]`);
    const first = to === 'listing' ? lot()?.getBoundingClientRect() : null;
    const article = from === 'listing' && to === 'feed' ? find('.listing-card') : null;
    const articleRect = article?.getBoundingClientRect();
    const natural = article && box(articleRect.left, articleRect.top, article.offsetWidth, article.offsetHeight);
    const back = parents[from] === to || (tabs.includes(to) && tabs.indexOf(from) > tabs.indexOf(to));
    return () => {
      if (to === 'listing') listingExit?.cancel();
      if (first?.width) {
        const next = find('.listing-card');
        play(next, [{ transform: invert(first, next.getBoundingClientRect()) }, { transform: 'none' }], time(220));
        return;
      }
      const cell = article && lot();
      if (cell && natural.width && natural.height) {
        listingExit?.cancel();
        const ghost = place(article.cloneNode(true), natural);
        listingExit = leave(ghost, [{ transform: invert(articleRect, natural), opacity: 1 },
          { transform: invert(cell.getBoundingClientRect(), natural), opacity: 0 }], time(180));
        return;
      }
      play(find('.screen'), [{ transform: move(0, back ? -12 : 12), opacity: 0 }, { transform: 'none', opacity: 1 }], time(200));
    };
  }

  function particles(kind, count, from, flight, duration) {
    const room = 12 - fxLayer().querySelectorAll('.fx-particle').length;
    for (let i = 0; i < Math.min(room, count); i++) {
      const [dx, dy, arc, delay] = flight(i);
      const node = decoration(`fx-particle fx-${kind}`, box(from[0] - 5, from[1] - 5, 10, 10));
      for (const [name, value] of Object.entries({ dx, dy, mx: dx * .5, my: dy * .5 - arc })) {
        node.style.setProperty(`--${name}`, `${value}px`);
      }
      node.style.setProperty('--fx-duration', `${time(duration)}ms`);
      node.style.setProperty('--fx-delay', `${time(delay)}ms`);
      node.addEventListener('animationend', () => node.remove(), { once: true });
    }
  }

  function levelUp() {
    const rect = app.getBoundingClientRect();
    leave(decoration('fx-level-edge', rect), [{ opacity: 1 }, { opacity: 0 }], time(450));
    particles('burst', 12, center(rect), i => {
      const angle = i * Math.PI / 6;
      const distance = 62 + (i % 4) * 19;
      return [Math.cos(angle) * distance, Math.sin(angle) * distance, 0, 0];
    }, 450);
  }

  function sale(rect, previousCash, total) {
    if (reduced.matches) return;
    const wallet = find('.balance svg');
    if (!wallet) return;
    if (rect) {
      const [x, y] = center(rect);
      const [targetX, targetY] = center(wallet.getBoundingClientRect());
      particles('coin', 5, [x, y], i => [targetX - x, targetY - y, 15 + i * 9, i * 20], 350);
    }

    const start = performance.now();
    const duration = time(300);
    cancelAnimationFrame(cashFrame);
    function tick(now) {
      const display = find('.balance-value');
      if (!display || P.State.value.cash !== total) return;
      const progress = Math.max(0, Math.min(1, (now - start) / duration));
      display.textContent = money(previousCash + (total - previousCash) * progress);
      if (progress < 1) cashFrame = requestAnimationFrame(tick);
    }
    tick(start);
  }

  const drawing = (item, i) => !reduced.matches && thread?.item === item &&
    thread.left === item.defects.length && thread.pending.has(i);

  function drawThread(item, left, index, defect, rect, from, to, pace) {
    if (thread?.item !== item || thread.left !== left) thread = { item, left, pending: new Set(), start: -Infinity };
    const seam = thread;
    const now = performance.now();
    const delay = defect === 'tear' ? Math.max(0, seam.start + 60 * pace - now) : 0;
    seam.start = now + delay;
    const line = () => find(`.repair-thread[data-fx-stitch="${index}"]`);
    seam.pending.add(index);
    if (drawing(item, index)) line()?.classList.add('fx-pending');

    const x = rect.left + from.x * rect.width / 100;
    const y = rect.top + from.y * rect.height / 100;
    const dx = (to.x - from.x) * rect.width / 100;
    const dy = (to.y - from.y) * rect.height / 100;
    const length = Math.hypot(dx, dy);
    const id = `fx-thread-${++maskId}`;
    const svg = svgAt(box(x, y - 8, length, 16), `0 -8 ${length} 16`,
      `<mask id="${id}" maskUnits="userSpaceOnUse" x="-2" y="-8" width="${length + 4}" height="16"><rect width="${length + 2}" y="-8" height="16" fill="white"/></mask>
       <path class="fx-thread" d="M0 0H${length}" mask="url(#${id})"/><path class="fx-needle" d="M-5 2L6-2m-11 4 2-.7"/>`);
    svg.style.transformOrigin = '0 50%';
    svg.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
    const options = { delay, fill: 'backwards' };
    // Move the mask rather than animating the stroke itself.
    play(svg.querySelector('mask rect'), [{ transform: move(-length - 3, 0) }, { transform: 'none' }], 180 * pace, options, () => {
      svg.remove();
      seam.pending.delete(index);
      if (thread === seam && item.defects.length === left) line()?.classList.remove('fx-pending');
    });
    play(svg.querySelector('.fx-needle'), [{ transform: 'none', opacity: 0 }, { offset: .16, transform: move(length * .16, 0), opacity: 1 },
      { transform: move(length, 0), opacity: 1 }], 180 * pace, options);
  }

  function zipper(rect, step, pace) {
    zipRun?.cancel();
    const [x] = center(rect);
    const svg = svgAt(box(x - 10, rect.top + rect.height * .32, 20, rect.height * .36), '0 0 20 100',
      '<path class="fx-zip-track" d="M10 8v84m-3-84v84m6-84v84"/><rect class="fx-zip-slider" x="5" y="10" width="10" height="16" rx="3"/>');
    const positions = step % 2 ? [0, 64, 0] : [64, 0, 64];
    zipRun = play(svg.querySelector('.fx-zip-slider'), positions.map(y => ({ transform: move(0, y) })), 150 * pace,
      { iterations: 3, easing: 'linear' }, () => svg.remove());
  }

  function clothing(control, item, action, value) {
    const [defect] = item.defects;
    const left = item.defects.length;
    const step = item.repairStep;
    const index = Number(value);
    const pace = speed() * practice(defect);
    const path = !reduced.matches && action === 'repair-tap' && value !== '' ? find(`.repair-thread[data-fx-stitch="${index}"]`) : null;
    const points = path && [path.getPointAtLength(0), path.getPointAtLength(path.getTotalLength())];
    const seam = path && find('.repair-seam polyline').getAttribute('points');
    const target = !reduced.matches && action === 'repair-tap' ? control.getBoundingClientRect() : null;
    return notice => {
      const done = item.defects.length < left;
      const accepted = done || item.repairStep !== step;
      const wrong = accepted && action === 'repair-tap' && defect === 'tear' && index !== step;
      if (!reduced.matches && accepted) {
        const art = find('.repair-art')?.getBoundingClientRect();
        if (art) {
          if (points) drawThread(item, left, index, defect, art, ...points, pace);
          if (action === 'repair-tap' && defect === 'zipper') zipper(art, step, pace);
          if (wrong && seam) {
            const red = svgAt(art, '0 0 100 100', `<polyline class="fx-seam-error" points="${seam}"/>`);
            leave(red, [{ transform: 'none', opacity: 1 }, { transform: 'scale(.96)', opacity: 0 }], 120 * pace);
          }
          if (done && !wrong) mark(target || art, 'ok', 180 * pace);
        }
      }
      if (done) practiced(defect);
      if (wrong || notice === t('sliderBroken')) return 'error';
      if (done) return 'ok';
    };
  }

  function svgShot(node) {
    if (!node) return;
    const { x, y, width, height } = node.getBBox();
    const rect = node.getBoundingClientRect();
    const machine = node.ownerSVGElement.style.getPropertyValue('--machine');
    return () => {
      const svg = svgAt(rect, `${x} ${y} ${width} ${height}`);
      svg.style.setProperty('--machine', machine);
      svg.append(node.cloneNode(true));
      return svg;
    };
  }

  function bench(control, item, action, value) {
    const b = item.bench;
    const { step, screws, harm } = b;
    const { fault, repairCredited } = item;
    const pace = speed() * practice('bench');
    const shot = !reduced.matches && (action === 'bench-cover' ? svgShot(find('.case-skin')) :
      action === 'bench-screw' || action === 'bench-connector' ? svgShot(control.querySelector('.hot-art')) : null);
    return notice => {
      const repaired = action === 'bench-install' && notice === t('installed') && ((fault && !item.fault) || (harm && !b.harm));
      const short = notice === t('boardShort');
      if (!reduced.matches) {
        if (action === 'bench-screw' && shot && screws !== b.screws && (screws & (1 << Number(value)))) {
          const screw = shot();
          const [x, y] = center(screw.getBoundingClientRect());
          const tail = find('.machine-tail').getBoundingClientRect();
          const trayX = tail.right - 29;
          const trayY = tail.top + tail.height / 2;
          leave(decoration('fx-screw-tray', box(trayX - 10, trayY - 4, 20, 8)), [{ opacity: 1 }, { opacity: 0 }], 200 * pace);
          leave(screw, [{ transform: `${move(0, 0)} rotate(0deg) scale(1)`, opacity: 1 },
            { offset: .32, transform: `${move(0, 0)} rotate(180deg) scale(1)`, opacity: 1 },
            { transform: `${move(trayX - x, trayY - y)} rotate(180deg) scale(.45)`, opacity: 0 }], 200 * pace);
        }
        if (action === 'bench-cover' && step !== b.step) {
          const open = b.step === 'open';
          const cover = open ? shot?.() : find('.case-skin');
          const frames = [{ transform: 'none', opacity: 1 }, { transform: move(20, 0), opacity: 0 }];
          if (cover && open) leave(cover, frames, 220 * pace);
          else if (cover) play(cover, frames.reverse(), 220 * pace);
        }
        if (action === 'bench-connector' && step === 'open' && b.step === 'safe' && shot) {
          const plug = shot();
          leave(plug, [{ opacity: 1 }, { opacity: 0 }], 120 * pace);
          mark(plug.getBoundingClientRect(), 'spark', 120 * pace);
        }
        const device = find('.bench-device');
        if (short && device) {
          const flash = decoration('fx-board-error', device.getBoundingClientRect());
          leave(flash, [{ opacity: 1 }, { opacity: 0 }], 120 * pace);
          play(device, [0, -3, 3, -2, 2, 0].map(x => ({ transform: move(x, 0) })), 180 * pace);
        }
        if (repaired) {
          const part = find(`[data-action="bench-part"][data-value="${CSS.escape(b.selected)}"] .hot-art`);
          if (part) mark(part.getBoundingClientRect(), 'ok', 180 * pace);
        }
      }
      if (!repairCredited && item.repairCredited) practiced('bench');
      if (short || (action === 'bench-cover' && step === b.step)) return 'error';
      if (repaired || (action === 'bench-power' && b.result === 'works')) return 'ok';
    };
  }

  const errors = new Set(['noCash', 'garageFull', 'lotExpired', 'lotGone', 'needFoot', 'needCover', 'needMounts', 'needReconnect',
    'plugFirst', 'undoMounts', 'closeFirst', 'waterLoss', 'failedTest', 'needleNeeded', 'needThread', 'threadRanOut'].map(key => t(key)));
  const button = 'button:not(.lot-card):not(.repair-target):not(:disabled)';

  function action(control, item) {
    buzz(8);
    const { action: name, value } = control.dataset;
    const save = P.State.value;
    const { cash, level } = save;
    const repair = name.startsWith('bench-') && item?.bench ? bench(control, item, name, value) :
      (name === 'repair-tap' || name === 'buy-slider') && item?.defects?.length ? clothing(control, item, name, value) : null;
    return notice => {
      const result = repair?.(notice);
      if (!reduced.matches) {
        if (control.matches(button)) {
          const next = find(`${button}[data-action="${name}"][data-value="${CSS.escape(value || '')}"]`);
          if (next && next !== control) play(next, [{ transform: 'scale(.97)' }, { transform: 'none' }], time(90));
        }
        if (level < save.level) levelUp();
      }
      if (result === 'error' || errors.has(notice)) buzz([15, 40, 15]);
      else if (result === 'ok' || (cash > save.cash && /^(buy-|upgrade)/.test(name))) buzz(20);
    };
  }

  P.Motion = { action, transition, sale, practice, drawing, get fast() { return fast; } };
})(window.Perekup);
