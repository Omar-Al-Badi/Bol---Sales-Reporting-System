(function () {
  function isJsonContentType(contentType) {
    return typeof contentType === "string" && contentType.indexOf("application/json") !== -1;
  }

  function unexpectedResponseMessage(status) {
    return (
      "Server returned an unexpected response (HTTP " +
      status +
      "). If using ngrok, ensure the tunnel is running."
    );
  }

  function parseResponse(res) {
    var contentType = res.headers.get("content-type") || "";
    if (isJsonContentType(contentType)) {
      return res.json().then(function (data) {
        return { ok: res.ok, status: res.status, data: data };
      });
    }

    return res.text().then(function (body) {
      if (isJsonContentType(contentType) || (body && body.charAt(0) === "{")) {
        try {
          return { ok: res.ok, status: res.status, data: JSON.parse(body) };
        } catch (e) {
          // fall through to friendly error
        }
      }

      var message = unexpectedResponseMessage(res.status);
      if (body && body.indexOf("ERR_NGROK_6024") !== -1) {
        message =
          "ngrok blocked this request. Refresh the page and try again.";
      }

      return {
        ok: false,
        status: res.status,
        data: { error: message },
      };
    });
  }

  function bolFetch(path, options) {
    options = options || {};
    var headers = new Headers(options.headers || {});
    headers.set("ngrok-skip-browser-warning", "true");

    var body = options.body;
    if (body && !(body instanceof FormData) && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }

    return fetch(path, {
      method: options.method || "GET",
      credentials: "same-origin",
      headers: headers,
      body: body,
      signal: options.signal,
    }).then(parseResponse);
  }

  window.bolFetch = bolFetch;
})();
