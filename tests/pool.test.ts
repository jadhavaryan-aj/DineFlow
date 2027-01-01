import test from "node:test";
import assert from "node:assert/strict";
import { poolSize } from "../lib/db";

test("only pooled Neon hosts use the larger per-process pool", () => {
  assert.equal(poolSize("ep-example-pooler.c-18.us-east-1.aws.neon.tech"), 8);
  assert.equal(poolSize("ep-example.c-18.us-east-1.aws.neon.tech"), 6);
  assert.equal(poolSize("ep-example-pooler.example.org"), 6);
  assert.equal(poolSize("127.0.0.1"), 6);
});
