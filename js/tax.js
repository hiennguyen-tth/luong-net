/* Lương Net: phần tính toán thuần, không đụng tới giao diện.
 * Dùng được cho cả trình duyệt (window.LuongTax) và node (require).
 * Mọi số tiền là số nguyên đồng. Cập nhật 28/12/2026. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LuongTax = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAX_INPUT = 100000000000; // 100 tỷ, giới hạn ô nhập

  // Luật 109/2025/QH15, Điều 9. "to" là mốc trên của bậc, theo tháng.
  var BRACKETS = [
    { from: 0, to: 10000000, rate: 5 },
    { from: 10000000, to: 30000000, rate: 10 },
    { from: 30000000, to: 60000000, rate: 20 },
    { from: 60000000, to: 100000000, rate: 30 },
    { from: 100000000, to: Infinity, rate: 35 }
  ];
  // Nghị quyết 110/2025/UBTVQH15
  var SELF_DEDUCTION = 15500000;
  var DEPENDANT_DEDUCTION = 6200000;

  // Tỷ lệ tính bằng phần nghìn để phép nhân luôn là số nguyên.
  var EMPLOYEE = { bhxh: 80, bhyt: 15, bhtn: 10 };
  var EMPLOYER = { bhxh: 170, bhyt: 30, bhtn: 10 };

  var REFERENCE_LEVEL = 2530000; // mức tham chiếu, từ 01/07/2026
  var PERIODS = {
    '2026H2': { social: 20 * REFERENCE_LEVEL, minWage: { 1: 5310000, 2: 4730000, 3: 4140000, 4: 3700000 } },
    '2027': { social: 20 * REFERENCE_LEVEL, minWage: { 1: 5700000, 2: 5080000, 3: 4450000, 4: 4040000 } }
  };

  function fail(code) { var e = new RangeError(code); e.code = code; throw e; }
  function isMoney(n) { return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0; }
  function part(amount, permille) { return Math.floor((amount * permille + 500) / 1000); }

  function check(o) {
    if (!PERIODS[o.period]) fail('PERIOD');
    if (!PERIODS[o.period].minWage[o.region]) fail('REGION');
    if (!Number.isInteger(o.dependants) || o.dependants < 0) fail('DEPENDANTS');
    if (o.base !== null && o.base !== undefined && !isMoney(o.base)) fail('BASE');
  }

  function insurance(baseAmount, region, period) {
    var p = PERIODS[period];
    var social = Math.min(baseAmount, p.social);
    var unemp = Math.min(baseAmount, 20 * p.minWage[region]);
    var r = {
      socialBase: social, unempBase: unemp,
      bhxh: part(social, EMPLOYEE.bhxh),
      bhyt: part(social, EMPLOYEE.bhyt),
      bhtn: part(unemp, EMPLOYEE.bhtn)
    };
    r.total = r.bhxh + r.bhyt + r.bhtn;
    return r;
  }

  // months = 1: biểu tháng, months = 12: biểu năm (mốc nhân 12)
  function incomeTax(taxable, months) {
    var m = months || 1, lines = [], sum = 0;
    BRACKETS.forEach(function (b) {
      var amount = Math.max(0, Math.min(taxable, b.to * m) - b.from * m);
      sum += amount * b.rate;
      lines.push({ from: b.from * m, to: b.to * m, rate: b.rate, amount: amount, tax: part(amount, b.rate * 10) });
    });
    // Mốc bậc chia hết cho 100 nên chỉ bậc trên cùng có phần lẻ: tổng các dòng = thuế.
    return { taxable: taxable, total: Math.floor((sum + 50) / 100), lines: lines };
  }

  function deductions(dependants) { return SELF_DEDUCTION + dependants * DEPENDANT_DEDUCTION; }

  /** Gross (+ thưởng trả cùng tháng) ra net. */
  function grossToNet(o) {
    check(o);
    var bonus = o.bonus || 0;
    if (!isMoney(o.gross) || !isMoney(bonus)) fail('AMOUNT');
    var custom = o.base !== null && o.base !== undefined;
    if (custom && o.base > o.gross) fail('BASE_ABOVE_GROSS');
    var ins = insurance(custom ? o.base : o.gross, o.region, o.period);
    var income = o.gross + bonus;
    var ded = deductions(o.dependants);
    var tax = incomeTax(Math.max(0, income - ins.total - ded), 1);
    return {
      gross: o.gross, bonus: bonus, income: income, insurance: ins,
      selfDeduction: SELF_DEDUCTION, dependantDeduction: o.dependants * DEPENDANT_DEDUCTION, deductions: ded,
      beforeTax: income - ins.total, taxable: tax.taxable, tax: tax, net: income - ins.total - tax.total
    };
  }

  function trailingZeros(n) { var z = 0; if (n === 0) return 99; while (n % 10 === 0) { n /= 10; z++; } return z; }

  /** Net ra gross. Luôn tìm được gross mà tính xuôi lại đúng net tới từng đồng.
   * Vì làm tròn, vài mức gross sát nhau có thể cho cùng một net: lấy số tròn nhất. */
  function netToGross(o) {
    check(o);
    if (!isMoney(o.net)) fail('AMOUNT');
    var custom = o.base !== null && o.base !== undefined;
    var floor = custom ? o.base : 0;
    function f(g) {
      return grossToNet({ gross: g, region: o.region, dependants: o.dependants, period: o.period, base: custom ? o.base : null }).net;
    }
    if (f(floor) > o.net) fail('BASE_ABOVE_GROSS');
    var lo = floor, hi = floor + 2 * o.net + 20000000;
    while (lo < hi) {
      var mid = Math.floor((lo + hi) / 2);
      if (f(mid) >= o.net) hi = mid; else lo = mid + 1;
    }
    var best = -1;
    for (var g = Math.max(floor, lo - 60); g <= lo + 60; g++) {
      if (f(g) === o.net && (best < 0 || trailingZeros(g) > trailingZeros(best))) best = g;
    }
    if (best < 0) fail('NOT_FOUND');
    return grossToNet({ gross: best, region: o.region, dependants: o.dependants, period: o.period, base: custom ? o.base : null });
  }

  /** Thưởng trả cùng tháng lương, kèm ước tính cả năm (12 tháng lương như nhau + khoản thưởng). */
  function bonusAnalysis(o) {
    var plain = grossToNet({ gross: o.gross, region: o.region, dependants: o.dependants, period: o.period, base: o.base });
    var month = grossToNet(o);
    var yIncome = 12 * o.gross + month.bonus;
    var yIns = 12 * plain.insurance.total;
    var yDed = 12 * plain.deductions;
    var yTax = incomeTax(Math.max(0, yIncome - yIns - yDed), 12);
    var withheld = 11 * plain.tax.total + month.tax.total;
    return {
      plain: plain, month: month,
      extraTax: month.tax.total - plain.tax.total,
      netBonus: month.net - plain.net,
      year: { income: yIncome, insurance: yIns, deductions: yDed, taxable: yTax.taxable, tax: yTax, withheld: withheld, difference: withheld - yTax.total }
    };
  }

  /** Chi phí công ty. accident: phần nghìn quỹ TNLĐ-BNN (5 = 0,5%; 3 = 0,3%). */
  function employerCost(result, accident) {
    var s = result.insurance.socialBase, u = result.insurance.unempBase;
    var r = { bhxh: part(s, EMPLOYER.bhxh), bhyt: part(s, EMPLOYER.bhyt), bhtn: part(u, EMPLOYER.bhtn), accident: part(s, accident) };
    r.total = r.bhxh + r.bhyt + r.bhtn + r.accident;
    r.cost = result.income + r.total;
    return r;
  }

  function format(n) {
    var s = String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return (n < 0 ? '−' : '') + s;
  }

  function digits(text) { return String(text).replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 15); }

  /** Định dạng lại ô đang gõ và tính vị trí con trỏ mới: giữ nguyên số chữ số bên trái con trỏ. */
  function retype(text, caret) {
    var d = digits(text);
    var out = d === '' ? '' : format(Number(d));
    var left = text.slice(0, caret).replace(/\D/g, '');
    var dropped = text.replace(/\D/g, '').match(/^0+(?=\d)/);
    var count = Math.min(d.length, Math.max(0, left.length - (dropped ? dropped[0].length : 0)));
    var pos = 0;
    while (count > 0 && pos < out.length) { if (out[pos] !== '.') count--; pos++; }
    return { text: out, caret: pos };
  }

  /** Đọc chuỗi được dán: "45.000.000", "45,000,000.00 đ", "45tr", "45,5 triệu". Không hiểu thì trả null. */
  function parsePasted(text) {
    var s = String(text).trim().toLowerCase().replace(/[\s\u00a0\u202f]+/g, '').replace(/(vnđ|vnd|đồng|₫|đ)$/, '');
    var m = s.match(/^(\d+(?:[.,]\d+)?)(tr|triệu|tỷ|tỉ)$/);
    if (m) {
      var v = Math.round(parseFloat(m[1].replace(',', '.')) * (m[2][1] === 'r' ? 1e6 : 1e9));
      return Number.isSafeInteger(v) ? v : null;
    }
    if (/^\d+$/.test(s)) m = [0, s];
    else m = s.match(/^(\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/) || s.match(/^(\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/) || s.match(/^(\d+)[.,]\d{1,2}$/);
    if (!m) return null;
    var n = Number(m[1].replace(/\D/g, ''));
    return Number.isSafeInteger(n) ? n : null;
  }

  return {
    MAX_INPUT: MAX_INPUT, BRACKETS: BRACKETS, PERIODS: PERIODS, REFERENCE_LEVEL: REFERENCE_LEVEL,
    insurance: insurance, incomeTax: incomeTax, grossToNet: grossToNet, netToGross: netToGross,
    bonusAnalysis: bonusAnalysis, employerCost: employerCost, format: format, digits: digits, retype: retype, parsePasted: parsePasted
  };
});
