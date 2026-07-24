import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";

dotenv.config();
const apiKey = process.env.GOOGLE_API_KEY?.trim();
const port = Number(process.env.PORT) || 3000;
const publicDir = fileURLToPath(new URL("../dist", import.meta.url));
const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;
const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash";
const systemInstruction = `You are a strict programming assistant. Your only job is to help with coding, software engineering, databases, and system architecture. If the user asks about a topic outside coding, reply exactly: "I am a coding assistant, please ask about coding related topics." You may respond normally to basic greetings. Be concise, practical, and format code with Markdown.`;
const mimeTypes = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml" };

function sendJson(response, status, data) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(data));
}

async function readJson(request) {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 1_000_000) throw new Error("Request is too large");
  }
  return JSON.parse(body || "{}");
}

async function handleChat(request, response) {
  if (!ai) return sendJson(response, 503, { error: "GOOGLE_API_KEY is not configured." });
  try {
    const { messages = [] } = await readJson(request);
    const contents = messages.filter((item) => ["user", "model"].includes(item.role) && typeof item.text === "string").slice(-30).map((item) => ({ role: item.role, parts: [{ text: item.text.slice(0, 20_000) }] }));
    if (!contents.length || contents.at(-1).role !== "user") return sendJson(response, 400, { error: "A user message is required." });
    const result = await ai.models.generateContent({ model, contents, config: { systemInstruction } });
    sendJson(response, 200, { text: result.text || "I couldn't generate a response." });
  } catch (error) {
    console.error("Chat error:", error.message ?? error);
    const status = Number(error.status || error.code) || 500;
    const unavailable = [404, 429, 503].includes(status);
    sendJson(response, status >= 400 && status < 600 ? status : 500, {
      error: unavailable ? "The AI service is temporarily unavailable. Please try again in a moment." : "Something went wrong while generating the response. Please try again."
    });
  }
}

async function serveFile(request, response) {
  const requestPath = request.url === "/" ? "/index.html" : request.url.split("?")[0];
  const filePath = join(publicDir, requestPath.replace(/^\/+/, ""));
  try {
    const contents = await readFile(filePath);
    response.writeHead(200, { "Content-Type": mimeTypes[extname(filePath)] || "application/octet-stream" });
    response.end(contents);
  } catch {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Not found");
  }
}

const server = createServer(async (request, response) => {
  if (request.method === "POST" && request.url === "/api/chat") return handleChat(request, response);
  if (request.method === "GET") return serveFile(request, response);
  response.writeHead(405).end();
});

server.listen(port, () => {
  console.log(`Code chat is running at http://localhost:${port}`);
  if (!apiKey) console.warn("Add GOOGLE_API_KEY to .env before sending a message.");
  else console.log(`Using model: ${model}`);
});
