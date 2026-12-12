// Never cache signed-in HTML, job data or photos on a shared device.
self.addEventListener("fetch", (event) => {
  if (
    event.request.mode !== "navigate" ||
    new URL(event.request.url).pathname !== "/"
  )
    return;
  event.respondWith(
    fetch(event.request).catch(
      () =>
        new Response(
          '<!doctype html><html lang="en"><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>FieldDesk offline</title><main style="max-width:360px;margin:14vh auto;padding:24px;font:16px system-ui;color:#191e31"><h1>FieldDesk</h1><p>You’re offline. Reconnect to load your work.</p><a href="/">Try again</a></main></html>',
          { headers: { "Content-Type": "text/html;charset=UTF-8" } },
        ),
    ),
  );
});
