/**
 * Code.gs の受け口（doPost / doGet）と締め切りの単体テスト。
 * 本番の GAS には一切つながず、SpreadsheetApp などをにせものに差し替えて動かす。
 * 動かし方：node tests/routes.test.js （依存なし）
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

const ROOT = path.join(__dirname, "..");

function makeEnv(props) {
  const log = { rows: [], mails: [] };
  const sheet = {
    getLastRow: () => 1 + log.rows.length,
    appendRow: (r) => log.rows.push(r),
    getRange: () => ({ setValue() {}, setValues() { return this; }, setFontWeight() { return this; }, setBackground() { return this; } }),
    setFrozenRows() {},
  };
  const ctx = {
    console,
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: {
      MimeType: { JSON: "json" },
      createTextOutput: (s) => ({ setMimeType() { return this; }, body: JSON.parse(s) }),
    },
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: () => sheet, insertSheet: () => sheet, getUrl: () => "(sheet)" }) },
    Utilities: { formatDate: () => "1130" },
    MailApp: { sendEmail: (m) => log.mails.push(m) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (props || {})[k] || null }) },
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, "Code.gs"), "utf8"), ctx, { filename: "Code.gs" });
  return { ctx, log };
}
const post = (env, d) => env.ctx.doPost({ postData: { contents: JSON.stringify(d) } }).body;
const get = (env, p) => env.ctx.doGet({ parameter: p }).body;

let n = 0;
function test(name, fn) { fn(); n++; console.log("ok -", name); }

/* 1. 処理のファイルがまだ無いとき：4つとも「準備中」、予約として記録しない・メールを送らない */
test("処理が無いときは準備中を返し、予約にしない", () => {
  const env = makeEnv();
  for (const kind of ["contract_apply", "contract_review_sign", "contract_otp_send"]) {
    const r = post(env, { kind, name: "テスト", email: "test@example.invalid" });
    assert.strictEqual(r.ok, false); assert.match(r.error, /準備中/);
  }
  for (const action of ["contract_review_get", "contract_verify"]) {
    const r = get(env, { action });
    assert.strictEqual(r.ok, false); assert.match(r.error, /準備中/);
  }
  assert.strictEqual(env.log.rows.length, 0); assert.strictEqual(env.log.mails.length, 0);
});

/* 2. 処理があるときは、それぞれ正しい処理に正しい引数でつながる */
test("4つの受け口が正しい処理につながる", () => {
  const env = makeEnv(); const calls = [];
  env.ctx.handleContractApply_ = (d) => { calls.push(["apply", d.type]); return { id: "C1" }; };
  env.ctx.handleContractReviewSign_ = (d) => { calls.push(["reviewSign", d.id, d.k]); return { id: "C1", title: "t" }; };
  env.ctx.handleContractOtpSend_ = (d) => { calls.push(["otp", d.id, d.t]); return { sent: true, to: "a***@x" }; };
  env.ctx.handleContractReviewGet_ = (id, k) => { calls.push(["reviewGet", id, k]); return { id, status: "甲の確認待ち" }; };
  env.ctx.handleContractVerify_ = (h) => { calls.push(["verify", h]); return { found: false }; };

  assert.deepStrictEqual(post(env, { kind: "contract_apply", type: "gyomu" }), { ok: true, id: "C1" });
  assert.deepStrictEqual(post(env, { kind: "contract_review_sign", id: "C1", k: "K" }), { ok: true, id: "C1", title: "t" });
  assert.deepStrictEqual(post(env, { kind: "contract_otp_send", id: "C1", t: "T" }), { ok: true, sent: true, to: "a***@x" });
  assert.deepStrictEqual(get(env, { action: "contract_review_get", id: "C1", k: "K" }), { ok: true, id: "C1", status: "甲の確認待ち" });
  assert.deepStrictEqual(get(env, { action: "contract_verify", h: "ab" }), { ok: true, found: false });
  assert.deepStrictEqual(calls, [["apply", "gyomu"], ["reviewSign", "C1", "K"], ["otp", "C1", "T"], ["reviewGet", "C1", "K"], ["verify", "ab"]]);
  assert.strictEqual(env.log.rows.length, 0);
});

test("処理のエラーは ok:false で返る", () => {
  const env = makeEnv();
  env.ctx.handleContractVerify_ = () => { throw new Error("ハッシュの形がちがいます"); };
  assert.deepStrictEqual(get(env, { action: "contract_verify", h: "x" }), { ok: false, error: "ハッシュの形がちがいます" });
});

test("知らない kind は予約にしない", () => {
  const env = makeEnv();
  const r = post(env, { kind: "review", name: "テスト" });
  assert.strictEqual(r.ok, false); assert.strictEqual(env.log.rows.length, 0); assert.strictEqual(env.log.mails.length, 0);
});

test("doGet の既存の答えは変わらない", () => {
  assert.deepStrictEqual(get(makeEnv(), {}), { ok: true, message: "arigatou booking endpoint" });
});

/* 3. 締め切り */
const booking = (extra) => Object.assign({ name: "テスト", phone: "0", email: "", area: "", address: "", units: 1, auto_units: 0, total: 6000, normal_total: 8900, date1: "", time: "", payment: "cash" }, extra);

test("読者限定ページから締め切り後に来た予約は断る", () => {
  const env = makeEnv();
  const r1 = post(env, booking({ campaign: "reader" }));
  const r2 = post(env, booking({ page: "https://miumiumiu4.github.io/arigatou-yoyaku/?x=1" }));
  for (const r of [r1, r2]) { assert.strictEqual(r.ok, false); assert.match(r.error, /終了/); }
  assert.strictEqual(env.log.rows.length, 0);
});

test("arigatou-booking からの予約は締め切りに関係なく受け付ける", () => {
  const env = makeEnv();
  const r = post(env, booking({ page: "https://arigatou-booking.pages.dev/welcome/" }));
  assert.strictEqual(r.ok, true); assert.strictEqual(env.log.rows.length, 1);
});

test("READER_DEADLINE で締め切りを変えられる", () => {
  const env = makeEnv({ READER_DEADLINE: "2999-12-31T23:59:59+09:00" });
  assert.strictEqual(post(env, booking({ campaign: "reader" })).ok, true);
});

test("面接申込（recruit）は今までどおり受け付ける", () => {
  const env = makeEnv();
  const r = post(env, { kind: "recruit", name: "テスト", phone: "0", email: "", area: "東京" });
  assert.strictEqual(r.ok, true); assert.strictEqual(env.log.rows.length, 1);
});

/* 4. 本物の処理のファイルに、つなぎ先の関数がちゃんとある */
test("つなぎ先の関数が .gs にある", () => {
  const src = ["ContractApply.gs", "ContractEvidence.gs"].map((f) => fs.readFileSync(path.join(ROOT, f), "utf8")).join("\n");
  for (const name of ["handleContractApply_", "handleContractReviewSign_", "handleContractOtpSend_", "handleContractReviewGet_", "handleContractVerify_"]) {
    assert.match(src, new RegExp("function " + name + "\\("), name);
  }
});

console.log(`\n${n} 件すべて通りました`);
