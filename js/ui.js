/* Giao diện Lương Net. Không lưu, không gửi, không đưa số lương vào địa chỉ trang. */
(function () {
  'use strict';
  var T = window.LuongTax, $ = function (id) { return document.getElementById(id); };
  var fmt = T.format, ROMAN = { 1: 'I', 2: 'II', 3: 'III', 4: 'IV' };
  var form = $('form'), last = null, prevMode = 'g2n';
  var example = { salary: true, bonus: true };

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function mode() { return form.elements.mode.value; }
  function customBase() { return form.elements.base.length ? form.querySelector('[name=base]:checked').value === 'custom' : false; }

  /* 45.500.000 -> "45,5 triệu" để người gõ soát số chữ số 0 */
  function words(n) {
    var u = n >= 1e9 ? [1e9, 'tỷ'] : n >= 1e6 ? [1e6, 'triệu'] : n >= 1e3 ? [1e3, 'nghìn'] : [1, ''];
    var v = n / u[0], r = Math.round(v * 1000) / 1000;
    return (r === v ? '' : 'khoảng ') + String(r).replace('.', ',') + (u[1] ? ' ' + u[1] : '') + ' đồng';
  }

  function note(id, text, bad) {
    var el = $(id + 'Note');
    if (el.textContent !== text) el.textContent = text;
    el.classList.toggle('bad', !!bad);
    $(id).parentNode.classList.toggle('bad', !!bad);
    if (bad) $(id).setAttribute('aria-invalid', 'true'); else $(id).removeAttribute('aria-invalid');
  }

  /* Đọc một ô tiền: trả số hoặc null, kèm lời nhắc dưới ô */
  function read(id) {
    if ($(id).dataset.bad) { note(id, $(id).dataset.bad, true); return null; }
    var d = T.digits($(id).value);
    if (d === '') { note(id, '', false); return null; }
    var n = Number(d);
    if (n > T.MAX_INPUT) { note(id, 'Số quá lớn. Công cụ tính tới 100 tỷ đồng.', true); return null; }
    note(id, n === 0 ? '' : words(n), false);
    if (n > 0 && n < 1000 && id !== 'base') {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = 'Đổi thành ' + fmt(n * 1e6) + ' đồng';
      b.onclick = function () { $(id).value = fmt(n * 1e6); $(id).focus(); render(); };
      $(id + 'Note').appendChild(b);
    }
    return n;
  }

  /* ---------- Bậc thang thuế: rộng = thu nhập, cao = thuế suất, diện tích = tiền thuế ---------- */
  function stairs(taxSalary, taxAll) {
    var W = Math.max(240, $('stairs').clientWidth || 300), top = 20, bottom = 24;
    var end = 30e6;
    [30e6, 60e6, 100e6].some(function (b) { end = b; return taxAll <= b; });
    if (taxAll > 100e6) end = Math.max(130e6, taxAll * 1.08);
    // Chỉ vẽ cao tới bậc cao nhất đang hiện, để lương thấp không bị một khoảng trắng lớn.
    var peak = T.BRACKETS.filter(function (b) { return b.from < end; }).pop().rate, ph = 30 + peak * 2.9, H = top + ph + bottom;
    var x = function (v) { return v / end * (W - 2) + 1; }, h = function (r) { return r / peak * ph; }, base = top + ph;
    var s = '';
    function rect(a, b, r, cls, tip) {
      if (b <= a) return;
      s += '<rect class="' + cls + '" x="' + x(a).toFixed(1) + '" y="' + (base - h(r)).toFixed(1) + '" width="' + Math.max(1, x(b) - x(a) - 1).toFixed(1) + '" height="' + h(r).toFixed(1) + '"><title>' + tip + '</title></rect>';
    }
    T.BRACKETS.forEach(function (b) {
      if (b.from >= end) return;
      var to = Math.min(b.to, end), a = Math.min(to, Math.max(b.from, taxSalary)), c = Math.min(to, Math.max(b.from, taxAll));
      rect(b.from, to, b.rate, 's0', 'Bậc ' + b.rate + '%');
      rect(b.from, a, b.rate, 's1', 'Lương trong bậc ' + b.rate + '%: ' + fmt(a - b.from) + ' đồng');
      rect(a, c, b.rate, 's2', 'Thưởng trong bậc ' + b.rate + '%: ' + fmt(c - a) + ' đồng');
      if (x(to) - x(b.from) > 30) s += '<text x="' + ((x(b.from) + x(to)) / 2).toFixed(1) + '" y="' + (base - h(b.rate) - 5).toFixed(1) + '" text-anchor="middle">' + b.rate + '%</text>';
    });
    var prev = -99;
    [0, 10, 30, 60, 100].forEach(function (m) {
      var px = x(m * 1e6);
      if (m * 1e6 > end || px - prev < 26) return;
      prev = px;
      var last = m * 1e6 === end;
      s += '<text x="' + px.toFixed(1) + '" y="' + (H - 7) + '" text-anchor="' + (m === 0 ? 'start' : last ? 'end' : 'middle') + '">' + m + (last ? ' triệu' : '') + '</text>';
    });
    if (end > 100e6 && W - prev > 100) s += '<text x="' + (W - 1) + '" y="' + (H - 7) + '" text-anchor="end">' + Math.round(end / 1e6).toLocaleString('vi-VN') + ' triệu</text>';
    s += '<line class="axis" x1="0" x2="' + W + '" y1="' + base + '" y2="' + base + '"/>';
    $('stairs').innerHTML = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Biểu đồ bậc thuế. Số liệu từng bậc có trong bảng bên dưới.">' + s + '</svg>';
  }

  /* ---------- Bảng: mỗi dòng là [nhãn, giải thích, số, tổng?] ---------- */
  function table(caption, rows) {
    return '<table><caption>' + esc(caption) + '</caption><tbody>' + rows.map(function (r) {
      return '<tr' + (r[3] ? ' class="sum"' : '') + '><th scope="row">' + esc(r[0]) + (r[1] ? '<small>' + esc(r[1]) + '</small>' : '') + '</th><td>' + fmt(r[2]) + '</td></tr>';
    }).join('') + '</tbody></table>';
  }

  function million(n) { return String(n / 1e6); }
  function bracketTable(tax) {
    var used = tax.lines.filter(function (l) { return l.amount > 0; });
    if (!used.length) return '';
    return '<div class="tbl' + (tax.taxable >= 1e9 ? ' wide' : '') + '"><table class="rates"><caption>Thuế theo từng bậc</caption><thead><tr><th scope="col">Bậc (triệu)</th><th scope="col">Thuế suất</th><th scope="col">Số tiền trong bậc</th><th scope="col">Thuế</th></tr></thead><tbody>' +
      used.map(function (l) {
        var name = l.to === Infinity ? 'Trên ' + million(l.from) : l.from === 0 ? 'Đến ' + million(l.to) : million(l.from) + '–' + million(l.to);
        return '<tr><th scope="row">' + name + '</th><td>' + l.rate + '%</td><td>' + fmt(l.amount) + '</td><td>' + fmt(l.tax) + '</td></tr>';
      }).join('') + '<tr class="sum"><th scope="row">Cộng</th><td></td><td>' + fmt(tax.taxable) + '</td><td>' + fmt(tax.total) + '</td></tr></tbody></table></div>';
  }

  function monthRows(r, deps, bonusMode) {
    var i = r.insurance, rows = [['Lương gross', '', r.gross]];
    if (bonusMode) rows.push(['Tiền thưởng', 'Không đóng bảo hiểm trên khoản này', r.bonus]);
    rows.push(['BHXH', '8% × ' + fmt(i.socialBase), -i.bhxh], ['BHYT', '1,5% × ' + fmt(i.socialBase), -i.bhyt], ['BHTN', '1% × ' + fmt(i.unempBase), -i.bhtn]);
    rows.push(['Thuế thu nhập cá nhân', r.tax.total ? 'Xem cách tính ngay bên dưới' : 'Chưa tới mức phải nộp', -r.tax.total]);
    rows.push([bonusMode ? 'Thực nhận cả tháng' : 'Lương net', '', r.net, true]);
    return rows;
  }
  function taxableRows(r, deps) {
    return [
      ['Thu nhập sau khi trừ bảo hiểm', '', r.beforeTax],
      ['Giảm trừ bản thân', '', -r.selfDeduction],
      ['Giảm trừ người phụ thuộc', deps + ' × 6.200.000', -r.dependantDeduction],
      ['Thu nhập tính thuế', r.beforeTax < r.deductions ? 'Giảm trừ lớn hơn thu nhập nên bằng 0' : '', r.taxable, true]
    ];
  }

  function yearVerdict(d) {
    if (d >= 1000) return ['Đã trừ dư, có thể được hoàn', d];
    if (d <= -1000) return ['Còn thiếu, có thể phải nộp thêm', -d];
    return ['Gần như không chênh lệch', Math.abs(d)];
  }

  function show(message) {
    $('out').hidden = true; $('empty').hidden = false; $('empty').textContent = message; last = null;
  }

  function render() {
    var m = mode(), bonusMode = m === 'bonus', netMode = m === 'n2g', custom = customBase(), period = $('period').value;
    $('salaryLabel').textContent = netMode ? 'Lương net mỗi tháng' : 'Lương gross mỗi tháng';
    $('bonusField').hidden = !bonusMode;
    $('baseField').hidden = !custom;
    var emp = $('employer').checked;
    $('accField').hidden = !(emp && period === '2027');
    $('moreSum').textContent = (period === '2027' ? 'Từ 01/01/2027' : 'Tháng 7 đến 12/2026') + ', bảo hiểm trên ' + (custom ? 'mức khác' : 'toàn bộ lương') + (emp ? ', có chi phí công ty' : '');
    $('status').textContent = '';

    var amount = read('salary'), bonus = bonusMode ? read('bonus') : 0, base = custom ? read('base') : null;
    var bad = document.querySelector('.field:not([hidden]) .money.bad');
    if (bad && bad.offsetParent) return show('Sửa ô đang báo đỏ để xem kết quả.');
    if (amount === null) return show(netMode ? 'Nhập lương net để xem kết quả.' : 'Nhập lương gross để xem kết quả.');
    if (bonusMode && bonus === null) return show('Nhập tiền thưởng để xem kết quả.');
    if (custom && base === null) return show('Nhập mức lương đóng bảo hiểm để xem kết quả.');

    var o = { region: +$('region').value, dependants: +$('deps').value, period: period, base: base }, r, b = null;
    try {
      if (netMode) { o.net = amount; r = T.netToGross(o); }
      else if (bonusMode) { o.gross = amount; o.bonus = bonus; b = T.bonusAnalysis(o); r = b.month; }
      else { o.gross = amount; r = T.grossToNet(o); }
    } catch (e) {
      if (e.code !== 'BASE_ABOVE_GROSS') throw e;
      note('base', 'Mức đóng bảo hiểm đang cao hơn lương gross. Kiểm tra lại hai số.', true);
      return show('Sửa ô đang báo đỏ để xem kết quả.');
    }

    if (custom && base < T.REFERENCE_LEVEL) note('base', 'Thấp hơn mức đóng BHXH tối thiểu 2.530.000 đồng. Kiểm tra lại hợp đồng.', false);
    var min = T.PERIODS[period].minWage[o.region];
    if (r.gross >= 1000 && r.gross < min) note('salary', words(amount) + '. ' + (netMode ? 'Gross thấp' : 'Thấp') + ' hơn lương tối thiểu vùng ' + ROMAN[o.region] + ' (' + fmt(min) + ').', false);

    $('out').hidden = false; $('empty').hidden = true;
    $('example').hidden = !(example.salary || (bonusMode && example.bonus));
    $('example').textContent = bonusMode && !example.salary ? 'Tiền thưởng đang là số ví dụ. Nhập số của bạn để tính lại.' : 'Đang là số ví dụ. Nhập số của bạn để tính lại.';

    var title, value, sub;
    if (bonusMode) {
      title = 'Thưởng còn lại sau thuế'; value = b.netBonus;
      sub = 'Thuế tăng thêm ' + fmt(b.extraTax) + ' đồng vì có thưởng. Cả tháng nhận ' + fmt(r.net) + ' đồng.';
    } else {
      title = netMode ? 'Lương gross cần có' : 'Lương net nhận về'; value = netMode ? r.gross : r.net;
      sub = 'Bảo hiểm ' + fmt(r.insurance.total) + ' đồng, thuế ' + fmt(r.tax.total) + ' đồng.';
    }
    $('heroLabel').textContent = title;
    $('hero').innerHTML = fmt(value) + '<small>đồng</small>';
    $('hero').classList.toggle('long', fmt(value).length > 13);
    $('heroSub').textContent = sub;
    $('figcap').textContent = r.tax.total ? 'Mỗi bậc cao theo thuế suất, rộng theo thu nhập tính thuế. Phần tô đậm là tiền thuế.' : 'Thu nhập tính thuế bằng 0 nên chưa chạm bậc thuế nào.';
    $('key').hidden = !(bonusMode && b.extraTax > 0);
    var salaryTaxable = bonusMode ? b.plain.taxable : r.taxable;
    stairs(salaryTaxable, r.taxable);

    var groups = [
      [bonusMode ? 'Tháng có thưởng' : 'Phiếu lương tháng', monthRows(r, o.dependants, bonusMode)],
      ['Thu nhập tính thuế', taxableRows(r, o.dependants)]
    ];
    var html = table(groups[0][0], groups[0][1]) + table(groups[1][0], groups[1][1]) + bracketTable(r.tax);
    if (bonusMode) {
      var y = b.year, v = yearVerdict(y.difference);
      var g = ['Ước tính khi quyết toán cả năm', [
        ['Tổng thu nhập', '12 × ' + fmt(r.gross) + ' + ' + fmt(r.bonus), y.income],
        ['Bảo hiểm 12 tháng', '', -y.insurance],
        ['Giảm trừ gia cảnh 12 tháng', '', -y.deductions],
        ['Thu nhập tính thuế cả năm', '', y.taxable, true],
        ['Thuế đã bị trừ trong năm', '11 × ' + fmt(b.plain.tax.total) + ' + ' + fmt(r.tax.total), y.withheld],
        ['Thuế phải nộp theo biểu năm', '', y.tax.total],
        [v[0], '', v[1], true]
      ]];
      groups.push(g);
      html += table(g[0], g[1]) + '<p class="fine">Giả định bạn làm đủ 12 tháng ở một công ty, lương, bảo hiểm và người phụ thuộc không đổi, chỉ có một khoản thưởng này và không có thu nhập khác. Số thực tế có thể khác.</p>';
    }
    if (emp) {
      var acc = period === '2027' ? +$('acc').value : 5, c = T.employerCost(r, acc), i = r.insurance;
      var ge = ['Chi phí công ty phải trả', [[bonusMode ? 'Lương gross và thưởng' : 'Lương gross', '', r.income],
        ['BHXH', '17% × ' + fmt(i.socialBase), c.bhxh], ['Quỹ tai nạn lao động', '0,' + acc + '% × ' + fmt(i.socialBase), c.accident],
        ['BHYT', '3% × ' + fmt(i.socialBase), c.bhyt], ['BHTN', '1% × ' + fmt(i.unempBase), c.bhtn],
        ['Tổng chi phí', 'Chưa gồm kinh phí công đoàn', c.cost, true]]];
      groups.push(ge); html += table(ge[0], ge[1]);
    }
    $('tables').innerHTML = html;

    var context = 'Vùng ' + ROMAN[o.region] + ', ' + o.dependants + ' người phụ thuộc, ' + (period === '2027' ? 'trả từ 01/01/2027' : 'trả trong tháng 7 đến 12/2026') + ', đóng bảo hiểm trên ' + (custom ? fmt(base) + ' đồng' : 'toàn bộ lương') + '.';
    $('printMeta').textContent = context + ' Tính bằng hiennguyen-tth.github.io/luong-net';
    last = { salaryTaxable: salaryTaxable, taxable: r.taxable, gross: r.gross, net: r.net, text: [title + ': ' + fmt(value) + ' đồng', context].concat(groups.map(function (g) {
      return '\n' + g[0] + '\n' + g[1].map(function (x) { return x[0] + ': ' + fmt(x[2]); }).join('\n');
    }), ['\nƯớc tính để tham khảo, cập nhật 28/12/2026.' + (bonusMode ? ' Phần cả năm giả định 12 tháng lương như nhau và không có thu nhập khác.' : ''), 'https://hiennguyen-tth.github.io/luong-net/']).join('\n') };
  }

  /* ---------- Ô nhập tiền ---------- */
  ['salary', 'bonus', 'base'].forEach(function (id) {
    var el = $(id), fresh = id !== 'base', before = '';
    function touched() { fresh = false; if (id in example) example[id] = false; }
    // Lần đầu chạm vào ô ví dụ thì chọn hết để gõ đè.
    el.addEventListener('focus', function () { if (fresh) { fresh = false; setTimeout(function () { el.select(); }, 0); } });
    el.addEventListener('beforeinput', function () { before = el.value; });
    el.addEventListener('input', function (e) {
      delete el.dataset.bad;
      touched();
      var s = T.retype(el.value, el.selectionStart), pos = s.caret;
      // Phím Delete ngay trước dấu chấm: bước qua dấu chấm, tránh kẹt con trỏ.
      if (e.inputType === 'deleteContentForward' && s.text === before && s.text[pos] === '.') pos++;
      el.value = s.text;
      el.setSelectionRange(pos, pos);
      render();
    });
    el.addEventListener('paste', function (e) {
      var raw = (e.clipboardData || { getData: function () { return ''; } }).getData('text');
      var whole = el.value === '' || (el.selectionStart === 0 && el.selectionEnd === el.value.length);
      if (!whole && /^\d+$/.test(raw.trim())) return; // chèn thêm chữ số vào giữa: xử lý như gõ
      e.preventDefault();
      touched();
      var n = T.parsePasted(raw);
      if (n === null) { el.dataset.bad = 'Không đọc được số vừa dán. Hãy gõ số tiền, ví dụ 45.000.000.'; el.value = ''; }
      else { delete el.dataset.bad; el.value = fmt(n); }
      render();
    });
  });

  form.addEventListener('submit', function (e) { e.preventDefault(); });
  form.addEventListener('change', function (e) {
    if (e.target.name === 'mode') {
      // Giữ nguyên người đang tính: gross 45tr chuyển sang ô net thì điền net tương ứng, và ngược lại.
      var m = mode();
      if (last && (m === 'n2g') !== (prevMode === 'n2g')) {
        var base = $('salary');
        base.value = fmt(m === 'n2g' ? (prevMode === 'bonus' ? plainNet() : last.net) : last.gross);
      }
      prevMode = m;
    }
    if (e.target.type !== 'text') render();
  });
  function plainNet() {
    return T.grossToNet({ gross: last.gross, region: +$('region').value, dependants: +$('deps').value, period: $('period').value, base: customBase() ? Number(T.digits($('base').value)) : null }).net;
  }

  /* ---------- Sao chép, in ---------- */
  function fallbackCopy(text) {
    var t = document.createElement('textarea');
    t.value = text; t.setAttribute('readonly', ''); t.className = 'copybox';
    document.body.appendChild(t); t.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { /* trình duyệt chặn */ }
    t.remove(); $('copy').focus();
    return ok;
  }
  $('copy').addEventListener('click', function () {
    if (!last) return;
    var text = last.text, done = function (ok) { $('status').textContent = ok ? 'Đã sao chép' : 'Trình duyệt không cho sao chép. Hãy dùng nút In phiếu.'; };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(fallbackCopy(text)); });
    else done(fallbackCopy(text));
  });
  $('print').addEventListener('click', function () { window.print(); });

  var width = 0;
  window.addEventListener('resize', function () {
    if (last && $('stairs').clientWidth !== width) { width = $('stairs').clientWidth; stairs(last.salaryTaxable, last.taxable); }
  });

  form.reset(); // một số trình duyệt nhớ lựa chọn cũ khi tải lại trang
  render();
})();
