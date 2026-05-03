import { useState } from "react";
import axios from "axios";

const ALLOWED_FILE_TYPES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/msword"
];

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:3000";

function App() {
  const [resumeText, setResumeText] = useState("");
  const [jobText, setJobText] = useState("");
  const [resumeFile, setResumeFile] = useState(null);
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const canAnalyze = (resumeText.trim() || resumeFile) && jobText.trim();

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
      return;
    }

    setResumeFile(file);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setResults(null);

    if (!canAnalyze) {
      setError("Paste a resume or upload a file, and add a job description.");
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
        headers: { "Content-Type": "multipart/form-data" }
      });

      setResults(response.data);
    } catch (err) {
      const message = err?.response?.data?.error || err.message || "Analysis failed.";
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="mb-10 rounded-3xl border border-slate-200 bg-white p-8 shadow-sm sm:p-10">
          <div className="mb-6">
            <p className="text-sm uppercase tracking-[0.3em] text-slate-400">AI Resume Analyzer</p>
            <h1 className="mt-3 text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">
              Analyze resumes with Gemini AI
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-7 text-slate-600">
              Paste or upload a resume, add the job description, and get a match score, missing skills, and suggestions.
            </p>
          </div>

          <form className="space-y-6" onSubmit={handleSubmit}>
            <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
              <div className="space-y-3">
                <label htmlFor="resume" className="font-medium text-slate-800">
                  Resume text
                </label>
                <textarea
                  id="resume"
                  value={resumeText}
                  onChange={(event) => setResumeText(event.target.value)}
                  rows="10"
                  placeholder="Paste your resume here..."
                  className="w-full rounded-3xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 shadow-sm focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200"
                />
                <p className="text-sm text-slate-500">
                  Or upload a PDF / DOCX resume. Uploaded file will be used instead of pasted text.
                </p>
                <label className="flex cursor-pointer items-center justify-between rounded-3xl border border-dashed border-slate-300 bg-slate-100 px-4 py-3 text-slate-700 transition hover:border-slate-400 hover:bg-slate-50">
                  <span>{resumeFile ? resumeFile.name : "Upload a file"}</span>
                  <input type="file" accept=".pdf,.doc,.docx" className="hidden" onChange={handleFileChange} />
                </label>
              </div>

              <div className="space-y-3">
                <label htmlFor="job" className="font-medium text-slate-800">
                  Job description
                </label>
                <textarea
                  id="job"
                  value={jobText}
                  onChange={(event) => setJobText(event.target.value)}
                  rows="18"
                  placeholder="Paste the job description here..."
                  className="w-full rounded-3xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-900 shadow-sm focus:border-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-200"
                />
              </div>
            </div>

            {error && (
              <div className="rounded-3xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </div>
            )}

            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-sm text-slate-500">
                {resumeFile ? "Resume file selected." : "Resume text will be used for analysis."}
              </div>
              <button
                type="submit"
                disabled={!canAnalyze || loading}
                className="inline-flex items-center justify-center rounded-full bg-slate-900 px-6 py-3 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-400"
              >
                {loading ? (
                  <>
                    <span className="mr-2 inline-block h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    Analyzing...
                  </>
                ) : (
                  "Analyze Resume"
                )}
              </button>
            </div>
          </form>
        </div>

        {results && (
          <div className="space-y-6">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-slate-500">Match Score</p>
                  <p className="mt-2 text-4xl font-semibold text-slate-900">{results.matchScore}</p>
                </div>
                <div className="rounded-full bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700">
                  {results.matchScore >= 80 ? "Excellent" : results.matchScore >= 60 ? "Good" : "Needs improvement"}
                </div>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-xl font-semibold text-slate-900">Missing Skills</h2>
                <p className="mt-2 text-sm text-slate-500">Skills the resume should highlight for this role.</p>
                <ul className="mt-4 space-y-3">
                  {results.missingSkills.length ? (
                    results.missingSkills.map((skill, index) => (
                      <li key={index} className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-800">
                        {skill}
                      </li>
                    ))
                  ) : (
                    <li className="text-sm text-slate-500">No missing skills detected.</li>
                  )}
                </ul>
              </div>

              <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-xl font-semibold text-slate-900">Suggestions</h2>
                <p className="mt-2 text-sm text-slate-500">AI-powered recommendations to improve the resume for this job.</p>
                <ul className="mt-4 space-y-3">
                  {results.suggestions.length ? (
                    results.suggestions.map((suggestion, index) => (
                      <li key={index} className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-slate-800">
                        {suggestion}
                      </li>
                    ))
                  ) : (
                    <li className="text-sm text-slate-500">No additional suggestions available.</li>
                  )}
                </ul>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
