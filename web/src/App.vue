<template>
  <el-container class="app">
    <el-header class="header" height="auto">
      <div class="bar">
        <span class="title">实验室方法复现排程系统</span>
        <el-select v-model="currentPlanId" size="small" style="width: 240px" @change="loadPlan">
          <el-option v-for="p in store.plans" :key="p.id" :label="p.name" :value="p.id" />
        </el-select>
        <el-tag v-if="store.plan" :type="statusTag.type" effect="dark" size="small">{{ statusTag.text }}</el-tag>

        <el-radio-group v-model="store.viewMode" size="small">
          <el-radio-button value="instrument">按仪器看</el-radio-button>
          <el-radio-button value="step">按步骤看</el-radio-button>
        </el-radio-group>

        <span class="zoom">
          缩放
          <el-slider
            v-model="zoomPct" :min="10" :max="200" :show-tooltip="false"
            style="width: 110px" @input="onZoom"
          />
        </span>

        <el-badge :value="conflicts.length" :hidden="!conflicts.length" type="danger">
          <el-button size="small" :type="conflicts.length ? 'danger' : 'default'" plain @click="store.showConflicts = !store.showConflicts">
            冲突栏
          </el-button>
        </el-badge>

        <div class="spacer" />

        <el-button v-if="store.plan?.status === 'editing'" size="small" type="primary" @click="submit">
          提交审核
        </el-button>
        <el-button v-if="store.plan?.status === 'reviewing'" size="small" type="warning" @click="openReview">
          主管审核
        </el-button>
        <el-button v-if="store.plan?.status === 'frozen'" size="small" type="success" @click="checklistVisible = true">
          执行清单
        </el-button>
      </div>
      <el-alert
        v-if="store.plan?.review_comment && store.plan.status === 'editing'"
        type="warning" show-icon :closable="false"
        :title="`审核退回意见：${store.plan.review_comment}`"
        style="margin-top: 6px"
      />
    </el-header>

    <el-container class="body">
      <el-main class="main">
        <GanttChart v-if="store.plan" :editable="store.plan.status !== 'frozen'" @apply="applyChanges" />
      </el-main>
      <el-aside v-show="store.showConflicts" width="340px" class="aside">
        <ConflictPanel @apply="applyChanges" />
      </el-aside>
    </el-container>

    <ReviewDialog
      :visible="reviewVisible" :version-id="reviewVersionId"
      @close="reviewVisible = false" @done="onReviewDone"
    />
    <ChecklistDialog
      :visible="checklistVisible" :plan-id="currentPlanId"
      @close="checklistVisible = false" @changed="reloadSteps"
    />
  </el-container>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { store, conflicts } from './store.js';
import { api } from './api.js';
import GanttChart from './components/GanttChart.vue';
import ConflictPanel from './components/ConflictPanel.vue';
import ReviewDialog from './components/ReviewDialog.vue';
import ChecklistDialog from './components/ChecklistDialog.vue';

const currentPlanId = ref(null);
const reviewVisible = ref(false);
const reviewVersionId = ref(null);
const checklistVisible = ref(false);

const statusTag = computed(() => {
  const s = store.plan?.status;
  return {
    editing: { text: '编辑中', type: 'info' },
    reviewing: { text: '待审核', type: 'warning' },
    frozen: { text: '已冻结', type: 'success' },
  }[s] || { text: s, type: 'info' };
});

/* 缩放：百分比 <-> pxPerMin（0.1 ~ 2.0） */
const zoomPct = ref(Math.round(store.pxPerMin * 100));
function onZoom(v) {
  store.pxPerMin = v / 100;
}

onMounted(async () => {
  store.plans = await api.listPlans();
  if (store.plans.length) {
    currentPlanId.value = store.plans[0].id;
    await loadPlan();
  }
});

async function loadPlan() {
  const data = await api.getPlan(currentPlanId.value);
  store.plan = data.plan;
  store.resources = data.resources;
  store.steps = data.steps;
  store.deps = data.deps;
  store.preview = new Map();
}

async function reloadSteps() {
  await loadPlan();
}

/** 拖拽/冲突调整落库：先本地生效，再持久化 */
async function applyChanges(changes) {
  const byId = new Map(store.steps.map((s) => [s.id, s]));
  for (const c of changes) {
    const s = byId.get(c.id);
    if (s) Object.assign(s, { start: c.start, duration: c.duration, resourceId: c.resourceId });
  }
  try {
    const res = await api.batchUpdate(store.plan.id, changes);
    store.steps = res.steps; // 以服务端为准对齐
  } catch (e) {
    ElMessage.error(`保存失败：${e.message}`);
    await loadPlan();
  }
}

async function submit() {
  if (conflicts.value.length) {
    try {
      await ElMessageBox.confirm(
        `当前仍有 ${conflicts.value.length} 对资源冲突，提交后主管将无法通过。仍要提交吗？`,
        '存在冲突', { type: 'warning' }
      );
    } catch { return; }
  }
  const res = await api.submit(store.plan.id);
  store.plan.status = 'reviewing';
  reviewVersionId.value = res.versionId;
  ElMessage.success('已提交审核，生成待审版本');
  reviewVisible.value = true;
}

async function openReview() {
  const versions = await api.versions(store.plan.id);
  const pending = versions.find((v) => v.status === 'pending');
  if (!pending) {
    ElMessage.info('没有待审核的版本');
    return;
  }
  reviewVersionId.value = pending.id;
  reviewVisible.value = true;
}

async function onReviewDone() {
  reviewVisible.value = false;
  await loadPlan();
  if (store.plan.status === 'frozen') checklistVisible.value = true;
}
</script>

<style>
html, body, #app { height: 100%; margin: 0; }
.app { height: 100vh; }
.header { border-bottom: 1px solid #dcdfe6; padding: 8px 12px; background: #fff; }
.bar { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.title { font-weight: 700; font-size: 15px; }
.zoom { display: flex; align-items: center; gap: 6px; font-size: 12px; color: #606266; }
.spacer { flex: 1; }
.body { height: calc(100vh - 60px); }
.main { padding: 0; overflow: hidden; }
.aside { overflow: hidden; }
</style>
