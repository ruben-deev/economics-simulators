import { t } from '../../../../shared/i18n.js';
import { num } from '../../../../shared/format.js';
import { ratio, PROJECTS } from '../model/config.js';
import { benchmark, labProject } from '../model/lab.js';
import { say, usd, signed } from './render.js';

const volume = (x) => num(x, x < 1 ? 2 : 1) + say(' млн', 'M');
const share = (x) => num(100 * x, 1) + '%';
const engineering = (k) => ['project', 'portfolio', 'caching', 'compression'].includes(k);

const sample = (r, view) => view.bench || (r.month === 17 ? 'hard' : r.month === 21 ? 'chain' : 'mix');
export function labCase(s, r, k, agenda, view = {}) {
  if (!s.lab || r.month < 13) return;
  if (k === 'effort') {
    return {
      headline: say('Сколько токенов потратить до ответа?', 'How many tokens for reasoning?'),
      reason: !r.d.effort
        ? say(
            'Разработчики проверяют код с первой попытки. Обдумывание снижает риск ошибки, но задерживает ответ.',
            'Developers test generated code on the first try. A larger reasoning budget can prevent errors but adds latency.',
          )
        : say(
            `Чем чаще код проходит тест сразу, тем больше заказов. ${r.d.billing ? 'При оплате за успех обдумывание за твой счёт.' : 'Клиенты платят и за обдумывание.'}`,
            `More buyers sign up as first-pass accuracy improves. ${r.d.billing ? 'On outcome contracts you pay for reasoning.' : 'Customers pay for reasoning tokens too.'}`,
          ),
    };
  }
  if (k === 'agent' && r.month >= 27) {
    const x = r.products.chain;
    return {
      headline: say('Один вызов или задача целиком?', 'One API call or the whole job?'),
      reason: x
        ? say(
            `Проверки стоят ${usd(x.check)}. На каждый шаг агент передаёт всю историю.${r.d.effort ? ' Сначала модель строит план.' : ''}`,
            `Checks cost ${usd(x.check)}. Each step reads the full history.${r.d.effort ? ' Planning runs on step one.' : ''}`,
          )
        : say(
            'Вместо отдельных вызовов можно вести задачу до конца. Одна пропущенная ошибка испортит всю цепочку.',
            'Take over a workflow from start to finish. One missed error can invalidate the whole run.',
          ),
    };
  }
  if (agenda.issue === 'agentTrial' && [agenda.primary, agenda.secondary].includes(k)) {
    const accuracy = share(r.segments[3].unit.success);
    return {
      headline: say('Справимся с задачами агентов?', 'Can you run agent workflows?'),
      reason: say(
        `На тесте агентов ${accuracy} успехов. Для запуска нужно 80% за месяц и технология для длинного контекста — кеш, квантизация или новая модель.`,
        `Your agent tests pass ${accuracy} of the time. Reach 80% over a month with prefix caching, quantization or a newer model.`,
      ),
    };
  }
  if (
    engineering(k) &&
    ((agenda.issue === 'workload' && r.month <= 22) || (k === 'project' && r.d.project))
  ) {
    const profile = sample(r, view);
    const a = benchmark(r, profile);
    const subtitle =
      profile === 'chain'
        ? say('Цепочки', 'Agent runs')
        : profile === 'hard'
          ? say('Сложные задачи', 'Hard tasks')
          : 'API';
    if (r.d.project && k === 'project') {
      const next = benchmark(labProject(r), profile);
      const start = r.month + Object.values(PROJECTS)[r.d.project - 1][1];
      const quality =
        share(a.quality) === share(next.quality)
          ? share(a.quality)
          : share(a.quality) + ' → ' + share(next.quality);
      return {
        headline: t(Object.keys(PROJECTS)[r.d.project - 1]) + ' · M' + start,
        reason: say(
          `${subtitle} на 16 GPU · решено ${volume(a.solved)} → ${volume(next.solved)} за месяц. Успех ${quality}.`,
          `${subtitle} on 16 GPUs · ${volume(a.solved)} → ${volume(next.solved)} solved per month. Success rate ${quality}.`,
        ),
      };
    }
    const launch = s.projects
      .filter((x) => x.start === r.month)
      .map((x) => t(x.name))
      .join(' · ');
    const headline =
      profile === 'chain'
        ? say('Как часто агент выполнит все шаги?', 'How often will agents finish?')
        : profile === 'hard'
          ? say('А если дать модели время подумать?', 'What if the model thinks before answering?')
          : say('Что дадут те же 16 GPU?', 'How much can the same 16 GPUs do?');
    const reason =
      profile === 'hard'
        ? say(
            `В тесте на сложных задачах модель тратит 1 024 токена до ответа. Генерация занимает ${share(1 - a.prompt)} времени GPU.`,
            `On hard tasks, the model uses 1,024 tokens before answering. Generation takes ${share(1 - a.prompt)} of GPU time.`,
          )
        : profile === 'chain'
          ? say(
              `В тесте из шести шагов агент справляется в ${share(a.quality)} случаев. На каждом шаге он заново читает историю.`,
              `Agents complete ${share(a.quality)} of six-step runs. Each step reads the growing history again.`,
            )
          : say(
              `На чтение запросов уходит ${share(a.prompt)} времени GPU. Выбери проект или модель и повтори тест.`,
              `Reading prompts takes ${share(a.prompt)} of GPU time. Try a project or a model and rerun the benchmark.`,
            );
    return { headline: launch ? say('Запуск · ', 'Live · ') + launch : headline, reason };
  }
  if (agenda.issue !== 'workload' || ![agenda.primary, agenda.secondary].includes(k)) return;
  if ([23, 32, 33].includes(r.month) && ['input', 'output', 'batchDeal'].includes(k))
    return {
      headline: say('Сколько стоит короткий запрос?', 'How low can you price short requests?'),
      reason: say(
        'Разработчики готовы обрабатывать миллионы коротких запросов. Снизив тариф, ты дашь скидку и действующим клиентам.',
        'There’s a market for millions of short requests. A price cut also gives your existing users a discount.',
      ),
    };
}

