import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export interface ChatMessage {
  id: string;
  author: string;
  avatar: string;
  text: string;
  time: string;
  mine?: boolean;
}

export function ChatPanel({
  title,
  subtitle,
  messages,
  onSend,
  isSending = false,
  emptyState = "No messages yet.",
}: {
  title: string;
  subtitle?: string;
  messages: ChatMessage[];
  onSend: (text: string) => Promise<unknown> | unknown;
  isSending?: boolean;
  emptyState?: string;
}) {
  const [text, setText] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const send = async () => {
    const value = text.trim();
    if (!value) return;
    await onSend(value);
    setText("");
  };

  return (
    <div className="flex h-[70vh] flex-col rounded-lg border border-border bg-card">
      <div className="border-b border-border px-4 py-3">
        <div className="font-semibold">{title}</div>
        {subtitle && <div className="text-xs text-muted-foreground">{subtitle}</div>}
      </div>
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.length === 0 ? (
          <div className="rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            {emptyState}
          </div>
        ) : (
          messages.map((message) => (
            <div key={message.id} className={cn("flex items-end gap-2", message.mine && "flex-row-reverse")}>
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary">
                {message.avatar}
              </div>
              <div
                className={cn(
                  "max-w-[75%] rounded-2xl px-3.5 py-2 text-sm",
                  message.mine ? "rounded-br-sm bg-primary text-primary-foreground" : "rounded-bl-sm bg-muted",
                )}
              >
                {!message.mine && <div className="mb-0.5 text-[11px] font-medium opacity-70">{message.author}</div>}
                <div>{message.text}</div>
                <div className={cn("mt-1 text-[10px] opacity-60", message.mine && "text-right")}>{message.time}</div>
              </div>
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          await send();
        }}
        className="flex items-center gap-2 border-t border-border p-3"
      >
        <Input placeholder="Write a message..." value={text} onChange={(event) => setText(event.target.value)} disabled={isSending} />
        <Button type="submit" size="icon" disabled={isSending || !text.trim()}>
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </div>
  );
}
