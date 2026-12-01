(function (P) {
  'use strict';

  const { Data: D, State: S, UI: U } = P;
  const { t, money, lang } = P.I18n;
  const data = P.ChatData;
  const { buyers, sellers, odd, replies, notes, facts, base, bursts } = data;
  const statuses = { buy: ['agreed', 'bought', 'alreadySold', 'refused', 'closed'], sell: ['sold', 'taken', 'gone', 'closed'] };
  const topics = {
    available: 'stock', haggle: 'quote', bid: 'quote', accept: 'agreed', bundle: 'pack',
    techCheck: 'detail', techPower: 'flaw', techDefect: 'flaw', clothesCondition: 'detail',
    clothesHole: 'flaw', collectOriginal: 'detail', collectDamage: 'flaw', furnitureIssue: 'flaw',
  };
  const conditionQuestions = { tech: 'techCheck', clothing: 'clothesCondition', original: 'collectOriginal', replica: 'collectOriginal', furniture: 'clothesCondition' };
  const bundleKeys = ['clothCopy4', 'collectCopy2'];
  const clues = [...Object.values(D.defects).flatMap(fault => fault.symptoms),
    ...Object.keys(D.mending.defects).map(key => `${key}Clue`), 'collectDamageClue', 'furnitureDamageClue'];
  const integer = (min, max) => min + Math.floor(Math.random() * (max - min + 1));
  const pick = list => list[integer(0, list.length - 1)];
  const buyerType = () => pick(Object.keys(buyers));
  const has = (map, key) => typeof key === 'string' && Object.hasOwn(map, key);
  const positive = n => Number.isSafeInteger(n) && n > 0;
  const timestamp = n => positive(n) && n <= 8.64e15 ? n : 0;
  const titleKey = item => item.category === 'tech' ? D.models[item.model].name : item.template;
  const staleAt = item => item.forSale ? item.listedAt + data.stale : Infinity;
  const clampPercent = n => Math.max(60, Math.min(140, 5 * Math.round(n / 5)));

  function estimate(item) {
    let spread = 0.1, value = item.market, working = false;
    if (item.category === 'tech') {
      const { result, step, screws } = item.bench;
      working = result === 'works' && (step === 'closed' || step === 'closing');
      const [low, high] = working ? D.trade.sell : D.trade.salvage;
      value = D.models[item.model].market * (low + high) / 2;
      if (working && screws !== P.Workbench.allScrews) value *= 1 - D.trade.missingScrew;
      spread = (high - low) / (high + low);
    } else if (item.category === 'clothing') {
      working = !item.defects.length;
    } else {
      value = P.Feed.marketValue(item);
      spread = D.categories.collectibles.spread[Number(S.value.tools.includes('loupe'))];
    }
    return { amount: Math.max(1, Math.round(value * item.condition)), working, spread };
  }

  const priceAt = (amount, pct) => Math.max(1, Math.round(amount * pct / 100));
  const percent = item => item.forSale ? clampPercent(100 * item.askPrice / estimate(item).amount) : 100;
  const forItem = item => S.value.chats.filter(chat => chat.kind === 'sell' && chat.itemId === item.id);
  const forLot = id => S.value.chats.find(chat => chat.kind === 'buy' && chat.itemId === id);
  const activeBuy = id => {
    const chat = forLot(id);
    return !!chat && (!chat.status || chat.status === 'agreed');
  };
  const offerPrice = (type, ask) => type === 'exact' ? Math.max(1, ask - 10) : priceAt(ask, integer(80, 100));

  function schedule(item, at = Date.now()) {
    const history = forItem(item);
    const { amount } = estimate(item);
    if (!item.forSale || history.filter(chat => !chat.status).length >= 2 ||
        (item.askPrice > amount && item.askPrice >= priceAt(amount, 140))) {
      item.nextBuyerAt = 0;
      return;
    }
    const [, low, high, chance] = data.demand.find(([limit]) => item.askPrice <= Math.round(amount * limit));
    const bounds = history.length ? [low * 1000, high * 1000] : data[item.id === 'starter' ? 'starter' : 'first'];
    // Sample missed visits up front so an offline catch-up never loops over empty visits.
    const misses = chance === 1 ? 0 : Math.floor(Math.log1p(-Math.random()) / Math.log1p(-chance));
    const next = at + integer(...bounds) + misses * (low + high) * 500;
    item.nextBuyerAt = next + Math.max(0, next - Math.max(at, staleAt(item)));
  }

  function publish(item, pct, at = Date.now()) {
    const price = priceAt(estimate(item).amount, clampPercent(pct));
    if (item.forSale && item.askPrice === price) return;
    if (!item.forSale) item.listedAt = at;
    item.forSale = true;
    item.askPrice = price;
    schedule(item, at);
  }

  function payOut(item, amount) {
    const save = S.value;
    const index = save.garage.indexOf(item);
    if (index < 0) return;
    save.cash += amount;
    if (estimate(item).working) S.recordRepair(item);
    save.garage.splice(index, 1);
  }

  function pool(chat, kind) {
    if (has(replies, kind)) return [replies[kind]];
    if (has(notes, kind)) return [notes[kind]];
    if (kind === 'burst') return bursts;
    if (chat.kind === 'sell' && has(buyers[chat.type], kind)) return buyers[chat.type][kind];
    if (chat.kind === 'buy' && kind === 'aside') return odd[chat.type] || [];
    if (chat.kind === 'buy' && has(base, kind)) return sellers[chat.type]?.[kind] || [base[kind]];
    return [];
  }

  const ru = lang === 'ru';
  const line = (pair, amount, fact = '') => pair[ru ? 0 : 1].replace(/\{(price|n|fact)\}/g,
    (_, key) => key === 'price' ? money(amount) : key === 'n' ? amount : fact);
  const deniesFlaw = chat => chat.type === 'shady' && chat.tags.defect && ['tech', 'clothing'].includes(chat.tags.condition);

  function factFor(chat, kind) {
    const { bundle, condition, defect } = chat.tags;
    if (kind === 'pack') return line(facts[bundle || 'bare'], 0);
    if (kind === 'detail' && ['original', 'replica'].includes(condition)) return line(facts[condition], 0);
    if (deniesFlaw(chat)) return line(facts[condition === 'tech' ? 'techFine' : 'clothFine'], 0);
    if (has(facts, defect)) return line(facts[defect], 0);
    return defect ? t(defect) : line(facts[condition], 0);
  }

  const typos = ru ? { привет: 'приает', тоже: 'тоде', например: 'напремер', 'что ли': 'штоли' } :
    { hello: 'helo', still: 'stlll', available: 'availble', really: 'realy' };
  function mistype(text) {
    const key = Object.keys(typos).find(word => text.toLowerCase().includes(word));
    if (key) return text.replace(new RegExp(key, 'iu'), word => word[0] === word[0].toUpperCase() ? typos[key][0].toUpperCase() + typos[key].slice(1) : typos[key]);
    return text.replace(/[a-zа-яё]{4,}/iu, word => word[0] + word[2] + word[1] + word.slice(3));
  }

  function text(chat, { kind, variant, amount, joke, typo }) {
    const fact = ['detail', 'pack', 'flaw'].includes(kind) ? factFor(chat, kind) : '';
    const body = line(pool(chat, kind)[variant], amount, fact);
    const combined = joke >= 0 ? `${body} ${line(odd[chat.type][joke], amount || chat.offer)}` : body;
    return typo ? mistype(combined) : combined;
  }

  function write(chat, kind, at, visible, amount = 0, variant = integer(0, pool(chat, kind).length - 1), joke = -1) {
    const incoming = !has(replies, kind);
    const typo = incoming && !has(notes, kind) && Math.random() < data.typoChance;
    chat.messages.push({ kind, at, variant, amount, joke, typo });
    if (incoming && visible !== chat) chat.unread++;
  }

  function emit(chat, kind, at, visible, amount = 0, glitch = true) {
    const level = chat.kind === 'buy' && has(odd, chat.type) ? Math.min(2, chat.step - 1) : -1;
    const separate = level > 0 && ['number', 'keys'].includes(chat.type);
    write(chat, kind, at, visible, amount, undefined, separate ? -1 : level);
    if (separate) write(chat, 'aside', at, visible, amount || chat.offer, level);
    if (glitch && Math.random() < data.burstChance) {
      const pool = [0, integer(1, 4), integer(5, 9), integer(10, bursts.length - 1)];
      if (Math.random() < .5) [pool[1], pool[2]] = [pool[2], pool[1]];
      for (const variant of pool.slice(0, integer(2, 4))) write(chat, 'burst', at, visible, 0, variant);
    }
  }

  function create(kind, item, nick, type, askPrice, offer, at) {
    const { chats } = S.value;
    const chat = {
      id: 1 + chats.reduce((max, chat) => Math.max(max, chat.id), 0),
      kind, itemId: item.id, title: titleKey(item), askPrice, nick, type, offer,
      createdAt: at, step: 0, counter: 0, messages: [], unread: 0, status: '', dealPrice: 0,
      pendingAt: 0, typingAt: 0,
    };
    chats.push(chat);
    return chat;
  }

  function openBuy(lot, at = Date.now()) {
    if (!lot) return;
    const existing = forLot(lot.id);
    if (existing || !P.Feed.live(lot)) return existing;
    const type = Math.random() < data.normalSellerChance ? lot.seller : buyerType();
    const { price } = lot;
    const offer = type === 'fast' ? Math.max(1, Math.round(price * (1 - D.trade.discount))) :
      has(sellers, type) ? price : type === 'exact' ? Math.max(priceAt(price, 85), offerPrice(type, price)) : priceAt(price, integer(85, 100));
    const chat = create('buy', lot, lot.nick, type, price, offer, at);
    chat.tags = {
      available: true, price, defect: P.Feed.defectClue(lot), bundle: bundleKeys.includes(lot.copy) ? lot.copy : '',
      condition: lot.category === 'collectibles' ? (lot.fake ? 'replica' : 'original') : lot.category,
    };
    return chat;
  }

  function createBuyer(item, at, visible) {
    const active = forItem(item).filter(chat => !chat.status);
    const nick = pick(D.nicknames.filter(name => !active.some(chat => chat.nick === name)));
    const type = buyerType();
    const chat = create('sell', item, nick, type, item.askPrice, offerPrice(type, item.askPrice), at);
    emit(chat, 'open', at, visible);
    schedule(item, at);
    return chat;
  }

  function theme(chat) {
    const { defect, bundle, condition } = chat.tags;
    const flaw = !defect ? '' : condition === 'tech' ? (defect === 'symNoPower' ? 'techPower' : 'techDefect') :
      condition === 'clothing' ? (['holeClue', 'tearClue'].includes(defect) ? 'clothesHole' : '') :
        condition === 'furniture' ? 'furnitureIssue' : 'collectDamage';
    const questions = [flaw, conditionQuestions[condition], bundle && 'bundle'].filter(Boolean);
    return questions.find(kind => !chat.messages.some(message => message.kind === kind)) || questions[0];
  }

  function choices(chat) {
    const { askPrice, offer, counter, step } = chat;
    const previous = kind => chat.messages.find(message => message.kind === kind)?.amount;
    if (chat.kind === 'sell') {
      return [step >= 2 ? ['sellAccept', offer] : [step ? 'sellAsk' : 'sellReady', 0],
        ['sellPrice', previous('sellPrice') || askPrice, !!previous('sellPrice')], ['pickup', 0, step >= 3]];
    }
    const { available, price } = chat.tags;
    const bid = priceAt(price, 85);
    return [counter ? ['accept', counter] : [available && !step ? 'available' : 'haggle', 0],
      ['bid', previous('bid') || (counter ? Math.ceil((counter + bid) / 2) : bid), !!previous('bid')],
      [theme(chat), 0, step >= 4]];
  }

  const listedItem = chat => S.value.garage.find(item => item.id === chat.itemId && item.forSale);
  const buyLot = chat => S.value.feed.lots.find(lot => lot.id === chat.itemId && P.Feed.live(lot));

  function respond(chat, action, at = Date.now()) {
    if (chat.status || chat.pendingAt) return;
    const choice = choices(chat).find(([kind, , disabled]) => kind === action && !disabled);
    if (!choice) return;
    const [, amount] = choice;
    write(chat, action, at, chat, amount);
    const typing = integer(2000, 5000);
    const delay = has(odd, chat.type) && Math.random() < .08 ? integer(6000, 20000) : integer(typing, 6000);
    chat.pendingAt = at + delay;
    chat.typingAt = chat.pendingAt - typing;
  }

  function close(chat, status, at, visible, amount = 0) {
    chat.status = status;
    chat.dealPrice = status === 'agreed' ? amount : 0;
    chat.pendingAt = chat.typingAt = 0;
    if (has(base, status)) emit(chat, status, at, visible, amount);
    else write(chat, status, at, visible, amount);
  }

  function dismiss(chat, at = Date.now()) {
    if (chat.status && chat.status !== 'agreed') return;
    close(chat, 'closed', at, chat);
    const item = chat.kind === 'sell' && listedItem(chat);
    if (item && !item.nextBuyerAt) schedule(item, at);
  }

  function receiveBuy(chat, lot, { kind, amount }, at, visible) {
    const step = ++chat.step;
    const strange = has(odd, chat.type);
    if (kind !== 'accept' && strange && step >= 2 && Math.random() < .09) {
      lot.gone = true;
      return close(chat, 'alreadySold', at, visible);
    }
    const goodBid = kind === 'bid' && step >= 2 && (amount >= chat.offer ||
      (strange && amount >= priceAt(chat.offer, 95) && Math.random() < .4));
    if (kind === 'accept' || goodBid) {
      if (deniesFlaw(chat) && !chat.messages.some(message => ['flaw', 'detail'].includes(message.kind))) emit(chat, 'flaw', at, visible, 0, false);
      return close(chat, 'agreed', at, visible, amount);
    }
    if (step >= 5 || (kind === 'bid' && strange && step >= 2 && Math.random() < .18)) return close(chat, 'refused', at, visible);
    if (kind === 'bid' || kind === 'haggle') {
      chat.counter = chat.offer;
      return emit(chat, 'quote', at, visible, chat.counter);
    }
    emit(chat, topics[kind], at, visible);
    if (step === 4 && !chat.counter) {
      chat.counter = chat.offer;
      emit(chat, 'quote', at, visible, chat.counter, false);
    }
  }

  function buy(chat, at = Date.now()) {
    if (chat.kind !== 'buy' || chat.status !== 'agreed') return '';
    const result = P.Feed.buy(buyLot(chat), chat.dealPrice, !!deniesFlaw(chat));
    if (result === 'lotBought') close(chat, 'bought', at, chat, chat.dealPrice);
    if (result === 'lotExpired') close(chat, 'alreadySold', at, chat);
    return result;
  }

  function advance(visible, now = Date.now()) {
    const { chats, garage } = S.value;
    const changed = new Set();
    for (;;) {
      let buyer, reply;
      for (const item of garage) {
        if (item.nextBuyerAt && item.nextBuyerAt <= now && (!buyer || item.nextBuyerAt < buyer.nextBuyerAt)) buyer = item;
      }
      for (const chat of chats) {
        if (chat.pendingAt && chat.pendingAt <= now && (!reply || chat.pendingAt < reply.pendingAt)) reply = chat;
      }
      if (!buyer && !reply) return changed;
      if (buyer && (!reply || buyer.nextBuyerAt < reply.pendingAt)) {
        changed.add(createBuyer(buyer, buyer.nextBuyerAt, visible));
        continue;
      }
      const { pendingAt: at } = reply;
      const action = reply.messages.at(-1);
      reply.pendingAt = reply.typingAt = 0;
      const selling = reply.kind === 'sell';
      const item = selling ? listedItem(reply) : buyLot(reply);
      changed.add(reply);
      if (!item) close(reply, selling ? 'taken' : 'alreadySold', at, visible);
      else if (!selling) receiveBuy(reply, item, action, at, visible);
      else if (reply.step < 2 || action.kind === 'pickup') {
        reply.step++;
        const topic = reply.step === 2 ? 'trade' : 'talk';
        const amount = topic === 'talk' && reply.type === 'exact' ? Math.max(1, reply.offer + (reply.step === 1 ? -5 : 5)) : reply.offer;
        emit(reply, topic, at, visible, amount);
      } else {
        const amount = action.kind === 'sellAccept' ? reply.offer : action.amount;
        const sold = action.kind === 'sellAccept' || (amount && reply.type !== 'exact' && amount <= priceAt(estimate(item).amount, 105));
        reply.step++;
        emit(reply, 'trade', at, visible, sold ? amount : reply.offer);
        close(reply, sold ? 'sold' : 'gone', at, visible, amount);
        if (sold) {
          payOut(item, amount);
          for (const other of forItem(item).filter(chat => !chat.status)) {
            close(other, 'taken', at, visible);
            changed.add(other);
          }
        } else if (!item.nextBuyerAt) schedule(item, at);
      }
    }
  }

  function nextAt() {
    const { garage, chats } = S.value;
    const buyer = garage.reduce((next, item) => Math.min(next, item.nextBuyerAt || Infinity), Infinity);
    return chats.reduce((next, chat) => Math.min(next, chat.pendingAt || Infinity), buyer);
  }

  function read(raw, garage) {
    if (!Array.isArray(raw)) return [];
    const titles = [...Object.values(D.models).map(model => model.name), ...Object.keys(D.categories.clothing.templates), ...D.categories.collectibles.templates];
    const ids = new Set(), buyIds = new Set(), active = new Map();
    const chats = raw.flatMap(saved => {
      if (!saved || !has(statuses, saved.kind) || !positive(saved.id) || saved.id > 2147483647 || ids.has(saved.id) ||
          !(has(buyers, saved.type) || (saved.kind === 'buy' && has(sellers, saved.type))) ||
          typeof saved.itemId !== 'string' || !titles.includes(saved.title) || !D.nicknames.includes(saved.nick) ||
          !positive(saved.askPrice) || !positive(saved.offer) || saved.offer > saved.askPrice || !Array.isArray(saved.messages)) return [];
      const { id, kind, type, itemId, title, nick, askPrice, offer } = saved;
      const selling = kind === 'sell';
      if (!selling && buyIds.has(itemId)) return [];
      const chat = { id, kind, type, itemId, title, nick, askPrice, offer };
      const price = amount => positive(amount) && amount <= askPrice + 5 ? amount : 0;
      if (!selling) {
        const { defect, bundle, condition } = saved.tags || {};
        chat.tags = { available: true, price: askPrice, defect: clues.includes(defect) ? defect : '',
          bundle: bundleKeys.includes(bundle) ? bundle : '', condition: has(conditionQuestions, condition) ? condition : 'clothing' };
      }
      const messages = saved.messages.slice(0, 48).flatMap(message => {
        if (!message || !timestamp(message.at) || !Number.isInteger(message.variant) || !pool(chat, message.kind)[message.variant] ||
            (has(replies, message.kind) && selling === has(topics, message.kind)) || (message.kind === 'pack' && !chat.tags.bundle)) return [];
        const { kind, at, variant, amount, joke, typo } = message;
        return [{ kind, at, variant, amount: price(amount), typo: typo === true,
          joke: !selling && has(base, kind) && has(odd, type) && Number.isInteger(joke) && joke >= 0 && joke < odd[type].length ? joke : -1 }];
      });
      const createdAt = timestamp(saved.createdAt) || messages[0]?.at;
      if (!createdAt || (selling && !messages.length)) return [];
      const step = Number.isInteger(saved.step) && saved.step >= 0 && saved.step <= 5 ? saved.step : 0;
      const count = active.get(itemId) || 0;
      const dealPrice = !selling && saved.dealPrice <= askPrice ? price(saved.dealPrice) : 0;
      const status = statuses[kind].includes(saved.status) ? (saved.status === 'agreed' && !dealPrice ? 'closed' : saved.status) :
        selling && !garage.some(item => item.id === itemId && item.forSale) ? 'taken' :
        step >= (selling ? 4 : 5) || (selling && count >= 2) ? 'closed' : '';
      if (!selling) buyIds.add(itemId);
      else if (!status) active.set(itemId, count + 1);
      const pendingAt = !status && has(replies, messages.at(-1)?.kind) ? timestamp(saved.pendingAt) : 0;
      ids.add(id);
      return [{ ...chat, createdAt, step, messages, status, counter: !selling && saved.counter === offer ? offer : 0,
        unread: positive(saved.unread) ? Math.min(saved.unread, messages.length) : 0,
        dealPrice: status === 'agreed' ? dealPrice : 0, pendingAt,
        typingAt: pendingAt ? Math.min(pendingAt, timestamp(saved.typingAt) || pendingAt - 2000) : 0 }];
    });
    for (const item of garage) if (active.get(item.id) >= 2) item.nextBuyerAt = 0;
    return chats;
  }

  function post(item, pct) {
    const { amount, spread } = estimate(item);
    const step = (delta, limit) => U.button(`${delta < 0 ? '−' : '+'}5%`, 'post-step', delta, '', '', pct === limit);
    return U.heading('postEyebrow', 'postListing', U.button(t('back'), 'nav', 'garage', '', 'back')) +
      `<article class="card garage-info"><span class="garage-art">${U.art(item)}</span><div class="grow"><h2>${U.title(item)}</h2>
        <p class="muted">${t('priceEstimate', { min: money(Math.max(1, amount * (1 - spread))), max: money(amount * (1 + spread)) })}</p></div></article>
      <div class="card post-price"><p class="muted">${t('askingPrice')}</p>
        <div class="price-stepper">${step(-5, 60)}<output><strong>${money(priceAt(amount, pct))}</strong><small>${pct}%</small></output>${step(5, 140)}</div>
        <p class="muted">${t('priceHint')}</p><div class="actions">${U.button(t(item.forSale ? 'savePrice' : 'publishListing'), 'publish', '', 'primary')}</div></div>`;
  }

  const unread = save => save.chats.reduce((count, chat) => count + chat.unread, 0);
  const avatar = chat => `<span class="chat-avatar" aria-hidden="true">${chat.nick[0]}</span>`;
  const hours = new Intl.DateTimeFormat(lang, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const date = new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long', year: 'numeric' });
  const time = at => `<time datetime="${new Date(at).toISOString()}">${hours.format(at)}</time>`;

  function list(save) {
    const lastAt = chat => chat.messages.at(-1)?.at ?? chat.createdAt;
    return U.heading('chatsEyebrow', 'chats') + (save.chats.length ?
      [...save.chats].sort((a, b) => lastAt(b) - lastAt(a) || b.id - a.id).map(chat => {
        const last = chat.messages.at(-1);
        return `<button type="button" class="card chat-row" data-action="open-chat" data-value="${chat.id}">${avatar(chat)}
          <span class="grow"><strong>${chat.nick}</strong><span class="chat-preview">${last ? text(chat, last) : t('noChatMessages')}</span></span>
          <span class="chat-row-meta">${time(lastAt(chat))}<span class="chat-tag">${t(chat.kind === 'buy' ? 'buyChat' : 'sellChat')}</span>${chat.unread ? `<span class="chat-dot" role="img" aria-label="${t('unreadCount', { n: chat.unread })}"></span>` : ''}</span></button>`;
      }).join('') : `<p class="card muted">${t('noChats')}</p>`);
  }

  function dialog(chat, unreadFrom) {
    let day;
    const today = date.format(Date.now());
    const messages = chat.messages.map((message, i) => {
      const dayLabel = date.format(message.at);
      const divider = dayLabel !== day ? `<p class="chat-divider">${dayLabel === today ? t('today') : dayLabel}</p>` : '';
      day = dayLabel;
      const unread = i === unreadFrom ? `<p class="chat-divider new-messages">${t('newMessages')}</p>` : '';
      const kind = has(replies, message.kind) ? 'you' : has(notes, message.kind) ? 'chat-note' : '';
      return `${divider}${unread}<div class="message ${kind}"><p>${text(chat, message)}</p></div>`;
    }).join('');
    const dots = '<span aria-hidden="true"><i></i><i></i><i></i></span>';
    const status = chat.pendingAt ? (Date.now() >= chat.typingAt ? `<p class="chat-typing" role="status">${t('typing')} ${dots}</p>` :
      `<p class="chat-closed" role="status">${t('waitingReply')}</p>`) : '';
    const footer = choices(chat).map(([kind, amount, disabled], index) =>
      chat.status === 'agreed' && index === 2 ? `<div class="card chat-deal"><strong>${t('dealReady')}</strong>${U.button(t('buyFor', { price: money(chat.dealPrice) }), 'buy-deal', '', 'primary', 'wallet')}</div>` :
        U.button(line(replies[kind], amount), 'chat-reply', kind, index === 0 && !chat.status ? 'primary' : '', '', !!(disabled || chat.status || chat.pendingAt)));
    return `<header class="dialog-head">${U.button(t('back'), 'nav', 'chats', '', 'back')}${avatar(chat)}
      <div class="grow"><h1>${chat.nick}</h1><p class="muted">${t(chat.title)} · ${money(chat.askPrice)}</p></div>
      <a class="dialog-close" href="#chats" data-action="close-chat">${t('closeChat')}</a></header>
      <div class="dialog-log" role="log" aria-label="${t('chats')}" tabindex="0">${messages || `<p class="chat-divider">${t('today')}</p>`}${status}</div>
      <div class="actions dialog-actions">${footer.join('')}</div>`;
  }

  P.Chat = { timestamp, read, estimate, clampPercent, percent, staleAt, schedule, publish, payOut, buyerType, offerPrice,
    forLot, activeBuy, openBuy, buy, nextAt, advance, respond, dismiss, unread, post, list, dialog };
})(window.Perekup);
