import { fleetDrawing } from './center.js';
import { benchmark } from '../model/lab.js';
import { t } from '../../../../shared/i18n.js';
import { num } from '../../../../shared/format.js';
import { readiness, footprint, available } from '../model/growth.js';
import { step } from '../model/engine.js';
import { budget, differences } from '../model/analysis.js';
import { say, usd, signed, lineItem, rateText } from './render.js';

const products = ['live', 'corp', 'agent'];
const projected = (s, rows) => readiness({ history: s.history.concat(rows) });
const cloudSpend = (r) => r.cloudCost + r.standby;
const ms = (x) => num(x) + say(' мс', ' ms');
const needed = (k) =>
  ({
    live: say(
      'Первый токен за 480 мс в среднем и не менее 95% принятых задач разработчиков за месяц.',
      'Average time to first token at most 480 ms, with at least 95% of developer jobs served in a month.',
    ),
    corp: say(
      'Два месяца подряд обрабатывай от 98% спроса с резервом под SLA. Модель должна решать от 80% корпоративных задач на тесте.',
      'Serve at least 98% of demand with an SLA buffer for two months running. Pass at least 80% of enterprise test cases.',
    ),
    agent: say(
      'Нужно решить 80% тестовых задач агентов и подготовить длинный контекст. Подойдёт кеш, сжатие или новое поколение моделей.',
      'Pass 80% of agent test cases. Support long contexts with prefix caching, quantization or a newer model generation.',
    ),
  })[k];

export function cloudSignal(s, r, key, prior) {
  const last = s.history.at(-1),
    stats = readiness(s);
  const n = r.month;
  if (products.includes(key)) {
    if (s.policy[key])
      return (
        say('Выручка за прошлый месяц', 'Last month’s sales') +
        ' · ' +
        usd(last.segments[{ live: 2, corp: 1, agent: 3 }[key]].revenue)
      );
    const qualified = s.history[stats[key] - 1];
    if (!qualified) return '';
    if (qualified.month < last.month) {
      if (key === 'live') {
        const dev = last.segments[0];
        return say(
          `М${last.month} · первый токен у разработчиков за ${ms(dev.ttft)}. Для приложений цель — 480 мс.`,
          `M${last.month} · developers saw the first token in ${ms(dev.ttft)}. Apps expect 480 ms or less.`,
        );
      }
      const accepted = rateText(stats.fill, 1);
      const test = rateText(r.segments[key === 'corp' ? 1 : 3].unit.success, 1);
      return key === 'corp'
        ? say(
            `М${last.month} · принято ${accepted} задач. Текущая модель решает ${test} корпоративных тестов.`,
            `M${last.month} · ${accepted} of jobs served. Current enterprise test pass rate · ${test}.`,
          )
        : say(
            `М${n} · модель решает ${test} тестовых задач агентов. Порог запуска — 80%.`,
            `M${n} · agent benchmark pass rate ${test}. Initial qualification required 80%.`,
          );
    }
    if (key === 'live' && prior && prior.month + 1 === qualified.month) {
      const initial = step(prior, {}).report.segments[0].ttft;
      if (initial > 480)
        return say(
          `Первый токен в М${qualified.month} · ${ms(qualified.segments[0].ttft)} вместо ${ms(initial)} при старом плане.`,
          `M${qualified.month} first token · ${ms(qualified.segments[0].ttft)} vs ${ms(initial)} on the old plan.`,
        );
    }
    if (key === 'live')
      return say(
        `М${stats.live} · первый токен за ${ms(qualified.segments[0].ttft)}. Порог — 480 мс.`,
        `M${stats.live} · first token in ${ms(qualified.segments[0].ttft)}. Target met (480 ms).`,
      );
    return key === 'corp'
      ? say(
          `М${stats.corp} · два месяца обслуживаешь от 98% спроса. Пройден тест качества.`,
          `M${stats.corp} · two months at 98% fill or better. Enterprise quality test passed.`,
        )
      : say(
          `М${stats.agent} · длинный контекст, ${rateText(qualified.segments[3].unit.success, 1)} решённых задач на тесте агентов.`,
          `M${stats.agent} · long contexts available. Agent test pass rate ${rateText(qualified.segments[3].unit.success, 1)}.`,
        );
  }
  if (n === 2)
    return say(
      `М1 · выполнено ${rateText(last.filled / last.tasks, 1)} задач. Ночью можно обрабатывать документы.`,
      `M1 · ${rateText(last.filled / last.tasks, 1)} of jobs served. Document processing can run overnight.`,
    );
  const arrived = r.owned - last.owned;
  if (arrived)
    return say(
      `Пришли ${arrived} GPU. В парке ${r.owned} своих и ${r.rented} арендованных.`,
      `${arrived} GPUs arrived. You own ${r.owned} and lease ${r.rented}.`,
    );
  if (n === 3 && r.d.rent && key === 'rent')
    return say(
      `Прогноз · первый токен за ${ms(r.segments[0].ttft)}. Для быстрого API нужно уложиться в 480 мс и принять от 95% задач.`,
      `Projected time to first token · ${ms(r.segments[0].ttft)}. Low-latency service requires 480 ms or less and at least 95% fill.`,
    );
  if (n === 3)
    return say(
      `За два месяца внешнее облако обошлось в ${usd(s.history.reduce((a, x) => a + cloudSpend(x), 0))}.`,
      `You spent ${usd(s.history.reduce((a, x) => a + cloudSpend(x), 0))} on overflow in two months.`,
    );
  if (key === 'service' && !stats.live)
    return say(
      `М${n - 1} · первый токен за ${ms(stats.delay)}. Быстрому API нужны 480 мс и приём 95% задач.`,
      `M${n - 1} · first token in ${ms(stats.delay)}. The low-latency API needs 480 ms and 95% fill.`,
    );
  if (key === 'buy' && !r.site.cabinets)
    return say(
      `Первые 8 GPU заняли все места. С первой поставкой добавится стойка на ${r.site.slots} GPU за ${usd(r.site.monthly, 0)}/мес. Аренда уже включает размещение.`,
      `Your first 8 GPUs fill the site. Your first delivery adds a ${r.site.slots}-GPU rack for ${usd(r.site.monthly, 0)}/mo. Leases include hosting.`,
    );
  if (key === 'buy')
    return say(
      `На площадке стойка на ${r.site.slots} GPU стоит ${usd(r.site.monthly, 0)}/мес. Свободных мест сейчас — ${r.site.spare}.`,
      `A ${r.site.slots}-GPU rack costs ${usd(r.site.monthly, 0)}/mo. Open slots today · ${r.site.spare}.`,
    );
  if (n === 4)
    return say(
      'За квартал накопилась история цен и задержек. Можно менять тарифы и резерв.',
      'One quarter of traffic is in. You can adjust prices and the SLA buffer.',
    );
  if (n === 5 && key === 'portfolio')
    return say(
      `Тест для корпораций · ${rateText(r.segments[1].unit.success, 1)} задач при пороге 80%.`,
      `Enterprise test pass rate · ${rateText(r.segments[1].unit.success, 1)}. Target 80%.`,
    );
  if (n === 6 && !stats.corp)
    return say(
      `Корпоративный API · месяцев с резервом и приёмом от 98% задач подряд — ${Math.min(stats.stable, 2)} из 2.`,
      `Enterprise API · ${Math.min(stats.stable, 2)} of 2 months with 98% fill and an SLA buffer.`,
    );
  return '';
}

