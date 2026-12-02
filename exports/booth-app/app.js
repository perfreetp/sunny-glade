/* 摊位申请页导出运行时：纯原生 JS，无依赖。读取内嵌 schema 渲染表单并提交到本地服务。 */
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
    if (!/^image\//.test(file.type)) { alert('请选择图片文件（JPG / PNG 等）'); return; }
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
