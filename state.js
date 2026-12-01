(function (P) {
  'use strict';

  const D = P.Data;
  const key = 'perekup.save';
  const version = 8;
  const maxLevel = Object.keys(D.levels).length;
  let value;

  function bench() {
    return {
      step: 'closed', screws: 255, feet: 0, loose: [], tray: '',
      selected: '', tool: '', diagnosis: '', harm: false, waterFailed: false, result: '',
    };
  }

  function device(item) {
    const { category = 'tech', ...rest } = item;
    return {
      category, spent: 0, forSale: false, ...rest,
      ...(category === 'tech' ? { bench: bench() } : category === 'clothing' ? { defects: [...item.defects], repairStep: 0, stitches: 0 } : {}),
    };
  }

  function fresh() {
    return {
      version, cash: D.startCash, minutes: 0, tools: ['driver'], repairs: 0, level: 1,
      perks: { ...D.perks }, thread: 0,
      garage: [device({ ...D.starter, id: 'starter', price: 0 })],
      feed: { round: -1, lots: [] }, chats: [],
    };
  }

  function number(n, fallback, min = 0, max = Number.MAX_SAFE_INTEGER) {
    if (typeof n === 'string' && n.trim()) n = Number(n);
    return typeof n === 'number' && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  }

  function pick(value, choices, fallback = '') {
    return choices.includes(value) ? value : fallback;
  }

  function readBench(raw) {
    if (!raw || typeof raw !== 'object') return bench();
    return {
      step: pick(raw.step, ['closed', 'open', 'safe', 'closing'], 'closed'),
      screws: number(raw.screws, 255, 0, 255) | 0,
      feet: number(raw.feet, 0, 0, 3) | 0,
      loose: Array.isArray(raw.loose) ? [...new Set(raw.loose.filter(part => D.parts.includes(part)))] : [],
      tray: pick(raw.tray, D.parts), selected: pick(raw.selected, D.parts),
      tool: pick(raw.tool, ['inspect', 'tester', 'solder']),
      diagnosis: pick(raw.diagnosis, Object.keys(D.defects)),
      harm: raw.harm === true, waterFailed: raw.waterFailed === true,
      result: pick(raw.result, ['works', 'broken']),
    };
  }

  function readItem(raw, listing = false) {
    if (!raw || typeof raw !== 'object') return;
    const category = raw.category ?? 'tech';
    if (typeof category !== 'string') return;
    const condition = number(raw.condition, 1, 0, 1);
    if (category === 'tech' && typeof raw.model === 'string' && Object.hasOwn(D.models, raw.model)) {
      const fault = pick(raw.fault ?? raw.defect, Object.keys(D.defects));
      if (listing && !fault) return;
      const symptoms = Object.values(D.defects).flatMap(fault => fault.symptoms);
      return { category, condition, model: raw.model, fault, symptom: pick(raw.symptom, symptoms, listing ? D.defects[fault].symptoms[0] : '') };
    }
    const data = D.categories[category];
    const template = raw.template;
    if (category === 'clothing' && typeof template === 'string' && Object.hasOwn(data.templates, template)) {
      const spec = data.templates[template];
      const defects = Array.isArray(raw.defects) ? [...new Set(raw.defects.filter(key => Object.hasOwn(D.mending.defects, key)))] : [...spec.defects];
      return { category, template, condition, market: Math.round(number(raw.market, spec.market[0], ...spec.market)), defects: listing && !defects.length ? [...spec.defects] : defects };
    }
    if (category === 'collectibles' && data.templates.includes(template)) {
      const rarity = pick(raw.rarity, Object.keys(data.rarities), 'common');
      const { price, marketRate } = data.rarities[rarity];
      return { category, template, rarity, condition, fake: raw.fake === true, market: number(raw.market, price[0], 1, Math.ceil(price[1] * marketRate[1])),
        ...(raw.defectClue === 'collectDamageClue' ? { defectClue: raw.defectClue } : {}) };
    }
  }

  function readMending(raw, item, legacy) {
    let repairStep = number(raw.repairStep, 0, 0, 12) | 0;
    if (!legacy) return { repairStep, stitches: number(raw.stitches, 0, 0, 255) | 0, badSeam: raw.badSeam === true, zipBroken: raw.zipBroken === true };
    const oldSteps = { stain: 4, hole: 2, zipper: 6 };
    const count = item.defects.length;
    while (oldSteps[item.defects[0]] && repairStep >= oldSteps[item.defects[0]]) {
      repairStep -= oldSteps[item.defects.shift()];
    }
    // v4 gave the condition bonus only after every selected tap finished.
    item.condition = Math.min(1, item.condition + ([0, 0.10, 0.175, 0.25][count - item.defects.length] || 0));
    if (item.defects[0] === 'zipper') repairStep = Math.floor(repairStep / 2);
    return { repairStep, stitches: item.defects[0] === 'hole' ? (1 << repairStep) - 1 : 0 };
  }

  function migrate(raw) {
    const save = fresh();
    if (!raw || typeof raw !== 'object') return save;
    const previous = number(raw.version, 0);
    const legacy = previous < 5;
    save.cash = Math.round(number(raw.cash ?? raw.money, save.cash));
    save.minutes = number(raw.minutes ?? raw.time, 0);
    save.repairs = Math.floor(number(raw.repairs, 0));
    save.level = Math.floor(number(raw.level, 1, 1, maxLevel));
    if (legacy) Object.assign(save.perks, { slots: save.level + 1, listings: 6 * (save.level + 1), discount: 5 * (save.level - 1) });
    else for (const { stat, value } of Object.values(D.upgrades)) {
      if (raw.perks?.[stat] === value) save.perks[stat] = value;
    }
    save.thread = number(raw.thread, 0, 0, D.mending.thread.strength) | 0;
    const tools = Array.isArray(raw.tools) ? raw.tools : Object.keys(D.tools).filter(tool => raw.tools?.[tool] === true);
    save.tools = Object.keys(D.tools).filter(tool => tool === 'driver' || tools.includes(tool));
    save.garage = Array.isArray(raw.garage) ? raw.garage.flatMap((item, index) => {
      const details = readItem(item);
      if (!details) return [];
      const repair = details.category === 'tech' ? { bench: readBench(item.bench) } :
        details.category === 'clothing' ? readMending(item, details, legacy) : {};
      const forSale = previous >= version && item.forSale === true && P.Chat.timestamp(item.listedAt) > 0 &&
        Number.isSafeInteger(item.askPrice) && item.askPrice > 0;
      return [{ ...details, ...repair,
        id: typeof item.id === 'string' ? item.id : `legacy-${index}`,
        price: number(item.price, 0), spent: number(item.spent, 0), repairCredited: item.repairCredited === true,
         ...(item.sellerLie === true && details.category !== 'collectibles' ? { sellerLie: true } : {}),
        forSale, ...(forSale ? { askPrice: item.askPrice, listedAt: item.listedAt, nextBuyerAt: P.Chat.timestamp(item.nextBuyerAt) } : {}),
      }];
    }) : [];
    if (previous >= version) save.chats = P.Chat.read(raw.chats, save.garage);
    const round = raw.feed?.round;
    if (Number.isInteger(round) && round >= 0 && Array.isArray(raw.feed.lots)) {
      const ids = new Set();
      const nicks = new Set();
      save.feed = {
        round,
        lots: raw.feed.lots.slice(0, D.market.max * 2).flatMap((lot, index) => {
          const details = readItem(lot, true);
          if (!details || !D.sellers.includes(lot.seller)) return [];
          const price = Math.round(number(lot.price, 0));
          if (!price) return [];
          let id = typeof lot.id === 'string' && /^[\w-]+$/.test(lot.id) ? lot.id : `${round}-${index}`;
          while (ids.has(id)) id += '-';
          ids.add(id);
          const nick = D.nicknames.includes(lot.nick) && !nicks.has(lot.nick) ? lot.nick : D.nicknames.find(name => !nicks.has(name));
          nicks.add(nick);
          const variants = D.categories[details.category].copy || [];
          const copy = pick(lot.copy, variants, variants[0]);
          return [{ ...details, id, nick, copy, seller: lot.seller, price, gone: lot.gone === true }];
        }),
      };
    }
    return save;
  }

  P.State = {
    device,
    get value() { return value; },
    withFresh(run) {
      const current = value;
      value = fresh();
      try { return run(value); }
      finally { value = current; }
    },
    recordRepair(item) {
      if (item.repairCredited) return;
      item.repairCredited = true;
      value.repairs++;
      while (D.levels[value.level + 1]?.repairs <= value.repairs) value.level++;
    },
    upgradeStatus(key) {
      if (!Object.hasOwn(D.upgrades, key)) return 'owned';
      const { stat, value: target, prev, level, cost } = D.upgrades[key];
      if (value.perks[stat] >= target) return 'owned';
      if (value.level < level) return 'levelLocked';
      if (value.perks[stat] < (prev || 0)) return 'requiresPrevious';
      return value.cash < cost ? 'noCash' : '';
    },
    upgrade(key) {
      if (this.upgradeStatus(key)) return false;
      const { stat, value: target, cost } = D.upgrades[key];
      this.pay(cost);
      value.perks[stat] = target;
      return true;
    },
    dreamReady() { return value.level === maxLevel && value.cash >= D.dreamCash; },
    load() {
      try { value = migrate(JSON.parse(localStorage.getItem(key))); }
      catch { value = fresh(); }
      return value;
    },
    save() {
      try { localStorage.setItem(key, JSON.stringify(value)); }
      catch { /* Storage can be unavailable under file://. */ }
    },
    pay(cost) {
      if (value.cash < cost) return false;
      value.cash -= cost;
      return true;
    },
    partPrice(cost) { return Math.round(cost * (100 - value.perks.discount) / 100); },
    repairTime(minutes) { this.tick(minutes * (100 - value.perks.speed) / 100); },
    tick(minutes) { value.minutes = Math.round((value.minutes + minutes) * 10) / 10; },
  };
})(window.Perekup);
