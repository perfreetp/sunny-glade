/**
 * 导出器：把搭建器 schema 生成为“可独立运行”的页面源码文件集合。
 * 生成的目录不依赖任何外部服务 / npm 包：node server.js 即可起服务，
 * 提交数据写入本地 data/submissions.json。
 */

function escapeHtml(s) {
	return String(s ?? '')
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;');
}

const STYLES_CSS = `/* 同人展摊位申请页 · 导出运行时样式（由搭建器生成，无外部依赖） */
:root{
  --bg:#f4f5fb; --surface:#fff; --border:#e3e6f2; --border-strong:#c9cee4;
  --text:#1f2437; --text-2:#555c78; --text-3:#8b91ad;
  --accent:#5b5bd6; --accent-strong:#4a49c2; --accent-soft:#eeedfd; --accent-line:#b9b8f2;
  --success:#1f9d63; --success-soft:#e6f7ef; --danger:#e0483e; --danger-strong:#c5352c; --danger-soft:#fdecea;
  --font:'PingFang SC','Microsoft YaHei','Hiragino Sans GB','Noto Sans CJK SC','Segoe UI',system-ui,sans-serif;
}
*{box-sizing:border-box}
html,body{margin:0;padding:0}
body{font-family:var(--font);font-size:14px;color:var(--text);background:var(--bg);-webkit-font-smoothing:antialiased;line-height:1.5}
.wrap{max-width:920px;margin:0 auto;padding:28px 18px 60px}
.form-page{background:#fff;border:1px solid var(--border);border-radius:16px;overflow:hidden;box-shadow:0 10px 40px rgba(31,36,55,.08)}
.page-head{padding:30px 34px 26px;background:linear-gradient(135deg,#5b5bd6 0%,#7a6ff0 55%,#9a7bf0 100%);color:#fff}
.page-badge{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;background:rgba(255,255,255,.16);border:1px solid rgba(255,255,255,.28);padding:4px 12px;border-radius:999px;margin-bottom:12px}
.page-head h1{margin:0;font-size:26px;font-weight:800;letter-spacing:.5px}
.page-head p{margin:8px 0 0;font-size:13px;line-height:1.7;color:rgba(255,255,255,.9)}
.page-head em{font-style:normal;color:#ffd9a8;font-weight:700}
.form-body{padding:28px 34px 10px}
.form-cols{display:flex;flex-direction:row;gap:16px;align-items:flex-start;width:100%;margin-bottom:18px}
.form-col-item{min-width:0}
.form-item{min-width:0;margin-bottom:18px}
.f-label{display:flex;align-items:center;justify-content:space-between;gap:8px;height:20px;line-height:20px;margin-bottom:8px;font-size:13.5px;font-weight:600}
.f-title{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.f-req{color:var(--danger);margin-left:3px;font-weight:700}
.f-input{width:100%;height:44px;border:1px solid var(--border-strong);border-radius:9px;background:#fff;padding:0 12px;font-size:14px;color:var(--text);outline:none;transition:border-color .15s,box-shadow .15s}
.f-input::placeholder{color:#a6abc4}
.f-input:focus{border-color:var(--accent);box-shadow:0 0 0 3px rgba(91,91,214,.16)}
select.f-input{appearance:none;-webkit-appearance:none;padding-right:34px;cursor:pointer;background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%238b91ad' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'><path d='M6 9l6 6 6-6'/></svg>");background-repeat:no-repeat;background-position:right 12px center}
.has-error .f-input{border-color:var(--danger);box-shadow:0 0 0 3px rgba(224,72,62,.12)}
.field-error{display:none;align-items:center;gap:4px;color:var(--danger-strong);font-size:12px;margin-top:6px}
.field-error.show{display:flex}
.f-radios{display:flex;flex-wrap:wrap;gap:8px}
.f-radio{display:inline-flex;align-items:center;gap:7px;height:36px;padding:0 14px 0 10px;border:1px solid var(--border-strong);border-radius:999px;background:#fff;font-size:13px;color:var(--text-2);cursor:pointer;transition:all .14s}
.f-radio:hover{border-color:var(--accent-line);color:var(--accent-strong)}
.f-radio input{position:absolute;opacity:0;width:0;height:0}
.f-radio-dot{width:15px;height:15px;border-radius:50%;border:1.8px solid var(--border-strong);position:relative;flex:none}
.f-radio.checked{border-color:var(--accent);background:var(--accent-soft);color:var(--accent-strong);font-weight:600}
.f-radio.checked .f-radio-dot{border-color:var(--accent)}
.f-radio.checked .f-radio-dot::after{content:'';position:absolute;inset:3px;border-radius:50%;background:var(--accent)}
.f-upload{width:100%;height:108px;border:1.6px dashed var(--border-strong);border-radius:10px;background:#f7f8fc;color:var(--text-3);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;cursor:pointer;transition:all .15s;font-family:inherit}
.f-upload:hover{border-color:var(--accent);background:var(--accent-soft);color:var(--accent-strong)}
.f-upload svg{width:26px;height:26px}
.f-upload-main{font-size:13.5px;font-weight:600;color:var(--text-2)}
.f-upload-sub{font-size:11.5px;color:var(--text-3)}
.f-img-preview{display:flex;align-items:center;gap:12px;border:1px solid var(--border);border-radius:10px;padding:10px;background:#f7f8fc}
.f-img-preview img{width:96px;height:68px;object-fit:cover;border-radius:7px;border:1px solid var(--border);background:#fff}
.f-img-actions{display:flex;flex-direction:column;gap:6px}
.f-note{background:linear-gradient(180deg,#f8f9ff,#f3f4fc);border:1px solid var(--border);border-left:3px solid var(--accent);border-radius:9px;padding:14px 16px}
.f-note-title{margin:0 0 6px;font-size:14px;font-weight:700}
.f-note-body{margin:0;font-size:13px;line-height:1.75;color:var(--text-2);white-space:pre-line;word-break:break-word}
.form-actions{display:flex;align-items:center;gap:12px;padding:18px 34px 30px;flex-wrap:wrap}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:7px;height:44px;padding:0 26px;border-radius:10px;border:1px solid var(--border-strong);background:#fff;color:var(--text-2);font-family:inherit;font-size:15px;font-weight:600;cursor:pointer;transition:all .15s}
.btn:hover{border-color:var(--accent-line);color:var(--accent-strong);background:var(--accent-soft)}
.btn-primary{background:linear-gradient(135deg,var(--accent),#7a6ff0);border-color:var(--accent-strong);color:#fff;box-shadow:0 4px 14px rgba(91,91,214,.35)}
.btn-primary:hover{color:#fff;background:linear-gradient(135deg,var(--accent-strong),#6a5fe8)}
.btn[disabled]{opacity:.6;cursor:not-allowed}
.form-status{font-size:13px;color:var(--text-2)}
.result-panel{margin-top:22px;background:#fff;border:1px solid var(--border);border-radius:16px;padding:22px 26px;box-shadow:0 10px 40px rgba(31,36,55,.08);display:none}
.result-panel.show{display:block;animation:pop .25s ease}
.result-ok{display:flex;align-items:center;gap:10px;color:var(--success);font-size:17px;font-weight:800;margin-bottom:6px}
.result-ok .ok-ico{width:34px;height:34px;border-radius:50%;background:var(--success-soft);display:flex;align-items:center;justify-content:center;flex:none}
.result-sub{font-size:13px;color:var(--text-2);margin:0 0 14px}
.result-json{font-family:Consolas,'Courier New',monospace;font-size:12px;line-height:1.6;background:#232842;color:#d7daf2;border-radius:10px;padding:14px 16px;overflow:auto;max-height:340px;white-space:pre;margin:0}
.result-warn{margin-top:12px;font-size:12.5px;color:var(--warning,#d9831f);background:#fdf3e3;border-radius:8px;padding:9px 12px;display:none}
.footer-note{text-align:center;color:var(--text-3);font-size:12px;margin-top:22px;line-height:1.8}
@keyframes pop{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
@media (max-width:640px){
  .wrap{padding:16px 12px 40px}
  .page-head{padding:22px 20px}
  .page-head h1{font-size:21px}
  .form-body{padding:20px 18px 6px}
  .form-actions{padding:14px 18px 24px}
  .form-cols{flex-direction:column;gap:0}
  .form-col-item{width:100% !important;flex:none !important}
  .form-item{width:100% !important}
  .btn{flex:1}
}
`;

