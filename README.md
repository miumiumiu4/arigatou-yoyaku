# 予約・契約の仕組み（arigatou-yoyaku）

例え話でいうと、**GitHub Pages＝看板（お客さんが見るページ）**、**Googleスプレッドシート＝帳簿（予約・契約の記録）**、**Apps Script（GAS）＝看板と帳簿をつなぐ受付係**、**PayPal＝集金係** です。

## 今の状態（2026-11-29 時点）

- **読者限定キャンペーン（`index.html`）は 2026-09-30 で終了**。今のご予約は `https://arigatou-booking.pages.dev/welcome/`（別リポジトリ arigatou-booking）。
- **採用ページは別リポジトリ arigatou-recruit に一本化**。このリポジトリの `recruit.html` は `https://miumiumiu4.github.io/arigatou-recruit/` へ移すだけのページ。
- **電子契約（申込み → 甲の確認・署名 → 乙の署名 → 署名済みPDF）** が今も動いている中心の機能。
- **受付係（GAS）は1つを共用**：このリポジトリのページ、arigatou-booking の予約ページ、arigatou-recruit の応募フォームが、同じ GAS に送っている。GAS を直すときは、ほかのリポジトリのページも壊さないか確かめる。
- **このリポジトリの `Code.gs` は控え**。本番の Apps Script のメインファイル「コード」の方が新しい（空き確認などが入っている）。`Code.gs` を丸ごと貼らず、足りない行だけを本番に足す。

## ファイル構成

| ファイル | 役割 |
|---|---|
| `index.html` | 読者限定キャンペーンの予約ページ（終了済み。締め切り後は今の予約ページへ移す） |
| `recruit.html` | 古い採用ページの住所。新しい採用ページ（arigatou-recruit）へ移す |
| `apply.html` | 契約の申込み（相手が入力 → `contract_apply`） |
| `contract.html` | 電子契約（甲が合言葉で作る／甲が申込みを確認して署名／乙が確認コードを受け取って署名） |
| `verify.html` | 署名済みPDFが書き換えられていないかを確かめる窓口（`contract_verify`） |
| `partner.html` | 紹介パートナーの登録（送り先は別の GAS） |
| `signup.html` | 古い登録ページの住所。`partner.html` へ移す |
| `Code.gs` | 受付係の入口（doPost / doGet）と予約・面接申込の記録、PayPal請求書（本番「コード」の控え） |
| `Contract.gs` | 電子契約の作成・署名・PDF |
| `ContractApply.gs` | 申込みから契約まで（`contract_apply`・`contract_review_get`・`contract_review_sign`） |
| `ContractEvidence.gs` | 確認コード（`contract_otp_send`）・契約ログ・タイムスタンプ・確かめる窓口（`contract_verify`） |
| `ContractTemplates.gs` | 契約書のひな形（合言葉が合ったときだけ画面に届く） |
| `zz_ContractKanae.gs` | 個別条件の契約書のひな形 |
| `minutes-saas/` | 議事録サービス（作りかけ・未公開） |
| `ever-check/` `ever-video/` | 点検メモ・台本などの資料 |

## 受付係（GAS）の入口の一覧

| 種類 | 名前 | 呼ぶページ | 処理 |
|---|---|---|---|
| POST `kind` | なし（予約） | index.html / arigatou-booking | `handleBooking_` |
| POST `kind` | `recruit` | arigatou-recruit | `handleRecruit_` |
| POST `kind` | `contract_templates` `contract_create` `contract_sign` `contract_edelivery` `contract_status` | contract.html | `Contract.gs` / `ContractEvidence.gs` |
| POST `kind` | `contract_apply` | apply.html | `handleContractApply_` |
| POST `kind` | `contract_review_sign` | contract.html?review=… | `handleContractReviewSign_` |
| POST `kind` | `contract_otp_send` | contract.html（確認コードを送る） | `handleContractOtpSend_` |
| GET `action` | `contract_get` | contract.html?id=… | `handleContractGet_` |
| GET `action` | `contract_review_get` | contract.html?review=… | `handleContractReviewGet_` |
| GET `action` | `contract_verify` | verify.html | `handleContractVerify_` |

- 処理のファイルがまだ Apps Script に貼られていないときは「この受付はまだ準備中です」と返す。
- 知らない `kind` は予約として記録しない（お客様に予約受付のメールが飛ばないように）。

---

以下は最初に作ったときの手順（控え）。

## STEP 1：帳簿（Googleスプレッドシート＋GAS）　所要 約15分

1. Googleドライブで **スプレッドシートを新規作成**。名前は「読者限定キャンペーン予約管理」など。
2. メニュー **拡張機能 → Apps Script** を開く。
3. 最初から入っているコードを全部消して、`Code.gs` の中身を貼り付け → 保存。
4. 上の関数選択で **`setup`** を選び **▶ 実行**。初回は「権限の確認」が出るので、自分のGoogleアカウントで許可（「詳細」→「安全ではないページに移動」→ 許可）。
   → シートに「予約」「紹介集計」「面接申込」の3枚が自動で作られます。
