export const lesson29 = {
  seed: 'audit-six-a-19',
  moves: [
    {}, {burst:64}, {billing:1}, {project:2}, {}, {batchDeal:50}, {rent:24}, {output:50},
    {sales:1}, {project:5}, {service:2}, {sales:2}, {}, {rent:32}, {output:35}, {burst:160},
    {service:1}, {input:110}, {rent:128}, {billing:0}, {input:100}, {}, {buy:64}, {project:5},
    {input:110}, {rent:128}, {service:2}, {},
  ],
  pair: [['output',65],['buy',64]],
};
// A month 31 case with conflicting profit and equity objectives. Only the
// comparison is prepared. The player can change both quantities.
export const lesson31 = {
  seed: 'practice-nine-148',
  moves: [
    {}, {burst:64}, {}, {project:2}, {deal:3}, {portfolio:2}, {rent:32}, {project:5},
    {portfolio:3}, {buy:40}, {batchDeal:50}, {sales:2}, {service:2}, {billing:1},
    {sales:1}, {}, {}, {billing:0}, {rent:32}, {sales:2}, {input:90}, {input:80},
    {output:90}, {service:1}, {input:65}, {}, {}, {}, {project:5}, {burst:160},
  ],
  pair: [['buy',64],['rent',64]],
};

// The first two cases open one decision directly. Their two reference
// plans change the order size or cloud limit, so they are not a 2×2 trial.
export const lesson13 = {
  seed: 'blind-eight-b-18',
  moves: [
    {night:30}, {burst:160}, {}, {project:2}, {}, {rent:64}, {batchDeal:50},
    {burst:24}, {project:5}, {buy:32}, {sales:2}, {night:15},
  ],
  topic: 'buy',
  plans: [{buy:40}, {buy:64, loan:1000000}],
};
export const lesson28 = {
  seed: 'blind-eight-a-51',
  moves: [
    {night:15, batchDeal:25, burst:64, sales:2, rent:16, project:2},
    {rent:8, project:4}, {project:1}, {}, {}, {}, {rent:40}, {input:110, output:90},
    {input:90, project:5}, {}, {input:110, buy:16}, {}, {rent:64}, {input:80, output:65, rent:64},
    {rent:40}, {}, {rent:64}, {rent:64}, {rent:64}, {rent:64}, {buy:56}, {}, {buy:24},
    {input:65, output:50, project:5}, {}, {buy:64}, {},
  ],
  topic: 'burst',
  plans: [{burst:64}, {burst:0}],
};
export const lessons = [lesson13, lesson28, lesson29, lesson31];
