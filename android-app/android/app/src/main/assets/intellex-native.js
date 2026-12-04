// Runs at the start of every InTelleX page (and frame) inside the Android app, before the page's own scripts.
// It gives the page what a WebView lacks, without needing the website to change:
//   window.print()      → Android's print dialog (a WebView ignores it)
//   navigator.share()   → the Android share sheet (a WebView has no Web Share API)
//   <a download>        → the file is shared instead of silently doing nothing
// and window.IntellexApp, so the website can tell it is in the app (lib/nativeApp.ts).
(function () {
  if (window.IntellexApp) return;

  function cap() {
    try {
      if (window.Capacitor && window.Capacitor.nativePromise) return window.Capacitor;
      if (window.parent !== window && window.parent.Capacitor) return window.parent.Capacitor;
      if (window.top && window.top.Capacitor) return window.top.Capacitor;
    } catch (e) {}
    return null;
  }

  function call(method, options) {
    var c = cap();
    if (!c || !c.nativePromise) return Promise.reject(new Error("InTelleX app bridge not ready"));
    return c.nativePromise("IntellexNative", method, options || {});
  }

  function toBase64(blob) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () {
        var s = String(r.result);
        resolve(s.slice(s.indexOf(",") + 1));
      };
      r.onerror = function () {
        reject(r.error);
      };
      r.readAsDataURL(blob);
    });
  }

  function shareFiles(files, title) {
    return Promise.all(
      Array.prototype.map.call(files, function (f) {
        return toBase64(f).then(function (data) {
          return { data: data, name: f.name || "file", mimeType: f.type || "application/octet-stream" };
        });
      })
    ).then(function (list) {
      return call("shareFile", { files: list, title: title || "" });
    });
  }

  function saveBlob(url, name) {
    return fetch(url)
      .then(function (r) {
        return r.blob();
      })
      .then(function (blob) {
        return toBase64(blob).then(function (data) {
          return call("shareFile", { data: data, name: name || "intellex-file", mimeType: blob.type || "application/octet-stream", title: name || "" });
        });
      });
  }

  var isTop = window === window.top;

  window.IntellexApp = {
    platform: "android",
    version: 1,
    call: call,
    saveBlob: saveBlob,
    shareFiles: shareFiles,
  };

  // Printing: the page on screen, or, inside a frame, that frame's page.
  window.print = function () {
    var name = document.title || "InTelleX";
    if (isTop) {
      call("printPage", { name: name }).catch(function () {});
      return;
    }
    var base = location.href;
    try {
      if (base.indexOf("http") !== 0) base = window.parent.location.href;
    } catch (e) {}
    call("printHtml", { html: "<!doctype html>" + document.documentElement.outerHTML, baseUrl: base, name: name }).catch(function () {});
  };

  // Web Share.
  try {
    Object.defineProperty(navigator, "canShare", {
      configurable: true,
      value: function (data) {
        return !!data && !!(data.url || data.text || data.title || (data.files && data.files.length));
      },
    });
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: function (data) {
        data = data || {};
        if (data.files && data.files.length) return shareFiles(data.files, data.title).then(function () {});
        var text = [data.text, data.url].filter(Boolean).join("\n");
        return call("shareText", { text: text, title: data.title || "" }).then(function () {});
      },
    });
  } catch (e) {}

  // Downloads: a file made in the page (blob:/data:) is shared from here; a file from InTelleX is fetched by the app
  // with the right name. Anything else (another site) is left to the WebView, which opens it outside the app.
  function download(a) {
    if (!a || !a.hasAttribute || !a.hasAttribute("download")) return false;
    var href = a.href || "";
    var name = a.getAttribute("download") || "";
    if (href.indexOf("blob:") === 0 || href.indexOf("data:") === 0) {
      saveBlob(href, name).catch(function () {});
      return true;
    }
    if (href.indexOf(location.origin + "/") === 0) {
      call("downloadUrl", { url: href, name: name }).catch(function () {});
      return true;
    }
    return false;
  }

  var click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (download(this)) return;
    return click.apply(this, arguments);
  };
  document.addEventListener(
    "click",
    function (e) {
      if (e.defaultPrevented || e.button !== 0) return;
      var a = e.target && e.target.closest ? e.target.closest("a[download]") : null;
      if (a && download(a)) e.preventDefault();
    },
    true
  );
})();