5. 左メニュー **プロジェクトの設定（歯車）→ スクリプト プロパティ** に追加：
   - `NOTIFY_EMAIL` ＝ 予約通知を受け取る自分のメールアドレス
   - `PAYPAL_ENV` ＝ `live`（テストするなら `sandbox`）
   - `PAYPAL_CLIENT_ID` ／ `PAYPAL_SECRET` ＝ STEP 2 で取得
6. **デプロイ → 新しいデプロイ → 種類：ウェブアプリ**
   - 説明：任意 ／ 実行ユーザー：**自分** ／ アクセスできるユーザー：**全員**
   - 「デプロイ」→ 表示される **ウェブアプリのURL（…/exec）** をコピー。これが受付係の住所です。
7. 左メニュー **トリガー（時計）→ トリガーを追加**
   - 関数：`checkPayPalPayments` ／ イベントのソース：時間主導型 ／ 1時間おき
   → PayPalで入金があると、予約シートの「支払い状況」が自動で「支払済」になり、紹介集計に反映されます。

> コードを直したあとは、**デプロイ → デプロイを管理 → 編集 → バージョン「新バージョン」→ デプロイ** が必要です（URLは変わりません）。

## STEP 2：集金係（PayPal請求書の自動送信）　所要 約10分

※ ここは公嗣さん自身のPayPalアカウントでの操作になるので、こちらでは代行できません。

1. PayPalの **ビジネスアカウント** でログイン。
2. https://developer.paypal.com/dashboard/ → **Apps & Credentials** → 右上を **Live** に切替 → **Create App**。
3. 作成したアプリの **Client ID** と **Secret** を、STEP 1-5 のスクリプトプロパティに貼る。
4. 動作確認：予約ページから「PayPal請求書」を選んでテスト予約 → 自分のメールに請求書が届けばOK。
   届かない場合は、予約シートの右端「メモ」列にエラー内容が書き込まれます。

自動でやっていること：予約フォーム送信 → 明細付きの請求書をPayPalで作成 → お客様のメールに送信 → 1時間おきに入金チェック → 支払済に更新。

## STEP 3：看板（GitHub Pages）　所要 約10分

### GitHubアカウントの有無を確認する
- https://github.com/login でログインを試す。パスワードリセットで自分のメールが見つかればアカウントあり。
- なければ https://github.com/signup で作成（無料）。※アカウント作成は公嗣さんご自身で行ってください。

### リポジトリを作って公開する
1. GitHub右上 **＋ → New repository**
   - Repository name：`arigatou-yoyaku`
   - Public を選択 → **Create repository**
2. 「uploading an existing file」のリンクをクリック → `index.html` `recruit.html` `README.md` をドラッグ＆ドロップ → **Commit changes**
   （`Code.gs` はスプレッドシート側にも貼り済みなので、バックアップとして置いておきます）
3. リポジトリの **Settings → Pages**
   - Source：Deploy from a branch ／ Branch：`main` ／ フォルダ：`/ (root)` → Save
4. 1〜2分待つと、`https://（ユーザー名）.github.io/arigatou-yoyaku/` で公開されます。
   - 予約ページ：`.../arigatou-yoyaku/` または `.../arigatou-yoyaku/index.html`
   - 募集ページ：`.../arigatou-yoyaku/recruit.html`（今は arigatou-recruit へ移すだけ）

### 貼り替える箇所（必須）
- `index.html` の `CONFIG.GAS_URL` に STEP 1-6 のURLを貼る（採用ページの送り先は arigatou-recruit 側）
- `index.html` の `CONFIG.PRICE_SET3`（3点セットの1台あたり料金）をHPの正規料金に合わせる
- GitHub上で編集する場合：ファイルを開く → 鉛筆アイコン → 修正 → Commit changes（数十秒で反映）

### Claude Codeと連携して今後の修正を任せる場合
Claude Codeの「リポジトリを選択」で `arigatou-yoyaku` を選べるようにするには、GitHubアプリの連携時にこのリポジトリへのアクセスを許可してください。連携後は「予約ページの文言を変えて」のような依頼で直接編集・公開できます。

---

## 運用のしかた

### 予約が入ったら
- `NOTIFY_EMAIL` に通知メールが届く → 「予約」シートを確認 → お客様に作業日を連絡 → 「作業確定日」列に入力
- 当日払いの方は、作業後に「支払い状況」を **支払済** に変更（プルダウン）

### 紹介料の管理
- 紹介者には、予約ページURLの末尾に `?ref=紹介者コード` を付けたリンクを渡す
  例：`https://xxx.github.io/arigatou-yoyaku/?ref=tanaka`
- 「紹介集計」シートのA列に紹介者コードを追加すると、予約件数・支払済件数・支払うべき紹介料（通常価格の20%、駐車場代除く）が自動集計されます
- 紹介料は「支払済」の予約だけが対象（未払い・キャンセルは含まれません）