const APP_JS = `/* 摊位申请页导出运行时：纯原生 JS，无依赖。读取内嵌 schema 渲染表单并提交到本地服务。 */
(function () {
  'use strict';
  var schemaEl = document.getElementById('page-schema');
  var schema;
  try { schema = JSON.parse(schemaEl.textContent); }
  catch (err) { document.getElementById('form-root').innerHTML = '<p style="color:#c5352c">页面配置解析失败：' + err.message + '</p>'; return; }

  var values = {};
  var errors = {};
  var root = document.getElementById('form-root');
  var form = document.getElementById('apply-form');
  var resultPanel = document.getElementById('result-panel');
  var resultJson = document.getElementById('result-json');
  var resultSub = document.getElementById('result-sub');
  var resultWarn = document.getElementById('result-warn');
  var submitBtn = document.getElementById('submit-btn');
  var countEl = document.getElementById('submission-count');

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function keyOf(node) { return node.bind && String(node.bind).trim() ? String(node.bind).trim() : node.id; }
  function fieldLabel(node) { return node.title || ({ text: '输入框', select: '下拉选择', radio: '单选组', date: '日期', image: '图片上传', note: '说明文字' })[node.type] || '字段'; }

  function iconUpload() {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.6"/><path d="M21 15l-5-5L5 20"/></svg>';
  }
  function iconCheck() {
    return '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5l5 5L20 6.5"/></svg>';
  }

  function imageCell(node) {
    var v = values[node.id];
    if (v && typeof v === 'string' && v.indexOf('data:') === 0) {
      return '<div class="f-img-preview"><img src="' + v + '" alt="已上传图片"/><div class="f-img-actions">'
        + '<button type="button" class="btn" style="height:32px;padding:0 14px;font-size:12.5px" data-img-repick="' + node.id + '">重新上传</button>'
        + '<button type="button" class="btn" style="height:32px;padding:0 14px;font-size:12.5px;color:#c5352c" data-img-remove="' + node.id + '">移除</button>'
        + '</div></div>';
    }
    return '<button type="button" class="f-upload" data-img-pick="' + node.id + '">' + iconUpload()
      + '<span class="f-upload-main">点击上传图片</span><span class="f-upload-sub">支持 JPG / PNG / GIF / WebP，≤ 8MB</span></button>'
      + '<input type="file" accept="image/*" hidden data-img-input="' + node.id + '">';
  }

  function controlHtml(node) {
    var id = 'f-' + node.id;
    var v = values[node.id] == null ? '' : values[node.id];
    if (node.type === 'text') {
      var itype = node.bind === 'contactEmail' ? 'email' : (node.bind === 'contactPhone' ? 'tel' : 'text');
      return '<input class="f-input" id="' + id + '" data-node-id="' + node.id + '" data-kind="text" type="' + itype + '" placeholder="' + esc(node.placeholder || '请输入') + '" value="' + esc(v) + '">';
    }
    if (node.type === 'date') {
      return '<input class="f-input" id="' + id + '" data-node-id="' + node.id + '" data-kind="date" type="date" value="' + esc(v) + '">';
    }
    if (node.type === 'select') {
      var h = '<select class="f-input" id="' + id + '" data-node-id="' + node.id + '" data-kind="select"><option value="">' + esc(node.placeholder || '请选择') + '</option>';
      (node.options || []).forEach(function (o) { h += '<option value="' + esc(o) + '"' + (v === o ? ' selected' : '') + '>' + esc(o) + '</option>'; });
      return h + '</select>';
    }
    if (node.type === 'radio') {
      var rh = '<div class="f-radios" role="radiogroup">';
      (node.options || []).forEach(function (o) {
        var checked = v === o ? ' checked' : '';
        rh += '<label class="f-radio' + (v === o ? ' checked' : '') + '"><input type="radio" name="r-' + node.id + '" data-node-id="' + node.id + '" data-kind="radio" value="' + esc(o) + '"' + checked + '><span class="f-radio-dot"></span><span>' + esc(o) + '</span></label>';
      });
      return rh + '</div>';
    }
    if (node.type === 'image') return imageCell(node);
    if (node.type === 'note') {
      return '<div class="f-note">' + (node.title ? '<h4 class="f-note-title">' + esc(node.title) + '</h4>' : '') + '<p class="f-note-body">' + esc(node.note || '') + '</p></div>';
    }
    return '';
  }

  function fieldHtml(node) {
    if (node.type === 'note') return '<div class="form-item" data-form-node="' + node.id + '" style="width:' + (node.width || 100) + '%">' + controlHtml(node) + '</div>';
    var label = '<label class="f-label" for="f-' + node.id + '"><span class="f-title">' + esc(fieldLabel(node)) + (node.required ? '<span class="f-req">*</span>' : '') + '</span></label>';
    return '<div class="form-item" data-form-node="' + node.id + '" data-bind="' + esc(node.bind || '') + '" style="width:' + (node.width || 100) + '%">'
      + label + '<div class="f-control-wrap">' + controlHtml(node) + '</div>'
      + '<div class="field-error" data-error-for="' + node.id + '">⚠ <span></span></div></div>';
  }

  function nodesHtml(nodes) {
    var html = '';
    nodes.forEach(function (node) {
      if (node.type === 'columns') {
        html += '<div class="form-cols" data-columns-id="' + node.id + '">';
        (node.children || []).forEach(function (child) {
          html += '<div class="form-col-item" style="flex-grow:' + Math.max(1, Number(child.width) || 100) + ';flex-basis:0;min-width:0">' + fieldHtml(child) + '</div>';
        });
        html += '</div>';
      } else {
        html += fieldHtml(node);
      }
    });
    return html;
  }

  function render() {
    root.innerHTML = nodesHtml(schema.nodes || []);
    updateCount();
  }

  function showError(nodeId, msg) {
    var box = root.querySelector('[data-error-for="' + nodeId + '"]');
    var item = root.querySelector('[data-form-node="' + nodeId + '"]');
    if (box) { box.querySelector('span').textContent = msg; box.classList.add('show'); }
    if (item) { var wrap = item.querySelector('.f-control-wrap'); if (wrap) wrap.classList.add('has-error'); }
  }
  function clearError(nodeId) {
    var box = root.querySelector('[data-error-for="' + nodeId + '"]');
    var item = root.querySelector('[data-form-node="' + nodeId + '"]');
    if (box) box.classList.remove('show');
    if (item) { var wrap = item.querySelector('.f-control-wrap'); if (wrap) wrap.classList.remove('has-error'); }
  }

  function validate() {
    errors = {};
    var ok = true;
    walkFields(schema.nodes, function (node) {
      if (node.type === 'note' || node.type === 'columns') return;
      clearError(node.id);
      if (!node.required) return;
      var v = values[node.id];
      var empty = v === undefined || v === null || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && v.length === 0);
      if (empty) { ok = false; errors[node.id] = '「' + fieldLabel(node) + '」为必填项'; showError(node.id, errors[node.id]); }
    });
    return ok;
  }

  function walkFields(nodes, cb) {
    nodes.forEach(function (n) {
      if (n.type === 'columns') walkFields(n.children || [], cb);
      else cb(n);
    });
  }

  function buildPayload() {
    var data = {};
    var fields = [];
    walkFields(schema.nodes, function (node) {
      if (node.type === 'note') return;
      var k = keyOf(node);
      data[k] = values[node.id] === undefined ? '' : values[node.id];
      fields.push({ key: k, label: fieldLabel(node), type: node.type, bound: !!node.bind });
    });
    return { submittedAt: new Date().toISOString(), page: schema.name || '摊位申请页', data: data, fields: fields };
  }

  function setImageCell(nodeId) {
    var wrap = root.querySelector('[data-form-node="' + nodeId + '"] .f-control-wrap');
    var node = findNode(schema.nodes, nodeId);
    if (wrap && node) wrap.innerHTML = imageCell(node);
  }
  function findNode(nodes, id) {
    for (var i = 0; i < nodes.length; i++) {
      if (nodes[i].id === id) return nodes[i];
      if (nodes[i].type === 'columns') { var f = findNode(nodes[i].children || [], id); if (f) return f; }
    }
    return null;
  }

  function readImage(file, nodeId) {
    if (!file) return;
    if (!/^image\\//.test(file.type)) { alert('请选择图片文件（JPG / PNG 等）'); return; }
    if (file.size > 8 * 1024 * 1024) { alert('图片过大，请压缩到 8MB 以内'); return; }
    var reader = new FileReader();
    reader.onload = function () { values[nodeId] = String(reader.result); setImageCell(nodeId); clearError(nodeId); };
    reader.readAsDataURL(file);
  }

  root.addEventListener('input', function (e) {
    var el = e.target;
    var id = el.getAttribute && el.getAttribute('data-node-id');
    if (!id) return;
    var kind = el.getAttribute('data-kind');
    if (kind === 'text' || kind === 'date' || kind === 'select') { values[id] = el.value; clearError(id); }
  });
  root.addEventListener('change', function (e) {
    var el = e.target;
    var id = el.getAttribute && el.getAttribute('data-node-id');
    if (id && el.getAttribute('data-kind') === 'radio') { values[id] = el.value; clearError(id);
      var group = root.querySelectorAll('.f-radio');
      var labels = root.querySelectorAll('label.f-radio');
      labels.forEach(function (lab) {
        var input = lab.querySelector('input[data-node-id="' + id + '"]');
        if (input) lab.classList.toggle('checked', input.checked);
      });
    }
    var imgInput = el.getAttribute && el.getAttribute('data-img-input');
    if (imgInput) readImage(el.files && el.files[0], imgInput);
  });
  root.addEventListener('click', function (e) {
    var pick = e.target.closest ? e.target.closest('[data-img-pick]') : null;
    var repick = e.target.closest ? e.target.closest('[data-img-repick]') : null;
    var remove = e.target.closest ? e.target.closest('[data-img-remove]') : null;
    if (pick) { var idp = pick.getAttribute('data-img-pick'); var inp = root.querySelector('[data-img-input="' + idp + '"]'); if (inp) inp.click(); return; }
    if (repick) { var idr = repick.getAttribute('data-img-repick'); var inpr = root.querySelector('[data-img-input="' + idr + '"]'); if (inpr) inpr.click(); return; }
    if (remove) {
      var idrm = remove.getAttribute('data-img-remove');
      values[idrm] = '';
      var inp2 = root.querySelector('[data-img-input="' + idrm + '"]');
      if (inp2) inp2.value = '';
      setImageCell(idrm);
    }
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    resultPanel.classList.remove('show');
    resultWarn.style.display = 'none';
    if (!validate()) {
      var firstErr = root.querySelector('.field-error.show');
      if (firstErr && firstErr.scrollIntoView) firstErr.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    var payload = buildPayload();
    submitBtn.disabled = true;
    submitBtn.textContent = '提交中…';
    fetch('/api/submissions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function (res) { return res.json().then(function (j) { return { ok: res.ok, json: j }; }); })
      .then(function (r) {
        if (!r.ok || !r.json.ok) throw new Error(r.json.error || '服务器拒绝了提交');
        showResult(payload, '提交成功！记录编号 ' + r.json.id + '，本地共 ' + r.json.count + ' 份报名。数据已保存到服务器 data/submissions.json。', false);
        updateCount();
      })
      .catch(function (err) {
        // 兜底：未通过 node server.js 起服务（例如直接双击打开 html）时存浏览器本地
        try {
          var key = 'booth-export-submissions';
          var list = JSON.parse(localStorage.getItem(key) || '[]');
          list.push(payload);
          localStorage.setItem(key, JSON.stringify(list));
          showResult(payload, '已提交并保存在当前浏览器本地（未连接本地服务）。请使用 node server.js 启动服务以写入 data/submissions.json。', true);
        } catch (e2) {
          alert('提交失败：' + err.message);
        }
      })
      .finally(function () { submitBtn.disabled = false; submitBtn.textContent = '提交申请'; });
  });

  document.getElementById('reset-btn').addEventListener('click', function () {
    values = {}; errors = {}; render(); resultPanel.classList.remove('show');
  });

  function showResult(payload, sub, warn) {
    resultSub.textContent = sub;
    resultJson.textContent = JSON.stringify(payload.data, null, 2);
    resultWarn.style.display = warn ? 'block' : 'none';
    resultPanel.classList.add('show');
    resultPanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function updateCount() {
    fetch('/api/submissions').then(function (r) { return r.json(); }).then(function (j) {
      if (j && typeof j.count === 'number') countEl.textContent = '本地已收到 ' + j.count + ' 份报名';
    }).catch(function () { countEl.textContent = ''; });
  }

  render();
  updateCount();
})();
`;

