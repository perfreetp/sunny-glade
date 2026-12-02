<template>
  <el-dialog
    :model-value="visible" width="760px" :close-on-click-modal="false"
    title="主管审核 — 排程变更对比" @update:model-value="$emit('close')"
  >
    <div v-if="loading" style="padding: 40px; text-align: center">加载中…</div>
    <template v-else-if="diff">
      <div class="stats">
        <el-card shadow="never" class="stat">
          <div class="num">{{ diff.diffs.length }}</div>
          <div class="lbl">变更项</div>
        </el-card>
        <el-card shadow="never" class="stat">
          <div class="num">
            {{ diff.conflictsBefore }}
            <el-icon style="vertical-align: -2px"><Right /></el-icon>
            <span :style="{ color: diff.conflictsAfter === 0 ? '#67c23a' : '#f56c6c' }">
              {{ diff.conflictsAfter }}
            </span>
          </div>
          <div class="lbl">资源冲突（前 → 后）</div>
        </el-card>
        <el-card shadow="never" class="stat">
          <div class="num" :style="{ color: diff.conflictsAfter === 0 ? '#67c23a' : '#f56c6c' }">
            {{ diff.conflictsAfter === 0 ? '已清零' : '未清零' }}
          </div>
          <div class="lbl">冲突状态</div>
        </el-card>
      </div>

      <el-alert
        v-if="diff.conflictsAfter > 0" type="error" :closable="false" show-icon
        title="仍存在资源冲突，建议退回修改" style="margin-bottom: 10px"
      />

      <el-table :data="diff.diffs" size="small" max-height="320" border>
        <el-table-column prop="name" label="步骤" min-width="180" show-overflow-tooltip />
        <el-table-column prop="field" label="字段" width="90" />
        <el-table-column prop="before" label="修改前" width="130" />
        <el-table-column prop="after" label="修改后" width="130" />
      </el-table>
      <el-empty v-if="!diff.diffs.length" description="与上一版本无差异" :image-size="60" />

      <el-input
        v-model="comment" type="textarea" :rows="2" placeholder="审核意见（退回时必填）"
        style="margin-top: 12px"
      />
    </template>

    <template #footer>
      <el-button @click="$emit('close')">关闭</el-button>
      <el-button type="danger" plain :disabled="!diff" @click="onReject">退回修改</el-button>
      <el-button
        type="primary" :disabled="!diff || diff.conflictsAfter > 0"
        :title="diff && diff.conflictsAfter > 0 ? '冲突未清零，不能通过' : ''"
        @click="onApprove"
      >通过并冻结排程</el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
import { Right } from '@element-plus/icons-vue';
import { api } from '../api.js';

const props = defineProps({ visible: Boolean, versionId: Number });
const emit = defineEmits(['close', 'done']);

const loading = ref(false);
const diff = ref(null);
const comment = ref('');

watch(
  () => [props.visible, props.versionId],
  async ([v, vid]) => {
    if (!v || !vid) return;
    loading.value = true;
    diff.value = null;
    comment.value = '';
    try {
      diff.value = await api.versionDiff(vid);
    } finally {
      loading.value = false;
    }
  },
  { immediate: true }
);

async function onApprove() {
  await api.approve(props.versionId);
  ElMessage.success('审核通过：排程已冻结，执行清单已生成');
  emit('done');
}

async function onReject() {
  if (!comment.value.trim()) {
    ElMessage.warning('退回时请填写审核意见');
    return;
  }
  await api.reject(props.versionId, comment.value.trim());
  ElMessage.info('已退回，负责人可按意见调整后重新提交');
  emit('done');
}
</script>

<style scoped>
.stats { display: flex; gap: 12px; margin-bottom: 12px; }
.stat { flex: 1; text-align: center; }
.num { font-size: 22px; font-weight: 700; }
.lbl { font-size: 12px; color: #909399; margin-top: 4px; }
</style>
