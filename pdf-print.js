async function captureTabAsPdf(tab) {
  try {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: async () => {
        const html = document.documentElement.outerHTML;
        const title = document.title || document.location.href;
        return { html, title };
      },
    });

    const blob = new Blob([result.html], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    return { title: result.title, url };
  } catch (error) {
    console.error(`captureTabAsPdf failed for tab ${tab.id}:`, error);
    return null;
  }
}

async function generatePdfForTabs() {
  try {
    const tabs = await chrome.tabs.query({});
    const captures = [];

    for (const tab of tabs) {
      if (!tab.id || !tab.url) {
        continue;
      }
      const blocked =
        tab.url.startsWith("chrome:") ||
        tab.url.startsWith("about:") ||
        tab.url.startsWith("edge:") ||
        tab.url.startsWith("file:");
      if (blocked) {
        continue;
      }

      const capture = await captureTabAsPdf(tab);
      if (capture) {
        captures.push(capture);
      }
    }
    return captures;
  } catch (error) {
    console.error("generatePdfForTabs failed:", error);
    return [];
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message && message.action === "generate-pdf-tabs") {
    generatePdfForTabs().then((captures) => {
      sendResponse({ status: "done", captures });
    });
    return true;
  }
});
