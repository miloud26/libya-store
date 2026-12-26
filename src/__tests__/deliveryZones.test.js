import deliveryZones from "../deliveryZones.json";

// فورم المتجر يعرض فقط مناطق قائمة أسعار العميل المدعومة لدى شركة
// التوصيل: 133 منطقة و481 منطقة فرعية، بلا المناطق الداخلية للشركة.
describe("deliveryZones — customer price list only", () => {
  const zones = deliveryZones.zones;

  test("exactly 133 zones and 481 subzones", () => {
    expect(zones).toHaveLength(133);
    expect(zones.reduce((n, z) => n + z.subzones.length, 0)).toBe(481);
  });

  test("no internal company zones", () => {
    for (const z of zones) {
      expect(z.name.trim()).not.toMatch(/^دخل الشرك/);
      expect(z.subzones.length).toBeGreaterThan(0);
    }
  });

  test("every subzone has a positive numeric fee and unique ids", () => {
    const zoneIds = new Set();
    const subIds = new Set();
    for (const z of zones) {
      expect(zoneIds.has(z.id)).toBe(false);
      zoneIds.add(z.id);
      for (const s of z.subzones) {
        expect(typeof s.fee).toBe("number");
        expect(s.fee).toBeGreaterThan(0);
        expect(subIds.has(s.id)).toBe(false);
        subIds.add(s.id);
      }
    }
  });
});
