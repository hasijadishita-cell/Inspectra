import { useEffect, useRef, useState } from "react";
import { api, formatApiError, API, getAccessToken } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Sparkles, Send, Plus, MessageSquare, Trash2, Building2 } from "lucide-react";
import { toast } from "sonner";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const SUGGESTIONS = [
  "Summarise the current inspection in 3 bullet points.",
  "Draft a friendly email to the tenant about maintenance issues found.",
  "What should I check in a routine inspection of the bathroom?",
  "List common signs of water damage to look for.",
];

export default function AssistantPage() {
  const [sessions, setSessions] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [inspections, setInspections] = useState([]);
  const [inspectionId, setInspectionId] = useState("none");
  const [streaming, setStreaming] = useState(false);
  const scrollRef = useRef(null);
  const abortRef = useRef(null);

  const loadSessions = async () => {
    try {
      const [{ data: s }, { data: i }] = await Promise.all([
        api.get("/ai/chat/sessions"),
        api.get("/inspections"),
      ]);
      setSessions(s);
      setInspections(i);
    } catch (err) {
      toast.error(formatApiError(err));
    }
  };

  useEffect(() => {
    loadSessions();
  }, []);

  useEffect(() => {
    if (!activeId) {
      setMessages([]);
      return;
    }
    (async () => {
      try {
        const { data } = await api.get(`/ai/chat/sessions/${activeId}/messages`);
        setMessages(data);
      } catch (err) {
        toast.error(formatApiError(err));
      }
    })();
  }, [activeId]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, streaming]);

  const newChat = async () => {
    try {
      const { data } = await api.post("/ai/chat/sessions");
      setSessions((prev) => [data, ...prev]);
      setActiveId(data.id);
      setMessages([]);
    } catch (err) {
      toast.error(formatApiError(err));
    }
  };

  const deleteSession = async (id) => {
    try {
      await api.delete(`/ai/chat/sessions/${id}`);
      setSessions((prev) => prev.filter((s) => s.id !== id));
      if (activeId === id) setActiveId(null);
    } catch (err) {
      toast.error(formatApiError(err));
    }
  };

  const send = async (text) => {
    const msg = (text ?? input).trim();
    if (!msg || streaming) return;
    setInput("");
    setStreaming(true);
    const nowIso = new Date().toISOString();
    const localUser = { id: `u-${Date.now()}`, role: "user", content: msg, created_at: nowIso };
    const localAssistant = { id: `a-${Date.now()}`, role: "assistant", content: "", created_at: nowIso };
    setMessages((prev) => [...prev, localUser, localAssistant]);

    try {
      const controller = new AbortController();
      abortRef.current = controller;
      const accessToken = await getAccessToken();
      if (!accessToken) throw new Error("Your session has expired. Please sign in again.");
      const resp = await fetch(`${API}/ai/chat/send`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          session_id: activeId,
          message: msg,
          inspection_id: inspectionId !== "none" ? inspectionId : null,
        }),
        signal: controller.signal,
      });
      if (!resp.ok || !resp.body) {
        const txt = await resp.text().catch(() => "");
        throw new Error(txt || `HTTP ${resp.status}`);
      }
      const reader = resp.body.getReader();
      const decoder = new TextDecoder("utf-8");
      let buffer = "";
      let newSessionId = null;
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        // Parse SSE events by \n\n boundaries
        const parts = buffer.split("\n\n");
        buffer = parts.pop() || "";
        for (const part of parts) {
          const evLine = part.split("\n").find((l) => l.startsWith("event:"));
          const dataLine = part.split("\n").find((l) => l.startsWith("data:"));
          if (!evLine || !dataLine) continue;
          const evName = evLine.slice(6).trim();
          const dataRaw = dataLine.slice(5).trim().replace(/\\n/g, "\n");
          if (evName === "token") {
            setMessages((prev) => {
              const copy = [...prev];
              const last = copy[copy.length - 1];
              if (last && last.role === "assistant") {
                copy[copy.length - 1] = { ...last, content: (last.content || "") + dataRaw };
              }
              return copy;
            });
          } else if (evName === "done") {
            newSessionId = dataRaw;
          } else if (evName === "error") {
            toast.error(dataRaw);
          }
        }
      }
      if (newSessionId && !activeId) {
        setActiveId(newSessionId);
        // refresh session list
        loadSessions();
      } else {
        loadSessions();
      }
    } catch (err) {
      toast.error(err.message || "Chat failed");
    } finally {
      setStreaming(false);
      abortRef.current = null;
    }
  };

  const onKey = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  };

  return (
    <div className="space-y-6" data-testid="assistant-page">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <div className="text-xs uppercase tracking-[0.2em] font-bold text-slate-500 flex items-center gap-2">
            <Sparkles className="h-3.5 w-3.5" /> Inspector AI Assistant
          </div>
          <h1 className="mt-2 font-display text-3xl md:text-4xl font-semibold text-slate-900 tracking-tight">
            Ask Inspectra
          </h1>
          <p className="mt-2 text-slate-500 text-sm">
            Powered by Gemini 3 Flash. Draft notes, summarise reports, or ask any inspection question.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={inspectionId} onValueChange={setInspectionId}>
            <SelectTrigger className="w-64" data-testid="assistant-context-select">
              <SelectValue placeholder="Attach inspection context (optional)" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No inspection context</SelectItem>
              {inspections.map((i) => (
                <SelectItem key={i.id} value={i.id}>{i.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button onClick={newChat} data-testid="new-chat-button" className="bg-sky-600 hover:bg-sky-700 text-white">
            <Plus className="h-4 w-4 mr-2" /> New chat
          </Button>
        </div>
      </div>

      <div className="grid lg:grid-cols-[280px_1fr] gap-6">
        {/* Sessions list */}
        <aside className="bg-white rounded-xl border border-slate-200/70 card-shadow p-3 h-[70vh] overflow-y-auto">
          <div className="text-[10px] uppercase tracking-[0.2em] font-bold text-slate-500 px-2 py-2">Recent chats</div>
          {sessions.length === 0 && (
            <div className="p-4 text-xs text-slate-400 italic">No chats yet — start a new one.</div>
          )}
          {sessions.map((s) => (
            <div
              key={s.id}
              onClick={() => setActiveId(s.id)}
              data-testid={`chat-session-${s.id}`}
              className={`group flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer text-sm transition-colors ${
                activeId === s.id ? "bg-sky-50 text-sky-800" : "hover:bg-slate-50 text-slate-700"
              }`}
            >
              <MessageSquare className="h-4 w-4 flex-shrink-0" />
              <div className="flex-1 truncate">{s.title || "Chat"}</div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  deleteSession(s.id);
                }}
                className="opacity-0 group-hover:opacity-100 text-rose-600 hover:text-rose-800"
                data-testid={`delete-chat-${s.id}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </aside>

        {/* Chat window */}
        <section className="bg-white rounded-xl border border-slate-200/70 card-shadow flex flex-col h-[70vh]">
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-6 space-y-4">
            {messages.length === 0 && !streaming && (
              <div className="h-full flex flex-col items-center justify-center text-center">
                <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-sky-500 to-teal-600 grid place-items-center text-white">
                  <Sparkles className="h-7 w-7" />
                </div>
                <h3 className="mt-4 font-display text-xl font-medium text-slate-900">How can I help?</h3>
                <p className="mt-1 text-sm text-slate-500 max-w-md">
                  Ask a question or pick a suggestion below. Attach an inspection above to give me context.
                </p>
                <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-2 max-w-xl">
                  {SUGGESTIONS.map((s, i) => (
                    <button
                      key={i}
                      onClick={() => send(s)}
                      className="text-left px-4 py-3 rounded-lg border border-slate-200 hover:border-sky-400 hover:bg-sky-50 text-sm text-slate-700 transition-colors"
                      data-testid={`suggestion-${i}`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m) => (
              <div key={m.id} className={`flex gap-3 ${m.role === "user" ? "justify-end" : "justify-start"}`} data-testid={`chat-message-${m.role}`}>
                {m.role === "assistant" && (
                  <div className="h-8 w-8 rounded-lg bg-gradient-to-br from-sky-500 to-teal-600 grid place-items-center text-white flex-shrink-0">
                    <Sparkles className="h-4 w-4" />
                  </div>
                )}
                <div className={`max-w-[75%] rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap leading-relaxed ${
                  m.role === "user"
                    ? "bg-sky-600 text-white rounded-br-sm"
                    : "bg-slate-50 text-slate-900 border border-slate-200 rounded-bl-sm"
                }`}>
                  {m.content || (streaming && m.role === "assistant" ? <span className="text-slate-400">…</span> : "")}
                </div>
                {m.role === "user" && (
                  <div className="h-8 w-8 rounded-lg bg-slate-200 grid place-items-center text-slate-700 font-semibold text-xs flex-shrink-0">
                    You
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="border-t border-slate-100 p-4">
            <div className="flex items-end gap-2">
              <Textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={onKey}
                placeholder="Ask anything… (Enter to send, Shift+Enter for newline)"
                rows={2}
                disabled={streaming}
                data-testid="chat-input"
                className="resize-none"
              />
              <Button
                onClick={() => send()}
                disabled={streaming || !input.trim()}
                className="h-11 bg-sky-600 hover:bg-sky-700 text-white"
                data-testid="chat-send-button"
              >
                <Send className="h-4 w-4" />
              </Button>
            </div>
            <div className="mt-2 text-[10px] text-slate-400 flex items-center gap-1.5">
              <Building2 className="h-3 w-3" />
              {inspectionId !== "none"
                ? "Context: " + (inspections.find((i) => i.id === inspectionId)?.name || "attached")
                : "No inspection context attached. Assistant guidance is general and not legal advice."}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
