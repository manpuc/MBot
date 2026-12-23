require('dotenv').config();

if (!process.env.DISCORD_BOT_TOKEN) {
  console.log("DISCORD_BOT_TOKENを設定してください。");
  process.exit(1);
}

const http = require("http");
const querystring = require("node:querystring");

const MAX_PAYLOAD_SIZE = 64 * 1024; // 最大64KB

const server = http
  .createServer(function(req, res) {
    if (req.method === "POST") {
      let data = "";
      let receivedBytes = 0;
      let isTooLarge = false;

      req.on("data", function(chunk) {
        if (isTooLarge) return;

        receivedBytes += Buffer.byteLength(chunk);
        if (receivedBytes > MAX_PAYLOAD_SIZE) {
          isTooLarge = true;
          res.writeHead(413, { "Content-Type": "text/plain" });
          res.end("Payload Too Large");
          req.destroy();
          return;
        }
        data += chunk;
      });

      req.on("end", function() {
        if (isTooLarge) return;

        if (!data || data.trim() === "") {
          res.writeHead(400, { "Content-Type": "text/plain" });
          res.end("No post data");
          return;
        }

        try {
          let dataObject = querystring.parse(data);
          console.log("post:" + dataObject.type);
          if (dataObject.type === "wake") {
            console.log("Woke up in post");
            res.writeHead(200, { "Content-Type": "text/plain" });
            res.end("OK"); // UptimeRobot用
            return;
          }
          res.writeHead(200, { "Content-Type": "text/plain" });
          res.end("OK");
        } catch {
          res.writeHead(400, { "Content-Type": "text/plain" });
          res.end("Bad Request");
        }
      });

      req.on("error", function(err) {
        console.error("HTTP request error:", err);
      });
    } else if (req.method === "GET") {
      res.writeHead(200, { "Content-Type": "text/plain" });
      res.end("Discord Bot is Operating!");
    } else {
      res.writeHead(404);
      res.end();
    }
  })
  .listen(process.env.PORT || 3000, () => {
    console.log(`Server listening on port ${process.env.PORT || 3000}`);
  });

server.on("error", (err) => {
  console.error("HTTP server error:", err);
});

require("./code.js");
