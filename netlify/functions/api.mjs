import { getStore } from "@netlify/blobs";

const STORE_NAME = "basmat-dhaka-store";
const ADMIN_PIN = process.env.ADMIN_PIN || "2030";

const DEFAULT_CONFIG = {
  platformName: "بصمة ذكاء",
  subtitle: "المعرض الرقمي للممارسات التدريسية الذكية",
  slogan: "نتعلم • نطبق • نشارك • نستدام",
  tagline: "من المعرفة الفردية إلى المعرفة المشتركة",
  schoolName: "مدرسة آمنة بنت الأرقم للطفولة المبكرة",
  principalName: "نوال المالكي",
  ownerName: "بدرية صالح السناني",
  semester: "الفصل الدراسي الأول",
  academicYear: "١٤٤٨ هـ",
  totalTeachers: 30,
  submissionsOpen: true,
  requiredWalls: ["smart-prep", "smart-teach", "smart-assess"],
  certText:
    "تشهد إدارة المدرسة بأن المعلمة / {name} قد استكملت متطلبات مبادرة «بصمة ذكاء» لتوظيف الذكاء الاصطناعي في الممارسات التدريسية، وأسهمت في إثراء المعرض الرقمي بالتجارب والشواهد التطبيقية والنواتج المعرفية خلال {semester} للعام {year}، مع خالص الشكر والتقدير لجهودها في تطوير الممارسات التعليمية ونشر المعرفة وتعزيز ثقافة الابتكار الرقمي.",
  walls: [
    {
      id: "smart-prep",
      title: "الإعداد الذكي",
      desc: "توظيف الذكاء الاصطناعي في التخطيط والإعداد للدروس، وتحليل المحتوى، وبناء الأوامر النصية التعليمية.",
      icon: "🧠",
      optional: false,
    },
    {
      id: "smart-teach",
      title: "التدريس الذكي",
      desc: "توظيف الذكاء الاصطناعي أثناء تقديم الدروس عبر العروض، القصص الرقمية، الألعاب، والمحاكاة التفاعلية.",
      icon: "✨",
      optional: false,
    },
    {
      id: "smart-assess",
      title: "التقويم الذكي",
      desc: "توظيف الذكاء الاصطناعي في التقويم وقياس نواتج التعلم، وبناء بنوك الأسئلة وسلالم التقدير والتغذية الراجعة.",
      icon: "📊",
      optional: false,
    },
    {
      id: "digital-treasures",
      title: "كنوز رقمية",
      desc: "جدارية إثرائية للأدوات المجانية والاختصارات والحلول التقنية التي توفر الوقت والجهد في العمل التعليمي.",
      icon: "💎",
      optional: true,
    },
  ],
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function checkPin(req, body = {}) {
  const pin = String(req.headers.get("x-admin-pin") || body.pin || "");
  return pin === ADMIN_PIN;
}

async function getConfig(store) {
  const saved = await store.get("config.json", { type: "json" }).catch(() => null);
  return saved ? { ...DEFAULT_CONFIG, ...saved } : DEFAULT_CONFIG;
}

async function getMeta(store) {
  const saved = await store.get("meta.json", { type: "json" }).catch(() => null);
  return saved || { visits: 0, certs: {}, reports: [] };
}

async function listSubmissions(store) {
  const { blobs } = await store.list({ prefix: "exp/" });
  const sorted = [...blobs].sort((a, b) => b.key.localeCompare(a.key));
  const items = (
    await Promise.all(
      sorted.map(async (b) => {
        const doc = await store.get(b.key, { type: "json" }).catch(() => null);
        return doc ? { ...doc, blobKey: b.key } : null;
      })
    )
  ).filter(Boolean);
  return items;
}

function computeStats(allItems, meta) {
  const approved = allItems.filter((x) => x.status === "معتمدة ومنشورة");
  const teachers = new Set(approved.map((x) => x.teacherName.trim()).filter(Boolean));
  const freeTools = new Set(
    approved.filter((x) => x.subscription === "مجاني").map((x) => x.toolName.trim().toLowerCase())
  );
  const approvedCerts = Object.values(meta.certs || {}).filter((c) => c.approved).length;
  return {
    teachersCount: teachers.size,
    experimentsCount: approved.length,
    freeToolsCount: freeTools.size,
    certsCount: approvedCerts,
    visitsCount: meta.visits || 0,
  };
}

export default async (req) => {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/(\.netlify\/functions\/api|api)/, "") || "/";
  const store = getStore(STORE_NAME);

  // GET /api/info -> public config, approved experiments, real counters
  if (req.method === "GET" && path === "/info") {
    const [config, meta, allItems] = await Promise.all([
      getConfig(store),
      getMeta(store),
      listSubmissions(store),
    ]);

    if (url.searchParams.get("visit") === "1") {
      meta.visits = (meta.visits || 0) + 1;
      await store.setJSON("meta.json", meta).catch(() => {});
    }

    const approved = allItems
      .filter((x) => x.status === "معتمدة ومنشورة")
      .map((x) => ({
        ...x,
        teacherName: x.consentPublishName === false ? "معلمة مشاركة" : x.teacherName,
      }));

    return json({
      config,
      experiments: approved,
      certs: meta.certs || {},
      stats: computeStats(allItems, meta),
    });
  }

  // GET /api/media?key=media/...
  if (req.method === "GET" && path === "/media") {
    const key = url.searchParams.get("key") || "";
    if (!key.startsWith("media/")) return new Response("Invalid key", { status: 400 });
    const entry = await store.getWithMetadata(key, { type: "arrayBuffer" });
    if (!entry) return new Response("Not found", { status: 404 });
    return new Response(entry.data, {
      headers: {
        "Content-Type": entry.metadata?.contentType || "application/octet-stream",
        "Cache-Control": "public, max-age=3600",
      },
    });
  }

  // POST /api/submit -> teacher submits a new experiment (enters as قيد المراجعة)
  if (req.method === "POST" && path === "/submit") {
    const config = await getConfig(store);
    if (!config.submissionsOpen) {
      return json({ error: "استقبال المشاركات مغلق حالياً من قبل الإدارة" }, 403);
    }

    const body = await req.json().catch(() => ({}));
    const teacherName = String(body.teacherName || "").trim().slice(0, 60);
    const title = String(body.title || "").trim().slice(0, 120);
    const wall = String(body.wall || "smart-prep");

    if (!teacherName || !title) {
      return json({ error: "اسم المعلمة وعنوان التجربة مطلوبان" }, 400);
    }

    let mediaUrl = "";
    let mediaType = "";
    if (body.fileData && typeof body.fileData === "string") {
      const match = body.fileData.match(/^data:([a-zA-Z0-9/+.-]+);base64,(.+)$/);
      if (match) {
        const mime = match[1];
        const buf = Buffer.from(match[2], "base64");
        if (buf.length > 2.5 * 1024 * 1024) {
          return json({ error: "حجم الملف يتجاوز الحد المسموح (2 ميجابايت)" }, 400);
        }
        const mediaKey = `media/${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        await store.set(mediaKey, buf, { metadata: { contentType: mime } });
        mediaUrl = `/api/media?key=${encodeURIComponent(mediaKey)}`;
        mediaType = mime;
      }
    }

    const now = new Date().toISOString();
    const id = `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const blobKey = `exp/${String(Date.now()).padStart(14, "0")}-${id}.json`;

    const record = {
      id,
      blobKey,
      teacherName,
      specialty: String(body.specialty || "").trim().slice(0, 60),
      gradeStage: String(body.gradeStage || "الطفولة المبكرة").trim().slice(0, 40),
      title,
      wall,
      toolName: String(body.toolName || "").trim().slice(0, 60),
      toolType: body.toolType === "أداة رقمية" ? "أداة رقمية" : "ذكاء اصطناعي",
      subscription: ["مجاني", "مجاني بحدود", "مدفوع"].includes(body.subscription)
        ? body.subscription
        : "مجاني",
      toolUrl: String(body.toolUrl || "").trim().slice(0, 300),
      goal: String(body.goal || "").trim().slice(0, 500),
      steps: String(body.steps || "").trim().slice(0, 1500),
      promptText: String(body.promptText || "").trim().slice(0, 1500),
      evidenceUrl: String(body.evidenceUrl || "").trim().slice(0, 300),
      mediaUrl,
      mediaType,
      outcome: String(body.outcome || "").trim().slice(0, 800),
      recommendations: String(body.recommendations || "").trim().slice(0, 500),
      cognitive: {
        newKnowledge: String(body.cognitive?.newKnowledge || "").trim().slice(0, 400),
        application: String(body.cognitive?.application || "").trim().slice(0, 400),
        qualityCheck: String(body.cognitive?.qualityCheck || "").trim().slice(0, 400),
        impactType: body.cognitive?.impactType === "متوقع" ? "متوقع" : "ملاحظ فعلياً",
        impact: String(body.cognitive?.impact || "").trim().slice(0, 400),
        reuse: String(body.cognitive?.reuse || "").trim().slice(0, 400),
      },
      consentPublishName: body.consentPublishName !== false,
      status: "قيد المراجعة",
      featured: false,
      views: 0,
      adminNotes: "",
      rubric: {},
      semester: config.semester,
      academicYear: config.academicYear,
      createdAt: now,
      updatedAt: now,
    };

    await store.setJSON(blobKey, record);
    return json({ ok: true, id, status: record.status }, 201);
  }

  // POST /api/view -> increment view count for an experiment
  if (req.method === "POST" && path === "/view") {
    const body = await req.json().catch(() => ({}));
    const key = String(body.blobKey || "");
    if (!key.startsWith("exp/")) return json({ ok: false }, 400);
    const doc = await store.get(key, { type: "json" }).catch(() => null);
    if (!doc) return json({ ok: false }, 404);
    doc.views = (doc.views || 0) + 1;
    await store.setJSON(key, doc);
    return json({ ok: true, views: doc.views });
  }

  // POST /api/report -> report broken link or inappropriate content
  if (req.method === "POST" && path === "/report") {
    const body = await req.json().catch(() => ({}));
    const meta = await getMeta(store);
    meta.reports = meta.reports || [];
    meta.reports.unshift({
      id: Date.now(),
      expId: String(body.expId || ""),
      expTitle: String(body.expTitle || "").slice(0, 120),
      reason: String(body.reason || "").slice(0, 300),
      ts: new Date().toISOString(),
    });
    meta.reports = meta.reports.slice(0, 50);
    await store.setJSON("meta.json", meta);
    return json({ ok: true });
  }

  // ==================== ADMIN ENDPOINTS ====================
  if (path.startsWith("/admin/")) {
    const body = await req.json().catch(() => ({}));
    if (!checkPin(req, body)) {
      return json({ error: "رمز الإدارة غير صحيح" }, 403);
    }

    if (path === "/admin/login") {
      const [config, meta, allItems] = await Promise.all([
        getConfig(store),
        getMeta(store),
        listSubmissions(store),
      ]);
      return json({
        config,
        allItems,
        certs: meta.certs || {},
        reports: meta.reports || [],
        stats: computeStats(allItems, meta),
      });
    }

    if (path === "/admin/review") {
      const key = String(body.blobKey || "");
      if (!key.startsWith("exp/")) return json({ error: "مفتاح غير صالح" }, 400);

      if (body.action === "delete") {
        const doc = await store.get(key, { type: "json" }).catch(() => null);
        if (doc?.mediaUrl?.includes("key=media/")) {
          const mKey = decodeURIComponent(doc.mediaUrl.split("key=")[1] || "");
          if (mKey.startsWith("media/")) await store.delete(mKey).catch(() => {});
        }
        await store.delete(key);
      } else {
        const doc = await store.get(key, { type: "json" }).catch(() => null);
        if (!doc) return json({ error: "التجربة غير موجودة" }, 404);
        if (body.status) doc.status = body.status;
        if (body.wall) doc.wall = body.wall;
        if (typeof body.featured === "boolean") doc.featured = body.featured;
        if (typeof body.adminNotes === "string") doc.adminNotes = body.adminNotes.slice(0, 500);
        if (body.rubric && typeof body.rubric === "object") doc.rubric = body.rubric;
        doc.updatedAt = new Date().toISOString();
        await store.setJSON(key, doc);
      }

      const [meta, allItems] = await Promise.all([getMeta(store), listSubmissions(store)]);
      return json({ allItems, stats: computeStats(allItems, meta) });
    }

    if (path === "/admin/cert") {
      const teacherName = String(body.teacherName || "").trim();
      if (!teacherName) return json({ error: "اسم المعلمة مطلوب" }, 400);
      const meta = await getMeta(store);
      meta.certs = meta.certs || {};
      const existing = meta.certs[teacherName] || {};
      meta.certs[teacherName] = {
        approved: Boolean(body.approved),
        refCode: existing.refCode || `BD-1448-${Math.floor(1000 + Math.random() * 9000)}`,
        approvedAt: body.approved ? new Date().toISOString() : null,
      };
      await store.setJSON("meta.json", meta);
      const allItems = await listSubmissions(store);
      return json({ certs: meta.certs, stats: computeStats(allItems, meta) });
    }

    if (path === "/admin/config") {
      const current = await getConfig(store);
      const updated = { ...current, ...(body.config || {}) };
      await store.setJSON("config.json", updated);
      return json({ config: updated });
    }
  }

  return json({ error: "Not found" }, 404);
};
