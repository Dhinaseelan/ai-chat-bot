import { GoogleGenAI } from "@google/genai";
import * as readline from "readline/promises";
import dotenv from "dotenv";

// Load environment variables
dotenv.config();

const apiKey = process.env.GOOGLE_API_KEY?.trim();

if (!apiKey) {
  console.error(
    "Missing GOOGLE_API_KEY. Copy .env.example to .env and add your Gemini API key."
  );
  process.exit(1);
}

const ai = new GoogleGenAI({
  apiKey,
});

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

async function main() {
  try {
    const chat = ai.chats.create({
      model: "gemini-3.5-flash",
      config: {
        systemInstruction: `You are a strict programming assistant.
        Your ONLY job is to help with coding, software engineering, databases, and system architecture.
        
        CRITICAL RULE: If the user asks about ANY topic outside of coding (such as politics, news, history, sports, celebrities, or 'who is the CM of Tamil Nadu'), you must absolutely refuse to answer.
        Do not explain why, do not answer the question, and do not provide any clarification.
        Your entire response must ONLY be exactly: 'I am a coding assistant, please ask about coding related topics.'

        The only non-coding text you are allowed to respond to normally are basic greetings like 'hi' or 'hello'.`
      }
    });

    while (true) {
      const userMessage = await rl.question("You: ");

      if (userMessage.toLowerCase() === "exit") {
        rl.close();
        break;
      }

      const response = await chat.sendMessage({ message: userMessage });
      console.log(`\nGemini: ${response.text}\n`);
    }
  } catch (error) {
    console.error("Chat error:", error.message ?? error);
  } finally {
    rl.close();
  }
}

main().catch((error) => {
  console.error("Unexpected error:", error.message ?? error);
  rl.close();
  process.exitCode = 1;
});
