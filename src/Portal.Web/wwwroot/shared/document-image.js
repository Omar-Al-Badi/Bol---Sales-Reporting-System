(function () {
  var OUTPUT_WIDTH = 800;
  var OUTPUT_HEIGHT = 1100;
  var FOOTER_HEIGHT = 76;
  var FOOTER_PADDING = 12;
  var CORNER_HIT_RADIUS = 44;
  var HANDLE_RADIUS = 10;
  var CORNER_KEYS = [
    "topLeftCorner",
    "topRightCorner",
    "bottomRightCorner",
    "bottomLeftCorner",
  ];

  var cvReadyPromise = null;
  var jscanifyReadyPromise = null;
  var jspdfReadyPromise = null;

  function waitForOpenCv() {
    if (typeof cv !== "undefined" && cv.Mat) {
      return Promise.resolve();
    }
    if (!cvReadyPromise) {
      cvReadyPromise = new Promise(function (resolve, reject) {
        var attempts = 0;
        var interval = setInterval(function () {
          attempts += 1;
          if (typeof cv !== "undefined" && cv.Mat) {
            clearInterval(interval);
            resolve();
            return;
          }
          if (attempts >= 200) {
            clearInterval(interval);
            reject(new Error("Document scanner failed to load."));
          }
        }, 100);
      });
    }
    return cvReadyPromise;
  }

  function waitForJscanify() {
    if (typeof jscanify !== "undefined") {
      return Promise.resolve();
    }
    if (!jscanifyReadyPromise) {
      jscanifyReadyPromise = new Promise(function (resolve, reject) {
        var attempts = 0;
        var interval = setInterval(function () {
          attempts += 1;
          if (typeof jscanify !== "undefined") {
            clearInterval(interval);
            resolve();
            return;
          }
          if (attempts >= 200) {
            clearInterval(interval);
            reject(new Error("Document scanner library failed to load."));
          }
        }, 100);
      });
    }
    return jscanifyReadyPromise;
  }

  function ensureJsPdf(scriptSrc) {
    if (window.jspdf && window.jspdf.jsPDF) {
      return Promise.resolve();
    }
    if (!jspdfReadyPromise) {
      jspdfReadyPromise = new Promise(function (resolve, reject) {
        var script = document.createElement("script");
        script.src = scriptSrc || "/upload-document/jspdf.umd.min.js";
        script.onload = function () {
          resolve();
        };
        script.onerror = function () {
          reject(new Error("Unable to load PDF library."));
        };
        document.head.appendChild(script);
      });
    }
    return jspdfReadyPromise;
  }

  function cloneCorners(source) {
    if (!source) return null;
    return {
      topLeftCorner: { x: source.topLeftCorner.x, y: source.topLeftCorner.y },
      topRightCorner: { x: source.topRightCorner.x, y: source.topRightCorner.y },
      bottomLeftCorner: { x: source.bottomLeftCorner.x, y: source.bottomLeftCorner.y },
      bottomRightCorner: { x: source.bottomRightCorner.x, y: source.bottomRightCorner.y },
    };
  }

  function defaultInsetCorners(img) {
    var w = img.naturalWidth;
    var h = img.naturalHeight;
    var insetX = w * 0.1;
    var insetY = h * 0.1;
    return {
      topLeftCorner: { x: insetX, y: insetY },
      topRightCorner: { x: w - insetX, y: insetY },
      bottomLeftCorner: { x: insetX, y: h - insetY },
      bottomRightCorner: { x: w - insetX, y: h - insetY },
    };
  }

  function parseCornersJson(json) {
    if (!json) return null;
    try {
      var parsed = typeof json === "string" ? JSON.parse(json) : json;
      if (
        parsed &&
        parsed.topLeftCorner &&
        parsed.topRightCorner &&
        parsed.bottomLeftCorner &&
        parsed.bottomRightCorner
      ) {
        return cloneCorners(parsed);
      }
    } catch (e) {
      return null;
    }
    return null;
  }

  function parseShortagesJson(json) {
    if (!json) return [];
    try {
      var parsed = typeof json === "string" ? JSON.parse(json) : json;
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }

  function detectAndCrop(img, cornerPoints) {
    if (typeof jscanify === "undefined") {
      throw new Error("Document scanner library failed to load.");
    }
    var scanner = new jscanify();
    var croppedCanvas = scanner.extractPaper(
      img,
      OUTPUT_WIDTH,
      OUTPUT_HEIGHT,
      cornerPoints || undefined
    );
    if (!croppedCanvas || !croppedCanvas.width || !croppedCanvas.height) {
      return null;
    }
    return croppedCanvas;
  }

  function canvasToBlob(canvas, type) {
    var mimeType = type || "image/jpeg";
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (blob) {
          resolve(blob);
          return;
        }
        try {
          var dataUrl = canvas.toDataURL(mimeType, 0.92);
          resolve(dataUrlToBlob(dataUrl, mimeType));
        } catch (err) {
          reject(new Error("Unable to prepare cropped image."));
        }
      }, mimeType, 0.92);
    });
  }

  function dataUrlToBlob(dataUrl, type) {
    var parts = dataUrl.split(",");
    var mimeType = type || "image/jpeg";
    if (parts[0] && parts[0].indexOf("data:") >= 0) {
      var mimeMatch = parts[0].match(/data:([^;]+)/);
      if (mimeMatch) mimeType = mimeMatch[1];
    }
    var binary = atob(parts[parts.length - 1]);
    var len = binary.length;
    var bytes = new Uint8Array(len);
    for (var i = 0; i < len; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mimeType });
  }

  function loadImageFromBlob(blob) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(blob);
      var img = new Image();
      img.onload = function () {
        resolve({ img: img, url: url });
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error("Unable to load image."));
      };
      img.src = url;
    });
  }

  function loadImageFromUrl(url) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = function () {
        resolve(img);
      };
      img.onerror = function () {
        reject(new Error("Unable to load image."));
      };
      img.src = url;
    });
  }

  var RECEIVED_LABEL = "Received:";
  var SHORTAGE_LABEL = "Shortage:";
  var NO_PRODUCTS_TEXT = "No fuel products";
  var FOOTER_SEPARATOR = " · ";
  var LABEL_GAP = 8;

  function formatDeliveryValue(value) {
    var num = parseFloat(value);
    if (!value || value === "0" || num === 0) {
      return "N/A";
    }
    return value + " L";
  }

  function buildDeliveryFooterRows(shortages) {
    var list = shortages || [];
    if (!list.length) {
      return {
        receivedLabel: RECEIVED_LABEL,
        shortageLabel: SHORTAGE_LABEL,
        receivedCells: [NO_PRODUCTS_TEXT],
        shortageCells: [NO_PRODUCTS_TEXT],
      };
    }
    return {
      receivedLabel: RECEIVED_LABEL,
      shortageLabel: SHORTAGE_LABEL,
      receivedCells: list.map(function (item) {
        return item.fuel + ": " + formatDeliveryValue(item.received);
      }),
      shortageCells: list.map(function (item) {
        return item.fuel + ": " + formatDeliveryValue(item.shortage);
      }),
    };
  }

  function measureDeliveryFooterWidth(ctx, rows) {
    var labelWidth = Math.max(
      ctx.measureText(rows.receivedLabel).width,
      ctx.measureText(rows.shortageLabel).width
    );
    var separatorWidth = ctx.measureText(FOOTER_SEPARATOR).width;
    var total = labelWidth + LABEL_GAP;
    var i;
    for (i = 0; i < rows.receivedCells.length; i += 1) {
      if (i > 0) {
        total += separatorWidth;
      }
      total += Math.max(
        ctx.measureText(rows.receivedCells[i]).width,
        ctx.measureText(rows.shortageCells[i]).width
      );
    }
    return {
      total: total,
      labelWidth: labelWidth,
      separatorWidth: separatorWidth,
    };
  }

  function drawAlignedDeliveryFooter(ctx, shortages, billWidth, billHeight) {
    var rows = buildDeliveryFooterRows(shortages);
    ctx.fillStyle = "#111827";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";

    var fontSize = 16;
    var minFontSize = 10;
    var maxWidth = billWidth - FOOTER_PADDING * 2;
    var lineGap = 4;
    var metrics;

    while (fontSize >= minFontSize) {
      ctx.font = "600 " + fontSize + "px Inter, system-ui, sans-serif";
      metrics = measureDeliveryFooterWidth(ctx, rows);
      if (metrics.total <= maxWidth) {
        break;
      }
      fontSize -= 1;
    }

    var lineHeight = fontSize + lineGap;
    var footerCenterY = billHeight + FOOTER_HEIGHT / 2;
    var receivedY = footerCenterY - lineHeight / 2;
    var shortageY = footerCenterY + lineHeight / 2;
    var x = (billWidth - metrics.total) / 2;

    ctx.fillText(rows.receivedLabel, x, receivedY);
    ctx.fillText(rows.shortageLabel, x, shortageY);
    x += metrics.labelWidth + LABEL_GAP;

    var i;
    for (i = 0; i < rows.receivedCells.length; i += 1) {
      if (i > 0) {
        ctx.fillText(FOOTER_SEPARATOR, x, receivedY);
        ctx.fillText(FOOTER_SEPARATOR, x, shortageY);
        x += metrics.separatorWidth;
      }
      var colWidth = Math.max(
        ctx.measureText(rows.receivedCells[i]).width,
        ctx.measureText(rows.shortageCells[i]).width
      );
      ctx.fillText(rows.receivedCells[i], x, receivedY);
      ctx.fillText(rows.shortageCells[i], x, shortageY);
      x += colWidth;
    }
  }

  function composeBillCanvas(billSource, shortages) {
    var billWidth = billSource.naturalWidth || billSource.width;
    var billHeight = billSource.naturalHeight || billSource.height;
    var canvas = document.createElement("canvas");
    canvas.width = billWidth;
    canvas.height = billHeight + FOOTER_HEIGHT;
    var ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Unable to prepare review image.");
    }

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(billSource, 0, 0, billWidth, billHeight);

    ctx.fillStyle = "#f3f4f6";
    ctx.fillRect(0, billHeight, billWidth, FOOTER_HEIGHT);
    drawAlignedDeliveryFooter(ctx, shortages, billWidth, billHeight);

    return canvas;
  }

  function renderCompositeBillImage(croppedBlob, shortages) {
    return loadImageFromBlob(croppedBlob).then(function (loaded) {
      try {
        return composeBillCanvas(loaded.img, shortages);
      } finally {
        URL.revokeObjectURL(loaded.url);
      }
    });
  }

  function renderCompositeFromImage(img, corners, shortages) {
    var croppedCanvas = detectAndCrop(img, corners);
    if (!croppedCanvas) {
      throw new Error("Unable to crop with these corners.");
    }
    return composeBillCanvas(croppedCanvas, shortages);
  }

  function canvasToPdfBlob(canvas) {
    return ensureJsPdf().then(function () {
      var jsPDF = window.jspdf.jsPDF;
      var pxToMm = 0.264583;
      var widthMm = canvas.width * pxToMm;
      var heightMm = canvas.height * pxToMm;
      var orientation = canvas.width > canvas.height ? "landscape" : "portrait";
      var pdf = new jsPDF({
        orientation: orientation,
        unit: "mm",
        format: [widthMm, heightMm],
      });
      var imgData = canvas.toDataURL("image/jpeg", 0.92);
      pdf.addImage(imgData, "JPEG", 0, 0, widthMm, heightMm);
      return pdf.output("blob");
    });
  }

  function croppedBlobToPdfBlob(croppedBlob, shortages) {
    return renderCompositeBillImage(croppedBlob, shortages).then(function (canvas) {
      return canvasToPdfBlob(canvas);
    });
  }

  function imageToBlob(img, type) {
    var canvas = document.createElement("canvas");
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    var ctx = canvas.getContext("2d");
    if (!ctx) return Promise.reject(new Error("Unable to export image."));
    ctx.drawImage(img, 0, 0);
    return canvasToBlob(canvas, type || "image/jpeg");
  }

  function clampCorner(point, img) {
    return {
      x: Math.max(0, Math.min(img.naturalWidth, point.x)),
      y: Math.max(0, Math.min(img.naturalHeight, point.y)),
    };
  }

  window.BillImage = {
    CORNER_KEYS: CORNER_KEYS,
    CORNER_HIT_RADIUS: CORNER_HIT_RADIUS,
    HANDLE_RADIUS: HANDLE_RADIUS,
    waitForOpenCv: waitForOpenCv,
    waitForJscanify: waitForJscanify,
    ensureJsPdf: ensureJsPdf,
    cloneCorners: cloneCorners,
    defaultInsetCorners: defaultInsetCorners,
    parseCornersJson: parseCornersJson,
    parseShortagesJson: parseShortagesJson,
    formatDeliveryValue: formatDeliveryValue,
    detectAndCrop: detectAndCrop,
    canvasToBlob: canvasToBlob,
    canvasToPdfBlob: canvasToPdfBlob,
    renderCompositeBillImage: renderCompositeBillImage,
    renderCompositeFromImage: renderCompositeFromImage,
    croppedBlobToPdfBlob: croppedBlobToPdfBlob,
    loadImageFromUrl: loadImageFromUrl,
    loadImageFromBlob: loadImageFromBlob,
    imageToBlob: imageToBlob,
    clampCorner: clampCorner,
  };
})();
