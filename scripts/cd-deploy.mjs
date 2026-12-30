#!/usr/bin/env node
/**
 * CD deploy helper.
 *
 * 1. Find the current live Render deploy.
 * 2. Trigger a Render deploy for the exact commit being released.
 * 3. Poll until the deploy is live (or fails).
 * 4. Smoke test /api/health.
 * 5. If the smoke test fails after the deploy went live, roll back to the
 *    previous live deploy and make sure it is healthy. The step still fails so
 *    the pipeline stays red until a human fixes the commit.
 */

const API = "https://api.render.com/v1";
const API_KEY = process.env.RENDER_API_KEY;
const SERVICE_ID = process.env.RENDER_SERVICE_ID;
const COMMIT_SHA = process.env.COMMIT_SHA;
const APP_URL = (process.env.APP_URL || "https://kaze-movies.onrender.com").replace(/\/+$/, "");

if (!API_KEY || !SERVICE_ID || !COMMIT_SHA) {
  console.error("[cd] Missing RENDER_API_KEY, RENDER_SERVICE_ID, or COMMIT_SHA.");
  process.exit(1);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function renderApi(path, options = {}) {
  const res = await fetch(`${API}${path}`, {
    ...options,
    signal: AbortSignal.timeout(30_000),
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${API_KEY}`,
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {}),
    },
  });
  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  if (!res.ok) {
    const detail = typeof data === "string" ? data : JSON.stringify(data);
    throw new Error(`Render API ${options.method || "GET"} ${path} failed: HTTP ${res.status} ${detail}`);
  }
  return data;
}

/** List deploys newest first. The API wraps each item as { deploy, cursor }. */
async function listDeploys(limit = 20) {
  const data = await renderApi(`/services/${SERVICE_ID}/deploys?limit=${limit}`);
  if (!Array.isArray(data)) return [];
  return data.map((item) => item?.deploy ?? item).filter((item) => item?.id);
}

async function getDeploy(deployId) {
  const data = await renderApi(`/services/${SERVICE_ID}/deploys/${deployId}`);
  return data?.deploy ?? data;
}

const TERMINAL_STATUSES = new Set([
  "live",
  "deactivated",
  "build_failed",
  "update_failed",
  "canceled",
  "pre_deploy_failed",
]);

async function waitForTerminal(deployId, label, timeoutMs) {
  const started = Date.now();
  let lastStatus = "";
  while (Date.now() - started < timeoutMs) {
    const deploy = await getDeploy(deployId);
    const status = deploy?.status ?? "unknown";
    if (status !== lastStatus) {
      console.log(`[cd] ${label} ${deployId} status: ${status}`);
      lastStatus = status;
    }
    if (TERMINAL_STATUSES.has(status)) return deploy;
    await sleep(15_000);
  }
  throw new Error(
    `${label} ${deployId} did not finish within ${Math.round(timeoutMs / 60_000)} minutes (last status: ${lastStatus || "unknown"}).`,
  );
}

async function smokeTest(label) {
  const url = `${APP_URL}/api/health`;
  let lastError = "no attempt made";
  for (let attempt = 1; attempt <= 6; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(20_000),
      });
      const text = await res.text();
      let status = "";
      try {
        status = JSON.parse(text)?.status ?? "";
      } catch {
        status = "";
      }
      console.log(`[cd] Smoke test (${label}) attempt ${attempt}: HTTP ${res.status} ${text}`);
      if (res.status === 200 && status === "ok") {
        console.log(`[cd] Smoke test passed (${label}).`);
        return;
      }
      lastError = `HTTP ${res.status} body=${text}`;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      console.log(`[cd] Smoke test (${label}) attempt ${attempt} error: ${lastError}`);
    }
    if (attempt < 6) await sleep(10_000);
  }
  throw new Error(`Smoke test failed for ${url}: ${lastError}`);
}

async function main() {
  console.log(`[cd] Service ${SERVICE_ID}, commit ${COMMIT_SHA}, app ${APP_URL}`);

  const before = await listDeploys(20);
  const previousLive = before.find((deploy) => deploy.status === "live") ?? null;
  console.log(`[cd] Previous live deploy: ${previousLive?.id ?? "(none)"}`);

  const triggered = await renderApi(`/services/${SERVICE_ID}/deploys`, {
    method: "POST",
    body: JSON.stringify({ commitId: COMMIT_SHA, clearCache: "do_not_clear" }),
  });
  let deployId = (triggered?.deploy ?? triggered)?.id ?? "";

  if (!deployId) {
    // A 202 (queued) response may have no body. This find the newest deploy for this commit.
    for (let i = 0; i < 10 && !deployId; i++) {
      await sleep(3_000);
      const recent = await listDeploys(10);
      const match = recent.find(
        (deploy) => deploy.commit?.id === COMMIT_SHA && deploy.id !== previousLive?.id,
      );
      if (match) deployId = match.id;
    }
  }
  if (!deployId) {
    throw new Error("Render accepted the deploy request but no deploy ID was returned or found.");
  }
  console.log(`[cd] Triggered deploy: ${deployId}`);

  const finished = await waitForTerminal(deployId, "Deploy", 20 * 60_000);
  if (finished.status !== "live") {
    throw new Error(
      `Deploy ${deployId} ended with status "${finished.status}". Render keeps the previous live deploy serving; no rollback call is needed.`,
    );
  }
  console.log(`[cd] Deploy ${deployId} is live.`);

  try {
    await smokeTest("new deploy");
  } catch (smokeError) {
    const message = smokeError instanceof Error ? smokeError.message : String(smokeError);
    console.error(`[cd] ${message}`);

    if (!previousLive?.id) {
      console.error("[cd] No previous live deploy is available for rollback.");
      throw smokeError;
    }

    console.log(`[cd] Rolling back to previous live deploy ${previousLive.id}...`);
    const rollback = await renderApi(`/services/${SERVICE_ID}/rollback`, {
      method: "POST",
      body: JSON.stringify({ deployId: previousLive.id }),
    });
    const rollbackId = (rollback?.deploy ?? rollback)?.id ?? "";
    if (!rollbackId) {
      console.error("[cd] Rollback API returned no deploy ID. Check the Render dashboard.");
      throw smokeError;
    }
    console.log(`[cd] Rollback deploy triggered: ${rollbackId}`);

    const rollbackFinished = await waitForTerminal(rollbackId, "Rollback", 10 * 60_000);
    if (rollbackFinished.status !== "live") {
      console.error(`[cd] Rollback deploy ${rollbackId} ended with status "${rollbackFinished.status}".`);
      throw smokeError;
    }
    try {
      await smokeTest("rollback");
      console.log(`[cd] Rollback to ${previousLive.id} is live and healthy.`);
    } catch (rollbackSmokeError) {
      const rollbackMessage =
        rollbackSmokeError instanceof Error ? rollbackSmokeError.message : String(rollbackSmokeError);
      console.error(`[cd] WARNING: rollback smoke test also failed: ${rollbackMessage}`);
    }

    // Stay red: the release failed even though the previous version is restored.
    throw smokeError;
  }
}

main().catch((err) => {
  console.error(`[cd] FAILED: ${err instanceof Error ? err.message : err}`);
  process.exitCode = 1;
});
