<template>
  <el-dialog
    :model-value="visible" width="860px" title="执行清单（排程已冻结）"
    @update:model-value="$emit('close')"
  >
    <el-table :data="items" size="small" max-height="480" border :row-class-name="rowClass">
      <el-table-column label="完成" width="60" align="center">
        <template #default="{ row }">
          <el-checkbox :model-value="!!row.done" @change="(v) => toggle(row, v)" />
        </template>
      </el-table-column>
      <el-table-column prop="seq" label="#" width="50" />
      <el-table-column label="时间" width="110">
        <template #default="{ row }">{{ fmtTime(row.start_min) }}</template>
      </el-table-column>
      <el-table-column prop="step_name" label="步骤" min-width="180" show-overflow-tooltip />
      <el-table-column prop="type" label="类型" width="80">
        <template #default="{ row }">
          <el-tag size="small" :type="typeTag(row.type)" effect="plain">{{ row.type }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="resource_name" label="资源" width="130" show-overflow-tooltip />
      <el-table-column label="时长" width="80">
        <template #default="{ row }">{{ fmtDur(row.duration_min) }}</template>
      </el-table-column>
      <el-table-column label="实际执行" width="150">
        <template #default="{ row }">
          <el-button size="small" text type="primary" @click="editActual(row)">录入实际</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog
      v-model="actualVisible" title="录入实际执行时间" width="380px" append-to-body
    >
      <el-form label-width="90px" size="small">
        <el-form-item label="步骤">{{ actualRow?.step_name }}</el-form-item>
        <el-form-item label="开始-天"><el-input-number v-model="actualForm.day" :min="0" /></el-form-item>
        <el-form-item label="开始-时"><el-input-number v-model="actualForm.hour" :min="0" :max="23" /></el-form-item>
        <el-form-item label="开始-分"><el-input-number v-model="actualForm.minute" :min="0" :max="59" /></el-form-item>
        <el-form-item label="时长(分钟)"><el-input-number v-model="actualForm.duration" :min="5" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="actualVisible = false">取消</el-button>
        <el-button type="primary" @click="saveActual">保存</el-button>
      </template>
    </el-dialog>
  </el-dialog>
</template>

<script setup>
import { ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
import { api } from '../api.js';
import { fmtTime, fmtDur } from '../../../shared/schedule.js';

const props = defineProps({ visible: Boolean, planId: Number });
const emit = defineEmits(['close', 'changed']);

const items = ref([]);
const actualVisible = ref(false);
const actualRow = ref(null);
const actualForm = ref({ day: 0, hour: 8, minute: 0, duration: 60 });

watch(
  () => [props.visible, props.planId],
  async ([v, pid]) => { if (v && pid) await load(); },
  { immediate: true }
);

async function load() {
  items.value = await api.checklist(props.planId);
}

function rowClass({ row }) {
  return row.done ? 'row-done' : '';
}

function typeTag(t) {
  return { 前处理: 'primary', 孵育: 'success', 离心: 'warning', 检测: 'danger' }[t] || 'info';
}

async function toggle(row, v) {
  await api.checkItem(row.id, v);
  row.done = v ? 1 : 0;
}

function editActual(row) {
  actualRow.value = row;
  actualForm.value = {
    day: Math.floor(row.start_min / 1440),
    hour: Math.floor((row.start_min % 1440) / 60),
    minute: row.start_min % 60,
    duration: row.duration_min,
  };
  actualVisible.value = true;
}

async function saveActual() {
  const f = actualForm.value;
  await api.setActual(actualRow.value.step_id, {
    actualStart: f.day * 1440 + f.hour * 60 + f.minute,
    actualDuration: f.duration,
  });
  actualVisible.value = false;
  ElMessage.success('已记录实际执行时间，甘特图将显示偏差');
  emit('changed');
}
</script>

<style>
.row-done { background: #f0f9eb !important; }
</style>
