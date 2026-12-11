// Cloudflare Pages Functions (サーバー側処理)

export async function onRequest(context) {
  const { request, env, next } = context;

  // 環境変数から「今月のパスコード」と「先月のパスコード（月初猶予用・任意）」を取得
  // ※初期設定では "flow-2026-12" を仮設定していますが、管理画面からいつでも変更可能です
  const currentPass = env.CURRENT_PASSCODE || "flow-2026-12";
  const prevPass = env.PREV_PASSCODE || "";

  // 1. ログインフォームが送信（POST）されたときの処理
  if (request.method === "POST") {
    const formData = await request.formData();
    const inputPass = String(formData.get("passcode") || "").trim();

    if (inputPass && (inputPass === currentPass || (prevPass && inputPass === prevPass))) {
      // パスコードが一致したら、認証済みの印（Cookie）をブラウザに発行してリダイレクト
      // Cookieはサーバー側で検証するため改ざん不可。有効期限は7日間（更新されれば再ログイン）
      const token = await generateSessionToken(inputPass, env.SECRET_SALT || "project-flow-secret-salt");
      return new Response(null, {
        status: 302,
        headers: {
          "Location": "/",
          "Set-Cookie": `pf_session=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=604800`
        }
      });
    } else {
      // パスコード間違い
      return new Response(null, {
        status: 302,
        headers: { "Location": "/?error=1" }
      });
    }
  }

  // 2. ログアウト（ロック）リクエストの処理
  const url = new URL(request.url);
  if (url.searchParams.get("logout") === "1") {
    return new Response(null, {
      status: 302,
      headers: {
        "Location": "/",
        "Set-Cookie": "pf_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0"
      }
    });
  }

  // 3. 通常アクセス（GET）時のCookie検証
  const cookieHeader = request.headers.get("Cookie") || "";
  const match = cookieHeader.match(/pf_session=([a-f0-9]+)/);
  const sessionToken = match ? match[1] : "";

  const validCurrentToken = await generateSessionToken(currentPass, env.SECRET_SALT || "project-flow-secret-salt");
  const validPrevToken = prevPass ? await generateSessionToken(prevPass, env.SECRET_SALT || "project-flow-secret-salt") : "";

  if (sessionToken && (sessionToken === validCurrentToken || (validPrevToken && sessionToken === validPrevToken))) {
    // 認証済み！アプリ本体のHTMLを返す
    return new Response(getAppHtml(env.NOTE_URL || "https://note.com/"), {
      headers: {
        "Content-Type": "text/html; charset=UTF-8",
        "Cache-Control": "no-store"
      }
    });
  }

  // 未認証の場合は、そのまま index.html（ログイン画面）を表示
  return next();
}

// 改ざん防止用のトークン生成関数
async function generateSessionToken(passcode, salt) {
  const data = new TextEncoder().encode(passcode + ":" + salt);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
}

