import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/card";
import { ChatPanel, type ChatMessage } from "@/components/ChatPanel";
import { useAuth } from "@/context/AuthContext";
import { useChatChannel } from "@/hooks/use-chat-channel";
import { api, getAvatarLabel } from "@/lib/api";
import { formatTimeIST } from "@/lib/datetime";

export const Route = createFileRoute("/_app/employee/chat")({ component: EmployeeChat });

function EmployeeChat() {
  const { user, isReady } = useAuth();
  const directoryQuery = useQuery({
    queryKey: ["directory"],
    enabled: isReady && Boolean(user),
    queryFn: api.listDirectory,
  });

  const directory = directoryQuery.data ?? [];
  const contacts = useMemo(
    () => directory.filter((entry) => entry.id !== user?.id && entry.is_active && !entry.is_deleted),
    [directory, user?.id],
  );
  const [activeId, setActiveId] = useState("");

  useEffect(() => {
    if ((!activeId || !contacts.some((contact) => contact.id === activeId)) && contacts[0]?.id) {
      setActiveId(contacts[0].id);
    }
  }, [activeId, contacts]);

  const active = contacts.find((contact) => contact.id === activeId);
  const chat = useChatChannel({ receiverId: activeId || undefined });

  const messages = useMemo<ChatMessage[]>(
    () =>
      chat.messages.map((message) => {
        const author = directory.find((entry) => entry.id === message.sender_id);
        return {
          id: message.id,
          author: author?.name ?? "Unknown",
          avatar: getAvatarLabel(author?.name ?? "Unknown"),
          text: message.message,
          time: formatTimeIST(message.created_at),
          mine: message.sender_id === user?.id,
        };
      }),
    [chat.messages, directory, user?.id],
  );

  return (
    <>
      <PageHeader title="Chat" description="Direct messages with employees and admins." />
      <div className="grid gap-4 md:grid-cols-[260px_1fr]">
        <Card className="max-h-[70vh] overflow-y-auto p-2">
          {contacts.map((contact) => (
            <button
              key={contact.id}
              onClick={() => setActiveId(contact.id)}
              className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-left transition ${activeId === contact.id ? "bg-accent text-accent-foreground" : "hover:bg-muted"}`}
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                {getAvatarLabel(contact.name)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{contact.name}</div>
              </div>
            </button>
          ))}
        </Card>
        {active && (
          <ChatPanel
            title={active.name}
            messages={messages}
            onSend={chat.sendMessage}
            isSending={chat.isSending}
          />
        )}
      </div>
    </>
  );
}
