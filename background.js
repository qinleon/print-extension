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

      const imageDataUrl = await captureVisibleTabImage(tab);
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
