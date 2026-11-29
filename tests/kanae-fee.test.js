/**
 * zz_ContractKanae.gs：金額をコードに書かず、スクリプトプロパティ KANAE_FEE から読むことの単体テスト。
 * 本番の GAS にはつながない。動かし方：node tests/kanae-fee.test.js （依存なし）
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

const ROOT = path.join(__dirname, "..");
const FAKE = "12,345"; // テスト用のにせの金額

function load(props) {
  const errors = [];
  const ctx = {
    console: { error: (m) => errors.push(m), log() {}, warn() {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (props || {})[k] || null }) },
    Utilities: { formatDate: () => "2026年11月30日" },
  };
  vm.createContext(ctx);
  for (const f of ["ContractTemplates.gs", "ContractApply.gs", "zz_ContractKanae.gs"]) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
  }
  return { ctx, errors };
}
let n = 0;
function test(name, fn) { fn(); n++; console.log("ok -", name); }

test("コードに金額の数字が書かれていない", () => {
  const src = fs.readFileSync(path.join(ROOT, "zz_ContractKanae.gs"), "utf8");
  const fee = /"k":"fee"[^\n]*/.exec(src)[0];
  assert.doesNotMatch(fee, /\d/, "fee の行に数字がある");
});

test("KANAE_FEE を入れると、その金額が欄の初期値と契約書に入る", () => {
  const { ctx, errors } = load({ KANAE_FEE: FAKE });
  assert.deepStrictEqual(errors, []);
  const tpl = vm.runInContext("CONTRACT_TEMPLATES.kanae", ctx);
  const fee = tpl.fields.find((f) => f.k === "fee");
  assert.strictEqual(fee.d, FAKE);
  // 甲の画面へは JSON で届く（handleContractTemplates_）。getter の値も入ること
  assert.strictEqual(JSON.parse(JSON.stringify(tpl)).fields.find((f) => f.k === "fee").d, FAKE);
  // 申込みから作る契約書（handleContractApply_ と同じ埋め方）
  const v = {}; tpl.fields.forEach((f) => { v[f.k] = f.d || ""; });
  const body = ctx.applyFill_(tpl.body, v, "甲", "乙");
  assert.match(body, /月額12,345円/);
  assert.strictEqual(vm.runInContext("APPLY_KINDS.kanae.tpl", ctx), "kanae");
});

test("KANAE_FEE を入れずに反映すると、金額が空になる（PR本文の注意のとおり）", () => {
  const { ctx } = load({});
  const tpl = vm.runInContext("CONTRACT_TEMPLATES.kanae", ctx);
  assert.strictEqual(tpl.fields.find((f) => f.k === "fee").d, "");
  const v = {}; tpl.fields.forEach((f) => { v[f.k] = f.d || ""; });
  assert.match(ctx.applyFill_(tpl.body, v, "甲", "乙"), /月額円/);
});

console.log(`\n${n} 件すべて通りました`);
