// 実ブラウザで1366×768の入力画面を測るレイアウトテスト。
// 依存パッケージは使わず、Chrome/Chromiumをヘッドレスで起動して
// DevTools Protocol（Node標準のWebSocket）で測る。
// CI（ubuntu-latest）にはGoogle Chromeが入っている前提。
// 手元では CHROME_PATH で実行ファイルを指定できる。
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const VIEWPORT = { width: 1366, height: 768 };

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    "google-chrome",
    "google-chrome-stable",
    "chromium",
    "chromium-browser",
    path.join(os.homedir(), ".cache/ms-playwright/chromium-1255/chrome-linux64/chrome"),
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (candidate.includes("/") && fs.existsSync(candidate)) return candidate;
    const found = spawnSync("which", [candidate], { encoding: "utf8" });
    if (found.status === 0 && found.stdout.trim()) return found.stdout.trim();
  }
  return null;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const chrome = findChrome();
  if (!chrome) {
    console.error("layout-check: Chrome/Chromiumが見つかりません（CHROME_PATHで指定してください）");
    process.exit(2);
  }
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "shuan-layout-"));
  const proc = spawn(chrome, [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--no-proxy-server",
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    "about:blank",
  ], { stdio: ["ignore", "ignore", "pipe"] });
  let stderr = "";
  proc.stderr.on("data", (chunk) => { stderr += chunk; });
  try {
    const portFile = path.join(profile, "DevToolsActivePort");
    for (let i = 0; i < 100 && !fs.existsSync(portFile); i += 1) await sleep(100);
    if (!fs.existsSync(portFile)) throw new Error("Chromeの起動に失敗しました: " + stderr.slice(-400));
    const port = fs.readFileSync(portFile, "utf8").split("\n")[0].trim();
    const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json();
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener("open", resolve, { once: true });
      ws.addEventListener("error", reject, { once: true });
    });
    let nextId = 1;
    const pending = new Map();
    ws.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (message.id && pending.has(message.id)) {
        pending.get(message.id)(message);
        pending.delete(message.id);
      }
    });
    const send = (method, params = {}) => new Promise((resolve) => {
      const id = nextId++;
      pending.set(id, resolve);
      ws.send(JSON.stringify({ id, method, params }));
    });
    const evaluate = async (expression) => {
      const reply = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
      if (reply.result?.exceptionDetails) {
        throw new Error("ページ内評価に失敗: " + JSON.stringify(reply.result.exceptionDetails).slice(0, 400));
      }
      return reply.result?.result?.value;
    };

    await send("Page.enable");
    await send("Emulation.setDeviceMetricsOverride", {
      width: VIEWPORT.width, height: VIEWPORT.height, deviceScaleFactor: 1, mobile: false,
    });
    const url = "file://" + path.join(root, "index.html");
    await send("Page.navigate", { url });
    await sleep(1200);

    const measure = `(() => {
      const lessons = [...document.querySelectorAll('.row-lesson')];
      const sixth = lessons[5] ? lessons[5].getBoundingClientRect() : null;
      return {
        lessonCount: lessons.length,
        sixthBottom: sixth ? Math.round(sixth.bottom) : null,
        innerHeight: window.innerHeight,
        guide: !!document.querySelector('.empty-week-guide'),
        viewMode: document.body.dataset.viewMode,
      };
    })()`;

    const results = [];
    const empty = await evaluate(measure);
    results.push(["空週（案内あり）", empty]);

    // 入力が始まった週（案内なし・学習内容あり）も測る
    await evaluate(`(() => {
      const key = 'tt-sensei-weekly-plan-v2';
      const state = JSON.parse(localStorage.getItem(key) || 'null') || window.WEEKLY_STATE.state;
      const dateKey = Object.keys(state.cells)[0] || state.meta.weekStart;
      state.cells[dateKey] = state.cells[dateKey] || {};
      state.cells[dateKey].p1 = { kind: 'lesson', subject: '算数', unit: '比例と反比例',
        content: '比例の式を立てる', unitPeriod: 2, note: '', absent: false };
      localStorage.setItem(key, JSON.stringify(state));
      return true;
    })()`);
    await send("Page.reload");
    await sleep(1200);
    const filled = await evaluate(measure);
    results.push(["入力済み週（案内なし・学習内容あり）", filled]);

    if (process.env.LAYOUT_SCREENSHOT) {
      const shot = await send("Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(process.env.LAYOUT_SCREENSHOT, Buffer.from(shot.result.data, "base64"));
    }

    let failed = false;
    for (const [label, result] of results) {
      console.log(`layout-check ${label}: 6校時下端=${result.sixthBottom}px / 画面高=${result.innerHeight}px`);
      if (result.lessonCount < 6 || result.sixthBottom === null || result.sixthBottom > VIEWPORT.height) {
        console.error(`layout-check FAIL: ${label}で6校時が画面内（${VIEWPORT.height}px）に収まっていません`);
        failed = true;
      }
    }
    ws.close();
    if (failed) process.exit(1);
    console.log("layout-check: OK（1366×768で1〜6時間目が見えます）");
  } finally {
    proc.kill("SIGKILL");
    fs.rmSync(profile, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error("layout-check:", error.message);
  process.exit(1);
});
