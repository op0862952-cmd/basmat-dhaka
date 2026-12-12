(() => {
  "use strict";

  const API_BASE = "/api";
  const DRAFT_KEY = "basmat_dhaka_draft_v1";
  const LOCAL_FALLBACK_KEY = "basmat_dhaka_local_v1";

  const RUBRIC_CRITERIA = [
    ["rel", "ارتباط التجربة بالمجال التعليمي"],
    ["clarity", "وضوح شرح التجربة"],
    ["accuracy", "صحة المعلومات ودقتها"],
    ["evidence", "وجود شاهد تطبيقي مناسب"],
    ["outcome", "وضوح الناتج المعرفي والمهني"],
    ["reuse", "قابلية إعادة التطبيق والاستفادة"],
    ["privacy", "مراعاة الخصوصية والحقوق الفكرية"],
  ];

  let appState = {
    config: {
      platformName: "بصمة ذكاء",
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
        { id: "smart-prep", title: "الإعداد الذكي", desc: "توظيف الذكاء الاصطناعي في التخطيط والإعداد للدروس، وتحليل المحتوى، وبناء الأوامر النصية التعليمية.", icon: "🧠", optional: false },
        { id: "smart-teach", title: "التدريس الذكي", desc: "توظيف الذكاء الاصطناعي أثناء تقديم الدروس عبر العروض، القصص الرقمية، الألعاب، والمحاكاة التفاعلية.", icon: "✨", optional: false },
        { id: "smart-assess", title: "التقويم الذكي", desc: "توظيف الذكاء الاصطناعي في التقويم وقياس نواتج التعلم، وبناء بنوك الأسئلة وسلالم التقدير والتغذية الراجعة.", icon: "📊", optional: false },
        { id: "digital-treasures", title: "كنوز رقمية", desc: "جدارية إثرائية للأدوات المجانية والاختصارات والحلول التقنية التي توفر الوقت والجهد في العمل التعليمي.", icon: "💎", optional: true },
      ],
    },
    experiments: [],
    certs: {},
    stats: { teachersCount: 0, experimentsCount: 0, freeToolsCount: 0, certsCount: 0, visitsCount: 0 },
  };

  let adminPin = "";
  let adminData = { allItems: [], certs: {}, reports: [], stats: {} };
  let activeWallFilter = "all";

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function toast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove("show"), 3000);
  }

  function openModal(id) {
    const m = document.getElementById(id);
    if (!m) return;
    m.classList.remove("hidden");
    if (id === "modal-qr") {
      const url = location.origin + location.pathname;
      $("#platformUrlInput").value = url;
      $("#platformQrImg").src = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(url)}`;
    }
    if (id === "modal-submit") {
      $("#submissionsClosedBanner").classList.toggle("hidden", appState.config.submissionsOpen);
      $("#submitExpBtn").disabled = !appState.config.submissionsOpen;
    }
  }

  function closeModals() {
    $$(".modal").forEach((m) => m.classList.add("hidden"));
  }

  // ==================== DATA LOADING ====================
  async function loadPublicData(countVisit = false) {
    try {
      const res = await fetch(`${API_BASE}/info${countVisit ? "?visit=1" : ""}`, { cache: "no-store" });
      if (!res.ok) throw new Error("API unavailable");
      const data = await res.json();
      appState = { ...appState, ...data };
    } catch {
      // Local preview fallback when running without Netlify Functions
      try {
        const raw = localStorage.getItem(LOCAL_FALLBACK_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          appState = { ...appState, ...parsed };
        }
        if (countVisit) {
          appState.stats.visitsCount = (appState.stats.visitsCount || 0) + 1;
          saveLocalFallback();
        }
      } catch {}
    }
    renderAll();
    checkDeepLink();
  }

  function saveLocalFallback() {
    try {
      localStorage.setItem(LOCAL_FALLBACK_KEY, JSON.stringify(appState));
    } catch {}
  }

  function wallTitle(wallId) {
    const w = appState.config.walls.find((x) => x.id === wallId);
    return w ? w.title : wallId;
  }

  // ==================== RENDERING ====================
  function renderAll() {
    const c = appState.config;
    $("#uiSchoolName").textContent = c.schoolName;
    $("#uiPrincipalName").textContent = c.principalName;
    $("#uiOwnerName").textContent = c.ownerName;
    $("#uiSemester").textContent = `${c.semester} · ${c.academicYear}`;

    const s = appState.stats;
    $("#stTeachers").textContent = s.teachersCount || 0;
    $("#stExperiments").textContent = s.experimentsCount || 0;
    $("#stFreeTools").textContent = s.freeToolsCount || 0;
    $("#stCerts").textContent = s.certsCount || 0;
    $("#stVisits").textContent = s.visitsCount || 0;

    renderWallSelects();
    renderWallsGrid();
    renderFeatured();
    renderExperiments();
  }

  function renderWallSelects() {
    const walls = appState.config.walls;
    const fWall = $("#fWall");
    const filterWall = $("#filterWall");
    const prevFilter = filterWall.value || "all";

    fWall.innerHTML = walls.map((w) => `<option value="${esc(w.id)}">${esc(w.icon)} ${esc(w.title)}</option>`).join("");
    filterWall.innerHTML = `<option value="all">كل الجداريات</option>` + walls.map((w) => `<option value="${esc(w.id)}">${esc(w.title)}</option>`).join("");
    filterWall.value = prevFilter;
  }

  const WALL_IMAGES = {
    "smart-prep": "assets/wall-prep.jpg",
    "smart-teach": "assets/wall-teach.jpg",
    "smart-assess": "assets/wall-assess.jpg",
    "digital-treasures": "assets/wall-treasures.jpg",
  };

  function renderWallsGrid() {
    const grid = $("#wallsGrid");
    grid.innerHTML = appState.config.walls
      .map((w) => {
        const count = appState.experiments.filter((e) => e.wall === w.id).length;
        const activeCls = activeWallFilter === w.id ? "active" : "";
        const imgPath = WALL_IMAGES[w.id];
        return `
          <button class="wall-card ${activeCls}" data-wall-pick="${esc(w.id)}" type="button">
            ${imgPath ? `<img src="${imgPath}" alt="${esc(w.title)}" class="wall-img" />` : `<div class="wall-ico">${esc(w.icon)}</div>`}
            <h3>${esc(w.icon)} ${esc(w.title)}</h3>
            <p>${esc(w.desc)}</p>
            <div class="wall-meta">
              <span>${count} تجربة معتمدة</span>
              <span>${w.optional ? "إثرائية" : "أساسية للشهادة"}</span>
            </div>
          </button>`;
      })
      .join("");

    $$("[data-wall-pick]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.wallPick;
        activeWallFilter = activeWallFilter === id ? "all" : id;
        $("#filterWall").value = activeWallFilter;
        renderWallsGrid();
        renderExperiments();
        document.getElementById("explore").scrollIntoView({ behavior: "smooth" });
      });
    });
  }

  function cardHTML(exp) {
    const subCls = exp.subscription === "مجاني" ? "pill-free" : exp.subscription === "مدفوع" ? "pill-paid" : "pill-feat";
    const thumb = exp.mediaUrl && exp.mediaType?.startsWith("image/")
      ? `<img src="${esc(exp.mediaUrl)}" alt="${esc(exp.title)}" class="exp-thumb" />`
      : "";
    return `
      <article class="exp-card ${exp.featured ? "featured" : ""}">
        <div>
          <div class="exp-badges">
            ${exp.featured ? `<span class="pill pill-feat">🌟 متميزة</span>` : ""}
            <span class="pill pill-wall">${esc(wallTitle(exp.wall))}</span>
            <span class="pill pill-ai">${esc(exp.toolType)}</span>
            <span class="pill ${subCls}">${esc(exp.subscription)}</span>
          </div>
          ${thumb}
          <h3 class="exp-title" style="margin-top:8px;">${esc(exp.title)}</h3>
          <p class="exp-desc">${esc(exp.goal)}</p>
        </div>
        <div>
          <div class="exp-author">👩‍🏫 ${esc(exp.teacherName)} · <span style="color:var(--muted);font-weight:600;">${esc(exp.specialty)}</span></div>
          <div style="font-size:0.8rem;color:var(--teal);font-weight:700;margin:4px 0 8px;">🛠️ الأداة: ${esc(exp.toolName)}</div>
          <div class="exp-foot">
            <span>👁️ ${exp.views || 0} مشاهدة</span>
            <button class="btn btn-teal" style="padding:6px 12px;font-size:0.82rem;" data-view-id="${esc(exp.id)}" type="button">عرض التجربة</button>
          </div>
        </div>
      </article>`;
  }

  function renderFeatured() {
    const featured = appState.experiments.filter((e) => e.featured);
    const sec = $("#featuredSection");
    if (!featured.length) {
      sec.classList.add("hidden");
      return;
    }
    sec.classList.remove("hidden");
    $("#featuredGrid").innerHTML = featured.map(cardHTML).join("");
    bindCardButtons("#featuredGrid");
  }

  function renderExperiments() {
    const q = ($("#searchInput").value || "").trim().toLowerCase();
    const w = $("#filterWall").value || "all";
    const sub = $("#filterSub").value || "all";
    const type = $("#filterType").value || "all";
    const sort = $("#sortBy").value || "newest";

    let list = appState.experiments.filter((e) => {
      if (w !== "all" && e.wall !== w) return false;
      if (sub !== "all" && e.subscription !== sub) return false;
      if (type !== "all" && e.toolType !== type) return false;
      if (q) {
        const hay = `${e.title} ${e.toolName} ${e.teacherName} ${e.specialty} ${e.goal}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sort === "views") {
      list.sort((a, b) => (b.views || 0) - (a.views || 0));
    }

    const grid = $("#experimentsGrid");
    if (!list.length) {
      grid.innerHTML = `<div class="empty-box">لا توجد تجارب معتمدة مطابقة للبحث حالياً. كوني أول من يشارك بصمته! ✨</div>`;
      return;
    }
    grid.innerHTML = list.map(cardHTML).join("");
    bindCardButtons("#experimentsGrid");
  }

  function bindCardButtons(containerSel) {
    $$( `${containerSel} [data-view-id]` ).forEach((btn) => {
      btn.addEventListener("click", () => {
        const exp = appState.experiments.find((x) => x.id === btn.dataset.viewId);
        if (exp) openDetail(exp);
      });
    });
  }

  // ==================== EXPERIMENT DETAIL MODAL ====================
  function openDetail(exp) {
    $("#detTitle").textContent = exp.title;
    const shareUrl = `${location.origin}${location.pathname}?exp=${encodeURIComponent(exp.id)}`;
    const waLink = `https://wa.me/?text=${encodeURIComponent(`تعرّفي على تجربة «${exp.title}» في منصة بصمة ذكاء:\n${shareUrl}`)}`;

    const mediaBlock = exp.mediaUrl
      ? exp.mediaType?.startsWith("image/")
        ? `<img src="${esc(exp.mediaUrl)}" alt="${esc(exp.title)}" style="max-width:100%;border-radius:12px;margin-top:8px;" />`
        : `<a href="${esc(exp.mediaUrl)}" target="_blank" class="btn btn-teal" style="margin-top:8px;">📄 فتح المرفق (PDF)</a>`
      : "";

    $("#detBody").innerHTML = `
      <div class="exp-badges" style="margin-bottom:12px;">
        <span class="pill pill-wall">${esc(wallTitle(exp.wall))}</span>
        <span class="pill pill-ai">${esc(exp.toolType)}</span>
        <span class="pill pill-free">${esc(exp.subscription)}</span>
      </div>
      <div class="det-block">
        <strong>👩‍🏫 صاحبة التجربة:</strong> ${esc(exp.teacherName)} (${esc(exp.specialty)} · ${esc(exp.gradeStage)})
        <div style="font-size:0.8rem;color:var(--muted);margin-top:4px;">تاريخ النشر: ${new Date(exp.createdAt).toLocaleDateString("ar-SA")} · المشاهدات: ${(exp.views || 0) + 1}</div>
      </div>
      <div class="det-block">
        <h4>🎯 الهدف من التجربة</h4>
        <p>${esc(exp.goal)}</p>
      </div>
      <div class="det-block">
        <h4>📝 خطوات التطبيق</h4>
        <p style="white-space:pre-wrap;">${esc(exp.steps)}</p>
      </div>
      ${exp.promptText ? `
      <div class="det-block">
        <h4>💬 الأمر النصي المستخدم (Prompt)</h4>
        <div class="prompt-box" id="detPromptText">${esc(exp.promptText)}</div>
        <button id="copyPromptBtn" class="btn btn-teal" style="margin-top:8px;padding:6px 12px;font-size:0.82rem;" type="button">📋 نسخ الأمر النصي</button>
      </div>` : ""}
      <div class="det-block">
        <h4>🛠️ الأداة والشاهد التطبيقي</h4>
        <p><strong>الأداة:</strong> ${esc(exp.toolName)} ${exp.toolUrl ? `— <a href="${esc(exp.toolUrl)}" target="_blank" rel="noopener">رابط الأداة المباشر ↗</a>` : ""}</p>
        ${exp.evidenceUrl ? `<p style="margin-top:4px;"><a href="${esc(exp.evidenceUrl)}" target="_blank" rel="noopener">🔗 فتح رابط الشاهد / العرض ↗</a></p>` : ""}
        ${mediaBlock}
      </div>
      <div class="det-block">
        <h4>📈 الناتج المعرفي والمهني</h4>
        <p>${esc(exp.outcome)}</p>
        ${exp.recommendations ? `<p style="margin-top:6px;"><strong>توصيات المعلمة:</strong> ${esc(exp.recommendations)}</p>` : ""}
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;align-items:center;">
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <a href="${waLink}" target="_blank" rel="noopener" class="btn btn-teal">مشاركة واتساب</a>
          <button id="copyExpLinkBtn" class="btn btn-ghost" style="color:var(--navy);border-color:var(--border);" type="button">نسخ رابط التجربة</button>
        </div>
        <button id="reportExpBtn" class="btn btn-danger" style="padding:7px 12px;font-size:0.8rem;" type="button">🚩 إبلاغ عن رابط متوقف</button>
      </div>
    `;

    openModal("modal-detail");

    fetch(`${API_BASE}/view`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ blobKey: exp.blobKey }),
    }).catch(() => {});

    $("#copyPromptBtn")?.addEventListener("click", () => {
      navigator.clipboard?.writeText(exp.promptText);
      toast("تم نسخ الأمر النصي ✓");
    });

    $("#copyExpLinkBtn")?.addEventListener("click", () => {
      navigator.clipboard?.writeText(shareUrl);
      toast("تم نسخ رابط التجربة ✓");
    });

    $("#reportExpBtn")?.addEventListener("click", async () => {
      await fetch(`${API_BASE}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expId: exp.id, expTitle: exp.title, reason: "بلاغ من زائر: رابط متوقف أو ملاحظة" }),
      }).catch(() => {});
      toast("تم إرسال البلاغ للإدارة للمراجعة ✓");
    });
  }

  function checkDeepLink() {
    const id = new URLSearchParams(location.search).get("exp");
    if (!id) return;
    const found = appState.experiments.find((x) => x.id === id);
    if (found) openDetail(found);
  }

  // ==================== SUBMISSION FORM & DRAFT ====================
  function setupSubmitForm() {
    // Load saved draft if any
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const d = JSON.parse(raw);
        ["fTeacherName","fSpecialty","fGradeStage","fTitle","fToolName","fToolUrl","fGoal","fSteps","fPrompt","fEvidenceUrl","fRecommendations","fOutcome","cNewKnowledge","cApplication","cQualityCheck","cImpact","cReuse"].forEach((id) => {
          if (d[id]) document.getElementById(id).value = d[id];
        });
      }
    } catch {}

    $("#saveDraftBtn").addEventListener("click", () => {
      const draft = {};
      ["fTeacherName","fSpecialty","fGradeStage","fTitle","fToolName","fToolUrl","fGoal","fSteps","fPrompt","fEvidenceUrl","fRecommendations","fOutcome","cNewKnowledge","cApplication","cQualityCheck","cImpact","cReuse"].forEach((id) => {
        draft[id] = document.getElementById(id).value;
      });
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
      toast("تم حفظ المسودة على جهازكِ لاستكمالها لاحقاً 💾");
    });

    $("#submitForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const fileInput = $("#fFile");
      let fileData = "";
      if (fileInput.files && fileInput.files[0]) {
        const file = fileInput.files[0];
        if (file.size > 2 * 1024 * 1024) {
          toast("حجم الملف أكبر من 2 ميجابايت");
          return;
        }
        fileData = await new Promise((resolve) => {
          const r = new FileReader();
          r.onload = () => resolve(r.result);
          r.readAsDataURL(file);
        });
      }

      const payload = {
        teacherName: $("#fTeacherName").value.trim(),
        specialty: $("#fSpecialty").value.trim(),
        gradeStage: $("#fGradeStage").value.trim(),
        title: $("#fTitle").value.trim(),
        wall: $("#fWall").value,
        toolName: $("#fToolName").value.trim(),
        toolType: $("#fToolType").value,
        subscription: $("#fSubscription").value,
        toolUrl: $("#fToolUrl").value.trim(),
        goal: $("#fGoal").value.trim(),
        steps: $("#fSteps").value.trim(),
        promptText: $("#fPrompt").value.trim(),
        evidenceUrl: $("#fEvidenceUrl").value.trim(),
        fileData,
        recommendations: $("#fRecommendations").value.trim(),
        outcome: $("#fOutcome").value.trim(),
        cognitive: {
          newKnowledge: $("#cNewKnowledge").value.trim(),
          application: $("#cApplication").value.trim(),
          qualityCheck: $("#cQualityCheck").value.trim(),
          impactType: $("#cImpactType").value,
          impact: $("#cImpact").value.trim(),
          reuse: $("#cReuse").value.trim(),
        },
        consentPublishName: $("#fConsentName").checked,
      };

      try {
        const res = await fetch(`${API_BASE}/submit`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          toast(err.error || "تعذر الإرسال");
          return;
        }
      } catch {
        // Local offline demo mode
        appState.experiments.unshift({
          ...payload,
          id: `exp-${Date.now()}`,
          status: "قيد المراجعة",
          createdAt: new Date().toISOString(),
        });
        saveLocalFallback();
      }

      localStorage.removeItem(DRAFT_KEY);
      $("#submitForm").reset();
      closeModals();
      toast("تم إرسال تجربتكِ بنجاح وهي الآن قيد مراجعة الإدارة! ✨");
    });
  }

  // ==================== CERTIFICATE PORTAL ====================
  function setupCertPortal() {
    $("#checkCertBtn").addEventListener("click", () => {
      const name = $("#certTeacherInput").value.trim();
      const box = $("#certResult");
      if (!name) {
        toast("أدخلي اسمكِ أولاً");
        return;
      }

      const mine = appState.experiments.filter((e) => e.teacherName === name);
      const reqWalls = appState.config.requiredWalls || ["smart-prep", "smart-teach", "smart-assess"];
      const doneWalls = new Set(mine.map((e) => e.wall));
      const allMet = reqWalls.every((w) => doneWalls.has(w));

      const checklist = reqWalls
        .map((w) => `<li>${doneWalls.has(w) ? "✅" : "⏳"} ${esc(wallTitle(w))}</li>`)
        .join("");

      if (!allMet) {
        box.innerHTML = `
          <div class="admin-item">
            <strong>تقدّمكِ في متطلبات الشهادة (${doneWalls.size} من ${reqWalls.length}):</strong>
            <ul style="padding-right:20px;margin-top:8px;">${checklist}</ul>
            <p style="font-size:0.85rem;color:var(--muted);margin-top:8px;">ملاحظة: تُحتسب التجارب المعتمدة والمنشورة من الإدارة.</p>
          </div>`;
        return;
      }

      const certInfo = (appState.certs && appState.certs[name]) || { approved: false, refCode: `BD-1448-PRE` };
      const txt = appState.config.certText
        .replace("{name}", name)
        .replace("{semester}", appState.config.semester)
        .replace("{year}", appState.config.academicYear);

      box.innerHTML = `
        <div id="certPrintable" class="cert-paper">
          <img src="assets/school-logo.jpg" alt="شعار المدرسة" />
          <div class="cert-status-banner ${certInfo.approved ? "approved" : "pending"}">
            ${certInfo.approved ? "✓ شهادة معتمدة رسمياً" : "⏳ شهادة أولية — بانتظار المراجعة والاعتماد الإداري"}
          </div>
          <h2>شهادة شكر وإنجاز</h2>
          <p style="color:var(--teal);font-weight:800;">مبادرة «${esc(appState.config.platformName)}» · ${esc(appState.config.schoolName)}</p>
          <p class="cert-body-txt">${esc(txt)}</p>
          <p style="font-size:0.82rem;color:var(--muted);">الرقم المرجعي: <strong>${esc(certInfo.refCode)}</strong></p>
          <div class="cert-sigs">
            <div><strong>صاحبة المبادرة</strong><br/>${esc(appState.config.ownerName)}</div>
            <div><strong>الختم الرسمي</strong><br/>${certInfo.approved ? "(مكان الختم الرسمي)" : "بانتظار الاعتماد"}</div>
            <div><strong>مديرة المدرسة</strong><br/>${esc(appState.config.principalName)}</div>
          </div>
        </div>
        <div style="text-align:center;margin-top:12px;">
          <button id="printCertBtn" class="btn btn-primary" type="button">🖨️ طباعة / حفظ كـ PDF</button>
        </div>
      `;
      $("#printCertBtn").addEventListener("click", () => window.print());
    });
  }

  // ==================== ADMIN DASHBOARD ====================
  function setupAdmin() {
    $$("[data-atab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        $$("[data-atab]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        $$(".atab-pane").forEach((p) => p.classList.add("hidden"));
        document.getElementById(btn.dataset.atab).classList.remove("hidden");
      });
    });

    $("#adminLoginBtn").addEventListener("click", async () => {
      const pin = $("#adminPinInput").value.trim();
      if (!pin) return toast("أدخلي رمز الإدارة");

      try {
        const res = await fetch(`${API_BASE}/admin/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-admin-pin": pin },
          body: JSON.stringify({ pin }),
        });
        if (res.status === 403) return toast("رمز الإدارة غير صحيح ❌");
        if (!res.ok) throw new Error();
        adminPin = pin;
        adminData = await res.json();
      } catch {
        if (pin !== "2030") return toast("رمز الإدارة غير صحيح ❌");
        adminPin = pin;
        adminData = {
          config: appState.config,
          allItems: appState.experiments,
          certs: appState.certs,
          reports: [],
          stats: appState.stats,
        };
      }

      $("#adminLoginBox").classList.add("hidden");
      $("#adminWorkspace").classList.remove("hidden");
      renderAdminWorkspace();
    });
  }

  function renderAdminWorkspace() {
    renderAdminReview();
    renderAdminCerts();
    renderAdminStats();
    renderAdminSettings();
  }

  function renderAdminReview() {
    const pane = $("#tab-review");
    const items = adminData.allItems || [];
    if (!items.length) {
      pane.innerHTML = `<p style="color:var(--muted);">لا توجد مشاركات مقدّمة بعد.</p>`;
      return;
    }

    pane.innerHTML = items
      .map((item, idx) => {
        const rubricHTML = RUBRIC_CRITERIA.map(([k, label]) => {
          const val = (item.rubric && item.rubric[k]) || "متحقق";
          return `
            <div class="rubric-row">
              <span>${label}</span>
              <select data-rubric="${idx}:${k}">
                <option value="متحقق" ${val === "متحقق" ? "selected" : ""}>متحقق</option>
                <option value="متحقق جزئياً" ${val === "متحقق جزئياً" ? "selected" : ""}>متحقق جزئياً</option>
                <option value="غير متحقق" ${val === "غير متحقق" ? "selected" : ""}>غير متحقق</option>
              </select>
            </div>`;
        }).join("");

        return `
          <div class="admin-item">
            <div class="admin-item-head">
              <div>
                <strong>${esc(item.title)}</strong>
                <div style="font-size:0.82rem;color:var(--muted);">👩‍🏫 ${esc(item.teacherName)} · ${esc(item.specialty)} · 🛠️ ${esc(item.toolName)}</div>
              </div>
              <span class="pill pill-feat">${esc(item.status)}</span>
            </div>
            <p style="font-size:0.85rem;margin-bottom:8px;"><strong>الهدف:</strong> ${esc(item.goal)}<br/><strong>الناتج:</strong> ${esc(item.outcome)}</p>
            <div class="rubric-grid">${rubricHTML}</div>
            <div style="display:grid;grid-template-columns:1fr 1fr auto;gap:8px;margin-top:8px;">
              <select id="adm-st-${idx}">
                ${["قيد المراجعة","تحتاج إلى تعديل","معتمدة ومنشورة","غير معتمدة"].map((s) => `<option ${item.status === s ? "selected" : ""}>${s}</option>`).join("")}
              </select>
              <select id="adm-wl-${idx}">
                ${appState.config.walls.map((w) => `<option value="${esc(w.id)}" ${item.wall === w.id ? "selected" : ""}>${esc(w.title)}</option>`).join("")}
              </select>
              <label style="display:flex;align-items:center;gap:6px;font-size:0.84rem;font-weight:700;">
                <input id="adm-ft-${idx}" type="checkbox" ${item.featured ? "checked" : ""} /> 🌟 متميزة
              </label>
            </div>
            <input id="adm-nt-${idx}" type="text" placeholder="ملاحظات وتوصيات الإدارة..." value="${esc(item.adminNotes || "")}" style="margin-top:8px;" />
            <div style="display:flex;gap:8px;margin-top:10px;justify-content:flex-end;">
              <button class="btn btn-danger" data-adm-del="${idx}" type="button">🗑️ حذف</button>
              <button class="btn btn-teal" data-adm-save="${idx}" type="button">💾 حفظ القرار</button>
            </div>
          </div>`;
      })
      .join("");

    $$("[data-adm-save]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const idx = Number(btn.dataset.admSave);
        const item = adminData.allItems[idx];
        const rubric = {};
        RUBRIC_CRITERIA.forEach(([k]) => {
          const sel = document.querySelector(`[data-rubric="${idx}:${k}"]`);
          if (sel) rubric[k] = sel.value;
        });

        const res = await fetch(`${API_BASE}/admin/review`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-admin-pin": adminPin },
          body: JSON.stringify({
            blobKey: item.blobKey,
            status: $(`#adm-st-${idx}`).value,
            wall: $(`#adm-wl-${idx}`).value,
            featured: $(`#adm-ft-${idx}`).checked,
            adminNotes: $(`#adm-nt-${idx}`).value,
            rubric,
          }),
        });
        if (res.ok) {
          const d = await res.json();
          adminData.allItems = d.allItems;
          renderAdminWorkspace();
          loadPublicData(false);
          toast("تم حفظ قرار المراجعة ✓");
        }
      });
    });

    $$("[data-adm-del]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const idx = Number(btn.dataset.admDel);
        const item = adminData.allItems[idx];
        const res = await fetch(`${API_BASE}/admin/review`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-admin-pin": adminPin },
          body: JSON.stringify({ blobKey: item.blobKey, action: "delete" }),
        });
        if (res.ok) {
          const d = await res.json();
          adminData.allItems = d.allItems;
          renderAdminWorkspace();
          loadPublicData(false);
          toast("تم حذف المشاركة ✓");
        }
      });
    });
  }

  function renderAdminCerts() {
    const pane = $("#tab-certs");
    const approved = (adminData.allItems || []).filter((x) => x.status === "معتمدة ومنشورة");
    const byTeacher = {};
    approved.forEach((x) => {
      if (!byTeacher[x.teacherName]) byTeacher[x.teacherName] = new Set();
      byTeacher[x.teacherName].add(x.wall);
    });
    const reqWalls = appState.config.requiredWalls || ["smart-prep", "smart-teach", "smart-assess"];
    const names = Object.keys(byTeacher);
    if (!names.length) {
      pane.innerHTML = `<p style="color:var(--muted);">لا توجد معلمات لديهن مشاركات معتمدة بعد.</p>`;
      return;
    }

    pane.innerHTML = names
      .map((name) => {
        const met = reqWalls.every((w) => byTeacher[name].has(w));
        const cert = (adminData.certs && adminData.certs[name]) || {};
        return `
          <div class="admin-item" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
            <div>
              <strong>👩‍🏫 ${esc(name)}</strong>
              <div style="font-size:0.82rem;color:var(--muted);">المجالات المكتملة: ${byTeacher[name].size} من ${reqWalls.length} · ${met ? "مؤهلة للشهادة ✅" : "غير مكتملة ⏳"}</div>
            </div>
            <button class="btn ${cert.approved ? "btn-danger" : "btn-teal"}" data-cert-toggle="${esc(name)}" data-cert-next="${!cert.approved}" type="button">
              ${cert.approved ? "إلغاء اعتماد الشهادة" : "✓ اعتماد الشهادة"}
            </button>
          </div>`;
      })
      .join("");

    $$("[data-cert-toggle]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const res = await fetch(`${API_BASE}/admin/cert`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-admin-pin": adminPin },
          body: JSON.stringify({
            teacherName: btn.dataset.certToggle,
            approved: btn.dataset.certNext === "true",
          }),
        });
        if (res.ok) {
          const d = await res.json();
          adminData.certs = d.certs;
          renderAdminCerts();
          loadPublicData(false);
          toast("تم تحديث حالة الشهادة ✓");
        }
      });
    });
  }

  function renderAdminStats() {
    const pane = $("#tab-stats");
    const s = adminData.stats || appState.stats;
    const totalT = Math.max(1, Number(appState.config.totalTeachers || 30));
    const rate = Math.round(((s.teachersCount || 0) / totalT) * 100);
    const reports = adminData.reports || [];

    pane.innerHTML = `
      <div class="stats-strip" style="margin-bottom:16px;">
        <div class="stat-box"><strong>${s.teachersCount || 0}</strong><small>معلمة مشاركة (${rate}%)</small></div>
        <div class="stat-box"><strong>${s.experimentsCount || 0}</strong><small>تجربة معتمدة</small></div>
        <div class="stat-box"><strong>${s.freeToolsCount || 0}</strong><small>أداة مجانية</small></div>
        <div class="stat-box"><strong>${s.certsCount || 0}</strong><small>شهادة معتمدة</small></div>
        <div class="stat-box"><strong>${s.visitsCount || 0}</strong><small>زيارة</small></div>
      </div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:16px;">
        <button id="exportCsvBtn" class="btn btn-teal" type="button">📥 تصدير تقرير Excel / CSV</button>
        <button id="exportJsonBtn" class="btn btn-primary" type="button">💾 تحميل نسخة احتياطية JSON</button>
      </div>
      ${reports.length ? `<h4 style="margin-bottom:8px;">🚩 البلاغات الواردة (${reports.length})</h4>` + reports.map((r) => `<div class="admin-item">${esc(r.expTitle)} — ${esc(r.reason)}</div>`).join("") : ""}
    `;

    $("#exportCsvBtn").addEventListener("click", () => {
      const headers = ["العنوان", "المعلمة", "التخصص", "الجدارية", "الأداة", "الاشتراك", "الحالة", "المشاهدات"];
      const rows = (adminData.allItems || []).map((x) =>
        [x.title, x.teacherName, x.specialty, wallTitle(x.wall), x.toolName, x.subscription, x.status, x.views || 0]
          .map((v) => `"${String(v || "").replace(/"/g, '""')}"`)
          .join(",")
      );
      const csv = "\uFEFF" + [headers.join(","), ...rows].join("\n");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
      a.download = "تقرير-بصمة-ذكاء.csv";
      a.click();
    });

    $("#exportJsonBtn").addEventListener("click", () => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([JSON.stringify(adminData, null, 2)], { type: "application/json" }));
      a.download = "نسخة-احتياطية-بصمة-ذكاء.json";
      a.click();
    });
  }

  function renderAdminSettings() {
    const pane = $("#tab-settings");
    const c = appState.config;
    pane.innerHTML = `
      <div class="form-grid">
        <div class="field"><label>اسم المدرسة</label><input id="setSchool" type="text" value="${esc(c.schoolName)}" /></div>
        <div class="field"><label>مديرة المدرسة</label><input id="setPrincipal" type="text" value="${esc(c.principalName)}" /></div>
        <div class="field"><label>صاحبة المبادرة</label><input id="setOwner" type="text" value="${esc(c.ownerName)}" /></div>
        <div class="field"><label>الفصل الدراسي</label><input id="setSem" type="text" value="${esc(c.semester)}" /></div>
        <div class="field"><label>العام الدراسي</label><input id="setYear" type="text" value="${esc(c.academicYear)}" /></div>
        <div class="field"><label>إجمالي معلمات المدرسة (لحساب النسبة)</label><input id="setTotalT" type="number" value="${c.totalTeachers || 30}" /></div>
        <div class="field full"><label>نص الشهادة</label><textarea id="setCertTxt" rows="3">${esc(c.certText)}</textarea></div>
        <div class="field full">
          <label class="check-row"><input id="setOpen" type="checkbox" ${c.submissionsOpen ? "checked" : ""} /> <span>فتح استقبال المشاركات الجديدة (إلغاء التحديد يغلق الإرسال مع بقاء المعرض متاحاً)</span></label>
        </div>
        <div class="field full" style="text-align:left;">
          <button id="saveSettingsBtn" class="btn btn-primary" type="button">💾 حفظ الإعدادات</button>
        </div>
      </div>
    `;

    $("#saveSettingsBtn").addEventListener("click", async () => {
      const cfg = {
        schoolName: $("#setSchool").value.trim(),
        principalName: $("#setPrincipal").value.trim(),
        ownerName: $("#setOwner").value.trim(),
        semester: $("#setSem").value.trim(),
        academicYear: $("#setYear").value.trim(),
        totalTeachers: Number($("#setTotalT").value) || 30,
        certText: $("#setCertTxt").value.trim(),
        submissionsOpen: $("#setOpen").checked,
      };
      const res = await fetch(`${API_BASE}/admin/config`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-admin-pin": adminPin },
        body: JSON.stringify({ config: cfg }),
      });
      if (res.ok) {
        const d = await res.json();
        appState.config = d.config;
        renderAll();
        toast("تم حفظ إعدادات المنصة ✓");
      }
    });
  }

  // ==================== INIT ====================
  function init() {
    $$("[data-modal]").forEach((btn) => btn.addEventListener("click", () => openModal(btn.dataset.modal)));
    $$("[data-close-modal]").forEach((btn) => btn.addEventListener("click", closeModals));
    $$(".modal").forEach((m) => m.addEventListener("click", (e) => { if (e.target === m) closeModals(); }));

    $("#copyPlatformUrl").addEventListener("click", () => {
      navigator.clipboard?.writeText($("#platformUrlInput").value);
      toast("تم نسخ رابط المنصة ✓");
    });

    ["searchInput", "filterWall", "filterSub", "filterType", "sortBy"].forEach((id) => {
      document.getElementById(id).addEventListener("input", renderExperiments);
      document.getElementById(id).addEventListener("change", renderExperiments);
    });

    setupSubmitForm();
    setupCertPortal();
    setupAdmin();
    loadPublicData(true);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
