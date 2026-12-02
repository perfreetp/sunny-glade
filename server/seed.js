import db from './db.js';

/** 生成种子数据：一个抗体纯化工艺复现计划，4 个批次，约 140 步 */
export function seedIfEmpty() {
  const count = db.prepare('SELECT COUNT(*) AS c FROM plans').get().c;
  if (count > 0) return;

  const planId = db.prepare(
    "INSERT INTO plans (name, status) VALUES ('单克隆抗体纯化工艺复现', 'editing')"
  ).run().lastInsertRowid;

  const resources = [
    ['高速离心机-1', 'instrument'],
    ['高速离心机-2', 'instrument'],
    ['层析系统 AKTA-1', 'instrument'],
    ['层析系统 AKTA-2', 'instrument'],
    ['酶标仪', 'instrument'],
    ['HPLC 检测仪', 'instrument'],
    ['超净工作台', 'station'],
    ['操作位-A', 'station'],
    ['操作位-B', 'station'],
    ['4℃ 冷库位', 'station'],
  ];
  const resIds = {};
  const insRes = db.prepare('INSERT INTO resources (plan_id, name, kind) VALUES (?, ?, ?)');
  for (const [name, kind] of resources) {
    resIds[name] = insRes.run(planId, name, kind).lastInsertRowid;
  }

  const insStep = db.prepare(
    `INSERT INTO steps (plan_id, name, type, start_min, duration_min, resource_id, locked, actual_start_min, actual_duration_min)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const insDep = db.prepare('INSERT INTO deps (step_id, depends_on) VALUES (?, ?)');

  // 伪随机（可复现）
  let seed = 42;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;

  const stations = [resIds['超净工作台'], resIds['操作位-A'], resIds['操作位-B']];
  const centrifuges = [resIds['高速离心机-1'], resIds['高速离心机-2']];
  const aktas = [resIds['层析系统 AKTA-1'], resIds['层析系统 AKTA-2']];
  const detectors = [resIds['酶标仪'], resIds['HPLC 检测仪']];
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];

  const H = 60, D = 1440;
  let milestoneCount = 0;

  db.exec('BEGIN');
  try {
    for (let batch = 1; batch <= 15; batch++) {
      const dayBase = (batch - 1) * 3 * D; // 每批间隔 3 天
      let prev = null;
      let t = dayBase + 8 * H; // 每天 8:00 开始

      const chain = [
        { name: `批${batch}-样品复融与前处理`, type: '前处理', dur: 45 + Math.floor(rnd() * 30), res: pick(stations) },
        { name: `批${batch}-缓冲液配制`, type: '前处理', dur: 30 + Math.floor(rnd() * 20), res: pick(stations) },
        { name: `批${batch}-低温孵育`, type: '孵育', dur: 4 * H + Math.floor(rnd() * 4) * H, res: resIds['4℃ 冷库位'] },
        { name: `批${batch}-第一次离心`, type: '离心', dur: 40 + Math.floor(rnd() * 20), res: pick(centrifuges) },
        { name: `批${batch}-上清收集`, type: '前处理', dur: 25 + Math.floor(rnd() * 15), res: pick(stations) },
        { name: `批${batch}-亲和层析`, type: '检测', dur: 3 * H + Math.floor(rnd() * 2) * H, res: pick(aktas) },
        { name: `批${batch}-洗脱液超滤浓缩`, type: '离心', dur: 60 + Math.floor(rnd() * 30), res: pick(centrifuges) },
        { name: `批${batch}-二次孵育`, type: '孵育', dur: 2 * H + Math.floor(rnd() * 3) * H, res: resIds['4℃ 冷库位'] },
        { name: `批${batch}-纯度检测`, type: '检测', dur: 90 + Math.floor(rnd() * 60), res: pick(detectors) },
        { name: `批${batch}-活性测定`, type: '检测', dur: 60 + Math.floor(rnd() * 40), res: resIds['酶标仪'] },
      ];

      for (const c of chain) {
        // 若与“当天 18:00”冲突则推到次日 8:00（粗略模拟工作日）
        if ((t % D) + c.dur > 18 * H) t = Math.floor(t / D) * D + D + 8 * H;
        // 部分步骤记录实际执行时间（偏差 -1 ~ +2 天）
        let actualStart = null, actualDur = null;
        if (rnd() < 0.35) {
          const devDays = [-1, 0, 0, 1, 1, 2][Math.floor(rnd() * 6)];
          actualStart = t + devDays * D + Math.floor(rnd() * 60) - 30;
          actualDur = c.dur + Math.floor(rnd() * 30) - 15;
        }
        const id = insStep.run(planId, c.name, c.type, t, c.dur, c.res, 0, actualStart, actualDur).lastInsertRowid;
        if (prev) insDep.run(id, prev);
        prev = id;
        t += c.dur + 15; // 步骤间留 15 分钟间隔
      }

      // 每批结束插一个里程碑（锁定）
      milestoneCount++;
      const mid = insStep.run(
        planId, `里程碑${milestoneCount}：批${batch} 阶段总结`, '检测',
        t, 60, resIds['操作位-A'], 1, null, null
      ).lastInsertRowid;
      insDep.run(mid, prev);

      // 每批再加 3~5 个并行支路步骤（依赖前处理完成）
      const branchCount = 4 + Math.floor(rnd() * 4);
      for (let b = 0; b < branchCount; b++) {
        const bt = dayBase + (8 + Math.floor(rnd() * 6)) * H;
        const names = ['电泳验证', '内毒素检测', '无菌检查', '蛋白定量', '外观检查'];
        const bn = names[Math.floor(rnd() * names.length)];
        const bid = insStep.run(
          planId, `批${batch}-${bn}`, rnd() < 0.5 ? '检测' : '前处理',
          bt, 30 + Math.floor(rnd() * 90), pick([...detectors, ...stations]), 0,
          rnd() < 0.3 ? bt + (Math.floor(rnd() * 3) - 1) * D : null, null
        ).lastInsertRowid;
        // 支路依赖该批第一个步骤
        insDep.run(bid, prev);
      }
    }
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }

  // 初始版本快照 v1（作为审核对比的“改变前”基线）
  snapshot(planId, 'approved');
  console.log(`[seed] 已生成计划 #${planId}，含 ${db.prepare('SELECT COUNT(*) c FROM steps').get().c} 个步骤`);
}

/** 把当前步骤快照为一个版本 */
export function snapshot(planId, status = 'pending') {
  const idx = (db.prepare('SELECT COALESCE(MAX(idx),0) m FROM versions WHERE plan_id=?').get(planId).m || 0) + 1;
  const vid = db.prepare('INSERT INTO versions (plan_id, idx, status) VALUES (?, ?, ?)').run(planId, idx, status).lastInsertRowid;
  const rows = db.prepare('SELECT * FROM steps WHERE plan_id=?').all(planId);
  const ins = db.prepare(
    'INSERT INTO version_steps (version_id, step_id, name, type, start_min, duration_min, resource_id, locked) VALUES (?,?,?,?,?,?,?,?)'
  );
  for (const r of rows) {
    ins.run(vid, r.id, r.name, r.type, r.start_min, r.duration_min, r.resource_id, r.locked);
  }
  return vid;
}
