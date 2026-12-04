// A stand-in for the Anthropic Messages API used only by the end-to-end tests,
// so NotesBuddy can be exercised without a real API key or network access.
// The Next.js server is started with ANTHROPIC_BASE_URL pointing here.
import { createServer } from "node:http"

const PORT = Number(process.env.FAKE_ANTHROPIC_PORT ?? 4010)

const RESULT = {
  summary: "FAKE-AI summary: the team planned the crash-reporting work.",
  decisions: ["Ship symbols for release branches before the beta."],
  actions: [
    {
      title: "Add release branches to the symbols job",
      details: "Priya offered to do it this week.",
      owner_name: "Priya Nair",
      role: "Business Analyst",
      due_date: "2030-01-10",
      milestone: "Crash reporting in place",
      priority: "high",
    },
    {
      title: "Book a crash triage session",
      details: "",
      owner_name: "Someone Unknown",
      role: "QA/Tester",
      due_date: null,
      milestone: null,
      priority: "low",
    },
    {
      title: "Add a crash counter endpoint",
      details: "Feeds the leadership dashboard.",
      owner_name: null,
      role: "Backend Developer",
      due_date: null,
      milestone: "Crash reporting in place",
      priority: "medium",
    },
  ],
}

createServer((req, res) => {
  if (req.method === "GET") {
    res.writeHead(200, { "content-type": "text/plain" })
    return res.end("ok")
  }
  let body = ""
  req.on("data", (c) => (body += c))
  req.on("end", () => {
    const json = JSON.parse(body || "{}")
    const prompt = JSON.stringify(json.messages ?? [])
    if (prompt.includes("NOTESBUDDY_TEST_ERROR")) {
      res.writeHead(400, { "content-type": "application/json" })
      return res.end(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: "test failure" } }))
    }
    res.writeHead(200, { "content-type": "application/json" })
    res.end(
      JSON.stringify({
        id: "msg_fake",
        type: "message",
        role: "assistant",
        model: json.model,
        content: [{ type: "text", text: JSON.stringify(RESULT) }],
        stop_reason: "end_turn",
        stop_sequence: null,
        usage: { input_tokens: 10, output_tokens: 10 },
      })
    )
  })
}).listen(PORT, "127.0.0.1", () => console.log(`fake Anthropic API on ${PORT}`))