const SERVER_JS = `/*
 * 同人展摊位申请页 —— 零依赖本地服务（Node >= 16）
 * 启动：node server.js   （或双击 start.bat）
 * 访问：http://127.0.0.1:8080
 * 提交数据保存在 ./data/submissions.json（本地文件，不依赖任何外部服务）
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const DB_FILE = path.join(DATA_DIR, 'submissions.json');
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '127.0.0.1';
const MAX_BODY = 20 * 1024 * 1024;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8'
};

function ensureDb() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) fs.writeFileSync(DB_FILE, '[]', 'utf8');
}
function readDb() {
  try { return JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); }
  catch (e) { return []; }
}
function writeDb(arr) {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(arr, null, 2), 'utf8');
  fs.renameSync(tmp, DB_FILE);
}
function sendJson(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}

const server = http.createServer(function (req, res) {
  const url = new URL(req.url, 'http://' + HOST + ':' + PORT);
  const pathname = decodeURIComponent(url.pathname);

  if (req.method === 'POST' && pathname === '/api/submissions') {
    let size = 0;
    const chunks = [];
    let aborted = false;
    req.on('data', function (c) {
      size += c.length;
      if (size > MAX_BODY) { aborted = true; sendJson(res, 413, { ok: false, error: '提交内容过大（图片请压缩）' }); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', function () {
      if (aborted) return;
      let payload;
      try { payload = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
      catch (e) { sendJson(res, 400, { ok: false, error: '请求体不是合法 JSON' }); return; }
      ensureDb();
      const db = readDb();
      const id = (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2, 10));
      const record = Object.assign({ id: id, receivedAt: new Date().toISOString() }, payload);
      db.push(record);
      writeDb(db);
      console.log('[submit] #' + id + ' 已保存，累计 ' + db.length + ' 份');
      sendJson(res, 200, { ok: true, id: id, count: db.length });
    });
    return;
  }

  if (req.method === 'GET' && pathname === '/api/submissions') {
    ensureDb();
    const db = readDb();
    sendJson(res, 200, { ok: true, count: db.length, submissions: db });
    return;
  }

  if (req.method === 'GET' || req.method === 'HEAD') {
    let rel = pathname === '/' ? '/index.html' : pathname;
    const filePath = path.normalize(path.join(ROOT, rel));
    if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('403 Forbidden');
      return;
    }
    fs.readFile(filePath, function (err, data) {
      if (err) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('404 Not Found: ' + pathname);
        return;
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream' });
      res.end(req.method === 'HEAD' ? undefined : data);
    });
    return;
  }

  res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('405 Method Not Allowed');
});

server.listen(PORT, HOST, function () {
  ensureDb();
  console.log('==============================================');
  console.log('  同人展摊位申请页服务已启动');
  console.log('  访问地址: http://' + HOST + ':' + PORT + '/');
  console.log('  提交数据: ' + DB_FILE);
  console.log('  按 Ctrl+C 停止服务');
  console.log('==============================================');
});
`;

