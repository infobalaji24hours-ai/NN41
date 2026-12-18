import express from "express";
import path from "path";
import { spawn } from "child_process";
import fs from "fs";

import {
  registerUser,
  loginUser,
  adminLogin,
  checkUserStatus,
  saveUserCloudData,
  loadUserCloudData,
  getAdminUsersList,
  adminToggleUserBlock,
  adminToggleMasterLock,
  adminResetUserPassword,
  adminDeleteUser,
} from "./serverAuth";
import {
  analyzeSketchWithGeminiLLM,
  GEMINI_CAD_DISPLAY_NAME,
  GEMINI_CAD_MODEL,
  isGeminiConfigured,
} from "./serverAiVision";
import {
  analyzeWithBackendMultiAiAndQwen,
  askLocalQwenAgentHindi,
  getLocalQwenAgentStatus,
  warmUpLocalQwenModelInBackground,
} from "./serverLocalQwenAgent";
import { loadBackendKnowledge, syncKnowledgeFromClient } from "./serverKnowledgeStore";

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  // JSON payload parser for quotation data (allow high-resolution drawing base64)
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ extended: true, limit: "50mb" }));

  // =========================================================================
  // API ROUTES (Always placed before Vite middleware)
  // =========================================================================

  // 1. Health check
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", pythonSupport: true, service: "uPVC CAD Quotation & Production Server" });
  });

  // 1b. Multimodal LLM Vision Status & Sketch Analysis Endpoint
  app.get("/api/ai/status", (_req, res) => {
    const local = getLocalQwenAgentStatus();
    res.json({
      configured: isGeminiConfigured(),
      model: GEMINI_CAD_MODEL,
      displayName: GEMINI_CAD_DISPLAY_NAME,
      localFallbackModel: local.modelName,
    });
  });

  app.post("/api/ai/analyze-sketch", async (req, res) => {
    try {
      const result = await analyzeSketchWithGeminiLLM(req.body || {});
      return res.json({
        success: true,
        model: result.model,
        inferenceMs: result.inferenceMs,
        subAiReports: result.subAiReports,
        blueprint: result.blueprint,
      });
    } catch (err: any) {
      const status =
        typeof err?.status === "number"
          ? err.status
          : typeof err?.statusCode === "number"
            ? err.statusCode
            : 500;
      const msg = err?.message || "Gemini Vision LLM sketch analysis failed.";
      console.error("Error in /api/ai/analyze-sketch:", msg);
      return res.status(status >= 400 && status < 600 ? status : 500).json({
        success: false,
        error: msg,
      });
    }
  });

  // 1c. Zero-Token Local Reasoning LLM (Qwen2.5-1.5B-Instruct) + Multi-AI Backend Agent Routes
  app.get("/api/ai/local-status", (_req, res) => {
    try {
      return res.json(getLocalQwenAgentStatus());
    } catch (err: any) {
      return res.status(500).json({ ready: false, error: err?.message || "Status error" });
    }
  });

  app.get("/api/ai/local-memory", (_req, res) => {
    try {
      const k = loadBackendKnowledge();
      return res.json({
        success: true,
        updatedAt: k.updatedAt,
        datasetSeedCount: k.datasetSeedCount,
        totalExamples: k.examples.length,
        activeRulesCount: k.rules.filter((r) => r.enabled).length,
        mathProfile: k.mathProfile,
        rules: k.rules,
        examplesMeta: k.examples.map((ex) => ({
          id: ex.id,
          title: ex.title,
          sourceDimensionText: ex.sourceDimensionText,
          framesCount: ex.blueprint?.frames?.length || 0,
          createdAt: ex.createdAt,
        })),
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || "Memory load error" });
    }
  });

  app.post("/api/ai/local-memory/sync", (req, res) => {
    try {
      const updated = syncKnowledgeFromClient(req.body || {});
      return res.json({
        success: true,
        totalExamples: updated.examples.length,
        activeRulesCount: updated.rules.filter((r) => r.enabled).length,
        updatedAt: updated.updatedAt,
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || "Sync error" });
    }
  });

  app.post("/api/ai/local-analyze-sketch", async (req, res) => {
    try {
      const result = await analyzeWithBackendMultiAiAndQwen(req.body || {});
      return res.json(result);
    } catch (err: any) {
      console.error("Error in /api/ai/local-analyze-sketch:", err?.message || err);
      return res.status(500).json({
        success: false,
        error: err?.message || "Local Qwen Agent analysis failed.",
      });
    }
  });

  app.post("/api/ai/local-ask-agent", async (req, res) => {
    try {
      const q = String(req.body?.question || "");
      const result = await askLocalQwenAgentHindi(q);
      return res.json({ success: true, ...result });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err?.message || "Local Agent chat failed.",
      });
    }
  });

  // =========================================================================
  // USER AUTHENTICATION & MULTI-DEVICE CLOUD SYNC APIS
  // =========================================================================
  // Register new user (Name, Mobile, Password)
  app.post("/api/auth/register", (req, res) => {
    try {
      const { name, mobile, password } = req.body || {};
      const result = registerUser(name, mobile, password);
      if (!result.success) {
        return res.status(400).json(result);
      }
      return res.json(result);
    } catch (err: any) {
      console.error("Register error:", err);
      return res.status(500).json({ success: false, error: err?.message || "Internal server error" });
    }
  });

  // Login user (Mobile, Password)
  app.post("/api/auth/login", (req, res) => {
    try {
      const { mobile, password } = req.body || {};
      const result = loginUser(mobile, password);
      if (!result.success) {
        return res.status(result.isBlocked ? 403 : 401).json(result);
      }
      return res.json(result);
    } catch (err: any) {
      console.error("Login error:", err);
      return res.status(500).json({ success: false, error: err?.message || "Internal server error" });
    }
  });

  // Admin Login (Password 9899)
  app.post("/api/auth/admin-login", (req, res) => {
    try {
      const { password } = req.body || {};
      const result = adminLogin(password);
      if (!result.success) {
        return res.status(401).json(result);
      }
      return res.json(result);
    } catch (err: any) {
      console.error("Admin login error:", err);
      return res.status(500).json({ success: false, error: err?.message || "Internal server error" });
    }
  });

  // Check user status (polling / block verification)
  app.get("/api/auth/status", (req, res) => {
    try {
      const mobile = String(req.query.mobile || "");
      const status = checkUserStatus(mobile);
      return res.json(status);
    } catch (err: any) {
      return res.status(500).json({ error: err?.message || "Status check failed" });
    }
  });

  // Load user data across devices ("jise agar kisi or par khole to unka data unhe mil sake")
  app.get("/api/user-data/:mobile", (req, res) => {
    try {
      const mobile = req.params.mobile;
      const result = loadUserCloudData(mobile);
      return res.json(result);
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || "Load failed" });
    }
  });

  // Save user data to cloud
  app.post("/api/user-data/:mobile", (req, res) => {
    try {
      const mobile = req.params.mobile;
      const result = saveUserCloudData(mobile, req.body);
      return res.json(result);
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || "Save failed" });
    }
  });

  // =========================================================================
  // ADMIN CONTROL APIS ("jise me chahu to kisi ka na chalne du")
  // =========================================================================
  // Get all registered users and master lock status
  app.get("/api/admin/users", (req, res) => {
    try {
      const secret = String(req.headers["x-admin-secret"] || req.query.adminSecret || "");
      const result = getAdminUsersList(secret);
      if (!result.success) {
        return res.status(403).json(result);
      }
      return res.json(result);
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || "Fetch users failed" });
    }
  });

  // Block / Unblock a specific user
  app.post("/api/admin/toggle-block", (req, res) => {
    try {
      const secret = String(req.headers["x-admin-secret"] || req.body.adminSecret || "");
      const { mobile, block, reason } = req.body || {};
      const result = adminToggleUserBlock(secret, mobile, !!block, reason);
      if (!result.success) {
        return res.status(403).json(result);
      }
      return res.json(result);
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || "Toggle block failed" });
    }
  });

  // Emergency Master Lock ("sabka band kar do")
  app.post("/api/admin/toggle-master-lock", (req, res) => {
    try {
      const secret = String(req.headers["x-admin-secret"] || req.body.adminSecret || "");
      const { masterLock } = req.body || {};
      const result = adminToggleMasterLock(secret, !!masterLock);
      if (!result.success) {
        return res.status(403).json(result);
      }
      return res.json(result);
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || "Toggle master lock failed" });
    }
  });

  // Reset user password
  app.post("/api/admin/reset-password", (req, res) => {
    try {
      const secret = String(req.headers["x-admin-secret"] || req.body.adminSecret || "");
      const { mobile, newPassword } = req.body || {};
      const result = adminResetUserPassword(secret, mobile, newPassword);
      if (!result.success) {
        return res.status(403).json(result);
      }
      return res.json(result);
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || "Reset password failed" });
    }
  });

  // Delete user account
  app.delete("/api/admin/users/:mobile", (req, res) => {
    try {
      const secret = String(req.headers["x-admin-secret"] || req.query.adminSecret || "");
      const mobile = req.params.mobile;
      const result = adminDeleteUser(secret, mobile);
      if (!result.success) {
        return res.status(403).json(result);
      }
      return res.json(result);
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || "Delete user failed" });
    }
  });

  // 2. Python Vector Quotation PDF Generation Endpoint
  app.post("/api/generate-quotation-pdf", (req, res) => {
    try {
      const quotationData = req.body;
      if (!quotationData || typeof quotationData !== "object") {
        return res.status(400).json({ error: "Missing or invalid quotation data payload." });
      }

      const scriptPath = path.join(process.cwd(), "scripts", "generate_quotation_pdf.py");
      if (!fs.existsSync(scriptPath)) {
        return res.status(500).json({ error: "Python PDF generator script not found on server." });
      }

      // Spawn Python process with ReportLab generator
      const pyProcess = spawn("python3", [scriptPath, "-"]);

      const stdoutChunks: Buffer[] = [];
      const stderrChunks: Buffer[] = [];

      pyProcess.stdout.on("data", (chunk: Buffer) => {
        stdoutChunks.push(chunk);
      });

      pyProcess.stderr.on("data", (chunk: Buffer) => {
        stderrChunks.push(chunk);
      });

      pyProcess.on("close", (code) => {
        if (code !== 0) {
          const stderrMsg = Buffer.concat(stderrChunks).toString("utf-8");
          console.error(`Python PDF generator failed with code ${code}:`, stderrMsg);
          return res.status(500).json({
            error: "Python PDF generation failed.",
            details: stderrMsg,
          });
        }

        const pdfBuffer = Buffer.concat(stdoutChunks);
        const fileName = (quotationData.client?.name || "Quotation")
          .replace(/[^a-zA-Z0-9_-]/g, "_") + "_Vector_Quote.pdf";

        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
        res.setHeader("Content-Length", pdfBuffer.length);
        res.send(pdfBuffer);
      });

      pyProcess.on("error", (err) => {
        console.error("Failed to spawn Python process:", err);
        res.status(500).json({ error: "Failed to execute Python process.", details: err.message });
      });

      // Write quotation JSON to Python stdin
      pyProcess.stdin.write(JSON.stringify(quotationData));
      pyProcess.stdin.end();
    } catch (err: any) {
      console.error("Error handling /api/generate-quotation-pdf:", err);
      res.status(500).json({ error: "Internal server error", details: err?.message || String(err) });
    }
  });

  // 3. Python Vector Production & Cutting Schedule PDF Generation Endpoint
  app.post("/api/generate-production-pdf", (req, res) => {
    try {
      const reportData = req.body;
      if (!reportData || typeof reportData !== "object") {
        return res.status(400).json({ error: "Missing or invalid production report data payload." });
      }

      const scriptPath = path.join(process.cwd(), "scripts", "generate_production_report_pdf.py");
      if (!fs.existsSync(scriptPath)) {
        return res.status(500).json({ error: "Python production PDF generator script not found on server." });
      }

      const pyProcess = spawn("python3", [scriptPath, "-"]);
      const stdoutChunks: Buffer[] = [];
      const stderrChunks: Buffer[] = [];

      pyProcess.stdout.on("data", (chunk: Buffer) => {
        stdoutChunks.push(chunk);
      });

      pyProcess.stderr.on("data", (chunk: Buffer) => {
        stderrChunks.push(chunk);
      });

      pyProcess.on("close", (code) => {
        if (code !== 0) {
          const stderrMsg = Buffer.concat(stderrChunks).toString("utf-8");
          console.error(`Python Production PDF generator failed with code ${code}:`, stderrMsg);
          return res.status(500).json({
            error: "Python Production PDF generation failed.",
            details: stderrMsg,
          });
        }

        const pdfBuffer = Buffer.concat(stdoutChunks);
        const codeOrName = (reportData.projectCode || reportData.projectName || "Production_Report")
          .replace(/[^a-zA-Z0-9_-]/g, "_");
        const fileName = `${codeOrName}_Production_Report.pdf`;

        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
        res.setHeader("Content-Length", pdfBuffer.length);
        res.send(pdfBuffer);
      });

      pyProcess.on("error", (err) => {
        console.error("Failed to spawn Python process for production report:", err);
        res.status(500).json({ error: "Failed to execute Python process.", details: err.message });
      });

      pyProcess.stdin.write(JSON.stringify(reportData));
      pyProcess.stdin.end();
    } catch (err: any) {
      console.error("Error handling /api/generate-production-pdf:", err);
      res.status(500).json({ error: "Internal server error", details: err?.message || String(err) });
    }
  });

  // 4. Unified Python Report PDF Endpoint (Routes automatically to quotation or production generator)
  app.post("/api/generate-report-pdf", (req, res) => {
    const reportType = req.body?.type || "quotation";
    const payload = req.body?.data || req.body;

    if (reportType === "production" || reportType === "cost_breakup" || reportType === "cutting_schedule") {
      req.body = payload;
      // forward to production handler logic
      const scriptPath = path.join(process.cwd(), "scripts", "generate_production_report_pdf.py");
      const pyProcess = spawn("python3", [scriptPath, "-"]);
      const stdoutChunks: Buffer[] = [];
      const stderrChunks: Buffer[] = [];
      pyProcess.stdout.on("data", (c) => stdoutChunks.push(c));
      pyProcess.stderr.on("data", (c) => stderrChunks.push(c));
      pyProcess.on("close", (code) => {
        if (code !== 0) {
          const stderrMsg = Buffer.concat(stderrChunks).toString("utf-8");
          return res.status(500).json({ error: "Python PDF generation failed.", details: stderrMsg });
        }
        const pdfBuffer = Buffer.concat(stdoutChunks);
        const fileName = `${(payload.projectCode || "Report").replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`;
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
        res.setHeader("Content-Length", pdfBuffer.length);
        res.send(pdfBuffer);
      });
      pyProcess.stdin.write(JSON.stringify(payload));
      pyProcess.stdin.end();
    } else {
      // Forward to quotation handler logic
      const scriptPath = path.join(process.cwd(), "scripts", "generate_quotation_pdf.py");
      const pyProcess = spawn("python3", [scriptPath, "-"]);
      const stdoutChunks: Buffer[] = [];
      const stderrChunks: Buffer[] = [];
      pyProcess.stdout.on("data", (c) => stdoutChunks.push(c));
      pyProcess.stderr.on("data", (c) => stderrChunks.push(c));
      pyProcess.on("close", (code) => {
        if (code !== 0) {
          const stderrMsg = Buffer.concat(stderrChunks).toString("utf-8");
          return res.status(500).json({ error: "Python PDF generation failed.", details: stderrMsg });
        }
        const pdfBuffer = Buffer.concat(stdoutChunks);
        const fileName = `${(payload.client?.name || "Quotation").replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`;
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);
        res.setHeader("Content-Length", pdfBuffer.length);
        res.send(pdfBuffer);
      });
      pyProcess.stdin.write(JSON.stringify(payload));
      pyProcess.stdin.end();
    }
  });

  // 5. Endpoint to download the standalone Python script itself
  app.get("/api/download-python-script", (_req, res) => {
    const scriptPath = path.join(process.cwd(), "scripts", "generate_quotation_pdf.py");
    if (fs.existsSync(scriptPath)) {
      res.download(scriptPath, "generate_quotation_pdf.py");
    } else {
      res.status(404).json({ error: "Script not found." });
    }
  });

  // =========================================================================
  // VITE MIDDLEWARE (Development) & STATIC ASSETS (Production)
  // =========================================================================
  const isProdRuntime =
    process.env.NODE_ENV === "production" ||
    process.argv.some((arg) => arg.endsWith("server.cjs"));

  if (!isProdRuntime) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);

    // Fallback to index.html for non-API client routes
    app.use("*", async (req, res, next) => {
      if (req.originalUrl.startsWith("/api/")) {
        return next();
      }
      try {
        const indexPath = path.resolve(process.cwd(), "index.html");
        if (fs.existsSync(indexPath)) {
          let template = fs.readFileSync(indexPath, "utf-8");
          template = await vite.transformIndexHtml(req.originalUrl, template);
          res.status(200).set({ "Content-Type": "text/html" }).end(template);
        } else {
          next();
        }
      } catch (e: any) {
        next(e);
      }
    });
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  const server = app.listen(PORT, "0.0.0.0", () => {
    console.log(`uPVC CAD Full-Stack Server running on http://0.0.0.0:${PORT}`);
    warmUpLocalQwenModelInBackground();
  });

  server.on("error", (err: any) => {
    console.error("Server listen error:", err);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
