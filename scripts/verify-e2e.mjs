import assert from "assert";

const BASE = process.env.BASE_URL || "http://127.0.0.1:3000";

async function run() {
  console.log("1. Authenticating with Auth.js...");
  const csrfRes = await fetch(`${BASE}/api/auth/csrf`);
  const csrfCookies = csrfRes.headers.getSetCookie();
  const { csrfToken } = await csrfRes.json();

  const cookieJar = new Map();
  const absorbCookies = (arr) => {
    for (const c of arr || []) {
      const [pair] = c.split(";");
      const idx = pair.indexOf("=");
      if (idx > 0) cookieJar.set(pair.slice(0, idx), pair.slice(idx + 1));
    }
  };
  absorbCookies(csrfCookies);

  const cookieHeader = () => Array.from(cookieJar.entries()).map(([k, v]) => `${k}=${v}`).join("; ");

  const loginRes = await fetch(`${BASE}/api/auth/callback/credentials`, {
    method: "POST",
    redirect: "manual",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Cookie: cookieHeader(),
    },
    body: new URLSearchParams({
      csrfToken,
      email: "owner@ornaos.local",
      password: "OrnaOS@2026",
      json: "true",
    }),
  });
  absorbCookies(loginRes.headers.getSetCookie());

  const dashRes = await fetch(`${BASE}/api/dashboard`, { headers: { Cookie: cookieHeader() } });
  assert.strictEqual(dashRes.status, 200, "Dashboard should be accessible after login");
  const dash = await dashRes.json();
  assert(dash.rates.length >= 4, "Rates should be seeded");
  console.log("   OK: Logged in & Dashboard verified:", dash.company.name);

  console.log("2. Creating Jewellery Product + Tag PDF...");
  const prodRes = await fetch(`${BASE}/api/products`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookieHeader() },
    body: JSON.stringify({
      name: "E2E Verification 22K Gold Ring",
      category: "Ring",
      purityLabel: "22K (916)",
      grossWeightG: 2.6,
      stoneWeightG: 0.1,
      makingChargeType: "PER_GRAM",
      makingChargeVal: 600,
      stockQty: 2,
    }),
  });
  assert.strictEqual(prodRes.status, 200);
  const { product } = await prodRes.json();
  assert(product.code.startsWith("ORN-RIN-"), "Deterministic code generated");
  const tagPdf = await fetch(`${BASE}/api/products/tags-pdf?ids=${product.id}`, { headers: { Cookie: cookieHeader() } });
  assert.strictEqual(tagPdf.status, 200);
  const tagBuf = Buffer.from(await tagPdf.arrayBuffer());
  assert(tagBuf.toString("utf8", 0, 4) === "%PDF", "Tag sheet is a valid PDF");
  console.log("   OK: Created", product.code, "and verified Tag PDF");

  console.log("3. Creating POS Sale with Old Gold Exchange + Invoice PDF...");
  const saleRes = await fetch(`${BASE}/api/sales`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookieHeader() },
    body: JSON.stringify({
      action: "CREATE_SALE",
      paymentMode: "UPI",
      discountAmount: 0,
      paidAmount: 15000,
      items: [{ productId: product.id, qty: 1, ratePerGram: 7200 }],
      oldGold: {
        itemDescription: "Old 22K Ring",
        grossWeightG: 1.0,
        meltedPurityPct: 90,
        deductionPct: 2,
        ratePerGram24k: 7850,
      },
    }),
  });
  assert.strictEqual(saleRes.status, 200);
  const { invoice } = await saleRes.json();
  const invPdf = await fetch(`${BASE}/api/sales/${invoice.id}/pdf`, { headers: { Cookie: cookieHeader() } });
  assert.strictEqual(invPdf.status, 200);
  const invBuf = Buffer.from(await invPdf.arrayBuffer());
  assert(invBuf.toString("utf8", 0, 4) === "%PDF", "Invoice PDF is valid");
  console.log("   OK: POS Invoice", invoice.invoiceNo, "created & PDF verified");

  console.log("4. Smart Production Plan + Production Order + Job Card Stage Completion...");
  const planRes = await fetch(`${BASE}/api/manufacturing/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookieHeader() },
    body: JSON.stringify({
      action: "PLAN_PREVIEW",
      category: "Ring",
      purityLabel: "22K (916)",
      quantity: 10,
      targetPieceWtG: 2.5,
    }),
  });
  assert.strictEqual(planRes.status, 200);
  const plan = await planRes.json();
  assert(Number(plan.plan.fineGoldRequiredG) > 0, "Smart plan computed fine gold");

  const karRes = await fetch(`${BASE}/api/manufacturing/karigars`, { headers: { Cookie: cookieHeader() } });
  const { karigars } = await karRes.json();

  const poRes = await fetch(`${BASE}/api/manufacturing/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookieHeader() },
    body: JSON.stringify({
      action: "CREATE_ORDER",
      title: "E2E 10x 22K Rings",
      category: "Ring",
      purityLabel: "22K (916)",
      quantity: 10,
      targetPieceWtG: 2.5,
      dueDate: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
      karigarId: karigars[0].id,
      issueGoldG: 25.0,
    }),
  });
  assert.strictEqual(poRes.status, 200);
  const { jobCard } = await poRes.json();

  const jcPdf = await fetch(`${BASE}/api/manufacturing/job-cards/${jobCard.id}/pdf`, { headers: { Cookie: cookieHeader() } });
  assert.strictEqual(jcPdf.status, 200);
  assert(Buffer.from(await jcPdf.arrayBuffer()).toString("utf8", 0, 4) === "%PDF");

  const compRes = await fetch(`${BASE}/api/manufacturing/job-cards`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookieHeader() },
    body: JSON.stringify({
      jobCardId: jobCard.id,
      toStage: "COMPLETED",
      incomingWtG: 25.0,
      outgoingWtG: 24.4,
      scrapWtG: 0.4,
      makingCost: 5000,
      autoAddToShowroom: true,
    }),
  });
  assert.strictEqual(compRes.status, 200);
  const compData = await compRes.json();
  assert(compData.finishedProductId, "Completed job card auto-stocked finished product in showroom");
  console.log("   OK:", jobCard.jobCardNo, "completed & auto-stocked product", compData.finishedProductId);

  console.log("4b. Testing Partial Quantity Kanban Split (10 pcs: move 6 CASTING -> FILING)...");
  const splitPoRes = await fetch(`${BASE}/api/manufacturing/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookieHeader() },
    body: JSON.stringify({
      action: "CREATE_ORDER",
      title: "E2E Split Batch 10 Rings",
      category: "Ring",
      purityLabel: "22K (916)",
      quantity: 10,
      targetPieceWtG: 2.5,
      dueDate: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
      karigarId: karigars[0].id,
      issueGoldG: 25.0,
    }),
  });
  assert.strictEqual(splitPoRes.status, 200);
  const { jobCard: splitParent } = await splitPoRes.json();
  const splitMoveRes = await fetch(`${BASE}/api/manufacturing/job-cards`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookieHeader() },
    body: JSON.stringify({
      jobCardId: splitParent.id,
      toStage: "FILING",
      moveQty: 6,
      incomingWtG: 15.0,
      outgoingWtG: 14.8,
      scrapWtG: 0.15,
    }),
  });
  assert.strictEqual(splitMoveRes.status, 200);
  const splitMoveData = await splitMoveRes.json();
  assert(splitMoveData.splitJobCard, "Split job card created");
  assert.strictEqual(splitMoveData.splitJobCard.batchQty, 6);
  assert.strictEqual(splitMoveData.splitJobCard.currentStage, "FILING");
  console.log("   OK: Split 6 pcs ->", splitMoveData.splitJobCard.jobCardNo, "in FILING (4 pcs remain in CASTING)");

  console.log("4c. Testing Ahmedabad Live Rates & AI Price Auto-Fill...");
  const ahmRes = await fetch(`${BASE}/api/rates/ahmedabad-live`, { headers: { Cookie: cookieHeader() } });
  assert.strictEqual(ahmRes.status, 200);
  const ahmData = await ahmRes.json();
  console.log("   OK: Ahmedabad live fetch status:", ahmData.ok, "24K:", ahmData.gold24kPerGram, "22K:", ahmData.gold22kPerGram);

  const autoFillRes = await fetch(`${BASE}/api/ai/price-autofill`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookieHeader() },
    body: JSON.stringify({ category: "Bangle", purityLabel: "22K (916)", netWeightG: 10 }),
  });
  assert.strictEqual(autoFillRes.status, 200);
  const autoFill = await autoFillRes.json();
  assert(Number(autoFill.breakdown.totalAmount) > 0, "AI Price Auto-Fill calculated total");
  console.log("   OK: AI Price Auto-Fill for 10g 22K Bangle -> INR", autoFill.breakdown.totalAmount);

  console.log("5. Testing AI Assistant + Gujarati Voice Entry...");
  for (const prompt of [
    "Show today's sales",
    "How much gold is outstanding with Rameshbhai?",
    "Find rings under ₹20,000",
    "Prepare a manufacturing order for 50 rings",
    "Audit strong gold loss alerts",
    "Check free karigar and assign 10 rings",
    "Add new karigar SureshbhaiTest phone 9825099881 specialty Bangles",
    "Edit karigar SureshbhaiTest phone 9876543210 specialty Necklace",
    "Delete karigar SureshbhaiTest",
  ]) {
    const aiRes = await fetch(`${BASE}/api/ai/assistant`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader() },
      body: JSON.stringify({ message: prompt }),
    });
    assert.strictEqual(aiRes.status, 200);
    const ai = await aiRes.json();
    assert(ai.toolUsed && ai.reply, `AI responded for "${prompt}"`);
    if (ai.pendingConfirmation?.id && prompt.startsWith("Delete karigar")) {
      const delConf = await fetch(`${BASE}/api/ai/control-center`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: cookieHeader() },
        body: JSON.stringify({
          action: "HANDLE_CONFIRMATION",
          confirmationId: ai.pendingConfirmation.id,
          decision: "CONFIRMED",
        }),
      });
      assert.strictEqual(delConf.status, 200, "AI delete karigar confirmation succeeded");
    }
  }

  // Manual Karigar Add / Edit / Delete verification
  const mAdd = await fetch(`${BASE}/api/manufacturing/karigars`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookieHeader() },
    body: JSON.stringify({
      action: "CREATE_KARIGAR",
      name: "ManualKarigarTest",
      phone: "9898011223",
      specialty: "Polishing",
      wastageAllowancePct: 1.2,
      maxConcurrentJobs: 4,
    }),
  });
  assert.strictEqual(mAdd.status, 200);
  const { karigar: mk } = await mAdd.json();
  const mEdit = await fetch(`${BASE}/api/manufacturing/karigars`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookieHeader() },
    body: JSON.stringify({
      action: "UPDATE_KARIGAR",
      karigarId: mk.id,
      name: "ManualKarigarEdited",
      phone: "9898011224",
      specialty: "Stone Setting",
      wastageAllowancePct: 1.0,
      maxConcurrentJobs: 6,
    }),
  });
  assert.strictEqual(mEdit.status, 200);
  const mDel = await fetch(`${BASE}/api/manufacturing/karigars`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookieHeader() },
    body: JSON.stringify({ action: "DELETE_KARIGAR", karigarId: mk.id }),
  });
  assert.strictEqual(mDel.status, 200);
  console.log("   OK: Manual & AI Add/Edit/Delete Karigar verified");

  const voiceRes = await fetch(`${BASE}/api/ai/voice`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookieHeader() },
    body: JSON.stringify({
      transcript: "આજે રમેશભાઈને 22 કેરેટનું 50 ગ્રામ સોનું આપ્યું છે, 30 લેડીઝ રિંગ બનાવવા માટે.",
    }),
  });
  assert.strictEqual(voiceRes.status, 200);
  const voiceData = await voiceRes.json();
  assert.strictEqual(voiceData.parsed.weightGrams, 50);
  assert.strictEqual(voiceData.parsed.quantity, 30);

  const confirmVoice = await fetch(`${BASE}/api/ai/voice/confirm`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookieHeader() },
    body: JSON.stringify(voiceData.parsed),
  });
  assert.strictEqual(confirmVoice.status, 200);
  const cv = await confirmVoice.json();
  console.log("   OK: Gujarati voice confirmed ->", cv.jobCardNo);

  // Also test multipart WAV upload -> whisper-cli.exe
  const sr = 16000;
  const wavBuf = Buffer.alloc(44 + sr * 2);
  wavBuf.write("RIFF", 0);
  wavBuf.writeUInt32LE(36 + sr * 2, 4);
  wavBuf.write("WAVEfmt ", 8);
  wavBuf.writeUInt32LE(16, 16);
  wavBuf.writeUInt16LE(1, 20);
  wavBuf.writeUInt16LE(1, 22);
  wavBuf.writeUInt32LE(sr, 24);
  wavBuf.writeUInt32LE(sr * 2, 28);
  wavBuf.writeUInt16LE(2, 32);
  wavBuf.writeUInt16LE(16, 34);
  wavBuf.write("data", 36);
  wavBuf.writeUInt32LE(sr * 2, 40);
  const fd = new FormData();
  fd.append("audio", new Blob([wavBuf], { type: "audio/wav" }), "test.wav");
  const wavRes = await fetch(`${BASE}/api/ai/voice`, {
    method: "POST",
    headers: { Cookie: cookieHeader() },
    body: fd,
  });
  assert.strictEqual(wavRes.status, 200, "WAV upload endpoint returned 200");
  const wavJson = await wavRes.json();
  assert(!wavJson.warning || !wavJson.warning.includes("failed to read audio"), "whisper-cli.exe decoded WAV cleanly");
  console.log("   OK: whisper-cli.exe WAV multipart endpoint verified");

  console.log("6. Testing Automations, Excel Exports, and Local DB Backup...");
  const autoRes = await fetch(`${BASE}/api/ai/control-center`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookieHeader() },
    body: JSON.stringify({ action: "RUN_AUTOMATIONS" }),
  });
  assert.strictEqual(autoRes.status, 200);

  for (const type of ["stock", "sales", "karigars", "production"]) {
    const xl = await fetch(`${BASE}/api/reports/export?type=${type}`, { headers: { Cookie: cookieHeader() } });
    assert.strictEqual(xl.status, 200);
    const buf = Buffer.from(await xl.arrayBuffer());
    assert(buf.toString("utf8", 0, 2) === "PK", `${type} Excel is valid OOXML zip`);
  }

  const bkRes = await fetch(`${BASE}/api/settings`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookieHeader() },
    body: JSON.stringify({ action: "RUN_BACKUP" }),
  });
  assert.strictEqual(bkRes.status, 200);
  const bk = await bkRes.json();
  assert.strictEqual(bk.backup.status, "PG_DUMP_COMPLETED", "Native pg_dump.exe backup succeeded");
  console.log("   OK: Local Backup created:", bk.backup.fileName, bk.backup.status);

  console.log("6b. Verifying Add/Edit/Delete CRUD across Products, Customers, Suppliers, Raw Materials, and Live Rate Sync...");
  // Product Add/Edit/Delete
  const pAdd = await fetch(`${BASE}/api/products`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookieHeader() },
    body: JSON.stringify({
      name: "CRUD Test Pendant",
      category: "Pendant",
      purityLabel: "22K (916)",
      grossWeightG: 4.0,
      stoneWeightG: 0,
      makingChargeType: "PER_GRAM",
      makingChargeVal: 600,
      stockQty: 1,
    }),
  });
  assert.strictEqual(pAdd.status, 200);
  const { product: crudProd } = await pAdd.json();
  const pEdit = await fetch(`${BASE}/api/products`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: cookieHeader() },
    body: JSON.stringify({
      id: crudProd.id,
      name: "CRUD Test Pendant Edited",
      category: "Pendant",
      purityLabel: "22K (916)",
      grossWeightG: 4.2,
      stoneWeightG: 0,
      makingChargeType: "PER_GRAM",
      makingChargeVal: 650,
      stockQty: 2,
      reorderLevel: 1,
    }),
  });
  assert.strictEqual(pEdit.status, 200);
  const pDel = await fetch(`${BASE}/api/products?id=${crudProd.id}`, {
    method: "DELETE",
    headers: { Cookie: cookieHeader() },
  });
  assert.strictEqual(pDel.status, 200);

  // Customer & Supplier Add/Edit/Delete
  const cAdd = await fetch(`${BASE}/api/parties`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookieHeader() },
    body: JSON.stringify({ action: "CREATE_CUSTOMER", name: "CRUD Cust", phone: "9898000011", city: "Ahmedabad" }),
  });
  const { customer: crudCust } = await cAdd.json();
  assert.strictEqual((await fetch(`${BASE}/api/parties`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookieHeader() },
    body: JSON.stringify({ action: "UPDATE_CUSTOMER", id: crudCust.id, name: "CRUD Cust Edited", phone: "9898000012", city: "Surat" }),
  })).status, 200);
  assert.strictEqual((await fetch(`${BASE}/api/parties`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookieHeader() },
    body: JSON.stringify({ action: "DELETE_CUSTOMER", id: crudCust.id }),
  })).status, 200);

  const sAdd = await fetch(`${BASE}/api/parties`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookieHeader() },
    body: JSON.stringify({ action: "CREATE_SUPPLIER", name: "CRUD Sup", phone: "9898000021", city: "Mumbai" }),
  });
  const { supplier: crudSup } = await sAdd.json();
  assert.strictEqual((await fetch(`${BASE}/api/parties`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookieHeader() },
    body: JSON.stringify({ action: "UPDATE_SUPPLIER", id: crudSup.id, name: "CRUD Sup Edited", phone: "9898000022", city: "Rajkot" }),
  })).status, 200);
  assert.strictEqual((await fetch(`${BASE}/api/parties`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookieHeader() },
    body: JSON.stringify({ action: "DELETE_SUPPLIER", id: crudSup.id }),
  })).status, 200);

  // Raw Material Add/Edit/Delete
  const rmAdd = await fetch(`${BASE}/api/manufacturing/materials-designs`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookieHeader() },
    body: JSON.stringify({ action: "UPSERT_RAW_MATERIAL", name: "CRUD Gold Grain", materialType: "GOLD_BAR", purityLabel: "24K (999)", unit: "GRAM", stockQty: 10, reorderLevel: 2, avgCostPerUnit: 7850 }),
  });
  const { rawMaterial: crudRm } = await rmAdd.json();
  assert.strictEqual((await fetch(`${BASE}/api/manufacturing/materials-designs`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookieHeader() },
    body: JSON.stringify({ action: "UPSERT_RAW_MATERIAL", id: crudRm.id, name: "CRUD Gold Grain Edited", materialType: "GOLD_BAR", purityLabel: "24K (999)", unit: "GRAM", stockQty: 12, reorderLevel: 2, avgCostPerUnit: 7900 }),
  })).status, 200);
  assert.strictEqual((await fetch(`${BASE}/api/manufacturing/materials-designs`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookieHeader() },
    body: JSON.stringify({ action: "DELETE_RAW_MATERIAL", id: crudRm.id }),
  })).status, 200);
  console.log("   OK: Full Add/Edit/Delete CRUD verified across Products, Customers, Suppliers, and Raw Materials");

  console.log("7. Verifying all UI routes render HTTP 200...");
  const routes = [
    "/login",
    "/",
    "/ai-center",
    "/sales/pos",
    "/showroom/catalogue",
    "/showroom/rates",
    "/sales/invoices",
    "/showroom/purchases",
    "/showroom/exchange-repairs",
    "/showroom/parties",
    "/showroom/reports",
    "/sales/reports",
    "/manufacturing",
    "/manufacturing/orders",
    "/manufacturing/job-cards",
    "/manufacturing/board",
    "/manufacturing/karigars",
    "/manufacturing/raw-materials",
    "/manufacturing/designs",
    "/manufacturing/reports",
    "/accounts",
    "/settings",
  ];
  for (const r of routes) {
    const pageRes = await fetch(`${BASE}${r}`, { headers: { Cookie: cookieHeader() }, redirect: "manual" });
    assert.strictEqual(pageRes.status, 200, `Route ${r} returned ${pageRes.status}`);
  }
  console.log(`   OK: All ${routes.length} UI routes returned HTTP 200`);

  console.log("\nALL ORNAOS E2E VERIFICATIONS PASSED!");
}

run().catch((err) => {
  console.error("E2E Verification Failed:", err);
  process.exit(1);
});
