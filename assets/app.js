/* SKAi — 250 команд ИИ в 1 клик */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };

  var KEY_NAME = 'skai_gemini_key_v1';
  var FAV_NAME = 'skai_commands_favs_v1';
  var TOPIC_NAME = 'skai_commands_topics_v1';
  var API = 'https://generativelanguage.googleapis.com/v1beta/';
  var MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-flash-latest'];

  var CATS = window.SKAI_CATEGORIES || [];
  var ALL = [];
  CATS.forEach(function (c) {
    c.commands.forEach(function (r, i) {
      ALL.push({ id: c.id + ':' + r[0], cat: c, code: r[0], title: r[1], desc: r[2], role: r[3], task: r[4], n: i + 1 });
    });
  });
  var CAT_BY_ID = {};
  CATS.forEach(function (c) { CAT_BY_ID[c.id] = c; });

  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function readJson(k, d) { try { return JSON.parse(lsGet(k, '')) || d; } catch (e) { return d; } }

  var favs = readJson(FAV_NAME, []);
  if (!Array.isArray(favs)) favs = [];
  var topics = readJson(TOPIC_NAME, {});
  var state = { tab: 'all', q: '' };
  var current = null;
  var answerText = '';
  var pendingRun = false;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; }); }
  function norm(s) { return String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/\//g, ' ').replace(/\s+/g, ' ').trim(); }

  var toastTimer;
  function toast(text) {
    var t = $('#toast'); t.textContent = text; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }
  function showMsg(sel, text, kind) { var m = $(sel); if (!m) return; m.textContent = text || ''; m.className = 'msg' + (text ? ' show ' + (kind || 'info') : ''); }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(function () { return fallbackCopy(text); });
    }
    return Promise.resolve(fallbackCopy(text));
  }
  function fallbackCopy(text) {
    var ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
    if (!ok) throw new Error('copy failed');
    return true;
  }

  function renderTabs() {
    var tabs = [{ id: 'all', name: 'Все', icon: '✨', count: ALL.length }]
      .concat(CATS.map(function (c) { return { id: c.id, name: c.name, icon: c.icon, count: c.commands.length }; }))
      .concat([{ id: 'fav', name: 'Избранное', icon: '⭐', count: favs.length }]);
    $('#tabs').innerHTML = tabs.map(function (t) {
      return '<button class="tab' + (state.tab === t.id ? ' active' : '') + '" type="button" role="tab" aria-selected="' + (state.tab === t.id) + '" data-tab="' + t.id + '">' +
        '<span>' + t.icon + '</span><span>' + esc(t.name) + '</span><span class="cnt" data-cnt="' + t.id + '">' + t.count + '</span></button>';
    }).join('');
  }

  function matches(item, q) {
    if (!q) return true;
    var hay = norm(item.code + ' ' + item.title + ' ' + item.desc + ' ' + item.cat.name + ' ' + item.task);
    return q.split(' ').every(function (w) { return hay.indexOf(w) !== -1; });
  }
  function filtered() {
    var q = norm(state.q);
    return ALL.filter(function (it) {
      if (state.tab === 'fav') { if (favs.indexOf(it.id) === -1) return false; }
      else if (!q && state.tab !== 'all' && it.cat.id !== state.tab) return false;
      return matches(it, q);
    });
  }
  function renderGrid() {
    var list = filtered();
    var grid = $('#grid');
    grid.innerHTML = list.map(function (it) {
      var on = favs.indexOf(it.id) !== -1;
      return '<button class="card" type="button" data-id="' + esc(it.id) + '" style="--c:' + it.cat.color + '">' +
        '<div class="card-top"><span class="cmd-code">' + esc(it.code) + '</span>' +
        '<span class="fav' + (on ? ' on' : '') + '" role="button" tabindex="0" data-fav="' + esc(it.id) + '" aria-label="' + (on ? 'Убрать из избранного' : 'В избранное') + '">' + (on ? '★' : '☆') + '</span></div>' +
        '<h3>' + esc(it.title) + '</h3><p>' + esc(it.desc) + '</p>' +
        '<div class="card-foot"><span class="card-cat">' + it.cat.icon + ' ' + esc(it.cat.short) + '</span><span class="go">Открыть в 1 клик →</span></div>' +
        '</button>';
    }).join('');
    var empty = $('#empty');
    empty.hidden = list.length > 0;
    if (!list.length) {
      $('#emptyText').textContent = state.tab === 'fav' && !state.q
        ? 'В избранном пока пусто. Нажмите ☆ на карточке команды, чтобы сохранить её сюда.'
        : 'Ничего не найдено. Попробуйте другое слово или выберите раздел «Все».';
    }
    var where = state.tab === 'all' ? 'во всех разделах' : state.tab === 'fav' ? 'в избранном' : 'в разделе «' + CAT_BY_ID[state.tab].name + '»';
    if (state.q && state.tab !== 'fav') where = 'во всех разделах';
    $('#status').textContent = state.q
      ? 'Найдено: ' + list.length + ' ' + where + ' по запросу «' + state.q + '»'
      : 'Показано: ' + list.length + ' ' + where + '. Нажмите на команду, чтобы запустить её в 1 клик.';
    var fc = $('[data-cnt="fav"]'); if (fc) fc.textContent = favs.length;
  }

  function toggleFav(id) {
    var i = favs.indexOf(id);
    if (i === -1) { favs.push(id); toast('⭐ Добавлено в избранное'); } else { favs.splice(i, 1); toast('Убрано из избранного'); }
    lsSet(FAV_NAME, JSON.stringify(favs));
    renderGrid();
    if (current && current.id === id) updateLaunchFav();
  }

  function buildPrompt(it, topic) {
    topic = (topic || '').trim();
    var lines = [];
    lines.push('Команда ' + it.code + ' — ' + it.title + '.');
    lines.push('');
    lines.push('Ты — ' + it.role + '.');
    lines.push('');
    lines.push(topic ? 'Моя тема / контекст: ' + topic : 'Тема пока не указана: сначала задай 2–3 коротких уточняющих вопроса (тема, аудитория или возраст, цель) и дождись ответа.');
    lines.push('');
    lines.push('Задача: ' + it.task);
    lines.push('');
    lines.push('Требования к ответу: пиши на русском языке, понятно и по делу, обращайся на «вы»; структурируй ответ заголовками, списками или таблицами; давай готовые формулировки, которые можно сразу использовать. Не выдумывай факты и цифры — если данных не хватает, используй разумный пример и отметь это.');
    return lines.join('\n');
  }

  function openLaunch(id) {
    var it = ALL.filter(function (x) { return x.id === id; })[0];
    if (!it) return;
    current = it;
    $('#launchCode').textContent = it.code;
    $('#launchCode').style.setProperty('--c', it.cat.color);
    $('#launchCat').textContent = it.cat.icon + ' ' + it.cat.name;
    $('#launchTitle').textContent = it.title;
    $('#launchDesc').textContent = it.desc;
    $('#topicLabel').textContent = it.cat.topicLabel;
    $('#topic').placeholder = it.cat.placeholder;
    $('#topic').value = topics[it.id] || '';
    $('#result').hidden = true;
    $('#resultBody').innerHTML = '';
    answerText = '';
    $('#geminiBtn').textContent = '✨ Выполнить прямо здесь (Gemini)';
    showMsg('#launchMsg', '', '');
    updateLaunchFav();
    updatePreview();
    openModal('#launch');
    if (window.innerWidth > 720) setTimeout(function () { $('#topic').focus(); }, 150);
    try { history.replaceState(null, '', '#' + encodeURIComponent(it.code) + '@' + it.cat.id); } catch (e) {}
  }
  function updateLaunchFav() {
    var on = current && favs.indexOf(current.id) !== -1;
    var b = $('#launchFav'); b.textContent = on ? '★' : '☆'; b.classList.toggle('on', !!on);
  }
  function updatePreview() {
    if (!current) return;
    var p = buildPrompt(current, $('#topic').value);
    $('#previewText').textContent = p;
    $('#gptBtn').href = 'https://chatgpt.com/?q=' + encodeURIComponent(p);
  }
  function closeLaunch() {
    closeModal('#launch');
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
  }

  function openModal(sel) { $(sel).classList.add('open'); document.body.classList.add('lock'); }
  function closeModal(sel) { $(sel).classList.remove('open'); if (!document.querySelector('.modal.open')) document.body.classList.remove('lock'); }

  function getKey() { return (lsGet(KEY_NAME, '') || '').trim(); }
  function setKey(k) { lsSet(KEY_NAME, k ? k.trim() : null); }
  function refreshKeyBtn() {
    var b = $('#keyBtn');
    if (getKey()) { b.textContent = '✅ Gemini подключён'; b.classList.add('ok'); }
    else { b.textContent = '🔑 Подключить Gemini'; b.classList.remove('ok'); }
  }
  function openKey() { $('#keyModal').classList.add('open'); document.body.classList.add('lock'); $('#keyInput').value = getKey(); showMsg('#keyMsg', '', ''); }
  function closeKey() { closeModal('#keyModal'); pendingRun = false; }

  async function checkKey(key) {
    key = (key || '').trim();
    if (!key) return { ok: false, message: 'Вставьте ключ в поле.' };
    var res;
    try { res = await fetch(API + 'models?pageSize=200', { headers: { 'x-goog-api-key': key } }); }
    catch (e) { return { ok: false, message: 'Нет связи с Google. Проверьте интернет и попробуйте ещё раз.' }; }
    var json = {}; try { json = await res.json(); } catch (e) {}
    if (!res.ok) {
      if (res.status === 400 || res.status === 401 || res.status === 403) return { ok: false, message: 'Ключ не подошёл. Проверьте, что он скопирован полностью из Google AI Studio.' };
      return { ok: false, message: 'Google ответил ошибкой: ' + ((json.error && json.error.message) || res.status) };
    }
    return { ok: true };
  }

  function extractText(json) {
    var out = [];
    ((json.candidates || [])).forEach(function (c) {
      (((c.content || {}).parts) || []).forEach(function (p) { if (p.text && !p.thought) out.push(p.text); });
    });
    return out.join('\n').trim();
  }

  async function callModel(model, key, prompt) {
    var res = await fetch(API + 'models/' + model + ':generateContent', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0.8 } })
    });
    var json = {}; try { json = await res.json(); } catch (e) {}
    return { res: res, json: json };
  }

  async function runGemini() {
    if (!current) return;
    if (!getKey()) { pendingRun = true; openKey(); showMsg('#keyMsg', 'Подключите ключ — и команда выполнится сразу после сохранения.', 'info'); return; }
    var prompt = buildPrompt(current, $('#topic').value);
    var btn = $('#geminiBtn');
    btn.disabled = true; btn.textContent = '⏳ Gemini думает…';
    var box = $('#result'); box.hidden = false;
    $('#resultBody').innerHTML = '<div class="loading"><span class="spin"></span> Готовим ответ, обычно это занимает несколько секунд…</div>';
    showMsg('#launchMsg', '', '');
    box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    var lastErr = '';
    try {
      for (var i = 0; i < MODELS.length; i++) {
        var r;
        try { r = await callModel(MODELS[i], getKey(), prompt); }
        catch (e) { lastErr = 'Нет связи с Google. Проверьте интернет и попробуйте ещё раз.'; break; }
        if (r.res.ok) {
          var text = extractText(r.json);
          if (!text) {
            var fr = r.json.candidates && r.json.candidates[0] && r.json.candidates[0].finishReason;
            lastErr = fr === 'SAFETY' ? 'Gemini не стал отвечать на этот запрос. Попробуйте изменить формулировку темы.' : 'Gemini вернул пустой ответ. Попробуйте ещё раз.';
            break;
          }
          answerText = text;
          $('#resultBody').innerHTML = renderMarkdown(text);
          btn.disabled = false; btn.textContent = '✨ Выполнить ещё раз (Gemini)';
          return;
        }
        var msg = (r.json.error && r.json.error.message) || ('HTTP ' + r.res.status);
        lastErr = msg;
        if (r.res.status === 404 || /not found|not supported/i.test(msg)) continue;
        if ((r.res.status === 400 && /API key not valid/i.test(msg)) || r.res.status === 401 || r.res.status === 403) { lastErr = 'Ключ не подошёл. Откройте «Подключить Gemini» и проверьте ключ.'; break; }
        if (r.res.status === 429) { lastErr = 'Бесплатный лимит Gemini на сейчас исчерпан. Попробуйте позже или скопируйте запрос и откройте его в ChatGPT.'; break; }
        break;
      }
    } catch (e) { lastErr = 'Что-то пошло не так. Попробуйте ещё раз.'; }
    $('#resultBody').innerHTML = '<p>😕 ' + esc(lastErr || 'Не удалось получить ответ.') + '</p>';
    btn.disabled = false; btn.textContent = '✨ Выполнить прямо здесь (Gemini)';
  }

  function inline(s) {
    s = esc(s);
    s = s.replace(/\x60([^\x60]+)\x60/g, '<code>$1</code>');
    s = s.replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/__([^_]+)__/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*\w])\*([^*\n]+)\*(?!\w)/g, '$1<em>$2</em>');
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    return s;
  }
  function splitRow(line) {
    line = line.trim().replace(/^\|/, '').replace(/\|$/, '');
    return line.split('|').map(function (c) { return c.trim(); });
  }
  function renderMarkdown(src) {
    var lines = String(src || '').replace(/\r/g, '').split('\n');
    var html = [], i = 0;
    var fence = /^\s*\x60\x60\x60/;
    while (i < lines.length) {
      var line = lines[i];
      if (fence.test(line)) {
        var buf = []; i++;
        while (i < lines.length && !fence.test(lines[i])) { buf.push(lines[i]); i++; }
        i++; html.push('<pre><code>' + esc(buf.join('\n')) + '</code></pre>'); continue;
      }
      if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
        var head = splitRow(line); i += 2; var rows = [];
        while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) { rows.push(splitRow(lines[i])); i++; }
        html.push('<table><thead><tr>' + head.map(function (c) { return '<th>' + inline(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
          rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + inline(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>');
        continue;
      }
      var h = line.match(/^\s*(#{1,6})\s+(.*)$/);
      if (h) { var lvl = Math.min(h[1].length + 1, 4); html.push('<h' + lvl + '>' + inline(h[2].replace(/\s*#+\s*$/, '')) + '</h' + lvl + '>'); i++; continue; }
      if (/^\s*([-*_])\s*\1\s*\1[\s\-*_]*$/.test(line)) { html.push('<hr>'); i++; continue; }
      if (/^\s*>/.test(line)) {
        var q = [];
        while (i < lines.length && /^\s*>/.test(lines[i])) { q.push(lines[i].replace(/^\s*>\s?/, '')); i++; }
        html.push('<blockquote>' + q.map(inline).join('<br>') + '</blockquote>'); continue;
      }
      if (/^\s*[-*+]\s+/.test(line)) {
        var ul = [];
        while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) { ul.push(lines[i].replace(/^\s*[-*+]\s+/, '')); i++; }
        html.push('<ul>' + ul.map(function (x) { return '<li>' + inline(x.replace(/^\[ \]\s*/, '☐ ').replace(/^\[[xX]\]\s*/, '☑ ')) + '</li>'; }).join('') + '</ul>'); continue;
      }
      if (/^\s*\d+[.)]\s+/.test(line)) {
        var ol = [];
        while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) { ol.push(lines[i].replace(/^\s*\d+[.)]\s+/, '')); i++; }
        html.push('<ol>' + ol.map(function (x) { return '<li>' + inline(x) + '</li>'; }).join('') + '</ol>'); continue;
      }
      if (!line.trim()) { i++; continue; }
      var para = [line]; i++;
      while (i < lines.length && lines[i].trim() && !/^\s*(#{1,6}\s|[-*+]\s|\d+[.)]\s|>|\||\x60\x60\x60)/.test(lines[i])) { para.push(lines[i]); i++; }
      html.push('<p>' + para.map(inline).join('<br>') + '</p>');
    }
    return html.join('\n');
  }

  var GUIDES = [
    { file: 'guides/SKAi_50_komand_uchitelyam.pdf', icon: '👩‍🏫', name: '50 команд для учителей' },
    { file: 'guides/SKAi_50_komand_roditelyam.pdf', icon: '🏡', name: '50 команд для родителей' },
    { file: 'guides/SKAi_50_komand_biznesu.pdf', icon: '💼', name: '50 команд для бизнеса' },
    { file: 'guides/SKAi_50_komand_instagram.pdf', icon: '📸', name: '50 команд для Instagram' },
    { file: 'guides/SKAi_50_komand_youtube.pdf', icon: '▶️', name: '50 команд для YouTube и монетизации' }
  ];
  function probeGuides() {
    if (location.protocol === 'file:') return;
    Promise.all(GUIDES.map(function (g) {
      return fetch(g.file, { method: 'HEAD' }).then(function (r) { return r.ok ? g : null; }).catch(function () { return null; });
    })).then(function (found) {
      found = found.filter(Boolean);
      if (!found.length) return;
      $('#guideGrid').innerHTML = found.map(function (g) {
        return '<a class="guide" href="' + g.file + '" download><span>' + g.icon + '</span>' + esc(g.name) + '<small>Скачать PDF ↓</small></a>';
      }).join('');
      $('#guides').hidden = false;
    });
  }

  function init() {
    renderTabs();
    renderGrid();
    refreshKeyBtn();

    $('#tabs').addEventListener('click', function (e) {
      var b = e.target.closest('.tab'); if (!b) return;
      state.tab = b.getAttribute('data-tab');
      renderTabs(); renderGrid();
    });
    $('#search').addEventListener('input', function () {
      state.q = this.value.trim();
      $('#searchClear').hidden = !this.value;
      renderGrid();
    });
    $('#searchClear').addEventListener('click', function () { $('#search').value = ''; state.q = ''; this.hidden = true; renderGrid(); $('#search').focus(); });
    $('#emptyReset').addEventListener('click', function () { $('#search').value = ''; state.q = ''; state.tab = 'all'; $('#searchClear').hidden = true; renderTabs(); renderGrid(); });

    $('#grid').addEventListener('click', function (e) {
      var f = e.target.closest('[data-fav]');
      if (f) { e.stopPropagation(); toggleFav(f.getAttribute('data-fav')); return; }
      var c = e.target.closest('.card'); if (c) openLaunch(c.getAttribute('data-id'));
    });
    $('#grid').addEventListener('keydown', function (e) {
      var f = e.target.closest('[data-fav]');
      if (f && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); toggleFav(f.getAttribute('data-fav')); }
    });

    $('#topic').addEventListener('input', function () {
      if (current) { topics[current.id] = this.value; lsSet(TOPIC_NAME, JSON.stringify(topics)); }
      updatePreview();
    });
    $('#launchFav').addEventListener('click', function () { if (current) toggleFav(current.id); });
    $('#launchClose').addEventListener('click', closeLaunch);
    $('#launch').addEventListener('click', function (e) { if (e.target === this) closeLaunch(); });
    $('#copyBtn').addEventListener('click', function () {
      if (!current) return;
      copyText(buildPrompt(current, $('#topic').value)).then(function () { toast('✅ Запрос скопирован — вставьте его в ChatGPT или Gemini'); }, function () { toast('Не удалось скопировать. Выделите текст запроса вручную.'); });
    });
    $('#geminiBtn').addEventListener('click', runGemini);
    $('#copyAnswer').addEventListener('click', function () {
      if (!answerText) return;
      copyText(answerText).then(function () { toast('✅ Ответ скопирован'); }, function () { toast('Не удалось скопировать ответ'); });
    });

    $('#keyBtn').addEventListener('click', function () { pendingRun = false; openKey(); });
    $('#keyClose').addEventListener('click', closeKey);
    $('#keyModal').addEventListener('click', function (e) { if (e.target === this) closeKey(); });
    $('#keyShow').addEventListener('click', function () { var i = $('#keyInput'); i.type = i.type === 'password' ? 'text' : 'password'; });
    $('#keyCheck').addEventListener('click', async function () {
      var k = $('#keyInput').value.trim();
      showMsg('#keyMsg', 'Проверяем ключ…', 'info');
      var r = await checkKey(k);
      if (!r.ok) { showMsg('#keyMsg', '❌ ' + r.message, 'err'); return; }
      setKey(k); refreshKeyBtn();
      showMsg('#keyMsg', '✅ Ключ работает и сохранён на этом устройстве!', 'ok');
      var run = pendingRun; pendingRun = false;
      setTimeout(function () { closeModal('#keyModal'); if (run) runGemini(); }, 800);
    });
    $('#keyDelete').addEventListener('click', function () { setKey(''); $('#keyInput').value = ''; refreshKeyBtn(); showMsg('#keyMsg', 'Ключ удалён с этого устройства.', 'info'); });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if ($('#keyModal').classList.contains('open')) closeKey();
      else if ($('#launch').classList.contains('open')) closeLaunch();
    });

    var h = decodeURIComponent(location.hash || '').replace(/^#/, '');
    if (h) {
      var parts = h.split('@');
      var found = ALL.filter(function (x) { return x.code.toUpperCase() === parts[0].toUpperCase() && (!parts[1] || x.cat.id === parts[1]); })[0];
      if (found) openLaunch(found.id);
    }

    if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
      window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
    }
    var deferred = null;
    window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; $('#installBtn').hidden = false; });
    $('#installBtn').addEventListener('click', function () { if (deferred) { deferred.prompt(); deferred = null; $('#installBtn').hidden = true; } });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
