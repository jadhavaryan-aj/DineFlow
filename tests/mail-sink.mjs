// SMTPS loopback only. No message is relayed, persisted or logged.
import { createServer } from "node:tls";
import { execFileSync } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
export async function mailbox() {
  const dir = mkdtempSync(join(tmpdir(), "df-mail-"));
  const cert = join(dir, "test.pem"),
    key = join(dir, "key.pem"),
    config = join(dir, "test.cnf");
  writeFileSync(
    config,
    "[req]\nprompt=no\ndistinguished_name=dn\nx509_extensions=ext\n[dn]\nCN=127.0.0.1\n[ext]\nsubjectAltName=IP:127.0.0.1\nbasicConstraints=CA:TRUE\n",
  );
  execFileSync(
    "openssl",
    [
      "req",
      "-new",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-days",
      "1",
      "-keyout",
      key,
      "-out",
      cert,
      "-config",
      config,
    ],
    { stdio: "ignore" },
  );
  const codes = [];
  const server = createServer(
    { key: readFileSync(key), cert: readFileSync(cert) },
    (socket) => {
      let raw = "",
        message = false;
      socket.on("error", () => socket.destroy());
      socket.write("220 localhost SMTP ready\r\n");
      socket.on("data", (chunk) => {
        raw += chunk;
        while (raw.includes("\r\n")) {
          const pos = raw.indexOf("\r\n"),
            line = raw.slice(0, pos);
          raw = raw.slice(pos + 2);
          if (message && line !== ".") {
            const match = line.match(/code: (\d{8})/);
            if (match) codes.push(match[1]);
            continue;
          }
          message = line === "DATA";
          socket.write(
            (line.startsWith("EHLO")
              ? "250-localhost\r\n250 AUTH PLAIN"
              : line.startsWith("AUTH")
                ? "235 OK"
                : message
                  ? "354 continue"
                  : "250 OK") + "\r\n",
          );
        }
      });
    },
  );
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return {
    env: {
      SMTP_URL: "smtps://test:test@127.0.0.1:" + server.address().port,
      EMAIL_FROM: "test@example.test",
      NODE_EXTRA_CA_CERTS: cert,
    },
    async pin() {
      for (let i = 0; i < 100; i++) {
        if (codes.length) return codes.shift();
        await wait(50);
      }
      throw Error("Local mail was not received");
    },
    close() {
      server.close();
      rmSync(dir, { recursive: true });
    },
  };
}
