(function (P) {
  'use strict';

  const S = P.State;
  const U = P.UI;
  const { t, money } = P.I18n;
  const { mending: { thread, slider, defects }, minutes } = P.Data;
  const points = [[28, 31], [47, 28], [66, 33], [75, 51], [59, 59], [41, 62], [32, 78], [51, 82]];
  const steps = item => {
    const spec = defects[item.defects[0]];
    return spec ? spec.steps + item.market % ((spec.extra || 0) + 1) : 0;
  };
  const needle = () => S.value.tools.includes('needle');
  const needsThread = () => S.value.thread < thread.stitch;

  function finish(item) {
    const { gain, wrongGain } = defects[item.defects.shift()];
    const increase = item.badSeam ? wrongGain : gain;
    item.condition = Math.min(1, Math.round((item.condition + increase) * 10000) / 10000);
    item.repairStep = item.stitches = 0;
    item.badSeam = item.zipBroken = false;
    if (!item.defects.length) S.recordRepair(item);
    return t('mended', { n: Math.round(increase * 100) });
  }

  function buyThread() {
    if (!needsThread() || !S.pay(thread.cost)) return false;
    S.value.thread = thread.strength;
    return true;
  }

  function buySlider(item) {
    if (!item.zipBroken || item.defects[0] !== 'zipper' || !needle()) return '';
    const cost = S.partPrice(slider.cost);
    if (!S.pay(cost)) return t('noCash');
    item.spent += cost;
    return finish(item);
  }

  function run(item, action) {
    const defect = item.defects[0];
    const total = steps(item);
    if (!total || item.zipBroken) return '';
    if (defect !== 'stain' && !needle()) return t('needleNeeded');
    if (defects[defect].stitch) {
      const index = Number(action);
      const bit = 1 << index;
      if (action === '' || !Number.isInteger(index) || index < 0 || index >= total || item.stitches & bit) return '';
      if (needsThread()) return t('needThread');
      if (defect === 'tear' && index !== item.repairStep) item.badSeam = true;
      item.stitches |= bit;
      S.value.thread -= thread.stitch;
      item.spent += thread.cost * thread.stitch / thread.strength;
    } else if (action !== defect) return '';
    S.repairTime(minutes.mend);
    if (++item.repairStep === total) {
      if (defect === 'zipper' && Math.random() < slider.fail) {
        item.zipBroken = true;
        return t('sliderBroken');
      }
      return finish(item);
    }
    if (defect === 'tear' && needsThread()) {
      item.condition = Math.max(0, Math.round((item.condition - 0.05) * 10000) / 10000);
      return t('threadRanOut');
    }
    return '';
  }

  function targets(item, total) {
    const defect = item.defects[0];
    if (!defect || item.zipBroken || (defect !== 'stain' && !needle())) return '';
    if (!defects[defect].stitch) {
      const key = defect === 'stain' ? 'dab' : item.repairStep % 2 ? 'zipDown' : 'zipUp';
      return `<button type="button" class="btn repair-target motion-target ${key}" data-action="repair-tap" data-value="${defect}" aria-label="${t(key)}">${key === 'zipUp' ? '↑' : key === 'zipDown' ? '↓' : ''}</button>`;
    }
    const seam = points.slice(0, total);
    const next = seam.findIndex((_, i) => !(item.stitches & (1 << i)));
    const threads = seam.map(([x, y], i) => {
      const [sx, sy] = seam[i - 1] || [x - 12, y + 6];
      return `<path class="repair-thread${item.stitches & (1 << i) ? ' sewn' : ''}${P.Motion.drawing(item, i) ? ' fx-pending' : ''}" data-fx-stitch="${i}" d="M${sx} ${sy}L${x} ${y}"/>`;
    }).join('');
    return `<svg class="repair-seam" viewBox="0 0 100 100" aria-hidden="true"><polyline points="${seam.map(point => point.join(',')).join(' ')}"/>${threads}</svg>` +
      seam.map(([x, y], i) => {
        const done = item.stitches & (1 << i);
        return `<button type="button" class="btn repair-target stitch${i === next ? ' next motion-target' : ''}" style="left:${x}%;top:${y}%" data-action="repair-tap" data-value="${i}" aria-label="${t('stitchNumber', { n: i + 1 })}"${done || needsThread() ? ' disabled' : ''}>${done ? '✓' : i + 1}</button>`;
      }).join('');
  }

  function render(item, index) {
    const defect = item.defects[0];
    const total = steps(item);
    const stitching = defects[defect]?.stitch;
    const needsNeedle = defect && defect !== 'stain' && !needle();
    const prompt = !defect ? 'repairedClothes' : needsNeedle ? 'needleNeeded' : item.zipBroken ? 'sliderBroken' :
      stitching ? (needsThread() ? 'needThread' : item.badSeam ? 'stitchWrong' : defect === 'tear' ? 'stitchOrder' : 'stitchHole') :
        defect === 'stain' ? 'dab' : item.repairStep % 2 ? 'zipDown' : 'zipUp';
    return U.heading('benchEyebrow', 'clothingRepair', U.button(t('back'), 'nav', 'garage', '', 'back')) +
      `<section class="card clothing-repair"><h2>${U.title(item)}</h2><p class="muted">${t('condition', { n: Math.round(item.condition * 100) })}</p>
      ${stitching ? `<p class="muted">${t('threadStrength', { n: S.value.thread, total: thread.strength })}</p>` : ''}
      <div class="repair-art" style="--stain:${0.85 - 0.17 * item.repairStep};--fx-practice:${P.Motion.practice(defect)}">${U.art(item)}${targets(item, total)}</div>
      <p role="status">${t(prompt)}</p>${total ? `<progress max="${total}" value="${item.repairStep}" aria-label="${t('repairSteps', { n: item.repairStep, total })}"></progress>` : ''}
      <div class="actions">${needsNeedle ? U.button(t('workshop'), 'nav', 'workshop') :
        stitching && needsThread() ? U.button(t('buyThread', { cash: money(thread.cost) }), 'buy-thread') :
        item.zipBroken ? U.button(t('buySlider', { cash: money(S.partPrice(slider.cost)) }), 'buy-slider') : ''}
        ${U.postAction(item, index, total ? '' : 'primary')}</div></section>`;
  }

  P.Repair = { run, render, steps, needsThread, buyThread, buySlider };
})(window.Perekup);
