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

app.use(cors({ origin: corsOrigin }));
app.use(express.json({ limit: "50mb" }));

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

Analyze the resume against the job description and respond with STRICT JSON only.
Do not include markdown, code fences, or any explanatory text.
Return exactly one JSON object with keys: matchScore (number 0-100), missingSkills (array of strings), suggestions (array of strings).

Resume:
${resume}

Job Description:
${job}
`;
};

app.get("/", (req, res) => {
  res.send("AI Resume Analyzer (Gemini) Running ??");
});

app.post("/analyze", upload.single("resumeFile"), async (req, res) => {
  try {
    let { resume, job } = req.body;

    if (!resume && req.file) {
      resume = await extractTextFromFile(req.file);
    }

    if (!resume || !job) {
      return res.status(400).json({ error: "Resume and job are required." });
    }

    if (typeof resume !== "string" || typeof job !== "string") {
      return res.status(400).json({ error: "Invalid input format." });
    }

    if (resume.length > 120000 || job.length > 50000) {
      return res.status(400).json({ error: "Resume or job description is too long." });
    }

    const prompt = buildPrompt(resume, job);
    const result = await model.generateContent(prompt);
    const response = await result.response;
    const text = response.text();

    let analysis;
    try {
      analysis = parseAIJson(text);
    } catch (parseError) {
      console.error("JSON parse error:", parseError.message);
      return res.status(500).json({ error: "Invalid response format from AI." });
    }

    if (
      typeof analysis.matchScore !== "number" ||
      !Array.isArray(analysis.missingSkills) ||
      !Array.isArray(analysis.suggestions)
    ) {
      return res.status(500).json({ error: "AI response is missing required fields." });
    }

    res.json(analysis);
  } catch (error) {
    console.error("Analyze error:", error);
    const message = error?.message || "Something went wrong.";
    const status = message.includes("Unsupported file type") ? 400 : 500;
    res.status(status).json({ error: message });
  }
});

app.listen(port, () => {
  console.log(`Server running on port ${port}`);
});
