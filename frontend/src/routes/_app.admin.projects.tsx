import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Pencil, Plus, Search } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAuth } from "@/context/AuthContext";
import { api, getStatusLabel, getTeamName, type ProjectStatus } from "@/lib/api";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/admin/projects")({ component: ProjectsAdmin });

const statusColors: Record<ProjectStatus, string> = {
  ongoing: "bg-primary/15 text-primary",
  completed: "bg-success/20 text-success",
};

function ProjectsAdmin() {
  const { isReady, user } = useAuth();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "",
    description: "",
    teamId: "__none__",
    progress: 0,
    status: "ongoing" as ProjectStatus,
  });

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
  const projects = projectsQuery.data?.items ?? [];
  const teams = teamsQuery.data?.items ?? [];

  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();
    return projects.filter((project) => {
      const matchesFilter = filter === "all" || project.status === filter;
      const matchesSearch =
        !search ||
        project.name.toLowerCase().includes(search) ||
        (project.description ?? "").toLowerCase().includes(search);
      return matchesFilter && matchesSearch;
    });
  }, [filter, projects, query]);

  const createMutation = useMutation({
    mutationFn: () =>
      api.createProject({
        name: form.name,
        description: form.description,
        team_id: form.teamId === "__none__" ? null : form.teamId,
        progress: form.progress,
        status: form.status,
      }),
    onSuccess: () => {
      toast.success("Project created");
      setOpen(false);
      resetForm();
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: () =>
      api.updateProject(editingId!, {
        name: form.name,
        description: form.description,
        team_id: form.teamId === "__none__" ? null : form.teamId,
        progress: form.progress,
        status: form.status,
      }),
    onSuccess: () => {
      toast.success("Project updated");
      setOpen(false);
      resetForm();
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
  });

  const resetForm = () => {
    setEditingId(null);
    setForm({ name: "", description: "", teamId: "__none__", progress: 0, status: "ongoing" });
  };

  const openCreate = () => {
    resetForm();
    setOpen(true);
  };

  const openEdit = (projectId: string) => {
    const project = projects.find((item) => item.id === projectId);
    if (!project) return;
    setEditingId(project.id);
    setForm({
      name: project.name,
      description: project.description ?? "",
      teamId: project.team_id ?? "__none__",
      progress: project.progress,
      status: project.status,
    });
    setOpen(true);
  };

  const save = () => {
    if (!form.name.trim()) {
      toast.error("Project name is required");
      return;
    }
    if (editingId) {
      updateMutation.mutate();
      return;
    }
    createMutation.mutate();
  };

  return (
    <>
      <PageHeader
        title="Projects"
        description="Create projects and assign a team to each one."
        actions={
          <Dialog
            open={open}
            onOpenChange={(nextOpen) => {
              setOpen(nextOpen);
              if (!nextOpen) resetForm();
            }}
          >
            <DialogTrigger asChild>
              <Button onClick={openCreate}>
                <Plus className="mr-2 h-4 w-4" />
                New project
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{editingId ? "Edit project" : "Create project"}</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <Label>Name</Label>
                  <Input value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} />
                </div>
                <div className="space-y-1.5">
                  <Label>Description</Label>
                  <Textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Team</Label>
                    <Select
                      value={form.teamId}
                      onValueChange={(value) => setForm((current) => ({ ...current, teamId: value }))}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__">Unassigned</SelectItem>
                        {teams.map((team) => (
                          <SelectItem key={team.id} value={team.id}>
                            {team.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Status</Label>
                    <Select value={form.status} onValueChange={(value) => setForm({ ...form, status: value as ProjectStatus })}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ongoing">Ongoing</SelectItem>
                        <SelectItem value="completed">Completed</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label>Progress</Label>
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    value={form.progress}
                    onChange={(event) => setForm({ ...form, progress: Number(event.target.value) || 0 })}
                  />
                </div>
                <div className="rounded-xl border border-border bg-muted/30 px-4 py-3 text-sm text-muted-foreground">
                  Team members will automatically get access to this project and its project room after you assign the team.
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={save} disabled={createMutation.isPending || updateMutation.isPending}>
                  {editingId ? "Save changes" : "Create"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Search projects..." value={query} onChange={(event) => setQuery(event.target.value)} className="pl-9" />
        </div>
        <Select value={filter} onValueChange={setFilter}>
          <SelectTrigger className="w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            <SelectItem value="ongoing">Ongoing</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {filtered.length === 0 ? (
          <div className="col-span-full rounded-lg border border-dashed border-border p-12 text-center text-sm text-muted-foreground">
            No projects match your filters.
          </div>
        ) : (
          filtered.map((project) => (
            <Card key={project.id} className="transition hover:shadow-md">
              <CardContent className="p-5">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-base font-semibold">{project.name}</h3>
                  <Badge className={`capitalize ${statusColors[project.status]}`}>{getStatusLabel(project.status)}</Badge>
                </div>
                <p className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">{project.description ?? "No description yet."}</p>
                <div className="mt-4 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">Progress</span>
                    <span className="font-medium">{project.progress}%</span>
                  </div>
                  <Progress value={project.progress} />
                </div>
                <div className="mt-4 flex items-center justify-between text-xs text-muted-foreground">
                  <span>{getTeamName(project.team_id, teams)}</span>
                  <span>{project.member_ids.length} members</span>
                </div>
                {project.members.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {project.members.slice(0, 4).map((member) => (
                      <Badge key={member.id} variant="secondary">
                        {member.name}
                      </Badge>
                    ))}
                    {project.members.length > 4 && <Badge variant="outline">+{project.members.length - 4} more</Badge>}
                  </div>
                )}
                <div className="mt-3 flex justify-end">
                  <Button variant="ghost" size="sm" onClick={() => openEdit(project.id)}>
                    <Pencil className="mr-1 h-4 w-4" />
                    Edit
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </>
  );
}