// An order uses any vacant slots first, including space committed to an
// earlier shipment. Show only the incremental bill, beginning at delivery.
export function capacityTerms(s, r) {
  if (!s?.neo || !available(s, 'buy')) return '';
  const bought = r.d.buy,
    leases = r.d.rent;
  if (!bought && !leases) return '';
  const old = footprint(s.seed, r.owned + r.pendingUnits - bought);
  const updated = footprint(s.seed, r.owned + r.pendingUnits);
  const rent = leases * (720 * r.market.rent);
  const extra = updated.cost - old.cost;
  const date = r.month + 2;
  return `<div class="live-bill rack-terms">${
    bought
      ? say(
          `Поставка в М${date} · ${usd(r.capex)} сейчас. Доплата за стойки с М${date} — ${usd(extra, 0)}/мес. Свободных мест после поставки — ${updated.spare}.`,
          `Delivery M${date} · ${usd(r.capex)} upfront. Additional rack cost from M${date} · ${usd(extra, 0)}/mo. Open slots after delivery · ${updated.spare}.`,
        )
      : ''
  }
    ${
      leases
        ? say(
            `Аренда с размещением до М${r.month + 11} · ${usd(rent, 0)}/мес., всего ${usd(12 * rent)}.`,
            `Lease and hosting through M${r.month + 11} · ${usd(rent, 0)}/mo, ${usd(12 * rent)} total.`,
          )
        : ''
    }</div>`;
}

