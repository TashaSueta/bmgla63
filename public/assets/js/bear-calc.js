/* =====================================================================
   Математика калькулятора «Ловушка медведя».
   Алгоритм распределения войск перенесён с bear-helper.html без изменения
   логики: те же функции деления по процентам, подбора максимального марша
   и раскладки по маршам для трёх режимов (пропорция / максимум / приоритет).
   Файл не зависит от DOM — его можно проверять отдельно от страницы.
   ===================================================================== */
(function (root) {
  'use strict';

  const sum = (list) => list.reduce((acc, value) => acc + value, 0);

  /* Делит n войск на три типа по процентам r с наибольшим остатком:
     сумма всегда равна n, поэтому ни один солдат не теряется. */
  function partsOf(n, r) {
    const raw = r.map((p) => (n * p) / 100);
    const out = raw.map(Math.floor);
    const remain = n - sum(out);
    const order = [0, 1, 2].sort(
      (a, b) => raw[b] - Math.floor(raw[b]) - (raw[a] - Math.floor(raw[a])) || [2, 1, 0].indexOf(a) - [2, 1, 0].indexOf(b)
    );
    for (let k = 0; k < remain; k++) out[order[k % 3]] += 1;
    return out;
  }

  /* Максимальный размер марша, при котором пропорцию r можно повторить n раз
     на имеющихся запасах войск и не превысить вместимость. */
  function balancedMax(army, n, cap, r) {
    const total = sum(army);
    const perType = army.map((x) => Math.floor(x / n));
    let max = Math.min(cap, Math.floor(total / n));
    for (let i = 0; i < 3; i++) if (r[i] > 0) max = Math.min(max, Math.floor(((perType[i] + 1) * 100) / r[i]));
    const fits = (size) => partsOf(size, r).every((x, i) => x * n <= army[i]);
    for (let size = max; size >= 0; size--) if (fits(size)) return size;
    return 0;
  }

  /* Автоподбор пропорции: из готовых схем берём ту, что даёт самый полный марш. */
  const AUTO_RATIOS = [
    [10, 30, 60],
    [10, 20, 70],
    [10, 10, 80],
    [5, 5, 90],
    [1, 4, 95],
    [0, 0, 100]
  ];

  function autoR(army, n, cap) {
    let best = AUTO_RATIOS[0];
    let bestSize = -1;
    for (const r of AUTO_RATIOS) {
      const size = balancedMax(army, n, cap, r);
      if (size > bestSize) {
        best = r;
        bestSize = size;
      }
    }
    return best;
  }

  /* Раскладка войск по n маршам одинаковой вместимости. */
  function distribute(army, n, capacity, r, policy) {
    const total = sum(army);

    if (policy === 'priority') {
      /* Первый марш получает войска первым, остаток делится поровну по пропорции. */
      const first = partsOf(balancedMax(army, 1, capacity, r), r);
      const remaining = army.map((x, i) => x - first[i]);
      const rest = n > 1 ? distribute(remaining, n - 1, capacity, r, 'keep').rows : [];
      const rows = [first, ...rest];
      const allocated = [0, 1, 2].map((i) => sum(rows.map((row) => row[i])));
      const used = sum(allocated);
      return { rows, allocated, used, left: total - used, perMarch: Math.floor(used / n) };
    }

    if (policy === 'keep') {
      /* Одна и та же пропорция в каждом марше; марши могут остаться неполными. */
      const per = partsOf(balancedMax(army, n, capacity, r), r);
      const rows = Array.from({ length: n }, () => [...per]);
      const allocated = per.map((x) => x * n);
      const used = sum(allocated);
      return { rows, allocated, used, left: total - used, perMarch: sum(per) };
    }

    /* policy === 'fill': сначала забираем максимум войск, потом досыпаем дефицит. */
    const use = Math.min(total, n * capacity);
    const target = r.map((p) => (use * p) / 100);
    const allocated = target.map((v, i) => Math.min(army[i], Math.floor(v)));
    let remain = use - sum(allocated);
    for (const i of [2, 1, 0]) {
      const add = Math.min(remain, Math.max(0, army[i] - allocated[i]));
      allocated[i] += add;
      remain -= add;
    }
    if (remain !== 0) throw new Error('Не удалось распределить все доступные войска');
    const rows = Array.from({ length: n }, () => [0, 0, 0]);
    for (let j = 0; j < 3; j++) {
      const base = Math.floor(allocated[j] / n);
      const extra = allocated[j] % n;
      rows.forEach((row) => (row[j] += base));
      for (let x = 0; x < extra; x++) {
        const best = rows
          .map((row, i) => ({ i, t: sum(row) }))
          .filter((item) => item.t < capacity)
          .sort((a, b) => a.t - b.t || a.i - b.i)[0];
        if (!best) throw new Error('Вместимость марша превышена');
        rows[best.i][j] += 1;
      }
    }
    return { rows, allocated, used: sum(allocated), left: total - sum(allocated), perMarch: Math.floor(sum(allocated) / n) };
  }

  /* Фактическая пропорция марша в процентах — то, что получилось после округления. */
  function realRatio(row) {
    const total = sum(row);
    if (!total) return '0/0/0';
    return row.map((x) => Math.round((x * 1000) / total) / 10).join('/');
  }

  /* Уменьшает квоты до лимита, сохраняя их соотношение. */
  function scaleQuotas(quotas, limit) {
    const total = sum(quotas);
    if (!total || limit >= total) return [...quotas];
    const exact = quotas.map((x) => (x * limit) / total);
    const out = exact.map(Math.floor);
    const order = exact.map((v, i) => i).sort((a, b) => exact[b] - out[b] - (exact[a] - out[a]) || a - b);
    let gap = limit - sum(out);
    for (const i of order) {
      if (!gap) break;
      if (out[i] < quotas[i]) {
        out[i] += 1;
        gap -= 1;
      }
    }
    return out;
  }

  /* Раскладка при разных вместимостях маршей. */
  function variableRows(army, caps, r, policy) {
    if (!caps.length) return [];
    if (caps.every((x) => x === caps[0])) return distribute(army, caps.length, caps[0], r, policy).rows;
    if (policy === 'priority') {
      const first = distribute(army, 1, caps[0], r, 'keep').rows[0];
      return [first, ...variableRows(army.map((x, i) => x - first[i]), caps.slice(1), r, 'keep')];
    }
    const targets = caps.map((cap) => partsOf(cap, r));
    const totals = [0, 1, 2].map((j) => sum(targets.map((row) => row[j])));
    const factor = Math.min(1, ...totals.map((v, j) => (v ? army[j] / v : 1)));
    const rows = targets.map((row) => row.map((x) => Math.floor(x * factor)));
    if (policy === 'fill') {
      for (const j of [2, 1, 0]) {
        const available = army[j] - sum(rows.map((row) => row[j]));
        const rooms = rows.map((row, i) => caps[i] - sum(row));
        const extras = scaleQuotas(rooms, Math.min(available, sum(rooms)));
        extras.forEach((v, i) => (rows[i][j] += v));
      }
    }
    return rows;
  }

  function variableAuto(army, caps) {
    if (!caps.length) return AUTO_RATIOS[0];
    if (caps.every((x) => x === caps[0])) return autoR(army, caps.length, caps[0]);
    let best = AUTO_RATIOS[0];
    let size = -1;
    for (const r of AUTO_RATIOS) {
      const used = sum(variableRows(army, caps, r, 'keep').map(sum));
      if (used > size) {
        size = used;
        best = r;
      }
    }
    return best;
  }

  /* Полный расчёт: army — [пехота, копейщики, стрелки], caps — вместимость каждого марша. */
  function plan(army, caps, ratioValue, policy, baseCap) {
    const common = ratioValue === 'auto' ? variableAuto(army, caps) : String(ratioValue).split(',').map(Number);
    const variable = caps.some((x) => x !== baseCap);
    const rows = variableRows(army, caps, common, policy);
    const allocated = [0, 1, 2].map((i) => sum(rows.map((row) => row[i])));
    const used = sum(allocated);
    const targets = [0, 1, 2].map((i) => sum(caps.map((cap) => partsOf(cap, common)[i])));
    return { rows, allocated, used, left: sum(army) - used, r: common, variable, targets, caps };
  }

  const BearMath = { sum, partsOf, balancedMax, autoR, distribute, realRatio, scaleQuotas, variableRows, variableAuto, plan, AUTO_RATIOS };

  if (typeof module !== 'undefined' && module.exports) module.exports = BearMath;
  root.BMCalcBear = BearMath;
})(typeof window !== 'undefined' ? window : globalThis);
