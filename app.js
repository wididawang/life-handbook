(() => {
  // src/time.ts
  var pad = (n) => (n < 10 ? "0" : "") + n;
  var keyOf = (d) => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  var parseKey = (k) => {
    const a = k.split("-");
    return new Date(+a[0], +a[1] - 1, +a[2]);
  };
  var toMin = (h) => {
    const a = String(h || "0:0").split(":");
    return +a[0] * 60 + +a[1];
  };
  var hm = (m) => {
    m = (m % 1440 + 1440) % 1440;
    return pad(Math.floor(m / 60)) + ":" + pad(m % 60);
  };

  // src/data.ts
  var KIND = { core: "\u5FC5\u505A", flex: "\u5F39\u6027", hard: "\u786C\u7EA6\u675F", soft: "\u51C6\u786C\u7EA6\u675F" };
  var ST = { done: "\u5DF2\u5B8C\u6210", min: "\u53EA\u505A\u6700\u4F4E", skip: "\u8DF3\u8FC7" };
  var DAY = ["\u5468\u65E5", "\u5468\u4E00", "\u5468\u4E8C", "\u5468\u4E09", "\u5468\u56DB", "\u5468\u4E94", "\u5468\u516D"];
  var mk = (a) => ({ id: a[0], s: a[1], e: a[2], t: a[3], k: a[4], m: a[5], min: a[6], only: a[7] });
  var WK = [["w1", "06:40", "06:40", "\u8D77\u5E8A", "core", "\u7761\u7720", "\u8D77\u5E8A"], ["b1", "06:40", "07:10", "\u6D17\u6F31 + \u65E9\u9910", "core", "\u57FA\u7840", "\u5403\u5B8C\u65E9\u9910"], ["b2", "07:10", "07:30", "\u88C5\u5305 / \u5907\u9910", "flex", "\u57FA\u7840", "\u2014"], ["c1", "07:30", "08:00", "\u901A\u52E4", "core", "\u901A\u52E4", "\u5B89\u5168\u9A7E\u9A76"], ["j1", "08:00", "09:30", "\u5DE5\u4F5C", "core", "\u5DE5\u4F5C", "\u5DE5\u4F5C\u4F18\u5148"], ["e1", "09:30", "09:50", "\u82F1\u8BED\u542C\u529B 15min + \u8FDC\u773A", "flex", "\u82F1\u8BED", "\u6700\u4F4E 5min"], ["j2", "09:50", "11:10", "\u5DE5\u4F5C", "core", "\u5DE5\u4F5C", "\u6BCF 90min \u7AD9 2min"], ["f1", "11:10", "11:30", "\u5348\u9910", "core", "\u996E\u98DF", "\u5403\u5B8C"], ["e2", "11:30", "11:50", "\u82F1\u8BED 20min \u8DDF\u8BFB", "flex", "\u82F1\u8BED", "\u6700\u4F4E 5min"], ["b3", "11:50", "12:00", "\u8D70\u52A8 / \u7F13\u51B2", "flex", "\u4E45\u5750\u6253\u65AD", "\u7AD9 2min"], ["j3", "12:00", "15:00", "\u5DE5\u4F5C", "core", "\u5DE5\u4F5C", "\u6BCF 90min \u7AD9 2min"], ["r1", "15:00", "15:15", "\u8BFB\u4E66 10\u201315min \u6216\u8D70\u52A8", "flex", "\u8BFB\u4E66", "\u6700\u4F4E 5min"], ["j4", "15:15", "17:00", "\u5DE5\u4F5C", "core", "\u5DE5\u4F5C", "\u5DE5\u4F5C\u4F18\u5148"], ["c2", "17:00", "17:30", "\u901A\u52E4", "core", "\u901A\u52E4", "\u5B89\u5168\u9A7E\u9A76"], ["h1", "17:30", "18:00", "\u665A\u996D + \u5BB6\u4EBA", "hard", "\u5BB6\u5EAD", "\u624B\u673A\u653E\u8FDC"], ["h2", "18:00", "18:30", "\u592B\u59BB\u6563\u6B65 / \u4E13\u6CE8\u966A\u4F34", "soft", "\u5BB6\u5EAD", "\u6700\u4F4E 10min"], ["b4", "18:30", "19:00", "\u6362\u8863 / \u5BB6\u52A1", "flex", "\u7F13\u51B2", "\u2014"], ["g1", "19:00", "19:25", "\u5065\u8EAB", "flex", "\u5065\u8EAB", "\u6700\u4F4E 1 \u7EC4\u6216 10min", [1, 3, 5]], ["g2", "19:25", "19:30", "\u62C9\u4F38", "flex", "\u5065\u8EAB", "2min"], ["s1", "19:30", "20:30", "\u526F\u4E1A\u9A8C\u8BC1", "flex", "\u526F\u4E1A", "\u6700\u4F4E 25min", [2, 4]], ["x1", "20:30", "20:40", "\u7EC3\u5B57 10min", "flex", "\u7EC3\u5B57", "\u6700\u4F4E 3min"], ["h3", "20:40", "21:20", "\u59BB\u5B50\u65F6\u95F4 / \u653E\u677E", "flex", "\u5BB6\u5EAD", "\u4E0D\u6253\u5361\u5DE5\u4F5C"], ["n1", "21:20", "21:50", "\u6D17\u6F31 + \u51C6\u5907\u7761\u7720", "core", "\u7761\u7720", "\u624B\u673A\u79BB\u5E8A"], ["n2", "21:50", "22:00", "\u653E\u677E / \u5173\u706F", "core", "\u7761\u7720", "22:00 \u4E0A\u5E8A"], ["n3", "22:00", "06:40", "\u7761\u7720", "hard", "\u7761\u7720", "\u5B9E\u9645 \u22657h"]].map(mk);
  var RS = [["rw1", "07:00", "07:00", "\u8D77\u5E8A", "core", "\u7761\u7720", "\u4E0D\u8D56\u5E8A\u8D85\u8FC7 30min"], ["rb1", "07:00", "07:30", "\u6D17\u6F31 / \u559D\u6C34", "core", "\u57FA\u7840", "\u2014"], ["rb2", "07:30", "08:00", "\u65E9\u9910", "core", "\u996E\u98DF", "\u5403\u5B8C"], ["rh1", "08:00", "09:00", "\u5BB6\u52A1 / \u592B\u59BB\u65F6\u95F4", "flex", "\u5BB6\u5EAD", "\u2014"], ["rb3", "09:00", "10:00", "\u5907\u9910", "flex", "\u996E\u98DF", "\u81F3\u5C11\u5907 3 \u5929"], ["rs1", "10:00", "10:30", "\u5468\u590D\u76D8 + \u6253\u5361\u68C0\u67E5", "flex", "\u7EDF\u8BA1", "\u586B\u5B8C\u5468\u6C47\u603B"], ["rg1", "10:30", "11:00", "\u5065\u8EAB / mobility", "flex", "\u5065\u8EAB", "\u6700\u4F4E 10min"], ["rf1", "11:30", "12:30", "\u5348\u9910", "core", "\u996E\u98DF", "\u2014"], ["rh2", "12:30", "14:00", "\u5348\u4F11 / \u592B\u59BB\u65F6\u95F4", "flex", "\u5BB6\u5EAD", "\u2014"], ["rq2", "14:00", "15:00", "\u81EA\u7531 / \u793E\u4EA4", "flex", "\u81EA\u7531", "\u2014"], ["re1", "15:00", "15:30", "\u82F1\u8BED 30min", "flex", "\u82F1\u8BED", "\u6700\u4F4E 10min"], ["rx1", "15:30", "15:40", "\u7EC3\u5B57 10min", "flex", "\u7EC3\u5B57", "\u6700\u4F4E 3min"], ["rh3", "16:10", "17:30", "\u592B\u59BB / \u81EA\u7531", "flex", "\u5BB6\u5EAD", "\u2014"], ["rh4", "17:30", "18:00", "\u665A\u996D", "hard", "\u5BB6\u5EAD", "\u624B\u673A\u653E\u8FDC"], ["rh5", "18:00", "19:00", "\u592B\u59BB\u6563\u6B65", "soft", "\u5BB6\u5EAD", "\u6700\u4F4E 10min"], ["rr1", "19:00", "20:00", "\u81EA\u7531 / \u9605\u8BFB", "flex", "\u8BFB\u4E66", "\u6700\u4F4E 0"], ["rq3", "20:00", "21:00", "\u653E\u677E", "flex", "\u81EA\u7531", "\u2014"], ["rn1", "21:00", "21:50", "\u6D17\u6F31", "core", "\u7761\u7720", "\u624B\u673A\u79BB\u5E8A"], ["rn2", "22:00", "22:00", "\u7761\u89C9", "hard", "\u7761\u7720", "22:00 \u4E0A\u5E8A"]].map(mk);
  var DIET = { 1: ["2 \u9E21\u86CB + 250ml \u725B\u5976 + 50g \u71D5\u9EA6 + 1 \u82F9\u679C", "150g \u7C73\u996D + 150g \u9E21\u80F8 + 200g \u897F\u5170\u82B1", "150g \u7C73\u996D + \u756A\u8304\u7092\u86CB\uFF082 \u86CB\uFF09+ 100g \u8C46\u8150 + 200g \u9752\u83DC", "150g \u9178\u5976 + 10g \u575A\u679C"], 2: ["2 \u9E21\u86CB + 250ml \u725B\u5976 + 2 \u7247\u5168\u9EA6", "150g \u7C73\u996D + 120g \u725B\u8089 + 200g \u5F69\u6912", "150g \u7C73\u996D + 150g \u9C7C + 200g \u83E0\u83DC", "250ml \u8C46\u6D46 + 100g \u9178\u5976"], 3: ["2 \u9E21\u86CB + 250ml \u725B\u5976 + 50g \u71D5\u9EA6", "150g \u7C73\u996D + 150g \u9E21\u817F\u8089 + 200g \u751F\u83DC", "150g \u7C73\u996D + 100g \u867E\u4EC1 + 2 \u86CB + 200g \u897F\u846B\u82A6", "150g \u9178\u5976 + 10g \u575A\u679C"], 4: ["2 \u9E21\u86CB + 250ml \u725B\u5976 + 2 \u7247\u5168\u9EA6", "150g \u7C73\u996D + 120g \u732A\u91CC\u810A + 200g \u82B9\u83DC", "150g \u7C73\u996D + 50g \u9E21\u672B + 100g \u8C46\u8150 + 200g \u9752\u83DC", "250ml \u725B\u5976 + 100g \u9178\u5976"], 5: ["2 \u9E21\u86CB + 250ml \u725B\u5976 + 50g \u71D5\u9EA6", "150g \u7C73\u996D + 150g \u9C7C + 200g \u897F\u5170\u82B1", "150g \u7C73\u996D + 80g \u725B\u8089 + 100g \u8C46\u8150 + 200g \u9752\u83DC", "150g \u9178\u5976 + 10g \u575A\u679C"], 6: ["2 \u9E21\u86CB + 250ml \u725B\u5976 + 50g \u71D5\u9EA6 + 1 \u82F9\u679C", "150g \u7C73\u996D + 150g \u9E21\u80F8 + 200g \u6DF7\u5408\u852C\u83DC", "150g \u7C73\u996D + 2 \u86CB + 100g \u8C46\u8150 + 200g \u9752\u83DC", "250ml \u8C46\u6D46 + \u6C34\u679C + 100g \u9178\u5976"], 0: ["2 \u9E21\u86CB + 250ml \u725B\u5976 + 50g \u71D5\u9EA6", "150g \u7C73\u996D + 150g \u9E21\u80F8 + 200g \u852C\u83DC", "150g \u7C73\u996D + 150g \u9C7C + 100g \u8C46\u8150 + 200g \u9752\u83DC", "150g \u9178\u5976 + 10g \u575A\u679C"] };
  var ALIAS = [["\u82F1\u8BED", /听力|跟读|场景句|英文|单词|口语/], ["\u5BB6\u5EAD", /散步|陪伴|老婆|妻子|家人|陪娃/], ["\u7EC3\u5B57", /练字|写字|书法/], ["\u5065\u8EAB", /健身|拉伸|锻炼|深蹲|俯卧撑/], ["\u526F\u4E1A", /副业|验证|搞钱/], ["\u8BFB\u4E66", /读书|看书|阅读/], ["\u7EDF\u8BA1", /复盘|周汇总/], ["\u996E\u98DF", /备餐|吃饭|午饭|晚饭|早餐/], ["\u7761\u7720", /睡觉|起床|洗漱|关灯|赖床/], ["\u901A\u52E4", /通勤|开车/], ["\u5DE5\u4F5C", /工作|上班/], ["\u57FA\u7840", /喝水|装包/], ["\u4E45\u5750\u6253\u65AD", /走动|站一下|站起来|久坐/]];
  var TAGS = ["\u5FC3\u60C5\u597D", "\u6709\u70B9\u7D2F", "\u8EAB\u4F53", "\u5BB6\u91CC", "\u5DE5\u4F5C", "\u60F3\u6CD5"];
  var QUOTES = ["\u5148\u5B8C\u6210\uFF0C\u518D\u5B8C\u7F8E\u3002", "\u6162\u4E00\u70B9\uFF0C\u4E5F\u662F\u5728\u5F80\u524D\u8D70\u3002", "\u4ECA\u5929\u53EA\u5B88\u4F4F\u6700\u91CD\u8981\u7684\u4E09\u4EF6\u3002", "\u505A\u5B8C\u4E00\u4EF6\uFF0C\u4ECA\u5929\u5C31\u7B97\u8D62\u3002", "\u7D2F\u4E86\u5C31\u6B47\u4E00\u4F1A\u513F\uFF0C\u4E0D\u7528\u786C\u6491\u3002", "\u4F60\u5DF2\u7ECF\u5728\u8DEF\u4E0A\u4E86\uFF0C\u522B\u6025\u3002", "\u4E0D\u5FC5\u548C\u8C01\u6BD4\u901F\u5EA6\uFF0C\u8D70\u81EA\u5DF1\u7684\u8282\u594F\u3002", "\u4E00\u70B9\u70B9\uFF0C\u4E5F\u7B97\u6570\u3002", "\u5FC3\u7A33\u4E86\uFF0C\u4E8B\u60C5\u5C31\u987A\u4E86\u3002", "\u628A\u4ECA\u5929\u8FC7\u6210\u4E00\u53E3\u70ED\u6C64\u3002", "\u5141\u8BB8\u81EA\u5DF1\u6253\u4E2A\u76F9\uFF0C\u5929\u4E0D\u4F1A\u584C\u3002", "\u91CD\u8981\u7684\uFF0C\u5F80\u5F80\u90FD\u5F88\u5C0F\u3002", "\u4F60\u4E0D\u662F\u673A\u5668\uFF0C\u6162\u6162\u6765\u3002", "\u505A\u5B8C\u7684\uFF0C\u90FD\u7B97\u6570\u3002", "\u5148\u628A\u6700\u8981\u7D27\u7684\u90A3\u4EF6\u505A\u4E86\u3002", "\u7A33\u7A33\u5730\uFF0C\u4E00\u5929\u8FDE\u4E00\u6839\u7EBF\u3002", "\u4ECA\u5929\u53EF\u4EE5\u4F4E\u914D\uFF0C\u4F46\u522B\u505C\u6446\u3002", "\u7559\u4E00\u70B9\u529B\u6C14\u7ED9\u665A\u4E0A\u3002", "\u4E0D\u5B8C\u7F8E\u7684\u4E00\u5929\uFF0C\u4E5F\u503C\u5F97\u8BB0\u4E0B\u6765\u3002", "\u4ECA\u5929\u4E0D\u5DEE\uFF0C\u660E\u5929\u66F4\u597D\u3002", "\u4F60\u5728\u517B\u7684\u662F\u957F\u7EBF\uFF0C\u4E0D\u662F\u4ECA\u5929\u8FD9\u4E00\u683C\u3002", "\u7D2F\u4E86\u5C31\u8EBA\uFF0C\u9192\u4E86\u518D\u8D70\u3002", "\u522B\u50AC\u81EA\u5DF1\uFF0C\u65E5\u5B50\u8FD8\u957F\u3002", "\u4E00\u5C0F\u6B65\uFF0C\u4E5F\u662F\u5411\u524D\u3002", "\u628A\u624B\u673A\u653E\u8FDC\u4E00\u70B9\uFF0C\u628A\u751F\u6D3B\u62FF\u8FD1\u4E00\u70B9\u3002", "\u5B88\u5F97\u4F4F\u5E95\u7EBF\uFF0C\u5C31\u5DF2\u7ECF\u5F88\u597D\u3002", "\u4ECA\u5929\u5148\u7167\u987E\u81EA\u5DF1\uFF0C\u518D\u7167\u987E\u6E05\u5355\u3002", "\u559D\u53E3\u6C34\uFF0C\u6DF1\u547C\u5438\uFF0C\u7136\u540E\u7EE7\u7EED\u3002", "\u4E0D\u7528\u89E3\u91CA\u7ED9\u8C01\u542C\uFF0C\u7167\u81EA\u5DF1\u7684\u6765\u3002", "\u8FC7\u4E00\u5929\uFF0C\u8BB0\u4E00\u5929\uFF0C\u5C31\u5F88\u4E86\u4E0D\u8D77\u3002"];
  function dayQuote(k) {
    const a = k.split("-");
    let n = +a[0] * 372 + +a[1] * 31 + +a[2];
    n = Math.abs(n);
    return QUOTES[n % QUOTES.length];
  }
  var QG = [["tip", "\u6D88\u9664\u63D0\u793A"], ["abi", "\u52A0\u96BE\u5EA6"], ["mot", "\u524A\u52A8\u673A"]];

  // src/engine.ts
  var isMust = (it) => it.k === "core" || it.k === "hard";
  var CORE_MODULE = /^(工作|通勤|睡眠|饮食|基础)$/;
  var SOFT_MODULES = ["\u5065\u8EAB", "\u82F1\u8BED", "\u7EC3\u5B57", "\u526F\u4E1A", "\u8BFB\u4E66", "\u7EDF\u8BA1", "\u81EA\u7531", "\u4E45\u5750\u6253\u65AD", "\u7F13\u51B2"];
  function analyze(input, K) {
    const R = K.rules;
    const F = K.facts;
    const out = [];
    const add = (o) => {
      if (out.length < 6) out.push({ on: true, citeIds: [], ...o });
    };
    if (input.prevSkips.length) {
      const names = input.prevSkips.slice(0, 4).map((x) => x.t).join("\u3001");
      add({
        t: "\u6628\u5929 " + input.prevSkips.length + " \u6761\u6CA1\u843D\u5730",
        w: "\u6628\u5929\u8DF3\u8FC7\uFF1A" + names + (input.prevSkips.length > 4 ? " \u7B49" : "") + "\u3002",
        act: "\u8FDE\u7EED\u8DF3\u8FC7\u7684\u5757\u591A\u534A\u662F\u65F6\u95F4\u6216\u95E8\u69DB\u4E0D\u5BF9\u3002\u5148\u6539\u6700\u5BB9\u6613\u653E\u5F03\u7684\u90A3\u6761\uFF0C\u522B\u9760\u610F\u5FD7\u786C\u625B\u3002",
        fix: null
      });
    }
    const st = {};
    for (const s of input.samples) {
      for (const b of s.blocks) {
        const x = st[b.id] || (st[b.id] = { it: b, n: 0, done: 0, min: 0, skip: 0 });
        x.n++;
        const v = s.st[b.id];
        if (v === "done") x.done++;
        else if (v === "min") x.min++;
        else if (v === "skip") x.skip++;
      }
    }
    const cores = input.plan.filter(isMust);
    if (cores.length > R.coreMax) {
      let low = cores[0];
      let lowRate = 9;
      for (const c of cores) {
        const s = st[c.id];
        const rate = s && s.n ? (s.done + s.min) / s.n : 1;
        if (rate < lowRate) {
          lowRate = rate;
          low = c;
        }
      }
      add({
        t: "\u5FC5\u505A " + cores.length + " \u6761\uFF0C\u8D85\u8FC7 " + R.coreMax + " \u6761\u7684\u4E0A\u9650",
        w: "\u5FC5\u505A\u6392\u592A\u6EE1\u65F6\u4EBA\u4F1A\u81EA\u52A8\u727A\u7272\u6700\u5C0F\u7684\u90A3\u6761\uFF0C\u6700\u540E\u8FDE\u5E95\u76D8\u4E00\u8D77\u4E22\u3002",
        act: "\u628A\u5B8C\u6210\u7387\u6700\u4F4E\u7684\u300C" + low.t + "\u300D\u964D\u6210\u5F39\u6027\uFF0C\u4FDD\u4F4F\u7ED3\u6784\u4E0D\u786C\u625B\u3002",
        fix: { type: "demote", id: low.id }
      });
    }
    for (const id of Object.keys(st)) {
      const s = st[id];
      if (s.n < R.minSample) continue;
      const it = s.it;
      if (CORE_MODULE.test(String(it.m))) continue;
      const soft = SOFT_MODULES.indexOf(String(it.m)) >= 0;
      const sk = s.skip / s.n;
      if (sk >= R.skipRatio && s.n >= 3 && !isMust(it) && soft) {
        add({
          t: "\u300C" + it.t + "\u300D\u5E38\u88AB\u8DF3\u8FC7",
          w: "\u8FD1 " + s.n + " \u5929\u8DF3\u8FC7 " + s.skip + " \u6B21\uFF08" + Math.round(sk * 100) + "%\uFF09\uFF0C" + it.s + " \u8FD9\u5757\u57FA\u672C\u662F\u7A7A\u6392\u3002",
          act: "\u4ECE\u8BA1\u5212\u91CC\u64A4\u6389\uFF0C\u9700\u8981\u65F6\u518D\u4E34\u65F6\u52A0\uFF0C\u5148\u628A\u8FD9\u6BB5\u65F6\u95F4\u817E\u51FA\u6765\u3002",
          fix: { type: "drop", id }
        });
        continue;
      }
      if (sk >= R.skipRatio && isMust(it) && soft) {
        add({
          t: "\u5FC5\u505A\u300C" + it.t + "\u300D\u603B\u8DF3",
          w: "\u8FD1 " + s.n + " \u5929\u91CC\u8DF3\u8FC7 " + s.skip + " \u6B21\uFF08" + Math.round(sk * 100) + "%\uFF09\u3002",
          act: "\u964D\u6210\u5F39\u6027\uFF1A\u8FD9\u6761\u7EE7\u7EED\u7559\u5728\u8868\u91CC\uFF0C\u4F46\u4E0D\u518D\u5360\u5FC5\u505A\u540D\u989D\u3002",
          fix: { type: "demote", id }
        });
        continue;
      }
      if (sk >= R.skipRatio && isMust(it) && !soft) {
        add({
          t: "\u5FC5\u505A\u300C" + it.t + "\u300D\u603B\u8DF3",
          w: "\u8FD1 " + s.n + " \u5929\u91CC\u8DF3\u8FC7 " + s.skip + " \u6B21\uFF08" + Math.round(sk * 100) + "%\uFF09\uFF0C\u4F46\u8FD9\u6761\u4E0D\u80FD\u5220\u3002",
          act: "\u628A\u5F00\u59CB\u65F6\u95F4\u632A\u5230\u5B9E\u9645\u80FD\u5B88\u4F4F\u7684\u65F6\u6BB5\uFF0C\u6216\u628A\u6700\u4F4E\u7EBF\u5199\u5F97\u66F4\u72E0\u4E00\u70B9\u3002",
          fix: null
        });
        continue;
      }
      const mx = s.n - s.skip || 1;
      if (s.done === 0 && s.min >= 2 && s.min / mx >= R.minOnlyRatio) {
        let a = toMin(it.s);
        let b = toMin(it.e);
        if (b < a) b += 1440;
        if (b - a >= 45) {
          add({
            t: "\u300C" + it.t + "\u300D\u53EA\u505A\u5230\u6700\u4F4E",
            w: "\u8FD1 " + s.n + " \u5929\u6709 " + s.min + " \u6B21\u53EA\u5B8C\u6210\u6700\u4F4E\u7EBF\uFF0C\u4E00\u6B21\u4E5F\u6CA1\u505A\u6EE1\u3002",
            act: "\u628A\u65F6\u957F\u780D " + R.retimeStepMin + " \u5206\u949F\uFF0C\u5148\u8BA9\u5B83\u53D8\u6210\u505A\u5F97\u5B8C\u7684\u6837\u5B50\u3002",
            fix: { type: "shrink", id, delta: R.retimeStepMin }
          });
        }
      }
    }
    const sId = input.pw === "wk" ? "n3" : "rn2";
    const sd = st[sId];
    if (input.recordedDays >= 4 && sd && sd.done === 0 && sd.min === 0 && sd.skip >= 2) {
      add({
        t: "\u7761\u89C9\u8FD9\u5757\u8FDE\u7EED\u6CA1\u8BB0\u5F55",
        w: "\u8FD1 " + sd.n + " \u5929\u91CC\u300C" + sd.it.t + "\u300D\u8DF3\u8FC7 " + sd.skip + " \u6B21\uFF0C\u5165\u7761\u65F6\u95F4\u5728\u5F80\u540E\u6ED1\u3002",
        act: "\u628A\u6D17\u6F31\u5757\u63D0\u524D " + R.retimeStepMin + " \u5206\u949F\uFF0C\u5148\u5B88\u4F4F\u5173\u706F\uFF1B\u6210\u4EBA\u6BCF\u665A\u8981 " + F.sleepHoursMin + "\u2013" + F.sleepHoursMax + " \u5C0F\u65F6\u3002",
        fix: { type: "earlier", id: input.pw === "wk" ? "n1" : "rn1", delta: R.retimeStepMin },
        citeIds: ["aasm", "shwjw"]
      });
    }
    let amDone = 0, amAll = 0, pmDone = 0, pmAll = 0;
    for (const s of input.samples) {
      for (const b of s.blocks) {
        const h = toMin(b.s);
        const ok = s.st[b.id] === "done" || s.st[b.id] === "min";
        if (h >= 540 && h < 720) {
          amAll++;
          if (ok) amDone++;
        } else if (h >= 780 && h < 960) {
          pmAll++;
          if (ok) pmDone++;
        }
      }
    }
    const am = amAll ? Math.round(amDone / amAll * 100) : 0;
    const pm = pmAll ? Math.round(pmDone / pmAll * 100) : 0;
    if (am >= 50 && pm && am - pm >= R.afternoonDropPts) {
      add({
        t: "\u5348\u540E\u6BD4\u4E0A\u5348\u6389 " + (am - pm) + " \u4E2A\u70B9",
        w: "\u4E0A\u5348\u5B8C\u6210 " + am + "%\uFF0C13:00\u201316:00 \u53EA\u5269 " + pm + "%\u3002",
        act: "\u5348\u996D\u540E\u8D70 " + F.postLunchWalkMinutes[0] + "\u2013" + F.postLunchWalkMinutes[1] + " \u5206\u949F\u3001\u5348\u4F11\u4E0D\u8D85\u8FC7 " + F.napMinutesMax + " \u5206\u949F\uFF0C\u522B\u7528\u5496\u5561\u786C\u9876\u3002",
        fix: null,
        citeIds: ["shwjw", "who"]
      });
    }
    const longW = input.plan.filter(
      (it) => String(it.m).indexOf("\u5DE5\u4F5C") >= 0 && toMin(it.e) - toMin(it.s) >= R.longBlockMin
    );
    if (longW.length) {
      add({
        t: longW.length + " \u6BB5\u8FDE\u7EED\u5DE5\u4F5C\u8D85\u8FC7 " + R.longBlockMin + " \u5206\u949F",
        w: "\u300C" + longW[0].t + " " + longW[0].s + "\u2013" + longW[0].e + "\u300D\u4E2D\u95F4\u6CA1\u6709\u8D77\u8EAB\u3002",
        act: "\u62C6\u6210 90 \u5206\u949F\u4E00\u6BB5\uFF0C\u6BCF\u6BB5\u540E\u9762\u63D2 5 \u5206\u949F\u8D77\u8EAB\u8D70\u52A8\u3002",
        fix: null,
        citeIds: ["who"]
      });
    }
    const need = F.moderateMinutesPerWeek[0];
    if (input.recordedDays >= 2 && input.gymMinutes < need) {
      const hasGym = input.plan.some((it) => /健身/.test(String(it.m)));
      add({
        t: "\u8FD9 7 \u5929\u6D3B\u52A8\u91CF " + input.gymMinutes + " \u5206\u949F",
        w: "\u6210\u4EBA\u6BCF\u5468\u5EFA\u8BAE " + need + "\u2013" + F.moderateMinutesPerWeek[1] + " \u5206\u949F\u4E2D\u7B49\u5F3A\u5EA6\u6D3B\u52A8\uFF0C\u8FD8\u5DEE " + (need - input.gymMinutes) + " \u5206\u949F\u3002",
        act: hasGym ? "\u628A 19:00 \u7684\u5065\u8EAB\u5404\u5EF6\u957F 10 \u5206\u949F\uFF0C\u5468\u516D\u90A3\u6B21\u8865\u5230 40 \u5206\u949F\u5C31\u80FD\u51D1\u591F\u3002" : "\u8868\u91CC\u5DF2\u7ECF\u6CA1\u6709\u5065\u8EAB\u5757\u4E86\uFF1A\u665A\u996D\u540E\u52A0\u4E00\u6B21 20 \u5206\u949F\u5FEB\u8D70\uFF0C\u5148\u628A 150 \u5206\u949F\u6512\u56DE\u6765\u3002",
        fix: null,
        citeIds: ["who"]
      });
    }
    return out;
  }
  function applyFixes(edit2, plan, fixes, step = 15) {
    const next = { ...edit2 };
    let applied = 0;
    for (const f of fixes) {
      const cur = next[f.id] || {};
      const base2 = plan.find((x) => x.id === f.id);
      if (!base2 && !cur.s) continue;
      if (f.type === "drop") {
        next[f.id] = { ...cur, del: 1 };
      } else if (f.type === "demote") {
        next[f.id] = { ...cur, k: "flex" };
      } else if (f.type === "shrink") {
        const s = toMin(cur.s || base2.s);
        const en = toMin(cur.e || base2.e);
        next[f.id] = { ...cur, s: hm(s), e: hm(Math.max(s + 15, en - (f.delta || step))) };
      } else if (f.type === "earlier") {
        const s = toMin(cur.s || base2.s);
        const en = toMin(cur.e || base2.e);
        next[f.id] = { ...cur, s: hm(s - (f.delta || step)), e: hm(en - (f.delta || step)) };
      } else {
        continue;
      }
      applied++;
    }
    return { edit: next, applied };
  }

  // src/pwa.ts
  (function() {
    var bar = document.getElementById("installbar"), go = document.getElementById("ibgo"), msg = document.getElementById("ibmsg"), close = document.getElementById("ibx"), KEY = "dd_install_tip_v1", ASK = "dd_install_ask_v1", deferred = null;
    var imk = document.getElementById("imk"), imkD = document.getElementById("imk-d"), imkS = document.getElementById("imk-s"), imkGo = document.getElementById("imk-go"), imkNo = document.getElementById("imk-no");
    ["gesturestart", "gesturechange", "gestureend"].forEach(function(n) {
      document.addEventListener(n, function(e) {
        e.preventDefault();
      }, { passive: false });
    });
    document.addEventListener("touchstart", function(e) {
      if (e.touches && e.touches.length > 1) e.preventDefault();
    }, { passive: false });
    document.addEventListener("touchmove", function(e) {
      if (e.touches && e.touches.length > 1) e.preventDefault();
    }, { passive: false });
    document.addEventListener("dblclick", function(e) {
      e.preventDefault();
    }, { passive: false });
    function isStandalone() {
      return window.matchMedia && window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
    }
    function hide() {
      bar.classList.remove("on");
    }
    function show() {
      if (!isStandalone()) bar.classList.add("on");
    }
    function plat() {
      var ua = navigator.userAgent || "";
      var ios2 = /iphone|ipad|ipod/i.test(ua) || navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
      var andr = /android/i.test(ua);
      var inapp = /micromessenger|weixin|qq\//i.test(ua);
      var saf = /safari/i.test(ua) && !/chrome|crios|fxios|edgios|android/i.test(ua);
      if (inapp) return "inapp";
      if (ios2) return saf ? "ios" : "ios-other";
      if (andr) return "android";
      return "desktop";
    }
    function firstRun() {
      try {
        return localStorage.getItem(ASK) !== "1";
      } catch (e) {
        return true;
      }
    }
    function markAsked() {
      try {
        localStorage.setItem(ASK, "1");
      } catch (e) {
      }
    }
    function closeAsk() {
      if (imk) imk.classList.remove("on");
    }
    function openAsk() {
      if (!imk || isStandalone() || !firstRun()) return;
      var mode = plat(), txt = "", btn = "\u88C5\u5230\u4E3B\u5C4F";
      imkS.classList.remove("on");
      if (mode === "android") {
        txt = "\u684C\u9762\u4F1A\u591A\u4E00\u4E2A\u72EC\u7ACB\u56FE\u6807\uFF0C\u70B9\u5F00\u5C31\u662F\u5168\u5C4F\uFF0C\u6CA1\u6709\u6D4F\u89C8\u5668\u680F\uFF0C\u65AD\u7F51\u4E5F\u80FD\u7528\u3002\u6570\u636E\u4ECD\u5728\u540C\u4E00\u4E2A\u6D4F\u89C8\u5668\u91CC\uFF0C\u4E0D\u4F1A\u91CD\u590D\u4E5F\u4E0D\u4F1A\u4E22\u3002";
        if (!deferred) {
          imkS.innerHTML = "\u7CFB\u7EDF\u6CA1\u7ED9\u4E00\u952E\u5B89\u88C5\u6846\u65F6\uFF0C\u624B\u52A8\u52A0\u4E5F\u884C\uFF1A\u6D4F\u89C8\u5668\u53F3\u4E0A\u89D2\u300C\u22EE\u300D\u2192\u300C\u6DFB\u52A0\u5230\u4E3B\u5C4F\u5E55\u300D\u3002";
          imkS.classList.add("on");
          btn = "\u624B\u52A8\u65B9\u6CD5";
        }
      } else if (mode === "desktop") {
        txt = "\u88C5\u6210\u684C\u9762\u5E94\u7528\uFF1A\u72EC\u7ACB\u7A97\u53E3\u3001\u72EC\u7ACB\u56FE\u6807\uFF0C\u4E0D\u7528\u6BCF\u6B21\u5F00\u6D4F\u89C8\u5668\u3002";
        if (!deferred) {
          imkS.innerHTML = "\u70B9\u5730\u5740\u680F\u53F3\u4FA7\u7684\u5B89\u88C5\u56FE\u6807\uFF0C\u6216\u5728\u6D4F\u89C8\u5668\u83DC\u5355\u91CC\u9009\u300C\u5B89\u88C5 / \u5B89\u88C5\u6B64\u5E94\u7528\u300D\u3002";
          imkS.classList.add("on");
          btn = "\u624B\u52A8\u65B9\u6CD5";
        }
      } else if (mode === "ios") {
        txt = "iPhone \u4E0D\u5141\u8BB8\u7F51\u9875\u81EA\u5DF1\u5F80\u684C\u9762\u653E\u56FE\u6807\uFF0C\u9700\u8981\u4F60\u624B\u52A8\u70B9\u4E09\u4E0B\uFF1B\u52A0\u5B8C\u4E4B\u540E\u5C31\u662F\u72EC\u7ACB App\uFF0C\u4E0D\u518D\u6709\u6D4F\u89C8\u5668\u680F\u3002";
        imkS.innerHTML = "\u2460 \u70B9\u5C4F\u5E55\u5E95\u90E8\u4E2D\u95F4\u7684\u300C\u5206\u4EAB\u300D\u6309\u94AE\uFF08\u65B9\u6846\u52A0\u5411\u4E0A\u7BAD\u5934\uFF09<br>\u2461 \u5F80\u4E0B\u6ED1\uFF0C\u9009\u300C\u6DFB\u52A0\u5230\u4E3B\u5C4F\u5E55\u300D<br>\u2462 \u53F3\u4E0A\u89D2\u70B9\u300C\u6DFB\u52A0\u300D";
        imkS.classList.add("on");
        btn = "\u660E\u767D\u4E86";
      } else if (mode === "ios-other") {
        txt = "iOS \u4E0A\u53EA\u6709 Safari \u80FD\u52A0\u5230\u4E3B\u5C4F\u3002\u8BF7\u70B9\u53F3\u4E0A\u89D2\u300C\u2026\u300D\u2192\u300C\u5728 Safari \u4E2D\u6253\u5F00\u300D\uFF0C\u518D\u6309\u63D0\u793A\u6DFB\u52A0\u3002";
        btn = "\u77E5\u9053\u4E86";
      } else {
        txt = "\u5FAE\u4FE1 / QQ \u91CC\u4E0D\u80FD\u52A0\u5230\u4E3B\u5C4F\u3002\u8BF7\u70B9\u53F3\u4E0A\u89D2\u300C\u2026\u300D\u2192\u300C\u5728\u6D4F\u89C8\u5668\u6253\u5F00\u300D\uFF0C\u518D\u7528\u6D4F\u89C8\u5668\u6DFB\u52A0\u3002";
        btn = "\u77E5\u9053\u4E86";
      }
      imkD.textContent = txt;
      imkGo.textContent = btn;
      imkGo.dataset.mode = mode;
      imk.classList.add("on");
    }
    if (imkGo) imkGo.onclick = function() {
      var mode = imkGo.dataset.mode;
      if (deferred && (mode === "android" || mode === "desktop")) {
        var p = deferred;
        deferred = null;
        markAsked();
        closeAsk();
        try {
          p.prompt();
        } catch (e) {
        }
        return;
      }
      markAsked();
      closeAsk();
    };
    if (imkNo) imkNo.onclick = function() {
      markAsked();
      closeAsk();
    };
    if (imk) imk.addEventListener("click", function(e) {
      if (e.target === imk) {
        markAsked();
        closeAsk();
      }
    });
    document.addEventListener("keydown", function(e) {
      if (e.key === "Escape") closeAsk();
    });
    if (close) close.onclick = function() {
      try {
        localStorage.setItem(KEY, "1");
      } catch (e) {
      }
      hide();
    };
    if (go) go.onclick = function() {
      if (!deferred) return;
      deferred.prompt();
      deferred.userChoice.then(function() {
        deferred = null;
        hide();
      });
    };
    window.addEventListener("beforeinstallprompt", function(e) {
      e.preventDefault();
      deferred = e;
      try {
        if (localStorage.getItem(ASK) !== "1") return;
      } catch (err) {
      }
      try {
        if (localStorage.getItem(KEY) === "1") return;
      } catch (err) {
      }
      msg.textContent = "\u4E00\u952E\u5B89\u88C5\uFF0C\u56FE\u6807\u843D\u5230\u684C\u9762\uFF0C\u65AD\u7F51\u4E5F\u80FD\u6253\u5F00\u3002";
      go.style.display = "";
      show();
    });
    window.addEventListener("appinstalled", function() {
      try {
        localStorage.setItem(KEY, "1");
      } catch (e) {
      }
      markAsked();
      closeAsk();
      hide();
    });
    var ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    var safari = /^((?!chrome|android|crios|fxios).)*safari/i.test(navigator.userAgent);
    if (ios && safari && !isStandalone()) {
      try {
        if (localStorage.getItem(KEY) !== "1" && localStorage.getItem(ASK) === "1") {
          msg.textContent = "\u70B9\u5E95\u90E8\u300C\u5206\u4EAB\u300D\u2192\u300C\u6DFB\u52A0\u5230\u4E3B\u5C4F\u5E55\u300D\uFF0C\u5C31\u6709\u72EC\u7ACB\u56FE\u6807\u4E86\u3002";
          go.style.display = "none";
          show();
        }
      } catch (e) {
      }
    }
    var introEl = document.getElementById("intro");
    if (introEl) introEl.addEventListener("click", function() {
      setTimeout(openAsk, 520);
    });
    if ("serviceWorker" in navigator) {
      window.addEventListener("load", function() {
        navigator.serviceWorker.register("./sw.js").catch(function() {
        });
      });
    }
  })();

  // src/app.ts
  var D = document;
  var S = "lc_life_v1";
  var $ = (id) => D.getElementById(id);
  var esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  var NOW = () => {
    const d = /* @__PURE__ */ new Date();
    return d.getHours() * 60 + d.getMinutes();
  };
  var today = () => keyOf(/* @__PURE__ */ new Date());
  var isRest = (d) => d.getDay() === 0 || d.getDay() === 6;
  var state = load();
  var view = { date: today() };
  var tab = "today";
  var pw = "wk";
  var nsel = [0, 1, 2, 3, 4, 5, 6];
  var ntag = "";
  var wxd = null;
  var wxFail = false;
  var edit = null;
  function load() {
    try {
      const o = JSON.parse(localStorage.getItem(S) || "null");
      if (o && typeof o === "object" && !Array.isArray(o))
        return { days: o.days || {}, min: o.min || {}, diet: o.diet || {}, planEdit: { wk: o.planEdit && o.planEdit.wk || {}, rest: o.planEdit && o.planEdit.rest || {} }, tasks: o.tasks || [], notes: o.notes || {}, anni: o.anni || [], quit: o.quit || [] };
    } catch (e) {
    }
    return { days: {}, min: {}, diet: {}, planEdit: { wk: {}, rest: {} }, tasks: [], notes: {}, anni: [], quit: [] };
  }
  var save = () => {
    try {
      localStorage.setItem(S, JSON.stringify(state));
    } catch (e) {
      toast("\u5B58\u4E0D\u4E0B\u4E86\uFF0C\u5148\u5907\u4EFD\u4E00\u4E0B\u3002");
    }
  };
  var tt = null;
  function toast(m) {
    const t = $("toast");
    t.innerHTML = m;
    t.classList.add("on");
    clearTimeout(tt);
    tt = setTimeout(() => t.classList.remove("on"), 2600);
  }
  var base = (w) => w === "rest" ? RS : WK;
  var pwOf = (d) => isRest(d) ? "rest" : "wk";
  var live = (it, d) => !it.only || it.only.indexOf(d.getDay()) >= 0;
  var must = (it) => it.k === "core" || it.k === "hard";
  function build(w) {
    const ed = state.planEdit[w] || {};
    return base(w).map((it) => {
      const o = ed[it.id];
      return !o ? Object.assign({}, it) : o.del ? Object.assign({}, it, { del: 1 }) : Object.assign({}, it, { s: o.s || it.s, e: o.e || it.e, t: o.t || it.t, k: o.k || it.k, m: o.m || it.m, ed: 1 });
    }).filter((x) => !x.del).sort((a, b) => toMin(a.s) - toMin(b.s));
  }
  function planFor(d) {
    const l = build(pwOf(d)), w = d.getDay();
    state.tasks.forEach((t) => {
      if (t.on === false || t.days && t.days.length && t.days.indexOf(w) < 0) return;
      l.push({ id: t.id, s: t.s, e: t.e, t: t.t, k: t.k || "flex", m: t.m || "\u81EA\u5B9A\u4E49", min: t.min || "\u2014", cu: 1 });
    });
    return l.sort((a, b) => toMin(a.s) - toMin(b.s));
  }
  var rec = (k) => state.days[k] || (state.days[k] = {});
  var recOf = (k) => state.days[k] || {};
  var getMin = (it) => state.min[it.id] || it.min || "\u2014";
  function calc(k) {
    const d = parseKey(k), s = recOf(k).st || {};
    let mt = 0, md = 0, ft = 0, fo = 0;
    planFor(d).forEach((it) => {
      if (!live(it, d)) return;
      const ok = s[it.id] === "done" || s[it.id] === "min";
      if (must(it)) {
        mt++;
        if (ok) md++;
      } else {
        ft++;
        if (ok) fo++;
      }
    });
    return { mt, md, ft, fo };
  }
  function setSt(id, s, note) {
    const r = rec(view.date);
    r.st = r.st || {};
    const cur = r.st[id];
    if (cur === s) {
      delete r.st[id];
      if (r.nt) delete r.nt[id];
    } else if (s) {
      r.st[id] = s;
      if (note !== void 0) {
        r.nt = r.nt || {};
        if (note) r.nt[id] = note;
      }
    }
    save();
    render();
  }
  function findFree(from, dur) {
    const d = parseKey(view.date), l = planFor(d).filter((it) => live(it, d));
    for (let m = Math.max(0, from); m <= 1440 - dur; m += 5) {
      if (!l.some((it) => {
        let a = toMin(it.s), b = toMin(it.e);
        if (b < a) b += 1440;
        return m < b && a < m + dur;
      })) return m;
    }
    return null;
  }
  function renderHead() {
    const d = parseKey(view.date);
    $("dl").textContent = (view.date === today() ? "\u4ECA\u5929 \xB7 " : "") + (d.getMonth() + 1) + "\u6708" + d.getDate() + "\u65E5 " + DAY[d.getDay()];
    [...D.querySelectorAll("#nav button")].forEach((b) => b.classList.toggle("on", b.dataset.v === tab));
    ["today", "plan", "note", "diet", "review", "more"].forEach((k) => $("v-" + k).hidden = k !== tab);
  }
  function render() {
    renderHead();
    if (tab === "today") renderToday();
    else if (tab === "plan") renderPlan();
    else if (tab === "note") renderNote();
    else if (tab === "diet") renderDiet();
    else if (tab === "review") renderReview();
    else renderMore();
  }
  function ringSvg() {
    const d = parseKey(view.date), l = planFor(d), st = recOf(view.date).st || {};
    let liq = "", ticks = "", done = 0, tot = 0;
    const pt = (deg, r) => [100 + r * Math.cos(deg * Math.PI / 180), 100 + r * Math.sin(deg * Math.PI / 180)];
    const arc = (a, b, r) => {
      const p1 = pt(a, r), p2 = pt(b, r);
      return "M" + p1[0].toFixed(1) + " " + p1[1].toFixed(1) + " A" + r + " " + r + " 0 0 1 " + p2[0].toFixed(1) + " " + p2[1].toFixed(1);
    };
    const pour = ringSvg.once ? "" : " pour";
    ringSvg.once = 1;
    for (let h = 0; h < 24; h++) {
      const a = h * 15 - 90, maj = h % 6 === 0, r1 = maj ? 64.2 : 66.8, p1 = pt(a, r1), p2 = pt(a, 70.2);
      ticks += '<line class="tick" x1="' + p1[0].toFixed(1) + '" y1="' + p1[1].toFixed(1) + '" x2="' + p2[0].toFixed(1) + '" y2="' + p2[1].toFixed(1) + '" stroke="' + (maj ? "rgba(120,95,64,.52)" : "rgba(120,95,64,.24)") + '" stroke-width="' + (maj ? 1.5 : 0.9) + '"/>';
    }
    const segs = [];
    l.forEach((it) => {
      if (!live(it, d)) return;
      let s = toMin(it.s), e = toMin(it.e);
      if (e <= s) e = s + 10;
      if (e - s < 5) e = s + 5;
      tot++;
      const v = st[it.id];
      if (v === "done" || v === "min") done++;
      (e > 1440 ? [[s, 1440], [0, e - 1440]] : [[s, e]]).forEach((x) => {
        if (x[1] - x[0] < 1) return;
        segs.push({ a1: x[0] / 1440 * 360 - 90, a2: x[1] / 1440 * 360 - 90, v: v || "" });
      });
    });
    segs.sort((a, b) => a.a1 - b.a1);
    segs.forEach((g) => {
      if (g.v === "done" || g.v === "min") return;
      liq += '<path class="lq' + pour + ' empty" pathLength="100" d="' + arc(g.a1, g.a2, 80) + '" fill="none" stroke="#efdfc4" stroke-width="10.5" stroke-linecap="butt" opacity=".9"/>';
    });
    const runs = [];
    segs.forEach((g) => {
      if (g.v !== "done" && g.v !== "min") return;
      const last = runs[runs.length - 1];
      if (last && last.v === g.v && g.a1 - last.a2 < 0.6) last.a2 = g.a2;
      else runs.push({ a1: g.a1, a2: g.a2, v: g.v });
    });
    runs.forEach((r) => {
      const d02 = arc(r.a1, r.a2, 80), col = r.v === "done" ? "url(#gd)" : "url(#gm)";
      liq += '<path class="lq' + pour + '" pathLength="100" d="' + d02 + '" fill="none" stroke="' + col + '" stroke-width="13" stroke-linecap="round"/>';
      liq += '<path d="' + arc(r.a1, r.a2, 85.8) + '" fill="none" stroke="#ffffff" stroke-width="1.7" stroke-linecap="butt" opacity=".42"/>';
      liq += '<path d="' + arc(r.a1, r.a2, 74.2) + '" fill="none" stroke="' + (r.v === "done" ? "#33513f" : "#8a5714") + '" stroke-width="1.6" stroke-linecap="butt" opacity=".3"/>';
    });
    const pct = tot ? Math.round(done / tot * 100) : 0;
    return '<defs><linearGradient id="gl" x1="0" y1="0" x2=".22" y2="1"><stop offset="0" stop-color="#fffefb"/><stop offset=".34" stop-color="#fef8ec"/><stop offset=".68" stop-color="#f0dfc6"/><stop offset="1" stop-color="#dcc6a3"/></linearGradient><linearGradient id="gs" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#ffffff" stop-opacity="0"/><stop offset=".5" stop-color="#ffffff" stop-opacity=".8"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></linearGradient><linearGradient id="gd" x1="0" y1="0" x2=".9" y2="1"><stop offset="0" stop-color="#b4e6cb"/><stop offset=".34" stop-color="#7cba98"/><stop offset=".68" stop-color="#4b8165"/><stop offset="1" stop-color="#335b47"/></linearGradient><linearGradient id="gm" x1="0" y1="0" x2=".9" y2="1"><stop offset="0" stop-color="#fdeccb"/><stop offset=".38" stop-color="#f2bf77"/><stop offset=".72" stop-color="#dc933f"/><stop offset="1" stop-color="#b9711f"/></linearGradient></defs><circle cx="100" cy="100" r="80" fill="none" stroke="#b89b74" stroke-width="23" opacity=".2"/><circle cx="100" cy="100" r="80" fill="none" stroke="url(#gl)" stroke-width="19" opacity=".98"/><circle cx="100" cy="100" r="89.7" fill="none" stroke="#9d8464" stroke-width="2" opacity=".34"/><circle cx="100" cy="100" r="70.3" fill="none" stroke="#9d8464" stroke-width="1.6" opacity=".3"/><circle cx="100" cy="100" r="76.2" fill="none" stroke="#ffffff" stroke-width="2.4" opacity=".5"/>' + ticks + liq + '<path d="' + arc(-174, -106, 84.4) + '" fill="none" stroke="#ffffff" stroke-width="3.4" stroke-linecap="round" opacity=".85"/><path d="' + arc(-101, -86, 84.4) + '" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity=".45"/><path d="' + arc(44, 88, 75.6) + '" fill="none" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round" opacity=".26"/><path d="' + arc(52, 132, 80) + '" fill="none" stroke="url(#gs)" stroke-width="13" opacity=".18"/><text x="100" y="95" text-anchor="middle" font-size="28" font-weight="700" fill="#33513f" font-family="Noto Serif SC,serif">' + pct + '%</text><text x="100" y="115" text-anchor="middle" font-size="10" letter-spacing="1.5" fill="#7f7a6e">\u4ECA\u5929\u5B8C\u6210</text>';
  }
  function renderToday() {
    const c = calc(view.date), d = parseKey(view.date), r = recOf(view.date), q = dayQuote(view.date);
    $("sm").textContent = c.md + " / " + c.mt;
    $("sf").textContent = c.fo + " / " + c.ft;
    $("bm").style.width = (c.mt ? c.md / c.mt * 100 : 0) + "%";
    $("bf").style.width = (c.ft ? c.fo / c.ft * 100 : 0) + "%";
    $("hn").textContent = view.date !== today() ? "\u770B\u7684\u662F\u522B\u7684\u65E5\u5B50\uFF0C\u6253\u5361\u4F1A\u5B58\u5230\u90A3\u5929\u3002" : r.freeze ? "\u5D29\u6E83\u65E5\uFF1A\u5F39\u6027\u9879\u6309\u6700\u4F4E\u7EBF\u7B97\u5C31\u591F\uFF0C\u6838\u5FC3\u7167\u5E38\u3002" : c.mt && c.md >= c.mt ? "\u6838\u5FC3\u5E95\u7EBF\u5168\u5B88\u4F4F\u4E86\uFF0C\u5269\u4E0B\u7684\u65F6\u95F4\u7559\u7ED9\u81EA\u5DF1\u3002" : "\u6838\u5FC3\u8FD8\u5DEE " + (c.mt - c.md) + " \u9879\uFF0C\u6309\u987A\u5E8F\u6765\uFF0C\u505A\u5B8C\u4E00\u9879\u5212\u4E00\u9879\u3002";
    $("wx").innerHTML = '<div class="hero-kicker"><span class="hero-dot"></span><span>' + (d.getMonth() + 1) + "\u6708" + d.getDate() + "\u65E5 \xB7 " + DAY[d.getDay()] + '</span><span class="hero-weather">' + (wxd ? esc(wxd.city) + " \xB7 " + esc(wxd.desc) + " " + wxd.t + "\u2103" : wxFail ? "\u5929\u6C14\u6682\u4E0D\u53EF\u7528" : "\u5929\u6C14\u52A0\u8F7D\u4E2D") + '</span></div><h2><span>\u628A\u4ECA\u5929\uFF0C</span><br><em>\u8FC7\u6210\u559C\u6B22\u7684\u6837\u5B50\u3002</em></h2><p class="hero-desc">\u4E0D\u5FC5\u628A\u6240\u6709\u4E8B\u90FD\u505A\u5B8C\uFF0C\u5148\u5B88\u4F4F\u6700\u91CD\u8981\u7684\u90A3\u51E0\u4EF6\u3002</p><p class="hero-quote">\u300C' + esc(q) + '\u300D</p><div class="hero-meta"><span class="hero-page">NO. ' + pad(d.getMonth() + 1) + pad(d.getDate()) + "</span><span>\u5446\u5446\u751F\u6D3B\u624B\u5E10 \xB7 \u6BCF\u65E5\u4E00\u9875</span></div>";
    const hq = $("hnote");
    if (hq) hq.textContent = q;
    const list = planFor(d), st = r.st || {}, nb = r.nt || {};
    $("tl").innerHTML = list.map((it) => {
      const ak = it.k || "flex", ok = live(it, d), v = st[it.id] || "";
      return '<div class="it' + (ok ? "" : " off") + '"><div class="tt">' + it.s + "<br>" + (it.e !== it.s ? it.e : "") + '</div><div class="ii"><div class="row" style="gap:6px"><b data-a="edit" data-id="' + it.id + '">' + esc(it.t) + '</b><span class="tag t-' + ak + '">' + (KIND[ak] || KIND.flex) + '</span></div><div class="sub">' + esc(it.m) + (ok ? "" : " \xB7 \u4ECA\u5929\u4E0D\u6392") + (nb[it.id] ? " \xB7 " + esc(nb[it.id]) : "") + " \xB7 \u6700\u4F4E\uFF1A" + esc(getMin(it)) + '</div></div><div class="sg">' + ["done", "min", "skip"].map((x, i) => '<button type="button" data-a="st" data-id="' + it.id + '" data-v="' + x + '" class="' + (v === x ? ["c", "h", "x"][i] : "") + '">' + ["\u2713", "\u25D0", "\u2715"][i] + "</button>").join("") + "</div></div>";
    }).join("");
    const ag = list.filter((it) => live(it, d));
    $("rt").textContent = "\u5DF2\u8BB0 " + ag.filter((it) => st[it.id] === "done" || st[it.id] === "min").length + " / " + ag.length;
    $("ring").innerHTML = ringSvg();
  }
  function setFreeze(onoff) {
    const r = rec(view.date), d = parseKey(view.date);
    if (onoff) {
      r.freeze = 1;
      r.st = r.st || {};
      planFor(d).forEach((it) => {
        if (must(it) || !live(it, d) || r.st[it.id]) return;
        r.st[it.id] = "min";
      });
    } else r.freeze = 0;
    save();
    render();
  }
  var KN_KEY = "lc_kn_v2";
  var KN_BUILTIN = {
    version: "\u5185\u7F6E",
    updated: "",
    sources: [],
    facts: { sleepHoursMin: 7, sleepHoursMax: 9, weekendShiftMaxMin: 60, napMinutesMax: 30, moderateMinutesPerWeek: [150, 300], strengthDaysPerWeek: 2, sedentaryBreakMinutes: 60, postLunchWalkMinutes: [10, 20] },
    rules: { coreMax: 14, skipRatio: 0.5, minOnlyRatio: 0.6, afternoonDropPts: 20, longBlockMin: 90, breakMin: 10, minSample: 2, retimeStepMin: 15 }
  };
  var KN = (() => {
    try {
      const c = JSON.parse(localStorage.getItem(KN_KEY) || "null");
      if (c && c.facts && c.rules) return c;
    } catch (e) {
    }
    return KN_BUILTIN;
  })();
  var AI = { list: [], days: 0 };
  var knSave = (k) => {
    try {
      localStorage.setItem(KN_KEY, JSON.stringify(k));
    } catch (e) {
    }
  };
  var knSrc = (id) => KN.sources.find((x) => x.id === id) || null;
  var citeOf = (ids) => ids.map(knSrc).filter(Boolean).map((s) => ({ n: s.name, u: s.url }));
  setTimeout(() => {
    if (KN.version === "\u5185\u7F6E") knPull().then(() => {
      if (tab === "plan") renderAI();
    }).catch(() => {
    });
  }, 0);
  function knPull() {
    return fetch("./knowledge.json?t=" + Date.now(), { cache: "no-store" }).then((r) => r.ok ? r.json() : Promise.reject()).then((k) => {
      if (!k || !k.facts || !k.rules) throw 0;
      KN = k;
      knSave(k);
      return k;
    });
  }
  function gymWeek() {
    const t0 = parseKey(today());
    let m = 0;
    for (let i = 1; i <= 7; i++) {
      const dt = new Date(t0.getTime() - i * 864e5), s0 = recOf(keyOf(dt)).st || {};
      planFor(dt).forEach((it) => {
        if (!live(it, dt)) return;
        const ok = s0[it.id] === "done" || s0[it.id] === "min";
        if (ok && String(it.m || "").indexOf("\u5065\u8EAB") >= 0) {
          let a = toMin(it.s), b = toMin(it.e);
          if (b < a) b += 1440;
          m += Math.max(0, b - a);
        }
      });
    }
    return m;
  }
  function aiInput() {
    const t0 = parseKey(today());
    const samples = [];
    for (let i = 1; i <= 7; i++) {
      const dt = new Date(t0.getTime() - i * 864e5);
      if (pwOf(dt) !== pw) continue;
      const blocks = planFor(dt).filter((it) => live(it, dt));
      if (!blocks.length) continue;
      const key = keyOf(dt);
      samples.push({ key, blocks, st: recOf(key).st || {} });
    }
    const yk = keyOf(new Date(t0.getTime() - 864e5));
    const yd = parseKey(yk);
    const yst = recOf(yk).st || {};
    return {
      pw,
      prevSkips: planFor(yd).filter((it) => live(it, yd) && yst[it.id] === "skip"),
      samples,
      plan: build(pw),
      gymMinutes: gymWeek(),
      recordedDays: samples.filter((s) => Object.keys(s.st).length > 0).length
    };
  }
  function renderAI() {
    if (tab !== "plan" || !$("aicard")) return;
    if (KN.version === "\u5185\u7F6E" && !AI.tried) {
      AI.tried = 1;
      knPull().then(() => {
        if (tab === "plan") renderAI();
      }).catch(() => {
      });
    }
    const inp = aiInput();
    AI.days = inp.recordedDays;
    const ds = inp.samples;
    AI.list = analyze(inp, KN);
    $("aisrc").textContent = KN.version === "\u5185\u7F6E" ? "\u5185\u7F6E\u89C4\u5219" : "\u77E5\u8BC6\u5E93 " + KN.version;
    $("aisrc").classList.toggle("warn", KN.version === "\u5185\u7F6E");
    $("aibase").innerHTML = AI.days >= 2 ? "\u5DF2\u8BFB" + (pw === "wk" ? "\u5DE5\u4F5C\u65E5" : "\u4F11\u606F\u65E5") + "\u8FD1 " + ds.length + " \u5929\u91CC\u7684 " + AI.days + " \u5929\u8BB0\u5F55\uFF08" + (parseKey(ds[ds.length - 1].key).getMonth() + 1) + "." + parseKey(ds[ds.length - 1].key).getDate() + " \u2013 " + (parseKey(ds[0].key).getMonth() + 1) + "." + parseKey(ds[0].key).getDate() + "\uFF09" + (KN.updated ? " \xB7 \u77E5\u8BC6\u5305 " + KN.updated : "") : "\u8FD8\u4E0D\u80FD\u7ED9\u5EFA\u8BAE\uFF1A\u8FD9\u51E0\u5929\u7684\u8BB0\u5F55\u592A\u5C11\u3002\u5148\u6309\u6700\u4F4E\u7EBF\u6253\u5361 2 \u5929\u4EE5\u4E0A\uFF0C\u6211\u518D\u6309\u4F60\u7684\u5B9E\u9645\u4F5C\u606F\u8C03\u6574\u8BA1\u5212\u3002";
    $("aifind").innerHTML = AI.list.length ? AI.list.map((f, i) => {
      const cs = citeOf(f.citeIds);
      return '<label class="ai-item' + (f.on ? "" : " off") + '"><input type="checkbox" data-a="aitog" data-i="' + i + '"' + (f.on ? " checked" : "") + (f.fix ? "" : " disabled") + '><div class="ai-body"><div class="ai-t">' + esc(f.t) + '</div><div class="ai-w">' + esc(f.w) + '</div><div class="ai-do">' + esc(f.act) + "</div>" + (cs.length ? '<a class="ai-cite" href="' + cs[0].u + '" target="_blank" rel="noopener">\u4F9D\u636E\uFF1A' + esc(cs[0].n) + "</a>" : "") + "</div></label>";
    }).join("") : '<div class="ai-empty">\u8FD9\u51E0\u5929\u8282\u594F\u633A\u7A33\uFF0C\u6682\u65F6\u4E0D\u7528\u52A8\u8BA1\u5212\u3002\u60F3\u518D\u786E\u8BA4\u4E00\u6B21\uFF0C\u70B9\u300C\u91CD\u65B0\u5206\u6790\u300D\u3002</div>';
  }
  function aiApply() {
    if (!AI.list.length) return toast("\u8FD8\u6CA1\u6709\u53EF\u6267\u884C\u7684\u5EFA\u8BAE");
    const picked = [...D.querySelectorAll("#aifind input[type=checkbox]")].filter((b) => b.checked && !b.disabled).map((b) => AI.list[+b.dataset.i]).filter((f) => f && f.fix).map((f) => f.fix);
    if (!picked.length) return toast("\u5148\u52FE\u9009\u5E26\u6539\u52A8\u7684\u5EFA\u8BAE");
    const r = applyFixes(state.planEdit[pw] || {}, base(pw), picked, KN.rules.retimeStepMin);
    if (!r.applied) return toast("\u52FE\u9009\u7684\u5EFA\u8BAE\u90FD\u4E0D\u7528\u6539\u8BA1\u5212");
    state.planEdit[pw] = r.edit;
    save();
    render();
    toast("\u5DF2\u6309\u5EFA\u8BAE\u6539\u4E86 " + r.applied + " \u5904\uFF0C\u660E\u5929\u6309\u65B0\u8868\u8D70");
  }
  function renderPlan() {
    const p = state.planEdit[pw] || {}, list = build(pw);
    $("pst").textContent = list.length + " \u5757";
    [...D.querySelectorAll("[data-a=which]")].forEach((b) => b.classList.toggle("on", b.dataset.v === pw));
    const tips = [], core = list.filter(must).length;
    let mins = 0;
    list.forEach((it) => {
      let s = toMin(it.s), e = toMin(it.e);
      if (e < s) e += 1440;
      if (String(it.m || "").indexOf("\u7761\u7720") >= 0 && e >= 1440) return;
      mins += Math.max(0, e - s);
    });
    if (core >= 18) tips.push("\u5FC5\u505A " + core + " \u6761\uFF0C\u8D85\u8FC7 18 \u6761\u57FA\u672C\u5B88\u4E0D\u4F4F");
    if (mins > 1020) tips.push("\u5168\u5929\u6392\u4E86 " + (mins / 60).toFixed(1) + " \u5C0F\u65F6\uFF0C\u51E0\u4E4E\u6CA1\u7559\u767D");
    $("ptip").textContent = tips.length ? tips.join("\uFF1B") : "\u7ED3\u6784\u8FD8\u884C\uFF1A\u5FC5\u505A " + core + " \u6761\uFF0C\u5168\u5929 " + (mins / 60).toFixed(1) + " \u5C0F\u65F6\u3002";
    $("pl").innerHTML = list.map((it) => {
      const ak = it.k || "flex", wk = it.only ? '<span class="tag">' + (it.only.indexOf(1) >= 0 ? "\u5468\u4E00 / \u4E09 / \u4E94" : "\u5468\u4E8C / \u56DB") + "</span>" : "";
      return '<div class="it"><div class="tt">' + it.s + "<br>" + (it.e !== it.s ? it.e : "") + '</div><div class="ii"><div class="row" style="gap:6px"><b>' + esc(it.t) + '</b><span class="tag t-' + ak + '">' + (KIND[ak] || KIND.flex) + "</span>" + wk + (it.ed ? '<span class="tag">\u5DF2\u6539</span>' : "") + '</div><div class="sub">' + esc(it.m) + " \xB7 \u6700\u4F4E\uFF1A" + esc(getMin(it)) + '</div></div><div class="row" style="gap:4px"><button class="btn sm" data-a="pedit" data-id="' + it.id + '">\u6539</button><button class="btn sm" data-a="' + (it.ed ? "preset" : "pmin") + '" data-id="' + it.id + '">' + (it.ed ? "\u8FD8\u539F" : "\u6700\u4F4E\u7EBF") + "</button></div></div>";
    }).join("") + (() => {
      const del = Object.keys(p).filter((id) => p[id] && p[id].del);
      if (!del.length) return "";
      return '<div class="sub" style="margin:10px 0 4px">\u88AB\u4EFB\u52A1\u66FF\u6362\u6389\u7684 ' + del.length + " \u5757</div>" + del.map((id) => {
        const it = base(pw).find((x) => x.id === id);
        if (!it) return "";
        return '<div class="it"><div class="tt">' + it.s + '</div><div class="ii"><b>' + esc(it.t) + '</b><div class="sub">\u5DF2\u66FF\u6362</div></div><button class="btn sm" data-a="preset" data-id="' + id + '">\u8FD8\u539F</button></div>';
      }).join("");
    })();
    const dw = parseKey(view.date).getDay();
    const inDay = (t) => !!(t.days && t.days.length && t.days.indexOf(dw) >= 0);
    const mine = state.tasks.filter((t) => t.on !== false && inDay(t));
    const pend = state.tasks.filter((t) => t.on === false || !inDay(t));
    $("tk").innerHTML = mine.concat(pend).map((t) => '<div class="it"><div class="tt">' + esc(t.s) + "<br>" + esc(t.e) + '</div><div class="ii"><b>' + esc(t.t) + '</b><div class="sub">' + esc(t.m || "\u81EA\u5B9A\u4E49") + (t.on === false ? " \xB7 \u5F85\u6392" : " \xB7 \u4ECA\u5929\u4E0D\u6392") + " \xB7 \u6700\u4F4E " + esc(t.min || "\u2014") + '</div></div><div class="row" style="gap:4px"><button class="btn sm" data-a="place" data-id="' + t.id + '">\u6392\u8FDB\u4ECA\u5929</button><button class="btn sm" data-a="tedit" data-id="' + t.id + '">\u6539</button><button class="btn sm" data-a="tdel" data-id="' + t.id + '">\u5220</button></div></div>').join("") || '<div class="sub">\u8FD8\u6CA1\u52A0\u8FC7\u4EFB\u52A1\u3002</div>';
    $("nd").innerHTML = [1, 2, 3, 4, 5, 6, 0].map((w) => '<button class="chip' + (nsel.indexOf(w) >= 0 ? " on" : "") + '" data-a="day" data-v="' + w + '">\u5468' + "\u65E5\u4E00\u4E8C\u4E09\u56DB\u4E94\u516D"[w] + "</button>").join("");
    renderAI();
  }
  function analyze2(t) {
    const tips = [], d = parseKey(view.date), l = planFor(d).filter((it) => live(it, d));
    let s = toMin(t.s), e = toMin(t.e), dur = e - s;
    if (dur <= 0) {
      dur = 30;
      tips.push("\u7ED3\u675F\u8981\u665A\u4E8E\u5F00\u59CB");
    }
    if (dur < 10) tips.push("\u53EA\u6709 " + dur + " \u5206\u949F\uFF0C\u592A\u788E");
    const hit = l.filter((it) => {
      let a = toMin(it.s), b = toMin(it.e);
      if (b < a) b += 1440;
      return s < b && a < s + dur;
    });
    if (hit.length) tips.push("\u8DDF\u300C" + hit[0].t + "\u300D\u649E\u4E86");
    const same = l.filter((it) => String(it.m) === String(t.m)).length;
    if (same >= 2) tips.push("\u300C" + t.m + "\u300D\u4ECA\u5929\u5DF2\u6709 " + same + " \u5757");
    return { tips, hit, dur };
  }
  function addTask() {
    const t = { t: $("nt").value.trim(), s: $("ns").value, e: $("ne").value, k: $("nk").value, m: $("nm").value.trim() || "\u81EA\u5B9A\u4E49", min: $("nmn").value.trim() };
    if (!t.t) return toast("\u5148\u5199\u505A\u4EC0\u4E48");
    const a = analyze2(t);
    let s = t.s, e = t.e, onk = true, msg = "\u5DF2\u6392\u8FDB\u65F6\u95F4\u8868";
    if (a.hit.length) {
      const f = findFree(toMin(t.s), a.dur);
      if (f == null) {
        onk = false;
        msg = "\u4ECA\u5929\u6392\u6EE1\u4E86\uFF0C\u5148\u5B58\u6210\u5F85\u6392";
      } else {
        s = hm(f);
        e = hm(f + a.dur);
        msg = "\u539F\u5B9A\u51B2\u7A81\uFF0C\u5DF2\u6392\u5230 " + s + "\u2013" + e;
      }
    }
    state.tasks.push({ id: "t" + Date.now().toString(36), s, e, t: t.t, m: t.m, k: t.k, min: t.min, days: nsel.slice(), on: onk });
    save();
    $("nt").value = "";
    $("nres").textContent = msg + (a.tips.length ? "\uFF08" + a.tips[0] + "\uFF09" : "");
    render();
  }
  function placeTask(id) {
    const t = state.tasks.find((x) => x.id === id);
    if (!t) return;
    let dur = toMin(t.e) - toMin(t.s);
    if (dur < 15) dur = 15;
    const f = findFree(toMin(t.s), dur);
    if (f == null) return toast("\u4ECA\u5929\u6CA1\u6709\u8FDE\u7EED " + dur + " \u5206\u949F\u7684\u7A7A\u6863");
    t.s = hm(f);
    t.e = hm(f + dur);
    t.on = true;
    const wd = parseKey(view.date).getDay();
    if (!t.days || !t.days.length) t.days = [0, 1, 2, 3, 4, 5, 6];
    if (t.days.indexOf(wd) < 0) t.days.push(wd);
    save();
    render();
  }
  function renderNote() {
    $("ntags").innerHTML = TAGS.map((x) => '<button class="chip' + (ntag === x ? " on" : "") + '" data-a="ntag" data-v="' + x + '">' + x + "</button>").join("");
    const keys = Object.keys(state.notes || {}).sort().reverse();
    let h = "";
    keys.forEach((k) => {
      const arr = (state.notes[k] || []).slice().reverse();
      if (!arr.length) return;
      const d = parseKey(k);
      h += '<div class="sub" style="margin:10px 0 4px">' + (k === today() ? "\u4ECA\u5929 \xB7 " : "") + (d.getMonth() + 1) + "\u6708" + d.getDate() + "\u65E5</div>";
      arr.forEach((n) => {
        h += '<div class="it"><div class="ii"><div class="row" style="gap:6px">' + (n.tag ? '<span class="tag">' + esc(n.tag) + "</span>" : "") + '<span class="sub">' + esc(n.hm || "") + '</span></div><div style="margin-top:2px;white-space:pre-wrap">' + esc(n.text) + '</div></div><button class="btn sm" data-a="ndel" data-id="' + k + "|" + n.id + '">\u5220</button></div>';
      });
    });
    $("nl").innerHTML = h || '<div class="sub">\u8FD8\u6CA1\u6709\u8BB0\u5F55\u3002</div>';
  }
  function addNote() {
    const v = $("ntx").value.trim();
    if (!v) return toast("\u5148\u5199\u4E00\u53E5");
    const k = today(), d = /* @__PURE__ */ new Date();
    state.notes[k] = state.notes[k] || [];
    state.notes[k].push({ id: "n" + Date.now().toString(36), hm: pad(d.getHours()) + ":" + pad(d.getMinutes()), tag: ntag, text: v });
    save();
    $("ntx").value = "";
    renderNote();
    toast("\u8BB0\u4E0B\u4E86");
  }
  var dietOf = (w) => {
    const o = state.diet[String(w)] || {}, d = DIET[w];
    return [o.b !== void 0 ? o.b : d[0], o.l !== void 0 ? o.l : d[1], o.d !== void 0 ? o.d : d[2], o.s !== void 0 ? o.s : d[3]];
  };
  function parseMeal(t) {
    const s = " " + String(t || "").replace(/（/g, "(").replace(/）/g, ")") + " ", r = { p: 0, veg: 0, st: 0, f: 0, da: 0, so: 0, nu: 0 };
    const n = (re) => {
      const m = s.match(re);
      return m ? parseFloat(m[1]) : 0;
    };
    const eg = n(/(\d+)\s*(?:个)?\s*鸡蛋/) || n(/(\d+)\s*蛋/);
    r.p += eg * 6;
    const mi = n(/(\d+)\s*ml\s*牛奶/);
    r.p += mi * 0.032;
    if (mi) r.da++;
    const yo = n(/(\d+)\s*g\s*(?:无糖)?酸奶/);
    r.p += yo * 0.033;
    if (yo) r.da++;
    const so = n(/(\d+)\s*ml\s*(?:无糖)?豆浆/);
    r.p += so * 0.03;
    if (so) r.so++;
    r.p += n(/(\d+)\s*g\s*燕麦/) * 0.13;
    const ri = n(/(\d+)\s*g\s*米饭/);
    r.p += ri * 0.026;
    r.st += ri;
    const br = n(/(\d+)\s*片\s*全麦/);
    r.p += br * 3.5;
    r.st += br * 35;
    r.p += n(/(\d+)\s*g\s*鸡胸/) * 0.31 + n(/(\d+)\s*g\s*(?:去皮)?鸡腿/) * 0.26 + n(/(\d+)\s*g\s*鸡末/) * 0.2 + n(/(\d+)\s*g\s*(?:瘦)?牛肉/) * 0.21 + n(/(\d+)\s*g\s*猪里脊/) * 0.2 + n(/(\d+)\s*g\s*(?:清蒸)?鱼/) * 0.18 + n(/(\d+)\s*g\s*虾仁/) * 0.18;
    const dn = n(/(\d+)\s*g\s*北豆腐/), dt = n(/(\d+)\s*g\s*豆腐/);
    r.p += dn * 0.12 + dt * 0.08;
    if (dn || dt) r.so++;
    const nu = n(/(\d+)\s*g\s*坚果/);
    r.p += nu * 0.2;
    if (nu) r.nu++;
    const vr = /(\d+)\s*g\s*(?:西兰花|青菜|菠菜|生菜|西葫芦|芹菜|彩椒|混合蔬菜|蔬菜|番茄|黄瓜|胡萝卜|白菜)/g;
    let m2;
    while (m2 = vr.exec(s)) r.veg += parseFloat(m2[1]);
    if (/苹果|水果|橙子|香蕉|猕猴桃|梨/.test(s)) r.f++;
    return r;
  }
  function analyzeDiet(w) {
    const meals = dietOf(w), t = { p: 0, veg: 0, st: 0, f: 0, da: 0, so: 0, nu: 0 };
    meals.forEach((m) => {
      const x = parseMeal(m);
      Object.keys(t).forEach((k) => {
        if (x[k]) t[k] += x[k];
      });
    });
    t.p = Math.round(t.p * 10) / 10;
    const tips = [];
    if (t.p < 95) tips.push({ x: "\u86CB\u767D\u7EA6 " + t.p + "g\uFF0C\u504F\u4F4E\uFF08\u76EE\u6807 100\u2013120g\uFF09", f: 3, a: "250ml \u725B\u5976" });
    else if (t.p > 135) tips.push({ x: "\u86CB\u767D\u7EA6 " + t.p + "g\uFF0C\u504F\u9AD8\uFF0C\u665A\u9910\u8089\u51CF 50g", f: 2, a: "100g \u8C46\u8150" });
    if (t.veg < 350) tips.push({ x: "\u852C\u83DC " + t.veg + "g\uFF0C\u504F\u5C11\uFF08\u76EE\u6807 400g\uFF09", f: 3, a: "200g \u756A\u8304" });
    if (!t.da) tips.push({ x: "\u6CA1\u6709\u5976\u5236\u54C1\uFF0C\u8865\u4E00\u4EFD", f: 0, a: "250ml \u725B\u5976" });
    if (!t.so) tips.push({ x: "\u6CA1\u6709\u8C46\u5236\u54C1\uFF0C\u665A\u9910\u52A0\u5757\u8C46\u8150", f: 2, a: "100g \u8C46\u8150" });
    if (!t.f) tips.push({ x: "\u6CA1\u6709\u6C34\u679C\uFF0C\u52A0\u9910\u8865\u4E00\u4E2A", f: 3, a: "1 \u82F9\u679C" });
    if (!t.nu) tips.push({ x: "\u575A\u679C\u7F3A\u4E86\uFF0C\u4E00\u5929 10g", f: 3, a: "10g \u575A\u679C" });
    if (t.st < 250) tips.push({ x: "\u4E3B\u98DF\u504F\u5C11\uFF08" + t.st + "g\uFF09", f: 1, a: "50g \u7C73\u996D" });
    if (!tips.length) tips.push({ x: "\u7ED3\u6784\u9F50\u4E86\uFF1A\u86CB\u767D " + t.p + "g\u3001\u852C\u83DC " + t.veg + "g\u3001\u4E3B\u98DF " + t.st + "g", f: -1 });
    return { t, tips };
  }
  function renderDiet() {
    const w = (/* @__PURE__ */ new Date()).getDay(), a = analyzeDiet(w), x = a.t;
    $("dttl").textContent = "\u4ECA\u5929\uFF08" + DAY[w] + "\uFF09\u7684\u5403\u6CD5";
    $("dn").innerHTML = [["\u86CB\u767D", x.p, "/100g", x.p < 95 || x.p > 135], ["\u852C\u83DC", x.veg, "/400g", x.veg < 350], ["\u4E3B\u98DF", x.st, "g", x.st < 250], ["\u5976", x.da ? "\u2713" : "\u2014", "", !x.da], ["\u8C46", x.so ? "\u2713" : "\u2014", "", !x.so], ["\u6C34\u679C", x.f ? "\u2713" : "\u2014", "", !x.f]].map((v) => '<span class="tag" style="' + (v[3] ? "background:#fef2f2;color:#b91c1c" : "") + '">' + v[0] + " " + v[1] + v[2] + "</span>").join("");
    $("dtp").innerHTML = a.tips.map((t) => "\xB7 " + esc(t.x)).join("<br>");
    const meals = dietOf(w);
    $("dmeal").innerHTML = '<div class="row"><h2 style="margin:0">\u4ECA\u5929\u7684\u5403\u6CD5</h2><span class="sp"></span><button class="btn sm" data-a="dedit">\u7F16\u8F91</button></div>' + ["\u65E9\u9910", "\u5348\u9910", "\u665A\u9910", "\u52A0\u9910"].map((n, i) => '<div class="it"><div class="tt">' + n + '</div><div class="ii sub">' + esc(meals[i]) + "</div></div>").join("");
    $("d7").innerHTML = [1, 2, 3, 4, 5, 6, 0].map((dw) => {
      const b = analyzeDiet(dw), bad = b.t.p < 95 || b.t.veg < 350;
      return '<div class="it"><div class="tt">' + DAY[dw] + (dw === w ? "<br>\u4ECA\u5929" : "") + '</div><div class="ii sub">\u86CB\u767D ' + b.t.p + "g \xB7 \u852C\u83DC " + b.t.veg + "g \xB7 \u4E3B\u98DF " + b.t.st + 'g</div><span class="tag" style="' + (bad ? "background:#fef2f2;color:#b91c1c" : "background:#ecfdf5;color:#047857") + '">' + (bad ? "\u504F\u5C11" : "\u8FBE\u6807") + "</span></div>";
    }).join("");
  }
  function adjustDiet() {
    const w = (/* @__PURE__ */ new Date()).getDay(), a = analyzeDiet(w), m = dietOf(w);
    let n = 0;
    a.tips.forEach((t) => {
      if (t.f < 0) return;
      if ((m[t.f] || "").indexOf(t.a) >= 0) return;
      m[t.f] = m[t.f] ? m[t.f] + " + " + t.a : t.a;
      n++;
    });
    if (!n) return toast("\u5DF2\u7ECF\u5F88\u9F50\u4E86");
    state.diet[String(w)] = { b: m[0], l: m[1], d: m[2], s: m[3] };
    save();
    renderDiet();
    toast("\u8865\u4E86 " + n + " \u5904\uFF0C\u4E0D\u5408\u9002\u518D\u7F16\u8F91");
  }
  function renderReview() {
    const d = parseKey(view.date), ws = (() => {
      const x = new Date(d.getTime());
      x.setDate(x.getDate() + (x.getDay() === 0 ? -6 : 1 - x.getDay()));
      x.setHours(0, 0, 0, 0);
      return x;
    })(), tk = today();
    const days = Array.from({ length: 7 }, (_, i) => new Date(ws.getTime() + i * 864e5));
    $("rw").innerHTML = days.map((dt, i) => {
      const k = keyOf(dt), c = calc(k), p = c.mt ? Math.round(c.md / c.mt * 100) : 0, f = k > tk;
      return "<div><span>" + (f ? "\u2014" : p + "%") + '</span><b style="height:' + (f ? 3 : Math.max(3, p * 0.6)).toFixed(0) + "px" + (f ? ";background:#e7e5e4" : "") + '"></b><span>' + "\u4E00\u4E8C\u4E09\u56DB\u4E94\u516D\u65E5"[i] + "</span></div>";
    }).join("");
    let tot = 0, done = 0, mods = {};
    days.forEach((dt) => {
      if (keyOf(dt) > tk) return;
      const c = calc(keyOf(dt));
      tot += c.mt;
      done += c.md;
      const pl = planFor(dt), s = recOf(keyOf(dt)).st || {};
      pl.forEach((it) => {
        if (!live(it, dt)) return;
        mods[it.m] = mods[it.m] || { t: 0, o: 0 };
        mods[it.m].t++;
        if (s[it.id] === "done" || s[it.id] === "min") mods[it.m].o++;
      });
    });
    const arr = Object.keys(mods).map((m) => ({ m, t: mods[m].t, o: mods[m].o, p: mods[m].o / mods[m].t })).sort((a, b) => b.p - a.p);
    $("rm").innerHTML = arr.map((x) => '<div><div class="row"><b>' + esc(x.m) + '</b><span class="sp"></span><span class="sub">' + x.o + "/" + x.t + '</span></div><div class="bar" style="margin:4px 0 0"><i style="width:' + Math.round(x.p * 100) + "%;background:" + (x.p >= 0.75 ? "#059669" : x.p <= 0.34 ? "#dc2626" : "#b45309") + '"></i></div></div>').join("") || '<div class="sub">\u8FD9\u5468\u8FD8\u6CA1\u8BB0\u5F55\u3002</div>';
    $("rl2").innerHTML = !tot ? "\u8FD9\u5468\u8FD8\u6CA1\u6709\u8BB0\u5F55\uFF0C\u5148\u4ECE\u4ECA\u5929\u7B2C\u4E00\u5757\u5F00\u59CB\u3002" : done === 0 ? "\u8FD9\u4E00\u5468\u6838\u5FC3 <b>0 / " + tot + "</b>\uFF0C\u8FD8\u6CA1\u5F00\u5F20\uFF1B\u4ECA\u5929\u6311\u6700\u5C0F\u7684\u90A3\u4E00\u5757\u5148\u505A\u6389\u3002" : "\u8FD9\u4E00\u5468\u6838\u5FC3\u5B88\u4F4F\u4E86 <b>" + done + " / " + tot + "</b>\uFF0C\u5B8C\u6210\u5EA6 " + Math.round(done / tot * 100) + "%\u3002" + (arr.length > 1 ? "\u6700\u7A33\u300C" + esc(arr[0].m) + "\u300D\uFF0C\u6700\u5BB9\u6613\u6389\u300C" + esc(arr[arr.length - 1].m) + "\u300D\u3002" : "");
    let h = "";
    for (let j = 29; j >= 0; j--) {
      const dt = new Date(d.getTime() - j * 864e5), k = keyOf(dt), c = calc(k), r = recOf(k), has = r.st && Object.keys(r.st).length, p = c.mt ? c.md / c.mt : 0;
      h += '<i style="background:' + (!has ? "#f0eeec" : p >= 0.999 ? "#86efac" : p >= 0.67 ? "#fde68a" : p >= 0.34 ? "#fed7aa" : "#fecaca") + '" title="' + k + '"></i>';
    }
    $("rh").innerHTML = h;
  }
  function anniInfo(a) {
    const base2 = parseKey(a.date), t0 = /* @__PURE__ */ new Date();
    t0.setHours(0, 0, 0, 0);
    if (a.repeat) {
      let nx = new Date(t0.getFullYear(), base2.getMonth(), base2.getDate());
      if (nx < t0) nx = new Date(t0.getFullYear() + 1, base2.getMonth(), base2.getDate());
      const n2 = Math.round((+nx - +t0) / 864e5);
      return [n2 === 0 ? "\u4ECA\u5929" : n2 + " \u5929", "\u7B2C " + (nx.getFullYear() - base2.getFullYear()) + " \u5E74 \xB7 \u6BCF\u5E74"];
    }
    const n = Math.round((+t0 - +base2) / 864e5);
    return [n >= 0 ? "\u8FC7\u4E86 " + n + " \u5929" : "\u8FD8\u6709 " + -n + " \u5929", "\u53EA\u8BB0\u8FD9\u4E00\u6B21"];
  }
  function renderMore() {
    $("al").innerHTML = state.anni.map((a) => {
      const i = anniInfo(a);
      return '<div class="it"><div class="tt" style="font-size:15px;color:#b45309;font-weight:600">' + i[0] + '</div><div class="ii"><b>' + esc(a.title) + '</b><div class="sub">' + i[1] + (a.note ? " \xB7 " + esc(a.note) : "") + '</div></div><button class="btn sm" data-a="adel" data-id="' + a.id + '">\u5220</button></div>';
    }).join("") || '<div class="sub">\u8FD8\u6CA1\u6709\u7EAA\u5FF5\u65E5\u3002</div>';
    $("ql").innerHTML = state.quit.map(quitCard).join("") || '<div class="sub">\u8FD8\u6CA1\u6709\u8981\u505C\u7684\u4E60\u60EF\u3002</div>';
  }
  function quitCard(q) {
    const log = q.log || {}, k2 = today(), n = Object.keys(log).length;
    let streak = 0, d = /* @__PURE__ */ new Date();
    if (!log[keyOf(d)]) d.setDate(d.getDate() - 1);
    while (log[keyOf(d)]) {
      streak++;
      d.setDate(d.getDate() - 1);
    }
    let h = '<div class="card" style="background:#fafaf9;margin-bottom:8px"><div class="row"><b>' + esc(q.name) + '</b><span class="sp"></span><span class="sub">' + (n ? "\u5B88\u4E86 " + n + " \u5929 \xB7 \u8FDE\u7EED " + streak : "\u8FD8\u6CA1\u5F00\u59CB") + "</span></div>";
    h += '<div class="row" style="margin:6px 0"><button class="btn sm' + (log[k2] ? " on" : "") + '" data-a="qkeep" data-id="' + q.id + '">' + (log[k2] ? "\u4ECA\u5929\u5B88\u4F4F\u4E86 \u2713" : "\u4ECA\u5929\u5B88\u4F4F\u4E86") + '</button><span class="sp"></span><button class="btn sm" data-a="qdel" data-id="' + q.id + '">\u5220</button></div>';
    QG.forEach((g) => {
      h += '<div class="sub" style="margin-top:5px">' + g[1] + "</div>";
      [0, 1].forEach((i) => {
        const v = String((q[g[0]] || [])[i] || ""), sel = !!(q.best && q.best.g === g[0] && q.best.i === i);
        h += '<div class="row" style="margin-top:3px"><input type="text" data-a="qf" data-id="' + q.id + '" data-g="' + g[0] + '" data-i="' + i + '" value="' + esc(v) + '" placeholder="\u529E\u6CD5 ' + (i + 1) + '"><button class="btn sm" data-a="qpick" data-id="' + q.id + '" data-g="' + g[0] + '" data-i="' + i + '">' + (sel ? "\u5DF2\u9009" : "\u9009") + "</button></div>";
      });
    });
    if (q.best) h += '<div class="sub" style="margin-top:6px;color:#b45309">\u65B9\u6848\uFF1A' + esc((q[q.best.g] || [])[q.best.i] || "") + "</div>";
    return h + "</div>";
  }
  function openEdit(id) {
    let it = null, w = "";
    ["wk", "rest"].forEach((x) => build(x).forEach((i) => {
      if (i.id === id) {
        it = i;
        w = x;
      }
    }));
    const t = state.tasks.find((x) => x.id === id);
    if (t) it = Object.assign({}, t, { k: t.k || "flex" });
    else if (!it) return;
    edit = { id, w: it.cu ? "" : w };
    $("sh").innerHTML = '<h2 style="font-size:15px;margin-bottom:6px">\u6539\u8FD9\u4E00\u6761</h2><label>\u505A\u4EC0\u4E48</label><input id="eT" type="text" value="' + esc(it.t) + '"><div class="row" style="gap:6px"><div style="flex:1"><label>\u5F00\u59CB</label><input id="eS" type="time" value="' + it.s + '"></div><div style="flex:1"><label>\u7ED3\u675F</label><input id="eE" type="time" value="' + it.e + '"></div></div><label>\u6027\u8D28</label><select id="eK">' + Object.keys(KIND).map((k) => '<option value="' + k + '"' + (it.k === k ? " selected" : "") + ">" + KIND[k] + "</option>").join("") + '</select><label>\u6A21\u5757</label><input id="eM" type="text" value="' + esc(it.m) + '"><label>\u6700\u4F4E\u7EBF</label><input id="eN" type="text" value="' + (it.min === "\u2014" ? "" : esc(getMin(it))) + '"><div class="row" style="margin-top:12px"><button class="btn pri" data-a="esave">\u4FDD\u5B58</button><span class="sp"></span><button class="btn" data-a="eclose">\u53D6\u6D88</button>' + (edit.w ? '<button class="btn" data-a="ereset">\u8FD8\u539F</button>' : "") + "</div>";
    $("mk").classList.add("on");
  }
  function saveEdit() {
    const t = $("eT").value.trim(), s = $("eS").value, e = $("eE").value, m = $("eM").value.trim() || "\u81EA\u5B9A\u4E49", k = $("eK").value, n = $("eN").value.trim();
    if (!t || !s || !e) return toast("\u5185\u5BB9\u3001\u5F00\u59CB\u3001\u7ED3\u675F\u90FD\u8981\u6709");
    if (toMin(e) < toMin(s)) return toast("\u7ED3\u675F\u6BD4\u5F00\u59CB\u65E9\uFF0C\u6539\u4E00\u4E0B");
    if (edit.w) {
      state.planEdit[edit.w][edit.id] = Object.assign({}, state.planEdit[edit.w][edit.id], { s, e, t, k, m });
      state.min[edit.id] = n || "\u2014";
    } else {
      const x = state.tasks.find((v) => v.id === edit.id);
      if (x) {
        x.t = t;
        x.s = s;
        x.e = e;
        x.m = m;
        x.k = k;
        x.min = n;
      }
    }
    save();
    $("mk").classList.remove("on");
    render();
    toast("\u6539\u597D\u4E86");
  }
  function openDiet() {
    const w = (/* @__PURE__ */ new Date()).getDay(), m = dietOf(w);
    $("sh").innerHTML = '<h2 style="font-size:15px">\u4ECA\u5929\u7684\u5403\u6CD5</h2>' + ["\u65E9\u9910", "\u5348\u9910", "\u665A\u9910", "\u52A0\u9910"].map((n, i) => "<label>" + n + '</label><textarea id="dm' + i + '" rows="2">' + esc(m[i]) + "</textarea>").join("") + '<div class="row" style="margin-top:12px"><button class="btn pri" data-a="dsave">\u4FDD\u5B58</button><span class="sp"></span><button class="btn" data-a="dreset">\u6062\u590D\u9ED8\u8BA4</button><button class="btn" data-a="eclose">\u53D6\u6D88</button></div>';
    $("mk").classList.add("on");
  }
  function route(a, v, el) {
    const id = el && el.dataset ? el.dataset.id : void 0, day = /* @__PURE__ */ new Date();
    if (a === "tab") {
      tab = v;
      render();
    } else if (a === "prev") {
      const d = parseKey(view.date);
      d.setDate(d.getDate() - 1);
      view.date = keyOf(d);
      render();
    } else if (a === "next") {
      const d = parseKey(view.date);
      d.setDate(d.getDate() + 1);
      view.date = keyOf(d);
      render();
    } else if (a === "pick") {
      $("dp").value = view.date;
      $("dp").click();
    } else if (a === "st") {
      setSt(id, el.dataset.v);
    } else if (a === "edit") {
      openEdit(id);
    } else if (a === "freeze") {
      const f = !!recOf(view.date).freeze;
      setFreeze(!f);
      toast(f ? "\u5DF2\u53D6\u6D88\u5D29\u6E83\u65E5" : "\u5DF2\u8BB0\u6210\u5D29\u6E83\u65E5\uFF1A\u5F39\u6027\u9879\u6309\u6700\u4F4E\u7EBF\u7B97");
    } else if (a === "tlmore") {
      const cd = D.querySelector(".timeline-card"), open = cd.classList.toggle("open");
      el.textContent = open ? "\u6536\u8D77" : "\u5C55\u5F00\u5168\u90E8";
    } else if (a === "quick") {
      doQuick();
    } else if (a === "which") {
      pw = v;
      renderPlan();
    } else if (a === "aitog") {
      const i = +el.dataset.i;
      if (AI.list[i]) AI.list[i].on = el.checked;
      const p = el.closest(".ai-item");
      if (p) p.classList.toggle("off", !el.checked);
    } else if (a === "aiapply") {
      aiApply();
    } else if (a === "aiagain") {
      renderAI();
      toast("\u5DF2\u91CD\u65B0\u5206\u6790\u4ECA\u5929\u7684\u6570\u636E");
    } else if (a === "aiupdate") {
      toast("\u6B63\u5728\u53D6\u6700\u65B0\u77E5\u8BC6\u5305\u2026");
      knPull().then((k) => {
        renderAI();
        toast("\u77E5\u8BC6\u5E93\u5DF2\u66F4\u65B0\u5230 " + k.version);
      }).catch(() => toast("\u6CA1\u8054\u7F51\uFF0C\u7EE7\u7EED\u7528\u672C\u5730\u526F\u672C" + (KN.version === "\u5185\u7F6E" ? "\uFF08\u5185\u7F6E\u89C4\u5219\uFF09" : " v" + KN.version)));
    } else if (a === "pedit") {
      openEdit(id);
    } else if (a === "pmin") {
      const cur = getMin({ id, min: "\u2014" });
      const nv = prompt("\u6700\u4F4E\u7EBF\u6539\u6210\u4EC0\u4E48\uFF1F\uFF08\u7559\u7A7A = \u6CA1\u6709\u6700\u4F4E\u7EBF\uFF09", cur === "\u2014" ? "" : cur);
      if (nv === null) return;
      state.min[id] = nv.trim() || "\u2014";
      save();
      render();
    } else if (a === "preset") {
      if (state.planEdit[pw]) delete state.planEdit[pw][id];
      delete state.min[id];
      save();
      render();
    } else if (a === "tedit") {
      openEdit(id);
    } else if (a === "tdel") {
      const t = state.tasks.find((x) => x.id === id);
      if (!confirm("\u5220\u9664\u300C" + (t ? t.t : "") + "\u300D\uFF1F\u5DF2\u8BB0\u7684\u6253\u5361\u4E5F\u4F1A\u6CA1\u3002")) return;
      state.tasks = state.tasks.filter((x) => x.id !== id);
      save();
      render();
    } else if (a === "place") {
      placeTask(id);
    } else if (a === "day") {
      const w = +v, i = nsel.indexOf(w);
      i >= 0 ? nsel.splice(i, 1) : nsel.push(w);
      renderPlan();
    } else if (a === "addtask") {
      addTask();
    } else if (a === "ntag") {
      ntag = ntag === v ? "" : v;
      renderNote();
    } else if (a === "noteadd") {
      addNote();
    } else if (a === "ndel") {
      const p = id.split("|");
      state.notes[p[0]] = (state.notes[p[0]] || []).filter((n) => n.id !== p[1]);
      if (!state.notes[p[0]].length) delete state.notes[p[0]];
      save();
      renderNote();
    } else if (a === "dadj") {
      adjustDiet();
    } else if (a === "dedit") {
      openDiet();
    } else if (a === "dsave") {
      state.diet[String(day.getDay())] = { b: $("dm0").value.trim(), l: $("dm1").value.trim(), d: $("dm2").value.trim(), s: $("dm3").value.trim() };
      save();
      $("mk").classList.remove("on");
      renderDiet();
      toast("\u8FD9\u5929\u7684\u5403\u6CD5\u5DF2\u66F4\u65B0");
    } else if (a === "dreset") {
      delete state.diet[String(day.getDay())];
      save();
      $("mk").classList.remove("on");
      renderDiet();
    } else if (a === "aadd") {
      const t = $("at").value.trim(), d = $("ad").value;
      if (!t || !d) return toast("\u540D\u5B57\u548C\u65E5\u671F\u90FD\u586B\u4E00\u4E0B");
      state.anni.push({ id: "a" + Date.now().toString(36), title: t, date: d, repeat: $("ar").value === "1", note: "" });
      save();
      $("at").value = "";
      renderMore();
      toast("\u5B58\u4E0B\u4E86");
    } else if (a === "adel") {
      state.anni = state.anni.filter((x) => x.id !== id);
      save();
      renderMore();
    } else if (a === "qadd") {
      const n = $("qt").value.trim();
      if (!n) return toast("\u5148\u5199\u4E0B\u6765");
      state.quit.push({ id: "q" + Date.now().toString(36), name: n, tip: ["", ""], abi: ["", ""], mot: ["", ""], best: null, log: {} });
      save();
      $("qt").value = "";
      renderMore();
    } else if (a === "qkeep") {
      const q = state.quit.find((x) => x.id === id);
      if (!q) return;
      q.log = q.log || {};
      const k = today();
      q.log[k] ? delete q.log[k] : q.log[k] = 1;
      save();
      renderMore();
    } else if (a === "qdel") {
      if (!confirm("\u5220\u6389\u8FD9\u6761\u7EC3\u4E60\uFF1F\u8BB0\u7684\u5929\u6570\u4E5F\u4F1A\u6CA1\u3002")) return;
      state.quit = state.quit.filter((x) => x.id !== id);
      save();
      renderMore();
    } else if (a === "qpick") {
      const q = state.quit.find((x) => x.id === id);
      if (!q) return;
      q.best = { g: el.dataset.g, i: +el.dataset.i };
      save();
      renderMore();
    } else if (a === "esave") {
      saveEdit();
    } else if (a === "ereset") {
      if (state.planEdit[edit.w]) delete state.planEdit[edit.w][edit.id];
      delete state.min[edit.id];
      save();
      $("mk").classList.remove("on");
      render();
      toast("\u8FD8\u539F\u6210\u9ED8\u8BA4\u4E86");
    } else if (a === "eclose") {
      $("mk").classList.remove("on");
    } else if (a === "exp") {
      doExport();
    } else if (a === "bak") {
      doBackup();
    } else if (a === "res") {
      doRestore();
    } else if (a === "intro") {
      closeIntro();
    }
  }
  function doQuick() {
    const el = $("q"), txt = el.value.trim();
    if (!txt) return toast("\u5148\u5199\u4E00\u53E5\uFF0C\u6BD4\u5982\u300C\u82F1\u8BED15\u5206\u949F\u300D");
    if (/崩溃|摆烂|今天算了/.test(txt)) {
      el.value = "";
      setFreeze(true);
      return toast("\u5DF2\u8BB0\u6210\u5D29\u6E83\u65E5");
    }
    const rule = ALIAS.find((x) => x[1].test(txt) || txt.indexOf(x[0]) >= 0);
    if (!rule) return toast("\u6CA1\u8BA4\u51FA\u6765\u3002\u8BD5\u8BD5\u300C\u82F1\u8BED15\u5206\u949F\u300D\u300C\u5065\u8EAB\u6CA1\u505A\u300D");
    const d = parseKey(view.date), nm = NOW();
    const c = planFor(d).filter((it) => live(it, d) && (it.m === rule[0] || String(it.m).indexOf(rule[0]) >= 0));
    if (!c.length) return toast("\u4ECA\u5929\u6CA1\u6709\u300C" + rule[0] + "\u300D\u7684\u5757");
    c.sort((x, y) => Math.abs(nm - (toMin(x.s) + toMin(x.e)) / 2) - Math.abs(nm - (toMin(y.s) + toMin(y.e)) / 2));
    const m = txt.match(/(\d+)\s*(分钟|min|分)/), bad = /没做|没干|跳过|取消|没完成|放弃|没去|没练|忘了/.test(txt);
    const s = bad ? "skip" : m && +m[1] < 10 ? "min" : "done";
    setSt(c[0].id, s, m ? m[1] + " \u5206\u949F" : "");
    el.value = "";
    toast("\u5DF2\u8BB0\uFF1A" + esc(c[0].t) + " \u2192 " + ST[s]);
  }
  function doExport() {
    const d = parseKey(view.date), y = d.getFullYear(), m = d.getMonth() + 1;
    const run = () => {
      const rows = [["\u65E5\u671F", "\u661F\u671F", "\u8868", "\u6838\u5FC3\u5B8C\u6210", "\u6838\u5FC3\u5E94\u505A", "\u5B8C\u6210\u5EA6", "\u5F39\u6027\u8FBE\u6807", "\u5F39\u6027\u5E94\u505A", "\u5D29\u6E83\u65E5"]];
      for (let i = 1; i <= new Date(y, m, 0).getDate(); i++) {
        const k = y + "-" + pad(m) + "-" + pad(i), dt = new Date(y, m - 1, i), c = calc(k), r = recOf(k);
        rows.push([k, DAY[dt.getDay()], isRest(dt) ? "\u4F11\u606F\u65E5" : "\u5DE5\u4F5C\u65E5", c.md, c.mt, (c.mt ? Math.round(c.md / c.mt * 100) : 0) + "%", c.fo, c.ft, r.freeze ? "\u662F" : ""]);
      }
      const det = [["\u65E5\u671F", "\u65F6\u95F4\u6BB5", "\u5185\u5BB9", "\u6027\u8D28", "\u6A21\u5757", "\u72B6\u6001"]];
      for (let i = 1; i <= new Date(y, m, 0).getDate(); i++) {
        const k = y + "-" + pad(m) + "-" + pad(i), dt = new Date(y, m - 1, i), r = recOf(k).st || {};
        planFor(dt).forEach((it) => {
          if (!live(it, dt)) return;
          det.push([k, it.s + "\u2013" + it.e, it.t, KIND[it.k] || "", it.m, ST[r[it.id]] || "\u672A\u8BB0\u5F55"]);
        });
      }
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), m + "\u6708\u6C47\u603B");
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(det), m + "\u6708\u660E\u7EC6");
      XLSX.writeFile(wb, "\u751F\u6D3B\u89C4\u5212-" + y + "-" + pad(m) + ".xlsx");
    };
    if (window.XLSX) return run();
    const sc = D.createElement("script");
    sc.src = "https://fastly.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js";
    sc.onload = run;
    sc.onerror = () => toast("\u5BFC\u51FA\u7EC4\u4EF6\u6CA1\u4E0B\u4E0B\u6765\uFF0C\u8054\u7F51\u518D\u8BD5");
    D.head.appendChild(sc);
  }
  function doBackup() {
    const s = JSON.stringify(state);
    const done = () => toast("\u5907\u4EFD\u5DF2\u590D\u5236\u5230\u526A\u8D34\u677F");
    if (navigator.clipboard) navigator.clipboard.writeText(s).then(done, () => prompt("\u957F\u6309\u590D\u5236\u5907\u4EFD\uFF1A", s));
    else prompt("\u957F\u6309\u590D\u5236\u5907\u4EFD\uFF1A", s);
  }
  function doRestore() {
    const t = prompt("\u628A\u5907\u4EFD\u6574\u6BB5\u7C98\u8FDB\u6765\uFF0C\u4F1A\u8986\u76D6\u73B0\u5728\u7684\u6570\u636E\uFF1A");
    if (!t) return;
    let o = null;
    try {
      o = JSON.parse(t);
    } catch (e) {
      return toast("\u683C\u5F0F\u4E0D\u5BF9");
    }
    if (!o || typeof o !== "object") return toast("\u683C\u5F0F\u4E0D\u5BF9");
    if (!confirm("\u4F1A\u7528\u5907\u4EFD\u8986\u76D6\u73B0\u5728\u5168\u90E8\u6570\u636E\uFF0C\u786E\u5B9A\uFF1F")) return;
    state = { days: o.days || {}, min: o.min || {}, diet: o.diet || {}, planEdit: { wk: o.planEdit && o.planEdit.wk || {}, rest: o.planEdit && o.planEdit.rest || {} }, tasks: o.tasks || [], notes: o.notes || {}, anni: o.anni || [], quit: o.quit || [] };
    save();
    render();
    toast("\u6062\u590D\u5B8C\u6210");
  }
  var CODES = { 0: "\u6674", 1: "\u6674\u95F4\u591A\u4E91", 2: "\u591A\u4E91", 3: "\u9634", 45: "\u96FE", 51: "\u5C0F\u96E8", 61: "\u5C0F\u96E8", 63: "\u4E2D\u96E8", 65: "\u5927\u96E8", 71: "\u5C0F\u96EA", 73: "\u4E2D\u96EA", 80: "\u9635\u96E8", 95: "\u96F7\u9635\u96E8" };
  function paint(city, desc, t, max, min) {
    wxd = { city, desc, t, max, min };
    try {
      localStorage.setItem("lc_wx_v1", JSON.stringify({ ts: Date.now(), city, desc, t, max, min }));
    } catch (e) {
    }
    ;
    if (tab === "today") renderToday();
  }
  function loadWx() {
    try {
      const o = JSON.parse(localStorage.getItem("lc_wx_v1") || "null");
      if (o && o.city && Date.now() - o.ts < 18e5) {
        wxd = { city: o.city, desc: o.desc, t: o.t, max: o.max, min: o.min };
        if (tab === "today") renderToday();
        return;
      }
    } catch (e) {
    }
    const go = (lat, lon, city) => fetch("https://wttr.in/" + lat + "," + lon + "?format=j1").then((r) => r.json()).then((j) => {
      const c = j.current_condition && j.current_condition[0];
      if (!c) throw 0;
      const w0 = j.weather && j.weather[0] || {};
      paint(city, (c.weatherDesc && c.weatherDesc[0] && c.weatherDesc[0].value || "\u591A\u4E91").trim(), Math.round(+c.temp_C), w0.maxtempC ? Math.round(+w0.maxtempC) : null, w0.mintempC ? Math.round(+w0.mintempC) : null);
    }).catch(() => fetch("https://api.open-meteo.com/v1/forecast?latitude=" + lat + "&longitude=" + lon + "&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=auto").then((r) => r.json()).then((j) => {
      if (!j.current) return;
      paint(city, CODES[j.current.weather_code] || "\u591A\u4E91", Math.round(j.current.temperature_2m), (j.daily && j.daily.temperature_2m_max || [])[0], (j.daily && j.daily.temperature_2m_min || [])[0]);
    }).catch(() => {
    }));
    const near = (lat, lon) => {
      const C = [["\u65E0\u9521", 31.49, 120.31], ["\u82CF\u5DDE", 31.3, 120.6], ["\u5E38\u5DDE", 31.81, 119.97], ["\u5357\u4EAC", 32.06, 118.8], ["\u4E0A\u6D77", 31.23, 121.47], ["\u676D\u5DDE", 30.27, 120.15], ["\u5357\u901A", 31.98, 120.89], ["\u6CF0\u5DDE", 32.49, 119.92], ["\u5609\u5174", 30.75, 120.75], ["\u6E56\u5DDE", 30.89, 120.09]];
      let best = "\u672C\u5730", bd = 1e9;
      C.forEach((c) => {
        const dy = (c[1] - lat) * 111, dx = (c[2] - lon) * 111, dd = Math.round(Math.sqrt(dy * dy + dx * dx));
        if (dd < bd) {
          bd = dd;
          best = dd <= 30 ? c[0] : "\u672C\u5730";
        }
      });
      return best;
    };
    if (navigator.geolocation) navigator.geolocation.getCurrentPosition((p) => go(p.coords.latitude, p.coords.longitude, near(p.coords.latitude, p.coords.longitude)), () => go(31.49, 120.31, "\u65E0\u9521"), { timeout: 3e3, maximumAge: 6e5 });
    else go(31.49, 120.31, "\u65E0\u9521");
  }
  function closeIntro() {
    const el = $("intro");
    el.classList.add("hide");
    setTimeout(() => el.style.display = "none", 400);
  }
  D.addEventListener("click", (e) => {
    const el = e.target.closest("[data-a]");
    if (!el) return;
    if (el.dataset.a === "qf") return;
    route(el.dataset.a, el.dataset.v, el);
  });
  D.addEventListener("input", (e) => {
    const el = e.target;
    if (el.dataset.a !== "qf") return;
    const q = state.quit.find((x) => x.id === el.dataset.id);
    if (!q) return;
    q[el.dataset.g] = q[el.dataset.g] || ["", ""];
    q[el.dataset.g][+el.dataset.i] = el.value;
    save();
  });
  $("dp").addEventListener("change", (e) => {
    if (e.target.value) {
      view.date = e.target.value;
      render();
    }
  });
  $("mk").addEventListener("click", (e) => {
    if (e.target.id === "mk") $("mk").classList.remove("on");
  });
  $("intro").addEventListener("click", closeIntro);
  var d0 = /* @__PURE__ */ new Date();
  $("im").textContent = d0.getFullYear() + "\u5E74" + (d0.getMonth() + 1) + "\u6708" + d0.getDate() + "\u65E5 " + DAY[d0.getDay()];
  render();
  loadWx();
  setTimeout(() => {
    if (!wxd) {
      wxFail = true;
      if (tab === "today") renderToday();
    }
  }, 9e3);
})();
