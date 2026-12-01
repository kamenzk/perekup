(function (P) {
  'use strict';

  const S = P.State;
  const U = P.UI;
  const W = P.Workbench;
  const R = P.Repair;
  const F = P.Feed;
  const M = P.Motion;
  const D = P.Data;
  const C = P.Chat;
  const { t, lang, money } = P.I18n;
  const save = S.load();
  const app = document.getElementById('app');
  let screen = 'feed';
  let selected, dialog, chatTimer, garageStaleAt;
  let pct = 100, unreadFrom = -1;
  let lot;
  let notice = '';
  let filter = 'all';
  let feedTop = 0;
  let swipe;

  document.documentElement.lang = lang;
  document.title = t('title');

  function buyTool(tool) {
    const { tools, level } = S.value;
    if (!Object.hasOwn(D.tools, tool) || tools.includes(tool) || level < (D.toolLevels[tool] || 1) || !S.pay(D.tools[tool])) return false;
    tools.push(tool);
    return true;
  }

  function render(showNew = false) {
    const previous = app.querySelector('.screen');
    const oldLog = previous?.querySelector('.dialog-log');
    const logFocused = oldLog && oldLog === document.activeElement;
    const enter = M.transition(previous, screen, lot?.id);
    if (previous?.classList.contains('feed-screen')) feedTop = previous.scrollTop;
    let top = screen === 'feed' ? feedTop : 0;
    if (['listing', 'repair', 'workshop', 'chats', 'post', 'garage'].includes(screen) && previous?.classList.contains(`${screen}-screen`)) top = previous.scrollTop;
    let content;
    if (screen === 'garage') {
      const now = Date.now();
      garageStaleAt = save.garage.reduce((next, item) => {
        const at = C.staleAt(item);
        return at > now ? Math.min(next, at) : next;
      }, Infinity);
      content = U.garage(save, now);
    }
    else if (screen === 'workshop') content = U.workshop(save);
    else if (screen === 'dream') content = U.dream();
    else if (screen === 'bench' && selected) content = W.render(selected, notice);
    else if (screen === 'repair' && selected) content = R.render(selected, save.garage.indexOf(selected));
    else if (screen === 'post' && selected) content = C.post(selected, pct);
    else if (screen === 'chats') content = C.list(save);
    else if (screen === 'dialog' && dialog) content = C.dialog(dialog, unreadFrom);
    else if (screen === 'listing' && lot) content = F.listing(lot);
    else content = F.market(filter);

    const view = `<main class="screen ${screen}-screen">${content}${notice && screen !== 'bench' ? U.hint(notice) : ''}</main>`;
    app.innerHTML = screen === 'listing' ? view : U.header(save) + view + U.nav(screen, save);
    app.querySelector('.screen').scrollTop = top;
    if (screen === 'dialog') {
      const log = app.querySelector('.dialog-log');
      const divider = (!oldLog || showNew) && log.querySelector('.new-messages');
      log.scrollTop = divider ? divider.offsetTop : log.scrollHeight;
      if (logFocused) log.focus({ preventScroll: true });
    }
    enter?.();
  }

  function readDialog() {
    unreadFrom = dialog.unread ? dialog.messages.length - dialog.unread : -1;
    dialog.unread = 0;
  }

  function watchChats() {
    clearTimeout(chatTimer);
    const now = Date.now();
    const typingAt = screen === 'dialog' && !document.hidden && dialog.pendingAt && !app.querySelector('.chat-typing') ? dialog.typingAt : Infinity;
    const at = Math.min(C.nextAt(), typingAt, screen === 'garage' ? garageStaleAt : Infinity);
    if (Number.isFinite(at)) chatTimer = setTimeout(syncChats, Math.min(2147483647, Math.max(0, at - now)));
  }

  function syncChats() {
    const now = Date.now();
    const { cash, garage: { length } } = save;
    const visible = screen === 'dialog' && !document.hidden ? dialog : undefined;
    const changed = C.advance(visible, now);
    const feedChanged = [...changed].some(chat => chat.status === 'alreadySold');
    if (feedChanged) F.refresh();
    const unread = visible?.unread;
    if (unread) readDialog();
    if (changed.size || unread) S.save();
    const removed = save.garage.length !== length;
    if (removed && ['bench', 'repair', 'post'].includes(screen) && !save.garage.includes(selected)) {
      screen = 'garage';
      notice = '';
    }
    const typing = visible?.pendingAt && visible.typingAt <= now && !app.querySelector('.chat-typing');
    if ((screen === 'garage' && (removed || garageStaleAt <= now)) || (screen === 'chats' && changed.size) ||
        (visible && (unread || changed.has(visible) || typing)) ||
        (feedChanged && (screen === 'feed' || (screen === 'listing' && !F.live(lot))))) render(!!unread);
    else if (changed.size) {
      const badge = app.querySelector('.unread-badge');
      const count = C.unread(save);
      if (badge && Number(badge.textContent) !== count) badge.outerHTML = U.chatBadge(count);
      if (removed && screen !== 'listing') {
        app.querySelector('.nav [data-value="garage"] small').textContent = save.garage.length;
        const balance = app.querySelector('.balance');
        balance.setAttribute('aria-label', `${t('cashLabel')}: ${money(save.cash)}`);
        balance.querySelector('.balance-value').textContent = money(save.cash);
      }
    }
    if (cash < save.cash) {
      const anchor = changed.has(dialog) && dialog.status === 'sold' && app.querySelector('.dialog-head');
      M.sale(anchor ? anchor.getBoundingClientRect() : null, cash, save.cash);
    }
    watchChats();
  }

  function closeListing() {
    if (screen !== 'listing') return;
    screen = 'feed';
    notice = '';
    render();
    app.querySelector(`[data-action="open-lot"][data-value="${lot.id}"]`)?.focus({ preventScroll: true });
  }

  function loadMore() {
    if (!F.more()) return;
    S.save();
    render();
  }

  app.addEventListener('click', event => {
    const control = event.target.closest('[data-action]');
    if (!control) return;
    const { action, value } = control.dataset;
    const feedback = M.action(control, selected);
    if (action === 'close-lot') return closeListing();
    if (action === 'load-feed') {
      loadMore();
      return feedback();
    }
    const hadDream = S.dreamReady();
    const repairValue = selected?.forSale && (action.startsWith('bench-') || action === 'repair-tap') ? C.estimate(selected).amount : 0;
    notice = '';
    if (action === 'nav' && (value !== 'dream' || hadDream)) screen = value;
    if (['bench', 'repair', 'post'].includes(action)) {
      const item = save.garage[Number(value)];
      if (!item) return;
      selected = item;
      screen = action;
      if (screen === 'post') pct = C.percent(item);
      if (screen === 'repair' && item.sellerLie && item.defects[0]) {
        notice = t('sellerLieFound', { defect: t(item.defects[0]) });
        delete item.sellerLie;
      }
    }
    if (screen === 'post' && action === 'post-step') pct = C.clampPercent(pct + Number(value));
    if (screen === 'post' && action === 'publish') {
      C.publish(selected, pct);
      screen = 'garage';
    }
    if ((screen === 'chats' && action === 'open-chat') || (screen === 'listing' && action === 'write-lot')) {
      const next = screen === 'listing' ? C.openBuy(lot) : save.chats.find(chat => chat.id === Number(value));
      if (!next) return;
      dialog = next;
      readDialog();
      screen = 'dialog';
    }
    if (screen === 'dialog' && action === 'chat-reply') C.respond(dialog, value);
    if (screen === 'dialog' && action === 'close-chat') {
      event.preventDefault();
      C.dismiss(dialog);
      screen = 'chats';
    }
    if (screen === 'dialog' && action === 'buy-deal') {
      const result = C.buy(dialog);
      if (result && result !== 'lotBought') notice = t(result);
    }
    if (action === 'filter-feed') {
      filter = value;
      app.querySelector('.screen').scrollTop = 0;
    }
    if (action === 'wait-feed') S.tick(F.untilRefresh());
    if (action === 'open-lot') {
      lot = save.feed.lots.find(item => item.id === value && F.live(item));
      if (lot) screen = 'listing';
    }
    if (screen === 'bench' && action.startsWith('bench-')) {
      notice = W.run(selected, action.slice(6), value);
      if (selected.sellerLie && selected.fault && selected.bench.diagnosis === selected.fault) {
        notice = t('sellerLieFound', { defect: t(selected.fault) });
        delete selected.sellerLie;
      }
    }
    if (screen === 'repair' && action === 'repair-tap') notice = R.run(selected, value);
    if (screen === 'repair' && action === 'buy-slider') notice = R.buySlider(selected);
    if (repairValue && repairValue !== C.estimate(selected).amount) C.schedule(selected);
    if ((screen === 'repair' || screen === 'workshop') && action === 'buy-thread' && R.needsThread()) notice = t(R.buyThread() ? 'threadBought' : 'noCash');
    if (screen === 'workshop' && action === 'buy-tool' && Object.hasOwn(D.tools, value) && !save.tools.includes(value)) {
      notice = buyTool(value) ? t('toolBought', { tool: t(value) }) : t('noCash');
    }
    if (screen === 'workshop' && action === 'upgrade') notice = t(S.upgrade(value) ? 'upgradeBought' : S.upgradeStatus(value));
    if (!hadDream && S.dreamReady()) screen = 'dream';
    F.refresh();
    S.save();
    render();
    watchChats();
    feedback(notice);
    if (action === 'open-lot') app.querySelector('[data-action="close-lot"]')?.focus({ preventScroll: true });
    if (action === 'filter-feed') app.querySelector('.feed-filters [aria-pressed="true"]')?.focus({ preventScroll: true });
    if (action === 'repair-tap' && event.detail === 0) app.querySelector('.repair-target.next:not(:disabled), .repair-target:not(.stitch), .repair-screen .actions button')?.focus({ preventScroll: true });
    if (action === 'open-chat' || action === 'write-lot') app.querySelector('.dialog-head button')?.focus({ preventScroll: true });
    if (action === 'close-chat' || (action === 'nav' && value === 'chats' && control.closest('.dialog-head'))) {
      app.querySelector(`[data-action="open-chat"][data-value="${dialog.id}"]`)?.focus({ preventScroll: true });
    }
    if (action === 'chat-reply' && event.detail === 0) app.querySelector('.dialog-log')?.focus({ preventScroll: true });
    if (action === 'post-step' && event.detail === 0) (app.querySelector(`[data-action="post-step"][data-value="${value}"]:not(:disabled)`) ||
      app.querySelector('[data-action="post-step"]:not(:disabled)'))?.focus({ preventScroll: true });
  });

  app.addEventListener('scroll', ({ target }) => {
    if (screen === 'feed' && target === app.querySelector('.feed-screen') && target.scrollTop > 0 &&
        target.scrollHeight - target.clientHeight - target.scrollTop < 72) loadMore();
  }, true);

  app.addEventListener('touchstart', event => {
    swipe = screen === 'listing' && app.querySelector('.screen').scrollTop <= 1 && event.touches.length === 1 ? event.touches[0] : null;
  }, { passive: true });

  app.addEventListener('touchend', event => {
    const end = event.changedTouches[0];
    if (swipe && end && end.clientY - swipe.clientY > Math.max(72, Math.abs(end.clientX - swipe.clientX))) closeListing();
    swipe = null;
  }, { passive: true });

  app.addEventListener('keydown', event => {
    if (screen === 'listing' && event.key === 'Escape') closeListing();
    if (event.target.matches('svg [role="button"]') && ['Enter', ' '].includes(event.key)) {
      event.preventDefault();
      event.target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    }
  });

  const faultsFor = model => [...new Set(D.models[model].faults || Object.keys(D.defects))].map(key => D.defects[key]);

  function botRepair(item, act) {
    const step = (action, value) => act(W.run, item, action, value);
    const turnScrews = () => {
      for (let i = 0; i < W.screwCount; i++) step('screw', i);
    };
    for (const foot of W.feet) step('foot', foot);
    turnScrews();
    step('cover');
    step('connector');
    const matches = fault => Number(fault.symptoms.includes(item.symptom));
    for (const fault of faultsFor(item.model).sort((a, b) => matches(b) - matches(a))) {
      if (fault.test === 'tester' && !S.value.tools.includes('tester') && !act(buyTool, 'tester')) continue;
      step('tool', fault.test);
      step('part', fault.part);
      if (!item.bench.diagnosis) continue;
      for (const tool of D.defects[item.bench.diagnosis].tools) {
        if (!S.value.tools.includes(tool)) act(buyTool, tool);
      }
      step('mount');
      step('remove');
      if (item.bench.tray) step('install');
      step('mount');
      break;
    }
    step('connector');
    step('cover');
    turnScrews();
    for (const foot of W.feet) step('foot', foot);
    step('power');
  }

  function botMend(item, act) {
    while (item.defects.length) {
      const defect = item.defects[0];
      const stitching = D.mending.defects[defect].stitch;
      if (defect !== 'stain' && !S.value.tools.includes('needle') && !act(buyTool, 'needle')) return;
      if (item.zipBroken) {
        act(R.buySlider, item);
        if (item.zipBroken) return;
      } else {
        if (stitching && R.needsThread() && !act(R.buyThread)) return;
        act(R.run, item, stitching ? item.repairStep : defect);
      }
    }
  }

  P.simulate = (n = 300) => {
    if (!Number.isSafeInteger(n) || n < 1) throw new RangeError('n must be a positive integer');
    const stats = S.withFresh(save => {
      const ratio = D.simulationBuyRatio;
      let deals = 0, net = 0, failures = 0, cashAt30 = save.cash, dream;
      const reached = {};
      const refresh = () => F.refresh(save.level === 1 ? 'clothing' : 'tech');
      const budget = model => Math.max(...faultsFor(model).map(fault => fault.cost + W.requiredTools(fault)
        .reduce((cost, tool) => cost + (save.tools.includes(tool) ? 0 : D.tools[tool]), 0)));
      const act = (fn, ...args) => {
        const result = fn(...args);
        if (save.minutes <= 30) cashAt30 = save.cash;
        refresh();
        return result;
      };
      refresh();
      for (let waits = 0; deals < n && waits < 100;) {
        const { level } = save;
        // Alternate quick flips with mending while building a budget for laptop repairs.
        const mend = deals % 2 === 1;
        if (!save.garage.length) {
          const gross = lot => (level === 1 ? lot.market * (lot.condition + (mend ? D.mending.defects[lot.defects[0]].gain : 0)) :
            D.trade.sell[1] * D.models[lot.model].market) - F.price(lot);
          const lot = save.feed.lots.filter(lot => !lot.gone && (level === 1 ?
            F.price(lot) + (mend ? D.tools.needle + D.mending.thread.cost + D.mending.slider.cost : 0) <= save.cash :
            F.price(lot) < D.models[lot.model].market * ratio && F.price(lot) + budget(lot.model) <= save.cash))
            .sort((a, b) => gross(b) - gross(a))[0];
          if (!lot) {
            act(S.tick, F.untilRefresh());
            waits += 1;
            continue;
          }
          act(F.buy, lot);
          waits = 0;
        }
        const [item] = save.garage;
        if (level > 1) botRepair(item, act);
        else if (mend) botMend(item, act);
         const { working, amount: market } = C.estimate(item);
         const amount = C.offerPrice(C.buyerType(), market);
         act(C.payOut, item, amount);
        deals += 1;
        net += amount - item.price - item.spent;
        if ((level > 1 || mend) && !working) failures += 1;
        if (save.level !== level) reached[save.level] = deals;
        if (S.dreamReady()) dream ??= deals;
      }
      return {
        'Сделок': deals,
        'Средняя прибыль, ₽': Math.round(net / deals) || 0,
        'Провалы, %': Number((100 * failures / Math.max(1, deals)).toFixed(1)),
        'Сделок до уровня 2': reached[2] ?? '—',
        'Сделок до уровня 3': reached[3] ?? '—',
        'Сделок до цели': dream ?? '—',
        'Баланс на 30-й мин., ₽': cashAt30,
      };
    });
    console.table(stats);
    return stats;
  };

  C.advance();
  F.refresh();
  S.save();
  if (S.dreamReady()) screen = 'dream';
  render();
  watchChats();
  document.addEventListener('visibilitychange', syncChats);
  window.addEventListener('pageshow', syncChats);

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js', { scope: './' });
  }
})(window.Perekup);
