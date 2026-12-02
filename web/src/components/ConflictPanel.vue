<template>
  <div class="conflict-panel">
    <div class="panel-header">
      <span class="title">资源冲突</span>
      <el-tag :type="conflicts.length ? 'danger' : 'success'" effect="dark" size="small">
        {{ conflicts.length }} 对
      </el-tag>
    </div>

    <el-empty v-if="!conflicts.length" description="无冲突，排程可提交" :image-size="60" />

    <div v-else class="conflict-list">
      <div v-for="(c, i) in conflicts" :key="i" class="conflict-item">
        <div class="pair" @click="locate(c)" title="点击定位到冲突位置">
          <div class="pair-names">
            <span class="name">{{ c.a.name }}</span>
            <span class="x">×</span>
            <span class="name">{{ c.b.name }}</span>
          </div>
          <div class="pair-meta">
            {{ resourceName[c.resourceId] }} · 重叠 {{ fmtTime(c.overlapStart) }} ~ {{ fmtTime(c.overlapEnd) }}
          </div>
        </div>
        <div class="actions">
          <el-button size="small" text type="primary" @click="locate(c)">定位</el-button>
          <el-dropdown trigger="click" @command="(rid) => changeResource(c, rid)">
            <el-button size="small" text type="warning">换仪器</el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item
                  v-for="r in otherResources(c)" :key="r.id" :command="r.id"
                >{{ c.b.name }} → {{ r.name }}</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
          <el-button size="small" text type="success" @click="autoShift(c)">自动避让</el-button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ElMessage } from 'element-plus';
import { store, conflicts, resourceName, requestFocus } from '../store.js';
import { cascade, fmtTime } from '../../../shared/schedule.js';
import { api } from '../api.js';

const emit = defineEmits(['apply']);

function locate(c) {
  requestFocus(c.overlapStart, [c.a.id, c.b.id]);
}

function otherResources(c) {
  return store.resources.filter((r) => r.id !== c.b.resourceId);
}

/** 换仪器：把冲突对中的后一个步骤换到所选资源，沿依赖链重算 */
async function changeResource(c, resourceId) {
  await applyWithCascade(new Map([[c.b.id, { start: c.b.start, duration: c.b.duration, resourceId }]]));
  ElMessage.success(`已将「${c.b.name}」调整到 ${resourceName.value[resourceId]}`);
}

/** 自动避让：为后一个步骤找同资源的下一个空闲时段，再级联重算 */
async function autoShift(c) {
  const { start } = await api.findSlot(store.plan.id, { stepId: c.b.id, fromStart: c.b.start });
  await applyWithCascade(new Map([[c.b.id, { start, duration: c.b.duration, resourceId: c.b.resourceId }]]));
  ElMessage.success(`「${c.b.name}」已顺延至 ${fmtTime(start)}`);
}

async function applyWithCascade(direct) {
  const result = cascade(store.steps, store.deps, direct);
  if (result.clamped && result.blockedBy) {
    ElMessage.warning(`被里程碑「${result.blockedBy.name}」拦截，无法继续顺延`);
  }
  const payload = [...result.changes.entries()].map(([id, v]) => ({
    id, start: v.start, duration: v.duration, resourceId: v.resourceId,
  }));
  emit('apply', payload);
}
</script>

<style scoped>
.conflict-panel { height: 100%; display: flex; flex-direction: column; background: #fff; border-left: 1px solid #dcdfe6; }
.panel-header {
  display: flex; align-items: center; justify-content: space-between;
  padding: 10px 12px; border-bottom: 1px solid #ebeef5; font-weight: 600;
}
.conflict-list { flex: 1; overflow-y: auto; }
.conflict-item { padding: 8px 12px; border-bottom: 1px solid #f2f3f5; }
.pair { cursor: pointer; }
.pair:hover .pair-names { color: #409eff; }
.pair-names { display: flex; align-items: center; gap: 4px; font-size: 13px; }
.pair-names .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 130px; }
.pair-names .x { color: #f56c6c; font-weight: 700; }
.pair-meta { font-size: 12px; color: #909399; margin-top: 2px; }
.actions { margin-top: 4px; }
</style>
