import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ChatPanel, type ChatMessage } from "@/components/ChatPanel";
import { useAuth } from "@/context/AuthContext";
import { useChatChannel } from "@/hooks/use-chat-channel";
import { api, getAvatarLabel, getTeamName } from "@/lib/api";
import { formatTimeIST } from "@/lib/datetime";

export const Route = createFileRoute("/_app/employee/team")({ component: TeamPage });

function TeamPage() {
  const { user, isReady } = useAuth();
  const teamsQuery = useQuery({
    queryKey: ["teams"],
    enabled: isReady && Boolean(user),
    queryFn: api.listTeams,
  });
  const projectsQuery = useQuery({
    queryKey: ["projects"],
    enabled: isReady && Boolean(user),
    queryFn: api.listProjects,
  });
  const directoryQuery = useQuery({
    queryKey: ["directory"],
    enabled: isReady && Boolean(user),
    queryFn: api.listDirectory,
  });

  const teams = teamsQuery.data?.items ?? [];
  const projects = projectsQuery.data?.items ?? [];
  const directory = directoryQuery.data ?? [];
  const [activeProjectId, setActiveProjectId] = useState("");
  const [activeMemberId, setActiveMemberId] = useState("");

  useEffect(() => {
    if ((!activeProjectId || !projects.some((project) => project.id === activeProjectId)) && projects[0]?.id) {
      setActiveProjectId(projects[0].id);
    }
  }, [activeProjectId, projects]);

  const members = useMemo(
    () => {
      if (!user?.team_id) {
        return [];
      }

      return directory.filter(
        (entry) =>
          entry.team_id === user.team_id &&
          entry.id !== user.id &&
          entry.is_active &&
          !entry.is_deleted,
      );
    },
    [directory, user?.id, user?.team_id],
  );
  const team = teams.find((entry) => entry.id === user?.team_id);
  const activeProject = projects.find((project) => project.id === activeProjectId);
  const activeMember = members.find((member) => member.id === activeMemberId);
  const projectChat = useChatChannel({ projectId: activeMember ? undefined : activeProjectId || undefined });
  const memberChat = useChatChannel({ receiverId: activeMember ? activeMember.id : undefined });
  const activeChat = activeMember ? memberChat : projectChat;

  const messages = useMemo<ChatMessage[]>(
    () =>
      activeChat.messages.map((message) => {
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
    [activeChat.messages, directory, user?.id],
  );

  return (
    <>
      <PageHeader title="My Team" description={team ? `You are part of ${team.name}. Open a project room or teammate chat from here.` : "No team assigned."} />
      <div className="grid gap-4 lg:grid-cols-[1fr_1.4fr]">
        <Card>
          <CardContent className="space-y-5 p-5">
            <div>
              <h3 className="text-sm font-semibold">Project rooms</h3>
              <div className="mt-3 space-y-2">
                {projects.length === 0 ? (
                  <div className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">
                    No projects are assigned to you yet.
                  </div>
                ) : (
                  projects.map((project) => (
                    <button
                      key={project.id}
                      onClick={() => {
                        setActiveMemberId("");
                        setActiveProjectId(project.id);
                      }}
                      className={`block w-full rounded-xl border px-3 py-3 text-left transition ${!activeMember && activeProjectId === project.id ? "border-primary bg-primary/5" : "border-border hover:bg-muted/40"}`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="font-medium">{project.name}</div>
                        <Badge variant="secondary">{project.member_ids.length} members</Badge>
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">{getTeamName(project.team_id, teams)}</div>
                    </button>
                  ))
                )}
              </div>
            </div>
            <div>
              <h3 className="text-sm font-semibold">Team members</h3>
              <div className="mt-3 space-y-2">
                {members.length === 0 ? (
                  <div className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">
                    {team ? "No teammates are assigned to your team yet." : "You are not assigned to any team yet."}
                  </div>
                ) : (
                  members.map((member) => (
                    <button
                      key={member.id}
                      onClick={() => {
                        setActiveProjectId("");
                        setActiveMemberId(member.id);
                      }}
                      className={`flex w-full items-center gap-3 rounded-xl border px-3 py-3 text-left transition ${activeMemberId === member.id ? "border-primary bg-primary/5" : "border-border hover:bg-muted/40"}`}
                    >
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                        {getAvatarLabel(member.name)}
                      </div>
                      <div className="font-medium">{member.name}</div>
                    </button>
                  ))
                )}
              </div>
            </div>
          </CardContent>
        </Card>
        {activeMember ? (
          <ChatPanel
            title={activeMember.name}
            messages={messages}
            onSend={activeChat.sendMessage}
            isSending={activeChat.isSending}
            emptyState="No messages yet."
          />
        ) : activeProject ? (
          <ChatPanel
            title={`# ${activeProject.name}`}
            subtitle={`${activeProject.member_ids.length} assigned members`}
            messages={messages}
            onSend={activeChat.sendMessage}
            isSending={activeChat.isSending}
            emptyState="No messages yet in this project room."
          />
        ) : (
          <Card>
            <CardContent className="flex h-[70vh] items-center justify-center p-6 text-center text-sm text-muted-foreground">
              {projects.length === 0 && members.length === 0
                ? "No project rooms or team members are available yet."
                : "Select a project room or team member to open chat."}
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
