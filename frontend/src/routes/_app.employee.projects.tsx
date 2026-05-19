import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/context/AuthContext";
import { api, getStatusLabel, getTeamName } from "@/lib/api";

export const Route = createFileRoute("/_app/employee/projects")({ component: EmployeeProjects });

function EmployeeProjects() {
  const { user, isReady } = useAuth();

  const projectsQuery = useQuery({
    queryKey: ["projects"],
    enabled: isReady && Boolean(user),
    queryFn: api.listProjects,
  });
  const teamsQuery = useQuery({
    queryKey: ["teams"],
    enabled: isReady && Boolean(user),
    queryFn: api.listTeams,
  });

  const projects = projectsQuery.data?.items ?? [];
  const teams = teamsQuery.data?.items ?? [];
  const assignedProjects = useMemo(() => projects, [projects]);

  return (
    <>
      <PageHeader title="My Projects" description="Projects where you have been assigned as a member." />
      {assignedProjects.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border p-12 text-center text-sm text-muted-foreground">
          No projects are assigned to you yet.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {assignedProjects.map((project) => (
            <Card key={project.id}>
              <CardContent className="space-y-4 p-5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-semibold">{project.name}</h3>
                    <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{project.description ?? "No description yet."}</p>
                  </div>
                  <Badge variant="secondary">{getStatusLabel(project.status)}</Badge>
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-xs">
                    <span className="text-muted-foreground">Progress</span>
                    <span className="font-medium">{project.progress}%</span>
                  </div>
                  <Progress value={project.progress} />
                </div>
                <div className="flex flex-wrap gap-2">
                  {project.members.map((member) => (
                    <Badge key={member.id} variant={member.id === user?.id ? "default" : "secondary"}>
                      {member.name}
                    </Badge>
                  ))}
                </div>
                <div className="text-xs text-muted-foreground">Team: {getTeamName(project.team_id, teams)}</div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
