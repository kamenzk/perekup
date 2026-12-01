(function (P) {
  'use strict';

  P.Data = {
    startCash: 5000,
    levels: {
      1: { repairs: 0 },
      2: { repairs: 3 },
      3: { repairs: 8 },
    },
    dreamCash: 50000,
    market: { batch: 6, max: 24 },
    perks: { slots: 1, listings: 12, discount: 0, speed: 0 },
    upgrades: {
      slot2: { stat: 'slots', value: 2, cost: 2500, level: 1 },
      slot3: { stat: 'slots', value: 3, cost: 12000, level: 2, prev: 2 },
      slot4: { stat: 'slots', value: 4, cost: 30000, level: 3, prev: 3 },
      feed18: { stat: 'listings', value: 18, cost: 2000, level: 1 },
      feed24: { stat: 'listings', value: 24, cost: 8000, level: 2, prev: 18 },
      parts5: { stat: 'discount', value: 5, cost: 5000, level: 2 },
      parts10: { stat: 'discount', value: 10, cost: 15000, level: 3, prev: 5 },
      repair20: { stat: 'speed', value: 20, cost: 6000, level: 2 },
    },
    mending: {
      thread: { cost: 150, strength: 100, stitch: 6 },
      slider: { cost: 120, fail: 0.20 },
      defects: {
        stain: { steps: 4, gain: 0.10 },
        hole: { steps: 3, gain: 0.15, stitch: true },
        tear: { steps: 6, extra: 2, gain: 0.25, wrongGain: 0.12, stitch: true },
        zipper: { steps: 3, gain: 0.10 },
      },
    },
    categories: {
      clothing: {
        level: 1, buy: [0.40, 0.60], sell: [0.80, 1],
        templates: {
          clothTee: { market: [500, 1500], defects: ['stain'] },
          clothJeans: { market: [1100, 2900], defects: ['hole'] },
          clothHoodie: { market: [1600, 3400], defects: ['zipper'] },
          clothJacket: { market: [2600, 5000], defects: ['tear'] },
          clothSweater: { market: [1000, 2600], defects: ['stain'] },
          clothVest: { market: [900, 2300], defects: ['hole'] },
        },
        copy: ['clothCopy1', 'clothCopy2', 'clothCopy3', 'clothCopy4'],
      },
      collectibles: {
        level: 1, fakeChance: 0.15, fakeValue: 0.20, spread: [0.40, 0.10],
        templates: ['collectCard', 'collectCoin', 'collectPin', 'collectFigure', 'collectToken', 'collectAlbum'],
        rarities: {
          legendary: { weight: 0.07, price: [6500, 15000], marketRate: [1.9, 3], clue: 'legendaryClue' },
          rare: { weight: 0.28, price: [1500, 6000], marketRate: [1.2, 1.9], clue: 'rareClue' },
          common: { weight: 0.65, price: [100, 1400], marketRate: [0.8, 1.2], clue: 'commonClue' },
        },
        copy: ['collectCopy1', 'collectCopy2', 'collectCopy3', 'collectCopy4'],
      },
      tech: { level: 2 },
    },
    models: {
      office: { name: 'modelOffice', year: 2015, code: 'O-15', market: 7000, shape: 'standard', color: '#8fa8b4', faults: ['battery', 'port', 'ssd'] },
      home: { name: 'modelHome', year: 2019, code: 'H-19', market: 14000, shape: 'standard', color: '#b5a1d5' },
      game: { name: 'modelGame', year: 2021, code: 'G-21', market: 35000, shape: 'standard', color: '#c8ae81', faults: ['board', 'board', 'water', 'water', 'battery', 'port', 'ssd'] },
    },
    starter: { category: 'clothing', template: 'clothJacket', market: 4000, condition: 0.75, defects: ['tear'] },
    sellers: ['fast', 'firm', 'shady'],
    nicknames: ['Мастер', 'Коллекционер', 'Хранитель', 'Любитель', 'Знаток', 'Собиратель'].flatMap(title =>
      ['Пылесосов', 'Носков', 'Пуговиц', 'Чехлов', 'Скрепок', 'Бубликов', 'Котов', 'Чашек', 'Клубков', 'Пакетов'].map(thing => title + thing)),
    trade: {
      buy: [0.44, 0.65], sell: [0.80, 0.90], salvage: [0.30, 0.40], condition: [0.93, 1],
      discount: 0.10, symptomMatch: 0.75, refresh: 20,
      missingScrew: 0.12,
    },
    simulationBuyRatio: 0.58,
    parts: ['battery', 'board', 'fan', 'port', 'ssd'],
    tools: { driver: 0, needle: 300, loupe: 1500, tester: 1500, solder: 3000 },
    toolLevels: { solder: 2 },
    defects: {
      battery: { part: 'battery', symptoms: ['symNoPower', 'symNoCharge'], test: 'tester', tools: [], cost: 1200 },
      port: { part: 'port', symptoms: ['symLoose'], test: 'tester', tools: ['solder'], cost: 900 },
      ssd: { part: 'ssd', symptoms: ['symNoBoot'], test: 'inspect', tools: [], cost: 1800 },
      board: { part: 'board', symptoms: ['symBurnt', 'symRepaired'], test: 'tester', tools: ['solder'], cost: 3500 },
      water: { part: 'board', symptoms: ['symTea'], test: 'inspect', tools: ['solder'], cost: 2800, fail: 0.5 },
    },
    minutes: { start: 9 * 60, buy: 2, mend: 2, screw: 2, foot: 2, cover: 4, connector: 2, test: 6, mount: 3, remove: 4, install: 10, power: 3, short: 2 },
    shortSurcharge: 700,
  };
})(window.Perekup);