export function cloudBook(s, r) {
  const stats = readiness(s);
  if(s.lab && !s.legacy11) {
    const initial=benchmark(s.history[0]), current=benchmark(r);
    const total=Math.max(1,r.revenue);
    const sales=r.segments.filter(x=>x.tasks>0).sort((a,b)=>b.revenue-a.revenue);
    return `<section class="book fleet-profile">
      <button class="fleet-image" data-drill="fleet">
        <b>${r.owned+r.rented} GPU · V${r.generation+1} <span>${say('Парк','Fleet')} ↗</span></b>
        ${fleetDrawing(r)}
        <span><i>${say('Свои','Owned')} ${r.owned}</i><i>${say('Аренда','Leased')} ${r.rented}</i>${r.pendingUnits?' +'+r.pendingUnits+' ↗':''}</span>
      </button>
      ${r.month>=13?`<button data-testlab data-pick="portfolio" class="impact-strip">API · 16 GPU · ${say('к М1','vs M1')} ×${num(current.solved/initial.solved,2)} ↗</button>`:''}
      <b>${say('Прогноз выручки','Revenue forecast')} · M${r.month}</b>
      ${sales.map(x=>`<div class="mix-row" style="--width:${Math.max(0,Math.min(100,x.revenue/total*100))}%">${lineItem(t(x.id),usd(x.revenue))}</div>`).join('')}
      ${products.filter(k=>stats[k]&&!r.d[k]).map(k=>`<button class="impact-strip" data-pick="${k}">${t(k)} · ${say('Запустить','Launch')} ↗</button>`).join('')}
    </section>`;
  }
  return `<section class="book"><button class="impact-strip" data-drill="fleet">${say('Парк', 'Fleet')} · ${r.owned + r.rented} GPU ↗</button>
    ${lineItem(say('Свои', 'Owned'), r.owned)}${lineItem(say('Аренда', 'Leased'), r.rented)}
    ${r.pendingUnits ? lineItem(say('В пути', 'On order'), r.pendingUnits) : ''}
    ${lineItem(say('Внешнее облако', 'Overflow'), usd(cloudSpend(r)))}
    <b>${say('Выручка по услугам', 'Sales by service')}</b>
    ${r.segments
      .filter((x) => x.tasks > 0)
      .map((x) => lineItem(t(x.id), usd(x.revenue)))
      .join('')}
    ${products
      .filter((k) => stats[k] && !r.d[k])
      .map(
        (k) =>
          `<button class="impact-strip" data-pick="${k}">${t(k)} · ${say('Запустить', 'Launch')} ↗</button>`,
      )
      .join('')}
    </section>`;
}

// These are conditional paths, not a second optimization pass. Only the
// submitted plan and the inherited policy are evaluated under the same demand.
export function cloudHypothesis(s, r, after, before, stress) {
  if (!s.neo || r.month < 3 || after === before || after.stop || before.stop) return '';
  const open = readiness(s),
    planned = projected(s, after.rows),
    old = projected(s, before.rows);
  const k = products.find(
    (key) =>
      r.month >= { live: 3, corp: 5, agent: 8 }[key] &&
      !open[key] &&
      planned[key] !== old[key] &&
      Math.min(planned[key] || 36, old[key] || 36) < 36,
  );
  if (k) {
    const date = (m) => (m && m < 36 ? 'M' + (m + 1) : say('вне прогноза', 'outside forecast'));
    return `<button class="impact-strip capacity-clue" data-drill="fleet">${say('Прогноз запуска', 'Projected launch')} · ${t(k)} · ${date(old[k])} → ${date(planned[k])} ↗</button>`;
  }
  if (r.month < 6 || !stress) return '';
  const base = after.profit - before.profit;
  const opposing = stress
    .map((f, i) => {
      if (f.stop) return null;
      const prior = budget(s, {}, f.rows.length, i ? 'rush' : 'soft');
      const delta = f.profit - prior.profit;
      if (prior.stop || base * delta >= 0 || Math.abs(delta) < 1000) return null;
      return say(
        `При спросе ${i ? '+' : '−'}18% эффект на прибыль за ${f.rows.length} мес. ${signed(delta)} вместо ${signed(base)}.`,
        `At ${i ? '+' : '−'}18% demand, the ${f.rows.length}-month profit impact is ${signed(delta)} vs ${signed(base)} in the base case.`,
      );
    })
    .find(Boolean);
  return opposing
    ? `<button class="impact-strip capacity-clue" data-drill="fleet">${opposing} ↗</button>`
    : '';
}

