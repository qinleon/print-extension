const status = document.getElementById("status");
const captureBtn = document.getElementById("capturePage");

if (captureBtn) {
  captureBtn.addEventListener("click", () => {
    captureBtn.disabled = true;
    captureBtn.textContent = "Capturing...";
    status.textContent = "Capturing all tabs...";

    chrome.runtime.sendMessage({ action: "capture-all-tabs" }, (response) => {
      if (chrome.runtime.lastError) {
        status.textContent = `Error: ${chrome.runtime.lastError.message}`;
        captureBtn.disabled = false;
        captureBtn.textContent = "Capture All Tabs";
        return;
      }

      if (response && response.status === "started") {
        status.textContent = "Capture started; downloads will begin shortly.";
        captureBtn.textContent = "Done";
      } else {
        status.textContent = "Failed to capture all tabs.";
        captureBtn.disabled = false;
        captureBtn.textContent = "Capture All Tabs";
      }
    });
  });
}
