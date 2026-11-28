"use strict";

if (window.matchMedia("(display-mode: standalone)").matches || navigator.standalone) {
  document.getElementById("install-help").hidden = true;
}

if ("serviceWorker" in navigator && location.protocol === "https:") {
  navigator.serviceWorker.register("./sw.js").catch(error => {
    console.warn("オフライン用の準備に失敗しました。", error);
  });
}
