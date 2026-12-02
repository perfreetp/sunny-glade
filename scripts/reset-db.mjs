// 重置演示数据库：删除 SQLite 文件后重启由服务端自动重新播种
// 用法：node scripts/reset-db.mjs（需先停掉占用数据库的服务进程）
import { rmSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, '..', 'server', 'data');
for (const suffix of ['app.db', 'app.db-wal', 'app.db-shm']) {
  const p = join(dir, suffix);
  if (existsSync(p)) { rmSync(p); console.log('removed', p); }
}
console.log('演示数据库已清空，下次启动服务时会自动播种初始数据。');
