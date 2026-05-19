import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Briefcase, CheckCircle2, Clock } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { StatCard } from "@/components/StatCard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";

export const Route = createFileRoute("/_app/employee/dashboard")({ component: EmployeeDashboard });

function EmployeeDashboard() {
  const { user, isReady } = useAuth();

  const projectsQuery = useQuery({
    queryKey: ["projects"],
    enabled: isReady && Boolean(user),
    queryFn: api.listProjects,
  });
  const attendanceQuery = useQuery({
    queryKey: ["attendance", "me"],
    enabled: isReady && Boolean(user),
    queryFn: api.getMyAttendance,
  });

  const myProjects = useMemo(
    () => projectsQuery.data?.items ?? [],
    [projectsQuery.data?.items],
  );
  const sessions = attendanceQuery.data?.items ?? [];
  const openSession = sessions.find((session) => !session.check_out);
  const completedSessions = sessions.filter((session) => Number(session.total_hours ?? 0) > 0);
  const hoursToday = openSession ? openSession.total_hours ?? 0 : completedSessions[0]?.total_hours ?? 0;

  return (
    <>
      <PageHeader title={`Welcome back, ${user?.name.split(" ")[0] ?? "there"}`} description="Here is what is active across the projects assigned to you." />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Assigned projects" value={myProjects.length} icon={Briefcase} trend={`${myProjects.filter((project) => project.status === "ongoing").length} active`} />
        <StatCard label="Hours logged" value={hoursToday ? `${hoursToday}h` : "0h"} icon={Clock} trend={openSession ? "Currently checked in" : "No open session"} />
        <StatCard label="Completed sessions" value={completedSessions.length} icon={CheckCircle2} trend="Attendance history synced" />
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Projects for your team</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {myProjects.length === 0 ? (
            <div className="rounded-md border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              No projects assigned to you yet.
            </div>
          ) : (
            myProjects.map((project) => (
              <div key={project.id} className="rounded-md border border-border p-4">
                <div className="flex items-center justify-between">
                  <div className="font-medium">{project.name}</div>
                  <div className="text-sm text-muted-foreground">{project.progress}%</div>
                </div>
                <Progress value={project.progress} className="mt-3" />
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </>
  );
}