const PACKAGE_JSON = JSON.stringify(
	{
		name: 'booth-application-page',
		version: '1.0.0',
		private: true,
		description: '同人展摊位申请页（由低代码搭建器导出，零外部依赖）',
		main: 'server.js',
		scripts: { start: 'node server.js' },
		engines: { node: '>=16' }
	},
	null,
	2
);

const START_BAT = `@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ==============================================
echo   同人展摊位申请页 - 本地服务启动中...
echo   启动后请用浏览器访问 http://127.0.0.1:8080
echo ==============================================
where node >nul 2>nul
if errorlevel 1 (
  echo [错误] 未检测到 Node.js，请先安装 Node.js 16 或更高版本: https://nodejs.org/
  pause
  exit /b 1
)
node server.js
pause
`;

const START_SH = `#!/usr/bin/env bash
set -e
cd "$(dirname "$0")"
echo "启动同人展摊位申请页服务: http://127.0.0.1:8080"
node server.js
`;

function readme(name) {
	return `# ${name || '同人展摊位申请页'}（导出包）

本目录由「同人展摊位申请页低代码搭建器」一键导出，是一个**可直接运行**的完整页面源码包。
不依赖任何外部服务、CDN 或 npm 第三方包。

## 快速运行

需要 Node.js 16+（安装：https://nodejs.org/ ）。

### Windows
双击 \`start.bat\`，或在本目录打开终端执行：

\`\`\`bash
node server.js
\`\`\`

### macOS / Linux

\`\`\`bash
chmod +x start.sh
./start.sh
# 或
node server.js
\`\`\`

启动后用浏览器打开：

- http://127.0.0.1:8080/

端口被占用时可换端口：\`PORT=8090 node server.js\`（Windows PowerShell：\`$env:PORT=8090; node server.js\`）。

## 提交数据存在哪里

- 所有表单提交（含绑定的摊位单字段：摊位名、社团名、分区、期望尺寸等）以 JSON 形式保存在本地：
  \`data/submissions.json\`（数组，每条含 id、receivedAt 与完整 data）。
- 图片上传以 data URL 形式随提交记录保存在该文件中。
- 也可用 \`GET /api/submissions\` 查看全部记录。

## 文件说明

| 文件 | 作用 |
| --- | --- |
| \`index.html\` | 页面结构，内嵌页面 schema（搭建结果） |
| \`app.js\` | 原生 JS 渲染器：按 schema 渲染控件、校验、提交 |
| \`styles.css\` | 全部样式（含分栏比例布局与手机响应式） |
| \`schema.json\` | 页面 schema 副本，便于二次开发 |
| \`server.js\` | 零依赖本地静态服务 + 提交接收/存储 API |
| \`start.bat\` / \`start.sh\` | 一键启动脚本 |

## 接口

- \`POST /api/submissions\`：接收提交 JSON，写入 \`data/submissions.json\`，返回 \`{ ok, id, count }\`。
- \`GET /api/submissions\`：返回全部本地提交。

直接用浏览器打开 \`index.html\`（file://）也能填写，提交会兜底保存在浏览器 localStorage；
但正式收集请使用 \`node server.js\`，数据才会写入服务器本地文件。
`;
}