### 面接申込が入ったら
- 「面接申込」シートに候補日3つが入るので、日程を決めて「面接日確定」列に記入 → 応募者へ連絡

### 締切
- `index.html` の `CONFIG.DEADLINE`（2026-09-30 23:59）を過ぎると、フォームが自動で「終了」表示になり、送信のときにも確かめて送らない
- GAS 側（`handleBooking_`）でも、読者限定ページから来た予約（`campaign: "reader"` か、ページの住所に `/arigatou-yoyaku/` を含む）だけ締め切りを見て断る。締め切りはスクリプトプロパティ `READER_DEADLINE` で変えられる（無ければ `Code.gs` の `READER_DEADLINE_DEFAULT`）。arigatou-booking からの予約には効かない


---

### 申込みから契約まで（2026-10-21 追加）
- 相手が `apply.html`（例 `https://miumiumiu4.github.io/arigatou-yoyaku/apply.html`。`?type=kamei` や `?type=gyomu` を付けると種類を選んだ状態で開く）で入力
- → 契約書の文面ができて、甲（スクリプトプロパティ `CONTRACT_OWNER_EMAIL`、無ければ `NOTIFY_EMAIL`）に「確認して署名する」リンクのメール
- → 甲が `contract.html?review=…&k=…` で文面を確認・必要なら直してサイン（合言葉は不要。リンクが鍵）→ 乙に署名依頼のメール
- → 乙が読み上げ動画を見て署名 → 署名済みPDFが双方に。「契約」シートと「契約申込み」シート（申込みの情報・状態・PDF）の両方が「署名済み」になる
- 文面を直した契約は題名に「（個別条件）」が付き、全員用の読み上げ動画は出ない
- 受付は `ContractApply.gs`。入口の振り分けは上の「受付係（GAS）の入口の一覧」のとおり（`Code.gs` に入っている。本番の「コード」に無ければ足す）

## 電子契約（contract.html）のセットアップ

例え話でいうと、**contract.html＝契約書を書いて判を押す机、Contract.gs＝押印済みの書類を封筒に入れて金庫（Googleドライブ）へしまう係**です。

1. Apps Script で **ファイル追加（＋）→ スクリプト** を作り、名前を `Contract` にして `Contract.gs` の中身を貼る。同じように `ContractTemplates` を作って `ContractTemplates.gs`（契約書の文面）を貼る。`Code.gs` は丸ごと貼らないでください（Apps Script側のメインファイル「コード」の方が新しく、空き確認などの機能が入っています）。`doPost` / `doGet` に上の「受付係（GAS）の入口の一覧」の振り分け行と `route_` 関数があるかだけ確かめ、無い行を足してください。
2. **プロジェクトの設定 → スクリプト プロパティ** に追加：
   - `CONTRACT_PASSCODE` ＝ 契約を作るときの合言葉（自分だけが知る文字列）
   - `SITE_URL` ＝ 公開URLの先頭（例 `https://ユーザー名.github.io/arigatou-yoyaku/`）
3. `setup` を再実行（「契約」シートが作られます）。初回はドライブ操作の権限追加を許可。
4. **デプロイ → デプロイを管理 → 編集 → 新バージョン** で再デプロイ（URLは変わりません）。
5. `contract.html` を GitHub にアップロード。`CONFIG.GAS_URL` は既存と同じURLでOK。

### 使い方
- 自分（甲）：`.../contract.html` を開く → 合言葉を入れる → 種類選択・項目入力 → 手書きサイン → 表示されたリンクを相手に送る（相手のメールにも自動送信）
- 契約書の文面は `ContractTemplates.gs` にあり、合言葉が合ったときだけ画面に届きます。公開ページのソースには文面が載りません。文面を変えたらApps Scriptに貼り直して新バージョンで再デプロイしてください。
- 相手（乙）：メールのURLを開く → 内容確認 → 手書きサイン → 完了
- 読み上げ動画：`contract.html` の `CONFIG.VIDEOS` に「契約書の題名に含まれる言葉 → YouTube の動画ID（限定公開）」を書くと、乙の署名画面にその動画が出て、**最後まで見るまで「同意して署名する」が押せません**。今はプレミアムプラン（`y92IX92fR_8`）とスタッフ用の業務委託契約書（`pghfMb3Fd9s`）。契約書の文面を変えたら動画も作り直す（作り方：`~/claude/keiyaku-audio/`）
- 署名済みPDFはドライブの「電子契約」フォルダに保管され、双方にメールで届きます。一覧は「契約」シートで確認できます。

### 手書きサインの仕組み
画面の枠を指（スマホ）やマウス（PC）でなぞるだけです。線は画像（PNG）として保存され、PDFに貼り込まれます。署名日時・メールアドレス・本文ハッシュ（改ざん検知）も記録されます。
※簡易的な合意記録です。重要な契約は専門家へ相談してください。
