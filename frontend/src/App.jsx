import { useMemo, useState } from "react";
import axios from "axios";

const ALLOWED_FILE_TYPES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/msword"
];

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3000";
const MAX_RESUME_CHARS = 120000;
const MAX_JOB_CHARS = 50000;

const scoreTone = (score = 0) => {
  if (score >= 80) {
    return {
      label: "Strong match",
      bar: "bg-emerald-500",
      badge: "bg-emerald-50 text-emerald-700 ring-emerald-200",
      text: "text-emerald-700"
    };
  }

  if (score >= 60) {
    return {
      label: "Good match",
      bar: "bg-amber-500",
      badge: "bg-amber-50 text-amber-700 ring-amber-200",
      text: "text-amber-700"
    };
  }

  return {
    label: "Needs work",
    bar: "bg-rose-500",
    badge: "bg-rose-50 text-rose-700 ring-rose-200",
    text: "text-rose-700"
  };
};

const CharacterCount = ({ value, max }) => {
  const current = value.trim().length;
  const isOverLimit = current > max;

  return (
    <span className={isOverLimit ? "font-medium text-rose-600" : "text-slate-500"}>
      {current.toLocaleString()} / {max.toLocaleString()}
    </span>
  );
};

function App() {
  const [resumeText, setResumeText] = useState("");
  const [jobText, setJobText] = useState("");
  const [resumeFile, setResumeFile] = useState(null);
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const resumeLength = resumeText.trim().length;
  const jobLength = jobText.trim().length;
  const hasResume = Boolean(resumeLength || resumeFile);
  const hasJob = Boolean(jobLength);
  const isOverLimit = resumeLength > MAX_RESUME_CHARS || jobLength > MAX_JOB_CHARS;
  const canAnalyze = hasResume && hasJob && !loading && !isOverLimit;
  const score = Math.min(100, Math.max(0, Number(results?.matchScore || 0)));
  const tone = useMemo(() => scoreTone(score), [score]);

  const handleFileChange = (event) => {
    setError("");
    const file = event.target.files?.[0] || null;

    if (!file) {
      setResumeFile(null);
      return;
    }

    if (!ALLOWED_FILE_TYPES.includes(file.type) && !/\.(pdf|docx|doc)$/i.test(file.name)) {
      setError("Please upload a PDF or Word document.");
      setResumeFile(null);
      event.target.value = "";
      return;
    }

    setResumeFile(file);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setResults(null);

    if (!hasResume || !hasJob) {
      setError("Add a resume and a job description before analyzing.");
      return;
    }

    if (isOverLimit) {
      setError("Resume or job description is too long. Please shorten the text and try again.");
      return;
    }

    setLoading(true);
    try {
      const formData = new FormData();

      if (resumeFile) {
        formData.append("resumeFile", resumeFile);
      } else {
        formData.append("resume", resumeText.trim());
      }

      formData.append("job", jobText.trim());

      const response = await axios.post(`${API_URL}/analyze`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
        timeout: 60000
      });

      setResults(response.data);
    } catch (err) {
      const message = err?.response?.data?.error || err.message || "Analysis failed. Please try again.";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#f6f7fb] text-slate-950">
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 lg:flex-row lg:items-end lg:justify-between lg:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-cyan-700">AI Resume Analyzer</p>
            <h1 className="mt-3 max-w-3xl text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
              Compare a resume to a role and get focused improvement advice.
            </h1>
          </div>
          <div className="grid grid-cols-3 gap-3 text-center sm:min-w-[360px]">
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-3">
              <p className="text-lg font-semibold text-slate-950">PDF</p>
              <p className="text-xs text-slate-500">Upload</p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-3">
              <p className="text-lg font-semibold text-slate-950">DOCX</p>
              <p className="text-xs text-slate-500">Upload</p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-3">
              <p className="text-lg font-semibold text-slate-950">JSON</p>
              <p className="text-xs text-slate-500">AI result</p>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:px-8">
        <form className="space-y-6" onSubmit={handleSubmit}>
          <div className="grid gap-6 xl:grid-cols-2">
            <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <label htmlFor="resume" className="text-sm font-semibold text-slate-900">
                    Resume
                  </label>
                  <p className="mt-1 text-sm text-slate-500">Paste text or upload a PDF/DOCX file.</p>
                </div>
                <CharacterCount value={resumeText} max={MAX_RESUME_CHARS} />
              </div>

              <textarea
                id="resume"
                value={resumeText}
                onChange={(event) => setResumeText(event.target.value)}
                rows="14"
                placeholder="Paste resume text here..."
                className="mt-4 min-h-[320px] w-full resize-y rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-900 outline-none transition focus:border-cyan-500 focus:bg-white focus:ring-4 focus:ring-cyan-100"
              />

              <label className="mt-4 flex cursor-pointer items-center justify-between gap-4 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-sm transition hover:border-cyan-400 hover:bg-cyan-50">
                <span className="min-w-0">
                  <span className="block font-medium text-slate-800">
                    {resumeFile ? resumeFile.name : "Upload resume file"}
                  </span>
                  <span className="mt-1 block text-xs text-slate-500">PDF, DOC, or DOCX up to 10MB</span>
                </span>
                <span className="shrink-0 rounded-md bg-white px-3 py-2 text-xs font-semibold text-slate-700 ring-1 ring-slate-200">
                  Browse
                </span>
                <input type="file" accept=".pdf,.doc,.docx" className="hidden" onChange={handleFileChange} />
              </label>
            </div>

            <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <label htmlFor="job" className="text-sm font-semibold text-slate-900">
                    Job description
                  </label>
                  <p className="mt-1 text-sm text-slate-500">Paste the target role requirements.</p>
                </div>
                <CharacterCount value={jobText} max={MAX_JOB_CHARS} />
              </div>

              <textarea
                id="job"
                value={jobText}
                onChange={(event) => setJobText(event.target.value)}
                rows="19"
                placeholder="Paste job description here..."
                className="mt-4 min-h-[418px] w-full resize-y rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-900 outline-none transition focus:border-cyan-500 focus:bg-white focus:ring-4 focus:ring-cyan-100"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
              {error}
            </div>
          )}

          <div className="flex flex-col gap-4 rounded-lg border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-slate-500">
              {resumeFile ? "Uploaded file will be analyzed instead of pasted resume text." : "Pasted resume text will be analyzed."}
            </p>
            <button
              type="submit"
              disabled={!canAnalyze}
              className="inline-flex min-h-11 items-center justify-center rounded-lg bg-slate-950 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
            >
              {loading ? (
                <>
                  <span className="mr-2 h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  Analyzing
                </>
              ) : (
                "Analyze resume"
              )}
            </button>
          </div>
        </form>

        <aside className="space-y-6">
          <div className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-slate-900">Analysis result</p>
                <p className="mt-1 text-sm text-slate-500">Score, skill gaps, and next steps.</p>
              </div>
              <span className="rounded-md bg-cyan-50 px-3 py-1 text-xs font-semibold text-cyan-700 ring-1 ring-cyan-100">
                Gemini
              </span>
            </div>

            {results ? (
              <div className="mt-6 space-y-5">
                <div>
                  <div className="flex items-end justify-between">
                    <div>
                      <p className="text-sm font-medium text-slate-500">Match score</p>
                      <p className={`mt-1 text-5xl font-semibold tracking-tight ${tone.text}`}>{score}%</p>
                    </div>
                    <span className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 ${tone.badge}`}>{tone.label}</span>
                  </div>
                  <div className="mt-4 h-3 overflow-hidden rounded-full bg-slate-100">
                    <div className={`h-full rounded-full ${tone.bar}`} style={{ width: `${score}%` }} />
                  </div>
                </div>

                {results.summary && (
                  <div className="rounded-lg bg-slate-50 p-4">
                    <p className="text-sm font-semibold text-slate-900">Summary</p>
                    <p className="mt-2 text-sm leading-6 text-slate-600">{results.summary}</p>
                  </div>
                )}

                <ResultList title="Strengths" items={results.strengths} empty="No strengths returned." />
                <ResultList title="Missing skills" items={results.missingSkills} type="badge" empty="No critical skill gaps found." />
                <ResultList title="Keyword gaps" items={results.keywordGaps} type="badge" empty="No keyword gaps returned." />
                <ResultList title="Suggestions" items={results.suggestions} empty="No additional suggestions returned." />
              </div>
            ) : (
              <div className="mt-6 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-5">
                <p className="text-sm font-semibold text-slate-800">Ready for analysis</p>
                <p className="mt-2 text-sm leading-6 text-slate-500">
                  Add resume content and a job description, then run the analyzer to see the score and recommendations here.
                </p>
              </div>
            )}
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-950 p-5 text-white shadow-sm">
            <p className="text-sm font-semibold">What this checks</p>
            <div className="mt-4 space-y-3 text-sm text-slate-300">
              <p>Role alignment and keyword coverage</p>
              <p>Missing skills and experience signals</p>
              <p>Specific resume improvement actions</p>
            </div>
          </div>
        </aside>
      </section>
    </main>
  );
}

function ResultList({ title, items = [], type = "list", empty }) {
  return (
    <div>
      <p className="text-sm font-semibold text-slate-900">{title}</p>
      {items.length ? (
        type === "badge" ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {items.map((item, index) => (
              <span key={`${item}-${index}`} className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700">
                {item}
              </span>
            ))}
          </div>
        ) : (
          <ol className="mt-3 space-y-3">
            {items.map((item, index) => (
              <li key={`${item}-${index}`} className="rounded-lg border border-slate-200 bg-white p-3 text-sm leading-6 text-slate-700">
                <span className="mr-2 font-semibold text-cyan-700">{index + 1}.</span>
                {item}
              </li>
            ))}
          </ol>
        )
      ) : (
        <p className="mt-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-500">{empty}</p>
      )}
    </div>
  );
}

export default App;
