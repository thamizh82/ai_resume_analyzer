import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import rateLimit from "express-rate-limit";
import multer from "multer";
import pdfParse from "pdf-parse";
import mammoth from "mammoth";
import { GoogleGenerativeAI } from "@google/generative-ai";

dotenv.config();

const app = express();
const port = Number(process.env.PORT || 3000);
const corsOrigin = process.env.CORS_ORIGIN || "http://localhost:5173";
const allowedOrigins = corsOrigin.split(",").map((origin) => origin.trim()).filter(Boolean);
const MAX_RESUME_CHARS = 120000;
const MAX_JOB_CHARS = 50000;
const MIN_TEXT_CHARS = 30;

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(null, false);
    }
  })
);
app.use(express.json({ limit: "50mb" }));

app.use((req, res, next) => {
  const start = Date.now();

  res.on("finish", () => {
    const durationMs = Date.now() - start;
    const safePath = req.originalUrl.split("?")[0];

    console.info(
      JSON.stringify({
        level: "info",
        method: req.method,
        path: safePath,
        status: res.statusCode,
        durationMs
      })
    );
  });

  next();
});

const limiter = rateLimit({
  windowMs: 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests, please try again later." }
});
app.use(limiter);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 }
});

const geminiKey = process.env.GEMINI_API_KEY;
if (!geminiKey) {
  throw new Error("Missing GEMINI_API_KEY in environment variables.");
}

const genAI = new GoogleGenerativeAI(geminiKey);
const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

const cleanAIResponse = (text) => {
  let cleaned = String(text).trim();

  if (cleaned.startsWith("```json")) {
    cleaned = cleaned.replace(/^```json\s*/i, "").replace(/\s*```$/, "");
  } else if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```\s*/i, "").replace(/\s*```$/, "");
  }

  return cleaned;
};

const parseAIJson = (text) => {
  const cleaned = cleanAIResponse(text);
  return JSON.parse(cleaned);
};

const sanitizeText = (value) => {
  return String(value)
    .replace(/\u0000/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .trim();
};

const validateText = (label, value, maxLength) => {
  if (typeof value !== "string") {
    return `${label} must be text.`;
  }

  if (value.length < MIN_TEXT_CHARS) {
    return `${label} is too short. Please provide at least ${MIN_TEXT_CHARS} characters.`;
  }

  if (value.length > maxLength) {
    return `${label} is too long. Maximum allowed length is ${maxLength.toLocaleString()} characters.`;
  }

  return null;
};

const normalizeStringArray = (value) => {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((item) => typeof item === "string")
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 8);
};

const normalizeAnalysis = (analysis) => {
  const matchScore = Number(analysis.matchScore);

  if (!Number.isFinite(matchScore)) {
    throw new Error("AI response is missing a numeric matchScore.");
  }

  return {
    matchScore: Math.min(100, Math.max(0, Math.round(matchScore))),
    summary: typeof analysis.summary === "string" ? analysis.summary.trim() : "",
    strengths: normalizeStringArray(analysis.strengths),
    missingSkills: normalizeStringArray(analysis.missingSkills),
    suggestions: normalizeStringArray(analysis.suggestions),
    keywordGaps: normalizeStringArray(analysis.keywordGaps)
  };
};

const extractTextFromFile = async (file) => {
  const fileName = file.originalname.toLowerCase();
  const mimeType = file.mimetype;

  if (mimeType === "application/pdf" || fileName.endsWith(".pdf")) {
    const result = await pdfParse(file.buffer);
    return result.text.trim();
  }

  if (
    mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    mimeType === "application/msword" ||
    fileName.endsWith(".docx") ||
    fileName.endsWith(".doc")
  ) {
    const result = await mammoth.extractRawText({ buffer: file.buffer });
    return result.value.trim();
  }

  throw new Error("Unsupported file type. Upload PDF or DOCX only.");
};

const buildPrompt = (resume, job) => {
  return `You are an AI resume analyzer.

Analyze the resume against the job description and respond with STRICT JSON only. Do not include markdown, code fences, comments, or explanatory text outside JSON.

Return exactly one JSON object using this schema:
{
  "matchScore": number from 0 to 100,
  "summary": "one concise sentence explaining the fit",
  "strengths": ["top resume strengths for this role"],
  "missingSkills": ["important missing or weakly represented skills"],
  "suggestions": ["specific resume improvement actions"],
  "keywordGaps": ["important job-description keywords not clearly reflected"]
}

Rules:
- Keep each array to 3-6 practical items.
- Be specific to the supplied resume and job description.
- Do not invent certifications, employers, degrees, or experience.
- If a category has no meaningful items, return an empty array.

Resume:
${resume}

Job Description:
${job}
`;
};

app.get("/", (req, res) => {
  res.send("AI Resume Analyzer (Gemini) Running");
});

app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

app.post("/analyze", upload.single("resumeFile"), async (req, res) => {
  try {
    let { resume, job } = req.body;

    if (!resume && req.file) {
      resume = await extractTextFromFile(req.file);
    }

    resume = typeof resume === "string" ? sanitizeText(resume) : resume;
    job = typeof job === "string" ? sanitizeText(job) : job;

    if (!resume || !job) {
      return res.status(400).json({ error: "Resume and job are required." });
    }

    const resumeError = validateText("Resume", resume, MAX_RESUME_CHARS);
    if (resumeError) {
      return res.status(400).json({ error: resumeError });
    }

    const jobError = validateText("Job description", job, MAX_JOB_CHARS);
    if (jobError) {
      return res.status(400).json({ error: jobError });
    }

    const prompt = buildPrompt(resume, job);
    const result = await model.generateContent(prompt);
    const response = await result.response;
    const text = response.text();

    let analysis;
    try {
      analysis = normalizeAnalysis(parseAIJson(text));
    } catch (parseError) {
      console.error("JSON parse error:", parseError.message);
      return res.status(500).json({ error: "Invalid response format from AI." });
    }

    res.json(analysis);
  } catch (error) {
    console.error("Analyze error:", error);
    const message = error?.message || "Something went wrong.";
    const status = message.includes("Unsupported file type") ? 400 : 500;
    res.status(status).json({ error: message });
  }
});

app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  if (error instanceof multer.MulterError) {
    const message = error.code === "LIMIT_FILE_SIZE" ? "Resume file must be 10MB or smaller." : "Invalid file upload.";
    return res.status(400).json({ error: message });
  }

  console.error("Unhandled error:", error);
  return res.status(500).json({ error: "Something went wrong." });
});

app.listen(port, () => {
  console.log(`Server running on port ${port}`);
});