function bars(s, r, trace, preview) {
  const first = s.history[0];
  const rows = [];
  const point = (m, x) => rows.push({ ...benchmark(x, trace), m });
  point('M1', first);
  if (r.month > 12) point('M12', s.history[11]);
  if (r.month > 24) point('M24', s.history[23]);
  point('M' + r.month, r);
  if (preview) point('→ M' + (r.month + Object.values(PROJECTS)[r.d.project - 1][1]), labProject(r));
  const top = Math.max(...rows.map((x) => x.solved));
  return `<div class="bench-chart"><div>${say('Решено за месяц', 'Solved per month')}</div><div>${say('Успех', 'Success')}</div><div>$/1k</div>
  ${rows.map((x, i) => `<div class="trace-line" data-next="${preview && i === rows.length - 1}" style="--width:${(100 * x.solved) / top}%"><span>${x.m}</span><b>${volume(x.solved)}</b></div><b>${share(x.quality)}</b><b>$${num(x.cost / 1000, 2)}</b>`).join('')}</div>`;
}

function bench(s, r, view) {
  const trace = sample(r, view);
  const base = benchmark(s.history[0], trace),
    current = benchmark(r, trace),
    preview = !!r.d.project;
  const future = preview ? benchmark(labProject(r), trace) : current;
  const tag = preview ? say('Проект', 'Project') : say('К М1', 'vs M1');
  const label = view.bench ? say('Бенчмарк', 'Benchmark') : say('Запустить тест', 'Run benchmark');
  const text = `${tag} ×${num(future.solved / (preview ? current : base).solved, 2)}`;
  const open = !!view.bench;
  return `<div class="lab-panel">
    <button class="bench-head" type="button" data-bench="${open ? '' : trace}" aria-expanded="${open}"><b>${label} · 16 GPU</b> <span>${text} ${open ? '−' : '↗'}</span></button>
    ${
      open
        ? `<div class="lab-body"><div class="bench-switch">${[
            ['mix', say('API', 'API')],
            ['hard', say('Сложные', 'Hard tasks')],
            ['chain', say('Агент', 'Agent')],
          ]
            .map(([id, name]) => `<button data-bench="${id}" aria-pressed="${trace === id}">${name}</button>`)
            .join('')}</div>
      ${bars(s, r, trace, preview)}
      ${!preview && !s.done ? `<p>${say('Смени проект или модель выше, чтобы проверить эффект.', 'Choose a project or model above to test a change.')}</p>` : ''}
      <p>${trace === 'mix' ? say('Один и тот же набор запросов API.', 'Same API mix in every run.') : trace === 'chain' ? say('Шесть шагов, 1 024 токена на план.', 'Six steps, 1,024 planning tokens.') : say('1 024 токена на обдумывание.', '1,024 reasoning tokens.')}
      ${say('G1 без простоя по $2/ч. $/1k — вычисления на тысячу решённых задач.', 'G1 GPUs at full load, $2/hr. $/1k is compute per thousand successful tasks.')}
      ${preview ? say('Стрелка — эффект выбранного проекта при текущих настройках.', 'The arrow isolates the selected project at current settings.') : ''}</p></div>`
        : ''
    }</div>`;
}

function seconds(x) {
  return x > 60000 ? num(x / 3600000, 1) + say(' ч', ' hr') : num(x / 1000, 1) + say(' с', ' s');
}
const jobLabel = (id) =>
  ({
    reason: say('Сложные задачи', 'Hard tasks'),
    scale: say('Короткие запросы', 'Short requests'),
    chain: say('Цепочки', 'Agent runs'),
  })[id];

