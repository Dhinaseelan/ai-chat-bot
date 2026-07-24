import { useEffect, useRef, useState } from "react";

const STORAGE_KEY = "code-studio-chats";
const suggestions = [
  ["Plan an API", "Help me plan a clean REST API for a task manager"],
  ["Review a project", "Review this JavaScript project structure and suggest improvements"],
  ["Explain a concept", "Explain async/await in JavaScript with a practical example"],
  ["Debug an issue", "Help me debug an error step by step"]
];

function loadChats() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); }
  catch { return []; }
}

function Message({ message }) {
  const [copied, setCopied] = useState(false);
  async function copyMessage() {
    await navigator.clipboard.writeText(message.text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  }
  const parts = message.text.split(/(```[\s\S]*?```|`[^`]+`)/g);
  return <article className={`message ${message.role === "user" ? "user" : "assistant"}`}>
    <div className="avatar">{message.role === "user" ? "Y" : "C"}</div>
    <div className="message-body">
      <div className="message-heading"><div className="message-label">{message.role === "user" ? "You" : "Code Studio"}</div><button className="copy-message" onClick={copyMessage}>{copied ? "Copied" : "Copy"}</button></div>
      <div className="message-content">{parts.map((part, index) => {
        if (part.startsWith("```")) return <pre key={index}><code>{part.replace(/^```\w*\n?/, "").replace(/```$/, "")}</code></pre>;
        if (part.startsWith("`") && part.endsWith("`")) return <code key={index}>{part.slice(1, -1)}</code>;
        return part;
      })}</div>
    </div>
  </article>;
}

export default function App() {
  const [chats, setChats] = useState(loadChats);
  const [activeId, setActiveId] = useState(null);
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const activeChat = chats.find((chat) => chat.id === activeId);

  useEffect(() => localStorage.setItem(STORAGE_KEY, JSON.stringify(chats.slice(0, 20))), [chats]);
  useEffect(() => { if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight; }, [activeChat?.messages, busy]);
  useEffect(() => {
    const shortcut = (event) => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); newChat(); } };
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  });

  function newChat() { setActiveId(null); setPrompt(""); setMenuOpen(false); setTimeout(() => inputRef.current?.focus(), 0); }
  function clearChat() { if (activeId) setChats((items) => items.filter((chat) => chat.id !== activeId)); newChat(); }
  function deleteChat(event, id) { event.stopPropagation(); setChats((items) => items.filter((chat) => chat.id !== id)); if (activeId === id) setActiveId(null); }

  async function sendMessage(rawText) {
    const text = rawText.trim();
    if (!text || busy) return;
    setBusy(true); setPrompt("");
    let chat = activeChat;
    if (!chat) {
      chat = { id: crypto.randomUUID(), title: text.slice(0, 38), messages: [] };
      setActiveId(chat.id);
    }
    const id = chat.id;
    const messages = [...chat.messages, { role: "user", text }];
    setChats((items) => activeChat ? items.map((item) => item.id === id ? { ...item, messages } : item) : [{ ...chat, messages }, ...items]);
    try {
      const response = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Request failed");
      setChats((items) => items.map((item) => item.id === id ? { ...item, messages: [...messages, { role: "model", text: data.text }] } : item));
    } catch (error) {
      setChats((items) => items.map((item) => item.id === id ? { ...item, messages: [...messages, { role: "model", text: `I couldn't connect to the assistant. ${error.message}` }] } : item));
    } finally { setBusy(false); setTimeout(() => inputRef.current?.focus(), 0); }
  }

  function submit(event) { event.preventDefault(); sendMessage(prompt); }
  function keyDown(event) { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); sendMessage(prompt); } }

  return <>
    <div className="app-shell">
      <aside className={`sidebar ${menuOpen ? "open" : ""}`}>
        <div className="brand"><span className="brand-mark">C</span><span className="brand-copy">Code Studio<small>AI workspace</small></span></div>
        <button className="new-chat" onClick={newChat}><span>＋</span> New chat <kbd>Ctrl K</kbd></button>
        <div className="section-label">Recent</div>
        <nav className="history" aria-label="Recent conversations">{chats.length === 0 && <p className="history-empty">Your conversations will appear here.</p>}{chats.map((chat) => <div className="history-row" key={chat.id}><button className={chat.id === activeId ? "active" : ""} onClick={() => { setActiveId(chat.id); setMenuOpen(false); }}>{chat.title}</button><button className="delete-chat" onClick={(event) => deleteChat(event, chat.id)} title="Delete chat">×</button></div>)}</nav>
        <div className="sidebar-footer"><div className="status"><span className="status-dot"/><span><strong>Gemini 3.5 Flash</strong><small>Connected and ready</small></span></div></div>
      </aside>
      <main className="workspace">
        <header className="topbar"><button className="icon-button menu-button" onClick={() => setMenuOpen(true)} aria-label="Toggle menu">☰</button><div className="chat-title"><strong>{activeChat?.title || "New coding session"}</strong><span>Private workspace</span></div><div className="model-pill"><span/> Gemini 3.5 Flash</div><button className="icon-button" onClick={clearChat} title="Clear conversation">↻</button></header>
        <section className="conversation" ref={scrollRef} aria-live="polite">
          {!activeChat?.messages.length && <div className="welcome"><div className="orb"><span>⌘</span></div><p className="eyebrow">YOUR CODING ASSISTANT</p><h1>Build something <em>remarkable.</em></h1><p className="intro">Think through architecture, untangle bugs, and ship cleaner code with a focused AI pair programmer.</p><div className="suggestions">{suggestions.map(([label, value], index) => <button key={label} onClick={() => sendMessage(value)}><small>0{index + 1}</small>{label} <span>→</span></button>)}</div></div>}
          <div className="messages">{activeChat?.messages.map((message, index) => <Message key={index} message={message}/>)}{busy && <article className="message assistant"><div className="avatar">C</div><div className="message-body"><div className="message-label">Code Studio</div><div className="typing"><i/><i/><i/></div></div></article>}</div>
        </section>
        <footer className="composer-wrap"><form className="composer" onSubmit={submit}><textarea ref={inputRef} value={prompt} onChange={(e) => setPrompt(e.target.value)} onKeyDown={keyDown} rows="1" placeholder="Ask about code, architecture, or debugging…" aria-label="Message"/><div className="composer-bottom"><span className="hint"><kbd>Shift</kbd> + <kbd>Enter</kbd> for new line</span><button className="send-button" disabled={busy || !prompt.trim()} type="submit">↑</button></div></form><p className="disclaimer">AI can make mistakes. Review generated code before using it.</p></footer>
      </main>
    </div>
    <div className={`overlay ${menuOpen ? "show" : ""}`} onClick={() => setMenuOpen(false)}/>
  </>;
}