// =========================================================================
// ▼ 認証を突破した正規メンバーだけに配信されるアプリ本体HTML
// =========================================================================
function getAppHtml(noteUrl) {
  return `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>PROJECT FLOW — 動画編集者向け 案件・進行・請求・収益管理</title>
  <style>
    :root {
      --bg: #f5f3ee;
      --surface: #ffffff;
      --surface-2: #edeae2;
      --ink: #1c1b18;
      --muted: #65625a;
      --line: #dcd7cc;
      --accent: #1c1b18;
      --accent-ink: #ffffff;
      --ok: #1d6b47;
      --ok-bg: #e6f3ec;
      --warn: #8f4f0e;
      --warn-bg: #fcf0e1;
      --danger: #9e2a2b;
      --danger-bg: #fbeaea;
      --info: #1d4e78;
      --info-bg: #e7f0f8;
      --radius: 14px;
      --radius-sm: 9px;
      --shadow: 0 1px 2px rgba(28, 27, 24, 0.04), 0 8px 24px rgba(28, 27, 24, 0.04);
    }

    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: var(--bg);
      color: var(--ink);
      font-family: -apple-system, BlinkMacSystemFont, "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic", Meiryo, sans-serif;
      line-height: 1.55;
      -webkit-font-smoothing: antialiased;
    }

    button, input, select, textarea { font: inherit; color: inherit; }

    button {
      cursor: pointer;
      border: 1px solid var(--line);
      background: var(--surface);
      border-radius: var(--radius-sm);
      padding: 8px 13px;
      font-size: 13px;
      font-weight: 500;
      transition: background 0.14s ease, border-color 0.14s ease;
    }
    button:hover { background: var(--surface-2); border-color: #c5bfb2; }
    button.primary { background: var(--accent); color: var(--accent-ink); border-color: var(--accent); }
    button.primary:hover { background: #32302b; }
    button.ghost { border-color: transparent; background: transparent; }
    button.ghost:hover { background: var(--surface-2); }
    button.sm { padding: 5px 9px; font-size: 12px; border-radius: 7px; }
    button.danger { color: var(--danger); border-color: #e6c3c3; background: #fdf7f7; }
    button.danger:hover { background: var(--danger-bg); }
    button.timer-active { background: var(--danger-bg); color: var(--danger); border-color: #dfa8a8; font-weight: 700; }

    input, select, textarea {
      width: 100%;
      border: 1px solid var(--line);
      background: var(--surface);
      border-radius: var(--radius-sm);
      padding: 9px 11px;
      font-size: 14px;
    }
    input:focus, select:focus, textarea:focus { outline: none; border-color: var(--ink); }
    textarea { min-height: 88px; resize: vertical; }

    .app { max-width: 1120px; margin: 0 auto; padding: 18px 16px 80px; }

    .topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding-bottom: 15px;
      border-bottom: 1px solid var(--line);
      margin-bottom: 18px;
    }
    .brand-title { font-size: 18px; font-weight: 700; letter-spacing: 0.06em; }
    .brand-sub { font-size: 12px; color: var(--muted); }
    .topbar-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }

    .hamburger {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 8px 12px;
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: var(--radius-sm);
    }
    .hamburger-lines { display: grid; gap: 3.5px; width: 16px; }
    .hamburger-lines span { display: block; height: 1.8px; background: var(--ink); border-radius: 2px; }

    .goal-card {
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: var(--radius);
      padding: 13px 16px;
      margin-bottom: 14px;
      box-shadow: var(--shadow);
    }
    .goal-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
      font-size: 13px;
      margin-bottom: 8px;
    }
    .goal-bar { height: 7px; background: var(--surface-2); border-radius: 999px; overflow: hidden; }
    .goal-fill { height: 100%; background: var(--ok); border-radius: 999px; transition: width 0.25s ease; }

    .summary-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
      margin-bottom: 18px;
    }
    .stat {
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: var(--radius);
      padding: 14px 16px;
      box-shadow: var(--shadow);
    }
    .stat-label { font-size: 12px; color: var(--muted); margin-bottom: 5px; }
    .stat-value { font-size: 21px; font-weight: 700; letter-spacing: -0.01em; }
    .stat-note { font-size: 11.5px; color: var(--muted); margin-top: 4px; }

    .toolbar {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
      margin-bottom: 14px;
    }
    .toolbar input, .toolbar select { width: auto; padding: 8px 11px; font-size: 13px; }
    .toolbar input.search { flex: 1; min-width: 210px; }

    .project-list { display: grid; gap: 12px; }
    .card {
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: var(--radius);
      padding: 16px 18px;
      box-shadow: var(--shadow);
      display: grid;
      gap: 11px;
    }
    .card-head {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }
    .card-title-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .card-title { font-size: 16px; font-weight: 700; }
    .card-meta { font-size: 12.5px; color: var(--muted); display: flex; gap: 12px; flex-wrap: wrap; margin-top: 3px; }
    .card-right { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .price { font-size: 16.5px; font-weight: 700; }

    .badge {
      display: inline-flex;
      align-items: center;
      padding: 3px 9px;
      border-radius: 999px;
      font-size: 11.5px;
      font-weight: 600;
      border: 1px solid transparent;
      white-space: nowrap;
    }
    .st-相談中, .st-未着手 { background: var(--surface-2); color: var(--muted); }
    .st-編集中, .st-初稿提出済 { background: var(--info-bg); color: var(--info); }
    .st-修正中 { background: var(--warn-bg); color: var(--warn); }
    .st-納品済, .st-完了 { background: var(--ok-bg); color: var(--ok); }

    .pay-未請求 { background: var(--surface-2); color: var(--muted); border-color: var(--line); }
    .pay-請求済 { background: var(--warn-bg); color: var(--warn); border-color: #ebd2b0; }
    .pay-入金済 { background: var(--ok-bg); color: var(--ok); border-color: #bce0cd; }

    .tag-alert { background: var(--danger-bg); color: var(--danger); border-color: #e6bcbc; }
    .tag-soon { background: var(--warn-bg); color: var(--warn); border-color: #ebd2b0; }
    .tag-genre { background: var(--bg); color: var(--muted); border-color: var(--line); }

    details.brief-details {
      background: var(--bg);
      border: 1px solid var(--line);
      border-radius: var(--radius-sm);
      padding: 8px 12px;
      font-size: 13px;
    }
    details.brief-details summary {
      cursor: pointer;
      font-size: 12.5px;
      font-weight: 600;
      color: var(--muted);
      user-select: none;
    }
    .brief-content {
      margin-top: 8px;
      padding-top: 8px;
      border-top: 1px solid var(--line);
      white-space: pre-wrap;
      word-break: break-all;
    }
    .link-chips { display: flex; gap: 8px; flex-wrap: wrap; }
    .link-chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 12px;
      color: var(--info);
      text-decoration: none;
      background: var(--info-bg);
      padding: 3px 9px;
      border-radius: 6px;
    }

    .card-controls {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
      padding-top: 10px;
      border-top: 1px solid var(--line);
    }
    .control-group { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; font-size: 12.5px; }
    .control-group select { width: auto; padding: 5px 9px; font-size: 12.5px; }
    .stepper {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      background: var(--bg);
      padding: 2px 6px;
      border-radius: 8px;
      border: 1px solid var(--line);
    }
    .stepper button { padding: 2px 7px; font-size: 12.5px; }
    .timer-box {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: var(--bg);
      padding: 3px 8px;
      border-radius: 8px;
      border: 1px solid var(--line);
      font-variant-numeric: tabular-nums;
    }

    .drawer-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(28, 27, 24, 0.36);
      display: none;
      justify-content: flex-end;
      z-index: 40;
    }
    .drawer-backdrop.open { display: flex; }
    .drawer {
      width: min(430px, 92vw);
      height: 100%;
      background: var(--surface);
      border-left: 1px solid var(--line);
      padding: 18px 16px 40px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .drawer-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-bottom: 10px;
      border-bottom: 1px solid var(--line);
    }
    .menu-group { display: grid; gap: 7px; }
    .menu-group-title { font-size: 11.5px; font-weight: 700; color: var(--muted); letter-spacing: 0.04em; }
    .menu-item {
      width: 100%;
      text-align: left;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 10px 12px;
    }
    .menu-item small { display: block; color: var(--muted); font-size: 11.5px; font-weight: 400; margin-top: 2px; }

    .modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(28, 27, 24, 0.44);
      display: none;
      align-items: center;
      justify-content: center;
      padding: 14px;
      z-index: 50;
    }
    .modal-backdrop.open { display: flex; }
    .modal {
      width: min(700px, 100%);
      max-height: 90vh;
      overflow-y: auto;
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: var(--radius);
      padding: 20px;
      box-shadow: var(--shadow);
    }
    .modal-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 14px;
      padding-bottom: 10px;
      border-bottom: 1px solid var(--line);
    }
    .form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 11px; }
    .form-field { display: grid; gap: 4px; }
    .form-field.full { grid-column: 1 / -1; }
    .form-field label { font-size: 12px; font-weight: 600; color: var(--muted); }

    .preset-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .sub-card {
      border: 1px solid var(--line);
      border-radius: var(--radius-sm);
      padding: 12px;
      background: var(--bg);
      display: grid;
      gap: 6px;
    }

    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { padding: 9px 10px; border-bottom: 1px solid var(--line); text-align: left; }
    th { font-size: 11.5px; color: var(--muted); font-weight: 600; }

    .checklist { display: grid; gap: 8px; }
    .check-item {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 9px 11px;
      border: 1px solid var(--line);
      border-radius: var(--radius-sm);
      background: var(--bg);
      font-size: 13px;
    }
    .check-item input { width: 16px; height: 16px; accent-color: var(--ink); }
    .check-item.done span { text-decoration: line-through; color: var(--muted); }

    .doc-sheet {
      border: 1px solid #ccc;
      background: #fff;
      color: #111;
      padding: 28px;
      border-radius: 6px;
      font-size: 13px;
    }
    .doc-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #111;
      padding-bottom: 14px;
      margin-bottom: 18px;
    }
    .doc-title { font-size: 22px; font-weight: 700; letter-spacing: 0.12em; }
    .doc-total-box {
      background: #f4f4f4;
      padding: 12px 16px;
      font-size: 17px;
      font-weight: 700;
      margin: 14px 0;
      display: flex;
      justify-content: space-between;
    }

    .toast {
      position: fixed;
      bottom: 18px;
      left: 50%;
      transform: translateX(-50%) translateY(14px);
      background: var(--ink);
      color: #fff;
      padding: 9px 16px;
      border-radius: 999px;
      font-size: 13px;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.18s ease, transform 0.18s ease;
      z-index: 90;
    }
    .toast.show { opacity: 1; transform: translateX(-50%) translateY(0); }

    .empty {
      text-align: center;
      padding: 38px 18px;
      background: var(--surface);
      border: 1px dashed var(--line);
      border-radius: var(--radius);
      color: var(--muted);
    }

    #printArea { display: none; }

    @media (max-width: 820px) {
      .summary-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (max-width: 560px) {
      .form-grid, .preset-grid { grid-template-columns: 1fr; }
      .stat-value { font-size: 18px; }
      .toolbar input.search { width: 100%; }
    }
    @media print {
      body { background: #fff; }
      .app, .drawer-backdrop, .modal-backdrop, .toast { display: none !important; }
      #printArea { display: block !important; }
      #printArea .doc-sheet { border: none; padding: 0; }
    }
  </style>
</head>
<body>

  <div class="app">
    <header class="topbar">
      <div>
        <div class="brand-title">PROJECT FLOW</div>
        <div class="brand-sub">動画編集者向け 案件・進行・タイマー・請求一元管理</div>
      </div>
      <div class="topbar-actions">
        <button class="sm" id="quickMailBtn">依頼文から作成</button>
        <button class="primary sm" id="newProjectBtn">＋ 新規案件</button>
        <button class="hamburger" id="openDrawerBtn" aria-label="メニュー">
          <span class="hamburger-lines"><span></span><span></span><span></span></span>
          <span>メニュー</span>
        </button>
      </div>
    </header>

    <section class="goal-card">
      <div class="goal-row">
        <div>
          <strong>月間売上目標：</strong>
          <span id="goalText">¥0 / ¥100,000（0%）</span>
        </div>
        <div style="display:flex;align-items:center;gap:6px;">
          <span style="font-size:12px;color:var(--muted);">目標(円):</span>
          <input type="number" id="goalInput" style="width:110px;padding:4px 8px;font-size:12.5px;" step="5000" min="0" />
        </div>
      </div>
      <div class="goal-bar"><div class="goal-fill" id="goalFill" style="width:0%"></div></div>
    </section>

    <section class="summary-grid" id="summaryGrid"></section>

    <div class="toolbar">
      <input type="search" class="search" id="searchInput" placeholder="案件名・クライアント・ジャンル・依頼文から検索..." />
      <select id="statusFilter">
        <option value="ALL">全ステータス</option>
        <option value="相談中">相談中</option>
        <option value="未着手">未着手</option>
        <option value="編集中">編集中</option>
        <option value="初稿提出済">初稿提出済</option>
        <option value="修正中">修正中</option>
        <option value="納品済">納品済</option>
        <option value="完了">完了</option>
      </select>
      <select id="payFilter">
        <option value="ALL">全請求・入金状況</option>
        <option value="未入金すべて">未入金（未請求＋請求済）</option>
        <option value="未請求">未請求のみ</option>
        <option value="請求済">請求済（入金待ち）</option>
        <option value="入金済">入金済</option>
      </select>
      <select id="sortSelect">
        <option value="dueAsc">納期が近い順</option>
        <option value="feeDesc">報酬が高い順</option>
        <option value="hourlyAsc">実質時給が低い順</option>
        <option value="revDesc">修正回数が多い順</option>
      </select>
    </div>

    <main class="project-list" id="projectList"></main>
  </div>

  <!-- 右上三本線ドロワーメニュー -->
  <div class="drawer-backdrop" id="drawerBackdrop">
    <aside class="drawer">
      <div class="drawer-head">
        <strong>機能メニュー</strong>
        <button class="sm ghost" id="closeDrawerBtn">✕ 閉じる</button>
      </div>

      <div class="menu-group">
        <div class="menu-group-title">作成・プリセット</div>
        <button class="menu-item" data-menu="presets">
          <div>ジャンル別プリセット＆独自追加<small>YouTube長尺・ショート・企業案件・インタビュー</small></div>
          <span>→</span>
        </button>
        <button class="menu-item" data-menu="quickMail">
          <div>依頼メール・DM自動読み取り作成<small>文面から案件名・報酬・納期・修正枠を抽出</small></div>
          <span>→</span>
        </button>
      </div>

      <div class="menu-group">
        <div class="menu-group-title">書類発行・クライアント連絡</div>
        <button class="menu-item" data-menu="issuer">
          <div>見積書・請求書の自分の情報設定<small>屋号・振込先口座・登録番号・源泉徴収設定</small></div>
          <span>→</span>
        </button>
        <button class="menu-item" data-menu="templates">
          <div>案件連動・連絡定型文ジェネレーター<small>選んだ案件の金額や納期を自動挿入してコピー</small></div>
          <span>→</span>
        </button>
        <button class="menu-item" data-menu="checklist">
          <div>納品前クオリティチェックリスト<small>テロップ・音量・書き出し設定・規約確認</small></div>
          <span>→</span>
        </button>
      </div>

      <div class="menu-group">
        <div class="menu-group-title">収益・単価・赤字リスク分析</div>
        <button class="menu-item" data-menu="clientReport">
          <div>クライアント別 売上・未入金レポート<small>取引先ごとの件数・売上・未回収額・平均時給</small></div>
          <span>→</span>
        </button>
        <button class="menu-item" data-menu="hourlyCheck">
          <div>実質時給・修正超過（赤字リスク）診断<small>目標時給を下回る案件や修正過多の案件を可視化</small></div>
          <span>→</span>
        </button>
      </div>

      <div class="menu-group">
        <div class="menu-group-title">note月額運用・データ保護・ロック</div>
        <button class="menu-item" data-menu="noteMonthly">
          <div>note月額プラン設定＆紹介文作成<small>定期購読の案内文をワンタップ生成</small></div>
          <span>→</span>
        </button>
        <button class="menu-item" data-menu="exportJson">
          <div>JSONバックアップ保存<small>すべての案件と設定をファイルに保存</small></div>
          <span>↓</span>
        </button>
        <button class="menu-item" data-menu="importJson">
          <div>JSONバックアップから復元<small>保存したファイルを読み込んで復元</small></div>
          <span>↑</span>
        </button>
        <button class="menu-item" data-menu="exportCsv">
          <div>CSV出力（スプレッドシート・確定申告用）<small>案件・報酬・入金一覧をCSV書き出し</small></div>
          <span>↓</span>
        </button>
        <button class="menu-item" data-menu="lockNow">
          <div>ログアウト（画面をロック）<small>パスコード入力画面へ戻る</small></div>
          <span>🔒</span>
        </button>
        <button class="menu-item danger" data-menu="resetSample">
          <div>初期サンプルデータに戻す<small>動作テスト用の初期状態にリセット</small></div>
          <span>↺</span>
        </button>
      </div>
    </aside>
  </div>

  <input type="file" id="importFileInput" accept=".json" style="display:none" />

  <div class="modal-backdrop" id="modalBackdrop">
    <div class="modal" id="modalBox"></div>
  </div>

  <div id="printArea"></div>
  <div class="toast" id="toast"></div>

  <script>
    const PROJECTS_KEY = "pf_pro_projects_v2";
    const SETTINGS_KEY = "pf_pro_settings_v2";

    const DEFAULT_PRESETS = [
      {
        name: "YouTube長尺（10〜20分）",
        genre: "YouTube長尺",
        fee: 15000,
        estHours: 7,
        freeRevLimit: 2,
        brief: "【構成】フルカット・要点テロップ・BGM/SE挿入\\n【納品形式】1920x1080 mp4\\n【修正規定】初稿後2回まで無料"
      },
      {
        name: "縦型ショート（TikTok / Reels / Shorts）",
        genre: "ショート動画",
        fee: 4500,
        estHours: 1.5,
        freeRevLimit: 1,
        brief: "【尺】60秒以内（1080x1920）\\n【要点】冒頭2秒フック強調・フル字幕・テンポ重視カット"
      },
      {
        name: "企業PR・採用インタビュー動画",
        genre: "企業案件",
        fee: 45000,
        estHours: 14,
        freeRevLimit: 2,
        brief: "【用途】コーポレートサイト・採用ページ掲載\\n【注意】フォント・ブランドカラー規定厳守、ノイズ除去、請求書払い"
      },
      {
        name: "対談・セミナー・イベントダイジェスト",
        genre: "インタビュー",
        fee: 22000,
        estHours: 8,
        freeRevLimit: 2,
        brief: "【要点】マルチカメラ切り替え・話者別テロップ色分け・音声レベル均一化"
      }
    ];

    function offsetDate(days) {
      const d = new Date();
      d.setDate(d.getDate() + days);
      return d.toISOString().slice(0, 10);
    }

    const SAMPLE_PROJECTS = [
      {
        id: "prj_1",
        title: "12月度 ビジネス解説動画 #18",
        client: "佐藤ビジネスCH様",
        genre: "YouTube長尺",
        status: "編集中",
        dueDate: offsetDate(3),
        fee: 16000,
        revisions: 1,
        freeRevLimit: 2,
        payStatus: "未請求",
        elapsedSec: 5 * 3600 + 1800,
        timerStartedAt: null,
        assetUrl: "https://drive.google.com/",
        deliveryUrl: "",
        inquiry: "件名：12月3本目の編集依頼\\n納期：3日後21時まで\\n報酬：16,000円\\n備考：冒頭30秒のダイジェスト部分は効果音を少し華やかにお願いします。"
      },
      {
        id: "prj_2",
        title: "新サービス紹介ショート 3本セット",
        client: "株式会社KAZE",
        genre: "ショート動画",
        status: "修正中",
        dueDate: offsetDate(1),
        fee: 15000,
        revisions: 3,
        freeRevLimit: 2,
        payStatus: "請求済",
        elapsedSec: 6 * 3600 + 900,
        timerStartedAt: null,
        assetUrl: "",
        deliveryUrl: "",
        inquiry: "DM依頼内容：\\n縦型45秒×3本。無料修正2回までで合意済み。\\n3回目の追加修正（最終カットのCTA差し替え）が発生中。"
      },
      {
        id: "prj_3",
        title: "採用サイト用 社員インタビュー本編",
        client: "株式会社ミライ製作所",
        genre: "企業案件",
        status: "完了",
        dueDate: offsetDate(-5),
        fee: 48000,
        revisions: 1,
        freeRevLimit: 2,
        payStatus: "入金済",
        elapsedSec: 12 * 3600,
        timerStartedAt: null,
        assetUrl: "",
        deliveryUrl: "",
        inquiry: "メール依頼：\\n採用ページ掲載用（約4分）。月末締め翌月末払い。ロゴガイドライン添付あり。"
      }
    ];

    const DEFAULT_SETTINGS = {
      goalAmount: 100000,
      targetHourly: 2000,
      customPresets: [],
      checklistDone: {},
      issuer: {
        name: "映像制作 スタジオ名 / 氏名",
        email: "contact@example.com",
        regNo: "",
        bank: "〇〇銀行 〇〇支店 普通 1234567 口座名義：ヤマダ タロウ",
        defaultTax: true,
        defaultWithholding: false
      },
      notePlan: {
        planName: "PROJECT FLOW 月額メンバーシップ",
        price: "月額 1,480円",
        url: "${noteUrl}",
        perks: "・月替わりパスコードによる専用ツールの継続利用\\n・毎月の新プリセット＆営業・連絡定型文アップデート\\n・機能リクエスト受付"
      }
    };

    let projects = loadProjects();
    let settings = loadSettings();

    function loadProjects() {
      try {
        const raw = localStorage.getItem(PROJECTS_KEY);
        if (!raw) return JSON.parse(JSON.stringify(SAMPLE_PROJECTS));
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : JSON.parse(JSON.stringify(SAMPLE_PROJECTS));
      } catch {
        return JSON.parse(JSON.stringify(SAMPLE_PROJECTS));
      }
    }

    function loadSettings() {
      try {
        const raw = localStorage.getItem(SETTINGS_KEY);
        if (!raw) return JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
        return Object.assign(JSON.parse(JSON.stringify(DEFAULT_SETTINGS)), JSON.parse(raw));
      } catch {
        return JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
      }
    }

    function saveProjects() { localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects)); }
    function saveSettings() { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); }

    function showToast(msg) {
      const el = document.getElementById("toast");
      el.textContent = msg;
      el.classList.add("show");
      clearTimeout(showToast._t);
      showToast._t = setTimeout(() => el.classList.remove("show"), 2300);
    }

    function yen(n) { return "¥" + Math.round(Number(n || 0)).toLocaleString("ja-JP"); }

    function esc(str) {
      return String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }

    function getTotalSec(p) {
      const base = Number(p.elapsedSec || 0);
      if (!p.timerStartedAt) return base;
      return base + Math.max(0, Math.floor((Date.now() - p.timerStartedAt) / 1000));
    }

    function formatHMS(sec) {
      const s = Math.max(0, Math.floor(sec));
      const h = Math.floor(s / 3600);
      const m = Math.floor((s % 3600) / 60);
      const r = s % 60;
      return \`\${String(h).padStart(2, "0")}:\${String(m).padStart(2, "0")}:\${String(r).padStart(2, "0")}\`;
    }

    function getHourlyRate(p) {
      const hrs = getTotalSec(p) / 3600;
      if (hrs <= 0.05) return null;
      return Math.round(Number(p.fee || 0) / hrs);
    }

    function getDueBadge(dueDate, status) {
      if (!dueDate || status === "納品済" || status === "完了") return "";
      const today = new Date().toISOString().slice(0, 10);
      const diff = Math.round((new Date(dueDate) - new Date(today)) / 86400000);
      if (diff < 0) return \`<span class="badge tag-alert">期限超過 \${Math.abs(diff)}日</span>\`;
      if (diff === 0) return \`<span class="badge tag-alert">本日納期</span>\`;
      if (diff <= 3) return \`<span class="badge tag-soon">あと\${diff}日</span>\`;
      return "";
    }

    function renderGoalAndSummary() {
      const totalFee = projects.reduce((s, p) => s + Number(p.fee || 0), 0);
      const paidFee = projects.filter(p => p.payStatus === "入金済").reduce((s, p) => s + Number(p.fee || 0), 0);
      const billedFee = projects.filter(p => p.payStatus === "請求済").reduce((s, p) => s + Number(p.fee || 0), 0);
      const unbilledFee = totalFee - paidFee - billedFee;
      const activeCount = projects.filter(p => p.status !== "完了").length;
      const overRevCount = projects.filter(p => Number(p.revisions || 0) > Number(p.freeRevLimit ?? 2)).length;

      const goal = Number(settings.goalAmount || 100000);
      const pct = goal > 0 ? Math.min(100, Math.round((totalFee / goal) * 100)) : 0;
      const remain = Math.max(0, goal - totalFee);
      document.getElementById("goalInput").value = goal;
      document.getElementById("goalText").textContent =
        \`\${yen(totalFee)} / \${yen(goal)}（\${pct}%\${remain > 0 ? "・あと" + yen(remain) : "・達成！"}）\`;
      document.getElementById("goalFill").style.width = pct + "%";

      document.getElementById("summaryGrid").innerHTML = \`
        <div class="stat">
          <div class="stat-label">見込み売上合計</div>
          <div class="stat-value">\${yen(totalFee)}</div>
          <div class="stat-note">全 \${projects.length} 案件</div>
        </div>
        <div class="stat">
          <div class="stat-label">入金済み</div>
          <div class="stat-value">\${yen(paidFee)}</div>
          <div class="stat-note">受取完了分</div>
        </div>
        <div class="stat">
          <div class="stat-label">未回収（未請求＋請求済）</div>
          <div class="stat-value">\${yen(unbilledFee + billedFee)}</div>
          <div class="stat-note">未請求 \${yen(unbilledFee)} / 請求済 \${yen(billedFee)}</div>
        </div>
        <div class="stat">
          <div class="stat-label">進行中案件</div>
          <div class="stat-value">\${activeCount} 件</div>
          <div class="stat-note">\${overRevCount > 0 ? \`修正枠超過 \${overRevCount}件あり\` : "修正枠超過なし"}</div>
        </div>
      \`;
    }

    function getFilteredProjects() {
      const q = document.getElementById("searchInput").value.trim().toLowerCase();
      const st = document.getElementById("statusFilter").value;
      const pay = document.getElementById("payFilter").value;
      const sort = document.getElementById("sortSelect").value;

      const list = projects.filter(p => {
        if (st !== "ALL" && p.status !== st) return false;
        if (pay === "未入金すべて" && p.payStatus === "入金済") return false;
        if (pay === "未請求" && p.payStatus !== "未請求") return false;
        if (pay === "請求済" && p.payStatus !== "請求済") return false;
        if (pay === "入金済" && p.payStatus !== "入金済") return false;
        if (q) {
          const hay = \`\${p.title} \${p.client} \${p.genre} \${p.inquiry}\`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      list.sort((a, b) => {
        if (sort === "dueAsc") return (a.dueDate || "9999-99-99").localeCompare(b.dueDate || "9999-99-99");
        if (sort === "feeDesc") return Number(b.fee || 0) - Number(a.fee || 0);
        if (sort === "hourlyAsc") return (getHourlyRate(a) ?? 999999) - (getHourlyRate(b) ?? 999999);
        if (sort === "revDesc") return Number(b.revisions || 0) - Number(a.revisions || 0);
        return 0;
      });
      return list;
    }

    function renderProjects() {
      renderGoalAndSummary();
      const list = getFilteredProjects();
      const el = document.getElementById("projectList");

      if (!list.length) {
        el.innerHTML = \`<div class="empty">該当する案件がありません。右上の「＋ 新規案件」や「依頼文から作成」から登録できます。</div>\`;
        return;
      }

      el.innerHTML = list.map(p => {
        const sec = getTotalSec(p);
        const hourly = getHourlyRate(p);
        const overRev = Number(p.revisions || 0) - Number(p.freeRevLimit ?? 2);
        const isLowHourly = hourly !== null && hourly < Number(settings.targetHourly || 2000);

        return \`
          <article class="card">
            <div class="card-head">
              <div>
                <div class="card-title-row">
                  <span class="card-title">\${esc(p.title)}</span>
                  <span class="badge tag-genre">\${esc(p.genre || "動画編集")}</span>
                  \${getDueBadge(p.dueDate, p.status)}
                  \${overRev > 0 ? \`<span class="badge tag-alert">無料修正超過 +\${overRev}回</span>\` : ""}
                </div>
                <div class="card-meta">
                  <span>クライアント：<strong>\${esc(p.client || "未設定")}</strong></span>
                  <span>納期：\${esc(p.dueDate || "未定")}</span>
                  <span data-hourly-id="\${esc(p.id)}" style="\${isLowHourly ? "color:var(--danger);font-weight:600;" : ""}">
                    実質時給：\${hourly !== null ? yen(hourly) + "/h" : "未計測"}
                  </span>
                </div>
              </div>
              <div class="card-right">
                <span class="price">\${yen(p.fee)}</span>
                <span class="badge st-\${esc(p.status)}">\${esc(p.status)}</span>
                <button class="sm badge pay-\${esc(p.payStatus)}" data-cycle-pay="\${esc(p.id)}" title="クリックで 未請求→請求済→入金済 を切替">
                  \${esc(p.payStatus)} ↻
                </button>
              </div>
            </div>

            \${(p.assetUrl || p.deliveryUrl) ? \`
              <div class="link-chips">
                \${p.assetUrl ? \`<a class="link-chip" href="\${esc(p.assetUrl)}" target="_blank" rel="noopener">素材フォルダ ↗</a>\` : ""}
                \${p.deliveryUrl ? \`<a class="link-chip" href="\${esc(p.deliveryUrl)}" target="_blank" rel="noopener">納品先URL ↗</a>\` : ""}
              </div>
            \` : ""}

            \${p.inquiry ? \`
              <details class="brief-details">
                <summary>依頼連絡・ブリーフ・条件メモを表示</summary>
                <div class="brief-content">\${esc(p.inquiry)}</div>
                <div style="margin-top:8px;display:flex;justify-content:flex-end;">
                  <button type="button" class="sm" data-copy-inquiry="\${esc(p.id)}">依頼文をコピー</button>
                </div>
              </details>
            \` : ""}

            <div class="card-controls">
              <div class="control-group">
                <select data-status-id="\${esc(p.id)}">
                  \${["相談中", "未着手", "編集中", "初稿提出済", "修正中", "納品済", "完了"].map(s =>
                    \`<option value="\${s}" \${p.status === s ? "selected" : ""}>\${s}</option>\`
                  ).join("")}
                </select>

                <div class="stepper">
                  <span>修正</span>
                  <button type="button" data-rev-dec="\${esc(p.id)}">-</button>
                  <strong>\${Number(p.revisions || 0)}/\${Number(p.freeRevLimit ?? 2)}回</strong>
                  <button type="button" data-rev-inc="\${esc(p.id)}">+</button>
                </div>

                <div class="timer-box">
                  <span data-timer-id="\${esc(p.id)}">\${formatHMS(sec)}</span>
                  <button type="button" class="sm \${p.timerStartedAt ? "timer-active" : ""}" data-toggle-timer="\${esc(p.id)}">
                    \${p.timerStartedAt ? "■ 停止" : "▶ 計測"}
                  </button>
                </div>
              </div>

              <div class="control-group">
                <button type="button" class="sm" data-doc="\${esc(p.id)}">見積・請求書</button>
                <button type="button" class="sm" data-dup="\${esc(p.id)}">複製</button>
                <button type="button" class="sm" data-edit="\${esc(p.id)}">編集</button>
                <button type="button" class="sm danger" data-del="\${esc(p.id)}">削除</button>
              </div>
            </div>
          </article>
        \`;
      }).join("");
    }

    setInterval(() => {
      for (const p of projects) {
        if (p.timerStartedAt) {
          const tEl = document.querySelector(\`[data-timer-id="\${p.id}"]\`);
          const hEl = document.querySelector(\`[data-hourly-id="\${p.id}"]\`);
          if (tEl) tEl.textContent = formatHMS(getTotalSec(p));
          if (hEl) {
            const hr = getHourlyRate(p);
            hEl.textContent = "実質時給：" + (hr !== null ? yen(hr) + "/h" : "計測中");
          }
        }
      }
    }, 1000);

    function openModal(html) {
      document.getElementById("modalBox").innerHTML = html;
      document.getElementById("modalBackdrop").classList.add("open");
    }
    function closeModal() { document.getElementById("modalBackdrop").classList.remove("open"); }
    function openDrawer() { document.getElementById("drawerBackdrop").classList.add("open"); }
    function closeDrawer() { document.getElementById("drawerBackdrop").classList.remove("open"); }

    function openProjectForm(existing = null, preset = null) {
      const p = existing || {
        id: "prj_" + Date.now(),
        title: preset?.name || "",
        client: preset?.client || "",
        genre: preset?.genre || "YouTube長尺",
        status: "未着手",
        dueDate: preset?.dueDate || "",
        fee: preset?.fee ?? 15000,
        revisions: 0,
        freeRevLimit: preset?.freeRevLimit ?? 2,
        payStatus: "未請求",
        elapsedSec: (preset?.estHours ? Number(preset.estHours) * 3600 : 0),
        timerStartedAt: null,
        assetUrl: preset?.assetUrl || "",
        deliveryUrl: "",
        inquiry: preset?.brief || ""
      };

      const hoursVal = Math.round((getTotalSec(p) / 3600) * 100) / 100;

      openModal(\`
        <div class="modal-head">
          <strong>\${existing ? "案件を編集" : "新規案件を登録"}</strong>
          <button class="sm ghost" id="mClose">✕</button>
        </div>
        <form id="prjForm" class="form-grid">
          <div class="form-field full">
            <label>案件名 *</label>
            <input type="text" name="title" value="\${esc(p.title)}" required placeholder="例：〇〇CH様 12月度長尺編集 #15" />
          </div>
          <div class="form-field">
            <label>クライアント名</label>
            <input type="text" name="client" value="\${esc(p.client)}" placeholder="例：株式会社〇〇 / 〇〇様" />
          </div>
          <div class="form-field">
            <label>ジャンル</label>
            <input type="text" name="genre" value="\${esc(p.genre)}" placeholder="YouTube長尺 / ショート動画 / 企業案件" />
          </div>
          <div class="form-field">
            <label>進行ステータス</label>
            <select name="status">
              \${["相談中", "未着手", "編集中", "初稿提出済", "修正中", "納品済", "完了"].map(s =>
                \`<option value="\${s}" \${p.status === s ? "selected" : ""}>\${s}</option>\`
              ).join("")}
            </select>
          </div>
          <div class="form-field">
            <label>納期</label>
            <input type="date" name="dueDate" value="\${esc(p.dueDate)}" />
          </div>
          <div class="form-field">
            <label>報酬額（円）</label>
            <input type="number" name="fee" value="\${Number(p.fee || 0)}" min="0" step="100" />
          </div>
          <div class="form-field">
            <label>請求・入金状況</label>
            <select name="payStatus">
              \${["未請求", "請求済", "入金済"].map(s =>
                \`<option value="\${s}" \${p.payStatus === s ? "selected" : ""}>\${s}</option>\`
              ).join("")}
            </select>
          </div>
          <div class="form-field">
            <label>現在の修正回数 / 無料修正上限</label>
            <div style="display:flex;gap:6px;">
              <input type="number" name="revisions" value="\${Number(p.revisions || 0)}" min="0" />
              <input type="number" name="freeRevLimit" value="\${Number(p.freeRevLimit ?? 2)}" min="0" />
            </div>
          </div>
          <div class="form-field">
            <label>累計作業時間（時間・手動補正可）</label>
            <input type="number" name="hours" value="\${hoursVal}" min="0" step="0.25" />
          </div>
          <div class="form-field">
            <label>素材フォルダURL</label>
            <input type="url" name="assetUrl" value="\${esc(p.assetUrl)}" placeholder="https://..." />
          </div>
          <div class="form-field full">
            <label>納品先URL</label>
            <input type="url" name="deliveryUrl" value="\${esc(p.deliveryUrl)}" placeholder="https://..." />
          </div>
          <div class="form-field full">
            <label>依頼連絡・ブリーフ（メール／DM／レギュレーション全文）</label>
            <textarea name="inquiry" id="inqBox" placeholder="クライアントからの依頼メールやDMをそのまま貼り付けて保存できます">\${esc(p.inquiry)}</textarea>
            <div style="display:flex;gap:8px;margin-top:4px;flex-wrap:wrap;">
              <button type="button" class="sm" id="clipPasteBtn">クリップボードから貼付</button>
              <button type="button" class="sm" id="trimLinesBtn">余分な空行を整える</button>
            </div>
          </div>
          <div class="form-field full" style="display:flex;justify-content:flex-end;gap:8px;margin-top:6px;">
            <button type="button" id="mCancel">キャンセル</button>
            <button type="submit" class="primary">\${existing ? "保存する" : "案件を追加"}</button>
          </div>
        </form>
      \`);

      document.getElementById("mClose").onclick = closeModal;
      document.getElementById("mCancel").onclick = closeModal;
      document.getElementById("clipPasteBtn").onclick = async () => {
        try {
          const t = await navigator.clipboard.readText();
          if (t) {
            const box = document.getElementById("inqBox");
            box.value = box.value ? box.value + "\\n\\n" + t : t;
            showToast("貼り付けました");
          }
        } catch {
          showToast("手動（Ctrl+V / 長押し）で貼り付けてください");
        }
      };
      document.getElementById("trimLinesBtn").onclick = () => {
        const box = document.getElementById("inqBox");
        box.value = box.value.replace(/\\n{3,}/g, "\\n\\n").trim();
        showToast("空行を整理しました");
      };

      document.getElementById("prjForm").onsubmit = (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const item = {
          id: p.id,
          title: String(fd.get("title") || "").trim(),
          client: String(fd.get("client") || "").trim(),
          genre: String(fd.get("genre") || "").trim() || "動画編集",
          status: String(fd.get("status") || "未着手"),
          dueDate: String(fd.get("dueDate") || ""),
          fee: Number(fd.get("fee") || 0),
          payStatus: String(fd.get("payStatus") || "未請求"),
          revisions: Number(fd.get("revisions") || 0),
          freeRevLimit: Number(fd.get("freeRevLimit") ?? 2),
          elapsedSec: Math.round(Number(fd.get("hours") || 0) * 3600),
          timerStartedAt: null,
          assetUrl: String(fd.get("assetUrl") || "").trim(),
          deliveryUrl: String(fd.get("deliveryUrl") || "").trim(),
          inquiry: String(fd.get("inquiry") || "").trim()
        };
        const idx = projects.findIndex(x => x.id === p.id);
        if (idx >= 0) projects[idx] = item;
        else projects.unshift(item);
        saveProjects();
        renderProjects();
        closeModal();
        showToast(existing ? "案件を更新しました" : "新規案件を登録しました");
      };
    }

    function openQuickMailModal() {
      openModal(\`
        <div class="modal-head">
          <strong>依頼メール・DMから自動読み取り作成</strong>
          <button class="sm ghost" id="mClose">✕</button>
        </div>
        <p style="font-size:13px;color:var(--muted);margin-top:0;">
          クライアントのメールやDMをそのまま貼り付けると、件名・報酬金額・納期・修正回数・URLを自動抽出して登録画面へ進みます。
        </p>
        <div class="form-field">
          <label>依頼メール・チャット文面</label>
          <textarea id="rawMail" style="min-height:160px;" placeholder="例：\\n件名：YouTube解説動画の編集依頼\\n納期：12月25日\\nご予算：18,000円\\n修正は2回まで想定しております。"></textarea>
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:14px;">
          <button type="button" id="mCancel">キャンセル</button>
          <button type="button" class="primary" id="parseMailBtn">内容を抽出してフォームへ →</button>
        </div>
      \`);
      document.getElementById("mClose").onclick = closeModal;
      document.getElementById("mCancel").onclick = closeModal;
      document.getElementById("parseMailBtn").onclick = () => {
        const raw = document.getElementById("rawMail").value.trim();
        const lines = raw.split("\\n").map(l => l.trim()).filter(Boolean);
        const subjectMatch = raw.match(/(?:件名|タイトル|案件名)[:：]\\s*(.+)/);
        const title = subjectMatch ? subjectMatch[1].trim() : (lines[0] || "新規依頼案件").slice(0, 42);

        const feeMatch = raw.match(/(?:報酬|予算|金額|単価)[:：]?\\s*[¥￥]?\\s*([0-9,]{3,9})\\s*円?/) || raw.match(/([0-9]{1,3}(?:,[0-9]{3})+)\\s*円/);
        const fee = feeMatch ? Number(feeMatch[1].replace(/,/g, "")) : 15000;

        const revMatch = raw.match(/修正[^\\d\\n]{0,6}(\\d+)\\s*回/);
        const freeRevLimit = revMatch ? Number(revMatch[1]) : 2;

        const urlMatch = raw.match(/https?:\\/\\/[^\\s ]+/);
        const assetUrl = urlMatch ? urlMatch[0] : "";

        let dueDate = "";
        const isoMatch = raw.match(/(202\\d)[-\\/年](\\d{1,2})[-\\/月](\\d{1,2})/);
        const mdMatch = raw.match(/(\\d{1,2})\\s*[\\/月]\\s*(\\d{1,2})\\s*日?/);
        if (isoMatch) {
          dueDate = \`\${isoMatch[1]}-\${String(isoMatch[2]).padStart(2, "0")}-\${String(isoMatch[3]).padStart(2, "0")}\`;
        } else if (mdMatch) {
          const yr = new Date().getFullYear();
          dueDate = \`\${yr}-\${String(mdMatch[1]).padStart(2, "0")}-\${String(mdMatch[2]).padStart(2, "0")}\`;
        }

        closeModal();
        openProjectForm(null, {
          name: title,
          genre: raw.includes("ショート") || raw.includes("縦型") ? "ショート動画" : "動画編集",
          fee,
          dueDate,
          freeRevLimit,
          assetUrl,
          estHours: 0,
          brief: raw
        });
      };
    }

    function openPresetsModal() {
      const allPresets = [...DEFAULT_PRESETS, ...(settings.customPresets || [])];
      openModal(\`
        <div class="modal-head">
          <strong>ジャンル別プリセット</strong>
          <button class="sm ghost" id="mClose">✕</button>
        </div>
        <div class="preset-grid" style="margin-bottom:16px;">
          \${allPresets.map((pr, idx) => \`
            <div class="sub-card">
              <strong>\${esc(pr.name)}</strong>
              <span style="font-size:12px;color:var(--muted);">報酬 \${yen(pr.fee)} / 無料修正 \${pr.freeRevLimit ?? 2}回</span>
              <div style="display:flex;gap:6px;margin-top:4px;">
                <button type="button" class="sm primary" data-pick-preset="\${idx}">この条件で作成</button>
                \${idx >= DEFAULT_PRESETS.length ? \`<button type="button" class="sm danger" data-del-preset="\${idx - DEFAULT_PRESETS.length}">削除</button>\` : ""}
              </div>
            </div>
          \`).join("")}
        </div>
        <details class="brief-details">
          <summary>＋ 自分専用のプリセットを新規追加する</summary>
          <form id="addPresetForm" class="form-grid" style="margin-top:10px;">
            <div class="form-field"><label>プリセット名 *</label><input name="name" required placeholder="例：切り抜き10本パック" /></div>
            <div class="form-field"><label>ジャンル</label><input name="genre" value="切り抜き" /></div>
            <div class="form-field"><label>標準報酬（円）</label><input type="number" name="fee" value="20000" /></div>
            <div class="form-field"><label>無料修正回数</label><input type="number" name="freeRevLimit" value="2" /></div>
            <div class="form-field full"><label>定型ブリーフ・条件メモ</label><textarea name="brief" style="min-height:60px;"></textarea></div>
            <div class="form-field full"><button type="submit" class="sm primary">マイプリセットに保存</button></div>
          </form>
        </details>
      \`);

      document.getElementById("mClose").onclick = closeModal;
      document.querySelectorAll("[data-pick-preset]").forEach(b => {
        b.onclick = () => {
          const pr = allPresets[Number(b.dataset.pickPreset)];
          closeModal();
          openProjectForm(null, pr);
        };
      });
      document.querySelectorAll("[data-del-preset]").forEach(b => {
        b.onclick = () => {
          settings.customPresets.splice(Number(b.dataset.delPreset), 1);
          saveSettings();
          openPresetsModal();
        };
      });
      document.getElementById("addPresetForm").onsubmit = (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        settings.customPresets.push({
          name: String(fd.get("name") || "").trim(),
          genre: String(fd.get("genre") || "動画編集").trim(),
          fee: Number(fd.get("fee") || 10000),
          freeRevLimit: Number(fd.get("freeRevLimit") ?? 2),
          estHours: 0,
          brief: String(fd.get("brief") || "").trim()
        });
        saveSettings();
        showToast("マイプリセットを追加しました");
        openPresetsModal();
      };
    }

    function openDocModal(projectId) {
      const p = projects.find(x => x.id === projectId);
      if (!p) return;
      const iss = settings.issuer;

      openModal(\`
        <div class="modal-head">
          <strong>見積書・請求書プレビュー（印刷 / PDF保存）</strong>
          <button class="sm ghost" id="mClose">✕</button>
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px;align-items:center;">
          <select id="docType" style="width:auto;">
            <option value="御請求書">御請求書</option>
            <option value="御見積書">御見積書</option>
          </select>
          <label style="font-size:12.5px;display:flex;align-items:center;gap:4px;">
            <input type="checkbox" id="docTax" style="width:auto;" \${iss.defaultTax ? "checked" : ""} /> 消費税10%を加算
          </label>
          <label style="font-size:12.5px;display:flex;align-items:center;gap:4px;">
            <input type="checkbox" id="docWithhold" style="width:auto;" \${iss.defaultWithholding ? "checked" : ""} /> 源泉徴収(10.21%)を控除
          </label>
          <button type="button" class="sm primary" id="printDocBtn" style="margin-left:auto;">印刷 / PDFとして保存</button>
        </div>
        <div id="docPreviewWrap"></div>
      \`);

      document.getElementById("mClose").onclick = closeModal;

      function renderSheet() {
        const type = document.getElementById("docType").value;
        const addTax = document.getElementById("docTax").checked;
        const withhold = document.getElementById("docWithhold").checked;
        const base = Number(p.fee || 0);
        const tax = addTax ? Math.floor(base * 0.1) : 0;
        const wh = withhold ? Math.floor(base * 0.1021) : 0;
        const finalTotal = base + tax - wh;
        const todayStr = new Date().toISOString().slice(0, 10);

        document.getElementById("docPreviewWrap").innerHTML = \`
          <div class="doc-sheet">
            <div class="doc-header">
              <div>
                <div class="doc-title">\${esc(type)}</div>
                <div style="margin-top:12px;font-size:15px;font-weight:700;">
                  \${esc(p.client || "クライアント名未設定")} 御中
                </div>
                <div style="font-size:12px;color:#555;margin-top:4px;">件名：\${esc(p.title)}（\${esc(p.genre)}）</div>
              </div>
              <div style="text-align:right;font-size:12px;line-height:1.6;">
                <div>発行日：\${todayStr}</div>
                \${p.dueDate ? \`<div>納期 / 期日：\${esc(p.dueDate)}</div>\` : ""}
                <div style="margin-top:8px;font-weight:700;">\${esc(iss.name)}</div>
                <div>\${esc(iss.email)}</div>
                \${iss.regNo ? \`<div>登録番号：\${esc(iss.regNo)}</div>\` : ""}
              </div>
            </div>

            <div class="doc-total-box">
              <span>合計金額（税込・差引後）</span>
              <span>\${yen(finalTotal)}</span>
            </div>

            <table>
              <thead>
                <tr><th>品目・作業内容</th><th>数量</th><th>単価</th><th>金額</th></tr>
              </thead>
              <tbody>
                <tr>
                  <td>\${esc(p.title)}（映像編集一式・修正\${Number(p.revisions || 0)}回対応）</td>
                  <td>1式</td>
                  <td>\${yen(base)}</td>
                  <td>\${yen(base)}</td>
                </tr>
              </tbody>
            </table>

            <div style="margin-top:14px;display:grid;justify-content:end;gap:4px;font-size:12.5px;text-align:right;">
              <div>小計：\${yen(base)}</div>
              \${addTax ? \`<div>消費税（10%）：\${yen(tax)}</div>\` : ""}
              \${withhold ? \`<div>源泉徴収税額（▲10.21%）：-\${yen(wh)}</div>\` : ""}
              <div style="font-weight:700;font-size:14px;">合計：\${yen(finalTotal)}</div>
            </div>

            \${type === "御請求書" && iss.bank ? \`
              <div style="margin-top:20px;padding-top:12px;border-top:1px solid #ddd;font-size:12px;">
                <strong>【お振込先】</strong><br/>\${esc(iss.bank)}
              </div>
            \` : ""}
          </div>
        \`;
      }

      ["docType", "docTax", "docWithhold"].forEach(id => {
        document.getElementById(id).onchange = renderSheet;
      });
      renderSheet();

      document.getElementById("printDocBtn").onclick = () => {
        document.getElementById("printArea").innerHTML = document.getElementById("docPreviewWrap").innerHTML;
        window.print();
      };
    }

    function openIssuerModal() {
      const iss = settings.issuer;
      openModal(\`
        <div class="modal-head">
          <strong>見積書・請求書の自分の情報設定</strong>
          <button class="sm ghost" id="mClose">✕</button>
        </div>
        <form id="issForm" class="form-grid">
          <div class="form-field full"><label>屋号・氏名</label><input name="name" value="\${esc(iss.name)}" /></div>
          <div class="form-field"><label>連絡先メール / 住所等</label><input name="email" value="\${esc(iss.email)}" /></div>
          <div class="form-field"><label>インボイス登録番号（任意）</label><input name="regNo" value="\${esc(iss.regNo)}" placeholder="T1234567890123" /></div>
          <div class="form-field full"><label>振込先口座情報</label><textarea name="bank" style="min-height:64px;">\${esc(iss.bank)}</textarea></div>
          <div class="form-field">
            <label><input type="checkbox" name="defaultTax" style="width:auto;" \${iss.defaultTax ? "checked" : ""} /> 標準で消費税10%をON</label>
          </div>
          <div class="form-field">
            <label><input type="checkbox" name="defaultWithholding" style="width:auto;" \${iss.defaultWithholding ? "checked" : ""} /> 標準で源泉徴収10.21%をON</label>
          </div>
          <div class="form-field full" style="display:flex;justify-content:flex-end;">
            <button type="submit" class="primary">設定を保存</button>
          </div>
        </form>
      \`);
      document.getElementById("mClose").onclick = closeModal;
      document.getElementById("issForm").onsubmit = (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        settings.issuer = {
          name: String(fd.get("name") || ""),
          email: String(fd.get("email") || ""),
          regNo: String(fd.get("regNo") || ""),
          bank: String(fd.get("bank") || ""),
          defaultTax: fd.get("defaultTax") !== null,
          defaultWithholding: fd.get("defaultWithholding") !== null
        };
        saveSettings();
        closeModal();
        showToast("発行者情報を保存しました");
      };
    }

    function openTemplatesModal() {
      const opts = projects.map(p => \`<option value="\${esc(p.id)}">\${esc(p.title)}（\${esc(p.client || "名称未設定")}）</option>\`).join("");
      openModal(\`
        <div class="modal-head">
          <strong>案件連動・連絡定型文ジェネレーター</strong>
          <button class="sm ghost" id="mClose">✕</button>
        </div>
        <div class="form-field" style="margin-bottom:12px;">
          <label>差し込む案件を選択</label>
          <select id="tplPrjSelect">\${opts || \`<option value="">案件がありません</option>\`}</select>
        </div>
        <div id="tplList" style="display:grid;gap:10px;"></div>
      \`);
      document.getElementById("mClose").onclick = closeModal;

      function renderTpls() {
        const p = projects.find(x => x.id === document.getElementById("tplPrjSelect").value) || {
          client: "〇〇", title: "動画編集案件", dueDate: "〇月〇日", fee: 15000, revisions: 2, freeRevLimit: 2
        };
        const c = p.client || "ご担当者様";
        const tpls = [
          {
            name: "受注お礼・素材確認連絡",
            text: \`\${c}\\n\\nお世話になっております。この度は「\${p.title}」のご依頼をいただきありがとうございます。\\n納期（\${p.dueDate || "ご相談日程"}）・報酬（\${yen(p.fee)}・無料修正\${p.freeRevLimit ?? 2}回まで）にて承知いたしました。\\n素材データの共有URLをご案内いただけますと幸いです。よろしくお願いいたします。\`
          },
          {
            name: "初稿提出のご連絡",
            text: \`\${c}\\n\\nお世話になっております。「\${p.title}」の初稿データが書き出し完了いたしましたので共有いたします。\\n\${p.deliveryUrl ? "確認用URL：" + p.deliveryUrl + "\\n" : ""}お手数ですがご確認いただき、修正箇所がございましたらタイムコードとあわせてまとめてお申し付けください。\`
          },
          {
            name: "無料修正回数超過時のご案内",
            text: \`\${c}\\n\\nお世話になっております。「\${p.title}」の修正ご依頼を確認いたしました。\\n本件は無料修正枠（\${p.freeRevLimit ?? 2}回）を超えた\${Number(p.revisions || 0) + 1}回目のご調整となりますため、追加作業費のご相談をさせていただけますでしょうか。ご確認のほどよろしくお願いいたします。\`
          },
          {
            name: "最終納品・ご請求のご連絡",
            text: \`\${c}\\n\\nお世話になっております。「\${p.title}」の最終データを納品いたしました。\\nあわせてご請求金額（\${yen(p.fee)}）のお手続きにつきましてもご確認いただけますと幸いです。引き続きよろしくお願いいたします。\`
          }
        ];

        document.getElementById("tplList").innerHTML = tpls.map((t, i) => \`
          <div class="sub-card">
            <div style="display:flex;justify-content:space-between;align-items:center;">
              <strong>\${esc(t.name)}</strong>
              <button type="button" class="sm primary" data-copy-t="\${i}">文面をコピー</button>
            </div>
            <div style="white-space:pre-wrap;font-size:12.5px;color:var(--muted);">\${esc(t.text)}</div>
          </div>
        \`).join("");

        document.querySelectorAll("[data-copy-t]").forEach(btn => {
          btn.onclick = async () => {
            await navigator.clipboard.writeText(tpls[Number(btn.dataset.copyT)].text);
            showToast("連絡文をコピーしました");
          };
        });
      }

      document.getElementById("tplPrjSelect").onchange = renderTpls;
      renderTpls();
    }

    function openChecklistModal() {
      const items = [
        "テロップの誤字脱字・固有名詞表記・フォント抜けがないか確認した",
        "声・BGM・SEの音量バランスと音割れ（ピーク）を確認した",
        "書き出し解像度・フレームレート・冒頭/末尾の黒画面漏れを確認した",
        "使用BGM・画像・フォントの商用ライセンス条件を満たしている",
        "依頼連絡（ブリーフ）の指定条件・NG事項をすべてクリアしている"
      ];
      openModal(\`
        <div class="modal-head">
          <strong>納品前クオリティチェックリスト</strong>
          <button class="sm ghost" id="mClose">✕</button>
        </div>
        <div class="checklist">
          \${items.map((txt, idx) => \`
            <label class="check-item \${settings.checklistDone[idx] ? "done" : ""}">
              <input type="checkbox" data-chk="\${idx}" \${settings.checklistDone[idx] ? "checked" : ""} />
              <span>\${esc(txt)}</span>
            </label>
          \`).join("")}
        </div>
        <div style="margin-top:12px;display:flex;justify-content:flex-end;">
          <button type="button" class="sm" id="resetChkBtn">チェックをすべて外す</button>
        </div>
      \`);
      document.getElementById("mClose").onclick = closeModal;
      document.querySelectorAll("[data-chk]").forEach(cb => {
        cb.onchange = () => {
          settings.checklistDone[cb.dataset.chk] = cb.checked;
          cb.parentElement.classList.toggle("done", cb.checked);
          saveSettings();
        };
      });
      document.getElementById("resetChkBtn").onclick = () => {
        settings.checklistDone = {};
        saveSettings();
        openChecklistModal();
      };
    }

    function openClientReportModal() {
      const map = {};
      for (const p of projects) {
        const k = p.client || "未設定";
        if (!map[k]) map[k] = { count: 0, total: 0, unpaid: 0, sec: 0 };
        map[k].count += 1;
        map[k].total += Number(p.fee || 0);
        if (p.payStatus !== "入金済") map[k].unpaid += Number(p.fee || 0);
        map[k].sec += getTotalSec(p);
      }
      const rows = Object.entries(map).sort((a, b) => b[1].total - a[1].total);
      openModal(\`
        <div class="modal-head">
          <strong>クライアント別 売上・未入金・平均時給レポート</strong>
          <button class="sm ghost" id="mClose">✕</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>クライアント</th><th>件数</th><th>売上合計</th><th>未回収額</th><th>平均時給</th></tr></thead>
            <tbody>
              \${rows.map(([name, d]) => {
                const hr = d.sec > 180 ? yen(Math.round(d.total / (d.sec / 3600))) + "/h" : "-";
                return \`<tr>
                  <td><strong>\${esc(name)}</strong></td>
                  <td>\${d.count}件</td>
                  <td>\${yen(d.total)}</td>
                  <td style="\${d.unpaid > 0 ? "color:var(--warn);font-weight:600;" : ""}">\${yen(d.unpaid)}</td>
                  <td>\${hr}</td>
                </tr>\`;
              }).join("")}
            </tbody>
          </table>
        </div>
      \`);
      document.getElementById("mClose").onclick = closeModal;
    }

    function openHourlyCheckModal() {
      openModal(\`
        <div class="modal-head">
          <strong>実質時給・修正超過（赤字リスク）診断</strong>
          <button class="sm ghost" id="mClose">✕</button>
        </div>
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:12px;font-size:13px;">
          <span>最低キープしたい目標時給(円)：</span>
          <input type="number" id="targetHrInput" value="\${Number(settings.targetHourly || 2000)}" style="width:110px;padding:5px 8px;" step="100" />
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>案件名</th><th>報酬</th><th>実作業時間</th><th>修正</th><th>実質時給・判定</th></tr></thead>
            <tbody>
              \${projects.map(p => {
                const hrs = (getTotalSec(p) / 3600).toFixed(1);
                const hr = getHourlyRate(p);
                const low = hr !== null && hr < Number(settings.targetHourly || 2000);
                const over = Number(p.revisions || 0) > Number(p.freeRevLimit ?? 2);
                return \`<tr>
                  <td><strong>\${esc(p.title)}</strong></td>
                  <td>\${yen(p.fee)}</td>
                  <td>\${hrs}h</td>
                  <td style="\${over ? "color:var(--danger);font-weight:700;" : ""}">\${p.revisions}/\${p.freeRevLimit ?? 2}回</td>
                  <td style="\${low ? "color:var(--danger);font-weight:700;" : ""}">
                    \${hr !== null ? yen(hr) + "/h" : "未計測"} \${low ? "（単価見直し推奨）" : ""}
                  </td>
                </tr>\`;
              }).join("")}
            </tbody>
          </table>
        </div>
      \`);
      document.getElementById("mClose").onclick = closeModal;
      document.getElementById("targetHrInput").onchange = (e) => {
        settings.targetHourly = Number(e.target.value || 2000);
        saveSettings();
        renderProjects();
        openHourlyCheckModal();
      };
    }

    function openNoteMonthlyModal() {
      const np = settings.notePlan;
      const pitch = \`【動画編集者のための案件・タイマー・請求管理「PROJECT FLOW」】\\n\\n「DMやメールの依頼条件を探すのに時間がかかる」\\n「修正が増えて気づいたら時給が下がっている」\\n「未請求・入金待ちの案件がひと目でわからない」\\n\\nそんな日常業務の悩みを1画面で整理する実務特化ツールを、\${np.planName}（\${np.price}）で提供しています。\\n\\n■ 月額メンバー特典（毎月1日に最新アクセスパスを配布）\\n・依頼メール貼り付けからの案件自動下書き\\n・ワンタップ作業タイマー＆実質時給の自動算出\\n・無料修正回数の超過アラート\\n・見積書／請求書（源泉徴収対応）の印刷・PDF保存\\n・案件連動の連絡定型文コピー＆JSONバックアップ\\n\\n▼ 今月のパスコード受け取り・ご参加はこちら\\n\${np.url}\`;

      openModal(\`
        <div class="modal-head">
          <strong>note月額プラン設定＆紹介文ジェネレーター</strong>
          <button class="sm ghost" id="mClose">✕</button>
        </div>
        <form id="noteForm" class="form-grid">
          <div class="form-field"><label>note定期購読・メンバーシップ名</label><input name="planName" value="\${esc(np.planName)}" /></div>
          <div class="form-field"><label>月額料金表記</label><input name="price" value="\${esc(np.price)}" /></div>
          <div class="form-field full"><label>note購読ページURL</label><input name="url" value="\${esc(np.url)}" /></div>
          <div class="form-field full"><label>毎月提供する特典・アップデート予定メモ</label><textarea name="perks" style="min-height:68px;">\${esc(np.perks)}</textarea></div>
          <div class="form-field full" style="display:flex;justify-content:flex-end;">
            <button type="submit" class="sm primary">設定を保存</button>
          </div>
        </form>
        <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--line);">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <strong style="font-size:13px;">note記事・SNS告知用テンプレート（自動生成）</strong>
            <button type="button" class="sm" id="copyPitchBtn">紹介文をコピー</button>
          </div>
          <div class="sub-card" style="white-space:pre-wrap;font-size:12.5px;">\${esc(pitch)}</div>
        </div>
      \`);
      document.getElementById("mClose").onclick = closeModal;
      document.getElementById("noteForm").onsubmit = (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        settings.notePlan = {
          planName: String(fd.get("planName") || ""),
          price: String(fd.get("price") || ""),
          url: String(fd.get("url") || ""),
          perks: String(fd.get("perks") || "")
        };
        saveSettings();
        showToast("保存して紹介文を更新しました");
        openNoteMonthlyModal();
      };
      document.getElementById("copyPitchBtn").onclick = async () => {
        await navigator.clipboard.writeText(pitch);
        showToast("note紹介文をコピーしました");
      };
    }

    function downloadFile(name, content, type) {
      const blob = new Blob([content], { type });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      URL.revokeObjectURL(url);
    }

    function exportCsv() {
      const head = ["案件名", "クライアント", "ジャンル", "ステータス", "納期", "報酬額(円)", "請求状況", "修正回数", "無料修正枠", "作業時間(h)", "実質時給(円)", "依頼メモ"];
      const rows = [head.join(",")];
      for (const p of projects) {
        const hrs = (getTotalSec(p) / 3600).toFixed(2);
        const hr = getHourlyRate(p) ?? "";
        const cols = [
          p.title, p.client, p.genre, p.status, p.dueDate, p.fee,
          p.payStatus, p.revisions, p.freeRevLimit ?? 2, hrs, hr, p.inquiry
        ].map(v => \`"\${String(v ?? "").replace(/"/g, '""')}"\`);
        rows.push(cols.join(","));
      }
      downloadFile("project_flow_export.csv", "\\uFEFF" + rows.join("\\n"), "text/csv;charset=utf-8;");
      showToast("CSVを出力しました");
    }

    document.getElementById("newProjectBtn").onclick = () => openProjectForm();
    document.getElementById("quickMailBtn").onclick = openQuickMailModal;
    document.getElementById("openDrawerBtn").onclick = openDrawer;
    document.getElementById("closeDrawerBtn").onclick = closeDrawer;
    document.getElementById("drawerBackdrop").onclick = (e) => { if (e.target.id === "drawerBackdrop") closeDrawer(); };
    document.getElementById("modalBackdrop").onclick = (e) => { if (e.target.id === "modalBackdrop") closeModal(); };

    document.getElementById("goalInput").onchange = (e) => {
      settings.goalAmount = Math.max(0, Number(e.target.value || 0));
      saveSettings();
      renderGoalAndSummary();
    };

    ["searchInput", "statusFilter", "payFilter", "sortSelect"].forEach(id => {
      document.getElementById(id).addEventListener("input", renderProjects);
      document.getElementById(id).addEventListener("change", renderProjects);
    });

    document.querySelectorAll("[data-menu]").forEach(btn => {
      btn.onclick = () => {
        const m = btn.dataset.menu;
        closeDrawer();
        if (m === "presets") openPresetsModal();
        else if (m === "quickMail") openQuickMailModal();
        else if (m === "issuer") openIssuerModal();
        else if (m === "templates") openTemplatesModal();
        else if (m === "checklist") openChecklistModal();
        else if (m === "clientReport") openClientReportModal();
        else if (m === "hourlyCheck") openHourlyCheckModal();
        else if (m === "noteMonthly") openNoteMonthlyModal();
        else if (m === "exportJson") {
          downloadFile("project_flow_backup.json", JSON.stringify({ projects, settings }, null, 2), "application/json");
          showToast("JSONバックアップを保存しました");
        } else if (m === "importJson") {
          document.getElementById("importFileInput").click();
        } else if (m === "exportCsv") {
          exportCsv();
        } else if (m === "lockNow") {
          location.href = "/?logout=1";
        } else if (m === "resetSample") {
          projects = JSON.parse(JSON.stringify(SAMPLE_PROJECTS));
          saveProjects();
          renderProjects();
          showToast("初期サンプルデータに戻しました");
        }
      };
    });

    document.getElementById("importFileInput").onchange = (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const data = JSON.parse(String(reader.result));
          if (Array.isArray(data)) {
            projects = data;
          } else if (data && Array.isArray(data.projects)) {
            projects = data.projects;
            if (data.settings) settings = Object.assign(settings, data.settings);
          }
          saveProjects();
          saveSettings();
          renderProjects();
          showToast("バックアップから復元しました");
        } catch {
          showToast("JSONファイルの形式を読み取れませんでした");
        }
      };
      reader.readAsText(file);
      e.target.value = "";
    };

    document.getElementById("projectList").addEventListener("click", async (e) => {
      const t = e.target;

      if (t.dataset.cyclePay) {
        const p = projects.find(x => x.id === t.dataset.cyclePay);
        if (p) {
          const order = ["未請求", "請求済", "入金済"];
          p.payStatus = order[(order.indexOf(p.payStatus) + 1) % order.length];
          saveProjects();
          renderProjects();
          showToast(\`請求状況を「\${p.payStatus}」に変更しました\`);
        }
        return;
      }

      if (t.dataset.toggleTimer) {
        const p = projects.find(x => x.id === t.dataset.toggleTimer);
        if (p) {
          if (p.timerStartedAt) {
            p.elapsedSec = getTotalSec(p);
            p.timerStartedAt = null;
            showToast("タイマーを停止・記録しました");
          } else {
            for (const other of projects) {
              if (other.timerStartedAt) {
                other.elapsedSec = getTotalSec(other);
                other.timerStartedAt = null;
              }
            }
            p.timerStartedAt = Date.now();
            showToast(\`「\${p.title}」の作業計測を開始しました\`);
          }
          saveProjects();
          renderProjects();
        }
        return;
      }

      if (t.dataset.revInc) {
        const p = projects.find(x => x.id === t.dataset.revInc);
        if (p) { p.revisions = Number(p.revisions || 0) + 1; saveProjects(); renderProjects(); }
        return;
      }
      if (t.dataset.revDec) {
        const p = projects.find(x => x.id === t.dataset.revDec);
        if (p) { p.revisions = Math.max(0, Number(p.revisions || 0) - 1); saveProjects(); renderProjects(); }
        return;
      }
      if (t.dataset.doc) { openDocModal(t.dataset.doc); return; }
      if (t.dataset.edit) {
        const p = projects.find(x => x.id === t.dataset.edit);
        if (p) openProjectForm(p);
        return;
      }
      if (t.dataset.dup) {
        const p = projects.find(x => x.id === t.dataset.dup);
        if (p) {
          const copy = JSON.parse(JSON.stringify(p));
          copy.id = "prj_" + Date.now();
          copy.title = p.title + "（複製）";
          copy.status = "未着手";
          copy.payStatus = "未請求";
          copy.revisions = 0;
          copy.elapsedSec = 0;
          copy.timerStartedAt = null;
          projects.unshift(copy);
          saveProjects();
          renderProjects();
          showToast("案件を複製しました");
        }
        return;
      }
      if (t.dataset.del) {
        projects = projects.filter(x => x.id !== t.dataset.del);
        saveProjects();
        renderProjects();
        showToast("案件を削除しました");
        return;
      }
      if (t.dataset.copyInquiry) {
        const p = projects.find(x => x.id === t.dataset.copyInquiry);
        if (p?.inquiry) {
          await navigator.clipboard.writeText(p.inquiry);
          showToast("依頼文をコピーしました");
        }
      }
    });

    document.getElementById("projectList").addEventListener("change", (e) => {
      if (e.target.dataset.statusId) {
        const p = projects.find(x => x.id === e.target.dataset.statusId);
        if (p) {
          p.status = e.target.value;
          saveProjects();
          renderProjects();
          showToast(\`ステータスを「\${p.status}」に更新しました\`);
        }
      }
    });

    renderProjects();
  </script>
</body>
</html>`;
}