/** 生成导出文件映射 { 相对路径: 文本内容 } */
export function generateExport(schema) {
	const schemaJson = JSON.stringify(schema, null, 2);
	const embedded = schemaJson.replace(/<\//g, '<\\/');
	const title = escapeHtml(schema.name || '同人展摊位申请页');
	const indexHtml = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title}</title>
  <link rel="stylesheet" href="styles.css" />
</head>
<body>
  <main class="wrap">
    <section class="form-page">
      <header class="page-head">
        <div class="page-badge">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/></svg>
          同人展摊位申请
        </div>
        <h1>${title}</h1>
        <p>请如实填写以下摊位信息，带 <em>*</em> 为必填项；提交后数据保存在主办方本地服务。</p>
      </header>
      <form id="apply-form" novalidate>
        <div class="form-body" id="form-root"></div>
        <div class="form-actions">
          <button type="submit" class="btn btn-primary" id="submit-btn">提交申请</button>
          <button type="button" class="btn" id="reset-btn">重置</button>
          <span class="form-status" id="submission-count"></span>
        </div>
      </form>
    </section>

    <section class="result-panel" id="result-panel" aria-live="polite">
      <div class="result-ok"><span class="ok-ico" id="result-ok-ico"></span><span>提交结果</span></div>
      <p class="result-sub" id="result-sub"></p>
      <pre class="result-json" id="result-json"></pre>
      <div class="result-warn" id="result-warn"></div>
    </section>

    <p class="footer-note">本页面由低代码搭建器导出 · 数据仅存储于运行服务的本地机器 · 不依赖外部服务</p>
  </main>

  <script id="page-schema" type="application/json">${embedded}</script>
  <script src="app.js"></script>
  <script>
    document.getElementById('result-ok-ico').innerHTML =
      '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5l5 5L20 6.5"/></svg>';
  </script>
</body>
</html>
`;

	return {
		'index.html': indexHtml,
		'app.js': APP_JS,
		'styles.css': STYLES_CSS,
		'schema.json': schemaJson,
		'server.js': SERVER_JS,
		'package.json': PACKAGE_JSON,
		'README.md': readme(schema.name),
		'start.bat': START_BAT,
		'start.sh': START_SH
	};
}
