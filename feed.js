(function (P) {
  'use strict';

  const D = P.Data;
  const S = P.State;
  const U = P.UI;
  const { t, money } = P.I18n;
  const trade = D.trade;
  const pick = list => list[Math.floor(Math.random() * list.length)];
  const between = ([min, max]) => min + Math.random() * (max - min);
  const unlocked = category => D.categories[category].level <= S.value.level;

  function generate(category, count) {
    const { feed, garage } = S.value;
    const categories = category === 'all' ? Object.keys(D.categories).filter(unlocked) : [category];
    const round = Math.max(0, feed.round);
    const offsets = Object.fromEntries(categories.map(key => [key, round + feed.lots.filter(lot => lot.category === key).length]));
    const ids = new Set([...feed.lots, ...garage].map(item => item.id));
    for (const chat of S.value.chats) if (chat.kind === 'buy') ids.add(chat.itemId);
    const used = new Set(feed.lots.map(priceKey));
    const names = D.nicknames.filter(name => !feed.lots.some(lot => lot.nick === name));
    const lots = [];
    const sellerOffset = category === 'tech' && round === 0 ? 0 : Math.floor(Math.random() * D.sellers.length);
    let serial = 0;
    for (let i = 0; i < count && names.length; i++) {
      const key = categories[i % categories.length];
      const index = offsets[key]++;
      const data = D.categories[key];
      const sellerShift = categories.length === D.sellers.length ? Math.floor(i / categories.length) : 0;
      const seller = D.sellers[(i + sellerOffset + sellerShift) % D.sellers.length];
      const lot = { category: key, seller, gone: false };
      let min, max, ask, units = 1, marketRate;

      if (key === 'tech') {
        const models = Object.keys(D.models);
        lot.model = models[index % models.length];
        const model = D.models[lot.model];
        const faults = model.faults || Object.keys(D.defects);
        const advertised = pick(faults);
        lot.symptom = pick(D.defects[advertised].symptoms);
        lot.fault = Math.random() < trade.symptomMatch ? advertised : pick(faults.filter(id => id !== advertised));
        lot.condition = between(trade.condition);
        units = 50;
        const bounds = trade.buy.map(rate => rate * model.market / units);
        [min, max] = bounds.map(Math.round);
        ask = Math.round(between(bounds));
      } else {
        lot.copy = pick(data.copy);
        if (key === 'clothing') {
          const templates = Object.keys(data.templates);
          lot.template = templates[index % templates.length];
          const spec = data.templates[lot.template];
          lot.defects = spec.defects;
          lot.condition = between(data.sell) - D.mending.defects[lot.defects[0]].gain;
          lot.market = Math.round(between(spec.market));
          [min, max] = [Math.ceil(lot.market * data.buy[0]), Math.floor(lot.market * data.buy[1])];
        } else {
          lot.template = data.templates[index % data.templates.length];
          let draw = Math.random();
          lot.rarity = Object.keys(data.rarities).find(rarity => (draw -= data.rarities[rarity].weight) < 0) ?? 'common';
          lot.fake = Math.random() < data.fakeChance;
          [min, max] = data.rarities[lot.rarity].price;
          marketRate = between(data.rarities[lot.rarity].marketRate);
        }
        ask = Math.floor(between([min, max + 1]));
      }

      for (let attempt = min; attempt <= max; attempt++, ask = ask === max ? min : ask + 1) {
        lot.price = ask * units;
        const key = priceKey(lot);
        if (used.has(key)) continue;
        used.add(key);
        while (ids.has(`${round}-${serial}`)) serial++;
        lot.id = `${round}-${serial++}`;
        lot.nick = names.splice(Math.floor(Math.random() * names.length), 1)[0];
        if (marketRate) lot.market = Math.round(lot.price * marketRate);
        lots.push(lot);
        break;
      }
    }
    return lots;
  }

  function append(count) {
    const { feed } = S.value;
    const active = shown();
    if (count <= 0 && active.length <= D.market.max) return;
    const locked = feed.lots.filter(lot => !lot.gone && !unlocked(lot.category));
    const batch = [...active, ...generate('all', count)];
    let excess = batch.length - D.market.max;
    feed.lots = batch.filter(lot => {
      if (excess <= 0 || P.Chat.activeBuy(lot.id)) return true;
      excess--;
      return false;
    }).concat(locked);
  }

  function refresh(category = 'all') {
    const { feed, level, minutes, perks } = S.value;
    const previous = feed.round;
    feed.round = Math.floor(minutes / trade.refresh);
    if (category !== 'all') {
      feed.lots = previous !== feed.round ? [] : feed.lots.filter(lot => lot.category === category && !lot.gone);
      const size = category === 'tech' ? level + 2 : D.perks.listings;
      feed.lots.push(...generate(category, size - feed.lots.length));
      return;
    }
    const active = shown();
    const missing = perks.listings - active.length;
    const needsTech = unlocked('tech') && !active.some(lot => lot.category === 'tech');
    const newBatch = needsTech || (previous >= 0 && previous !== feed.round);
    append(Math.max(missing, newBatch ? D.market.batch : 0));
  }

  function more() {
    const count = Math.min(D.market.batch, D.market.max - shown().length);
    if (count <= 0) return false;
    append(count);
    return true;
  }

  function present(lot) {
    return !!lot && !lot.gone && S.value.feed.lots.includes(lot);
  }

  const live = lot => present(lot) && unlocked(lot.category);

  function untilRefresh() {
    return trade.refresh - S.value.minutes % trade.refresh;
  }

  const price = lot => lot.price;
  const priceKey = lot => `${U.title(lot)}|${lot.price}`;

  function shown() {
    const keys = new Set();
    return S.value.feed.lots.filter(lot => {
      if (!live(lot)) return false;
      const key = priceKey(lot);
      if (keys.has(key)) return false;
      keys.add(key);
      return true;
    });
  }

  function buy(lot, cost = lot?.price, sellerLie = false) {
    const save = S.value;
    if (!live(lot)) return 'lotExpired';
    if (save.garage.length >= save.perks.slots) return 'garageFull';
    if (!S.pay(cost)) return 'noCash';
    const { nick, seller, copy, gone, ...item } = lot;
    save.garage.push(S.device({ ...item, price: cost, ...(sellerLie ? { sellerLie } : {}) }));
    lot.gone = true;
    S.tick(D.minutes.buy);
    return 'lotBought';
  }

  function badges(lot) {
    if (lot.seller !== 'fast') return '';
    return `<span class="lot-badges"><span>${t('bargain')}</span><span>${t('urgent')}</span></span>`;
  }

  const defectClue = lot => lot.category === 'tech' ? lot.symptom : lot.category === 'clothing' ?
    (lot.defects?.[0] ? `${lot.defects[0]}Clue` : '') : lot.defectClue || '';

  function description(lot) {
    const clue = defectClue(lot) || D.categories[lot.category]?.rarities?.[lot.rarity]?.clue;
    return `<div class="lot-copy">${clue ? `<p>${t(clue)}</p>` : ''}<p>${t(lot.category === 'tech' ? `${lot.seller}Note` : lot.copy)}</p></div>`;
  }

  function marketValue(item) {
    return item.market * (item.fake ? D.categories.collectibles.fakeValue : 1);
  }

  function appraisal(item) {
    const loupe = S.value.tools.includes('loupe');
    const spread = D.categories.collectibles.spread[Number(loupe)];
    const market = loupe ? marketValue(item) : item.market;
    return `<div class="appraisal"><strong>${t(loupe && item.fake ? 'fake' : item.rarity)}</strong><p class="muted">${t('appraisal', {
      n: Math.round(spread * 100), min: money(market * (1 - spread)), max: money(market * (1 + spread)),
    })}</p></div>`;
  }

  function market(filter = 'all') {
    const save = S.value;
    const lots = shown();
    const cards = lots.filter(lot => filter === 'all' || lot.category === filter);
    return U.heading('marketEyebrow', 'feed', `<span class="chip">${t('lotCount', { n: cards.length, total: D.market.max })}</span>`) +
      U.progress(save, U.button(t('workshop'), 'nav', 'workshop')) +
       `<div class="market-bar"><p>${U.icon('clock')}${t('marketTimer', { n: Math.ceil(untilRefresh()) })}</p>${U.button(t('waitFeed'), 'wait-feed', '', '', 'refresh')}</div>` +
       `<div class="feed-filters" data-motion-filter="${filter}" role="group" aria-label="${t('filterLots')}">${['all', ...Object.keys(D.categories)].map(key =>
        `<button type="button" class="btn" data-action="filter-feed" data-value="${key}" aria-pressed="${filter === key}"${key !== 'all' && !unlocked(key) ? ` disabled aria-label="${t('techLocked')}" title="${t('techLocked')}"` : ''}>${t(key)}</button>`).join('')}</div>` +
      (cards.length ? `<div class="lots">${cards.map(lot => `<button type="button" class="card lot-card" data-action="open-lot" data-value="${lot.id}">
        <span class="lot-image">${U.art(lot)}${badges(lot)}</span><span class="lot-title">${U.title(lot)}</span><strong class="lot-price">${money(lot.price)}${P.Chat.forLot(lot.id) ? `<span class="chat-dot" role="img" aria-label="${t('inConversation')}" title="${t('inConversation')}"></span>` : ''}</strong>
      </button>`).join('')}</div>` : U.hint(t('noLots'))) +
      (lots.length < D.market.max ? U.button(t('loadFeed'), 'load-feed', '', 'load-feed') : '');
  }

  function listing(lot) {
    return `<div class="screen-head listing-top"><p class="eyebrow">${t(lot.category)}</p>${U.button(t('closeListing'), 'close-lot', '', '', 'back')}</div>
      <article class="listing-card">${U.art(lot)}<h1>${U.title(lot)}</h1><strong class="lot-price">${money(lot.price)}</strong>
      ${description(lot)}<p class="listing-seller">${t('seller')}: <strong>${lot.nick}</strong></p>
      ${lot.category === 'collectibles' ? appraisal(lot) : ''}</article>` +
      (live(lot) ? `<div class="actions listing-actions">${U.button(t('writeSeller'), 'write-lot', '', 'primary', 'chats')}</div>` :
        U.hint(t('lotExpired'), 'warn'));
  }

  P.Feed = { generate, refresh, more, live, untilRefresh, price, buy, market, listing, defectClue, marketValue, appraisal };
})(window.Perekup);
