#!/usr/bin/env node
// استخراج كل مناطق شركة التوصيل Accuratess وأسعارها إلى قاعدة بيانات داخلية
// src/deliveryZones.json حتى يحمّل المتجر بسرعة دون استدعاء API عند كل صفحة.
// التشغيل: ACCURATESS_USERNAME=... ACCURATESS_PASSWORD=... npm run extract-zones
const fs = require('fs');
const path = require('path');

const ENDPOINT = process.env.ACCURATESS_ENDPOINT || 'https://forsan.lg.accuratess.com:8443/graphql';
const USERNAME = process.env.ACCURATESS_USERNAME;
const PASSWORD = process.env.ACCURATESS_PASSWORD;
const SERVICE_ID = Number(process.env.ACCURATESS_SERVICE_ID || 1); // شحن عادي
const SENDER_ZONE_ID = Number(process.env.ACCURATESS_SENDER_ZONE_ID || 1); // طرابلس
const SENDER_SUBZONE_ID = Number(process.env.ACCURATESS_SENDER_SUBZONE_ID || 1);
const REFERENCE_PRICE = Number(process.env.ACCURATESS_REFERENCE_PRICE || 100);

async function gql(query, variables, token) {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Language': 'ar',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ query, variables }),
  });
  const json = await res.json();
  if (json.errors?.length) throw new Error(json.errors.map((e) => e.message).join(' | '));
  return json.data;
}

async function main() {
  if (!USERNAME || !PASSWORD) {
    console.error('ضع ACCURATESS_USERNAME و ACCURATESS_PASSWORD في البيئة أولًا.');
    process.exit(1);
  }
  const login = await gql(
    'mutation($input: LoginInput!){ login(input:$input){ token } }',
    { input: { username: USERNAME, password: PASSWORD, rememberMe: true } },
  );
  const token = login.login.token;

  const zonesData = await gql(
    'query($input: FilterZonesInput){ listZonesDropdown(input:$input){ id name } }',
    { input: { active: true, service: { serviceId: SERVICE_ID, fromZoneId: SENDER_ZONE_ID, fromSubzoneId: SENDER_SUBZONE_ID, customerTypeCode: 'MERCHANT' } } },
    token,
  );
  // قائمة أسعار العميل فقط: المناطق الداخلية للشركة (دخل الشركة…) ليست
  // مناطق توصيل للزبون ولا تدخل فورم المتجر أبدًا.
  const isInternalZone = (name) => /^دخل الشرك/.test(String(name || '').trim());
  const zones = [];
  for (const zone of (zonesData.listZonesDropdown || []).filter((z) => !isInternalZone(z.name))) {
    const subs = await gql(
      'query($input: FilterZonesInput){ listZonesDropdown(input:$input){ id name } }',
      { input: { active: true, parentId: zone.id } },
      token,
    );
    const subzones = [];
    for (const sub of subs.listZonesDropdown || []) {
      let fee = null;
      try {
        const fees = await gql(
          'query($input: CalculateShipmentFeesInput!){ calculateShipmentFees(input:$input){ delivery weight collection total } }',
          { input: { serviceId: SERVICE_ID, weight: 1, senderZoneId: SENDER_ZONE_ID, senderSubzoneId: SENDER_SUBZONE_ID, recipientZoneId: zone.id, recipientSubzoneId: sub.id, price: REFERENCE_PRICE, priceTypeCode: 'EXCLD' } },
          token,
        );
        const f = fees.calculateShipmentFees;
        fee = (f.delivery || 0) + (f.weight || 0) + (f.collection || 0);
      } catch (e) {
        console.warn(`رسوم ${zone.name}/${sub.name}: ${e.message}`);
      }
      // فرعية بلا سعر في قائمة أسعار العميل = غير مدعومة، لا تُعرض.
      if (typeof fee === 'number' && fee > 0) subzones.push({ id: sub.id, name: sub.name, fee });
    }
    if (subzones.length) zones.push({ id: zone.id, name: zone.name, subzones });
    console.log(`${zone.name}: ${subzones.length} منطقة فرعية مدعومة`);
  }

  const out = { extractedAt: new Date().toISOString(), serviceId: SERVICE_ID, senderZoneId: SENDER_ZONE_ID, zones };
  const dest = path.join(__dirname, '..', 'src', 'deliveryZones.json');
  fs.writeFileSync(dest, JSON.stringify(out, null, 1));
  console.log(`حُفظ ${zones.length} منطقة / ${zones.reduce((n, z) => n + z.subzones.length, 0)} فرعية في ${dest}`);
}

main().catch((e) => { console.error(e.message); process.exit(1); });
