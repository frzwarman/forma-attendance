import assert from "node:assert/strict";
import { it } from "node:test";
import { endDue } from "./rundown";

const at = (wib: string) => Date.parse(`${wib}+07:00`);

it("reminds from 5 minutes before a session ends, until 10 minutes after", () => {
  assert.equal(endDue(at("2026-12-19T11:54:59")), null);
  assert.equal(endDue(at("2026-12-19T11:55:00")), "2026-12-19T12:00:00+07:00");
  assert.equal(endDue(at("2026-12-19T12:09:59")), "2026-12-19T12:00:00+07:00");
  assert.equal(endDue(at("2026-12-19T12:10:00")), null);
  assert.equal(endDue(at("2026-12-20T17:56:00")), "2026-12-20T18:00:00+07:00");
  assert.equal(endDue(at("2026-12-19T14:00:00")), null);
});