function facilityPath(s, r, rows) {
  const scale = Math.max(
    ...rows.map((x) =>
      Math.max(x.capacity + x.d.burst * 180 * x.market.speed, ...x.windows.map((w) => w.demand)),
    ),
  );
  return `<div class="plant-path"><b>${say('Мощность парка и спрос в пик', 'Fleet capacity and peak demand')}</b>
   <div class="fine">${say('Парк / спрос в эквиваленте GPU первого поколения. Черта показывает пик.', 'Fleet / demand in G1 equivalents. Tick marks peak demand.')}</div>
   ${rows
     .map((x) => {
       const peak = Math.max(...x.windows.map((w) => w.demand));
       const owned =
         x.capacity -
         s.leases.filter((l) => l.end >= x.month).reduce((a, l) => a + l.speed * l.units * 180, 0) -
         r.d.rent * 180 * r.market.speed;
       const span = (v) => Math.max(0, (100 * v) / scale) + '%';
       const width = span(Math.min(owned, x.capacity));
       return `<div class="plant-bar"><span>M${x.month}</span><div class="track"><i style="width:${width}"></i><i style="width:${span(x.capacity - owned)}"></i><i class="cloud-band" style="width:${span(x.d.burst * 180 * x.market.speed)}"></i><em style="left:${span(peak)}"></em></div><b>${num(x.capacity / 180, 1)} / ${num(peak / 180, 1)}</b></div>`;
     })
     .join('')}
   <div class="fleet-key">${say('Свои', 'Owned')} <span>${say('Аренда', 'Leased')}</span> <b>${say('Лимит облака', 'Cloud limit')}</b></div></div>`;
}

function hourlyCost(r) {
  const rate = (bill, field) => {
    const productive = r.windows.reduce((sum, w) => sum + w[field], 0);
    return productive > 1e-8 ? usd(bill / productive, 2) : say('Нет нагрузки', 'No work');
  };
  return `<details><summary>${say('Сколько стоит час работы GPU', 'Cost per busy GPU hour')} · M${r.month}</summary>
 ${lineItem(say('Парк', 'Fleet'), rate(r.dep + r.rentCost + r.racks + r.kWh * r.market.power, 'base'))}
 ${lineItem(say('Внешнее облако', 'Overflow'), rate(cloudSpend(r), 'burst'))}
 <p class="fine">${say('На час вычислений в пересчёте на GPU первого поколения. В парке учтены амортизация, аренда, стойки и энергия, в облаке — весь счёт с резервом. При простое час работы дорожает.', 'Per productive hour on a first-generation GPU. Fleet costs include depreciation, leases, racks and power. Overflow includes standby and reserves. Idle capacity raises the average cost.')}</p></details>`;
}

export function fleetLedger(start, r, fact) {
  const n = r.month,
    rows = fact ? [r] : budget(start, r.d).rows;
  const verified = readiness(fact ? { history: start.history.concat(r) } : start);
  const candidate = projected(start, rows);
  const known = products.filter((k) => n >= { live: 3, corp: 5, agent: 8 }[k] || verified[k]);
  const forecast = rows.at(-1).month;
  const rentLeft =
    start.leases.reduce((v, l) => v + Math.max(0, l.end - forecast) * l.units * (l.rate * 720), 0) +
    r.d.rent * (r.market.rent * 720) * (n + 11 - forecast);
  const next = start.leases.filter((l) => l.end >= n).sort((a, b) => a.end - b.end)[0];
  const row = (key, caption, value) =>
    fact
      ? lineItem(caption, value)
      : `<button class="impact-strip" data-pick="${key}">${caption} · ${value} ↗</button>`;
  const stat = `${lineItem(say('Размещение своих GPU', 'Own rack fees'), usd(r.racks, 0))}
    ${lineItem(say('Свободно мест в стойках', 'Open rack slots'), r.site.spare)}
    ${lineItem(say('Новая стойка на 16 GPU', 'New rack for 16 GPUs'), usd(r.site.monthly, 0) + say('/мес.', '/mo'))}`;
  return `<div class="fleet-panel">
    ${!fact && n >= 6 && differences(start, r).length ? planResilience(start, r) : ''}
    ${facilityPath(start, r, rows)}
    ${row('buy', say('Свои', 'Owned'), r.owned + ' GPU')}
    ${row('rent', say('Аренда', 'Leased'), r.rented + ' GPU')}
    ${!fact && next ? lineItem(say('Возврат после М', 'Return after M') + next.end, next.units + ' GPU') : ''}
    ${row('burst', say('Внешнее облако', 'Overflow'), usd(cloudSpend(r)))}
    ${stat}${capacityTerms(start, r)}${n >= 6 ? hourlyCost(r) : ''}
    ${rentLeft ? `<p class="fine">${say(`После М${forecast} остаётся ${usd(rentLeft)} за аренду с размещением. Это обязательства за пределами показанного периода.`, `Lease and hosting fees still due after M${forecast} total ${usd(rentLeft)}.`)}</p>` : ''}
    ${known
      .map(
        (k) => `<div class="fleet-test">
      <b>${t(k)}</b> · ${
        verified[k] === 36
          ? say('проверка пройдена в М36', 'qualified in M36')
          : verified[k]
            ? say('доступно с М', 'available from M') + (verified[k] + 1)
            : candidate[k] && candidate[k] < 36
              ? say('по прогнозу с М', 'projected from M') + (candidate[k] + 1)
              : say('условия запуска', 'requirements')
      }
      ${!verified[k] ? `<p>${needed(k)}</p>` : ''}
      ${k === 'live' ? lineItem(say('До первого токена', 'First token'), ms(r.segments[0].ttft)) : ''}
      ${k === 'corp' ? lineItem(say('Принято задач', 'Jobs served'), rateText(r.filled / r.tasks, 1)) : ''}
      ${k !== 'live' ? lineItem(say('Тест модели', 'Model test'), rateText(r.segments[k === 'corp' ? 1 : 3].unit.success, 1)) : ''}
      ${!fact && verified[k] ? row(k, say('Поддержка', 'Support'), r.d[k] ? say('включена', 'active') : say('отключена', 'off')) : ''}
    </div>`,
      )
      .join('')}
  </div>`;
}

