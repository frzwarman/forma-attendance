import assert from "node:assert/strict";
import { it } from "node:test";
import { findOfficial } from "./officials";

it("matches officials however the name is typed", () => {
  assert.equal(findOfficial("La Bayoni")?.stay.roomType, "Suite Room");
  assert.equal(findOfficial("DR. la  bayoni, S.H., M.H.")?.name, "Dr. La Bayoni");
  assert.equal(findOfficial("Moh Sitoh Anang")?.stay.smoking, true);
  assert.equal(findOfficial("yusti erlina")?.stay.smoking, false);
  assert.equal(findOfficial("LA BAYONI")?.name, "Dr. La Bayoni");
  assert.equal(findOfficial("la bayoni")?.name, "Dr. La Bayoni");
  assert.equal(findOfficial("fAlCaO sIlAbAn")?.name, "Falcao Silaban");
  assert.equal(findOfficial("  yusti   ERLINA ")?.name, "Yusti Erlina");
  assert.equal(findOfficial("Kurniawan Saputra"), undefined);
  assert.equal(findOfficial("IPUNG")?.flight?.code, "GA 186");
  assert.deepEqual(findOfficial("sahril")?.stay, { hotel: "Hotel Santika", room: "105", roomType: undefined, smoking: true, checkIn: { day: "Jumat", time: "14.00" }, checkOut: { day: "Senin", time: "12.00" } });
  assert.equal(findOfficial("Budi"), undefined);
});
