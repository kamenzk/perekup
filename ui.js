(function (P) {
  'use strict';

  const { t, money } = P.I18n;
  const D = P.Data;
  const paths = {
    brand: '<path d="M3 5h15v12H3zM1 20h19M8 9l2 2-2 2m4 0h3"/>',
    feed: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 9h8M8 15h5"/>',
    garage: '<path d="m3 10 9-6 9 6v10H3zM7 20v-7h10v7M7 16h10"/>',
    chats: '<path d="M4 5h16v11H9l-5 4zM8 9h8m-8 3h5"/>',
    workshop: '<path d="M4 10h16v10H4zM3 10l2-6h14l2 6M8 10v3m8-3v3M9 20v-4h6v4"/>',
    clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7v5l4 2"/>',
    wallet: '<path d="M4 7h15v13H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h12m3 6h3v5h-6v-5z"/>',
    arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
    back: '<path d="M19 12H5m6-6-6 6 6 6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    laptop: '<rect x="4" y="4" width="16" height="13" rx="2"/><path d="M2 20h20M8 9l2 2-2 2m4 0h4"/>',
    driver: '<path d="m4 20 9-9m-2-2 5-5 4 4-5 5-4-4zm-7 11 2-5 3 3-5 2z"/>',
    tester: '<rect x="5" y="3" width="14" height="18" rx="3"/><path d="M8 7h8m-6 5h4m-2 0v3m-3 3h.01m6 0h.01"/>',
    solder: '<path d="m3 21 4-4m0 0 2-5 7-7 4 4-7 7-6 1zm9-12 4-3 2 2-2 5"/>',
    inspect: '<circle cx="10" cy="10" r="5"/><path d="m14 14 6 6m-10-12v4m-2-2h4"/>',
    loupe: '<circle cx="10" cy="10" r="6"/><path d="m14.5 14.5 5.5 5.5"/>',
    info: '<circle cx="12" cy="12" r="8"/><path d="M12 11v5m0-8h.01"/>',
    power: '<path d="M12 3v9m-4-6a8 8 0 1 0 8 0"/>',
    refresh: '<path d="M5 10a7 7 0 0 1 12-4l3 3m0-5v5h-5M19 14a7 7 0 0 1-12 4l-3-3m0 5v-5h5"/>',
  };

  function icon(name) {
    return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${paths[name]}</svg>`;
  }

  function button(label, action, value = '', kind = '', symbol = '', disabled = false) {
    return `<button type="button" class="btn ${kind}" data-action="${action}" data-value="${value}"${disabled ? ' disabled' : ''}>${symbol ? icon(symbol) : ''}<span>${label}</span></button>`;
  }

  function heading(eyebrow, title, aside = '') {
    return `<div class="screen-head"><div><p class="eyebrow">${t(eyebrow)}</p><h1>${t(title)}</h1></div>${aside}</div>`;
  }

  function header(save) {
    const total = D.minutes.start + Math.floor(save.minutes);
    const time = [Math.floor(total / 60) % 24, total % 60].map(n => String(n).padStart(2, '0')).join(':');
    return `<header class="top">
      <div class="wordmark"><span class="mark">${icon('brand')}</span><div><strong>${t('brand')}</strong><small>${t('brandSub')}</small></div></div>
      <div class="account"><div class="balance" role="group" aria-label="${t('cashLabel')}: ${money(save.cash)}">${icon('wallet')}<span class="balance-value" aria-hidden="true">${money(save.cash)}</span></div>
        <div class="time">${icon('clock')} ${t('dayTime', { day: Math.floor(total / 1440) + 1, time })}</div></div>
    </header>`;
  }

  function chatBadge(count) {
    return `<small class="unread-badge" aria-label="${t('unreadCount', { n: count })}"${count ? '' : ' hidden'}>${count}</small>`;
  }

  function nav(screen, save) {
    const active = { dream: 'workshop', bench: 'garage', repair: 'garage', post: 'garage', dialog: 'chats' }[screen] || screen;
    return `<nav class="nav" aria-label="${t('navLabel')}">${['feed', 'garage', 'chats', 'workshop'].map(tab => `
      <button type="button" data-action="nav" data-value="${tab}" ${tab === active ? 'aria-current="page"' : ''}>
        ${icon(tab)}<span>${t(tab)}</span>${tab === 'garage' ? `<small>${save.garage.length}</small>` : tab === 'chats' ? chatBadge(P.Chat.unread(save)) : ''}
      </button>`).join('')}</nav>`;
  }

  function laptop(model) {
    return `<span class="mini-laptop" style="--machine:${model.color}">${icon('laptop')}<small>${model.code}</small></span>`;
  }

  const silhouettes = {
    clothing: '<path d="M22 9 9 15 3 29l12 5 4-8v29h26V26l4 8 12-5-6-14-13-6a10 10 0 0 1-20 0Z"/>',
    collectibles: '<path d="M12 9h24a4 4 0 0 1 4 4v12a18 18 0 0 0-15 23H12a4 4 0 0 1-4-4V13a4 4 0 0 1 4-4Zm5 13h14v-3H17Zm0 8h10v-3H17Z" fill-rule="evenodd"/><circle cx="43" cy="43" r="14"/><circle cx="43" cy="43" r="9" fill="none" stroke="var(--art-bg)" stroke-width="2"/>',
    tech: '<path d="M11 13h42a3 3 0 0 1 3 3v25H8V16a3 3 0 0 1 3-3Zm2 5v18h38V18ZM8 44h48l6 5v3H2v-3Z" fill-rule="evenodd"/>',
  };

  function title(item) {
    return t(item.category === 'tech' ? D.models[item.model].name : item.template);
  }

  function art(item) {
    let hash = 0;
    for (const letter of title(item)) hash = (31 * hash + letter.codePointAt(0)) >>> 0;
    return `<span class="lot-art" style="--hue:${hash % 360}"><svg aria-hidden="true" viewBox="0 0 64 64" fill="currentColor">${silhouettes[item.category]}</svg></span>`;
  }

  function postAction(item, index, kind = '', now = Date.now()) {
    return button(t(!item.forSale ? 'postListing' : P.Chat.staleAt(item) <= now ? 'lowerPrice' : 'changePrice'), 'post', index, kind);
  }

  function garage(save, now = Date.now()) {
    const { slots } = save.perks;
    return heading('garageEyebrow', 'garage', `<span class="chip">${t('garageSlots', { used: save.garage.length, total: slots })}</span>`) +
      Array.from({ length: Math.max(slots, save.garage.length) }, (_, i) => {
        const item = save.garage[i];
        const slot = t('slotNumber', { number: String(i + 1).padStart(2, '0') });
        if (!item) return `<div class="card empty-slot"><span class="empty-icon">${icon('plus')}</span><div class="grow"><p class="eyebrow">${slot}</p><h2>${t('emptySlot')}</h2><p class="muted">${t('emptySlotHint')}</p></div></div>`;
        const listing = item.forSale ? `<p class="muted garage-listing"><span class="chip">${t('onSale')}</span> ${money(item.askPrice)}</p>` +
          (P.Chat.staleAt(item) <= now ? `<p class="muted">${t('staleListing')}</p>` : '') : '';
        if (item.category !== 'tech') {
          const clothing = item.category === 'clothing';
          const damaged = clothing && item.defects.length;
          const note = damaged ? t('defectsLeft', { list: item.defects.map(key => t(key)).join(', ') }) : t('repairedClothes');
          return `<article class="card garage-card"><div class="garage-info"><span class="garage-art">${art(item)}</span><div class="grow"><p class="eyebrow">${slot} / ${t(item.category)}</p><h2>${title(item)}</h2>
            ${clothing ? `<p class="muted">${note}</p>` : P.Feed.appraisal(item)}${listing}</div></div><div class="actions">
            ${damaged ? button(t('repairClothes'), 'repair', i, 'primary') : ''}${postAction(item, i, '', now)}</div></article>`;
        }
        const model = D.models[item.model];
        return `<article class="card garage-card"><div class="garage-info">${laptop(model)}<div class="grow"><p class="eyebrow">${slot} / ${model.year}</p>
          <h2>${t(model.name)}</h2><p class="muted">${t(item.id === 'starter' && !item.bench.result ? 'starterNote' : item.bench.result || 'notTested')}</p>${listing}</div></div>
          <div class="actions">${button(t('toBench'), 'bench', i, 'primary', 'driver')}${postAction(item, i, '', now)}</div>
        </article>`;
      }).join('');
  }

  function progress(save, aside = '') {
    const next = D.levels[save.level + 1];
    const current = next ? save.repairs : save.cash;
    const max = next ? next.repairs : D.dreamCash;
    const label = next ? t('repairedProgress', { n: current, total: max }) : t('dreamProgress', { cash: money(current), total: money(max) });
    const note = next ? t('upgradeLeft', {
      level: save.level + 1, n: Math.max(0, next.repairs - save.repairs),
    }) : t('dreamLeft', { n: save.repairs, cash: money(Math.max(0, max - current)) });
    return `<section class="card workshop-progress"><div class="workshop-progress-head"><div>
      <p class="eyebrow">${t('workshopLevel', { n: save.level })}</p><label for="workshop-progress">${label}</label></div>${aside}</div>
      <progress id="workshop-progress" value="${Math.min(current, max)}" max="${max}"></progress><p class="muted">${note}</p></section>`;
  }

  function workshop(save) {
    const effect = (stat, n) => t(`${stat}Effect`, { n });
    const group = (key, note, cards) => `<section class="upgrade-group"><h2>${t(key)}</h2>${note ? `<p class="muted">${note}</p>` : ''}${cards}</section>`;
    const card = (title, note, cost, level, status, action, value = '') => `<article class="card upgrade-card"><div class="grow">
      <h2>${title}</h2>${note ? `<p class="muted">${note}</p>` : ''}<p class="muted">${t('upgradeRequirement', { cash: money(cost), level })}</p>
      ${status && status !== 'owned' ? `<p class="muted">${t(status)}</p>` : ''}</div>
      ${status === 'owned' ? `<span class="chip">${t(status)}</span>` : button(t('buy'), action, value, '', '', !!status)}</article>`;
    const upgrades = stats => Object.entries(D.upgrades).filter(([, { stat }]) => stats.includes(stat)).map(([key, { stat, value, cost, level }]) =>
      card(effect(stat, value), '', cost, level, P.State.upgradeStatus(key), 'upgrade', key)).join('');
    const tools = Object.entries(D.tools).filter(([, cost]) => cost > 0).map(([key, cost]) => {
      const level = D.toolLevels[key] || 1;
      const status = save.tools.includes(key) ? 'owned' : save.level < level ? 'levelLocked' : save.cash < cost ? 'noCash' : '';
      return card(t(key), t(`${key}Note`), cost, level, status, 'buy-tool', key);
    }).join('');
    const { thread } = D.mending;
    const { slots, listings, discount, speed } = save.perks;
    return heading('workshopEyebrow', 'workshop', button(t('back'), 'nav', 'feed', '', 'back')) + progress(save) +
      group('garage', t('currentEffect', { effect: effect('slots', slots) }), upgrades(['slots'])) +
      group('workshopTools', '', tools + card(t('thread'), t('threadStrength', { n: save.thread, total: thread.strength }), thread.cost, 1,
        !P.Repair.needsThread() ? 'owned' : save.cash < thread.cost ? 'noCash' : '', 'buy-thread')) +
      group('workshopMarket', t('currentEffect', { effect: [effect('listings', listings), effect('discount', discount), effect('speed', speed)].join(' · ') }),
        upgrades(['listings', 'discount', 'speed'])) +
      `<section class="card workshop-goal"><h2>${t('dream')}</h2><p class="muted">${t('dreamTarget', { cash: money(D.dreamCash) })}</p>
      ${P.State.dreamReady() ? `<div class="actions">${button(t('dreamEnter'), 'nav', 'dream', 'primary')}</div>` : ''}</section>
      <section class="upgrade-group"><h2>${t('settings')}</h2>
      <label class="card motion-setting"><input type="checkbox" class="motion-fast"${P.Motion.fast ? ' checked' : ''}>${t('fastAnimations')}</label></section>`;
  }

  function dream() {
    return heading('workshopEyebrow', 'dream', button(t('back'), 'nav', 'workshop', '', 'back')) +
      `<section class="card"><h2>${t('dreamReached')}</h2><p class="muted">${t('dreamFuture')}</p></section>`;
  }

  function hint(text, tone = '') {
    return `<div class="hint ${tone}" role="status">${icon('info')}<span>${text}</span></div>`;
  }

  P.UI = { icon, button, heading, header, nav, chatBadge, laptop, title, art, garage, progress, workshop, dream, postAction, hint };
})(window.Perekup);
