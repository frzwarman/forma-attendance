import assert from "node:assert/strict";
import { it } from "node:test";
import { findOfficial } from "./officials";

it("matches officials however the name is typed", () => {
  assert.equal(findOfficial("La Bayoni")?.room, "Suite Room");
  assert.equal(findOfficial("DR. la  bayoni, S.H., M.H.")?.name, "Dr. La Bayoni");
  assert.equal(findOfficial("Moh Sitoh Anang")?.smoking, true);
  assert.equal(findOfficial("yusti erlina")?.smoking, false);
  assert.equal(findOfficial("LA BAYONI")?.name, "Dr. La Bayoni");
  assert.equal(findOfficial("la bayoni")?.name, "Dr. La Bayoni");
  assert.equal(findOfficial("fAlCaO sIlAbAn")?.name, "Falcao Silaban");
  assert.equal(findOfficial("  yusti   ERLINA ")?.name, "Yusti Erlina");
  assert.equal(findOfficial("Kurniawan Saputra"), undefined);
  assert.equal(findOfficial("IPUNG")?.flight?.code, "GA 186");
  assert.equal(findOfficial("sahril")?.smoking, true);
  assert.equal(findOfficial("Budi"), undefined);
});