function business(r, id) {
  const x = r.products?.[id];
  if (!x?.tasks) return '';
  const label = jobLabel(id);
  const subtitle =
    id === 'scale'
      ? say(`Спрос ${volume(x.tasks)}`, `Demand ${volume(x.tasks)}`)
      : id === 'reason'
        ? say(`С первой попытки ${share(x.first)}`, `First pass ${share(x.first)}`)
        : say(
            `${r.d.agent === 3 ? 'Все 3 шага' : 'Все 6 шагов'} · ${share(x.accuracy)}`,
            `All ${r.d.agent} steps · ${share(x.accuracy)}`,
          );
  return `<div class="job-line"><b>${label}</b><span>${subtitle}</span>
    <div>${say('Решено', 'Solved')} ${volume(x.solved)} · ${id === 'chain' ? say('Время цепочки', 'End to end') : say('До первого токена', 'First token')} ${seconds(x.delay)} · ${say('Вклад', 'Contribution')} ${signed(x.cm)}</div>
    <details><summary>${say('Цена результата и нагрузка', 'Cost per success and load')}</summary>
    <p>${
      x.solved
        ? say(
            `На тысячу успехов клиент платит $${num(x.revenue / x.solved / 1000, 2)}. Занято ${num(x.work / x.solved, 0)} ч G1 на млн успехов.`,
            `Customers pay $${num(x.revenue / x.solved / 1000, 2)} per thousand successes. A million successes use ${num(x.work / x.solved, 0)} G1 hours.`,
          )
        : say('Нет решённых задач.', 'No successful tasks.')
    }
      ${say(`Новый продукт заменил ${volume(x.removed)} обычных задач.`, `This service displaced ${volume(x.removed)} standard jobs.`)}
      ${x.deferral ? say(`Пакетная очередь добавляет в среднем ${num(x.deferral / 60000, 1)} мин на короткий запрос.`, `Batch scheduling adds ${num(x.deferral / 60000, 1)} minutes on average per short request.`) : ''}
      ${id === 'chain' ? say(`Проверки обошлись в ${usd(x.check)}. На успех приходится ${num(ratio(x.input, x.solved), 0)} входящих токенов.`, `Verification costs ${usd(x.check)}. Each success takes ${num(ratio(x.input, x.solved), 0)} input tokens.`) : ''}
      ${say('Вклад после переменных затрат, до постоянных расходов.', 'Contribution excludes fixed costs.')}</p></details></div>`;
}

export function labPanel(s, r, k, view) {
  if (!s.lab || r.month < 13) return '';
  const id =
    k === 'agent'
      ? 'chain'
      : k === 'effort'
        ? 'reason'
        : ['input', 'output', 'batchDeal'].includes(k)
          ? 'scale'
          : '';
  const x = r.products[id];
  if (x?.tasks) {
    const stat = id === 'scale' ? volume(x.solved) : share(id === 'reason' ? x.first : x.accuracy);
    const context =
      id === 'scale'
        ? say('Решено коротких', 'Short jobs solved')
        : id === 'chain'
          ? say('Вся цепочка', 'Entire run')
          : say('Сразу верно', 'First pass');
    return `<button type="button" class="job-preview" data-drill="clients"><b>${context} · ${stat}</b><span>${id === 'scale' ? '' : seconds(x.delay) + ' · '}${say('Вклад', 'CM')} ${signed(x.cm)} ↗</span></button>`;
  }
  const primary = engineering(k) || r.month === 13 || s.projects.some((x) => x.start === r.month);
  return primary ? bench(s, r, view) : '';
}

export function productLedger(r) {
  if (!r.lab || r.month < 23) return '';
  return `<div class="product-ledger"><b>${say('В том числе по типу нагрузки', 'Workloads within services')}</b>${['scale', 'reason', 'chain'].map((id) => business(r, id)).join('')}</div>`;
}
export function productDetails(r, key) {
  if (!r.lab || r.month < 23) return '';
  const kind =
    key === 'agent'
      ? 'chain'
      : key === 'effort'
        ? 'reason'
        : key === 'billing'
          ? 'chain'
          : ['input', 'output', 'batchDeal'].includes(key)
            ? 'scale'
            : null;
  if (!kind) return '';
  const related = key === 'effort' && r.products.chain ? business(r, 'chain') : '';
  return business(r, kind) + related;
}

export function labRecap(s) {
  if (!s.lab || s.month < 13) return '';
  const r = s.history.at(-1),
    a = benchmark(s.history[0]),
    b = benchmark(r);
  return `<section class="lab-summary"><b>${say('Тест на 16 GPU', 'Benchmark · 16 GPUs')} · ×${num(b.solved / a.solved, 2)}</b>
    ${bars(s, r, 'mix', false)}
    <p>${say('Контрольный набор API. $/1k — вычисления на тысячу решённых задач при $2 за час G1.', 'Fixed API mix. $/1k is compute per thousand successes at $2 per G1 hour.')}</p>
    ${['scale', 'reason', 'chain'].map((id) => business(r, id)).join('')}</section>`;
}
