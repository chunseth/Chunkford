const status = document.getElementById("offline");
if (location.protocol === "file:") {
  status.textContent =
    "This file works offline. Home Screen installation needs the HTTPS website.";
} else if (isSecureContext && "serviceWorker" in navigator) {
  status.textContent = "Saving the lab for offline use…";
  navigator.serviceWorker
    .register("./sw.js", { scope: "./", updateViaCache: "none" })
    .then(() => navigator.serviceWorker.ready)
    .then(() => {
      status.textContent = "Ready offline on this device.";
    })
    .catch(() => {
      status.textContent =
        "Offline setup failed. Reload while online to try again.";
    });
} else {
  status.textContent =
    "Offline setup requires HTTPS and a browser with service workers.";
}
