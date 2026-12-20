import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import * as nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());

const prisma = new PrismaClient();

function makeDemoSvg(title: string, category: string, purity: string, accent: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300">
  <rect width="400" height="300" fill="#F8FAFC"/>
  <rect x="16" y="16" width="368" height="268" rx="16" fill="#FFFFFF" stroke="#E2E8F0"/>
  <circle cx="200" cy="128" r="56" fill="none" stroke="${accent}" stroke-width="10"/>
  <circle cx="200" cy="72" r="10" fill="#4F46E5"/>
  <text x="200" y="218" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="14" font-weight="600" fill="#0F172A">${title}</text>
  <text x="200" y="240" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="11" fill="#64748B">${category} • ${purity} • DEMO</text>
</svg>`;
}

const AUTOMATION_RULES = [
  { ruleKey: "low_stock_alerts", label: "Low-stock alerts", description: "Detect products at or below reorder level", cronHint: "Every 15 min" },
  { ruleKey: "pending_order_reminders", label: "Pending order reminders", description: "Flag customer & wholesale orders due within 48h", cronHint: "Every 30 min" },
  { ruleKey: "karigar_deadline_reminders", label: "Karigar deadline reminders", description: "Remind when job card due date approaches", cronHint: "Every 30 min" },
  { ruleKey: "production_delay_alerts", label: "Production delay alerts", description: "Alert on overdue active job cards", cronHint: "Every 15 min" },
  { ruleKey: "metal_variance_alerts", label: "Metal variance alerts", description: "Detect abnormal fine-gold discrepancies beyond tolerance", cronHint: "Every 15 min" },
  { ruleKey: "automatic_product_tagging", label: "Automatic product tagging", description: "Queue AI tags for untagged catalogue products", cronHint: "Every 60 min" },
  { ruleKey: "daily_business_summaries", label: "Daily business summaries", description: "Prepare end-of-day sales & workshop summary", cronHint: "Daily 20:30" },
  { ruleKey: "automatic_database_backups", label: "Automatic database backups", description: "Run local PostgreSQL pg_dump backup", cronHint: "Daily 23:00" },
  { ruleKey: "customer_followup_drafts", label: "Customer follow-up drafts", description: "Draft pending approval follow-ups for orders/repairs ready", cronHint: "Daily 10:00" },
  { ruleKey: "outstanding_payment_reminders", label: "Outstanding payment reminders", description: "Identify overdue customer balances", cronHint: "Daily 11:00" },
  { ruleKey: "slow_moving_inventory_alerts", label: "Slow-moving inventory alerts", description: "Highlight items unsold for 90+ days", cronHint: "Daily 09:00" },
];

const DEFAULT_STAGES = [
  { stageKey: "CASTING", stageName: "Casting", sortOrder: 1 },
  { stageKey: "FILING", stageName: "Filing", sortOrder: 2 },
  { stageKey: "STONE_SETTING", stageName: "Stone Setting", sortOrder: 3 },
  { stageKey: "POLISHING", stageName: "Polishing", sortOrder: 4 },
  { stageKey: "QUALITY_CHECK", stageName: "Quality Check", sortOrder: 5 },
  { stageKey: "COMPLETED", stageName: "Completed", sortOrder: 6 },
];

async function main() {
  const demoPassword = process.env.DEMO_PASSWORD;
  if (process.env.DEMO_MODE !== "true" || !demoPassword || demoPassword.length < 12) {
    console.log("Demo seed skipped. Set DEMO_MODE=true and a unique DEMO_PASSWORD (12+ characters) to enable it.");
    return;
  }

  console.log("Seeding OrnaOS demonstration database...");

  const existing = await prisma.company.findFirst({ where: { name: "Shree Ambika Jewellers (Demo)" } });
  if (existing) {
    console.log("Seed data already exists, skipping duplicate seed.");
    return;
  }

  const company = await prisma.company.create({
    data: {
      name: "Shree Ambika Jewellers (Demo)",
      tagline: "22K Hallmarked Gold, Bridal & Custom Manufacturing • Demo Company",
      gstNumber: "24AABCS1429B1Z5",
      phone: "+91 98250 11223",
      email: "desk@ambikajewels.demo",
      address: "14, Manek Chowk Jewellery Market",
      city: "Ahmedabad",
      state: "Gujarat",
      primaryColor: "#4F46E5",
      accentColor: "#C9A35C",
      enableShowroom: true,
      enableManufacturing: true,
      aiEnabled: true,
      varianceTolerancePct: "1.5000",
      defaultGstPct: "3.0000",
      isDemo: true,
    },
  });

  const passwordHash = await bcrypt.hash(demoPassword, 12);

  const owner = await prisma.user.create({
    data: {
      companyId: company.id,
      name: "Ketanbhai Patel (Owner)",
      email: "owner@ornaos.local",
      passwordHash,
      role: "OWNER",
      preferredLanguage: "en",
      canUseShowroom: true,
      canUseManufacturing: true,
      canApproveSensitive: true,
    },
  });

  const salesperson = await prisma.user.create({
    data: {
      companyId: company.id,
      name: "Priya Shah (Sales)",
      email: "sales@ornaos.local",
      passwordHash,
      role: "SALESPERSON",
      preferredLanguage: "en",
      canUseShowroom: true,
      canUseManufacturing: false,
      canApproveSensitive: false,
    },
  });

  const karigarUser = await prisma.user.create({
    data: {
      companyId: company.id,
      name: "Workshop Supervisor",
      email: "workshop@ornaos.local",
      passwordHash,
      role: "KARIGAR",
      preferredLanguage: "en",
      canUseShowroom: false,
      canUseManufacturing: true,
      canApproveSensitive: false,
    },
  });

  // Stages
  for (const s of DEFAULT_STAGES) {
    await prisma.productionStageConfig.create({
      data: { companyId: company.id, ...s, isActive: true },
    });
  }

  // Automation settings
  for (const r of AUTOMATION_RULES) {
    await prisma.automationSetting.create({
      data: { companyId: company.id, ...r, isEnabled: true },
    });
  }

  // Metal Rates (Clearly labelled demo rates)
  const rates = [
    { metalType: "GOLD" as const, purityLabel: "24K (999)", purityPct: "99.9000", ratePerGram: "7850.00" },
    { metalType: "GOLD" as const, purityLabel: "22K (916)", purityPct: "91.6000", ratePerGram: "7200.00" },
    { metalType: "GOLD" as const, purityLabel: "18K (750)", purityPct: "75.0000", ratePerGram: "5920.00" },
    { metalType: "GOLD" as const, purityLabel: "14K (585)", purityPct: "58.5000", ratePerGram: "4650.00" },
    { metalType: "SILVER" as const, purityLabel: "Silver 999", purityPct: "99.9000", ratePerGram: "96.00" },
    { metalType: "SILVER" as const, purityLabel: "Silver 925", purityPct: "92.5000", ratePerGram: "90.00" },
  ];
  for (const rate of rates) {
    await prisma.metalRate.create({
      data: {
        companyId: company.id,
        ...rate,
        recordedBy: owner.name,
        notes: "Initial demonstration rate",
      },
    });
  }

  // Customers & Suppliers
  const cust1 = await prisma.customer.create({
    data: {
      companyId: company.id,
      name: "Meera Deshmukh",
      phone: "9898012345",
      city: "Ahmedabad",
      address: "Satellite Road, Ahmedabad",
      balanceDue: "0.00",
      isDemo: true,
    },
  });
  const cust2 = await prisma.customer.create({
    data: {
      companyId: company.id,
      name: "Rajeshwariben Mehta",
      phone: "9824054321",
      city: "Surat",
      address: "Ghod Dod Road, Surat",
      balanceDue: "12500.00",
      isDemo: true,
    },
  });

  const sup1 = await prisma.supplier.create({
    data: {
      companyId: company.id,
      name: "Zaveri Bullion & Chains Pvt Ltd",
      phone: "9820099887",
      gstNumber: "27AABCZ1122K1Z9",
      city: "Mumbai",
      balancePayable: "45000.00",
      metalPayableG: "15.0000",
      isDemo: true,
    },
  });

  // Products + local SVG images
  const uploadDir = path.resolve(process.cwd(), "uploads", company.id, "products");
  await fs.mkdir(uploadDir, { recursive: true });

  const demoProducts = [
    {
      code: "ORN-RNG-0001",
      name: "Classic Filigree Ladies Ring",
      category: "Ring",
      purityLabel: "22K (916)",
      purityPct: "91.6000",
      grossWeightG: "2.4500",
      stoneWeightG: "0.1000",
      netWeightG: "2.3500",
      makingChargeType: "PER_GRAM" as const,
      makingChargeVal: "650.00",
      stoneCharges: "450.00",
      stockQty: 4,
      reorderLevel: 2,
      locationTray: "Tray-R1",
      aiTags: ["filigree", "ladies-ring", "daily-wear", "22k"],
      aiDesignStyle: "Traditional Gujarati Filigree",
      daysOld: 10,
    },
    {
      code: "ORN-RNG-0002",
      name: "Solitaire Look CZ Engagement Ring",
      category: "Ring",
      purityLabel: "18K (750)",
      purityPct: "75.0000",
      grossWeightG: "2.8000",
      stoneWeightG: "0.4000",
      netWeightG: "2.4000",
      makingChargeType: "FIXED" as const,
      makingChargeVal: "2200.00",
      stoneCharges: "1200.00",
      stockQty: 3,
      reorderLevel: 2,
      locationTray: "Tray-R2",
      aiTags: ["solitaire", "cz-stone", "engagement", "18k"],
      aiDesignStyle: "Modern Prong Solitaire",
      daysOld: 22,
    },
    {
      code: "ORN-NCK-0003",
      name: "Bridal Kundan Temple Choker",
      category: "Necklace",
      purityLabel: "22K (916)",
      purityPct: "91.6000",
      grossWeightG: "42.6000",
      stoneWeightG: "4.2000",
      netWeightG: "38.4000",
      makingChargeType: "PERCENTAGE" as const,
      makingChargeVal: "12.00",
      stoneCharges: "8500.00",
      stockQty: 1,
      reorderLevel: 1,
      locationTray: "Vault-N1",
      aiTags: ["bridal", "kundan", "temple", "choker"],
      aiDesignStyle: "Heritage Bridal Temple",
      daysOld: 115, // Slow-moving > 90 days demo!
    },
    {
      code: "ORN-BNG-0004",
      name: "CNC Diamond-Cut Patla Bangle Pair",
      category: "Bangle",
      purityLabel: "22K (916)",
      purityPct: "91.6000",
      grossWeightG: "28.5000",
      stoneWeightG: "0.0000",
      netWeightG: "28.5000",
      makingChargeType: "PER_GRAM" as const,
      makingChargeVal: "720.00",
      stoneCharges: "0.00",
      stockQty: 1,
      reorderLevel: 2, // Low stock demo!
      locationTray: "Tray-B1",
      aiTags: ["bangle", "cnc", "patla", "bridal"],
      aiDesignStyle: "CNC Machine Cut",
      daysOld: 5,
    },
    {
      code: "ORN-EAR-0005",
      name: "Antique Peacock Jhumka Earrings",
      category: "Earring",
      purityLabel: "22K (916)",
      purityPct: "91.6000",
      grossWeightG: "11.2000",
      stoneWeightG: "0.6000",
      netWeightG: "10.6000",
      makingChargeType: "PER_GRAM" as const,
      makingChargeVal: "800.00",
      stoneCharges: "1100.00",
      stockQty: 2,
      reorderLevel: 2,
      locationTray: "Tray-E1",
      aiTags: ["jhumka", "peacock", "antique", "festive"],
      aiDesignStyle: "Antique Nakshi",
      daysOld: 98, // Slow-moving > 90 days demo!
    },
    {
      code: "ORN-CHN-0006",
      name: "Box Link Daily Wear Chain 20in",
      category: "Chain",
      purityLabel: "22K (916)",
      purityPct: "91.6000",
      grossWeightG: "12.0000",
      stoneWeightG: "0.0000",
      netWeightG: "12.0000",
      makingChargeType: "PER_GRAM" as const,
      makingChargeVal: "520.00",
      stoneCharges: "0.00",
      stockQty: 5,
      reorderLevel: 2,
      locationTray: "Tray-C1",
      aiTags: ["chain", "box-link", "unisex", "daily-wear"],
      aiDesignStyle: "Italian Box Link",
      daysOld: 8,
    },
  ];

  const createdProducts = [];
  for (const p of demoProducts) {
    const svg = makeDemoSvg(p.name, p.category, p.purityLabel, "#C9A35C");
    const buf = Buffer.from(svg, "utf-8");
    const hash = crypto.createHash("sha256").update(buf).digest("hex");
    const fileName = `${p.code}.svg`;
    await fs.writeFile(path.join(uploadDir, fileName), buf);
    const createdAt = new Date(Date.now() - p.daysOld * 24 * 60 * 60 * 1000);

    const product = await prisma.product.create({
      data: {
        companyId: company.id,
        code: p.code,
        barcodeValue: p.code,
        name: p.name,
        category: p.category,
        metalType: "GOLD",
        purityLabel: p.purityLabel,
        purityPct: p.purityPct,
        grossWeightG: p.grossWeightG,
        stoneWeightG: p.stoneWeightG,
        netWeightG: p.netWeightG,
        makingChargeType: p.makingChargeType,
        makingChargeVal: p.makingChargeVal,
        stoneCharges: p.stoneCharges,
        stockQty: p.stockQty,
        reorderLevel: p.reorderLevel,
        locationTray: p.locationTray,
        status: "IN_STOCK",
        description: `Demonstration ${p.purityLabel} ${p.category} crafted in ${p.aiDesignStyle} style.`,
        aiTags: p.aiTags,
        aiDesignStyle: p.aiDesignStyle,
        isDemo: true,
        createdAt,
        images: {
          create: {
            filePath: `/api/files/${company.id}/products/${fileName}`,
            fileHash: hash,
            isPrimary: true,
            aiCaption: `${p.category} - ${p.aiDesignStyle}`,
          },
        },
        movements: {
          create: {
            movementType: "OPENING",
            qtyDelta: p.stockQty,
            referenceType: "SEED",
            referenceId: p.code,
            notes: "Initial demo stock",
            createdBy: owner.name,
          },
        },
      },
    });
    createdProducts.push(product);
  }

  // Sale Invoice today for Dashboard & AI Sales queries
  const inv1 = await prisma.saleInvoice.create({
    data: {
      companyId: company.id,
      invoiceNo: "INV-202612-0001",
      customerId: cust1.id,
      createdById: salesperson.id,
      subtotal: "18895.00",
      discountAmount: "0.00",
      gstAmount: "566.85",
      oldGoldCredit: "0.00",
      grandTotal: "19461.85",
      paidAmount: "19461.85",
      balanceDue: "0.00",
      paymentMode: "UPI",
      notes: "Demo sale invoice",
      isDemo: true,
      items: {
        create: {
          productId: createdProducts[0].id,
          productCode: createdProducts[0].code,
          productName: createdProducts[0].name,
          qty: 1,
          netWeightG: "2.3500",
          purityLabel: "22K (916)",
          ratePerGram: "7200.00",
          metalValue: "16920.00",
          makingCharge: "1527.50",
          stoneCharge: "450.00",
          lineTotal: "18897.50",
        },
      },
    },
  });

  await prisma.financialLedgerEntry.create({
    data: {
      companyId: company.id,
      accountName: "UPI",
      direction: "IN",
      amount: "19461.85",
      paymentMode: "UPI",
      referenceType: "SALE",
      referenceId: inv1.id,
      description: `Sale ${inv1.invoiceNo} - ${cust1.name}`,
      createdBy: salesperson.name,
    },
  });

  // Manufacturing: Raw Materials, Designs, Karigars, Production Order, Job Card
  await prisma.rawMaterial.createMany({
    data: [
      {
        companyId: company.id,
        code: "RM-AU24-01",
        name: "24K Fine Gold Bar (999)",
        materialType: "GOLD_BAR",
        metalType: "GOLD",
        purityLabel: "24K (999)",
        purityPct: "99.9000",
        unit: "GRAM",
        stockQty: "250.0000",
        reorderLevel: "50.0000",
        avgCostPerUnit: "7850.00",
      },
      {
        companyId: company.id,
        code: "RM-AU22-02",
        name: "22K Casting Grain (916)",
        materialType: "GOLD_BAR",
        metalType: "GOLD",
        purityLabel: "22K (916)",
        purityPct: "91.6000",
        unit: "GRAM",
        stockQty: "145.0000",
        reorderLevel: "30.0000",
        avgCostPerUnit: "7200.00",
      },
      {
        companyId: company.id,
        code: "RM-ALLOY-01",
        name: "Yellow Gold Master Alloy",
        materialType: "ALLOY",
        unit: "GRAM",
        stockQty: "120.0000",
        reorderLevel: "25.0000",
        avgCostPerUnit: "45.00",
      },
      {
        companyId: company.id,
        code: "RM-CZ-01",
        name: "AAA Signity CZ Stones 2mm",
        materialType: "STONE",
        unit: "CARAT",
        stockQty: "85.0000",
        reorderLevel: "15.0000",
        avgCostPerUnit: "350.00",
      },
    ],
  });

  const design1 = await prisma.designItem.create({
    data: {
      companyId: company.id,
      designCode: "DSN-RNG-101",
      name: "Rajwadi Floral Ring",
      category: "Ring",
      style: "Rajwadi",
      targetWeightG: "2.5000",
      purityLabel: "22K (916)",
      estimatedHours: "6.00",
      notes: "Standard ladies floral casting design",
    },
  });

  const karigar1 = await prisma.karigar.create({
    data: {
      companyId: company.id,
      code: "KAR-001",
      name: "Rameshbhai Soni",
      phone: "9825100101",
      specialty: "Ring & Casting",
      wastageAllowancePct: "1.5000",
      maxConcurrentJobs: 6,
      goldBalanceFineG: "45.8000",
      isDemo: true,
    },
  });

  const karigar2 = await prisma.karigar.create({
    data: {
      companyId: company.id,
      code: "KAR-002",
      name: "Maheshbhai Panchal",
      phone: "9825100202",
      specialty: "Stone Setting & Polishing",
      wastageAllowancePct: "1.2000",
      maxConcurrentJobs: 5,
      goldBalanceFineG: "18.3200",
      isDemo: true,
    },
  });

  await prisma.metalLedgerEntry.createMany({
    data: [
      {
        companyId: company.id,
        accountScope: "KARIGAR",
        karigarId: karigar1.id,
        metalType: "GOLD",
        direction: "IN",
        purityLabel: "22K (916)",
        purityPct: "91.6000",
        grossWeightG: "50.0000",
        fineWeightG: "45.8000",
        referenceType: "JOB_ISSUE",
        referenceId: "JC-202612-0001",
        description: "Issued 50.000g 22K gold for 20 Rajwadi Ladies Rings",
        createdBy: owner.name,
      },
      {
        companyId: company.id,
        accountScope: "KARIGAR",
        karigarId: karigar2.id,
        metalType: "GOLD",
        direction: "IN",
        purityLabel: "22K (916)",
        purityPct: "91.6000",
        grossWeightG: "20.0000",
        fineWeightG: "18.3200",
        referenceType: "JOB_ISSUE",
        referenceId: "JC-202612-0002",
        description: "Issued 20.000g 22K gold for Bridal Earrings batch",
        createdBy: owner.name,
      },
    ],
  });

  const po1 = await prisma.productionOrder.create({
    data: {
      companyId: company.id,
      orderNo: "PO-202612-0001",
      title: "20x Rajwadi Floral Ladies Rings",
      orderSource: "STOCK",
      designId: design1.id,
      category: "Ring",
      purityLabel: "22K (916)",
      purityPct: "91.6000",
      quantity: 20,
      targetPieceWtG: "2.5000",
      totalGoldReqG: "50.0000",
      dueDate: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000),
      priority: "HIGH",
      status: "IN_PROGRESS",
      createdBy: owner.name,
    },
  });

  const jc1 = await prisma.jobCard.create({
    data: {
      companyId: company.id,
      jobCardNo: "JC-202612-0001",
      barcodeValue: "JC-202612-0001",
      productionOrderId: po1.id,
      karigarId: karigar1.id,
      assignedById: owner.id,
      batchQty: 20,
      purityLabel: "22K (916)",
      purityPct: "91.6000",
      currentStage: "FILING",
      issuedGoldG: "50.0000",
      issuedFineGoldG: "45.8000",
      remainingGoldG: "50.0000",
      dueDate: new Date(Date.now() + 4 * 24 * 60 * 60 * 1000),
      notes: "Priority Diwali replenishment batch",
      stageLogs: {
        create: {
          fromStage: null,
          toStage: "CASTING",
          workerId: karigarUser.id,
          incomingWtG: "50.0000",
          outgoingWtG: "49.4000",
          scrapWtG: "0.4500",
          notes: "Casting clean, moved to filing",
        },
      },
      movements: {
        create: {
          companyId: company.id,
          karigarId: karigar1.id,
          movementType: "ISSUE_GOLD",
          materialName: "22K Casting Grain (916)",
          purityLabel: "22K (916)",
          purityPct: "91.6000",
          grossWeightG: "50.0000",
          fineWeightG: "45.8000",
          recordedBy: owner.name,
          notes: "Initial casting issue",
        },
      },
    },
  });

  // Customer Order & Repair Order
  await prisma.customerOrder.create({
    data: {
      companyId: company.id,
      orderNo: "ORD-202612-0001",
      orderType: "RETAIL",
      customerId: cust2.id,
      title: "Custom 22K Mangalsutra 24g",
      category: "Necklace",
      purityLabel: "22K (916)",
      targetWeightG: "24.0000",
      quantity: 1,
      estimatedPrice: "198000.00",
      advancePaid: "50000.00",
      dueDate: new Date(Date.now() + 6 * 24 * 60 * 60 * 1000),
      status: "IN_PRODUCTION",
      createdBy: salesperson.name,
    },
  });

  await prisma.repairOrder.create({
    data: {
      companyId: company.id,
      repairNo: "REP-202612-0001",
      customerId: cust1.id,
      itemDescription: "22K Gold Chain Clasp Solder",
      issueNotes: "Hook loose, polish required",
      receivedWeightG: "14.2000",
      estimatedCharge: "650.00",
      dueDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
      status: "IN_WORKSHOP",
      createdBy: salesperson.name,
    },
  });

  // Initial AI Alerts & Recommendations
  await prisma.alertRecord.createMany({
    data: [
      {
        companyId: company.id,
        alertType: "LOW_STOCK",
        severity: "WARNING",
        title: "Low Stock: CNC Diamond-Cut Patla Bangle Pair",
        message: "Stock qty is 1 (reorder level 2). Replenishment recommended.",
        entityType: "Product",
        entityId: createdProducts[3].id,
        actionUrl: "/showroom/catalogue",
        dedupeKey: `low-stock-${createdProducts[3].id}`,
      },
      {
        companyId: company.id,
        alertType: "SLOW_MOVING",
        severity: "INFO",
        title: "Unsold > 90 Days: Bridal Kundan Temple Choker",
        message: "In stock for 115 days without sale. Consider showcase rotation or festival promotion.",
        entityType: "Product",
        entityId: createdProducts[2].id,
        actionUrl: "/showroom/catalogue",
        dedupeKey: `slow-${createdProducts[2].id}`,
      },
    ],
  });

  await prisma.aiRecommendation.createMany({
    data: [
      {
        companyId: company.id,
        category: "REPLENISHMENT",
        title: "Replenish 22K CNC Patla Bangles",
        reason: "Stock dropped to 1 pair while 22K bangles remain high-demand.",
        entityType: "Product",
        entityId: createdProducts[3].id,
        actionUrl: "/manufacturing",
        severity: "MEDIUM",
      },
      {
        companyId: company.id,
        category: "PRODUCTION",
        title: "Track JC-202612-0001 at Filing Stage",
        reason: "20x Rajwadi Rings with Rameshbhai Soni (45.800g fine gold issued) due in 4 days.",
        entityType: "JobCard",
        entityId: jc1.id,
        actionUrl: "/manufacturing/board",
        severity: "INFO",
      },
    ],
  });

  console.log("OrnaOS demonstration seed complete!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
