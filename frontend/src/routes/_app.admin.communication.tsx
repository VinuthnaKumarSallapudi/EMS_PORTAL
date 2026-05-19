import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Megaphone, Plus } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ChatPanel, type ChatMessage } from "@/components/ChatPanel";
import { useAuth } from "@/context/AuthContext";
import { useChatChannel } from "@/hooks/use-chat-channel";
import { api, getAvatarLabel, getTeamName } from "@/lib/api";
import { formatDateIST, formatTimeIST } from "@/lib/datetime";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/admin/communication")({ component: CommsPage });

function toChatMessages(
  items: ReturnType<typeof useChatChannel>["messages"],
  directory: Awaited<ReturnType<typeof api.listDirectory>>,
  currentUserId?: string,
): ChatMessage[] {
  return items.map((message) => {
    const author = directory.find((entry) => entry.id === message.sender_id);
    return {
      id: message.id,
      author: author?.name ?? "Unknown",
      avatar: getAvatarLabel(author?.name ?? "Unknown"),
      text: message.message,
      time: formatTimeIST(message.created_at),
      mine: message.sender_id === currentUserId,
    };
  });
}

function CommsPage() {
  const { isReady, user } = useAuth();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: "", body: "" });
  const [activeProject, setActiveProject] = useState("");
  const [activeUser, setActiveUser] = useState("");

  const projectsQuery = useQuery({
    queryKey: ["projects"],
    enabled: isReady && user?.role === "admin",
    queryFn: api.listProjects,
  });
  const teamsQuery = useQuery({
    queryKey: ["teams"],
    enabled: isReady && user?.role === "admin",
    queryFn: api.listTeams,
  });
  const directoryQuery = useQuery({
    queryKey: ["directory"],
    enabled: isReady && user?.role === "admin",
    queryFn: api.listDirectory,
  });
  const announcementsQuery = useQuery({
    queryKey: ["announcements"],
    enabled: isReady && user?.role === "admin",
    queryFn: api.listAnnouncements,
  });

  const projects = projectsQuery.data?.items ?? [];
  const teams = teamsQuery.data?.items ?? [];
  const directory = directoryQuery.data ?? [];
  const announcements = announcementsQuery.data?.items ?? [];
  const contacts = directory.filter((entry) => entry.id !== user?.id);

  useEffect(() => {
    if ((!activeProject || !projects.some((project) => project.id === activeProject)) && projects[0]?.id) {
      setActiveProject(projects[0].id);
    }
  }, [activeProject, projects]);

  useEffect(() => {
    if ((!activeUser || !contacts.some((contact) => contact.id === activeUser)) && contacts[0]?.id) {
      setActiveUser(contacts[0].id);
    }
  }, [activeUser, contacts]);

  const activeProjectRecord = projects.find((project) => project.id === activeProject);
  const activeUserRecord = contacts.find((entry) => entry.id === activeUser);

  const projectChat = useChatChannel({ projectId: activeProject || undefined });
  const directChat = useChatChannel({ receiverId: activeUser || undefined });

  const postMutation = useMutation({
    mutationFn: () => api.createAnnouncement(form.title, form.body),
    onSuccess: () => {
      toast.success("Announcement posted");
      setForm({ title: "", body: "" });
      setOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["announcements"] });
      void queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  const projectMessages = useMemo(() => toChatMessages(projectChat.messages, directory, user?.id), [directory, projectChat.messages, user?.id]);
  const directMessages = useMemo(() => toChatMessages(directChat.messages, directory, user?.id), [directory, directChat.messages, user?.id]);

  return (
    <>
      <PageHeader title="Communication" description="Announcements, project rooms, and direct messages." />
      <Tabs defaultValue="announcements">
        <TabsList>
          <TabsTrigger value="announcements">Announcements</TabsTrigger>
          <TabsTrigger value="team">Project rooms</TabsTrigger>
          <TabsTrigger value="direct">Direct messages</TabsTrigger>
        </TabsList>

        <TabsContent value="announcements" className="space-y-4">
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="mr-2 h-4 w-4" />
                New announcement
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Post announcement</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label>Title</Label>
                  <Input value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label>Message</Label>
                  <Textarea rows={5} value={form.body} onChange={(event) => setForm({ ...form, body: event.target.value })} />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={() => (form.title && form.body ? postMutation.mutate() : toast.error("Title and body required"))}>
                  Post
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <div className="space-y-3">
            {announcements.map((announcement) => (
              <Card key={announcement.id}>
                <CardContent className="flex gap-4 p-5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Megaphone className="h-5 w-5" />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <h3 className="font-semibold">{announcement.title}</h3>
                      <span className="text-xs text-muted-foreground">{formatDateIST(announcement.created_at)}</span>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">{announcement.message}</p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="team">
          <div className="grid gap-4 md:grid-cols-[220px_1fr]">
            <Card className="p-2">
              {projects.length === 0 ? (
                <div className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">
                  Create a project and assign members to open a project room.
                </div>
              ) : (
                projects.map((project) => (
                  <button
                    key={project.id}
                    onClick={() => setActiveProject(project.id)}
                    className={`block w-full rounded-md px-3 py-2 text-left text-sm ${activeProject === project.id ? "bg-accent text-accent-foreground" : "hover:bg-muted"}`}
                  >
                    <div className="font-medium"># {project.name}</div>
                    <div className="text-xs text-muted-foreground">{project.member_ids.length} members</div>
                  </button>
                ))
              )}
            </Card>
            {activeProjectRecord ? (
              <ChatPanel
                title={`# ${activeProjectRecord.name}`}
                subtitle={`${activeProjectRecord.member_ids.length} assigned members${activeProjectRecord.team_id ? ` | ${getTeamName(activeProjectRecord.team_id, teams)}` : ""}`}
                messages={projectMessages}
                onSend={projectChat.sendMessage}
                isSending={projectChat.isSending}
                emptyState="Only project members can view and send messages here."
              />
            ) : (
              <Card>
                <CardContent className="flex h-[70vh] items-center justify-center p-6 text-center text-sm text-muted-foreground">
                  Select a project room to view the assigned members conversation.
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>

        <TabsContent value="direct">
          <div className="grid gap-4 md:grid-cols-[260px_1fr]">
            <Card className="max-h-[70vh] overflow-y-auto p-2">
              {contacts.map((entry) => (
                <button
                  key={entry.id}
                  onClick={() => setActiveUser(entry.id)}
                  className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-left ${activeUser === entry.id ? "bg-accent text-accent-foreground" : "hover:bg-muted"}`}
                >
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                    {getAvatarLabel(entry.name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{entry.name}</div>
                    <div className="truncate text-xs text-muted-foreground">
                      {entry.role} - {getTeamName(entry.team_id, teams)}
                    </div>
                  </div>
                </button>
              ))}
            </Card>
            {activeUserRecord ? (
              <ChatPanel
                title={activeUserRecord.name}
                subtitle={getTeamName(activeUserRecord.team_id, teams)}
                messages={directMessages}
                onSend={directChat.sendMessage}
                isSending={directChat.isSending}
              />
            ) : (
              <Card>
                <CardContent className="flex h-[70vh] items-center justify-center p-6 text-center text-sm text-muted-foreground">
                  Select a contact to start a direct conversation.
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </>
  );
}
