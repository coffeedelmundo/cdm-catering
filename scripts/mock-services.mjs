// Local mock for Turnstile siteverify and the Resend API.
// Use with .dev.vars:
//   TURNSTILE_VERIFY_URL=http://127.0.0.1:9999/siteverify
//   RESEND_API_URL=http://127.0.0.1:9999/emails
// Every email "sent" is written to email-previews/ as .html and .txt.
import http from "node:http";
import fs from "node:fs";
fs.mkdirSync("email-previews", { recursive: true });
let n = 0;
http.createServer((req, res) => {
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    if (req.url === "/siteverify") {
      res.end(JSON.stringify({ success: !body.includes("response=fail") }));
      return;
    }
    if (req.url === "/emails") {
      const msg = JSON.parse(body);
      const id = `mock_${++n}`;
      const toStr = [].concat(msg.to).join(", ");
      const base = `email-previews/${id}-${toStr.replace(/[^a-z0-9]/gi, "_").slice(0, 60)}`;
      fs.writeFileSync(base + ".html", msg.html);
      fs.writeFileSync(base + ".txt", `From: ${msg.from}\nTo: ${toStr}\n${msg.cc ? `Cc: ${[].concat(msg.cc).join(", ")}\n` : ""}Reply-To: ${msg.reply_to}\nSubject: ${msg.subject}\n\n${msg.text}`);
      console.log("email", id, msg.subject);
      res.setHeader("content-type", "application/json");
      res.end(JSON.stringify({ id }));
      return;
    }
    res.statusCode = 404; res.end();
  });
}).listen(9999, () => console.log("mock services on :9999"));
