(function (P) {
  'use strict';

  const D = P.Data;
  const S = P.State;
  const U = P.UI;
  const { t, money } = P.I18n;
  const screws = [[28, 32], [112, 32], [232, 32], [316, 32], [28, 192], [112, 192], [232, 192], [316, 192]];
  const allScrews = (1 << screws.length) - 1;
  const anchors = { 4: 1, 7: 2 };
  const layouts = {
    standard: {
      board: [35, 35, 136, 79, '<path class="trace" d="M7 38h25l10-10h23m-58 33h18l14-14h19m38-5h32m-21 22h21m-95 3h55"/><rect class="chipset" x="51" y="18" width="43" height="32" rx="4"/><path class="pins" d="M56 14h34m-34 40h34m9-31v22m-54-22v22"/><circle class="led" cx="118" cy="17" r="3"/>'],
      fan: [184, 35, 61, 72, '<circle class="chipset" cx="30" cy="28" r="22"/><path class="trace" d="M30 25q-16-16-5-17 8 2 8 17m0 4q22-11 18 1-5 7-17 3m-4 0q-4 24-12 15-3-8 9-17"/><circle class="led" cx="30" cy="28" r="4"/>'],
      port: [255, 35, 54, 61, '<rect class="chipset" x="9" y="11" width="35" height="21" rx="4"/><path class="pins" d="M16 20h21m-17 5h13"/>'],
      ssd: [246, 110, 63, 56, '<rect class="chipset" x="14" y="7" width="32" height="18" rx="3"/><path class="pins" d="M52 8v16m4-16v16M7 8v16"/>'],
      battery: [35, 123, 136, 48, '<path class="trace" d="M45 6v34m45-34v34"/><path class="pins" d="m68 5-5 9h7l-5 9"/>'],
    },
  };

  function count(mask) {
    return screws.filter((_, i) => mask & (1 << i)).length;
  }

  const requiredTools = repair => repair.test === 'tester' ? ['tester', ...repair.tools] : repair.tools;

  function plan(b) {
    const known = D.defects[b.diagnosis];
    const key = known?.part === b.selected ? b.diagnosis : b.selected;
    const fault = D.defects[key];
    if (!fault) return null;
    const cost = S.partPrice(fault.cost);
    return { key, ...fault, cost: cost + (b.selected === 'board' && b.harm ? D.shortSurcharge : 0) };
  }

  function guide(b) {
    if (b.tray) return 'useNew';
    if (b.step === 'closing') return b.screws === allScrews && !b.feet ? 'usePower' : 'useFinish';
    if (b.step === 'open') return 'usePlug';
    if (b.step === 'safe') return 'usePart';
    if (b.result) return b.result === 'works' ? 'passedTest' : 'failedTest';
    return b.screws ? 'useScrews' : 'useEdge';
  }

  function run(item, action, value) {
    const b = item.bench;
    const tools = S.value.tools;
    const open = b.step === 'open' || b.step === 'safe';
    const tick = key => S.repairTime(D.minutes[key]);
    const missing = tool => t('missingTool', { tool: t(tool) });

    switch (action) {
      case 'screw': {
        const i = Number(value);
        if (open || !screws[i]) return '';
        if (anchors[i] && !(b.feet & anchors[i])) return t('needFoot');
        b.screws ^= 1 << i;
        tick('screw');
        break;
      }
      case 'foot': {
        const bit = anchors[value];
        if (open || !bit) return '';
        b.feet ^= bit;
        tick('foot');
        return t(b.feet & bit ? 'footUp' : 'footDown');
      }
      case 'cover':
        if (b.step === 'safe') return t('needReconnect');
        if (!open && b.screws) return t('needScrews', { n: count(b.screws) });
        if (b.tray || b.loose.length) return t('needMounts');
        b.step = open ? 'closing' : 'open';
        b.selected = b.tool = b.result = '';
        tick('cover');
        break;
      case 'connector':
        if (!open) return t('needCover');
        if (b.tray || b.loose.length) return t('needMounts');
        b.step = b.step === 'open' ? 'safe' : 'open';
        b.selected = b.tool = '';
        tick('connector');
        if (b.step === 'open') return t('connectedHint');
        break;
      case 'tool':
        if (!open) return t('needCover');
        if (b.tray) return t('useNew');
        if (value !== 'inspect' && !tools.includes(value)) return missing(value);
        b.tool = value;
        return value === 'solder' ? t('solderMode') : t('toolMode', { tool: t(value) });
      case 'part': {
        if (!open || !D.parts.includes(value)) return '';
        if (b.tray) return t('useNew');
        b.selected = value;
        if (b.step !== 'safe') {
          if (value !== 'board') return t('plugFirst');
          if (!b.harm) tick('short');
          b.harm = true;
          return t('boardShort');
        }
        if (!b.tool) break;
        if (b.tool === 'tester' && !tools.includes('tester')) return missing('tester');
        if (b.tool === 'solder') return t('solderMode');
        const actual = D.defects[item.fault]?.part === value ? item.fault : value === 'board' && b.harm ? 'board' : '';
        const fault = D.defects[actual];
        tick('test');
        if (fault?.test === b.tool) {
          b.diagnosis = actual;
          return t('diagnosis', { part: t(actual) });
        }
        if (b.tool === 'inspect' && ['battery', 'port', 'board'].includes(value)) return t('needTester');
        if (b.tool === 'tester' && (value === 'ssd' || actual === 'water')) return t('needInspect');
        return t('noFault');
      }
      case 'mount':
      case 'remove':
      case 'install': {
        if (b.step !== 'safe') return t('plugFirst');
        const repair = plan(b);
        if (!repair) return t('fanHint');
        const attached = !b.loose.includes(b.selected);
        if (action === 'mount') {
          if (b.tray) return t('useNew');
          if (attached) b.loose.push(b.selected);
          else b.loose = b.loose.filter(part => part !== b.selected);
          tick('mount');
          return t(attached ? 'released' : 'mounted');
        }
        if (attached) return t('undoMounts');
        const need = requiredTools(repair).find(tool => !tools.includes(tool));
        if (need) return missing(need);
        if (repair.key === 'water' && b.waterFailed) return t('waterLoss');
        if (action === 'remove') {
          if (b.tray) return t('useNew');
          if (!S.pay(repair.cost)) return t('noCash');
          item.spent += repair.cost;
          b.tray = b.selected;
          tick('remove');
          break;
        }
        if (b.tray !== b.selected) return '';
        b.tray = '';
        if (b.selected === 'board') b.harm = false;
        const failed = repair.key === item.fault && repair.fail && Math.random() < repair.fail;
        if (failed) b.waterFailed = true;
        if (!failed && repair.key === item.fault) item.fault = '';
        if (!failed && repair.key === b.diagnosis) b.diagnosis = '';
        tick('install');
        return t(failed ? 'waterLoss' : 'installed');
      }
      case 'power':
        if (open) return t('closeFirst');
        tick('power');
        b.result = item.fault || b.harm || b.waterFailed ? 'broken' : 'works';
        if (b.screws === allScrews && !b.feet) b.step = 'closed';
        if (b.result === 'works') S.recordRepair(item);
        return t(b.result === 'broken' ? 'failedTest' : b.screws === allScrews ? 'passedTest' : 'missingAtPower');
      default:
        return '';
    }
    return t(guide(b));
  }

  function target(action, value, label, x, y, w, h, art, style = '') {
    return `<g class="hotspot ${style}" transform="translate(${x} ${y})" data-action="bench-${action}" data-value="${value}" role="button" tabindex="0" aria-label="${label}">
      <rect class="hit" width="${w}" height="${h}" rx="6"/><g class="hot-art">${art}</g></g>`;
  }

  function caseArt(b, model) {
    const closing = b.step === 'closing';
    return `<g class="case-skin"><rect class="lid" x="20" y="21" width="304" height="183" rx="16"/>
      <rect class="lid-inset" x="28" y="31" width="288" height="161" rx="11"/>
      <path class="vents" d="M92 72h160m-160 7h160m-160 7h160"/>
      <rect class="case-sticker" x="108" y="107" width="128" height="50" rx="5"/>
      <text x="172" y="129" class="machine-code" text-anchor="middle">${model.code}</text>
      <text x="172" y="144" class="art-label" text-anchor="middle">${t('coverText')}</text></g>` + screws.map(([x, y], i) => {
      const bit = anchors[i];
      const installed = b.screws & (1 << i);
      const lifted = b.feet & bit;
      const active = !b.result && (closing ? !installed : installed) ? 'motion-target' : '';
      if (bit && !lifted) return target('foot', i, t('footName', { n: bit }), x - 23, y - 23, 46, 46,
        '<rect class="foot-rubber" x="6" y="14" width="34" height="18" rx="5"/><path class="trace" d="M14 21h18m-18 5h18"/>', active);
      const screw = `<circle class="screw ${installed ? 'in' : 'out'}" cx="23" cy="${bit ? 34 : 23}" r="8"/>${installed ? `<path class="screw-cross" d="M20 ${bit ? 34 : 23}h6m-3-3v6"/>` : ''}`;
      return (bit ? target('screw', i, t('screwName', { n: i + 1 }), x - 23, y - 45, 46, 47, screw, active) +
        target('foot', i, t('footName', { n: bit }), x - 23, y + 2, 46, 45, '<path class="foot-tab" d="M7 2h32v13H7z"/><path class="trace" d="M16 8h14"/>', closing && installed && !b.result ? 'motion-target' : '') :
        target('screw', i, t('screwName', { n: i + 1 }), x - 23, y - 23, 46, 46, screw, active));
    }).join('');
  }

  function inside(b, model) {
    return `<rect class="inside" x="20" y="21" width="304" height="183" rx="16"/>
      <path class="wire" d="M95 119v-4h80q30 1 30 18m15-25v23m-47 30h51l16-36"/>` +
      Object.entries(layouts[model.shape]).map(([part, [x, y, w, h, art]]) => target('part', part, t(part), x, y, w, h,
        `<rect class="component part-${part}" width="${w}" height="${h}" rx="6"/>${art}
        <text class="art-label" x="${w / 2}" y="${h - 8}" text-anchor="middle">${t(part)}</text>`,
        `${b.selected === part ? 'selected' : ''} ${b.tray === part ? 'removed' : ''} ${b.loose.includes(part) ? 'loose' : ''} ${part === 'board' && b.harm ? 'damaged' : ''} ${b.step === 'safe' && !b.tray && (!b.selected || b.selected === part) ? 'motion-target' : ''}`)).join('') +
      target('connector', '', `${t('battPlug')} — ${t(b.step === 'open' ? 'plugLive' : 'plugSafe')}`, 178, 118, 58, 51,
        `<rect class="connector ${b.step === 'open' ? 'live' : ''}" x="8" y="9" width="41" height="25" rx="4"/>
        <path class="pins" d="M19 16v10m7-10v10m7-10v10m7-10v10"/><circle class="led" cx="29" cy="42" r="3"/>`, b.step === 'open' ? 'motion-target' : '');
  }

  function diagram(b, model, open) {
    return `<svg class="bench-art" viewBox="0 0 344 240" role="group" aria-label="${t('benchArt')}" style="--machine:${model.color};--fx-practice:${P.Motion.practice('bench')}">
      <defs><pattern id="mat-grid" width="16" height="16" patternUnits="userSpaceOnUse"><path d="M16 0H0v16" fill="none" stroke="#27353a" stroke-width="1"/></pattern></defs>
      <rect width="344" height="240" fill="url(#mat-grid)"/><path class="rulers" d="M8 50V12h32m266 0h30v38M8 214v17h31m266 0h31v-17"/>
      <g class="bench-device">${open ? inside(b, model) : caseArt(b, model)}
      ${target('cover', '', open ? t('coverOn') : t('coverOff'), 134, 176, 76, 50,
        `<path class="edge-grip" d="M13 20h50v9H13z"/><path class="pins" d="M27 24h22"/><text class="art-label" x="38" y="43" text-anchor="middle">${t('edge')}</text>`, !open && !b.screws ? 'motion-target' : '')}</g>
    </svg>`;
  }

  function panel(b, open) {
    if (!open) return `<div class="card bench-panel"><div class="grow"><p class="eyebrow">${t('coverText')}</p><h2>${t(b.result || (b.step === 'closing' ? 'closingPhase' : 'closedPhase'))}</h2></div>
      ${U.button(t('turnOn'), 'bench-power', '', 'primary', 'power')}</div>`;
    if (b.tray) return `<div class="card bench-panel tray"><div class="grow"><p class="eyebrow">${t('tray')}</p><h2>${t('oldPart', { part: t(b.tray) })}</h2></div>
      ${U.button(t('newPart'), 'bench-install', '', 'primary', 'plus')}</div>`;
    if (!b.selected) return `<div class="card bench-panel"><div class="grow"><p class="eyebrow">${t('battPlug')}</p><h2>${t(b.step === 'open' ? 'plugLive' : 'plugSafe')}</h2></div>
      <span class="chip">${t('mounts')}</span></div>`;
    const repair = plan(b);
    const diagnosis = D.defects[b.diagnosis]?.part === b.selected ? t('diagnosis', { part: t(b.diagnosis) }) : t('unknown');
    return `<div class="card part-panel"><div class="part-header"><div class="grow"><p class="eyebrow">${diagnosis}</p><h2>${t(b.selected)}</h2></div>
      ${repair ? `<span class="chip">${t(b.loose.includes(b.selected) ? 'released' : 'secure')}</span>` : ''}</div>
      ${repair ? `<div class="actions">${U.button(t(b.loose.includes(b.selected) ? 'tighten' : 'loosen'), 'bench-mount')}${U.button(`${t('replace')} · ${money(repair.cost)}`, 'bench-remove', '', 'primary')}</div>` : `<p class="muted">${t('fanHint')}</p>`}</div>`;
  }

  function render(item, notice) {
    const b = item.bench;
    const model = D.models[item.model];
    const open = b.step === 'open' || b.step === 'safe';
    const phase = t(`${b.step}Phase`);
    return U.heading('benchEyebrow', 'bench', U.button(t('back'), 'nav', 'garage', '', 'back')) +
      `<section class="machine"><div class="machine-head"><div class="grow"><p class="eyebrow">${model.code} / ${model.year}</p><h2>${t(model.name)}</h2></div><span class="chip">${phase}</span></div>
      ${diagram(b, model, open)}
      <div class="machine-tail"><span>${open ? `${t('battPlug')} · ${t(b.step === 'open' ? 'plugLive' : 'plugSafe')}` : t('screwCount', { n: count(b.screws), total: screws.length })}</span><span class="signal ${b.step === 'open' ? 'live' : ''}" aria-hidden="true"></span></div></section>
      ${item.symptom ? `<p class="bench-report">${t('report', { symptom: t(item.symptom) })}</p>` : ''}
      <div class="tools">${['inspect', 'tester', 'solder'].map(tool => `<button type="button" class="btn ${tool !== 'inspect' && !S.value.tools.includes(tool) ? 'unowned' : ''}" data-action="bench-tool" data-value="${tool}" aria-pressed="${tool === b.tool}">${U.icon(tool)}<span>${t(tool)}</span></button>`).join('')}</div>
      ${panel(b, open)}${U.hint(notice || t(guide(b)), b.harm || b.waterFailed || b.step === 'open' ? 'warn' : '')}`;
  }

  P.Workbench = { run, render, allScrews, screwCount: screws.length, feet: Object.keys(anchors), requiredTools };
})(window.Perekup);
