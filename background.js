// 批量截图所有标签页
async function captureAndDownloadAllTabs() {
  const tabs = await chrome.tabs.query({});
  const folderName = getTimestampFolderName();

  for (let index = 0; index < tabs.length; index++) {
    const tab = tabs[index];
    if (!tab.id || !tab.windowId || !tab.url) continue;
    const blocked =
      tab.url.startsWith("chrome:") ||
      tab.url.startsWith("about:") ||
      tab.url.startsWith("edge:") ||
      tab.url.startsWith("file:");
    if (blocked) continue;
    try {
      await activateTab(tab);
      await sleep(700);

      const imageDataUrl = await captureFullPageScreenshot(tab);
      const safeName =
        (tab.title || tab.url || "screenshot").replace(/[\\/:*?"<>|]/g, "_").slice(0, 120) || "screenshot";
      const filename = `${folderName}/${index + 1}-${safeName}.png`;
      await new Promise((resolve, reject) => {
        chrome.downloads.download({ url: imageDataUrl, filename }, (downloadId) => {
          if (chrome.runtime.lastError) {
            reject(chrome.runtime.lastError);
          } else {
            resolve(downloadId);
          }
        });
      });
    } catch (error) {
      console.error("captureAllTabs error for tab", tab.id, error);
    }
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getTimestampFolderName() {
  const now = new Date();
  const pad = (value) => value.toString().padStart(2, "0");
  const timestamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
  return `批量截图-${timestamp.replace(/:/g, "-")}`;
}

function activateTab(tab) {
  return new Promise((resolve, reject) => {
    chrome.windows.update(tab.windowId, { focused: true }, () => {
      if (chrome.runtime.lastError) {
        return reject(chrome.runtime.lastError);
      }
      chrome.tabs.update(tab.id, { active: true }, () => {
        if (chrome.runtime.lastError) {
          return reject(chrome.runtime.lastError);
        }
        resolve();
      });
    });
  });
}

async function captureFullPageScreenshot(tab) {
  const metrics = await getPageMetrics(tab.id);
  if (!metrics || metrics.fullHeight <= metrics.innerHeight) {
    return captureVisibleTabImage(tab);
  }

  const captures = [];
  const viewportHeight = metrics.innerHeight;
  const stepCount = Math.ceil(metrics.fullHeight / viewportHeight);

  for (let i = 0; i < stepCount; i++) {
    const y = Math.min(i * viewportHeight, metrics.fullHeight - viewportHeight);
    await scrollTabTo(tab.id, 0, y);
    await sleep(500);
    const dataUrl = await captureVisibleTabImage(tab);
    captures.push({ y, dataUrl });
  }

  await scrollTabTo(tab.id, 0, 0);
  return stitchFullPageScreenshot(captures, metrics.innerWidth, metrics.fullHeight, metrics.devicePixelRatio);
}

function getPageMetrics(tabId) {
  return new Promise((resolve, reject) => {
    chrome.scripting.executeScript(
      {
        target: { tabId },
        func: () => {
          return {
            innerWidth: window.innerWidth,
            innerHeight: window.innerHeight,
            fullWidth: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
            fullHeight: Math.max(document.documentElement.scrollHeight, document.body.scrollHeight),
            devicePixelRatio: window.devicePixelRatio || 1,
          };
        },
      },
      (results) => {
        if (chrome.runtime.lastError || !results || !results[0]) {
          return reject(chrome.runtime.lastError || new Error("Failed to get page metrics"));
        }
        resolve(results[0].result);
      },
    );
  });
}

function scrollTabTo(tabId, x, y) {
  return new Promise((resolve, reject) => {
    chrome.scripting.executeScript(
      {
        target: { tabId },
        func: (x, y) => {
          window.scrollTo(x, y);
        },
        args: [x, y],
      },
      () => {
        if (chrome.runtime.lastError) {
          return reject(chrome.runtime.lastError);
        }
        resolve();
      },
    );
  });
}

async function stitchFullPageScreenshot(captures, width, height, devicePixelRatio) {
  const canvas = new OffscreenCanvas(width * devicePixelRatio, height * devicePixelRatio);
  const ctx = canvas.getContext("2d");

  for (const capture of captures) {
    const blob = await fetch(capture.dataUrl).then((res) => res.blob());
    const bitmap = await createImageBitmap(blob);
    ctx.drawImage(
      bitmap,
      0,
      0,
      bitmap.width,
      bitmap.height,
      0,
      capture.y * devicePixelRatio,
      bitmap.width,
      bitmap.height,
    );
  }

  const blob = await canvas.convertToBlob({ type: "image/png" });
  const arrayBuffer = await blob.arrayBuffer();
  let binary = "";
  const bytes = new Uint8Array(arrayBuffer);
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `data:image/png;base64,${btoa(binary)}`;
}

function captureVisibleTabImage(tab) {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      chrome.tabs.captureVisibleTab(tab.windowId, { format: "png" }, (dataUrl) => {
        if (chrome.runtime.lastError || !dataUrl) {
          return reject(chrome.runtime.lastError || new Error("No screenshot data"));
        }
        resolve(dataUrl);
      });
    }, 500);
  });
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message && message.action === "capture-all-tabs") {
    captureAndDownloadAllTabs()
      .then(() => sendResponse({ status: "started" }))
      .catch((error) => sendResponse({ status: "error", message: String(error) }));
    return true;
  }
});