export function cloudRecap(s, r, top) {
  const opened = products.map((k) => [k, s.history.find((x) => x.d[k])?.month]).filter(([, n]) => n);
  const hardware = s.history.reduce((v, x) => v + x.capex, 0);
  const spend = s.history.reduce((v, x) => v + cloudSpend(x), 0);
  return (
    say(
      `На старте 8 GPU, к М${r.month} — ${r.owned + r.rented}. Своих — ${r.owned}, в аренде — ${r.rented}. За новые GPU заплачено ${usd(hardware)}, за внешнее облако — ${usd(spend)}.`,
      `You started with eight GPUs and finished with ${r.owned} owned and ${r.rented} leased. You spent ${usd(hardware)} on hardware and ${usd(spend)} on overflow.`,
    ) +
    (opened.length
      ? ' ' +
        opened
          .sort((a, b) => a[1] - b[1])
          .map(([k, n]) => 'M' + n + ' · ' + t(k))
          .join(' → ') +
        '. '
      : ' ') +
    say(
      `В М${r.month} больше всего выручки принёс сегмент «${t(top.id)}» — ${usd(top.revenue)}.`,
      `${t(top.id)} led M${r.month} sales at ${usd(top.revenue)}.`,
    )
  );
}

// Profit is compared over equal dates, not the cash balance of one path
// against the P&L of another. Never net a forced sale against a full period.
function planResilience(s, r) {
  const length = Math.min(6, 37 - r.month);
  const scenarios = ['soft', true, 'rush'].map((kind) => {
    const a = budget(s, {}, length, kind),
      b = budget(s, r.d, length, kind);
    const exit = (f) => say('Продажа', 'Exit') + ' M' + f.rows.at(-1).month;
    return [
      a.stop ? exit(a) : usd(a.profit),
      b.stop ? exit(b) : usd(b.profit),
      a.stop || b.stop ? '—' : signed(b.profit - a.profit),
      usd(b.minCash),
    ];
  });
  const labels = [
    say('Без правок', 'Old plan'),
    say('Новый план', 'New plan'),
    say('Δ прибыли', 'Δ profit'),
    say('Мин. денег', 'Min cash'),
  ];
  return `<div class="fleet-impact"><b>${say('Прибыль двух планов', 'Plan comparison · net income')} · M${r.month}–${r.month + length - 1}</b>
  <div class="stress-grid"><b>${say('Спрос', 'Demand')}</b><b>−18%</b><b>${say('База', 'Base')}</b><b>+18%</b>
  ${labels.map((l, i) => '<span>' + l + '</span>' + scenarios.map((x) => '<span>' + x[i] + '</span>').join('')).join('')}</div>
  <p class="fine">${say('Минимальный остаток относится к новому плану. Будущие запуски услуг в прогноз не входят.', 'Cash low is for the new plan. Neither forecast launches services for you.')}</p></div>`;
}
