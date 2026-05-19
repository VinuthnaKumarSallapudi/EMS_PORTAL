import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Plus, UsersRound } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { api, getAvatarLabel } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/admin/teams")({ component: TeamsPage });

function TeamsPage() {
  const { isReady, user } = useAuth();
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [name, setName] = useState("");
  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<string[]>([]);

  const teamsQuery = useQuery({
    queryKey: ["teams"],
    enabled: isReady && user?.role === "admin",
    queryFn: api.listTeams,
  });
  const employeesQuery = useQuery({
    queryKey: ["directory"],
    enabled: isReady && user?.role === "admin",
    queryFn: api.listDirectory,
  });
  const projectsQuery = useQuery({
    queryKey: ["projects"],
    enabled: isReady && user?.role === "admin",
    queryFn: api.listProjects,
  });

  const teams = teamsQuery.data?.items ?? [];
  const employees = (employeesQuery.data ?? []).filter((employee) => employee.role === "employee" && employee.is_active && !employee.is_deleted);
  const projects = projectsQuery.data?.items ?? [];

  const createMutation = useMutation({
    mutationFn: () => api.createTeam(name),
    onSuccess: () => {
      toast.success("Team created");
      setCreateOpen(false);
      setName("");
      void queryClient.invalidateQueries({ queryKey: ["teams"] });
    },
  });

  const assignMutation = useMutation({
    mutationFn: () => api.assignEmployeesToTeam(selectedTeamId!, selectedEmployeeIds),
    onSuccess: () => {
      toast.success("Employees assigned");
      setAssignOpen(false);
      setSelectedTeamId(null);
      setSelectedEmployeeIds([]);
      void queryClient.invalidateQueries({ queryKey: ["teams"] });
      void queryClient.invalidateQueries({ queryKey: ["employees"] });
      void queryClient.invalidateQueries({ queryKey: ["directory"] });
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
  });

  const openAssign = (teamId: string) => {
    setSelectedTeamId(teamId);
    setSelectedEmployeeIds(employees.filter((employee) => employee.team_id === teamId).map((employee) => employee.id));
    setAssignOpen(true);
  };

  return (
    <>
      <PageHeader
        title="Teams"
        description="Create the team first with a name, then add members and use that team in projects."
        actions={
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="mr-2 h-4 w-4" />
                New team
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Create team</DialogTitle>
              </DialogHeader>
              <div className="space-y-1.5">
                <Label>Team name</Label>
                <Input value={name} onChange={(event) => setName(event.target.value)} />
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setCreateOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={() => (name.trim() ? createMutation.mutate() : toast.error("Name required"))}>Create</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        }
      />

      <Dialog
        open={assignOpen}
        onOpenChange={(nextOpen) => {
          setAssignOpen(nextOpen);
          if (!nextOpen) {
            setSelectedTeamId(null);
            setSelectedEmployeeIds([]);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add team members</DialogTitle>
          </DialogHeader>
          <div className="max-h-80 space-y-3 overflow-y-auto">
            {employeesQuery.isLoading ? (
              <div className="rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                Loading employees...
              </div>
            ) : employees.length === 0 ? (
              <div className="rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                No active employees available. Create employees first, then add them to this team.
              </div>
            ) : (
              employees.map((employee) => (
                <label key={employee.id} className="flex items-center gap-3 rounded-md border border-border p-3">
                  <Checkbox
                    checked={selectedEmployeeIds.includes(employee.id)}
                    onCheckedChange={(checked) => {
                      setSelectedEmployeeIds((current) =>
                        checked ? [...current, employee.id] : current.filter((id) => id !== employee.id),
                      );
                    }}
                  />
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                    {getAvatarLabel(employee.name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium">{employee.name}</div>
                    <div className="text-xs text-muted-foreground">{employee.email}</div>
                  </div>
                </label>
              ))
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAssignOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => (selectedTeamId ? assignMutation.mutate() : null)} disabled={assignMutation.isPending}>
              Save assignment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="grid gap-4 md:grid-cols-2">
        {teams.map((team) => {
          const members = employees.filter((employee) => employee.team_id === team.id);
          const teamProjects = projects.filter((project) => project.team_id === team.id);

          return (
            <Card key={team.id}>
              <CardContent className="p-5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <UsersRound className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="font-semibold">{team.name}</h3>
                      <p className="text-xs text-muted-foreground">
                        {members.length} members - {teamProjects.length} projects
                      </p>
                    </div>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => openAssign(team.id)}>
                    Add members
                  </Button>
                </div>
                <div className="mt-4">
                  <div className="text-xs font-medium text-muted-foreground">Members</div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {members.length === 0 && <span className="text-xs text-muted-foreground">No members yet</span>}
                    {members.map((member) => (
                      <div key={member.id} className="flex items-center gap-2 rounded-full bg-muted px-3 py-1 text-xs">
                        <div className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground">
                          {getAvatarLabel(member.name)}
                        </div>
                        {member.name}
                      </div>
                    ))}
                  </div>
                </div>
                <div className="mt-4">
                  <div className="text-xs font-medium text-muted-foreground">Projects</div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {teamProjects.length === 0 && <span className="text-xs text-muted-foreground">No projects mapped</span>}
                    {teamProjects.map((project) => (
                      <Badge key={project.id} variant="secondary">
                        {project.name}
                      </Badge>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </>
  );
}
