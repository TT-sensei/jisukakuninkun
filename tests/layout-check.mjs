// 実ブラウザで1366×768と1366×650（実機PCの表示領域）の入力画面を測るレイアウトテスト。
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
const VIEWPORTS = [{ width: 1366, height: 768 }, { width: 1366, height: 650 }];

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
    const setViewport = (viewport) => send("Emulation.setDeviceMetricsOverride", {
      width: viewport.width, height: viewport.height, deviceScaleFactor: 1, mobile: false,
    });
    await setViewport(VIEWPORTS[0]);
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
    results.push(["1366×768 空週（案内あり）", empty, VIEWPORTS[0]]);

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
    results.push(["1366×768 入力済み週（案内なし・学習内容あり）", filled, VIEWPORTS[0]]);

    // 実機PCの表示領域（タブやアドレスバーの分だけ狭い650px）でも測る
    await setViewport(VIEWPORTS[1]);
    await sleep(300);
    const filled650 = await evaluate(measure);
    results.push(["1366×650 入力済み週（案内なし・学習内容あり）", filled650, VIEWPORTS[1]]);

    if (process.env.LAYOUT_SCREENSHOT) {
      const shot = await send("Page.captureScreenshot", { format: "png" });
      fs.writeFileSync(process.env.LAYOUT_SCREENSHOT, Buffer.from(shot.result.data, "base64"));
    }

    await evaluate(`localStorage.removeItem('tt-sensei-weekly-plan-v2')`);
    await send("Page.reload");
    await sleep(1200);
    const empty650 = await evaluate(measure);
    results.push(["1366×650 空週（案内あり）", empty650, VIEWPORTS[1]]);

    let failed = false;
    for (const [label, result, viewport] of results) {
      console.log(`layout-check ${label}: 6校時下端=${result.sixthBottom}px / 画面高=${result.innerHeight}px`);
      if (result.lessonCount < 6 || result.sixthBottom === null || result.sixthBottom > viewport.height) {
        console.error(`layout-check FAIL: ${label}で6校時が画面内（${viewport.height}px）に収まっていません`);
        failed = true;
      }
    }
    ws.close();
    if (!failed) console.log("layout-check: OK（1366×768と1366×650で1〜6時間目が見えます）");
    return failed ? 1 : 0;
  } finally {
    // Chromeの終了を待ってから一時フォルダを消す。削除に失敗しても
    // テスト結果自体は変えない（CIでたまに落ちるのを防ぐ）。
    try {
      const exited = new Promise((resolve) => proc.once("exit", resolve));
      proc.kill("SIGTERM");
      const timeout = sleep(3000).then(() => "timeout");
      if (await Promise.race([exited, timeout]) === "timeout") {
        proc.kill("SIGKILL");
        await Promise.race([exited, sleep(2000)]);
      }
    } catch (error) {
      console.warn("layout-check: Chromeの終了待ちに失敗しました", error.message);
    }
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        fs.rmSync(profile, { recursive: true, force: true });
        break;
      } catch (error) {
        if (attempt === 4) {
          console.warn("layout-check: 一時フォルダの削除に失敗しました（結果には影響しません）", error.message);
        } else {
          await sleep(300);
        }
      }
    }
  }
}

main().then((code) => {
  process.exit(code || 0);
}).catch((error) => {
  console.error("layout-check:", error.message);
  process.exit(1);
});
